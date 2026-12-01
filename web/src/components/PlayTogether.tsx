'use client';

import { FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { errorMessage, get, post } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useSocketEvent } from '@/lib/socket';
import { tr } from '@/lib/i18n';

type GameId = 'tictactoe' | 'rps' | 'quiz' | 'memory' | 'connect4' | 'word' | 'number' | 'team_puzzle';
type RoomState = {
  board?: (string | null)[];
  turn?: string;
  winner?: string | null;
  draw?: boolean;
  picks?: string[];
  round?: number;
  rounds?: number;
  bestOf?: number;
  questions?: { prompt: string; options: string[] }[];
  scores?: Record<string, number>;
  answered?: string[];
  lastAnswer?: { correct: number; points: Record<string, number> } | null;
  cards?: (string | null)[];
  opened?: number[];
  matched?: number[];
  turnIndex?: number;
  letters?: string;
  words?: Record<string, string[]>;
  remainingSeconds?: number;
  a?: number;
  b?: number;
  op?: string;
  answers?: string[];
  passed?: string[];
  question?: string;
  clue?: string;
  solved?: boolean;
  attempts?: number;
};
type Room = {
  id: string;
  code: string;
  game: GameId;
  status: 'waiting' | 'playing' | 'completed';
  isOwner: boolean;
  maxPlayers: number;
  players: { id: string; name: string; avatarUrl: string | null; score: number; online: boolean }[];
  state: RoomState | null;
  winnerId: string | null;
  messages: { user: string; name: string; text: string; at: string }[];
  focus: { status: string | null; breakRemainingSeconds: number; breakEndsAt: string | null };
};
type Challenge = { id: string; name: string; kind: string; target: number; accepted: boolean; endsAt: string; progress: { value: number; target: number; percent: number } };
type Friend = { id: string; name: string; status: string };
type SocialData = {
  friends: Friend[];
  challenges: Challenge[];
  together: { id: string; code: string; name: string; targetMinutes: number; endsAt: string; completedAt: string | null; members: { id: string; accepted: boolean; contributedMinutes: number }[] }[];
  gardens: { id: string; code: string; name: string; energyMinutes: number; totalFocusMinutes: number; plots: { i: number; kind: string }[] }[];
  history: { id: string; game: GameId; winnerId: string | null; score: number; endedAt: string }[];
  leaderboard: { id: string; name: string; wins: number; played: number; me: boolean }[];
};

const GAME_LIST: { id: GameId; title: string; emoji: string }[] = [
  { id: 'tictactoe', title: 'Tic Tac Toe', emoji: '⭕' },
  { id: 'rps', title: 'Oẳn tù tì', emoji: '✊' },
  { id: 'quiz', title: 'Quick Quiz', emoji: '🧠' },
  { id: 'memory', title: 'Memory Battle', emoji: '🃏' },
  { id: 'connect4', title: 'Connect 4', emoji: '🔴' },
  { id: 'word', title: 'Word Battle', emoji: '🔤' },
  { id: 'number', title: 'Number Challenge', emoji: '🔢' },
  { id: 'team_puzzle', title: 'Team Puzzle', emoji: '🤝' },
];

