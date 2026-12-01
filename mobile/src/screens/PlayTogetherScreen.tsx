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
import { colors, isDark } from '../theme';
import { tr } from '../i18n';
import { SoloGame, type SoloGameId } from './SoloGame';
import { ChallengesPanel, FriendPicker, SharedGardensPanel } from './PlaySocial';

type GameId = 'tictactoe' | 'rps' | 'quiz' | 'memory' | 'connect4' | 'word' | 'number' | 'team_puzzle' | 'gomoku' | 'dots' | 'typerace' | 'hangman';
/** Trò có bản chơi một mình (SoloGame) */
const SOLO_IDS: GameId[] = ['tictactoe', 'rps', 'quiz', 'memory', 'connect4', 'word', 'number', 'team_puzzle'];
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
  last?: number | null;
  lines?: (string | null)[];
  boxes?: (string | null)[];
  rows?: number;
  cols?: number;
  text?: string;
  finished?: Record<string, number>;
  mask?: (string | null)[];
  hint?: string;
  guessed?: string[];
  wrong?: number;
  maxWrong?: number;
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
type SocialState = {
  history: { id: string; game: GameId; winnerId: string | null; score: number }[];
  leaderboard: { id: string; name: string; wins: number; played: number; me: boolean }[];
};

const GAMES: { id: GameId; emoji: string; label: string; desc: string; players: string }[] = [
  { id: 'tictactoe', emoji: '⭕', label: 'Cờ caro 3x3', desc: 'Xếp 3 ô thẳng hàng trước đối thủ.', players: '2' },
  { id: 'rps', emoji: '✊', label: 'Oẳn tù tì', desc: 'Chọn bí mật, cùng lật – ai thắng nhiều vòng hơn?', players: '2' },
  { id: 'quiz', emoji: '🧠', label: 'Đố vui nhanh', desc: 'Trả lời nhanh và đúng để ghi điểm.', players: '2–6' },
  { id: 'memory', emoji: '🃏', label: 'Đấu trí nhớ', desc: 'Thay phiên lật thẻ, ai nhớ giỏi hơn?', players: '2–4' },
  { id: 'connect4', emoji: '🔴', label: 'Nối 4', desc: 'Thả quân, nối 4 quân liền nhau để thắng.', players: '2' },
  { id: 'word', emoji: '🔤', label: 'Đấu từ', desc: 'Ghép chữ cái thành nhiều từ nhất có thể.', players: '2–6' },
  { id: 'number', emoji: '🔢', label: 'Thử thách số', desc: 'Tính nhẩm thật nhanh qua 5 vòng.', players: '2–6' },
  { id: 'team_puzzle', emoji: '🤝', label: 'Giải đố đồng đội', desc: 'Mỗi người một manh mối, cùng giải câu đố.', players: '2–4' },
  { id: 'gomoku', emoji: '❌', label: 'Cờ caro 10x10', desc: 'Bàn lớn, nối đủ 5 quân liên tiếp để thắng.', players: '2' },
  { id: 'dots', emoji: '🔲', label: 'Nối điểm', desc: 'Nối các chấm, khép ô vuông nào thì ô đó là của bạn.', players: '2–4' },
  { id: 'typerace', emoji: '⌨️', label: 'Đua gõ phím', desc: 'Cùng gõ một câu – ai về đích nhanh nhất?', players: '2–6' },
  { id: 'hangman', emoji: '🔠', label: 'Đoán chữ', desc: 'Thay phiên đoán chữ cái của từ bí ẩn trước khi hết lượt sai.', players: '2–4' },
];
const PCOLORS = ['#ef6f6c', '#3366cc', '#3fae7a', '#b06fd8'];
const TOGETHER = '#ef6f6c';

