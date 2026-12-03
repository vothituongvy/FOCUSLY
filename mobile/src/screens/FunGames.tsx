import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, PanResponder, Pressable, View } from 'react-native';
import { Text } from '../components/AppText';
import { colors, fonts } from '../theme';
import { Button, Chip, Chips, Muted, Row } from '../components/ui';
import { tr } from '../i18n';
import { getBest, saveBest } from './GamesMore';
import {
  BREATH_PATTERNS,
  SORT_COLORS,
  TUBE_CAP,
  canMove2048,
  canPour,
  conflicts,
  new2048,
  newPictureDeck,
  newSort,
  newSudoku,
  pour,
  slide,
  sortSolved,
  spawn,
  type BreathPattern,
  type Grid,
  type Sudoku,
  type Tubes,
} from '../minigames';

/** Trò chơi thư giãn & giải trí (không cần flashcard) */

function Done({ emoji, title, note, cta, onAgain }: { emoji: string; title: string; note?: string; cta?: string; onAgain: () => void }) {
  return (
    <View style={{ alignItems: 'center', gap: 10, paddingVertical: 24 }}>
      <Text style={{ fontSize: 44 }}>{emoji}</Text>
      <Text style={{ fontSize: 21, fontWeight: '800', color: colors.text, textAlign: 'center', fontFamily: fonts.display }}>{title}</Text>
      {!!note && <Muted style={{ textAlign: 'center' }}>{note}</Muted>}
      <Button variant="marker" icon="repeat" title={cta ?? tr('Chơi lại')} onPress={onAgain} />
    </View>
  );
}

/* ======================= 🫧 Hít thở ======================= */
export function BreathingGame() {
  const [pattern, setPattern] = useState<BreathPattern>('calm');
  const [minutes, setMinutes] = useState(1);
  const [running, setRunning] = useState(false);
  const [done, setDone] = useState(false);
  const [phase, setPhase] = useState<{ kind: string; left: number }>({ kind: 'in', left: 4 });
  const [remain, setRemain] = useState(60);
  const scale = useRef(new Animated.Value(0.6)).current;

  useEffect(() => {
    if (!running) {
      Animated.timing(scale, { toValue: 0.6, duration: 500, useNativeDriver: true }).start();
      return;
    }
    const steps = BREATH_PATTERNS[pattern].steps;
    let k = 0;
    let left: number = steps[0][1];
    let total = minutes * 60;
    const animate = (kind: string, secs: number) => {
      if (kind === 'in') Animated.timing(scale, { toValue: 1, duration: secs * 1000, easing: Easing.inOut(Easing.ease), useNativeDriver: true }).start();
      else if (kind === 'out') Animated.timing(scale, { toValue: 0.45, duration: secs * 1000, easing: Easing.inOut(Easing.ease), useNativeDriver: true }).start();
    };
    setPhase({ kind: steps[0][0], left });
    setRemain(total);
    animate(steps[0][0], steps[0][1]);
    const id = setInterval(() => {
      total -= 1;
      left -= 1;
      setRemain(total);
      if (total <= 0) {
        setRunning(false);
        setDone(true);
        return;
      }
      if (left <= 0) {
        k = (k + 1) % steps.length;
        left = steps[k][1];
        setPhase({ kind: steps[k][0], left });
        animate(steps[k][0], steps[k][1]);
      } else setPhase((p) => ({ ...p, left }));
    }, 1000);
    return () => clearInterval(id);
  }, [running, pattern, minutes, scale]);

  const label = phase.kind === 'in' ? tr('Hít vào') : phase.kind === 'out' ? tr('Thở ra') : tr('Giữ hơi');
  return (
    <View style={{ alignItems: 'center', gap: 16 }}>
      {!running && (
        <>
          <Chips wrap>
            {(Object.keys(BREATH_PATTERNS) as BreathPattern[]).map((p) => (
              <Chip key={p} label={tr(BREATH_PATTERNS[p].name)} active={pattern === p} onPress={() => setPattern(p)} />
            ))}
          </Chips>
          <Chips>
            {[1, 2, 3].map((m) => (
              <Chip key={m} label={tr('{0} phút', m)} active={minutes === m} onPress={() => setMinutes(m)} />
            ))}
          </Chips>
        </>
      )}
      <View style={{ width: 260, height: 260, alignItems: 'center', justifyContent: 'center' }}>
        <Animated.View style={{ position: 'absolute', width: 260, height: 260, borderRadius: 130, backgroundColor: '#5fca95', opacity: 0.9, transform: [{ scale }] }} />
        <Animated.View style={{ position: 'absolute', width: 260, height: 260, borderRadius: 130, borderWidth: 2, borderColor: '#bfe8d4', transform: [{ scale }] }} />
        <Text style={{ fontSize: 22, fontWeight: '800', color: '#10301f' }}>{done ? '🌿' : running ? label : tr('Sẵn sàng')}</Text>
        {running && <Text style={{ fontSize: 15, color: '#10301f', opacity: 0.7 }}>{phase.left}</Text>}
      </View>
      {running ? (
        <>
          <Muted>{tr('Còn {0}', `${Math.floor(remain / 60)}:${String(remain % 60).padStart(2, '0')}`)}</Muted>
          <Button small variant="ghost" title={tr('Dừng')} onPress={() => setRunning(false)} />
        </>
      ) : (
        <>
          {done && <Muted style={{ textAlign: 'center' }}>{tr('Tốt lắm! Cơ thể đã thả lỏng hơn – sẵn sàng học tiếp.')}</Muted>}
          <Button variant="marker" icon="play" title={done ? tr('Thở thêm một lượt') : tr('Bắt đầu')} onPress={() => (setDone(false), setRunning(true))} />
        </>
      )}
    </View>
  );
}

