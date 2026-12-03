'use client';

import { FormEvent, useEffect, useMemo, useState } from 'react';
import { LANG, tr } from '@/lib/i18n';
import { makeQuiz, pickLang, QUIZ_TOPICS, type QuizTopic } from '@/lib/quizBank';

export type SoloGameId = 'tictactoe' | 'rps' | 'quiz' | 'memory' | 'connect4' | 'word' | 'number' | 'team_puzzle';

const TITLES: Record<SoloGameId, string> = {
  tictactoe: 'Cờ caro 3x3',
  rps: 'Oẳn tù tì',
  quiz: 'Đố vui nhanh',
  memory: 'Đấu trí nhớ',
  connect4: 'Nối 4',
  word: 'Đấu từ',
  number: 'Thử thách số',
  team_puzzle: 'Giải đố đồng đội',
};

// Đố vui: lấy từ ngân hàng câu hỏi chung (lib/quizBank.ts)

const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
const PAIRS = ['🍎', '🐱', '🚀', '🌈', '🎸', '⚽', '🐢', '🍩'];
const WORDS = new Set(['listen', 'silent', 'inlet', 'lines', 'tiles', 'nest', 'sent', 'list', 'site', 'line', 'tile', 'lens', 'net', 'ten', 'sit', 'lie', 'its']);
const PUZZLES = [
  { target: 'FOCUS', question: 'Từ tiếng Anh chỉ sự tập trung là gì?', clues: ['Có 5 chữ cái.', 'Bắt đầu bằng F.', 'Kết thúc bằng S.', 'Có O ở vị trí thứ hai.'] },
  { target: 'PLANT', question: 'Thứ gì lớn lên từ hạt và cần được chăm sóc?', clues: ['Có 5 chữ cái.', 'Bắt đầu bằng P.', 'Kết thúc bằng T.', 'Có A ở vị trí thứ ba.'] },
  { target: 'WATER', question: 'Thứ gì cây cần để sống và con người uống mỗi ngày?', clues: ['Có 5 chữ cái.', 'Bắt đầu bằng W.', 'Kết thúc bằng R.', 'Có T ở vị trí thứ ba.'] },
];

function hasLine(board: (string | null)[], mark: string) {
  return LINES.some((line) => line.every((index) => board[index] === mark));
}

function chooseTicTacToeMove(board: (string | null)[]) {
  const findWinningMove = (mark: string) => board.findIndex((cell, index) => {
    if (cell) return false;
    const next = [...board];
    next[index] = mark;
    return hasLine(next, mark);
  });
  const win = findWinningMove('O');
  if (win >= 0) return win;
  const block = findWinningMove('X');
  if (block >= 0) return block;
  if (!board[4]) return 4;
  const open = board.map((cell, index) => (cell ? -1 : index)).filter((index) => index >= 0);
  return open.find((index) => [0, 2, 6, 8].includes(index)) ?? open[0];
}

function hasConnectFour(board: (string | null)[], mark: string) {
  for (let row = 0; row < 6; row++) {
    for (let col = 0; col < 7; col++) {
      if (board[row * 7 + col] !== mark) continue;
      for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
        if ([1, 2, 3].every((n) => {
          const r = row + dr * n;
          const c = col + dc * n;
          return r >= 0 && r < 6 && c >= 0 && c < 7 && board[r * 7 + c] === mark;
        })) return true;
      }
    }
  }
  return false;
}

function dropConnectFour(board: (string | null)[], col: number, mark: string) {
  const next = [...board];
  for (let row = 5; row >= 0; row--) {
    const index = row * 7 + col;
    if (!next[index]) {
      next[index] = mark;
      return next;
    }
  }
  return null;
}

function chooseConnectFourMove(board: (string | null)[]) {
  const legal = [3, 2, 4, 1, 5, 0, 6].filter((col) => dropConnectFour(board, col, 'Y'));
  for (const col of legal) {
    const next = dropConnectFour(board, col, 'Y')!;
    if (hasConnectFour(next, 'Y')) return col;
  }
  for (const col of legal) {
    const next = dropConnectFour(board, col, 'R')!;
    if (hasConnectFour(next, 'R')) return col;
  }
  return legal[0];
}

