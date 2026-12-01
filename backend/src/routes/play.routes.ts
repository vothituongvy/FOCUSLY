import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { requireAuth, uid } from '../middleware/auth';
import { FriendModel } from '../models/Social';
import {
  FocusChallengeModel,
  FocusTogetherModel,
  GardenContributionModel,
  PLAY_GAMES,
  PlayGame,
  PlayRoomModel,
  SharedGardenModel,
  TogetherContributionModel,
} from '../models/Play';
import { UserModel } from '../models/User';
import { FocusSessionModel } from '../models/FocusSession';
import { TaskModel } from '../models/Learning';
import { ah, badRequest, conflict, forbidden, notFound, parse } from '../utils/http';
import { getActiveSession } from '../services/sessions';
import { emitToUser } from '../services/realtime';
import { notify } from '../services/notifications';
import { shortCode } from '../services/social/logic';
import { applyGameAction, expireGame, isExpired, GAME_LIMITS, GameState, newGameState, publicGameState } from '../services/playGames';

const router = Router();
router.use(requireAuth);
const MAX_MESSAGES = 80;
const ROOM_CODE_ATTEMPTS = 6;

async function inviteFriends(ownerId: string, friendIds: string[], title: string, link: string, key: string) {
  const friends = await checkFriends(ownerId, friendIds);
  const owner = await UserModel.findById(ownerId).select('name').lean();
  for (const friendId of friends) {
    await notify(friendId, {
      type: 'social',
      title: `${owner?.name ?? 'Bạn'} ${title}`,
      body: 'Mở FOCUSLY để tham gia.',
      data: { link },
      dedupeKey: `play-invite:${key}:${friendId}`,
    });
  }
  return friends;
}

async function challengeProgress(challenge: InstanceType<typeof FocusChallengeModel>, userId: string) {
  const members = challenge.members.filter((member) => member.accepted).map((member) => String(member.user));
  const targetUsers = challenge.kind === 'group_hours' ? members : [userId];
  const range = { $gte: challenge.startsAt, $lte: challenge.endsAt };
  let value = 0;
  if (challenge.kind === 'minutes' || challenge.kind === 'group_hours' || challenge.kind === 'sessions' || challenge.kind === 'streak') {
    const sessions = await FocusSessionModel.find({
      user: { $in: targetUsers },
      status: 'completed',
      endedAt: range,
      deletedAt: null,
    }).select('actualFocusSeconds endedAt').lean();
    if (challenge.kind === 'minutes' || challenge.kind === 'group_hours') {
      value = Math.floor(sessions.reduce((sum, session) => sum + session.actualFocusSeconds, 0) / 60);
    } else if (challenge.kind === 'sessions') {
      value = sessions.length;
    } else {
      const days = new Set(sessions.map((session) => new Date(session.endedAt!).toISOString().slice(0, 10)));
      const cursor = new Date();
      cursor.setUTCHours(0, 0, 0, 0);
      if (!days.has(cursor.toISOString().slice(0, 10))) cursor.setUTCDate(cursor.getUTCDate() - 1);
      while (days.has(cursor.toISOString().slice(0, 10))) {
        value++;
        cursor.setUTCDate(cursor.getUTCDate() - 1);
      }
    }
  } else {
    value = await TaskModel.countDocuments({
      user: userId,
      status: 'done',
      completedAt: range,
      deletedAt: null,
    });
  }
  return { value, target: challenge.target, percent: Math.min(100, Math.round((value / challenge.target) * 100)) };
}

function gardenView(garden: InstanceType<typeof SharedGardenModel>, viewerId: string) {
  return {
    id: String(garden._id),
    code: garden.code,
    name: garden.name,
    ownerId: String(garden.owner),
    isOwner: String(garden.owner) === viewerId,
    members: garden.members.filter((member) => member.accepted).map((member) => String(member.user)),
    plots: garden.plots,
    energyMinutes: garden.energyMinutes,
    totalFocusMinutes: garden.totalFocusMinutes,
    seedsUsed: garden.seedsUsed,
    createdAt: garden.createdAt,
  };
}

function breakLengthMinutes(session: NonNullable<Awaited<ReturnType<typeof getActiveSession>>>) {
  const pomodoro = session.pomodoro;
  const cycles = Math.max(1, pomodoro?.cyclesBeforeLongBreak ?? 4);
  const completed = pomodoro?.completedCycles ?? 0;
  return completed > 0 && completed % cycles === 0 ? (pomodoro?.longBreakMinutes ?? 15) : (pomodoro?.breakMinutes ?? 5);
}