/* ======================= 🧪 Sắp xếp màu ======================= */
export function ColorSortGame() {
  const [level, setLevel] = useState(4);
  const [tubes, setTubes] = useState<Tubes>(() => newSort(4));
  const [history, setHistory] = useState<Tubes[]>([]);
  const [sel, setSel] = useState<number | null>(null);
  const [moves, setMoves] = useState(0);
  const [win, setWin] = useState<{ record: boolean } | null>(null);
  const start = (lv = level) => {
    setLevel(lv);
    setTubes(newSort(lv));
    setHistory([]);
    setSel(null);
    setMoves(0);
    setWin(null);
  };
  const tap = (i: number) => {
    if (win) return;
    if (sel === null) return tubes[i].length ? setSel(i) : undefined;
    if (sel === i) return setSel(null);
    if (!canPour(tubes, sel, i)) return setSel(tubes[i].length ? i : null);
    const next = pour(tubes, sel, i);
    setHistory((h) => [...h, tubes]);
    setTubes(next);
    setSel(null);
    const m = moves + 1;
    setMoves(m);
    if (sortSolved(next)) setWin({ record: saveBest(`sort${level}`, m, true) });
  };
  const best = getBest(`sort${level}`);
  return (
    <View style={{ gap: 12 }}>
      <Chips>
        {[3, 4, 5, 6].map((lv) => (
          <Chip key={lv} label={tr('{0} màu', lv)} active={level === lv} onPress={() => start(lv)} />
        ))}
      </Chips>
      <Row style={{ flexWrap: 'nowrap' }}>
        <Text style={{ flex: 1, color: colors.text }}>
          {tr('Nước đi')}: <Text style={{ fontWeight: '800' }}>{moves}</Text>
        </Text>
        {best !== null && <Muted>{tr('Kỷ lục: {0}', best)}</Muted>}
      </Row>
      {win ? (
        <Done emoji={win.record ? '🏆' : '🎨'} title={win.record ? tr('Kỷ lục mới: {0} nước!', moves) : tr('Xếp xong sau {0} nước', moves)} cta={level < 6 ? tr('Lên {0} màu', level + 1) : tr('Chơi lại')} onAgain={() => start(Math.min(6, level + 1))} />
      ) : (
        <>
          <Muted>{tr('Chọn một ống rồi chọn ống khác để đổ viên trên cùng sang. Chỉ đổ được vào ống trống hoặc có viên trên cùng cùng màu. Mỗi ống chứa 4 viên.')}</Muted>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 10, paddingTop: 12 }}>
            {tubes.map((t, i) => (
              <Pressable
                key={i}
                onPress={() => tap(i)}
                accessibilityRole="button"
                accessibilityLabel={tr('Ống {0}', i + 1)}
                style={{
                  width: 50,
                  paddingHorizontal: 5,
                  paddingTop: 6,
                  paddingBottom: 8,
                  gap: 4,
                  flexDirection: 'column-reverse',
                  borderWidth: 2,
                  borderTopWidth: 0,
                  borderBottomLeftRadius: 22,
                  borderBottomRightRadius: 22,
                  borderColor: sel === i ? colors.text : colors.borderStrong,
                  backgroundColor: colors.surface2,
                  transform: [{ translateY: sel === i ? -10 : 0 }],
                }}
              >
                {Array.from({ length: TUBE_CAP }, (_, k) => (
                  // Ô trống và viên màu là 2 View khác nhau: Android đôi khi bỏ mất borderRadius khi chỉ đổi màu nền
                  // của cùng một View (viên vừa đổ sang hiện thành hình vuông)
                  <View key={k} style={{ width: 36, height: 36 }}>
                    {t[k] !== undefined && <View key={`b${t[k]}`} style={{ width: 36, height: 36, borderRadius: 18, overflow: 'hidden', backgroundColor: SORT_COLORS[t[k]] }} />}
                  </View>
                ))}
              </Pressable>
            ))}
          </View>
          <Row style={{ flexWrap: 'nowrap', justifyContent: 'center' }}>
            <Button small variant="ghost" title={`↶ ${tr('Hoàn tác')}`} disabled={!history.length} onPress={() => (setTubes(history[history.length - 1]), setHistory((h) => h.slice(0, -1)), setSel(null))} />
            <Button small variant="ghost" icon="repeat" title={tr('Ván mới')} onPress={() => start()} />
          </Row>
        </>
      )}
    </View>
  );
}