export function SoloGame({ game, onBack }: { game: SoloGameId; onBack: () => void }) {
  const [resetKey, setResetKey] = useState(0);
  return (
    <section className="card col" style={{ gap: 14 }}>
      <div className="row between">
        <h2>{tr(TITLES[game])} · {tr('Chơi một mình')}</h2>
        <button className="btn ghost sm" onClick={onBack}>{tr('← Quay lại')}</button>
      </div>
      {game === 'tictactoe' ? <TicTacToe key={resetKey} /> :
        game === 'rps' ? <RockPaperScissors key={resetKey} /> :
          game === 'quiz' ? <QuickQuiz key={resetKey} /> :
            game === 'memory' ? <MemoryBattle key={resetKey} /> :
              game === 'connect4' ? <ConnectFour key={resetKey} /> :
                game === 'word' ? <WordBattle key={resetKey} /> :
                  game === 'number' ? <NumberChallenge key={resetKey} /> :
                    <TeamPuzzle key={resetKey} />}
      {/* Tách khỏi các nút trong ván (đáp án, ô cờ…) để không nhầm */}
      <div className="solo-foot">
        <button className="btn ghost sm" onClick={() => setResetKey((value) => value + 1)}>↻ {tr('Ván mới')}</button>
      </div>
    </section>
  );
}

function TicTacToe() {
  const [board, setBoard] = useState<(string | null)[]>(Array(9).fill(null));
  const [result, setResult] = useState('');
  const move = (index: number) => {
    if (board[index] || result) return;
    const playerMove = [...board];
    playerMove[index] = 'X';
    if (hasLine(playerMove, 'X')) {
      setBoard(playerMove);
      setResult(tr('Bạn thắng!'));
      return;
    }
    if (playerMove.every(Boolean)) {
      setBoard(playerMove);
      setResult(tr('Hòa!'));
      return;
    }
    const botIndex = chooseTicTacToeMove(playerMove);
    const next = [...playerMove];
    if (botIndex !== undefined) next[botIndex] = 'O';
    setBoard(next);
    setResult(hasLine(next, 'O') ? tr('Máy thắng!') : next.every(Boolean) ? tr('Hòa!') : '');
  };
  return <div className="col"><p>{result || tr('Bạn là X · Máy là O')}</p><div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 72px)', gap: 6 }}>{board.map((cell, index) => <button key={index} className="btn secondary" style={{ minHeight: 64, fontSize: 24 }} disabled={Boolean(cell) || Boolean(result)} onClick={() => move(index)}>{cell ?? '·'}</button>)}</div></div>;
}

function RockPaperScissors() {
  const [round, setRound] = useState(0);
  const [score, setScore] = useState({ player: 0, bot: 0 });
  const [last, setLast] = useState('');
  const choices = [
    { id: 'rock', label: '✊ Búa' },
    { id: 'paper', label: '✋ Bao' },
    { id: 'scissors', label: '✌️ Kéo' },
  ];
  const pick = (player: string) => {
    if (round >= 5) return;
    const bot = choices[Math.floor(Math.random() * choices.length)].id;
    const beats: Record<string, string> = { rock: 'scissors', paper: 'rock', scissors: 'paper' };
    const outcome = player === bot ? 0 : beats[player] === bot ? 1 : -1;
    setScore((value) => ({ player: value.player + (outcome === 1 ? 1 : 0), bot: value.bot + (outcome === -1 ? 1 : 0) }));
    setLast(tr(outcome === 1 ? 'Bạn thắng lượt này!' : outcome === -1 ? 'Máy thắng lượt này!' : 'Lượt này hòa!'));
    setRound((value) => value + 1);
  };
  return <div className="col"><p>{tr('Vòng {0}/5', round)} · {tr('Bạn {0} - Máy {1}', score.player, score.bot)}</p>{last && <p>{last}</p>}
    {round >= 5 ? <h3>{tr(score.player === score.bot ? 'Hòa!' : score.player > score.bot ? 'Bạn thắng!' : 'Máy thắng!')}</h3> :
      <div className="row">{choices.map((choice) => <button key={choice.id} className="btn secondary" onClick={() => pick(choice.id)}>{tr(choice.label)}</button>)}</div>}
  </div>;
}