export function PlayTogetherScreen({ embedded = false }: { embedded?: boolean } = {}) {
  const route = useRoute<RouteProp<AppStackParams, 'PlayTogether'>>();
  const userId = useAuth((state) => state.user?.id ?? '');
  const [room, setRoom] = useState<GameRoom | null>(null);
  const [lobby, setLobby] = useState<{ focus: GameRoom['focus']; rooms: { id: string; code: string; game: GameId; status: string; players: number }[] } | null>(null);
  const [social, setSocial] = useState<SocialState>({ history: [], leaderboard: [] });
  const [game, setGame] = useState<GameId>('tictactoe');
  const [selectedGame, setSelectedGame] = useState<GameId | null>(null);
  const [section, setSection] = useState<'rooms' | 'challenges' | 'gardens'>(route.params?.challengeId ? 'challenges' : route.params?.gardenCode ? 'gardens' : 'rooms');
  const [inviting, setInviting] = useState(false);
  const [soloGame, setSoloGame] = useState<GameId | null>(null);
  const [code, setCode] = useState(route.params?.code ?? '');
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
      const [l, h, board] = await Promise.all([
        api<{ focus: GameRoom['focus']; rooms: { id: string; code: string; game: GameId; status: string; players: number }[] }>('/play/lobby'),
        api<{ items: SocialState['history'] }>('/play/history'),
        api<{ rows: SocialState['leaderboard'] }>('/play/leaderboard'),
      ]);
      setLobby({ focus: l.focus, rooms: l.rooms });
      setSocial({ history: h.items, leaderboard: board.rows });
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

  const content = (
    <>
      <Muted>{tr('Chơi cùng bạn bè trong giờ nghỉ; nếu giờ nghỉ kết thúc, ván đang chơi vẫn được giữ nguyên và không kéo dài giờ nghỉ.')}</Muted>
      {breakSeconds > 0 && <Card><Text style={{ color: colors.text }}>☕ {tr('Giờ nghỉ còn')} {Math.ceil(breakSeconds / 60)} {tr('phút')}{breakSeconds <= 60 ? ` · ${tr('Sắp hết giờ nghỉ; hãy hoàn thành ván rồi quay lại học.')}` : ''}</Text></Card>}
      {focusBlocked && !room && <Muted>{tr('Phiên tập trung đang chạy. Game chỉ mở trong giờ nghỉ hoặc khi không có phiên focus.')}</Muted>}
      {!!error && <Text style={s.error}>{error}</Text>}

      {room ? (
        <Card style={{ gap: 12 }}>
          <Row><View style={{ flex: 1 }}><H3>{tr(GAMES.find((item) => item.id === room.game)?.label ?? '')}</H3><Muted>{tr('Mã phòng')}: {room.code} · {room.players.length}/{room.maxPlayers}</Muted></View>{room.status === 'waiting' && <Button small title={`+ ${tr('Mời bạn')}`} onPress={() => setInviting(true)} />}<Button small variant="ghost" title={tr('Chia sẻ')} onPress={() => void share(`FOCUSLY Play: ${room.code}`)} /></Row>
          <FriendPicker open={inviting} title={tr('Mời bạn vào phòng')} exclude={room.players.map((p) => p.id)} onClose={() => setInviting(false)} onPick={async (ids) => { for (const friendId of ids) await api(`/play/rooms/${room.id}/invite`, { method: 'POST', body: { friendId } }); }} />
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
      ) : soloGame ? <SoloGame game={soloGame as SoloGameId} onBack={() => setSoloGame(null)} /> : (
        <>
          <View style={{ flexDirection: 'row', gap: 6, padding: 3, borderRadius: 12, backgroundColor: colors.surface2, borderWidth: 1, borderColor: colors.border }}>
            {([['rooms', '🎲', 'Phòng chơi'], ['challenges', '🏁', 'Thử thách'], ['gardens', '🏡', 'Vườn chung']] as const).map(([id, emoji, label]) => (
              <Pressable key={id} accessibilityRole="tab" accessibilityState={{ selected: section === id }} onPress={() => setSection(id)} style={{ flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: 9, backgroundColor: section === id ? colors.surface : 'transparent', borderWidth: section === id ? 1 : 0, borderColor: colors.text }}>
                <Text style={{ fontSize: 13, fontWeight: section === id ? '800' : '600', color: section === id ? colors.text : colors.text2 }} numberOfLines={1}>{emoji} {tr(label)}</Text>
              </Pressable>
            ))}
          </View>
          {section === 'challenges' ? <ChallengesPanel userId={userId} /> : section === 'gardens' ? <SharedGardensPanel /> : (
        <>
          <Card style={{ gap: 10 }}>
            <H3>{tr('Tham gia bằng mã')}</H3>
            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
              <TextInput value={code} onChangeText={(value) => setCode(value.toUpperCase())} placeholder={tr('Nhập mã phòng')} placeholderTextColor={colors.text2} maxLength={12} autoCapitalize="characters" style={{ flex: 1, color: colors.text, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 10, paddingVertical: 8, borderRadius: 10 }} />
              <Button small variant="secondary" title={tr('Vào phòng')} disabled={busy || !code.trim() || breakEnded || focusBlocked} onPress={() => void join()} />
            </View>
          </Card>
          <H3>{tr('Chọn trò chơi')}</H3>
          {GAMES.map((item) => {
            const on = selectedGame === item.id;
            return (
              <View key={item.id} style={{ borderRadius: 14, borderWidth: 1.5, borderColor: on ? colors.text : colors.border, backgroundColor: colors.surface, overflow: 'hidden' }}>
                <Pressable accessibilityRole="button" accessibilityState={{ expanded: on }} onPress={() => { setGame(item.id); setSelectedGame(on ? null : item.id); }} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, backgroundColor: on ? TOGETHER + '1f' : 'transparent', opacity: pressed ? 0.85 : 1 })}>
                  <View style={{ width: 42, height: 42, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: TOGETHER + '26' }}><Text style={{ fontSize: 22 }}>{item.emoji}</Text></View>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={{ color: colors.text, fontWeight: '800', fontSize: 15 }}>{tr(item.label)}</Text>
                    <Text style={{ color: colors.text2, fontSize: 12.5 }} numberOfLines={2}>{tr(item.desc)}</Text>
                  </View>
                  <Text style={{ color: colors.text2, fontSize: 12 }}>👥 {item.players}</Text>
                  <Text style={{ color: colors.text2, fontSize: 16 }}>{on ? '✕' : '›'}</Text>
                </Pressable>
                {on && (
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, padding: 12, paddingTop: 4 }}>
                    <Button small title={tr('Tạo phòng')} disabled={busy || breakEnded || focusBlocked} onPress={() => void create(false)} style={{ flexGrow: 1 }} />
                    <Button small variant="secondary" title={tr('Đấu nhanh')} disabled={busy || breakEnded || focusBlocked} onPress={() => void create(true)} style={{ flexGrow: 1 }} />
                    {SOLO_IDS.includes(item.id) && <Button small variant="ghost" title={tr('Chơi một mình')} disabled={busy || breakEnded || focusBlocked} onPress={() => setSoloGame(item.id as SoloGameId)} style={{ flexGrow: 1 }} />}
                  </View>
                )}
              </View>
            );
          })}
          <Card style={{ gap: 10 }}><H3>{tr('Phòng đang hoạt động')}</H3>{!lobby?.rooms.length ? <Muted>{tr('Chưa tham gia phòng chơi nào.')}</Muted> : lobby.rooms.map((item) => <Button key={item.id} small variant="secondary" title={`${item.code} · ${tr(GAMES.find((entry) => entry.id === item.game)?.label ?? '')} · ${item.players}`} onPress={() => void run(() => refreshRoom(item.id))} />)}</Card>
          <Card style={{ gap: 8 }}><H3>{tr('Bảng xếp hạng bạn bè · 7 ngày')}</H3>{social.leaderboard.map((row) => <Muted key={row.id}>{row.me ? `${row.name} (${tr('Bạn')})` : row.name} · {row.wins} {tr('thắng')} / {row.played}</Muted>)}</Card>
          <Card style={{ gap: 8 }}><H3>{tr('Lịch sử trận đấu')}</H3>{social.history.length ? social.history.slice(0, 10).map((match) => <Muted key={match.id}>{tr(GAMES.find((item) => item.id === match.game)?.label ?? match.game)} · {match.score} · {match.winnerId ? tr('Có người thắng') : tr('Hòa')}</Muted>) : <Muted>{tr('Chưa có trận nào.')}</Muted>}</Card>
        </>
          )}
        </>
      )}
    </>
  );
  return embedded ? content : <Screen>{content}</Screen>;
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
  if (room.game === 'gomoku') return <View style={{ gap: 8 }}><Muted>{myTurn ? tr('Lượt của bạn') : tr('Đang chờ đối thủ…')} · {tr('Nối 5 quân liên tiếp')}</Muted><View style={{ flexDirection: 'row', flexWrap: 'wrap', borderWidth: 1, borderColor: colors.text, borderRadius: 8, overflow: 'hidden', backgroundColor: isDark ? '#3b3222' : '#f3e3bf' }}>{(state.board ?? []).map((cell, index) => <Pressable key={index} disabled={disabled || !myTurn || Boolean(cell)} onPress={() => action('move', index)} style={{ width: '10%', aspectRatio: 1, alignItems: 'center', justifyContent: 'center', borderRightWidth: 0.5, borderBottomWidth: 0.5, borderColor: 'rgba(0,0,0,0.2)', backgroundColor: state.last === index ? 'rgba(255,217,74,0.55)' : 'transparent' }}><Text style={{ fontSize: 15, fontWeight: '900', color: cell === 'X' ? '#d64545' : '#3366cc' }}>{cell === 'X' ? '✕' : cell === 'O' ? '◯' : ''}</Text></Pressable>)}</View></View>;
  if (room.game === 'dots') return <DotsBoard room={room} meId={meId} disabled={disabled} onAction={onAction} />;
  if (room.game === 'typerace') return <TypeRace room={room} meId={meId} disabled={disabled} onAction={onAction} />;
  if (room.game === 'hangman') {
    const turnId = room.players[(state.turnIndex ?? 0) % room.players.length]?.id;
    const mine = turnId === meId;
    const left = (state.maxWrong ?? 6) - (state.wrong ?? 0);
    return <View style={{ gap: 10, alignItems: 'center' }}>
      <Muted>💡 {state.hint}</Muted>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, justifyContent: 'center' }}>{(state.mask ?? []).map((ch, i) => <View key={i} style={{ width: 30, height: 38, borderBottomWidth: 3, borderColor: colors.text, alignItems: 'center', justifyContent: 'center' }}><Text style={{ fontSize: 22, fontWeight: '900', color: colors.text }}>{ch ?? ''}</Text></View>)}</View>
      <Muted>{'❤️'.repeat(Math.max(0, left))}{'🤍'.repeat(Math.max(0, state.wrong ?? 0))} · {mine ? tr('Lượt của bạn') : tr('Lượt của {0}', room.players.find((p) => p.id === turnId)?.name ?? '')}</Muted>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 5, justifyContent: 'center' }}>{'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').map((l) => { const used = state.guessed?.includes(l); const hit = used && state.mask?.includes(l); return <Pressable key={l} disabled={disabled || !mine || used} onPress={() => action('guess', l)} style={{ width: '12.4%', aspectRatio: 1.1, borderRadius: 8, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.border, backgroundColor: hit ? colors.successSoft : used ? colors.surface2 : colors.surface, opacity: used && !hit ? 0.45 : 1 }}><Text style={{ fontWeight: '800', color: colors.text }}>{l}</Text></Pressable>; })}</View>
      <Muted>{tr('Điểm')}: {room.players.map((p) => `${p.name} ${state.scores?.[p.id] ?? 0}`).join(' · ')}</Muted>
    </View>;
  }
  if (room.game === 'connect4') return <View style={{ gap: 8 }}><View style={{ flexDirection: 'row', gap: 2 }}>{Array.from({ length: 7 }, (_, index) => <Button key={index} small variant="ghost" title="↓" disabled={disabled || !myTurn} onPress={() => action('drop', index)} style={{ width: '13.5%' }} />)}</View><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 2 }}>{(state.board ?? []).map((cell, index) => <View key={index} style={{ width: '13.5%', aspectRatio: 1, borderRadius: 30, backgroundColor: cell === 'R' ? '#e05b50' : cell === 'Y' ? '#edc942' : colors.surface2 }} />)}</View></View>;
  if (room.game === 'rps') return <View style={{ gap: 8 }}><Muted>{tr('Vòng {0}', state.round ?? 1)}</Muted>{(['rock', 'paper', 'scissors'] as const).map((value) => <Button key={value} variant="secondary" title={`${value === 'rock' ? '✊' : value === 'paper' ? '✋' : '✌️'} ${tr(value)}`} disabled={disabled || Boolean(state.picks?.includes(meId))} onPress={() => action('pick', value)} />)}</View>;
  if (room.game === 'quiz') return <View style={{ gap: 8 }}><H3>{state.questions?.[0]?.prompt}</H3>{state.questions?.[0]?.options.map((option, index) => <Button key={option} variant="secondary" title={option} disabled={disabled || Boolean(state.answered?.includes(meId))} onPress={() => action('answer', index)} />)}</View>;
  if (room.game === 'memory') return <View style={{ gap: 6 }}><Muted>{myTurn ? tr('Lượt của bạn') : tr('Đang chờ người chơi khác…')}</Muted><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 5 }}>{(state.cards ?? []).map((card, index) => <Button key={index} small variant="secondary" title={card ?? '❔'} disabled={disabled || !myTurn || Boolean(state.opened?.includes(index)) || Boolean(state.matched?.includes(index))} onPress={() => action('flip', index)} style={{ width: '22%' }} />)}</View></View>;
  if (room.game === 'word') return <View style={{ gap: 8 }}><Muted>{tr('Chữ cái')}: {state.letters} · {tr('Còn {0} giây', state.remainingSeconds ?? 0)}</Muted><TextInput value={word} onChangeText={setWord} autoCapitalize="none" maxLength={10} placeholder={tr('Từ tiếng Anh')} style={{ color: colors.text, borderWidth: 1, borderColor: colors.border, padding: 10, borderRadius: 10 }} /><Row><Button title={tr('Gửi từ')} disabled={disabled || Boolean(state.passed?.includes(meId))} onPress={() => { action('word', word); setWord(''); }} /><Button variant="ghost" title={tr('Bỏ lượt')} disabled={disabled || Boolean(state.passed?.includes(meId))} onPress={() => action('pass')} /></Row></View>;
  if (room.game === 'number') return <View style={{ gap: 8 }}><H3>{state.a} {state.op} {state.b} = ?</H3><TextInput value={answer} onChangeText={setAnswer} keyboardType="numeric" placeholder={tr('Đáp án')} style={{ color: colors.text, borderWidth: 1, borderColor: colors.border, padding: 10, borderRadius: 10 }} /><Button title={tr('Trả lời')} disabled={disabled || !answer || Boolean(state.answers?.includes(meId))} onPress={() => { action('answer', Number(answer)); setAnswer(''); }} /></View>;
  return <View style={{ gap: 8 }}><H3>{state.question}</H3><Muted>{tr('Manh mối của bạn')}: {state.clue}</Muted><TextInput value={answer} onChangeText={setAnswer} placeholder={tr('Câu trả lời')} style={{ color: colors.text, borderWidth: 1, borderColor: colors.border, padding: 10, borderRadius: 10 }} /><Button title={tr('Đoán')} disabled={disabled || Boolean(state.solved)} onPress={() => { action('answer', answer); setAnswer(''); }} /><Muted>{tr('Lần thử chưa đúng')}: {state.attempts ?? 0}</Muted></View>;
}

