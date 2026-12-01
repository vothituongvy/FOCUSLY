import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, Share, View } from 'react-native';
import { useRoute } from '@react-navigation/native';
import type { RouteProp } from '@react-navigation/native';
import type { AppStackParams } from '../navigation/types';
import { Text, TextInput } from '../components/AppText';
import { Button, Card, H3, Muted, Row, Screen, s } from '../components/ui';
import { api, errorMessage } from '../api/client';
import { useAuth } from '../store/auth';
import { onSocket } from '../socket';
import { colors } from '../theme';
import { tr } from '../i18n';

type GameId = 'tictactoe' | 'rps' | 'quiz' | 'memory' | 'connect4' | 'word' | 'number' | 'team_puzzle';
type GameState = {
  board?: (string | null)[];
  turn?: string;
  picks?: string[];
  round?: number;
  rounds?: number;
  questions?: { prompt: string; options: string[] }[];
  scores?: Record<string, number>;
  answered?: string[];
  cards?: (string | null)[];
  opened?: number[];
  matched?: number[];
  turnIndex?: number;
  letters?: string;
  words?: Record<string, string[]>;
  passed?: string[];
  remainingSeconds?: number;
  a?: number;
  b?: number;
  op?: string;
  answers?: string[];
  question?: string;
  clue?: string;
  solved?: boolean;
  attempts?: number;
};
type GameRoom = {
  id: string;
  code: string;
  game: GameId;
  status: 'waiting' | 'playing' | 'completed';
  isOwner: boolean;
  maxPlayers: number;
  players: { id: string; name: string; score: number; online: boolean }[];
  state: GameState | null;
  winnerId: string | null;
  messages: { user: string; name: string; text: string; at: string }[];
  focus: { status: string | null; breakRemainingSeconds: number; breakEndsAt: string | null };
};
type Friend = { id: string; name: string; status: string };
type SocialState = {
  friends: Friend[];
  challenges: { id: string; name: string; accepted: boolean; progress: { value: number; target: number; percent: number } }[];
  together: { id: string; code: string; name: string; targetMinutes: number; completedAt: string | null; members: { id: string; accepted: boolean; contributedMinutes: number }[] }[];
  gardens: { id: string; code: string; name: string; energyMinutes: number; totalFocusMinutes: number; plots: { i: number; kind: string }[] }[];
  history: { id: string; game: GameId; winnerId: string | null; score: number }[];
  leaderboard: { id: string; name: string; wins: number; played: number; me: boolean }[];
};
type GardenVisit = { id: string; name: string; totalFocusMinutes: number; energyMinutes: number; members: { id: string; name: string }[]; plots: { i: number; kind: string; stage: number }[] };

const GAMES: { id: GameId; label: string }[] = [
  { id: 'tictactoe', label: '⭕ Tic Tac Toe' },
  { id: 'rps', label: '✊ Oẳn tù tì' },
  { id: 'quiz', label: '🧠 Quick Quiz' },
  { id: 'memory', label: '🃏 Memory Battle' },
  { id: 'connect4', label: '🔴 Connect 4' },
  { id: 'word', label: '🔤 Word Battle' },
  { id: 'number', label: '🔢 Number Challenge' },
  { id: 'team_puzzle', label: '🤝 Team Puzzle' },
];