const QUIZ_LEN = 10;
function QuickQuiz() {
  const [topic, setTopic] = useState<QuizTopic | 'all'>('all');
  const [round, setRound] = useState(0);
  const questions = useMemo(() => makeQuiz(QUIZ_LEN, LANG, topic), [topic, round]); // eslint-disable-line react-hooks/exhaustive-deps
  const [index, setIndex] = useState(0);
  const [score, setScore] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const total = questions.length;
  const finished = index >= total;
  const q = questions[index];
  const restart = (t: QuizTopic | 'all' = topic) => {
    setTopic(t);
    setRound((r) => r + 1);
    setIndex(0);
    setScore(0);
    setPicked(null);
  };
  const answer = (choice: number) => {
    if (finished || picked !== null) return;
    setPicked(choice);
    if (choice === q.answer) setScore((v) => v + 1);
    // hiện đúng/sai một chút rồi sang câu sau
    setTimeout(() => {
      setPicked(null);
      setIndex((v) => v + 1);
    }, 900);
  };
  return (
    <div className="col" style={{ gap: 12 }}>
      <div className="quiz-topics">
        {[{ id: 'all' as const, label: 'Tất cả|All' }, ...QUIZ_TOPICS].map((t) => (
          <button key={t.id} className={`chip ${topic === t.id ? 'active' : ''}`} onClick={() => restart(t.id)}>
            {pickLang(t.label, LANG)}
          </button>
        ))}
      </div>
      {finished ? (
        <div className="col" style={{ alignItems: 'center', gap: 10, padding: '12px 0' }}>
          <span style={{ fontSize: 40 }} aria-hidden>{score >= total * 0.8 ? '🏆' : score >= total / 2 ? '👍' : '📚'}</span>
          <h3 style={{ margin: 0 }}>{tr('Kết quả: {0}/{1} câu đúng', score, total)}</h3>
          <button className="btn" onClick={() => restart()}>{tr('Làm bộ câu hỏi khác')}</button>
        </div>
      ) : (
        <>
          <div className="row between small">
            <span className="muted">{tr('Câu {0}/{1}', index + 1, total)}</span>
            <b>✅ {score}</b>
          </div>
          <div className="progress"><span style={{ width: `${(index / total) * 100}%` }} /></div>
          <h3 style={{ margin: '4px 0' }}>{q.prompt}</h3>
          <div className="quiz-options">
            {q.options.map((option, choice) => {
              const state = picked === null ? '' : choice === q.answer ? 'right' : choice === picked ? 'wrong' : 'dim';
              return (
                <button key={option} className={`quiz-option ${state}`} disabled={picked !== null} onClick={() => answer(choice)}>
                  <span className="quiz-letter" aria-hidden>{'ABCD'[choice]}</span>
                  <span>{option}</span>
                </button>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}

function MemoryBattle() {
  const cards = useMemo(() => [...PAIRS, ...PAIRS].sort(() => Math.random() - 0.5), []);
  const [opened, setOpened] = useState<number[]>([]);
  const [matched, setMatched] = useState<number[]>([]);
  const [turns, setTurns] = useState(0);
  const complete = matched.length === cards.length;
  useEffect(() => {
    if (opened.length !== 2 || cards[opened[0]] === cards[opened[1]]) return;
    const timer = setTimeout(() => setOpened([]), 700);
    return () => clearTimeout(timer);
  }, [opened, cards]);
  const flip = (index: number) => {
    if (opened.length === 2 || opened.includes(index) || matched.includes(index) || complete) return;
    const next = [...opened, index];
    if (next.length === 2) {
      setTurns((value) => value + 1);
      if (cards[next[0]] === cards[next[1]]) {
        setMatched((value) => [...value, ...next]);
        setOpened([]);
        return;
      }
    }
    setOpened(next);
  };
  return <div className="col"><p>{complete ? tr('Đã tìm đủ cặp sau {0} lượt.', turns) : tr('Số lượt: {0}', turns)}</p>
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(54px, 76px))', gap: 8 }}>{cards.map((card, index) => {
      const visible = opened.includes(index) || matched.includes(index);
      return <button key={index} className="btn secondary" style={{ minHeight: 62, fontSize: 24 }} disabled={visible || opened.length === 2 || complete} onClick={() => flip(index)}>{visible ? card : '❔'}</button>;
    })}</div>
  </div>;
}

function ConnectFour() {
  const [board, setBoard] = useState<(string | null)[]>(Array(42).fill(null));
  const [result, setResult] = useState('');
  const drop = (col: number) => {
    if (result) return;
    const playerMove = dropConnectFour(board, col, 'R');
    if (!playerMove) return;
    if (hasConnectFour(playerMove, 'R')) {
      setBoard(playerMove);
      setResult(tr('Bạn thắng!'));
      return;
    }
    if (playerMove.every(Boolean)) {
      setBoard(playerMove);
      setResult(tr('Hòa!'));
      return;
    }
    const botColumn = chooseConnectFourMove(playerMove);
    const next = botColumn === undefined ? playerMove : dropConnectFour(playerMove, botColumn, 'Y')!;
    setBoard(next);
    setResult(hasConnectFour(next, 'Y') ? tr('Máy thắng!') : next.every(Boolean) ? tr('Hòa!') : '');
  };
  return <div className="col"><p>{result || tr('Chọn một cột để thả quân đỏ. Bạn là đỏ, máy là vàng.')}</p>
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(30px, 44px))', gap: 4 }}>{Array.from({ length: 7 }, (_, col) => <button key={col} className="btn ghost sm" disabled={Boolean(result)} onClick={() => drop(col)}>↓</button>)}</div>
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(30px, 44px))', gap: 4 }}>{board.map((cell, index) => <span key={index} style={{ display: 'grid', placeItems: 'center', aspectRatio: 1, borderRadius: '50%', background: cell === 'R' ? '#e05b50' : cell === 'Y' ? '#edc942' : 'var(--surface-2)' }}>{cell ? '●' : ''}</span>)}</div>
  </div>;
}

function WordBattle() {
  const letters = 'AEILNST';
  const [input, setInput] = useState('');
  const [found, setFound] = useState<string[]>([]);
  const [seconds, setSeconds] = useState(60);
  const [message, setMessage] = useState('');
  useEffect(() => {
    if (seconds <= 0) return;
    const timer = setTimeout(() => setSeconds((value) => value - 1), 1000);
    return () => clearTimeout(timer);
  }, [seconds]);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const word = input.trim().toLowerCase();
    const available = [...letters.toLowerCase()];
    const canMake = [...word].every((letter) => {
      const index = available.indexOf(letter);
      if (index < 0) return false;
      available.splice(index, 1);
      return true;
    });
    if (!WORDS.has(word) || !canMake) setMessage(tr('Từ không hợp lệ hoặc không tạo được từ các chữ cái.'));
    else if (found.includes(word)) setMessage(tr('Từ này đã được tìm.'));
    else {
      setFound((value) => [...value, word]);
      setMessage(tr('Tìm được từ {0}!', word));
      setInput('');
    }
  };
  return <div className="col"><p>{tr('Chữ cái')}: <b>{letters.split('').join(' ')}</b> · {tr('Thời gian còn: {0} giây', seconds)}</p>
    {seconds > 0 && <form className="row" onSubmit={submit}><input className="grow" value={input} onChange={(event) => setInput(event.target.value)} maxLength={7} autoComplete="off" /><button className="btn" disabled={!input.trim()}>{tr('Gửi từ')}</button></form>}
    <p>{tr('Điểm: {0}', found.reduce((sum, word) => sum + word.length, 0))}</p><div className="row">{found.map((word) => <span key={word} className="badge">{word}</span>)}</div>{message && <p>{message}</p>}
  </div>;
}