export function PlayTogether() {
  const router = useRouter();
  const params = useSearchParams();
  const userId = useAuth((state) => state.user?.id ?? '');
  const [room, setRoom] = useState<Room | null>(null);
  const [lobby, setLobby] = useState<{ focus: Room['focus']; rooms: { id: string; code: string; game: GameId; status: string; players: number }[] } | null>(null);
  const [social, setSocial] = useState<SocialData>({ friends: [], challenges: [], together: [], gardens: [], history: [], leaderboard: [] });
  const [game, setGame] = useState<GameId>('tictactoe');
  const [code, setCode] = useState('');
  const [word, setWord] = useState('');
  const [answer, setAnswer] = useState('');
  const [chatText, setChatText] = useState('');
  const [reaction, setReaction] = useState('');
  const reactionTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const refreshLobby = useCallback(async () => {
    try {
      const [l, f, c, t, g, h, board] = await Promise.all([
        get<{ focus: Room['focus']; rooms: { id: string; code: string; game: GameId; status: string; players: number }[] }>('/play/lobby'),
        get<{ items: Friend[] }>('/social/friends'),
        get<{ items: Challenge[] }>('/play/challenges'),
        get<{ items: SocialData['together'] }>('/play/together'),
        get<{ items: SocialData['gardens'] }>('/play/gardens'),
        get<{ items: SocialData['history'] }>('/play/history'),
        get<{ rows: SocialData['leaderboard'] }>('/play/leaderboard'),
      ]);
      setLobby({ focus: l.focus, rooms: l.rooms });
      setSocial({ friends: f.items.filter((friend) => friend.status === 'accepted'), challenges: c.items, together: t.items, gardens: g.items, history: h.items, leaderboard: board.rows });
    } catch (e) {
      setError(errorMessage(e));
    }
  }, []);

  const loadRoom = useCallback(async (id: string) => {
    const response = await get<{ item: Room }>(`/play/rooms/${id}`);
    setRoom(response.item);
  }, []);

  useEffect(() => {
    void refreshLobby();
  }, [refreshLobby]);
  useEffect(() => {
    const codeParam = params.get('code');
    const roomParam = params.get('room');
    const challenge = params.get('challenge');
    const together = params.get('together');
    const garden = params.get('garden');
    if (codeParam) void run(() => post<{ item: Room }>('/play/rooms/join', { code: codeParam }).then((result) => setRoom(result.item)));
    else if (roomParam) void run(() => loadRoom(roomParam));
    else if (challenge) void run(() => post(`/play/challenges/${challenge}/join`).then(() => refreshLobby()));
    else if (together) void run(() => post('/play/together/join', { code: together }).then(() => refreshLobby()));
    else if (garden) void run(() => post('/play/gardens/join', { code: garden }).then(() => refreshLobby()));
    // Handle invitation links once on entry.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!room) return;
    const timer = setInterval(() => {
      void get<{ item: Room }>(`/play/rooms/${room.id}`).then((result) => setRoom(result.item)).catch((e) => setError(errorMessage(e)));
    }, 5000);
    const ping = setInterval(() => {
      void post<{ item: Room }>(`/play/rooms/${room.id}/ping`).then((result) => setRoom(result.item)).catch((e) => setError(errorMessage(e)));
    }, 25_000);
    return () => {
      clearInterval(timer);
      clearInterval(ping);
    };
  }, [room?.id]);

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
  const doAction = (action: string, value?: unknown) => run(async () => {
    if (!room) return;
    const result = await post<{ item: Room }>(`/play/rooms/${room.id}/action`, { action, value });
    setRoom(result.item);
  });
  const openNewRoom = (item: Room) => {
    setRoom(item);
    router.replace(`/play?room=${item.id}`);
  };
  const createRoom = () => run(async () => {
    const result = await post<{ item: Room }>('/play/rooms', { game });
    openNewRoom(result.item);
  });
  const quickMatch = () => run(async () => {
    const result = await post<{ item: Room }>('/play/match', { game });
    openNewRoom(result.item);
  });
  const joinRoom = () => run(async () => {
    const result = await post<{ item: Room }>('/play/rooms/join', { code });
    openNewRoom(result.item);
  });
  const sendChat = (event: FormEvent) => {
    event.preventDefault();
    if (!room || !chatText.trim()) return;
    void run(async () => {
      const result = await post<{ item: Room }>(`/play/rooms/${room.id}/chat`, { text: chatText.trim() });
      setRoom(result.item);
      setChatText('');
    });
  };
  useSocketEvent<{ id: string }>('play:update', (event) => {
    if (event.id === room?.id) void loadRoom(event.id);
  });
  useSocketEvent<{ kind: string }>('play:social', () => void refreshLobby());
  useSocketEvent('session:ended', () => void refreshLobby());
  useSocketEvent<{ roomId: string; userId: string; emoji: string }>('play:reaction', (event) => {
    if (event.roomId !== room?.id) return;
    setReaction(`${room.players.find((player) => player.id === event.userId)?.name ?? ''} ${event.emoji}`);
    if (reactionTimer.current) clearTimeout(reactionTimer.current);
    reactionTimer.current = setTimeout(() => setReaction(''), 1800);
  });
  useEffect(() => () => { if (reactionTimer.current) clearTimeout(reactionTimer.current); }, []);
  const focusInfo = room?.focus ?? lobby?.focus;
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const breakSeconds = focusInfo?.breakEndsAt
    ? Math.max(0, Math.ceil((new Date(focusInfo.breakEndsAt).getTime() - now) / 1000))
    : focusInfo?.breakRemainingSeconds ?? 0;
  const focusBlocked = Boolean(focusInfo?.status && focusInfo.status !== 'on_break');
  const breakEnded = Boolean(focusInfo?.status === 'on_break' && breakSeconds <= 0);
  const gameTitle = GAME_LIST.find((item) => item.id === room?.game)?.title ?? '';
  const s = room?.state;
  const meIndex = room?.players.findIndex((player) => player.id === userId) ?? -1;
  const isMyTurn = room?.game === 'memory' ? s?.turnIndex === meIndex : !s?.turn || s.turn === userId;
  const send = async (action: string, value?: unknown) => doAction(action, value);

  return (
    <div className="col" style={{ gap: 20 }}>
      <header className="page-header">
        <div><h1>{tr('Play Together')}</h1><p className="muted">{tr('Chơi cùng bạn bè trong giờ nghỉ; hoàn thành ván đang chơi khi giờ nghỉ kết thúc, nhưng không kéo dài giờ nghỉ.')}</p></div>
      </header>
      {breakSeconds > 0 && <div className={`card ${breakSeconds <= 60 ? 'warning' : ''}`}>☕ {tr('Giờ nghỉ còn')} <b>{Math.ceil(breakSeconds / 60)} {tr('phút')}</b>{breakSeconds <= 60 && <> · {tr('Sắp hết giờ nghỉ — bạn có thể hoàn thành ván, nhưng không thể bắt đầu ván mới.')}</>}</div>}
      {focusBlocked && !room && <div className="card warning">{tr('Phiên tập trung đang chạy. Game chỉ mở trong giờ nghỉ hoặc khi không có phiên focus.')}</div>}
      {error && <p className="error-text">{error}</p>}

      {room ? (
        <section className="card col" style={{ gap: 14 }}>
          <div className="row between">
            <div><h2>{gameTitle}</h2><p className="muted small">{tr('Mã phòng')} <b>{room.code}</b> · {room.players.length}/{room.maxPlayers}</p></div>
            <div className="row">
              <button className="btn ghost sm" onClick={() => void run(() => navigator.clipboard.writeText(`${location.origin}/play?code=${room.code}`))}>{tr('Chia sẻ')}</button>
              <button className="btn ghost sm" onClick={() => void run(async () => { await post(`/play/rooms/${room.id}/leave`); setRoom(null); router.replace('/play'); await refreshLobby(); })}>{tr('Rời phòng')}</button>
            </div>
          </div>
          <div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>{room.players.map((player) => <span className="badge" key={player.id}>{player.online ? '🟢' : '⚪'} {player.name} · {player.score}</span>)}</div>
          {room.status === 'waiting' ? <div className="col"><p>{tr('Chờ thêm người chơi để bắt đầu.')}</p>{room.isOwner && room.players.length >= 2 && <button className="btn" disabled={busy} onClick={() => void run(async () => setRoom((await post<{ item: Room }>(`/play/rooms/${room.id}/start`)).item))}>{tr('Bắt đầu')}</button>}</div> :
            room.status === 'playing' ? <GameBoard room={room} state={s ?? null} meId={userId} isMyTurn={isMyTurn} busy={busy} onAction={send} word={word} setWord={setWord} answer={answer} setAnswer={setAnswer} /> :
              <p>{tr('Kết quả')}: {room.players.map((player) => `${player.name} ${player.score}`).join(' · ')}</p>}
          {room.status === 'completed' && <p className="badge done">{room.winnerId ? tr('Người thắng: {0}', room.players.find((player) => player.id === room.winnerId)?.name ?? '') : tr('Ván hòa hoặc đã kết thúc.')}</p>}
          {breakEnded && <p className="warning">{tr('Giờ nghỉ đã hết. Ván hiện tại vẫn được giữ nguyên; hãy quay lại Focus sau khi kết thúc.')}</p>}
          <form className="row" onSubmit={sendChat}><input className="grow" maxLength={240} value={chatText} onChange={(event) => setChatText(event.target.value)} placeholder={tr('Tin nhắn trong phòng')} /><button className="btn secondary" disabled={busy || !chatText.trim()}>{tr('Gửi')}</button></form>
          <div className="row" style={{ gap: 8 }}>{['👏', '😂', '🔥', '❤️', '🤔', '🎉'].map((emoji) => <button key={emoji} className="btn ghost sm" onClick={() => void run(() => post(`/play/rooms/${room.id}/reaction`, { emoji }))}>{emoji}</button>)}</div>
          {reaction && <p className="badge in_progress">{reaction}</p>}
          <div className="col">{room.messages.slice(-8).map((message, index) => <p className="small" key={`${message.at}-${index}`}><b>{message.name}:</b> {message.text}</p>)}</div>
        </section>
      ) : (
        <>
          <section className="grid grid-2">
            <div className="card col">
              <h2>{tr('Tạo hoặc tìm trận')}</h2>
              <label className="field">{tr('Chọn trò chơi')}<select value={game} onChange={(event) => setGame(event.target.value as GameId)}>{GAME_LIST.map((item) => <option key={item.id} value={item.id}>{item.emoji} {item.title}</option>)}</select></label>
              <div className="row"><button className="btn" disabled={busy || breakEnded || focusBlocked} onClick={() => void createRoom()}>{tr('Tạo phòng')}</button><button className="btn secondary" disabled={busy || breakEnded || focusBlocked} onClick={() => void quickMatch()}>{tr('Đấu ngẫu nhiên')}</button></div>
            </div>
            <form className="card col" onSubmit={(event) => { event.preventDefault(); void joinRoom(); }}>
              <h2>{tr('Tham gia bằng mã')}</h2><label className="field">{tr('Mã phòng')}<input className="code-input" value={code} onChange={(event) => setCode(event.target.value.toUpperCase())} maxLength={12} /></label>
              <button className="btn secondary" disabled={busy || !code.trim() || breakEnded || focusBlocked}>{tr('Vào phòng')}</button>
            </form>
          </section>
          <section className="card col"><h2>{tr('Phòng đang hoạt động')}</h2>
            {!lobby?.rooms.length ? <p className="muted">{tr('Bạn chưa tham gia phòng chơi nào.')}</p> : lobby.rooms.map((item) => <button key={item.id} className="list-item" onClick={() => void run(() => loadRoom(item.id))}>{item.code} · {GAME_LIST.find((entry) => entry.id === item.game)?.title} · {item.players} {tr('người chơi')} <span className="badge">{item.status}</span></button>)}
          </section>
          <SocialPlay social={social} busy={busy} run={run} refresh={refreshLobby} game={game} onRoom={openNewRoom} />
        </>
      )}
    </div>
  );
}