function DotsBoard({ room, meId, disabled, onAction }: { room: GameRoom; meId: string; disabled: boolean; onAction: (action: string, value?: unknown) => void }) {
  const state = room.state!;
  const R = state.rows ?? 3;
  const C = state.cols ?? 4;
  const H = (R + 1) * C;
  const turnId = room.players[(state.turnIndex ?? 0) % room.players.length]?.id;
  const mine = turnId === meId;
  const colorOf = (id?: string | null) => (id ? PCOLORS[Math.max(0, room.players.findIndex((p) => p.id === id)) % 4] : colors.border);
  const DOT = 12;
  const rows = [];
  for (let r = 0; r <= 2 * R; r++) {
    const cells = [];
    for (let c = 0; c <= 2 * C; c++) {
      const flex = c % 2 === 0 ? undefined : 1;
      const w = c % 2 === 0 ? DOT : undefined;
      if (r % 2 === 0 && c % 2 === 0) cells.push(<View key={c} style={{ width: DOT, height: DOT, borderRadius: DOT / 2, backgroundColor: colors.text }} />);
      else if (r % 2 === 0) {
        const li = (r / 2) * C + (c - 1) / 2;
        const owner = state.lines?.[li];
        cells.push(<Pressable key={c} hitSlop={10} disabled={disabled || !mine || Boolean(owner)} onPress={() => onAction('line', li)} style={{ flex, height: DOT, justifyContent: 'center', paddingHorizontal: 2 }}><View style={{ height: 6, borderRadius: 3, backgroundColor: colorOf(owner) }} /></Pressable>);
      } else if (c % 2 === 0) {
        const li = H + ((r - 1) / 2) * (C + 1) + c / 2;
        const owner = state.lines?.[li];
        cells.push(<Pressable key={c} hitSlop={10} disabled={disabled || !mine || Boolean(owner)} onPress={() => onAction('line', li)} style={{ width: w, alignItems: 'center', paddingVertical: 2 }}><View style={{ width: 6, flex: 1, borderRadius: 3, backgroundColor: colorOf(owner) }} /></Pressable>);
      } else {
        const owner = state.boxes?.[((r - 1) / 2) * C + (c - 1) / 2];
        cells.push(<View key={c} style={{ flex, margin: 4, borderRadius: 6, alignItems: 'center', justifyContent: 'center', backgroundColor: owner ? colorOf(owner) : 'transparent' }}><Text style={{ color: '#fff', fontWeight: '900' }}>{owner ? (room.players.find((p) => p.id === owner)?.name ?? '?').slice(0, 1).toUpperCase() : ''}</Text></View>);
      }
    }
    rows.push(<View key={r} style={{ flexDirection: 'row', alignItems: 'stretch', height: r % 2 === 0 ? DOT : 58 }}>{cells}</View>);
  }
  return <View style={{ gap: 10 }}>
    <Muted>{mine ? tr('Lượt của bạn – khép được ô thì đi tiếp') : tr('Lượt của {0}', room.players.find((p) => p.id === turnId)?.name ?? '')}</Muted>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{room.players.map((p) => <Text key={p.id} style={{ color: colors.text, fontWeight: '700', borderLeftWidth: 4, borderColor: colorOf(p.id), paddingLeft: 6 }}>{p.name} · {state.scores?.[p.id] ?? 0}</Text>)}</View>
    <View style={{ padding: 6 }}>{rows}</View>
  </View>;
}

