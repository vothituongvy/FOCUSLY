import type { PlayGame } from '../models/Play';
import { badRequest, conflict } from '../utils/http';

export const GAME_LIMITS: Record<PlayGame, { min: number; max: number }> = {
  tictactoe: { min: 2, max: 2 },
  rps: { min: 2, max: 2 },
  quiz: { min: 2, max: 8 },
  memory: { min: 2, max: 4 },
  connect4: { min: 2, max: 2 },
  word: { min: 2, max: 6 },
  number: { min: 2, max: 4 },
  team_puzzle: { min: 2, max: 4 },
  gomoku: { min: 2, max: 2 },
  dots: { min: 2, max: 4 },
  typerace: { min: 2, max: 6 },
  hangman: { min: 2, max: 4 },
};

/** Cờ caro lớn: bàn 10×10, 5 quân liên tiếp */
export const GOMOKU_SIZE = 10;
/** Nối điểm: 3 hàng × 4 cột ô vuông */
export const DOTS_ROWS = 3;
export const DOTS_COLS = 4;
const DOTS_H = (DOTS_ROWS + 1) * DOTS_COLS; // số đoạn ngang
const DOTS_LINES = DOTS_H + DOTS_ROWS * (DOTS_COLS + 1);
const TYPERACE_MS = 90_000;
const HANGMAN_MAX_WRONG = 6;

type Player = { id: string };
type QuizQuestion = { prompt: string; options: string[]; answer: number; topic: string };

type TttState = { board: (string | null)[]; turn: string; winner: string | null; draw: boolean };
type RpsState = {
  round: number;
  bestOf: number;
  picks: Record<string, string>;
  wins: Record<string, number>;
  lastRound: { picks: Record<string, string>; winner: string | null } | null;
};
type QuizState = {
  questions: QuizQuestion[];
  index: number;
  answers: Record<string, { choice: number; points: number }>;
  scores: Record<string, number>;
  lastAnswer: { correct: number; points: Record<string, number> } | null;
  questionStartedAt: number;
};
type MemoryState = {
  cards: string[];
  opened: number[];
  matched: number[];
  turnIndex: number;
  scores: Record<string, number>;
  mismatchAt: number | null;
};
type ConnectState = { board: (string | null)[]; turn: string; winner: string | null; draw: boolean };
type WordState = { letters: string; scores: Record<string, number>; words: Record<string, string[]>; passed: string[]; endsAt: number };
type NumberState = {
  round: number;
  rounds: number;
  a: number;
  b: number;
  op: '+' | '-' | '×';
  answer: number;
  answers: Record<string, number>;
  scores: Record<string, number>;
  startedAt: number;
};
type TeamState = { target: string; question: string; clues: Record<string, string>; solved: boolean; attempts: number };
type GomokuState = { board: (string | null)[]; turn: string; winner: string | null; draw: boolean; last: number | null };
type DotsState = { lines: (string | null)[]; boxes: (string | null)[]; turnIndex: number; scores: Record<string, number> };
type TypeRaceState = { text: string; startedAt: number; endsAt: number; finished: Record<string, number>; scores: Record<string, number> };
type HangmanState = { word: string; hint: string; guessed: string[]; wrong: number; turnIndex: number; scores: Record<string, number> };
export type GameState = GomokuState | DotsState | TypeRaceState | HangmanState | TttState | RpsState | QuizState | MemoryState | ConnectState | WordState | NumberState | TeamState;

export type GameMoveResult = { state: GameState; complete: boolean; winner: string | null };

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
const randomItem = <T>(items: T[]) => items[Math.floor(Math.random() * items.length)];
const scoreRecord = (players: Player[]) => Object.fromEntries(players.map((p) => [p.id, 0]));