async function focusInfo(userId: string, enforce: boolean) {
  const session = await getActiveSession(userId);
  if (!session) return { status: null, breakRemainingSeconds: 0, breakEndsAt: null as string | null };
  if (session.status !== 'on_break') {
    if (enforce) throw conflict('Bạn chỉ có thể bắt đầu hoặc tham gia trò chơi trong giờ nghỉ hoặc khi không có phiên tập trung đang chạy.');
    return { status: session.status, breakRemainingSeconds: 0, breakEndsAt: null };
  }
  const current = session.segments[session.segments.length - 1];
  const end = current.startedAt.getTime() + breakLengthMinutes(session) * 60_000;
  const remaining = Math.max(0, Math.ceil((end - Date.now()) / 1000));
  if (enforce && remaining <= 0) throw conflict('Giờ nghỉ đã hết. Bạn có thể hoàn thành ván đang chơi, nhưng không thể bắt đầu ván mới.');
  return { status: session.status, breakRemainingSeconds: remaining, breakEndsAt: new Date(end).toISOString() };
}

function roomPlayerIds(room: InstanceType<typeof PlayRoomModel>) {
  return room.players.map((p) => String(p.user));
}

async function broadcast(room: InstanceType<typeof PlayRoomModel>) {
  for (const id of roomPlayerIds(room)) emitToUser(id, 'play:update', { id: String(room._id) });
}

async function saveRoom(room: InstanceType<typeof PlayRoomModel>) {
  try {
    await room.save();
  } catch (e) {
    if (e instanceof mongoose.Error.VersionError) throw conflict('Phòng vừa được cập nhật trên thiết bị khác. Tải lại rồi thử lại.');
    throw e;
  }
}

async function loadRoom(id: string, userId: string) {
  const room = await PlayRoomModel.findOne({ _id: id });
  if (!room) throw notFound('Không tìm thấy phòng chơi');
  if (!room.players.some((p) => String(p.user) === userId)) throw forbidden('Bạn không ở trong phòng chơi này');
  return room;
}

async function finishExpired(room: InstanceType<typeof PlayRoomModel>) {
  if (room.status !== 'playing') return false;
  const expired = isExpired(room.game as PlayGame, room.state as GameState);
  if (!expired) return false;
  const winner = expireGame(room.game as PlayGame, room.state as GameState, roomPlayerIds(room));
  room.status = 'completed';
  room.winner = winner ? (new mongoose.Types.ObjectId(winner) as never) : null;
  room.endedAt = new Date();
  await saveRoom(room);
  await broadcast(room);
  return true;
}

async function roomView(room: InstanceType<typeof PlayRoomModel>, viewerId: string) {
  const ids = roomPlayerIds(room);
  const users = await UserModel.find({ _id: { $in: ids } }).select('name avatarUrl').lean();
  const byId = new Map(users.map((u) => [String(u._id), u]));
  const focus = await focusInfo(viewerId, false);
  return {
    id: String(room._id),
    code: room.code,
    game: room.game,
    status: room.status,
    quickMatch: room.quickMatch,
    ownerId: String(room.owner),
    isOwner: String(room.owner) === viewerId,
    maxPlayers: GAME_LIMITS[room.game as PlayGame].max,
    players: room.players.map((p) => ({
      id: String(p.user),
      name: byId.get(String(p.user))?.name ?? 'Người chơi',
      avatarUrl: byId.get(String(p.user))?.avatarUrl ?? null,
      score: p.score,
      online: Date.now() - new Date(p.lastSeen).getTime() < 70_000,
    })),
    state: room.status === 'waiting' ? null : publicGameState(room.game as PlayGame, room.state as GameState, viewerId),
    winnerId: room.winner ? String(room.winner) : null,
    messages: room.messages.slice(-MAX_MESSAGES),
    focus,
    serverTime: new Date().toISOString(),
    createdAt: room.createdAt,
    endedAt: room.endedAt,
  };
}

async function makeRoom(userId: string, game: PlayGame, quickMatch: boolean, name?: string) {
  for (let i = 0; i < ROOM_CODE_ATTEMPTS; i++) {
    try {
      return await PlayRoomModel.create({
        code: shortCode(6),
        game,
        owner: userId,
        quickMatch,
        players: [{ user: userId, lastSeen: new Date(), score: 0 }],
        messages: name ? [{ user: userId, name: '', text: name, at: new Date() }] : [],
      });
    } catch (e) {
      if ((e as { code?: number }).code !== 11000) throw e;
    }
  }
  throw badRequest('Không tạo được phòng chơi, vui lòng thử lại.');
}

async function createWithUniqueCode<T>(create: (code: string) => Promise<T>) {
  for (let attempt = 0; attempt < ROOM_CODE_ATTEMPTS; attempt++) {
    try {
      return await create(shortCode(6));
    } catch (error) {
      if ((error as { code?: number }).code !== 11000) throw error;
    }
  }
  throw badRequest('Không tạo được mã nhóm duy nhất, vui lòng thử lại.');
}