/* ======================= 🖼 Ghi nhớ hình ảnh ======================= */
export function PictureMemoryGame() {
  const [round, setRound] = useState(0);
  const deck = useMemo(() => newPictureDeck(8), [round]); // eslint-disable-line react-hooks/exhaustive-deps
  const [open, setOpen] = useState<string[]>([]);
  const [done, setDone] = useState<Set<string>>(new Set());
  const [moves, setMoves] = useState(0);
  const [start, setStart] = useState(Date.now());
  const [result, setResult] = useState<{ secs: number; record: boolean } | null>(null);
  const restart = () => (setRound((r) => r + 1), setOpen([]), setDone(new Set()), setMoves(0), setResult(null), setStart(Date.now()));
  const flip = (key: string) => {
    if (open.length === 2 || open.includes(key) || result) return;
    const c = deck.find((x) => x.key === key)!;
    if (done.has(c.pic)) return;
    const now = [...open, key];
    setOpen(now);
    if (now.length < 2) return;
    const m = moves + 1;
    setMoves(m);
    const [a, b] = now.map((k) => deck.find((x) => x.key === k)!);
    if (a.pic === b.pic) {
      const next = new Set(done).add(a.pic);
      setTimeout(() => {
        setDone(next);
        setOpen([]);
        if (next.size === deck.length / 2) setResult({ secs: Math.round((Date.now() - start) / 1000), record: saveBest('picmem', m, true) });
      }, 300);
    } else setTimeout(() => setOpen([]), 800);
  };
  return (
    <View style={{ gap: 12 }}>
      <Row style={{ flexWrap: 'nowrap' }}>
        <Muted style={{ flex: 1 }}>{tr('Lật 2 thẻ mỗi lượt, tìm hai hình giống nhau.')}</Muted>
        <Text style={{ color: colors.text }}>
          {tr('Lượt')}: <Text style={{ fontWeight: '800' }}>{moves}</Text>
        </Text>
      </Row>
      {result ? (
        <Done emoji={result.record ? '🏆' : '🖼'} title={result.record ? tr('Kỷ lục mới: {0} lượt!', moves) : tr('Xong sau {0} lượt', moves)} note={tr('Thời gian: {0} giây', result.secs)} onAgain={restart} />
      ) : (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {deck.map((c) => {
            const isDone = done.has(c.pic);
            const shown = open.includes(c.key) || isDone;
            return (
              <Pressable
                key={c.key}
                onPress={() => flip(c.key)}
                accessibilityRole="button"
                accessibilityLabel={shown ? c.pic : tr('Thẻ úp')}
                style={{ width: '23.6%', aspectRatio: 1, borderRadius: 12, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center', borderColor: isDone ? colors.success : colors.text, backgroundColor: isDone ? colors.successSoft : shown ? colors.surface : colors.text }}
              >
                <Text style={{ fontSize: shown ? 34 : 22, fontWeight: '800', color: shown ? colors.text : colors.onText }}>{shown ? c.pic : '?'}</Text>
              </Pressable>
            );
          })}
        </View>
      )}
    </View>
  );
}

/* ======================= 🔢 2048 ======================= */
const TILE: Record<number, [string, string]> = {
  0: ['rgba(238,228,218,0.35)', '#776e65'],
  2: ['#eee4da', '#776e65'],
  4: ['#ede0c8', '#776e65'],
  8: ['#f2b179', '#fff'],
  16: ['#f59563', '#fff'],
  32: ['#f67c5f', '#fff'],
  64: ['#f65e3b', '#fff'],
  128: ['#edcf72', '#fff'],
  256: ['#edcc61', '#fff'],
  512: ['#edc850', '#fff'],
  1024: ['#edc53f', '#fff'],
  2048: ['#edc22e', '#fff'],
};
export function Game2048() {
  const [grid, setGrid] = useState<Grid>(() => new2048());
  const [score, setScore] = useState(0);
  const [over, setOver] = useState(false);
  const [won, setWon] = useState(false);
  const [keepGoing, setKeepGoing] = useState(false);
  const [record, setRecord] = useState(false);
  const st = useRef({ grid, score, over, won });
  st.current = { grid, score, over, won };
  const move = (d: 0 | 1 | 2 | 3) => {
    const s = st.current;
    if (s.over) return;
    const r = slide(s.grid, d);
    if (!r.moved) return;
    const g = spawn(r.grid);
    const sc = s.score + r.gained;
    setGrid(g);
    setScore(sc);
    if (!s.won && g.includes(2048)) setWon(true);
    if (!canMove2048(g)) {
      setOver(true);
      setRecord(saveBest('2048', sc, false));
    }
  };
  const moveRef = useRef(move);
  moveRef.current = move;
  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onStartShouldSetPanResponderCapture: () => true,
      onMoveShouldSetPanResponderCapture: () => true,
      onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dx) + Math.abs(g.dy) > 8,
      onPanResponderTerminationRequest: () => false,
      onPanResponderRelease: (_e, g) => {
        if (Math.max(Math.abs(g.dx), Math.abs(g.dy)) < 24) return;
        moveRef.current(Math.abs(g.dx) > Math.abs(g.dy) ? (g.dx < 0 ? 0 : 1) : g.dy < 0 ? 2 : 3);
      },
    }),
  ).current;
  const restart = () => (setGrid(new2048()), setScore(0), setOver(false), setWon(false), setKeepGoing(false), setRecord(false));
  const best = getBest('2048');
  return (
    <View style={{ gap: 12, alignItems: 'center' }}>
      <Row style={{ flexWrap: 'nowrap', width: '100%' }}>
        <Text style={{ flex: 1, color: colors.text }}>
          {tr('Điểm')}: <Text style={{ fontWeight: '800' }}>{score}</Text>
          {best !== null ? <Text style={{ color: colors.muted }}> · {tr('Kỷ lục: {0}', best)}</Text> : null}
        </Text>
        <Button small variant="ghost" icon="repeat" title={tr('Ván mới')} onPress={restart} />
      </Row>
      <View {...pan.panHandlers} style={{ width: '100%', aspectRatio: 1, padding: 8, borderRadius: 14, backgroundColor: '#bbada0', flexDirection: 'row', flexWrap: 'wrap' }}>
        {grid.map((v, i) => {
          const [bg, fg] = TILE[Math.min(v, 2048)] ?? TILE[2048];
          return (
            <View key={i} style={{ width: '25%', aspectRatio: 1, padding: 4 }}>
              <View style={{ flex: 1, borderRadius: 8, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ fontWeight: '800', color: fg, fontSize: v >= 1024 ? 20 : v >= 128 ? 24 : 28 }}>{v || ''}</Text>
              </View>
            </View>
          );
        })}
        {(over || (won && !keepGoing)) && (
          <View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, borderRadius: 14, backgroundColor: 'rgba(250,248,239,0.85)', alignItems: 'center', justifyContent: 'center', gap: 10, padding: 12 }}>
            <Text style={{ fontWeight: '800', fontSize: 18, color: '#3c3a32', textAlign: 'center' }}>
              {over ? (record ? tr('Kỷ lục mới: {0} điểm!', score) : tr('Hết nước đi – {0} điểm', score)) : tr('Bạn đã ghép được 2048! 🎉')}
            </Text>
            {won && !over && <Button small variant="secondary" title={tr('Chơi tiếp')} onPress={() => setKeepGoing(true)} />}
            <Button small variant="marker" title={tr('Ván mới')} onPress={restart} />
          </View>
        )}
      </View>
      {/* nút mũi tên dự phòng (khi vuốt bị khung cuộn bắt mất) */}
      <View style={{ alignItems: 'center', gap: 6 }}>
        <ArrowKey label="▲" onPress={() => move(2)} />
        <Row style={{ flexWrap: 'nowrap' }}>
          <ArrowKey label="◀" onPress={() => move(0)} />
          <ArrowKey label="▼" onPress={() => move(3)} />
          <ArrowKey label="▶" onPress={() => move(1)} />
        </Row>
      </View>
      <Muted style={{ textAlign: 'center' }}>{tr('Vuốt lên, xuống, trái, phải để dồn các ô; hai ô cùng số chạm nhau sẽ ghép thành một.')}</Muted>
    </View>
  );
}