const QUIZ: QuizQuestion[] = [
  { topic: 'technology', prompt: 'HTML dùng chủ yếu để làm gì?', options: ['Tạo cấu trúc trang web', 'Nén ảnh', 'Quản lý cơ sở dữ liệu', 'Mã hóa video'], answer: 0 },
  { topic: 'technology', prompt: 'CSS dùng để làm gì?', options: ['Tạo kiểu giao diện', 'Gửi email', 'Chạy máy chủ', 'Lưu mật khẩu'], answer: 0 },
  { topic: 'technology', prompt: 'CPU là viết tắt của cụm nào?', options: ['Central Processing Unit', 'Computer Power Utility', 'Core Program User', 'Central Print Unit'], answer: 0 },
  { topic: 'technology', prompt: 'HTTPS bổ sung điều gì so với HTTP?', options: ['Mã hóa kết nối', 'Tăng độ phân giải', 'Lưu ngoại tuyến', 'Tự dịch trang'], answer: 0 },
  { topic: 'english', prompt: 'Từ trái nghĩa gần nhất với “ancient” là gì?', options: ['Modern', 'Quiet', 'Heavy', 'Narrow'], answer: 0 },
  { topic: 'english', prompt: '“She ___ to school every day.”', options: ['go', 'goes', 'going', 'gone'], answer: 1 },
  { topic: 'english', prompt: '“Reliable” có nghĩa gần nhất là gì?', options: ['Đáng tin cậy', 'Ồn ào', 'Xa xôi', 'Đắt đỏ'], answer: 0 },
  { topic: 'science', prompt: 'Nước đóng băng ở nhiệt độ nào theo thang Celsius?', options: ['0°', '10°', '32°', '100°'], answer: 0 },
  { topic: 'science', prompt: 'Hành tinh nào gần Mặt Trời nhất?', options: ['Sao Thủy', 'Sao Kim', 'Trái Đất', 'Sao Hỏa'], answer: 0 },
  { topic: 'science', prompt: 'Quá trình cây dùng ánh sáng tạo thức ăn gọi là gì?', options: ['Quang hợp', 'Hô hấp', 'Bay hơi', 'Lên men'], answer: 0 },
  { topic: 'general', prompt: 'Một tuần có bao nhiêu ngày?', options: ['5', '6', '7', '8'], answer: 2 },
  { topic: 'general', prompt: 'Đại dương lớn nhất thế giới là gì?', options: ['Thái Bình Dương', 'Đại Tây Dương', 'Ấn Độ Dương', 'Bắc Băng Dương'], answer: 0 },
  { topic: 'general', prompt: 'Tam giác có bao nhiêu cạnh?', options: ['2', '3', '4', '5'], answer: 1 },
  { topic: 'general', prompt: 'Một giờ có bao nhiêu phút?', options: ['30', '45', '60', '90'], answer: 2 },
  { topic: 'science', prompt: 'Ký hiệu hóa học của oxy là gì?', options: ['O', 'Ox', 'Oy', 'C'], answer: 0 },
  { topic: 'technology', prompt: 'Trong mật khẩu, yếu tố nào giúp tăng an toàn?', options: ['Dùng nhiều loại ký tự', 'Dùng tên riêng', 'Dùng cùng một mật khẩu', 'Chia sẻ công khai'], answer: 0 },
];

const WORDS = new Set(
  'about above actor acute admit adopt adult after again agent agree ahead alarm album alert alien alive allow alone along alter among angel angry apart apple apply arena argue arise armor around arrow aside asset audio avoid award aware bacon basic beach began begin being below bench birth black blame blind block board brain bread break brick brief bring broad brown brush build bunch buyer cable calm camel camera candle carbon career carpet carry catch cause chain chair charm chart chase cheap check chest chief child civil claim class clean clear climb clock close cloud coach coast color comic coming common coral corner cotton could count court cover craft crash cream crime cross crowd crown curve cycle dance dated dealt decade delay depth dream dress drink drive earth eight elbow elect elite empty enemy enjoy enter entry equal error event every exact exist extra faint faith fancy fatal fault favor feast fence field fifth fifty fight final first flame flash fleet floor flour focus force frame fresh front fruit future giant given glass globe glory going grace grade grand grant grass great green group guard guess guest guide habit happy heart heavy hello honey honor horse hotel house human humor ideal image imply index inner input ivory jolly joint judge juice knife known label labor later laugh layer learn lease least leave legal level light limit local logic loose loyal lucky lunch magic major maker march match maybe medal media mercy metal meter might minor model money month moral motor mount mouse mouth movie music name native nerve never newly night noble noise north noted novel nurse occur ocean offer often order other ought owner paint panel paper party peace phase phone photo piece pilot pitch place plain plane plant plate point power press price pride prime print prize proof proud quick quiet quite raise range rapid ratio reach ready relax reply right river robot rough round route royal rural scale scene scope score sense serve seven sharp sheet shelf shell shine shirt shock short sight silly since skill sleep small smart smoke solid solve sorry sound south space spare speak speed spend sport staff stage start state steam steel stick still stone store story strip sugar super sweet table taken taste teach teeth thank their theme there thick thing think third those three throw tight time tired title today token topic total touch tough tower track trade train treat trend trial trick truck truly trust truth twice under union unity until upper urban usage usual value video visit vital voice waste watch water weird where which while white whole woman world worry write wrong young youth'
    .split(' '),
);