export function PlayTogetherScreen() {
  const route = useRoute<RouteProp<AppStackParams, 'PlayTogether'>>();
  const userId = useAuth((state) => state.user?.id ?? '');
  const [room, setRoom] = useState<GameRoom | null>(null);
  const [lobby, setLobby] = useState<{ focus: GameRoom['focus']; rooms: { id: string; code: string; game: GameId; status: string; players: number }[] } | null>(null);
  const [social, setSocial] = useState<SocialState>({ friends: [], challenges: [], together: [], gardens: [], history: [], leaderboard: [] });
  const [game, setGame] = useState<GameId>('tictactoe');
  const [code, setCode] = useState(route.params?.code ?? '');
  const [socialCode, setSocialCode] = useState('');
  const [gardenVisit, setGardenVisit] = useState<GardenVisit | null>(null);
  const [friendId, setFriendId] = useState('');
  const [word, setWord] = useState('');
  const [answer, setAnswer] = useState('');
  const [chatText, setChatText] = useState('');
  const [reaction, setReaction] = useState('');
  const reactionTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(Date.now());
  const activeRoomId = room?.id;
  const activePlayers = room?.players;

  const refreshLobby = useCallback(async () => {
    try {
      const [l, f, c, t, g, h, board] = await Promise.all([
        api<{ focus: GameRoom['focus']; rooms: { id: string; code: string; game: GameId; status: string; players: number }[] }>('/play/lobby'),
        api<{ items: Friend[] }>('/social/friends'),
        api<{ items: SocialState['challenges'] }>('/play/challenges'),
        api<{ items: SocialState['together'] }>('/play/together'),
        api<{ items: SocialState['gardens'] }>('/play/gardens'),
        api<{ items: SocialState['history'] }>('/play/history'),
        api<{ rows: SocialState['leaderboard'] }>('/play/leaderboard'),
      ]);
      setLobby({ focus: l.focus, rooms: l.rooms });
      setSocial({ friends: f.items.filter((item) => item.status === 'accepted'), challenges: c.items, together: t.items, gardens: g.items, history: h.items, leaderboard: board.rows });
    } catch (e) {
      setError(errorMessage(e));
    }
  }, []);

  const refreshRoom = useCallback(async (id: string) => {
    const result = await api<{ item: GameRoom }>(`/play/rooms/${id}`);
    setRoom(result.item);
  }, []);

  const run = async (fn: () => Promise<unknown>) => {
    setError('');
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    void refreshLobby();
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [refreshLobby]);
  useEffect(() => {
    const params = route.params;
    if (params?.roomId) void run(() => refreshRoom(params.roomId!));
    else if (params?.code) void run(async () => setRoom((await api<{ item: GameRoom }>('/play/rooms/join', { method: 'POST', body: { code: params.code } })).item));
    else if (params?.challengeId) void run(async () => { await api(`/play/challenges/${params.challengeId}/join`, { method: 'POST' }); await refreshLobby(); });
    else if (params?.togetherCode) void run(async () => { await api('/play/together/join', { method: 'POST', body: { code: params.togetherCode } }); await refreshLobby(); });
    else if (params?.gardenCode) void run(async () => { await api('/play/gardens/join', { method: 'POST', body: { code: params.gardenCode } }); await refreshLobby(); });
    // Invitation deep links are consumed when the screen is opened.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [route.params?.roomId, route.params?.code, route.params?.challengeId, route.params?.togetherCode, route.params?.gardenCode]);
  useEffect(() => {
    if (!activeRoomId) return;
    const refresh = () => void refreshRoom(activeRoomId).catch((e) => setError(errorMessage(e)));
    const off = onSocket('play:update', (payload) => {
      if ((payload as { id?: string })?.id === activeRoomId) refresh();
    });
    const timer = setInterval(refresh, 5000);
    const ping = setInterval(() => {
      void api<{ item: GameRoom }>(`/play/rooms/${activeRoomId}/ping`, { method: 'POST' }).then((result) => setRoom(result.item)).catch((e) => setError(errorMessage(e)));
    }, 25_000);
    return () => {
      off();
      clearInterval(timer);
      clearInterval(ping);
    };
  }, [activeRoomId, refreshRoom]);
  useEffect(() => {
    const off = onSocket('play:reaction', (payload) => {
      const event = payload as { roomId?: string; userId?: string; emoji?: string };
      if (!activeRoomId || !activePlayers || event.roomId !== activeRoomId || !event.emoji) return;
      const name = activePlayers.find((player) => player.id === event.userId)?.name ?? '';
      setReaction(`${name} ${event.emoji}`);
      if (reactionTimer.current) clearTimeout(reactionTimer.current);
      reactionTimer.current = setTimeout(() => setReaction(''), 1800);
    });
    return off;
  }, [activeRoomId, activePlayers]);
  useEffect(() => () => { if (reactionTimer.current) clearTimeout(reactionTimer.current); }, []);
  useEffect(() => {
    const off = onSocket('play:social', () => void refreshLobby());
    const sessionOff = onSocket('session:ended', () => void refreshLobby());
    return () => {
      off();
      sessionOff();
    };
  }, [refreshLobby]);

  const join = () => run(async () => setRoom((await api<{ item: GameRoom }>('/play/rooms/join', { method: 'POST', body: { code } })).item));
  const create = (quickMatch: boolean) => run(async () => {
    const result = await api<{ item: GameRoom }>(quickMatch ? '/play/match' : '/play/rooms', { method: 'POST', body: { game } });
    setRoom(result.item);
  });
  const action = (name: string, value?: unknown) => run(async () => {
    if (!room) return;
    setRoom((await api<{ item: GameRoom }>(`/play/rooms/${room.id}/action`, { method: 'POST', body: { action: name, value } })).item);
  });
  const breakEndsAt = room?.focus.breakEndsAt ?? lobby?.focus.breakEndsAt;
  const breakSeconds = breakEndsAt ? Math.max(0, Math.ceil((new Date(breakEndsAt).getTime() - now) / 1000)) : room?.focus.breakRemainingSeconds ?? lobby?.focus.breakRemainingSeconds ?? 0;
  const focusBlocked = Boolean((room?.focus.status ?? lobby?.focus.status) && (room?.focus.status ?? lobby?.focus.status) !== 'on_break');
  const breakEnded = Boolean((room?.focus.status ?? lobby?.focus.status) === 'on_break' && breakSeconds <= 0);

  const share = (url: string) => Share.share({ message: url });
  const inviteFriendIds = friendId ? [friendId] : [];
  const createSocial = (kind: 'challenge' | 'together' | 'garden') => run(async () => {
    const invite = { friendIds: inviteFriendIds };
    if (kind === 'challenge') {
      await api('/play/challenges', { method: 'POST', body: { ...invite, name: tr('Thử thách tuần'), kind: 'minutes', target: 300, endsAt: new Date(Date.now() + 7 * 86_400_000).toISOString() } });
    } else if (kind === 'together') {
      await api('/play/together', { method: 'POST', body: { ...invite, name: tr('Focus Together'), targetMinutes: 25 } });
    } else {
      await api('/play/gardens', { method: 'POST', body: { ...invite, name: tr('Khu vườn chung') } });
    }
    await refreshLobby();
  });

  return (
    <Screen>
      <Muted>{tr('Chơi cùng bạn bè trong giờ nghỉ; nếu giờ nghỉ kết thúc, ván đang chơi vẫn được giữ nguyên và không kéo dài giờ nghỉ.')}</Muted>
      {breakSeconds > 0 && <Card><Text style={{ color: colors.text }}>☕ {tr('Giờ nghỉ còn')} {Math.ceil(breakSeconds / 60)} {tr('phút')}{breakSeconds <= 60 ? ` · ${tr('Sắp hết giờ nghỉ; hãy hoàn thành ván rồi quay lại học.')}` : ''}</Text></Card>}
      {focusBlocked && !room && <Muted>{tr('Phiên tập trung đang chạy. Game chỉ mở trong giờ nghỉ hoặc khi không có phiên focus.')}</Muted>}
      {!!error && <Text style={s.error}>{error}</Text>}

      {room ? (
        <Card style={{ gap: 12 }}>
          <Row><View style={{ flex: 1 }}><H3>{GAMES.find((item) => item.id === room.game)?.label}</H3><Muted>{tr('Mã phòng')}: {room.code} · {room.players.length}/{room.maxPlayers}</Muted></View><Button small variant="ghost" title={tr('Chia sẻ')} onPress={() => void share(`FOCUSLY Play: ${room.code}`)} /></Row>
          <Row style={{ flexWrap: 'wrap' }}>{room.players.map((player) => <Text key={player.id} style={{ color: colors.text, padding: 6 }}>{player.online ? '🟢' : '⚪'} {player.name} · {player.score}</Text>)}</Row>
          {room.status === 'waiting' ? <View style={{ gap: 8 }}><Muted>{tr('Đang chờ người chơi khác.')}</Muted>{room.isOwner && room.players.length >= 2 && <Button title={tr('Bắt đầu')} disabled={busy} onPress={() => void run(async () => setRoom((await api<{ item: GameRoom }>(`/play/rooms/${room.id}/start`, { method: 'POST' })).item))} />}</View> :
            room.status === 'playing' ? <GameControls room={room} meId={userId} busy={busy} onAction={action} word={word} setWord={setWord} answer={answer} setAnswer={setAnswer} /> :
              <Muted>{tr('Kết quả')}: {room.players.map((player) => `${player.name} ${player.score}`).join(' · ')}</Muted>}
          {room.status === 'completed' && <Muted>{room.winnerId ? `${tr('Người thắng')}: ${room.players.find((player) => player.id === room.winnerId)?.name ?? ''}` : tr('Ván hòa hoặc đã kết thúc.')}</Muted>}
          {breakEnded && <Muted>{tr('Giờ nghỉ đã hết. Bạn có thể kết thúc ván hiện tại, nhưng không thể bắt đầu ván mới.')}</Muted>}
          <Row style={{ flexWrap: 'wrap' }}>{['👏', '😂', '🔥', '❤️', '🤔', '🎉'].map((emoji) => <Button key={emoji} small variant="ghost" title={emoji} onPress={() => void run(() => api(`/play/rooms/${room.id}/reaction`, { method: 'POST', body: { emoji } }))} />)}</Row>
          {!!reaction && <Muted>{reaction}</Muted>}
          {room.messages.slice(-5).map((message, index) => <Text key={`${message.at}-${index}`} style={{ color: colors.text, fontSize: 13 }}>{message.name}: {message.text}</Text>)}
          <TextInput value={chatText} onChangeText={setChatText} placeholder={tr('Tin nhắn trong phòng')} maxLength={240} style={{ color: colors.text, borderWidth: 1, borderColor: colors.border, padding: 10, borderRadius: 10 }} />
          <Row><Button small title={tr('Gửi')} disabled={!chatText.trim() || busy} onPress={() => void run(async () => { setRoom((await api<{ item: GameRoom }>(`/play/rooms/${room.id}/chat`, { method: 'POST', body: { text: chatText.trim() } })).item); setChatText(''); })} /><Button small variant="ghost" title={tr('Rời phòng')} onPress={() => void run(async () => { await api(`/play/rooms/${room.id}/leave`, { method: 'POST' }); setRoom(null); await refreshLobby(); })} /></Row>
        </Card>
      ) : (
        <>
          <Card style={{ gap: 10 }}>
            <H3>{tr('Tạo hoặc tham gia trò chơi')}</H3>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{GAMES.map((item) => <Pressable key={item.id} onPress={() => setGame(item.id)} style={{ padding: 8, borderRadius: 10, backgroundColor: game === item.id ? colors.marker : colors.surface2 }}><Text style={{ color: colors.text, fontWeight: game === item.id ? '800' : '500' }}>{item.label}</Text></Pressable>)}</View>
            <Row><Button title={tr('Tạo phòng')} disabled={busy || breakEnded || focusBlocked} onPress={() => void create(false)} style={{ flex: 1 }} /><Button title={tr('Đấu nhanh')} variant="secondary" disabled={busy || breakEnded || focusBlocked} onPress={() => void create(true)} style={{ flex: 1 }} /></Row>
            <TextInput value={code} onChangeText={(value) => setCode(value.toUpperCase())} placeholder={tr('Mã phòng')} maxLength={12} autoCapitalize="characters" style={{ color: colors.text, borderWidth: 1, borderColor: colors.border, padding: 10, borderRadius: 10 }} />
            <Button title={tr('Vào phòng')} variant="secondary" disabled={busy || !code.trim() || breakEnded || focusBlocked} onPress={() => void join()} />
          </Card>
          <Card style={{ gap: 10 }}><H3>{tr('Phòng đang hoạt động')}</H3>{!lobby?.rooms.length ? <Muted>{tr('Chưa tham gia phòng chơi nào.')}</Muted> : lobby.rooms.map((item) => <Button key={item.id} small variant="secondary" title={`${item.code} · ${GAMES.find((entry) => entry.id === item.game)?.label} · ${item.players}`} onPress={() => void run(() => refreshRoom(item.id))} />)}</Card>
          <Card style={{ gap: 10 }}>
            <H3>{tr('Focus Challenge · Focus Together · Shared Garden')}</H3>
            {social.friends.length > 0 && <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{social.friends.map((friend) => <Pressable key={friend.id} onPress={() => setFriendId(friendId === friend.id ? '' : friend.id)} style={{ padding: 7, borderRadius: 8, backgroundColor: friendId === friend.id ? colors.marker : colors.surface2 }}><Text style={{ color: colors.text }}>{friendId === friend.id ? '✓ ' : ''}{friend.name}</Text></Pressable>)}</View>}
            <Row style={{ flexWrap: 'wrap' }}><Button small title={tr('Tạo thử thách')} disabled={busy} onPress={() => void createSocial('challenge')} /><Button small title={tr('Focus Together')} disabled={busy || !friendId} onPress={() => void createSocial('together')} /><Button small title={tr('Tạo vườn chung')} disabled={busy || !friendId} onPress={() => void createSocial('garden')} /></Row>
            {social.challenges.map((challenge) => <Card key={challenge.id}><Row><View style={{ flex: 1 }}><Text style={{ color: colors.text, fontWeight: '700' }}>{challenge.name}</Text><Muted>{challenge.progress.value}/{challenge.progress.target} · {challenge.progress.percent}%</Muted></View>{!challenge.accepted && <Button small title={tr('Tham gia')} onPress={() => void run(async () => { await api(`/play/challenges/${challenge.id}/join`, { method: 'POST' }); await refreshLobby(); })} />}</Row></Card>)}
            {social.together.map((group) => <Card key={group.id}><Row><View style={{ flex: 1 }}><Text style={{ color: colors.text, fontWeight: '700' }}>{group.name}</Text><Muted>{group.code} · {group.members.filter((member) => member.accepted && member.contributedMinutes >= group.targetMinutes).length}/{group.members.filter((member) => member.accepted).length}</Muted></View><Button small variant="ghost" title={tr('Chia sẻ')} onPress={() => void share(`FOCUSLY Focus Together: ${group.code}`)} />{group.completedAt && <Button small title={tr('Chơi đã mở khóa')} disabled={busy} onPress={() => void run(async () => { setRoom((await api<{ item: GameRoom }>(`/play/together/${group.id}/play`, { method: 'POST', body: { game } })).item); })} />}</Row></Card>)}
            {social.gardens.map((garden) => <Card key={garden.id}><Row><View style={{ flex: 1 }}><Text style={{ color: colors.text, fontWeight: '700' }}>{garden.name}</Text><Muted>{garden.totalFocusMinutes} {tr('phút')} · {garden.energyMinutes} {tr('năng lượng')} · {garden.plots.length}/36</Muted></View><Button small variant="ghost" title={tr('Chia sẻ')} onPress={() => void share(`FOCUSLY Shared Garden: ${garden.code}`)} /><Button small variant="ghost" title={tr('Tham quan')} disabled={busy} onPress={() => void run(async () => setGardenVisit((await api<{ item: GardenVisit }>(`/play/gardens/${garden.id}`)).item))} />{garden.energyMinutes >= 60 && garden.plots.length < 36 && <Button small title={tr('Trồng')} disabled={busy} onPress={() => void run(async () => { const i = Array.from({ length: 36 }, (_, index) => index).find((index) => !garden.plots.some((plot) => plot.i === index)); await api(`/play/gardens/${garden.id}/plant`, { method: 'POST', body: { i, kind: 'sprout' } }); await refreshLobby(); })} />}</Row></Card>)}
            {gardenVisit && <Card style={{ gap: 8 }}><H3>{gardenVisit.name}</H3><Muted>{gardenVisit.totalFocusMinutes} {tr('phút tập trung')} · {gardenVisit.energyMinutes} {tr('năng lượng')} · {gardenVisit.members.map((member) => member.name).join(', ')}</Muted><View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{Array.from({ length: 36 }, (_, index) => { const plot = gardenVisit.plots.find((item) => item.i === index); return <Text key={index} style={{ width: '16.66%', aspectRatio: 1, textAlign: 'center', textAlignVertical: 'center', backgroundColor: '#a7dc93', color: colors.text, overflow: 'hidden' }}>{plot ? (plot.kind === 'flower' ? '🌷' : plot.kind === 'tree' ? '🌳' : '🌱') : '·'}</Text>; })}</View></Card>}
            <TextInput value={socialCode} onChangeText={(value) => setSocialCode(value.toUpperCase())} placeholder={tr('Mã Focus Together hoặc Shared Garden')} maxLength={12} style={{ color: colors.text, borderWidth: 1, borderColor: colors.border, padding: 10, borderRadius: 10 }} />
            <Row><Button small variant="secondary" title={tr('Vào Focus Together')} disabled={busy || !socialCode} onPress={() => void run(async () => { await api('/play/together/join', { method: 'POST', body: { code: socialCode } }); await refreshLobby(); })} /><Button small variant="secondary" title={tr('Vào Shared Garden')} disabled={busy || !socialCode} onPress={() => void run(async () => { await api('/play/gardens/join', { method: 'POST', body: { code: socialCode } }); await refreshLobby(); })} /></Row>
          </Card>
          <Card style={{ gap: 8 }}><H3>{tr('Bảng xếp hạng bạn bè · 7 ngày')}</H3>{social.leaderboard.map((row) => <Muted key={row.id}>{row.me ? `${row.name} (${tr('Bạn')})` : row.name} · {row.wins} {tr('thắng')} / {row.played}</Muted>)}</Card>
          <Card style={{ gap: 8 }}><H3>{tr('Lịch sử trận đấu')}</H3>{social.history.length ? social.history.slice(0, 10).map((match) => <Muted key={match.id}>{GAMES.find((item) => item.id === match.game)?.label ?? match.game} · {match.score} · {match.winnerId ? tr('Có người thắng') : tr('Hòa')}</Muted>) : <Muted>{tr('Chưa có trận nào.')}</Muted>}</Card>
        </>
      )}
    </Screen>
  );
}

function GameControls({ room, meId, busy, onAction, word, setWord, answer, setAnswer }: {
  room: GameRoom; meId: string; busy: boolean; onAction: (action: string, value?: unknown) => void;
  word: string; setWord: (value: string) => void; answer: string; setAnswer: (value: string) => void;
}) {
  const state = room.state;
  if (!state) return null;
  const meIndex = room.players.findIndex((player) => player.id === meId);
  const disabled = busy || room.status !== 'playing';
  const myTurn = room.game === 'memory' ? state.turnIndex === meIndex : !state.turn || state.turn === meId;
  const action = (name: string, value?: unknown) => onAction(name, value);
  if (room.game === 'tictactoe') return <View style={{ gap: 8 }}><Muted>{myTurn ? tr('Lượt của bạn') : tr('Đang chờ đối thủ…')}</Muted><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{(state.board ?? []).map((cell, index) => <Button key={index} small variant="secondary" title={cell ?? '·'} disabled={disabled || !myTurn || Boolean(cell)} onPress={() => action('move', index)} style={{ width: '31%' }} />)}</View></View>;
  if (room.game === 'connect4') return <View style={{ gap: 8 }}><Row>{Array.from({ length: 7 }, (_, index) => <Button key={index} small variant="ghost" title="↓" disabled={disabled || !myTurn} onPress={() => action('drop', index)} />)}</Row><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 2 }}>{(state.board ?? []).map((cell, index) => <View key={index} style={{ width: '13.5%', aspectRatio: 1, borderRadius: 30, backgroundColor: cell === 'R' ? '#e05b50' : cell === 'Y' ? '#edc942' : colors.surface2 }} />)}</View></View>;
  if (room.game === 'rps') return <View style={{ gap: 8 }}><Muted>{tr('Vòng {0}', state.round ?? 1)}</Muted>{(['rock', 'paper', 'scissors'] as const).map((value) => <Button key={value} variant="secondary" title={`${value === 'rock' ? '✊' : value === 'paper' ? '✋' : '✌️'} ${tr(value)}`} disabled={disabled || Boolean(state.picks?.includes(meId))} onPress={() => action('pick', value)} />)}</View>;
  if (room.game === 'quiz') return <View style={{ gap: 8 }}><H3>{state.questions?.[0]?.prompt}</H3>{state.questions?.[0]?.options.map((option, index) => <Button key={option} variant="secondary" title={option} disabled={disabled || Boolean(state.answered?.includes(meId))} onPress={() => action('answer', index)} />)}</View>;
  if (room.game === 'memory') return <View style={{ gap: 6 }}><Muted>{myTurn ? tr('Lượt của bạn') : tr('Đang chờ người chơi khác…')}</Muted><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 5 }}>{(state.cards ?? []).map((card, index) => <Button key={index} small variant="secondary" title={card ?? '❔'} disabled={disabled || !myTurn || Boolean(state.opened?.includes(index)) || Boolean(state.matched?.includes(index))} onPress={() => action('flip', index)} style={{ width: '22%' }} />)}</View></View>;
  if (room.game === 'word') return <View style={{ gap: 8 }}><Muted>{tr('Chữ cái')}: {state.letters} · {tr('Còn {0} giây', state.remainingSeconds ?? 0)}</Muted><TextInput value={word} onChangeText={setWord} autoCapitalize="none" maxLength={10} placeholder={tr('Từ tiếng Anh')} style={{ color: colors.text, borderWidth: 1, borderColor: colors.border, padding: 10, borderRadius: 10 }} /><Row><Button title={tr('Gửi từ')} disabled={disabled || Boolean(state.passed?.includes(meId))} onPress={() => { action('word', word); setWord(''); }} /><Button variant="ghost" title={tr('Bỏ lượt')} disabled={disabled || Boolean(state.passed?.includes(meId))} onPress={() => action('pass')} /></Row></View>;
  if (room.game === 'number') return <View style={{ gap: 8 }}><H3>{state.a} {state.op} {state.b} = ?</H3><TextInput value={answer} onChangeText={setAnswer} keyboardType="numeric" placeholder={tr('Đáp án')} style={{ color: colors.text, borderWidth: 1, borderColor: colors.border, padding: 10, borderRadius: 10 }} /><Button title={tr('Trả lời')} disabled={disabled || !answer || Boolean(state.answers?.includes(meId))} onPress={() => { action('answer', Number(answer)); setAnswer(''); }} /></View>;
  return <View style={{ gap: 8 }}><H3>{state.question}</H3><Muted>{tr('Manh mối của bạn')}: {state.clue}</Muted><TextInput value={answer} onChangeText={setAnswer} placeholder={tr('Câu trả lời')} style={{ color: colors.text, borderWidth: 1, borderColor: colors.border, padding: 10, borderRadius: 10 }} /><Button title={tr('Đoán')} disabled={disabled || Boolean(state.solved)} onPress={() => { action('answer', answer); setAnswer(''); }} /><Muted>{tr('Lần thử chưa đúng')}: {state.attempts ?? 0}</Muted></View>;
}