async function checkFriends(userId: string, ids: string[]) {
  const unique = [...new Set(ids.filter((id) => id !== userId))];
  if (!unique.length) return unique;
  const links = await FriendModel.find({ user: userId, friend: { $in: unique }, status: 'accepted' }).select('friend').lean();
  if (links.length !== unique.length) throw forbidden('Chỉ có thể mời bạn bè đã chấp nhận kết bạn.');
  return unique;
}

router.get(
  '/lobby',
  ah(async (req, res) => {
    const userId = uid(req);
    const focus = await focusInfo(userId, false);
    const rooms = await PlayRoomModel.find({ 'players.user': userId, status: { $in: ['waiting', 'playing'] } }).sort({ updatedAt: -1 }).limit(10).lean();
    const friendLinks = await FriendModel.find({ user: userId, status: 'accepted' }).select('friend').lean();
    res.json({
      games: PLAY_GAMES.map((game) => ({ id: game, ...GAME_LIMITS[game] })),
      focus,
      rooms: rooms.map((room) => ({ id: String(room._id), code: room.code, game: room.game, status: room.status, players: room.players.length })),
      friends: friendLinks.map((f) => String(f.friend)),
    });
  }),
);

router.post(
  '/rooms',
  ah(async (req, res) => {
    const userId = uid(req);
    await focusInfo(userId, true);
    const data = parse(z.object({ game: z.enum(PLAY_GAMES), name: z.string().trim().max(80).optional() }), req.body);
    const room = await makeRoom(userId, data.game, false, data.name);
    res.status(201).json({ item: await roomView(room, userId) });
  }),
);

router.post(
  '/rooms/join',
  ah(async (req, res) => {
    const userId = uid(req);
    await focusInfo(userId, true);
    const { code } = parse(z.object({ code: z.string().trim().min(4).max(12) }), req.body);
    const room = await PlayRoomModel.findOne({ code: code.toUpperCase() });
    if (!room) throw notFound('Mã phòng chơi không đúng.');
    if (!room.players.some((p) => String(p.user) === userId)) {
      if (room.status !== 'waiting') throw conflict('Ván chơi đã bắt đầu.');
      if (room.players.length >= GAME_LIMITS[room.game as PlayGame].max) throw conflict('Phòng đã đủ người.');
      room.players.push({ user: userId as never, lastSeen: new Date(), score: 0 });
      await saveRoom(room);
      await broadcast(room);
    }
    res.json({ item: await roomView(room, userId) });
  }),
);

router.post(
  '/match',
  ah(async (req, res) => {
    const userId = uid(req);
    await focusInfo(userId, true);
    const { game } = parse(z.object({ game: z.enum(PLAY_GAMES) }), req.body);
    const activeRoom = await PlayRoomModel.findOne({ 'players.user': userId, status: { $in: ['waiting', 'playing'] } });
    if (activeRoom) {
      if (activeRoom.quickMatch && activeRoom.game === game) {
        return res.status(200).json({ item: await roomView(activeRoom, userId) });
      }
      throw conflict('Bạn đã ở trong một phòng chơi đang hoạt động.');
    }
    const limits = GAME_LIMITS[game];
    let room: InstanceType<typeof PlayRoomModel> | null = null;
    for (let attempt = 0; attempt < 4; attempt++) {
      room = await PlayRoomModel.findOne({ game, status: 'waiting', quickMatch: true, 'players.user': { $ne: userId } }).sort({ createdAt: 1 });
      if (!room || room.players.length >= limits.max) break;
      room.players.push({ user: userId as never, lastSeen: new Date(), score: 0 });
      if (room.players.length >= limits.min) {
        for (const player of room.players) await focusInfo(String(player.user), true);
        room.status = 'playing';
        room.state = newGameState(game, roomPlayerIds(room).map((id) => ({ id })));
      }
      try {
        await room.save();
        await broadcast(room);
        break;
      } catch (e) {
        if (!(e instanceof mongoose.Error.VersionError)) throw e;
        room = null;
      }
    }
    if (!room) room = await makeRoom(userId, game, true);
    res.status(201).json({ item: await roomView(room, userId) });
  }),
);

router.get(
  '/rooms/:id',
  ah(async (req, res) => {
    const userId = uid(req);
    const room = await loadRoom(req.params.id, userId);
    await finishExpired(room);
    res.json({ item: await roomView(room, userId) });
  }),
);

router.post(
  '/rooms/:id/start',
  ah(async (req, res) => {
    const userId = uid(req);
    const room = await loadRoom(req.params.id, userId);
    if (String(room.owner) !== userId) throw forbidden('Chỉ chủ phòng mới có thể bắt đầu ván chơi.');
    if (room.status !== 'waiting') throw conflict('Phòng đã bắt đầu hoặc đã kết thúc.');
    const limits = GAME_LIMITS[room.game as PlayGame];
    if (room.players.length < limits.min) throw badRequest(`Cần ít nhất ${limits.min} người để bắt đầu.`);
    for (const player of room.players) await focusInfo(String(player.user), true);
    room.status = 'playing';
    room.state = newGameState(room.game as PlayGame, roomPlayerIds(room).map((id) => ({ id })));
    await saveRoom(room);
    await broadcast(room);
    res.json({ item: await roomView(room, userId) });
  }),
);