/* ======================= ✏️ Mini Sudoku ======================= */
export function SudokuGame() {
  const [level, setLevel] = useState<'easy' | 'hard'>('easy');
  const [game, setGame] = useState<Sudoku>(() => newSudoku('easy'));
  const [board, setBoard] = useState<number[]>(game.puzzle);
  const [sel, setSel] = useState<number | null>(null);
  const [start, setStart] = useState(Date.now());
  const [hints, setHints] = useState(0);
  const [win, setWin] = useState<{ secs: number; record: boolean } | null>(null);
  const bad = conflicts(board, game);
  const newGame = (lv = level) => {
    const g = newSudoku(lv);
    setLevel(lv);
    setGame(g);
    setBoard(g.puzzle);
    setSel(null);
    setHints(0);
    setWin(null);
    setStart(Date.now());
  };
  const check = (b: number[], h: number, allowRecord: boolean) => {
    if (b.every((x, i) => x === game.solution[i])) {
      const secs = Math.round((Date.now() - start) / 1000) + h * 30;
      setWin({ secs, record: allowRecord ? saveBest(`sudoku-${level}`, secs, true) : false });
    }
  };
  const put = (v: number) => {
    if (sel === null || game.puzzle[sel] || win) return;
    const b = [...board];
    b[sel] = v;
    setBoard(b);
    check(b, hints, true);
  };
  const hint = () => {
    const wrong = board.map((v, i) => (v !== game.solution[i] ? i : -1)).filter((i) => i >= 0);
    if (!wrong.length) return;
    const i = sel !== null && board[sel] !== game.solution[sel] ? sel : wrong[Math.floor(Math.random() * wrong.length)];
    const b = [...board];
    b[i] = game.solution[i];
    setSel(i);
    setHints(hints + 1);
    setBoard(b);
    check(b, hints + 1, false);
  };
  const best = getBest(`sudoku-${level}`);
  return (
    <View style={{ gap: 12 }}>
      <Chips>
        <Chip label={`4×4 ${tr('Dễ')}`} active={level === 'easy'} onPress={() => newGame('easy')} />
        <Chip label={`6×6 ${tr('Khó')}`} active={level === 'hard'} onPress={() => newGame('hard')} />
      </Chips>
      {best !== null && <Muted>{tr('Kỷ lục: {0} giây', best)}</Muted>}
      {win ? (
        <Done emoji={win.record ? '🏆' : '🧩'} title={win.record ? tr('Kỷ lục mới: {0} giây!', win.secs) : tr('Giải xong trong {0} giây', win.secs)} note={hints ? tr('Đã dùng {0} gợi ý (+30 giây mỗi lần)', hints) : undefined} cta={tr('Ván mới')} onAgain={() => newGame()} />
      ) : (
        <>
          <View style={{ borderWidth: 3, borderColor: colors.text, borderRadius: 8, overflow: 'hidden', flexDirection: 'row', flexWrap: 'wrap', width: '100%', aspectRatio: 1 }}>
            {board.map((v, i) => {
              const r = Math.floor(i / game.n);
              const c = i % game.n;
              const fixed = !!game.puzzle[i];
              const peer = sel !== null && (Math.floor(sel / game.n) === r || sel % game.n === c);
              const isBad = bad.has(i);
              return (
                <Pressable
                  key={i}
                  onPress={() => setSel(i)}
                  accessibilityLabel={tr('Hàng {0} cột {1}', r + 1, c + 1)}
                  style={{
                    width: `${100 / game.n}%`,
                    aspectRatio: 1,
                    alignItems: 'center',
                    justifyContent: 'center',
                    borderColor: colors.borderStrong,
                    borderRightWidth: c < game.n - 1 ? ((c + 1) % game.bc === 0 ? 3 : 1) : 0,
                    borderBottomWidth: r < game.n - 1 ? ((r + 1) % game.br === 0 ? 3 : 1) : 0,
                    ...((c + 1) % game.bc === 0 || (r + 1) % game.br === 0 ? { borderRightColor: (c + 1) % game.bc === 0 ? colors.text : colors.borderStrong, borderBottomColor: (r + 1) % game.br === 0 ? colors.text : colors.borderStrong } : null),
                    backgroundColor: isBad ? colors.dangerSoft : sel === i ? colors.markerSoft : peer ? colors.surface2 : fixed ? colors.surface2 : colors.surface,
                  }}
                >
                  <Text style={{ fontSize: game.n === 4 ? 28 : 22, fontWeight: fixed ? '800' : '700', color: isBad ? colors.danger : fixed ? colors.text : '#2f6fb3' }}>{v || ''}</Text>
                </Pressable>
              );
            })}
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, justifyContent: 'center' }}>
            {Array.from({ length: game.n }, (_, k) => (
              <Pressable key={k} onPress={() => put(k + 1)} style={({ pressed }) => ({ width: 48, height: 48, borderRadius: 12, borderWidth: 1, borderColor: colors.borderStrong, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? colors.markerSoft : colors.surface })}>
                <Text style={{ fontSize: 20, fontWeight: '800', color: colors.text }}>{k + 1}</Text>
              </Pressable>
            ))}
            <Pressable onPress={() => put(0)} accessibilityLabel={tr('Xoá số')} style={{ width: 48, height: 48, borderRadius: 12, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ fontSize: 20, color: colors.text }}>⌫</Text>
            </Pressable>
          </View>
          <Row style={{ flexWrap: 'nowrap', justifyContent: 'center' }}>
            <Button small variant="ghost" title={`💡 ${tr('Gợi ý (+30 giây)')}`} onPress={hint} />
            <Button small variant="ghost" icon="repeat" title={tr('Ván mới')} onPress={() => newGame()} />
          </Row>
          <Muted style={{ textAlign: 'center' }}>{tr('Điền số 1–{0} sao cho mỗi hàng, mỗi cột và mỗi khối viền đậm đều có đủ các số, không trùng nhau.', game.n)}</Muted>
        </>
      )}
    </View>
  );
}

function ArrowKey({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => ({ width: 56, height: 44, borderRadius: 10, borderWidth: 1, borderColor: colors.borderStrong, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? colors.markerSoft : colors.surface })}>
      <Text style={{ fontSize: 18, color: colors.text }}>{label}</Text>
    </Pressable>
  );
}