function TypeRace({ room, meId, disabled, onAction }: { room: GameRoom; meId: string; disabled: boolean; onAction: (action: string, value?: unknown) => void }) {
  const state = room.state!;
  const [typed, setTyped] = useState('');
  const text = state.text ?? '';
  const done = state.finished?.[meId] !== undefined;
  let ok = 0;
  while (ok < typed.length && typed[ok] === text[ok]) ok++;
  const wrong = typed.length > ok;
  return <View style={{ gap: 10 }}>
    <Muted>⏱ {tr('Còn {0} giây', state.remainingSeconds ?? 0)} · {tr('Gõ chính xác câu bên dưới, kể cả dấu câu.')}</Muted>
    <Text style={{ fontSize: 18, lineHeight: 28, padding: 12, borderRadius: 12, backgroundColor: colors.surface2, color: colors.text }}>
      <Text style={{ color: colors.success }}>{text.slice(0, ok)}</Text>
      <Text style={{ backgroundColor: wrong ? colors.dangerSoft : colors.marker, color: wrong ? colors.danger : colors.onMarker }}>{text.slice(ok, ok + 1)}</Text>
      <Text>{text.slice(ok + 1)}</Text>
    </Text>
    {done ? <Text style={{ color: colors.text, fontWeight: '800' }}>🏁 {tr('Bạn đã về đích sau {0} giây!', ((state.finished?.[meId] ?? 0) / 1000).toFixed(1))}</Text> :
      <TextInput value={typed} editable={!disabled} autoFocus autoCorrect={false} autoCapitalize="none" contextMenuHidden placeholder={tr('Bắt đầu gõ…')} placeholderTextColor={colors.text2}
        onChangeText={(v) => { setTyped(v); if (v.trim() === text.trim()) onAction('finish', v); }}
        style={{ color: colors.text, borderWidth: 1.5, borderColor: wrong ? colors.danger : colors.border, padding: 10, borderRadius: 10 }} />}
    {room.players.map((p) => { const t = state.finished?.[p.id]; return <Row key={p.id} style={{ flexWrap: 'nowrap' }}><Text style={{ flex: 1, color: colors.text }}>{t !== undefined ? '🏁' : '⌨️'} {p.id === meId ? tr('Bạn') : p.name}</Text><Muted>{t !== undefined ? `${(t / 1000).toFixed(1)}s · ${state.scores?.[p.id] ?? 0} ${tr('điểm')}` : tr('Đang gõ…')}</Muted></Row>; })}
  </View>;
}