router.post(
  '/rooms/:id/action',
  ah(async (req, res) => {
    const userId = uid(req);
    const data = parse(z.object({ action: z.string().min(1).max(20), value: z.unknown().optional() }), req.body);
    const room = await loadRoom(req.params.id, userId);
    await finishExpired(room);
    if (room.status !== 'playing') throw conflict('Ván chơi chưa bắt đầu hoặc đã kết thúc.');
    const result = applyGameAction(room.game as PlayGame, room.state as GameState, userId, data.action, data.value, roomPlayerIds(room).map((id) => ({ id })));
    room.state = result.state;
    const state = result.state as unknown as Record<string, unknown>;
    const scores = (state.scores ?? state.wins) as Record<string, number> | undefined;
    if (scores) for (const player of room.players) player.score = scores[String(player.user)] ?? 0;
    if (result.complete) {
      room.status = 'completed';
      room.winner = result.winner ? (new mongoose.Types.ObjectId(result.winner) as never) : null;
      room.endedAt = new Date();
    }
    await saveRoom(room);
    await broadcast(room);
    res.json({ item: await roomView(room, userId) });
  }),
);

router.post(
  '/rooms/:id/chat',
  ah(async (req, res) => {
    const userId = uid(req);
    const { text } = parse(z.object({ text: z.string().trim().min(1).max(240) }), req.body);
    const room = await loadRoom(req.params.id, userId);
    if (room.status === 'completed') throw conflict('Phòng chat đã đóng.');
    const user = await UserModel.findById(userId).select('name').lean();
    room.messages.push({ user: userId as never, name: user?.name ?? 'Người chơi', text, at: new Date() });
    if (room.messages.length > MAX_MESSAGES) room.messages.splice(0, room.messages.length - MAX_MESSAGES);
    await saveRoom(room);
    await broadcast(room);
    res.json({ item: await roomView(room, userId) });
  }),
);

router.post(
  '/rooms/:id/reaction',
  ah(async (req, res) => {
    const userId = uid(req);
    const { emoji } = parse(z.object({ emoji: z.enum(['👏', '😂', '🔥', '❤️', '🤔', '🎉']) }), req.body);
    const room = await loadRoom(req.params.id, userId);
    for (const player of room.players) emitToUser(String(player.user), 'play:reaction', { roomId: String(room._id), userId, emoji });
    res.json({ ok: true });
  }),
);

router.post(
  '/rooms/:id/invite',
  ah(async (req, res) => {
    const userId = uid(req);
    const { friendId } = parse(z.object({ friendId: z.string().regex(/^[a-f0-9]{24}$/i) }), req.body);
    const room = await loadRoom(req.params.id, userId);
    await checkFriends(userId, [friendId]);
    const me = await UserModel.findById(userId).select('name').lean();
    await notify(friendId, {
      type: 'social',
      title: `${me?.name ?? 'Bạn'} mời bạn chơi cùng`,
      body: `Mã phòng: ${room.code}`,
      data: { link: `/play?code=${room.code}` },
      dedupeKey: `playroom:${room.id}:${friendId}`,
    });
    res.json({ ok: true });
  }),
);

router.post(
  '/rooms/:id/leave',
  ah(async (req, res) => {
    const userId = uid(req);
    const room = await loadRoom(req.params.id, userId);
    if (room.status === 'playing') {
      const survivors = roomPlayerIds(room).filter((id) => id !== userId);
      room.status = 'completed';
      room.winner = room.game === 'team_puzzle' || survivors.length !== 1 ? null : (new mongoose.Types.ObjectId(survivors[0]) as never);
      room.endedAt = new Date();
    } else {
      room.players = room.players.filter((p) => String(p.user) !== userId) as never;
      if (!room.players.length) room.status = 'completed';
      else if (String(room.owner) === userId) room.owner = room.players[0].user as never;
    }
    await saveRoom(room);
    await broadcast(room);
    res.json({ ok: true });
  }),
);

router.post(
  '/rooms/:id/ping',
  ah(async (req, res) => {
    const userId = uid(req);
    const room = await loadRoom(req.params.id, userId);
    await finishExpired(room);
    const player = room.players.find((p) => String(p.user) === userId)!;
    player.lastSeen = new Date();
    await saveRoom(room);
    res.json({ item: await roomView(room, userId) });
  }),
);