function GameBoard({ room, state, meId, isMyTurn, busy, onAction, word, setWord, answer, setAnswer }: {
  room: Room; state: RoomState | null; meId: string; isMyTurn: boolean; busy: boolean;
  onAction: (action: string, value?: unknown) => Promise<void>;
  word: string; setWord: (value: string) => void; answer: string; setAnswer: (value: string) => void;
}) {
  if (!state) return null;
  const locked = busy || room.status !== 'playing';
  if (room.game === 'tictactoe' || room.game === 'connect4') {
    const columns = room.game === 'connect4' ? 7 : 3;
    return <div className="col"><p>{isMyTurn ? tr('Lượt của bạn') : tr('Đang chờ đối thủ…')}</p>{room.game === 'connect4' && <div className="row">{Array.from({ length: columns }, (_, i) => <button className="btn ghost" key={i} disabled={locked || !isMyTurn} onClick={() => void onAction('drop', i)}>↓</button>)}</div>}
      <div style={{ display: 'grid', gridTemplateColumns: `repeat(${columns}, minmax(48px, 72px))`, gap: 6 }}>{(state.board ?? []).map((cell, index) => <button key={index} className="btn secondary" style={{ minHeight: 52, fontSize: 20 }} disabled={locked || !isMyTurn || Boolean(cell) || room.game === 'connect4'} onClick={() => void onAction('move', index)}>{room.game === 'tictactoe' ? cell ?? '·' : cell === 'R' ? '🔴' : cell === 'Y' ? '🟡' : '·'}</button>)}</div></div>;
  }
  if (room.game === 'rps') return <div className="col"><p>{tr('Vòng {0}', state.round ?? 1)} · {isMyTurn ? tr('Chọn bí mật; lựa chọn được công bố khi tất cả đã chọn.') : tr('Đang chờ người chơi chọn…')}</p>{(['rock', 'paper', 'scissors'] as const).map((value) => <button className="btn secondary" key={value} disabled={locked || !isMyTurn || Boolean(state.picks?.includes(meId))} onClick={() => void onAction('pick', value)}>{value === 'rock' ? '✊' : value === 'paper' ? '✋' : '✌️'} {tr(value)}</button>)}</div>;
  if (room.game === 'quiz') {
    const question = state.questions?.[0];
    const answered = state.answered?.includes(meId);
    return <div className="col"><b>{question?.prompt}</b>{question?.options.map((option, index) => <button className="btn secondary" key={option} disabled={locked || answered} onClick={() => void onAction('answer', index)}>{option}</button>)}<p>{tr('Điểm')}: {Object.entries(state.scores ?? {}).map(([id, score]) => `${room.players.find((player) => player.id === id)?.name ?? ''} ${score}`).join(' · ')}</p></div>;
  }
  if (room.game === 'memory') return <div className="col"><p>{tr('Lượt của')} {room.players[state.turnIndex ?? 0]?.name}</p><div className="row" style={{ flexWrap: 'wrap' }}>{(state.cards ?? []).map((card, index) => <button className="btn secondary" style={{ minWidth: 56, minHeight: 56 }} key={index} disabled={locked || !isMyTurn || Boolean(state.matched?.includes(index)) || Boolean(state.opened?.includes(index))} onClick={() => void onAction('flip', index)}>{card ?? '❔'}</button>)}</div></div>;
  if (room.game === 'word') return <div className="col"><p>{tr('Chữ cái')}: <b>{state.letters}</b> · {tr('Còn {0} giây', state.remainingSeconds ?? 0)}</p><p>{tr('Từ của bạn')}: {(state.words?.[meId] ?? []).join(', ')}</p><form className="row" onSubmit={(event) => { event.preventDefault(); void onAction('word', word); setWord(''); }}><input value={word} onChange={(event) => setWord(event.target.value)} minLength={3} maxLength={10} /><button className="btn" disabled={locked || Boolean(state.passed?.includes(meId))}>{tr('Gửi từ')}</button><button type="button" className="btn ghost" disabled={locked || Boolean(state.passed?.includes(meId))} onClick={() => void onAction('pass')}>{tr('Bỏ lượt')}</button></form></div>;
  if (room.game === 'number') return <div className="col"><p>{tr('Vòng {0}/{1}', state.round ?? 1, state.rounds ?? 5)} · <b>{state.a} {state.op} {state.b} = ?</b></p><p>{tr('Điểm')}: {Object.entries(state.scores ?? {}).map(([id, score]) => `${room.players.find((player) => player.id === id)?.name ?? ''} ${score}`).join(' · ')}</p><form className="row" onSubmit={(event) => { event.preventDefault(); void onAction('answer', Number(answer)); setAnswer(''); }}><input type="number" value={answer} onChange={(event) => setAnswer(event.target.value)} /><button className="btn" disabled={locked || !answer}>{tr('Trả lời')}</button></form></div>;
  return <div className="col"><b>{state.question}</b><p>{tr('Manh mối của bạn')}: {state.clue}</p>{state.solved ? <p>{tr('Cả đội đã giải được câu đố!')}</p> : <form className="row" onSubmit={(event) => { event.preventDefault(); void onAction('answer', answer); setAnswer(''); }}><input value={answer} onChange={(event) => setAnswer(event.target.value)} placeholder={tr('Câu trả lời')} /><button className="btn" disabled={locked}>{tr('Đoán')}</button></form>}<small>{tr('Lần thử chưa đúng')}: {state.attempts ?? 0}</small></div>;
}