const TYPERACE_TEXTS = [
  'Small steps every day lead to big results.',
  'Focus on one task at a time and finish it well.',
  'Take a short break, then get back to work with fresh energy.',
  'Learning is a habit, not a single event.',
  'Turn off distractions and give your mind some quiet space.',
  'Review your notes today so you remember them tomorrow.',
  'Done is better than perfect when you are just getting started.',
  'A clear plan makes a busy day feel lighter.',
];

const HANGMAN_WORDS: { word: string; hint: string }[] = [
  { word: 'LIBRARY', hint: 'Nơi mượn sách để đọc' },
  { word: 'NOTEBOOK', hint: 'Dùng để ghi chép bài' },
  { word: 'TEACHER', hint: 'Người dạy học' },
  { word: 'PENCIL', hint: 'Dụng cụ viết, tẩy được' },
  { word: 'SCIENCE', hint: 'Môn học về tự nhiên' },
  { word: 'HISTORY', hint: 'Môn học về quá khứ' },
  { word: 'KEYBOARD', hint: 'Dùng để gõ chữ vào máy tính' },
  { word: 'PLANET', hint: 'Trái Đất là một …' },
  { word: 'GARDEN', hint: 'Nơi trồng hoa và cây' },
  { word: 'COFFEE', hint: 'Đồ uống giúp tỉnh táo' },
  { word: 'HOLIDAY', hint: 'Ngày nghỉ lễ' },
  { word: 'MOUNTAIN', hint: 'Cao hơn đồi rất nhiều' },
  { word: 'RAINBOW', hint: 'Xuất hiện sau mưa, có 7 màu' },
  { word: 'CALENDAR', hint: 'Xem ngày tháng ở đây' },
];

/** Các đoạn bao quanh ô (r,c) trong trò Nối điểm */
export function dotsBoxEdges(r: number, c: number) {
  return [r * DOTS_COLS + c, (r + 1) * DOTS_COLS + c, DOTS_H + r * (DOTS_COLS + 1) + c, DOTS_H + r * (DOTS_COLS + 1) + c + 1];
}

/** Có đủ 5 quân liên tiếp đi qua ô i không */
export function gomokuWins(board: (string | null)[], i: number) {
  const mark = board[i];
  if (!mark) return false;
  const r0 = Math.floor(i / GOMOKU_SIZE);
  const c0 = i % GOMOKU_SIZE;
  for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
    let count = 1;
    for (const sign of [1, -1]) {
      let r = r0 + dr * sign;
      let c = c0 + dc * sign;
      while (r >= 0 && r < GOMOKU_SIZE && c >= 0 && c < GOMOKU_SIZE && board[r * GOMOKU_SIZE + c] === mark) {
        count++;
        r += dr * sign;
        c += dc * sign;
      }
    }
    if (count >= 5) return true;
  }
  return false;
}