router.get(
  '/history',
  ah(async (req, res) => {
    const userId = uid(req);
    const rooms = await PlayRoomModel.find({ 'players.user': userId, status: 'completed' }).sort({ endedAt: -1 }).limit(30).lean();
    res.json({
      items: rooms.map((room) => ({
        id: String(room._id),
        game: room.game,
        code: room.code,
        winnerId: room.winner ? String(room.winner) : null,
        players: room.players.map((p) => String(p.user)),
        score: room.players.find((p) => String(p.user) === userId)?.score ?? 0,
        endedAt: room.endedAt,
      })),
    });
  }),
);

router.get(
  '/leaderboard',
  ah(async (req, res) => {
    const userId = uid(req);
    const links = await FriendModel.find({ user: userId, status: 'accepted' }).select('friend').lean();
    const ids = [userId, ...links.map((f) => String(f.friend))];
    const rooms = await PlayRoomModel.find({ status: 'completed', endedAt: { $gte: new Date(Date.now() - 7 * 86_400_000) }, 'players.user': { $in: ids } })
      .sort({ endedAt: -1 })
      .limit(1000)
      .lean();
    const stats = new Map(ids.map((id) => [id, { wins: 0, played: 0, score: 0 }]));
    for (const room of rooms) {
      for (const player of room.players) {
        const id = String(player.user);
        const item = stats.get(id);
        if (!item) continue;
        item.played++;
        item.score += player.score ?? 0;
        if (String(room.winner ?? '') === id) item.wins++;
      }
    }
    const users = await UserModel.find({ _id: { $in: ids } }).select('name avatarUrl').lean();
    const byId = new Map(users.map((u) => [String(u._id), u]));
    res.json({
      rows: [...stats].map(([id, s]) => ({ id, name: byId.get(id)?.name ?? '?', avatarUrl: byId.get(id)?.avatarUrl ?? null, me: id === userId, ...s }))
        .sort((a, b) => b.wins - a.wins || b.score - a.score),
    });
  }),
);

router.get(
  '/challenges',
  ah(async (req, res) => {
    const userId = uid(req);
    const challenges = await FocusChallengeModel.find({ 'members.user': userId, deletedAt: null }).sort({ endsAt: -1 }).limit(50);
    const users = await UserModel.find({ _id: { $in: challenges.flatMap((challenge) => challenge.members.map((member) => member.user)) } })
      .select('name avatarUrl')
      .lean();
    const byId = new Map(users.map((user) => [String(user._id), user]));
    res.json({
      items: await Promise.all(
        challenges.map(async (challenge) => ({
          id: String(challenge._id),
          name: challenge.name,
          kind: challenge.kind,
          target: challenge.target,
          startsAt: challenge.startsAt,
          endsAt: challenge.endsAt,
          ownerId: String(challenge.owner),
          accepted: Boolean(challenge.members.find((member) => String(member.user) === userId)?.accepted),
          members: challenge.members.map((member) => ({
            id: String(member.user),
            name: byId.get(String(member.user))?.name ?? 'Người học',
            accepted: member.accepted,
          })),
          progress: await challengeProgress(challenge, userId),
        })),
      ),
    });
  }),
);

router.post(
  '/challenges',
  ah(async (req, res) => {
    const userId = uid(req);
    const data = parse(
      z.object({
        name: z.string().trim().min(2).max(100),
        kind: z.enum(['minutes', 'sessions', 'streak', 'tasks', 'group_hours']),
        target: z.number().int().min(1).max(100_000),
        startsAt: z.coerce.date().optional(),
        endsAt: z.coerce.date(),
        friendIds: z.array(z.string().regex(/^[a-f0-9]{24}$/i)).max(30).default([]),
      }),
      req.body,
    );
    const startsAt = data.startsAt ?? new Date();
    if (data.endsAt <= startsAt) throw badRequest('Thời điểm kết thúc phải sau thời điểm bắt đầu.');
    const friends = await checkFriends(userId, data.friendIds);
    const challenge = await FocusChallengeModel.create({
      name: data.name,
      owner: userId,
      kind: data.kind,
      target: data.target,
      startsAt,
      endsAt: data.endsAt,
      members: [{ user: userId, accepted: true, joinedAt: new Date() }, ...friends.map((friendId) => ({ user: friendId, accepted: false }))],
    });
    if (friends.length) await inviteFriends(userId, friends, 'mời bạn tham gia thử thách tập trung', `/play?challenge=${challenge.id}`, challenge.id);
    res.status(201).json({ item: { id: String(challenge._id), name: challenge.name, kind: challenge.kind, target: challenge.target, startsAt, endsAt: challenge.endsAt } });
  }),
);

