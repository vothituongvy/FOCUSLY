'use client';

import { FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { errorMessage, get, post } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useSocketEvent } from '@/lib/socket';
import { tr } from '@/lib/i18n';
import { SoloGame, type SoloGameId } from '@/components/SoloGame';
import { ChallengesPanel, FriendPicker, SharedGardensPanel } from '@/components/play/PlaySocial';

type GameId = 'tictactoe' | 'rps' | 'quiz' | 'memory' | 'connect4' | 'word' | 'number' | 'team_puzzle' | 'gomoku' | 'dots' | 'typerace' | 'hangman';
/** Trò có bản chơi một mình (SoloGame) */
const SOLO_IDS: GameId[] = ['tictactoe', 'rps', 'quiz', 'memory', 'connect4', 'word', 'number', 'team_puzzle'];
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
type SocialData = {
  history: { id: string; game: GameId; winnerId: string | null; score: number; endedAt: string }[];
  leaderboard: { id: string; name: string; wins: number; played: number; me: boolean }[];
};

const GAME_LIST: { id: GameId; title: string; emoji: string; desc: string; players: string }[] = [
  { id: 'tictactoe', title: 'Cờ caro 3x3', emoji: '⭕', desc: 'Xếp 3 ô thẳng hàng trước đối thủ.', players: '2' },
  { id: 'rps', title: 'Oẳn tù tì', emoji: '✊', desc: 'Chọn bí mật, cùng lật – ai thắng nhiều vòng hơn?', players: '2' },
  { id: 'quiz', title: 'Đố vui nhanh', emoji: '🧠', desc: 'Trả lời nhanh và đúng để ghi điểm.', players: '2–6' },
  { id: 'memory', title: 'Đấu trí nhớ', emoji: '🃏', desc: 'Thay phiên lật thẻ, ai nhớ giỏi hơn?', players: '2–4' },
  { id: 'connect4', title: 'Nối 4', emoji: '🔴', desc: 'Thả quân, nối 4 quân liền nhau để thắng.', players: '2' },
  { id: 'word', title: 'Đấu từ', emoji: '🔤', desc: 'Ghép chữ cái thành nhiều từ nhất có thể.', players: '2–6' },
  { id: 'number', title: 'Thử thách số', emoji: '🔢', desc: 'Tính nhẩm thật nhanh qua 5 vòng.', players: '2–6' },
  { id: 'team_puzzle', title: 'Giải đố đồng đội', emoji: '🤝', desc: 'Mỗi người một manh mối, cùng giải câu đố.', players: '2–4' },
  { id: 'gomoku', title: 'Cờ caro 10x10', emoji: '❌', desc: 'Bàn lớn, nối đủ 5 quân liên tiếp để thắng.', players: '2' },
  { id: 'dots', title: 'Nối điểm', emoji: '🔲', desc: 'Nối các chấm, khép ô vuông nào thì ô đó là của bạn.', players: '2–4' },
  { id: 'typerace', title: 'Đua gõ phím', emoji: '⌨️', desc: 'Cùng gõ một câu – ai về đích nhanh nhất?', players: '2–6' },
  { id: 'hangman', title: 'Đoán chữ', emoji: '🔠', desc: 'Thay phiên đoán chữ cái của từ bí ẩn trước khi hết lượt sai.', players: '2–4' },
];

