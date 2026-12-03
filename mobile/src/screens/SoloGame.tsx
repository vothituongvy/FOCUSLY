import { useBackToClose } from '../backToClose';
import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Text, TextInput } from '../components/AppText';
import { Button, Card, Chip, Chips, H3, Muted, ProgressBar, Row } from '../components/ui';
import { colors } from '../theme';
import { LANG, tr } from '../i18n';
import { makeQuiz, pickLang, QUIZ_TOPICS, type QuizTopic } from '../quizBank';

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

// Đố vui: lấy từ ngân hàng câu hỏi chung (quizBank.ts)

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
    if (hasConnectFour(dropConnectFour(board, col, 'Y')!, 'Y')) return col;
  }
  for (const col of legal) {
    if (hasConnectFour(dropConnectFour(board, col, 'R')!, 'R')) return col;
  }
  return legal[0];
}

export function SoloGame({ game, onBack }: { game: SoloGameId; onBack: () => void }) {
  const [resetKey, setResetKey] = useState(0);
  // Nút Back / mũi tên trên thanh tiêu đề: về danh sách trò chơi
  useBackToClose(true, onBack);
  return (
    <View style={{ gap: 12 }}>
      <Card style={{ gap: 12 }}>
        <H3>{tr(TITLES[game])} · {tr('Chơi một mình')}</H3>
        {game === 'tictactoe' ? <TicTacToe key={resetKey} /> :
          game === 'rps' ? <RockPaperScissors key={resetKey} /> :
            game === 'quiz' ? <QuickQuiz key={resetKey} /> :
              game === 'memory' ? <MemoryBattle key={resetKey} /> :
                game === 'connect4' ? <ConnectFour key={resetKey} /> :
                  game === 'word' ? <WordBattle key={resetKey} /> :
                    game === 'number' ? <NumberChallenge key={resetKey} /> :
                      <TeamPuzzle key={resetKey} />}
        {/* Tách khỏi các nút trong ván (đáp án, ô cờ…) để không nhầm */}
        <View style={{ borderTopWidth: 1, borderStyle: 'dashed', borderColor: colors.border, paddingTop: 8, alignItems: 'center' }}>
          <Button small variant="ghost" icon="repeat" title={tr('Ván mới')} onPress={() => setResetKey((value) => value + 1)} />
        </View>
      </Card>
    </View>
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
  return <View style={{ gap: 10 }}><Muted>{result || tr('Bạn là X · Máy là O')}</Muted><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{board.map((cell, index) => <Button key={index} small variant="secondary" title={cell ?? '·'} disabled={Boolean(cell) || Boolean(result)} onPress={() => move(index)} style={{ width: '31%', minHeight: 58 }} />)}</View></View>;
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
  return <View style={{ gap: 8 }}><Muted>{tr('Vòng {0}/5', round)} · {tr('Bạn {0} - Máy {1}', score.player, score.bot)}</Muted>{!!last && <Muted>{last}</Muted>}
    {round >= 5 ? <H3>{tr(score.player === score.bot ? 'Hòa!' : score.player > score.bot ? 'Bạn thắng!' : 'Máy thắng!')}</H3> :
      <Row style={{ flexWrap: 'wrap' }}>{choices.map((choice) => <Button key={choice.id} small variant="secondary" title={tr(choice.label)} onPress={() => pick(choice.id)} />)}</Row>}
  </View>;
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
    setTimeout(() => {
      setPicked(null);
      setIndex((v) => v + 1);
    }, 900);
  };
  return (
    <View style={{ gap: 10 }}>
      <Chips>
        {[{ id: 'all' as const, label: 'Tất cả|All' }, ...QUIZ_TOPICS].map((t) => (
          <Chip key={t.id} label={pickLang(t.label, LANG)} active={topic === t.id} onPress={() => restart(t.id)} />
        ))}
      </Chips>
      {finished ? (
        <View style={{ alignItems: 'center', gap: 10, paddingVertical: 12 }}>
          <Text style={{ fontSize: 40 }}>{score >= total * 0.8 ? '🏆' : score >= total / 2 ? '👍' : '📚'}</Text>
          <H3>{tr('Kết quả: {0}/{1} câu đúng', score, total)}</H3>
          <Button title={tr('Làm bộ câu hỏi khác')} onPress={() => restart()} />
        </View>
      ) : (
        <>
          <Row style={{ flexWrap: 'nowrap' }}>
            <Muted style={{ flex: 1 }}>{tr('Câu {0}/{1}', index + 1, total)}</Muted>
            <Text style={{ color: colors.text, fontWeight: '800' }}>✅ {score}</Text>
          </Row>
          <ProgressBar value={index / total} />
          <H3>{q.prompt}</H3>
          {q.options.map((option, choice) => {
            const right = picked !== null && choice === q.answer;
            const wrong = picked !== null && choice === picked && choice !== q.answer;
            return (
              <Pressable
                key={option}
                disabled={picked !== null}
                onPress={() => answer(choice)}
                accessibilityRole="button"
                style={({ pressed }) => ({
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 10,
                  padding: 12,
                  borderRadius: 12,
                  borderWidth: 1.5,
                  borderColor: right ? colors.success : wrong ? colors.danger : colors.border,
                  backgroundColor: right ? colors.successSoft : wrong ? colors.dangerSoft : pressed ? colors.markerSoft : colors.surface2,
                  opacity: picked !== null && !right && !wrong ? 0.5 : 1,
                })}
              >
                <View style={{ width: 26, height: 26, borderRadius: 8, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface }}>
                  <Text style={{ fontWeight: '800', color: colors.text, fontSize: 13 }}>{'ABCD'[choice]}</Text>
                </View>
                <Text style={{ flex: 1, color: colors.text, fontSize: 15 }}>{option}</Text>
              </Pressable>
            );
          })}
        </>
      )}
    </View>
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
  return <View style={{ gap: 8 }}><Muted>{complete ? tr('Đã tìm đủ cặp sau {0} lượt.', turns) : tr('Số lượt: {0}', turns)}</Muted>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{cards.map((card, index) => {
      const visible = opened.includes(index) || matched.includes(index);
      return <Pressable key={index} accessibilityRole="button" onPress={() => flip(index)} disabled={visible || opened.length === 2 || complete} style={{ width: '23%', aspectRatio: 1, alignItems: 'center', justifyContent: 'center', borderRadius: 10, backgroundColor: colors.surface2 }}><Text style={{ color: colors.text, fontSize: 22 }}>{visible ? card : '❔'}</Text></Pressable>;
    })}</View>
  </View>;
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
  return <View style={{ gap: 8 }}><Muted>{result || tr('Chọn một cột để thả quân đỏ. Bạn là đỏ, máy là vàng.')}</Muted>
    <View style={{ flexDirection: 'row', gap: 2 }}>{Array.from({ length: 7 }, (_, col) => <Button key={col} small variant="ghost" title="↓" disabled={Boolean(result)} onPress={() => drop(col)} style={{ width: '13.5%' }} />)}</View>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 2 }}>{board.map((cell, index) => <View key={index} style={{ width: '13.5%', aspectRatio: 1, borderRadius: 30, alignItems: 'center', justifyContent: 'center', backgroundColor: cell === 'R' ? colors.danger : cell === 'Y' ? colors.marker : colors.surface2 }}><Text style={{ color: colors.text }}>●</Text></View>)}</View>
  </View>;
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
  const submit = () => {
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
  return <View style={{ gap: 8 }}><Muted>{tr('Chữ cái')}: {letters.split('').join(' ')} · {tr('Thời gian còn: {0} giây', seconds)}</Muted>
    {seconds > 0 && <><TextInput value={input} onChangeText={setInput} autoCapitalize="none" maxLength={7} placeholder={tr('Nhập từ')} style={{ color: colors.text, borderWidth: 1, borderColor: colors.border, padding: 10, borderRadius: 10 }} /><Button title={tr('Gửi từ')} disabled={!input.trim()} onPress={submit} /></>}
    <Muted>{tr('Điểm: {0}', found.reduce((sum, word) => sum + word.length, 0))}</Muted><Muted>{found.join(' · ')}</Muted>{!!message && <Muted>{message}</Muted>}
  </View>;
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
  const submit = () => {
    if (Number(input) === question.answer) setScore((value) => value + 1);
    if (round === 5) setFinished(true);
    else {
      setRound((value) => value + 1);
      setQuestion(makeQuestion());
    }
    setInput('');
  };
  return <View style={{ gap: 8 }}>{finished ? <H3>{tr('Kết quả: {0}/5 câu đúng', score)}</H3> : <>
    <Muted>{tr('Câu {0}/5', round)}</Muted><H3>{question.a} {question.op} {question.b} = ?</H3>
    <TextInput value={input} onChangeText={setInput} keyboardType="numeric" placeholder={tr('Đáp án')} style={{ color: colors.text, borderWidth: 1, borderColor: colors.border, padding: 10, borderRadius: 10 }} /><Button title={tr('Trả lời')} disabled={!input.trim()} onPress={submit} />
  </>}</View>;
}

function TeamPuzzle() {
  const puzzle = useMemo(() => PUZZLES[Math.floor(Math.random() * PUZZLES.length)], []);
  const [answer, setAnswer] = useState('');
  const [attempts, setAttempts] = useState(0);
  const [solved, setSolved] = useState(false);
  const submit = () => {
    if (answer.trim().toUpperCase() === puzzle.target) setSolved(true);
    else setAttempts((value) => value + 1);
    setAnswer('');
  };
  return <View style={{ gap: 8 }}><H3>{tr(puzzle.question)}</H3>{puzzle.clues.slice(0, Math.min(4, 2 + attempts)).map((clue) => <Muted key={clue}>• {tr(clue)}</Muted>)}
    {solved ? <Muted>{tr('Đã giải được câu đố!')}</Muted> : <><TextInput value={answer} onChangeText={setAnswer} autoCapitalize="characters" placeholder={tr('Đáp án')} style={{ color: colors.text, borderWidth: 1, borderColor: colors.border, padding: 10, borderRadius: 10 }} /><Button title={tr('Đoán')} disabled={!answer.trim()} onPress={submit} /><Muted>{tr('Số lần thử: {0}', attempts)}</Muted></>}
  </View>;
}