router.post(
  '/challenges/:id/join',
  ah(async (req, res) => {
    const userId = uid(req);
    const challenge = await FocusChallengeModel.findOne({ _id: req.params.id, deletedAt: null });
    if (!challenge) throw notFound('Không tìm thấy thử thách.');
    if (challenge.endsAt <= new Date()) throw conflict('Thử thách đã kết thúc.');
    await checkFriends(String(challenge.owner), [userId]);
    const member = challenge.members.find((item) => String(item.user) === userId);
    if (!member) throw forbidden('Bạn chưa được mời tham gia thử thách này.');
    member.accepted = true;
    member.joinedAt = new Date();
    await challenge.save();
    res.json({ ok: true });
  }),
);

router.get(
  '/together',
  ah(async (req, res) => {
    const userId = uid(req);
    const groups = await FocusTogetherModel.find({ members: { $elemMatch: { user: userId, accepted: true } }, endsAt: { $gt: new Date() }, deletedAt: null }).sort({ updatedAt: -1 }).limit(30);
    res.json({
      items: groups.map((group) => ({
        id: String(group._id),
        code: group.code,
        name: group.name,
        targetMinutes: group.targetMinutes,
        endsAt: group.endsAt,
        completedAt: group.completedAt,
        members: group.members.map((member) => ({ id: String(member.user), accepted: member.accepted, contributedMinutes: member.contributedMinutes, completedSessions: member.completedSessions })),
      })),
    });
  }),
);

router.post(
  '/together',
  ah(async (req, res) => {
    const userId = uid(req);
    const data = parse(
      z.object({
        name: z.string().trim().min(2).max(100),
        targetMinutes: z.number().int().min(5).max(180),
        durationHours: z.number().int().min(1).max(168).default(24),
        friendIds: z.array(z.string().regex(/^[a-f0-9]{24}$/i)).max(30).default([]),
      }),
      req.body,
    );
    const friends = await checkFriends(userId, data.friendIds);
    if (!friends.length) throw badRequest('Hãy mời ít nhất một người bạn vào Focus Together.');
    const group = await createWithUniqueCode((code) => FocusTogetherModel.create({
        code,
        name: data.name,
        owner: userId,
        targetMinutes: data.targetMinutes,
        endsAt: new Date(Date.now() + data.durationHours * 3_600_000),
        members: [{ user: userId, accepted: true, joinedAt: new Date() }, ...friends.map((friendId) => ({ user: friendId, accepted: false }))],
      }));
    if (friends.length) await inviteFriends(userId, friends, 'mời bạn cùng hoàn thành một phiên tập trung', `/play?together=${group.code}`, group.id);
    res.status(201).json({ item: { id: String(group._id), code: group.code, name: group.name, targetMinutes: group.targetMinutes, endsAt: group.endsAt } });
  }),
);

router.post(
  '/together/join',
  ah(async (req, res) => {
    const userId = uid(req);
    const { code } = parse(z.object({ code: z.string().trim().min(4).max(12) }), req.body);
    const group = await FocusTogetherModel.findOne({ code: code.toUpperCase(), endsAt: { $gt: new Date() }, deletedAt: null });
    if (!group) throw notFound('Không tìm thấy nhóm Focus Together đang hoạt động.');
    if (String(group.owner) !== userId) await checkFriends(userId, [String(group.owner)]);
    const member = group.members.find((item) => String(item.user) === userId);
    if (!member) throw forbidden('Chủ nhóm chưa mời bạn tham gia.');
    member.accepted = true;
    member.joinedAt = new Date();
    const accepted = group.members.filter((item) => item.accepted);
    if (accepted.length >= 2 && accepted.every((item) => item.contributedMinutes >= group.targetMinutes)) group.completedAt = new Date();
    await group.save();
    res.json({ item: { id: String(group._id), code: group.code, name: group.name } });
  }),
);

router.post(
  '/together/:id/play',
  ah(async (req, res) => {
    const userId = uid(req);
    await focusInfo(userId, true);
    const { game } = parse(z.object({ game: z.enum(PLAY_GAMES) }), req.body);
    const group = await FocusTogetherModel.findOne({ _id: req.params.id, deletedAt: null, completedAt: { $ne: null } });
    if (!group) throw conflict('Hoàn thành mục tiêu Focus Together trước khi mở khóa phòng chơi.');
    if (!group.members.some((member) => String(member.user) === userId && member.accepted && member.contributedMinutes >= group.targetMinutes)) {
      throw forbidden('Bạn cần hoàn thành mục tiêu focus của mình trước khi tạo phòng.');
    }
    const limits = GAME_LIMITS[game];
    const qualified = group.members.filter((member) => member.accepted && member.contributedMinutes >= group.targetMinutes);
    if (qualified.length < limits.min) throw conflict(`Cần ít nhất ${limits.min} thành viên hoàn thành mục tiêu để chơi.`);
    const eligible = [qualified.find((member) => String(member.user) === userId)!, ...qualified.filter((member) => String(member.user) !== userId)]
      .slice(0, limits.max);
    const room = await makeRoom(userId, game, false);
    const owner = await UserModel.findById(userId).select('name').lean();
    for (const member of eligible) {
      const memberId = String(member.user);
      if (memberId === userId) continue;
      await notify(memberId, {
        type: 'social',
        title: `${owner?.name ?? 'Bạn'} mở khóa trận Focus Together`,
        body: `Mã phòng: ${room.code}`,
        data: { link: `/play?code=${room.code}` },
        dedupeKey: `focus-together:${group.id}:${room.id}:${memberId}`,
      });
    }
    res.status(201).json({ item: await roomView(room, userId) });
  }),
);