function SocialPlay({ social, busy, run, refresh, game, onRoom }: {
  social: SocialData; busy: boolean; run: (fn: () => Promise<unknown>) => Promise<void>; refresh: () => Promise<void>;
  game: GameId; onRoom: (room: Room) => void;
}) {
  const [friendId, setFriendId] = useState('');
  const [challengeName, setChallengeName] = useState('');
  const [challengeKind, setChallengeKind] = useState('minutes');
  const [challengeTarget, setChallengeTarget] = useState(120);
  const [challengeEnds, setChallengeEnds] = useState('');
  const [togetherName, setTogetherName] = useState('');
  const [gardenName, setGardenName] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [visit, setVisit] = useState<{ id: string; name: string; totalFocusMinutes: number; energyMinutes: number; members: { id: string; name: string }[]; plots: { i: number; kind: string; stage: number }[] } | null>(null);
  const withRefresh = (action: () => Promise<unknown>) => run(async () => { await action(); await refresh(); });
  const inviteFriend = (selected: string) => selected ? [selected] : [];
  return <div className="col">
    <section className="card col">
      <h2>{tr('Focus Challenge')}</h2>
      <form className="grid grid-2" onSubmit={(event) => { event.preventDefault(); void withRefresh(() => post('/play/challenges', { name: challengeName, kind: challengeKind, target: challengeTarget, endsAt: challengeEnds ? new Date(challengeEnds).toISOString() : new Date(Date.now() + 7 * 86_400_000).toISOString(), friendIds: inviteFriend(friendId) })); }}>
        <label className="field">{tr('Tên thử thách')}<input value={challengeName} onChange={(event) => setChallengeName(event.target.value)} required maxLength={100} /></label>
        <label className="field">{tr('Mục tiêu')}<select value={challengeKind} onChange={(event) => setChallengeKind(event.target.value)}>{[['minutes', 'Phút tập trung'], ['sessions', 'Phiên tập trung'], ['streak', 'Chuỗi ngày'], ['tasks', 'Nhiệm vụ'], ['group_hours', 'Phút cả nhóm']].map(([value, label]) => <option value={value} key={value}>{tr(label)}</option>)}</select></label>
        <label className="field">{tr('Số mục tiêu')}<input type="number" min={1} value={challengeTarget} onChange={(event) => setChallengeTarget(Number(event.target.value))} /></label>
        <label className="field">{tr('Mời bạn')}<select value={friendId} onChange={(event) => setFriendId(event.target.value)}><option value="">{tr('Chỉ mình tôi')}</option>{social.friends.map((friend) => <option key={friend.id} value={friend.id}>{friend.name}</option>)}</select></label>
        <button className="btn" disabled={busy || !challengeName.trim()}>{tr('Tạo thử thách')}</button>
      </form>
      {social.challenges.map((challenge) => <div className="list-item" key={challenge.id}><div className="grow"><b>{challenge.name}</b><p className="small muted">{challenge.progress.value}/{challenge.progress.target} · {challenge.progress.percent}%</p><progress value={challenge.progress.percent} max={100} /></div>{!challenge.accepted && <button className="btn sm" disabled={busy} onClick={() => void withRefresh(() => post(`/play/challenges/${challenge.id}/join`))}>{tr('Tham gia')}</button>}</div>)}
    </section>
    <div className="grid grid-2">
      <section className="card col"><h2>{tr('Focus Together')}</h2><form className="col" onSubmit={(event) => { event.preventDefault(); void withRefresh(() => post('/play/together', { name: togetherName, targetMinutes: 25, friendIds: inviteFriend(friendId) })); setTogetherName(''); }}><label className="field">{tr('Tên nhóm')}<input value={togetherName} onChange={(event) => setTogetherName(event.target.value)} required maxLength={100} /></label><button className="btn" disabled={busy || !friendId}>{tr('Tạo nhóm')}</button></form>{social.together.map((group) => <div className="list-item" key={group.id}><span className="grow"><b>{group.name}</b><br /><small>{group.code} · {group.members.filter((member) => member.accepted && member.contributedMinutes >= group.targetMinutes).length}/{group.members.filter((member) => member.accepted).length}</small></span><button className="btn ghost sm" onClick={() => void run(() => navigator.clipboard.writeText(`${location.origin}/play?together=${group.code}`))}>{tr('Chia sẻ')}</button>{group.completedAt && <button className="btn sm" disabled={busy} onClick={() => void run(async () => { const result = await post<{ item: Room }>(`/play/together/${group.id}/play`, { game }); onRoom(result.item); })}>{tr('Chơi đã mở khóa')}</button>}</div>)}</section>
      <section className="card col"><h2>{tr('Shared Garden')}</h2><form className="col" onSubmit={(event) => { event.preventDefault(); void withRefresh(() => post('/play/gardens', { name: gardenName, friendIds: inviteFriend(friendId) })); setGardenName(''); }}><label className="field">{tr('Tên khu vườn')}<input value={gardenName} onChange={(event) => setGardenName(event.target.value)} required maxLength={80} /></label><button className="btn" disabled={busy || !friendId}>{tr('Tạo khu vườn')}</button></form><form className="row" onSubmit={(event) => { event.preventDefault(); void withRefresh(() => post('/play/gardens/join', { code: joinCode })); }}><input className="grow" value={joinCode} onChange={(event) => setJoinCode(event.target.value.toUpperCase())} placeholder={tr('Mã khu vườn')} /><button className="btn secondary" disabled={busy || !joinCode.trim()}>{tr('Tham gia')}</button></form>{social.gardens.map((garden) => <div className="list-item" key={garden.id}><span className="grow"><b>{garden.name}</b><br /><small>{garden.totalFocusMinutes} {tr('phút')} · {garden.energyMinutes} {tr('năng lượng')} · {garden.plots.length}/36</small></span><button className="btn ghost sm" onClick={() => void run(() => navigator.clipboard.writeText(`${location.origin}/play?garden=${garden.code}`))}>{tr('Chia sẻ')}</button><button className="btn ghost sm" disabled={busy} onClick={() => void run(async () => setVisit((await get<{ item: NonNullable<typeof visit> }>(`/play/gardens/${garden.id}`)).item))}>{tr('Tham quan')}</button>{garden.energyMinutes >= 60 && garden.plots.length < 36 && <button className="btn sm" disabled={busy} onClick={() => void withRefresh(() => post(`/play/gardens/${garden.id}/plant`, { i: Array.from({ length: 36 }, (_, index) => index).find((index) => !garden.plots.some((plot) => plot.i === index)), kind: 'sprout' }))}>{tr('Trồng')}</button>}</div>)}{visit && <div className="card col"><b>{visit.name} · {visit.totalFocusMinutes} {tr('phút tập trung')} · {visit.energyMinutes} {tr('năng lượng')}</b><div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 32px)', gap: 4 }}>{Array.from({ length: 36 }, (_, index) => { const plot = visit.plots.find((item) => item.i === index); return <span key={index} style={{ textAlign: 'center', background: '#a7dc93', borderRadius: 5, padding: 4 }}>{plot ? (plot.kind === 'flower' ? '🌷' : plot.kind === 'tree' ? '🌳' : '🌱') : '·'}</span>; })}</div><small>{tr('Thành viên')}: {visit.members.map((member) => member.name).join(', ')}</small></div>}</section>
    </div>
    <div className="grid grid-2">
      <section className="card col"><h2>{tr('Bảng xếp hạng bạn bè · 7 ngày')}</h2>{social.leaderboard.map((row) => <div className="list-item" key={row.id}><b className="grow">{row.me ? `${row.name} (${tr('Bạn')})` : row.name}</b><span>{row.wins} {tr('thắng')} · {row.played} {tr('ván')}</span></div>)}</section>
      <section className="card col"><h2>{tr('Lịch sử trận đấu')}</h2>{social.history.length ? social.history.slice(0, 10).map((match) => <div className="list-item" key={match.id}><b className="grow">{GAME_LIST.find((item) => item.id === match.game)?.title ?? match.game}</b><span>{match.score} · {match.winnerId ? tr('Có người thắng') : tr('Hòa')}</span></div>) : <p className="muted">{tr('Chưa có trận nào.')}</p>}</section>
    </div>
    <p className="muted small">{tr('Focus Together tiến triển khi thành viên hoàn thành phiên tập trung. Shared Garden nhận năng lượng từ phút focus đã hoàn tất.')}</p>
  </div>;
}