function makeTeamPuzzle(players: Player[]): TeamState {
  const puzzles = [
    { target: 'FOCUS', question: 'Điều gì giúp bạn giữ sự chú ý vào việc đang làm?', clues: ['Từ này có 5 chữ cái.', 'Bắt đầu bằng chữ F.', 'Kết thúc bằng chữ S.', 'Có chữ O ở vị trí thứ hai.'] },
    { target: 'PLANT', question: 'Thứ gì lớn lên từ hạt và cần được chăm sóc?', clues: ['Từ này có 5 chữ cái.', 'Bắt đầu bằng chữ P.', 'Kết thúc bằng chữ T.', 'Có chữ A ở vị trí thứ ba.'] },
    { target: 'WATER', question: 'Thứ gì cây cần để sống và con người uống mỗi ngày?', clues: ['Từ này có 5 chữ cái.', 'Bắt đầu bằng chữ W.', 'Kết thúc bằng chữ R.', 'Có chữ T ở vị trí thứ ba.'] },
  ];
  const selected = randomItem(puzzles);
  return {
    target: selected.target,
    question: selected.question,
    clues: Object.fromEntries(players.map((p, i) => [p.id, selected.clues[i % selected.clues.length]])),
    solved: false,
    attempts: 0,
  };
}

export function newGameState(game: PlayGame, players: Player[], now = Date.now()): GameState {
  const ids = players.map((p) => p.id);
  if (game === 'tictactoe') return { board: Array(9).fill(null), turn: ids[0], winner: null, draw: false };
  if (game === 'rps') return { round: 1, bestOf: 3, picks: {}, wins: scoreRecord(players), lastRound: null };
  if (game === 'quiz') {
    const questions = clone(QUIZ).sort(() => Math.random() - 0.5).slice(0, 8);
    return { questions, index: 0, answers: {}, scores: scoreRecord(players), lastAnswer: null, questionStartedAt: now };
  }
  if (game === 'memory') {
    const pairs = ['🍎', '🐱', '🚀', '🌈', '🎸', '⚽', '🐢', '🍩'];
    const cards = [...pairs, ...pairs].sort(() => Math.random() - 0.5);
    return { cards, opened: [], matched: [], turnIndex: 0, scores: scoreRecord(players), mismatchAt: null };
  }
  if (game === 'connect4') return { board: Array(42).fill(null), turn: ids[0], winner: null, draw: false };
  if (game === 'word') return { letters: 'A E I O R S T N L D'.replace(/ /g, ''), scores: scoreRecord(players), words: Object.fromEntries(ids.map((id) => [id, []])), passed: [], endsAt: now + 90_000 };
  if (game === 'number') {
    const a = 2 + Math.floor(Math.random() * 18);
    const b = 2 + Math.floor(Math.random() * 18);
    const op = randomItem(['+', '-', '×'] as const);
    return { round: 1, rounds: 5, a, b, op, answer: op === '+' ? a + b : op === '-' ? a - b : a * b, answers: {}, scores: scoreRecord(players), startedAt: now };
  }
  if (game === 'gomoku') return { board: Array(GOMOKU_SIZE * GOMOKU_SIZE).fill(null), turn: ids[0], winner: null, draw: false, last: null };
  if (game === 'dots') return { lines: Array(DOTS_LINES).fill(null), boxes: Array(DOTS_ROWS * DOTS_COLS).fill(null), turnIndex: 0, scores: scoreRecord(players) };
  if (game === 'typerace') return { text: randomItem(TYPERACE_TEXTS), startedAt: now, endsAt: now + TYPERACE_MS, finished: {}, scores: scoreRecord(players) };
  if (game === 'hangman') {
    const pick = randomItem(HANGMAN_WORDS);
    return { word: pick.word, hint: pick.hint, guessed: [], wrong: 0, turnIndex: 0, scores: scoreRecord(players) };
  }
  return makeTeamPuzzle(players);
}

function winnerFor(scores: Record<string, number>, ids: string[]) {
  const sorted = ids.map((id) => ({ id, score: scores[id] ?? 0 })).sort((a, b) => b.score - a.score);
  return sorted[0]?.score === sorted[1]?.score ? null : sorted[0]?.id ?? null;
}

function typeRaceWinner(s: TypeRaceState, ids: string[]) {
  const done = ids.filter((id) => s.finished[id] !== undefined).sort((a, b) => s.finished[a] - s.finished[b]);
  return done[0] ?? null;
}

function ticWinner(board: (string | null)[], mark: string) {
  const wins = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
  return wins.some((line) => line.every((i) => board[i] === mark));
}