router.get(
  '/gardens',
  ah(async (req, res) => {
    const userId = uid(req);
    // gồm cả lời mời chưa nhận (pending: true) để người được mời thấy và tham gia ngay
    const gardens = await SharedGardenModel.find({ 'members.user': userId, deletedAt: null }).sort({ updatedAt: -1 }).limit(30);
    const owners = await UserModel.find({ _id: { $in: gardens.map((g) => g.owner) } }).select('name').lean();
    const ownerName = new Map(owners.map((u) => [String(u._id), u.name]));
    res.json({
      items: gardens.map((garden) => ({
        ...gardenView(garden, userId),
        ownerName: ownerName.get(String(garden.owner)) ?? 'Người học',
        pending: !garden.members.some((member) => String(member.user) === userId && member.accepted),
      })),
    });
  }),
);

router.post(
  '/gardens',
  ah(async (req, res) => {
    const userId = uid(req);
    const data = parse(
      z.object({
        name: z.string().trim().min(2).max(80),
        friendIds: z.array(z.string().regex(/^[a-f0-9]{24}$/i)).max(30).default([]),
      }),
      req.body,
    );
    const friends = await checkFriends(userId, data.friendIds);
    if (!friends.length) throw badRequest('Hãy mời ít nhất một người bạn vào Shared Garden.');
    const garden = await createWithUniqueCode((code) => SharedGardenModel.create({
        code,
        name: data.name,
        owner: userId,
        members: [{ user: userId, accepted: true, joinedAt: new Date() }, ...friends.map((friendId) => ({ user: friendId, accepted: false }))],
      }));
    if (friends.length) await inviteFriends(userId, friends, 'mời bạn chăm sóc khu vườn chung', `/play?garden=${garden.code}`, garden.id);
    res.status(201).json({ item: gardenView(garden, userId) });
  }),
);

router.post(
  '/gardens/join',
  ah(async (req, res) => {
    const userId = uid(req);
    const { code } = parse(z.object({ code: z.string().trim().min(4).max(12) }), req.body);
    const garden = await SharedGardenModel.findOne({ code: code.toUpperCase(), deletedAt: null });
    if (!garden) throw notFound('Không tìm thấy khu vườn.');
    if (String(garden.owner) !== userId) await checkFriends(userId, [String(garden.owner)]);
    const member = garden.members.find((item) => String(item.user) === userId);
    if (!member) throw forbidden('Chủ vườn chưa mời bạn tham gia.');
    member.accepted = true;
    member.joinedAt = new Date();
    await garden.save();
    res.json({ item: gardenView(garden, userId) });
  }),
);

async function loadGarden(id: string, userId: string) {
  const garden = await SharedGardenModel.findOne({ _id: id, deletedAt: null });
  if (!garden) throw notFound('Không tìm thấy khu vườn.');
  if (!garden.members.some((member) => String(member.user) === userId && member.accepted)) throw forbidden('Bạn không phải thành viên khu vườn này.');
  return garden;
}

router.get(
  '/gardens/:id',
  ah(async (req, res) => {
    const userId = uid(req);
    const garden = await loadGarden(req.params.id, userId);
    const users = await UserModel.find({ _id: { $in: garden.members.filter((member) => member.accepted).map((member) => member.user) } }).select('name avatarUrl').lean();
    const byId = new Map(users.map((user) => [String(user._id), user]));
    res.json({
      item: {
        ...gardenView(garden, userId),
        members: garden.members.filter((member) => member.accepted).map((member) => ({
          id: String(member.user),
          name: byId.get(String(member.user))?.name ?? 'Người học',
          avatarUrl: byId.get(String(member.user))?.avatarUrl ?? null,
        })),
        plots: garden.plots.map((plot) => {
          const growth = Math.max(0, garden.totalFocusMinutes - plot.baseMinutes);
          const stage = Math.min(3, 1 + Math.floor(growth / 60));
          return { ...plot.toObject(), stage, progress: stage === 3 ? 1 : (growth % 60) / 60 };
        }),
        energyMinutes: garden.energyMinutes,
      },
    });
  }),
);