export function PlayTogether({ embedded = false }: { embedded?: boolean }) {
  const params = useSearchParams();
  const userId = useAuth((state) => state.user?.id ?? '');
  const [room, setRoom] = useState<Room | null>(null);
  const [lobby, setLobby] = useState<{ focus: Room['focus']; rooms: { id: string; code: string; game: GameId; status: string; players: number }[] } | null>(null);
  const [social, setSocial] = useState<SocialData>({ history: [], leaderboard: [] });
  const [game, setGame] = useState<GameId>('tictactoe');
  const [selectedGame, setSelectedGame] = useState<GameId | null>(null);
  // Esc để đóng bảng thao tác của trò đang chọn
  useEffect(() => {
    if (!selectedGame) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') setSelectedGame(null); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedGame]);
  const [soloGame, setSoloGame] = useState<SoloGameId | null>(null);
  const [section, setSection] = useState<'rooms' | 'challenges' | 'gardens'>(() => (params.get('challenge') ? 'challenges' : params.get('garden') ? 'gardens' : 'rooms'));
  const [inviting, setInviting] = useState(false);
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
      const [l, h, board] = await Promise.all([
        get<{ focus: Room['focus']; rooms: { id: string; code: string; game: GameId; status: string; players: number }[] }>('/play/lobby'),
        get<{ items: SocialData['history'] }>('/play/history'),
        get<{ rows: SocialData['leaderboard'] }>('/play/leaderboard'),
      ]);
      setLobby({ focus: l.focus, rooms: l.rooms });
      setSocial({ history: h.items, leaderboard: board.rows });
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
  const gameTitle = tr(GAME_LIST.find((item) => item.id === room?.game)?.title ?? '');
  const s = room?.state;
  const meIndex = room?.players.findIndex((player) => player.id === userId) ?? -1;
  const isMyTurn = room?.game === 'memory' ? s?.turnIndex === meIndex : !s?.turn || s.turn === userId;
  const send = async (action: string, value?: unknown) => doAction(action, value);

  return (
    <div className="col" style={{ gap: 20 }}>
      {!embedded && <header className="page-header">
        <div><h1>{tr('Chơi cùng nhau')}</h1><p className="muted">{tr('Chơi cùng bạn bè trong giờ nghỉ; hoàn thành ván đang chơi khi giờ nghỉ kết thúc, nhưng không kéo dài giờ nghỉ.')}</p></div>
      </header>}
      {breakSeconds > 0 && <div className={`card ${breakSeconds <= 60 ? 'warning' : ''}`}>☕ {tr('Giờ nghỉ còn')} <b>{Math.ceil(breakSeconds / 60)} {tr('phút')}</b>{breakSeconds <= 60 && <> · {tr('Sắp hết giờ nghỉ — bạn có thể hoàn thành ván, nhưng không thể bắt đầu ván mới.')}</>}</div>}
      {focusBlocked && !room && <div className="card warning">{tr('Phiên tập trung đang chạy. Game chỉ mở trong giờ nghỉ hoặc khi không có phiên focus.')}</div>}
      {error && <p className="error-text">{error}</p>}

      {soloGame ? <SoloGame game={soloGame} onBack={() => setSoloGame(null)} /> : room ? (
        <section className="card col" style={{ gap: 14 }}>
          <div className="row between">
            <div><h2>{gameTitle}</h2><p className="muted small">{tr('Mã phòng')} <b>{room.code}</b> · {room.players.length}/{room.maxPlayers}</p></div>
            <div className="row">
              {room.status === 'waiting' && <button className="btn sm" onClick={() => setInviting(true)}>+ {tr('Mời bạn')}</button>}
              <button className="btn ghost sm" onClick={() => void run(() => navigator.clipboard.writeText(`${location.origin}/games?tab=together&code=${room.code}`))}>{tr('Chia sẻ')}</button>
              <button className="btn ghost sm" onClick={() => void run(async () => { await post(`/play/rooms/${room.id}/leave`); setRoom(null); await refreshLobby(); })}>{tr('Rời phòng')}</button>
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
          <FriendPicker open={inviting} title={tr('Mời bạn vào phòng')} exclude={room.players.map((p) => p.id)} onClose={() => setInviting(false)} onPick={async (ids) => { for (const friendId of ids) await post(`/play/rooms/${room.id}/invite`, { friendId }); }} />
          <div className="col">{room.messages.slice(-8).map((message, index) => <p className="small" key={`${message.at}-${index}`}><b>{message.name}:</b> {message.text}</p>)}</div>
        </section>
      ) : (
        <>
          <div className="seg pt-sections" role="tablist">
            {([['rooms', '🎲', 'Phòng chơi'], ['challenges', '🏁', 'Thử thách'], ['gardens', '🏡', 'Khu vườn chung']] as const).map(([id, emoji, label]) => (
              <button key={id} role="tab" aria-selected={section === id} className={section === id ? 'on' : ''} onClick={() => setSection(id)}>
                <span aria-hidden>{emoji}</span> {tr(label)}
              </button>
            ))}
          </div>
          {section === 'challenges' ? <ChallengesPanel userId={userId} /> : section === 'gardens' ? <SharedGardensPanel /> : <>
          <section className="card col pt-lobby" style={{ gap: 14 }}>
            <div className="row between" style={{ flexWrap: 'wrap', gap: 10 }}>
              <h2 style={{ margin: 0 }}>{tr('Chọn trò chơi')}</h2>
              <form className="row pt-join" onSubmit={(event) => { event.preventDefault(); void joinRoom(); }}>
                <input className="pt-code" aria-label={tr('Tham gia bằng mã')} placeholder={tr('Mã phòng')} autoComplete="off" spellCheck={false} value={code} onChange={(event) => setCode(event.target.value.toUpperCase())} maxLength={12} />
                <button className="btn secondary sm" disabled={busy || !code.trim() || breakEnded || focusBlocked}>{tr('Vào phòng')}</button>
              </form>
            </div>
            <div className="pt-grid">
              {GAME_LIST.map((item) => {
                const on = selectedGame === item.id;
                return (
                  <button key={item.id} type="button" className={`pt-card ${on ? 'on' : ''}`} aria-expanded={on} onClick={() => { setGame(item.id); setSelectedGame(on ? null : item.id); }}>
                    <span className="game-emoji" aria-hidden>{item.emoji}</span>
                    <span className="col" style={{ gap: 2, minWidth: 0 }}>
                      <b>{tr(item.title)}</b>
                      <span className="muted small">{tr(item.desc)}</span>
                      <span className="small">👥 {tr('{0} người', item.players)}</span>
                    </span>
                  </button>
                );
              })}
            </div>
            {selectedGame && (() => {
              const item = GAME_LIST.find((g) => g.id === selectedGame)!;
              return (
                <div className="pt-panel" role="region" aria-label={tr(item.title)}>
                  <div className="row" style={{ gap: 10, minWidth: 0 }}>
                    <span className="game-emoji" aria-hidden>{item.emoji}</span>
                    <b>{tr(item.title)}</b>
                  </div>
                  <div className="row pt-actions">
                    <button className="btn" disabled={busy || breakEnded || focusBlocked} onClick={() => void createRoom()}>{tr('Tạo phòng')}</button>
                    <button className="btn secondary" disabled={busy || breakEnded || focusBlocked} onClick={() => void quickMatch()}>{tr('Đấu ngẫu nhiên')}</button>
                    {SOLO_IDS.includes(item.id) && <button className="btn ghost" disabled={busy || breakEnded || focusBlocked} onClick={() => setSoloGame(item.id as SoloGameId)}>{tr('Chơi một mình')}</button>}
                  </div>
                  <button className="btn ghost sm pt-close" aria-label={tr('Đóng')} onClick={() => setSelectedGame(null)}>✕</button>
                </div>
              );
            })()}
          </section>
          <section className="card col"><h2>{tr('Phòng đang hoạt động')}</h2>
            {!lobby?.rooms.length ? <p className="muted">{tr('Bạn chưa tham gia phòng chơi nào.')}</p> : lobby.rooms.map((item) => <button key={item.id} className="list-item" onClick={() => void run(() => loadRoom(item.id))}>{item.code} · {tr(GAME_LIST.find((entry) => entry.id === item.game)?.title ?? '')} · {item.players} {tr('người chơi')} <span className="badge">{item.status}</span></button>)}
          </section>
          <GameStats social={social} />
          </>}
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
    return <div className="col"><p>{isMyTurn ? tr('Lượt của bạn') : tr('Đang chờ đối thủ…')}</p>{room.game === 'connect4' && <div style={{ display: 'grid', gridTemplateColumns: `repeat(${columns}, minmax(48px, 72px))`, gap: 6 }}>{Array.from({ length: columns }, (_, i) => <button className="btn ghost" key={i} disabled={locked || !isMyTurn} onClick={() => void onAction('drop', i)}>↓</button>)}</div>}
      <div style={{ display: 'grid', gridTemplateColumns: `repeat(${columns}, minmax(48px, 72px))`, gap: 6 }}>{(state.board ?? []).map((cell, index) => <button key={index} className="btn secondary" style={{ minHeight: 52, fontSize: 20 }} disabled={locked || !isMyTurn || Boolean(cell) || room.game === 'connect4'} onClick={() => void onAction('move', index)}>{room.game === 'tictactoe' ? cell ?? '·' : cell === 'R' ? '🔴' : cell === 'Y' ? '🟡' : '·'}</button>)}</div></div>;
  }
  if (room.game === 'gomoku') {
    return <div className="col" style={{ alignItems: 'center' }}><p>{isMyTurn ? tr('Lượt của bạn') : tr('Đang chờ đối thủ…')} · {tr('Nối 5 quân liên tiếp')}</p>
      <div className="gomoku-board">{(state.board ?? []).map((cell, index) => <button key={index} className={`gomoku-cell ${state.last === index ? 'last' : ''} ${cell === 'X' ? 'x' : cell === 'O' ? 'o' : ''}`} disabled={locked || !isMyTurn || Boolean(cell)} onClick={() => void onAction('move', index)} aria-label={`${Math.floor(index / 10) + 1}-${(index % 10) + 1}`}>{cell === 'X' ? '✕' : cell === 'O' ? '◯' : ''}</button>)}</div></div>;
  }
  if (room.game === 'dots') {
    const R = state.rows ?? 3;
    const C = state.cols ?? 4;
    const H = (R + 1) * C;
    const turnId = room.players[(state.turnIndex ?? 0) % room.players.length]?.id;
    const myDotsTurn = turnId === meId;
    const colorOf = (id: string | null | undefined) => (id ? `var(--p${Math.max(0, room.players.findIndex((p) => p.id === id)) % 4})` : undefined);
    const cells = [];
    for (let r = 0; r <= 2 * R; r++)
      for (let c = 0; c <= 2 * C; c++) {
        const key = `${r}-${c}`;
        if (r % 2 === 0 && c % 2 === 0) cells.push(<span key={key} className="dot" />);
        else if (r % 2 === 0) {
          const li = (r / 2) * C + (c - 1) / 2;
          const owner = state.lines?.[li];
          cells.push(<button key={key} className={`edge h ${owner ? 'on' : ''}`} style={owner ? { background: colorOf(owner) } : undefined} disabled={locked || !myDotsTurn || Boolean(owner)} onClick={() => void onAction('line', li)} aria-label={tr('Nối đoạn')} />);
        } else if (c % 2 === 0) {
          const li = H + ((r - 1) / 2) * (C + 1) + c / 2;
          const owner = state.lines?.[li];
          cells.push(<button key={key} className={`edge v ${owner ? 'on' : ''}`} style={owner ? { background: colorOf(owner) } : undefined} disabled={locked || !myDotsTurn || Boolean(owner)} onClick={() => void onAction('line', li)} aria-label={tr('Nối đoạn')} />);
        } else {
          const owner = state.boxes?.[((r - 1) / 2) * C + (c - 1) / 2];
          cells.push(<span key={key} className="box" style={owner ? { background: colorOf(owner) } : undefined}>{owner ? (room.players.find((p) => p.id === owner)?.name ?? '?').slice(0, 1).toUpperCase() : ''}</span>);
        }
      }
    return <div className="col" style={{ alignItems: 'center' }}>
      <p>{myDotsTurn ? tr('Lượt của bạn – khép được ô thì đi tiếp') : tr('Lượt của {0}', room.players.find((p) => p.id === turnId)?.name ?? '')}</p>
      <div className="row" style={{ gap: 6, flexWrap: 'wrap', justifyContent: 'center' }}>{room.players.map((p) => <span key={p.id} className="badge" style={{ borderColor: colorOf(p.id), boxShadow: `inset 4px 0 0 ${colorOf(p.id)}` }}>{p.name} · {state.scores?.[p.id] ?? 0}</span>)}</div>
      <div className="dots-board" style={{ gridTemplateColumns: `repeat(${C}, 12px 1fr) 12px`, gridTemplateRows: `repeat(${R}, 12px 1fr) 12px` }}>{cells}</div>
    </div>;
  }
  if (room.game === 'typerace') return <TypeRaceBoard room={room} state={state} meId={meId} locked={locked} onAction={onAction} />;
  if (room.game === 'hangman') {
    const turnId = room.players[(state.turnIndex ?? 0) % room.players.length]?.id;
    const myHangTurn = turnId === meId;
    const left = (state.maxWrong ?? 6) - (state.wrong ?? 0);
    return <div className="col" style={{ alignItems: 'center', gap: 12 }}>
      <p className="muted">💡 {state.hint}</p>
      <div className="hang-word">{(state.mask ?? []).map((ch, i) => <span key={i}>{ch ?? ''}</span>)}</div>
      <p>{'❤️'.repeat(Math.max(0, left))}{'🤍'.repeat(Math.max(0, state.wrong ?? 0))} · {myHangTurn ? tr('Lượt của bạn') : tr('Lượt của {0}', room.players.find((p) => p.id === turnId)?.name ?? '')}</p>
      <div className="hang-keys">{'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').map((l) => {
        const used = state.guessed?.includes(l);
        const hit = used && state.mask?.includes(l);
        return <button key={l} className={`btn sm ${hit ? '' : used ? 'ghost' : 'secondary'}`} disabled={locked || !myHangTurn || used} onClick={() => void onAction('guess', l)}>{l}</button>;
      })}</div>
      <p className="small">{tr('Điểm')}: {room.players.map((p) => `${p.name} ${state.scores?.[p.id] ?? 0}`).join(' · ')}</p>
    </div>;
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

function TypeRaceBoard({ room, state, meId, locked, onAction }: { room: Room; state: RoomState; meId: string; locked: boolean; onAction: (action: string, value?: unknown) => Promise<void> }) {
  const [typed, setTyped] = useState('');
  const text = state.text ?? '';
  const done = state.finished?.[meId] !== undefined;
  let ok = 0;
  while (ok < typed.length && typed[ok] === text[ok]) ok++;
  const wrong = typed.length > ok;
  const percent = text ? Math.round((ok / text.length) * 100) : 0;
  return <div className="col" style={{ gap: 10 }}>
    <p className="small muted">⏱ {tr('Còn {0} giây', state.remainingSeconds ?? 0)} · {tr('Gõ chính xác câu bên dưới, kể cả dấu câu.')}</p>
    <div className="race-text" aria-label={text}><span className="ok">{text.slice(0, ok)}</span><span className={wrong ? 'bad' : 'cur'}>{text.slice(ok, ok + 1)}</span><span>{text.slice(ok + 1)}</span></div>
    {done ? <p className="badge done">🏁 {tr('Bạn đã về đích sau {0} giây!', ((state.finished?.[meId] ?? 0) / 1000).toFixed(1))}</p> :
      <input className={wrong ? 'input-bad' : ''} value={typed} disabled={locked} autoFocus spellCheck={false} autoComplete="off" onPaste={(e) => e.preventDefault()} placeholder={tr('Bắt đầu gõ…')}
        onChange={(e) => { const v = e.target.value; setTyped(v); if (v.trim() === text.trim()) void onAction('finish', v); }} />}
    {!done && <div className="progress"><span style={{ width: `${percent}%` }} /></div>}
    <div className="col" style={{ gap: 4 }}>{room.players.map((p) => { const t = state.finished?.[p.id]; return <div key={p.id} className="row between small"><span>{t !== undefined ? '🏁' : '⌨️'} {p.id === meId ? tr('Bạn') : p.name}</span><span>{t !== undefined ? `${(t / 1000).toFixed(1)}s · ${state.scores?.[p.id] ?? 0} ${tr('điểm')}` : tr('Đang gõ…')}</span></div>; })}</div>
  </div>;
}

function GameStats({ social }: { social: SocialData }) {
  return <div className="grid grid-2">
    <section className="card col"><h2>{tr('Bảng xếp hạng bạn bè · 7 ngày')}</h2>{social.leaderboard.map((row) => <div className="list-item" key={row.id}><b className="grow">{row.me ? `${row.name} (${tr('Bạn')})` : row.name}</b><span>{row.wins} {tr('thắng')} · {row.played} {tr('ván')}</span></div>)}</section>
    <section className="card col"><h2>{tr('Lịch sử trận đấu')}</h2>{social.history.length ? social.history.slice(0, 10).map((match) => <div className="list-item" key={match.id}><b className="grow">{tr(GAME_LIST.find((item) => item.id === match.game)?.title ?? match.game)}</b><span>{match.score} · {match.winnerId ? tr('Có người thắng') : tr('Hòa')}</span></div>) : <p className="muted">{tr('Chưa có trận nào.')}</p>}</section>
  </div>;
}