function NumberChallenge() {
  const makeQuestion = () => {
    const op = ['+', '-', '×'][Math.floor(Math.random() * 3)];
    let a = 2 + Math.floor(Math.random() * 12);
    let b = 2 + Math.floor(Math.random() * 12);
    if (op === '-' && b > a) [a, b] = [b, a];
    return { a, b, op, answer: op === '+' ? a + b : op === '-' ? a - b : a * b };
  };
  const [question, setQuestion] = useState(makeQuestion);
  const [round, setRound] = useState(1);
  const [score, setScore] = useState(0);
  const [input, setInput] = useState('');
  const [finished, setFinished] = useState(false);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (Number(input) === question.answer) setScore((value) => value + 1);
    if (round === 5) setFinished(true);
    else {
      setRound((value) => value + 1);
      setQuestion(makeQuestion());
    }
    setInput('');
  };
  return <div className="col">{finished ? <h3>{tr('Kết quả: {0}/5 câu đúng', score)}</h3> : <>
    <p>{tr('Câu {0}/5', round)}</p><h3>{question.a} {question.op} {question.b} = ?</h3>
    <form className="row" onSubmit={submit}><input className="grow" inputMode="numeric" value={input} onChange={(event) => setInput(event.target.value)} /><button className="btn" disabled={!input.trim()}>{tr('Trả lời')}</button></form>
  </>}</div>;
}

function TeamPuzzle() {
  const puzzle = useMemo(() => PUZZLES[Math.floor(Math.random() * PUZZLES.length)], []);
  const [answer, setAnswer] = useState('');
  const [attempts, setAttempts] = useState(0);
  const [solved, setSolved] = useState(false);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (answer.trim().toUpperCase() === puzzle.target) setSolved(true);
    else setAttempts((value) => value + 1);
    setAnswer('');
  };
  return <div className="col"><h3>{tr(puzzle.question)}</h3><ul>{puzzle.clues.slice(0, Math.min(4, 2 + attempts)).map((clue) => <li key={clue}>{tr(clue)}</li>)}</ul>
    {solved ? <p>{tr('Đã giải được câu đố!')}</p> : <form className="row" onSubmit={submit}><input className="grow" value={answer} onChange={(event) => setAnswer(event.target.value)} autoCapitalize="characters" /><button className="btn" disabled={!answer.trim()}>{tr('Đoán')}</button></form>}
    {!solved && <p>{tr('Số lần thử: {0}', attempts)}</p>}
  </div>;
}