function connectWinner(board: (string | null)[], mark: string) {
  for (let r = 0; r < 6; r++)
    for (let c = 0; c < 7; c++) {
      const i = r * 7 + c;
      if (board[i] !== mark) continue;
      for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
        if (
          [1, 2, 3].every((n) => {
            const row = r + dr * n;
            const col = c + dc * n;
            return row >= 0 && row < 6 && col >= 0 && col < 7 && board[row * 7 + col] === mark;
          })
        )
          return true;
      }
    }
  return false;
}

export function applyGameAction(game: PlayGame, current: GameState, userId: string, action: string, value: unknown, players: Player[], now = Date.now()): GameMoveResult {
  const state = clone(current);
  const ids = players.map((p) => p.id);
  if (!ids.includes(userId)) throw badRequest('Bạn không ở trong phòng này');

  if (game === 'tictactoe') {
    const s = state as TttState;
    if (action !== 'move' || !Number.isInteger(value) || Number(value) < 0 || Number(value) > 8) throw badRequest('Nước đi không hợp lệ');
    if (s.winner || s.draw) throw conflict('Ván chơi đã kết thúc');
    if (s.turn !== userId) throw conflict('Chưa đến lượt của bạn');
    if (s.board[Number(value)] !== null) throw conflict('Ô này đã có quân');
    s.board[Number(value)] = userId === ids[0] ? 'X' : 'O';
    if (ticWinner(s.board, s.board[Number(value)]!)) s.winner = userId;
    else if (s.board.every(Boolean)) s.draw = true;
    else s.turn = ids.find((id) => id !== userId)!;
    return { state: s, complete: Boolean(s.winner || s.draw), winner: s.winner };
  }

  if (game === 'connect4') {
    const s = state as ConnectState;
    if (action !== 'drop' || !Number.isInteger(value) || Number(value) < 0 || Number(value) > 6) throw badRequest('Cột không hợp lệ');
    if (s.winner || s.draw) throw conflict('Ván chơi đã kết thúc');
    if (s.turn !== userId) throw conflict('Chưa đến lượt của bạn');
    const col = Number(value);
    let row = -1;
    for (let r = 5; r >= 0; r--) if (s.board[r * 7 + col] === null) { row = r; break; }
    if (row < 0) throw conflict('Cột này đã đầy');
    const i = row * 7 + col;
    s.board[i] = userId === ids[0] ? 'R' : 'Y';
    if (connectWinner(s.board, s.board[i]!)) s.winner = userId;
    else if (s.board.every(Boolean)) s.draw = true;
    else s.turn = ids.find((id) => id !== userId)!;
    return { state: s, complete: Boolean(s.winner || s.draw), winner: s.winner };
  }

  if (game === 'gomoku') {
    const s = state as GomokuState;
    const size = GOMOKU_SIZE * GOMOKU_SIZE;
    if (action !== 'move' || !Number.isInteger(value) || Number(value) < 0 || Number(value) >= size) throw badRequest('Nước đi không hợp lệ');
    if (s.winner || s.draw) throw conflict('Ván chơi đã kết thúc');
    if (s.turn !== userId) throw conflict('Chưa đến lượt của bạn');
    const i = Number(value);
    if (s.board[i] !== null) throw conflict('Ô này đã có quân');
    s.board[i] = userId === ids[0] ? 'X' : 'O';
    s.last = i;
    if (gomokuWins(s.board, i)) s.winner = userId;
    else if (s.board.every(Boolean)) s.draw = true;
    else s.turn = ids.find((id) => id !== userId)!;
    return { state: s, complete: Boolean(s.winner || s.draw), winner: s.winner };
  }

  if (game === 'dots') {
    const s = state as DotsState;
    if (ids[s.turnIndex % ids.length] !== userId) throw conflict('Chưa đến lượt của bạn');
    if (action !== 'line' || !Number.isInteger(value) || Number(value) < 0 || Number(value) >= DOTS_LINES) throw badRequest('Đoạn nối không hợp lệ');
    const line = Number(value);
    if (s.lines[line] !== null) throw conflict('Đoạn này đã được nối');
    s.lines[line] = userId;
    let closed = 0;
    for (let r = 0; r < DOTS_ROWS; r++)
      for (let c = 0; c < DOTS_COLS; c++) {
        const b = r * DOTS_COLS + c;
        if (s.boxes[b] === null && dotsBoxEdges(r, c).includes(line) && dotsBoxEdges(r, c).every((e) => s.lines[e] !== null)) {
          s.boxes[b] = userId;
          closed++;
        }
      }
    s.scores[userId] = (s.scores[userId] ?? 0) + closed;
    if (!closed) s.turnIndex = (s.turnIndex + 1) % ids.length; // khép được ô thì đi tiếp
    const done = s.boxes.every(Boolean);
    return { state: s, complete: done, winner: done ? winnerFor(s.scores, ids) : null };
  }

  if (game === 'typerace') {
    const s = state as TypeRaceState;
    if (now >= s.endsAt) return { state: s, complete: true, winner: typeRaceWinner(s, ids) };
    if (action !== 'finish' || typeof value !== 'string') throw badRequest('Hành động không hợp lệ');
    if (s.finished[userId] !== undefined) throw conflict('Bạn đã về đích');
    const norm = (t: string) => t.trim().replace(/\s+/g, ' ');
    if (norm(value) !== norm(s.text)) throw badRequest('Câu gõ chưa khớp, kiểm tra lại từng chữ nhé');
    const ms = now - s.startedAt;
    s.finished[userId] = ms;
    const rank = Object.keys(s.finished).length;
    s.scores[userId] = Math.max(10, 100 - (rank - 1) * 20) + Math.max(0, 60 - Math.floor(ms / 1000));
    const done = rank >= ids.length;
    return { state: s, complete: done, winner: done ? typeRaceWinner(s, ids) : null };
  }

  if (game === 'hangman') {
    const s = state as HangmanState;
    if (ids[s.turnIndex % ids.length] !== userId) throw conflict('Chưa đến lượt của bạn');
    const letter = typeof value === 'string' ? value.trim().toUpperCase() : '';
    if (action !== 'guess' || !/^[A-Z]$/.test(letter)) throw badRequest('Hãy chọn một chữ cái A–Z');
    if (s.guessed.includes(letter)) throw conflict('Chữ này đã được đoán');
    s.guessed.push(letter);
    const hits = [...s.word].filter((ch) => ch === letter).length;
    if (hits) s.scores[userId] = (s.scores[userId] ?? 0) + hits * 10;
    else {
      s.wrong += 1;
      s.turnIndex = (s.turnIndex + 1) % ids.length;
    }
    const solved = [...s.word].every((ch) => s.guessed.includes(ch));
    if (solved) s.scores[userId] = (s.scores[userId] ?? 0) + 30; // thưởng người đoán chữ cuối
    const done = solved || s.wrong >= HANGMAN_MAX_WRONG;
    return { state: s, complete: done, winner: done ? winnerFor(s.scores, ids) : null };
  }

  if (game === 'rps') {
    const s = state as RpsState;
    if (action !== 'pick' || !['rock', 'paper', 'scissors'].includes(String(value))) throw badRequest('Lựa chọn không hợp lệ');
    if (s.picks[userId]) throw conflict('Bạn đã chọn lượt này');
    s.picks[userId] = String(value);
    if (Object.keys(s.picks).length < ids.length) return { state: s, complete: false, winner: null };
    const [a, b] = ids;
    const beats: Record<string, string> = { rock: 'scissors', paper: 'rock', scissors: 'paper' };
    const roundWinner = s.picks[a] === s.picks[b] ? null : beats[s.picks[a]] === s.picks[b] ? a : b;
    if (roundWinner) s.wins[roundWinner] += 1;
    s.lastRound = { picks: { ...s.picks }, winner: roundWinner };
    const needed = Math.ceil(s.bestOf / 2);
    if (s.wins[a] >= needed || s.wins[b] >= needed || s.round >= s.bestOf) {
      return { state: s, complete: true, winner: winnerFor(s.wins, ids) };
    }
    s.round += 1;
    s.picks = {};
    return { state: s, complete: false, winner: null };
  }

  if (game === 'quiz') {
    const s = state as QuizState;
    const question = s.questions[s.index];
    if (!question || action !== 'answer' || !Number.isInteger(value) || Number(value) < 0 || Number(value) >= question.options.length) throw badRequest('Đáp án không hợp lệ');
    if (s.answers[userId]) throw conflict('Bạn đã trả lời câu này');
    const correct = Number(value) === question.answer;
    const points = correct ? 100 + Math.max(0, 50 - Math.floor((now - s.questionStartedAt) / 500)) : 0;
    s.answers[userId] = { choice: Number(value), points };
    s.scores[userId] += points;
    if (Object.keys(s.answers).length < ids.length) return { state: s, complete: false, winner: null };
    s.lastAnswer = { correct: question.answer, points: Object.fromEntries(ids.map((id) => [id, s.answers[id].points])) };
    if (s.index + 1 >= s.questions.length) return { state: s, complete: true, winner: winnerFor(s.scores, ids) };
    s.index += 1;
    s.answers = {};
    s.questionStartedAt = now;
    return { state: s, complete: false, winner: null };
  }

  if (game === 'memory') {
    const s = state as MemoryState;
    if (action !== 'flip' || !Number.isInteger(value) || Number(value) < 0 || Number(value) >= s.cards.length) throw badRequest('Vị trí thẻ không hợp lệ');
    if (s.matched.length === s.cards.length) throw conflict('Ván chơi đã kết thúc');
    if (s.turnIndex !== ids.indexOf(userId)) throw conflict('Chưa đến lượt của bạn');
    if (s.opened.includes(Number(value)) || s.matched.includes(Number(value))) throw conflict('Thẻ này không thể lật');
    if (s.opened.length === 2) {
      if (!s.mismatchAt || now - s.mismatchAt < 1200) throw conflict('Hãy chờ xem hai thẻ vừa lật');
      s.opened = [];
      s.mismatchAt = null;
    }
    s.opened.push(Number(value));
    if (s.opened.length === 2) {
      const [a, b] = s.opened;
      if (s.cards[a] === s.cards[b]) {
        s.matched.push(a, b);
        s.scores[userId] += 1;
        s.opened = [];
      } else {
        s.turnIndex = (s.turnIndex + 1) % ids.length;
        s.mismatchAt = now;
      }
    }
    const complete = s.matched.length === s.cards.length;
    return { state: s, complete, winner: complete ? winnerFor(s.scores, ids) : null };
  }

  if (game === 'word') {
    const s = state as WordState;
    if (s.passed.includes(userId)) throw conflict('Bạn đã kết thúc lượt');
    if (now >= s.endsAt) return { state: s, complete: true, winner: winnerFor(s.scores, ids) };
    if (action === 'pass') {
      s.passed.push(userId);
    } else if (action === 'word' && typeof value === 'string') {
      const word = value.trim().toLowerCase();
      if (!/^[a-z]{3,10}$/.test(word) || !WORDS.has(word)) throw badRequest('Từ tiếng Anh này chưa có trong bộ từ hiện tại');
      const available = [...s.letters.toLowerCase()];
      for (const letter of word) {
        const index = available.indexOf(letter);
        if (index < 0) throw badRequest('Từ này không tạo được từ các chữ cái đang có');
        available.splice(index, 1);
      }
      if (ids.some((id) => s.words[id].includes(word))) throw conflict('Từ này đã được dùng');
      s.words[userId].push(word);
      s.scores[userId] += word.length;
    } else throw badRequest('Hành động không hợp lệ');
    return { state: s, complete: s.passed.length === ids.length, winner: s.passed.length === ids.length ? winnerFor(s.scores, ids) : null };
  }

  if (game === 'number') {
    const s = state as NumberState;
    if (action !== 'answer' || !Number.isInteger(value) || s.answers[userId] !== undefined) throw badRequest('Câu trả lời không hợp lệ');
    const answer = Number(value);
    s.answers[userId] = answer;
    if (answer === s.answer) s.scores[userId] += 100 + Math.max(0, 50 - Math.floor((now - s.startedAt) / 500));
    if (Object.keys(s.answers).length < ids.length) return { state: s, complete: false, winner: null };
    if (s.round >= s.rounds) {
      s.round = s.rounds + 1;
      return { state: s, complete: true, winner: winnerFor(s.scores, ids) };
    }
    const a = 2 + Math.floor(Math.random() * 18);
    const b = 2 + Math.floor(Math.random() * 18);
    const op = randomItem(['+', '-', '×'] as const);
    s.round += 1;
    s.a = a;
    s.b = b;
    s.op = op;
    s.answer = op === '+' ? a + b : op === '-' ? a - b : a * b;
    s.answers = {};
    s.startedAt = now;
    return { state: s, complete: false, winner: null };
  }

  const s = state as TeamState;
  if (s.solved) throw conflict('Đội đã giải được câu đố');
  if (action !== 'answer' || typeof value !== 'string' || value.trim().toUpperCase() !== s.target) {
    s.attempts += 1;
    return { state: s, complete: false, winner: null };
  }
  s.solved = true;
  return { state: s, complete: true, winner: null };
}