router.post(
  '/gardens/:id/plant',
  ah(async (req, res) => {
    const userId = uid(req);
    const { i, kind } = parse(z.object({ i: z.number().int().min(0).max(35), kind: z.enum(['sprout', 'flower', 'tree']) }), req.body);
    const garden = await loadGarden(req.params.id, userId);
    if (garden.plots.some((plot) => plot.i === i)) throw conflict('Ô đất này đã được sử dụng.');
    if (garden.plots.length >= 36) throw conflict('Khu vườn đã kín chỗ.');
    if (garden.energyMinutes < 60) throw conflict('Nhóm cần thêm 60 phút tập trung để trồng cây.');
    garden.energyMinutes -= 60;
    garden.seedsUsed += 1;
    garden.plots.push({ i, kind, type: 'plant', baseMinutes: garden.totalFocusMinutes, at: new Date() });
    await garden.save();
    for (const member of garden.members) if (member.accepted) emitToUser(String(member.user), 'play:social', { kind: 'garden', id: String(garden._id) });
    res.json({ item: gardenView(garden, userId) });
  }),
);

router.get(
  '/gardens/:id/visits',
  ah(async (req, res) => {
    const userId = uid(req);
    const garden = await loadGarden(req.params.id, userId);
    const contributions = await GardenContributionModel.aggregate([
      { $match: { garden: garden._id } },
      { $group: { _id: '$user', minutes: { $sum: '$minutes' }, sessions: { $sum: 1 } } },
    ]);
    const users = await UserModel.find({ _id: { $in: contributions.map((item) => item._id) } }).select('name avatarUrl').lean();
    const byId = new Map(users.map((user) => [String(user._id), user]));
    res.json({
      members: contributions.map((item) => ({
        id: String(item._id),
        name: byId.get(String(item._id))?.name ?? 'Người học',
        avatarUrl: byId.get(String(item._id))?.avatarUrl ?? null,
        minutes: item.minutes,
        sessions: item.sessions,
      })),
    });
  }),
);

router.post(
  '/challenges/:id/invite',
  ah(async (req, res) => {
    const userId = uid(req);
    const { friendIds } = parse(z.object({ friendIds: z.array(z.string().regex(/^[a-f0-9]{24}$/i)).min(1).max(30) }), req.body);
    const challenge = await FocusChallengeModel.findOne({ _id: req.params.id, deletedAt: null });
    if (!challenge) throw notFound('Không tìm thấy thử thách.');
    if (String(challenge.owner) !== userId) throw forbidden('Chỉ người tạo mới mời thêm được.');
    const fresh = (await checkFriends(userId, friendIds)).filter((id) => !challenge.members.some((m) => String(m.user) === id));
    for (const id of fresh) challenge.members.push({ user: id as never, accepted: false } as never);
    await challenge.save();
    if (fresh.length) await inviteFriends(userId, fresh, 'mời bạn tham gia thử thách tập trung', `/play?challenge=${challenge.id}`, challenge.id);
    res.json({ ok: true, invited: fresh.length });
  }),
);

router.delete(
  '/challenges/:id',
  ah(async (req, res) => {
    const userId = uid(req);
    const challenge = await FocusChallengeModel.findOne({ _id: req.params.id, deletedAt: null });
    if (!challenge) throw notFound('Không tìm thấy thử thách.');
    // người tạo: xoá thử thách; thành viên: rời / từ chối lời mời
    if (String(challenge.owner) === userId) challenge.deletedAt = new Date() as never;
    else challenge.members = challenge.members.filter((m) => String(m.user) !== userId) as never;
    await challenge.save();
    res.json({ ok: true });
  }),
);

router.post(
  '/gardens/:id/invite',
  ah(async (req, res) => {
    const userId = uid(req);
    const { friendIds } = parse(z.object({ friendIds: z.array(z.string().regex(/^[a-f0-9]{24}$/i)).min(1).max(30) }), req.body);
    const garden = await loadGarden(req.params.id, userId);
    const fresh = (await checkFriends(userId, friendIds)).filter((id) => !garden.members.some((m) => String(m.user) === id));
    for (const id of fresh) garden.members.push({ user: id as never, accepted: false } as never);
    await garden.save();
    if (fresh.length) await inviteFriends(userId, fresh, 'mời bạn chăm sóc khu vườn chung', `/play?garden=${garden.code}`, `${garden.id}:${Date.now()}`);
    res.json({ ok: true, invited: fresh.length });
  }),
);

router.delete(
  '/gardens/:id',
  ah(async (req, res) => {
    const userId = uid(req);
    const garden = await SharedGardenModel.findOne({ _id: req.params.id, deletedAt: null });
    if (!garden) throw notFound('Không tìm thấy khu vườn.');
    if (!garden.members.some((m) => String(m.user) === userId)) throw forbidden('Bạn không ở trong khu vườn này.');
    if (String(garden.owner) === userId) garden.deletedAt = new Date() as never;
    else garden.members = garden.members.filter((m) => String(m.user) !== userId) as never;
    await garden.save();
    res.json({ ok: true });
  }),
);

export default router;