export function publicGameState(game: PlayGame, state: GameState, userId: string): Record<string, unknown> {
  const copy = clone(state);
  if (game === 'rps') {
    const s = copy as RpsState;
    if (Object.keys(s.picks).length < 2) return { ...s, picks: Object.keys(s.picks) };
  }
  if (game === 'quiz') {
    const s = copy as QuizState;
    const questions = s.questions.map((q, i) => {
      const { answer, ...visible } = q;
      return { ...visible, ...(i < s.index ? { correct: answer } : {}) };
    });
    const current = s.questions[s.index];
    const answerResult = s.lastAnswer && s.index > 0 ? s.lastAnswer : null;
    return { index: s.index, questions: questions.slice(s.index, s.index + 1), scores: s.scores, answered: Object.keys(s.answers), lastAnswer: answerResult, complete: !current };
  }
  if (game === 'memory') {
    const s = copy as MemoryState;
    const visible = new Set([...s.opened, ...s.matched]);
    return { ...s, cards: s.cards.map((card, i) => (visible.has(i) ? card : null)) };
  }
  if (game === 'word') {
    const s = copy as WordState;
    return { ...s, remainingSeconds: Math.max(0, Math.ceil((s.endsAt - Date.now()) / 1000)), endsAt: undefined };
  }
  if (game === 'number') {
    const s = copy as NumberState;
    return { round: s.round, rounds: s.rounds, a: s.a, b: s.b, op: s.op, answers: Object.keys(s.answers), scores: s.scores, complete: s.round > s.rounds };
  }
  if (game === 'dots') {
    const s = copy as DotsState;
    return { ...s, rows: DOTS_ROWS, cols: DOTS_COLS };
  }
  if (game === 'typerace') {
    const s = copy as TypeRaceState;
    return { text: s.text, finished: s.finished, scores: s.scores, remainingSeconds: Math.max(0, Math.ceil((s.endsAt - Date.now()) / 1000)) };
  }
  if (game === 'hangman') {
    const s = copy as HangmanState;
    const over = s.wrong >= HANGMAN_MAX_WRONG || [...s.word].every((ch) => s.guessed.includes(ch));
    return {
      mask: [...s.word].map((ch) => (over || s.guessed.includes(ch) ? ch : null)),
      hint: s.hint,
      guessed: s.guessed,
      wrong: s.wrong,
      maxWrong: HANGMAN_MAX_WRONG,
      turnIndex: s.turnIndex,
      scores: s.scores,
    };
  }
  if (game === 'team_puzzle') {
    const s = copy as TeamState;
    return { question: s.question, clue: s.clues[userId] ?? '', solved: s.solved, attempts: s.attempts };
  }
  return copy as unknown as Record<string, unknown>;
}

/** Trò có giới hạn thời gian: hết giờ thì kết thúc ván */
export function isExpired(game: PlayGame, state: GameState, now = Date.now()) {
  return (game === 'word' || game === 'typerace') && now >= Number((state as { endsAt?: number }).endsAt ?? 0);
}

export function expireGame(game: PlayGame, state: GameState, playerIds: string[], now = Date.now()) {
  if (game === 'typerace') return typeRaceWinner(state as TypeRaceState, playerIds);
  if (game !== 'word') return null;
  const s = state as WordState;
  return now >= s.endsAt ? winnerFor(s.scores, playerIds) : null;
}
