import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Pressable, View } from 'react-native';
import { Text, TextInput } from '../components/AppText';
import { colors, fonts } from '../theme';
import { Button, Muted, Row, s } from '../components/ui';
import { prefGet, prefSet, tr } from '../i18n';

/** Trò chơi khó hơn: Lật thẻ trí nhớ, Mưa từ, Gõ đáp án */
export interface GameCard {
  id: string;
  front: string;
  back: string;
}

export function shuffle<T>(a: T[]): T[] {
  const r = [...a];
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [r[i], r[j]] = [r[j], r[i]];
  }
  return r;
}
export const getBest = (g: string) => {
  const v = Number(prefGet(`game.best.${g}`));
  return Number.isFinite(v) && v > 0 ? v : null;
};
export function saveBest(g: string, v: number, lowerIsBetter: boolean) {
  const p = getBest(g);
  if (v <= 0 && !lowerIsBetter) return false;
  if (p !== null && (lowerIsBetter ? v >= p : v <= p)) return false;
  prefSet(`game.best.${g}`, String(v));
  return true;
}

/** bỏ dấu tiếng Việt (không phụ thuộc String.normalize – một số bản Hermes không có) */
const VN: [RegExp, string][] = [
  [/[àáạảãâầấậẩẫăằắặẳẵ]/g, 'a'],
  [/[èéẹẻẽêềếệểễ]/g, 'e'],
  [/[ìíịỉĩ]/g, 'i'],
  [/[òóọỏõôồốộổỗơờớợởỡ]/g, 'o'],
  [/[ùúụủũưừứựửữ]/g, 'u'],
  [/[ỳýỵỷỹ]/g, 'y'],
  [/đ/g, 'd'],
];
const fold = (x: string) =>
  VN.reduce((acc, [re, ch]) => acc.replace(re, ch), x.toLowerCase())
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
function dist(a: string, b: string) {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return dp[a.length][b.length];
}
function judge(typed: string, answer: string): 'exact' | 'close' | 'wrong' {
  if (typed.trim().toLowerCase() === answer.trim().toLowerCase()) return 'exact';
  const a = fold(typed);
  const b = fold(answer);
  if (!a) return 'wrong';
  if (a === b || answer.split(/[/;,]| hoặc | or /).some((x) => fold(x) === a)) return 'close';
  if (b.length >= 5 && dist(a, b) <= (b.length >= 10 ? 2 : 1)) return 'close';
  return 'wrong';
}
const optionsFor = (card: GameCard, pool: GameCard[]) =>
  shuffle([card.back, ...shuffle(pool.filter((c) => c.id !== card.id && fold(c.back) !== fold(card.back))).slice(0, 3).map((c) => c.back)]);

function Result({ emoji, title, note, onAgain }: { emoji: string; title: string; note?: string; onAgain: () => void }) {
  return (
    <View style={{ alignItems: 'center', gap: 10, paddingVertical: 28 }}>
      <Text style={{ fontSize: 44 }}>{emoji}</Text>
      <Text style={{ fontSize: 22, fontWeight: '800', color: colors.text, textAlign: 'center', fontFamily: fonts.display }}>{title}</Text>
      {!!note && <Muted style={{ textAlign: 'center' }}>{note}</Muted>}
      <Button variant="marker" icon="repeat" title={tr('Chơi lại')} onPress={onAgain} />
    </View>
  );
}
function Intro({ text, cta, onStart }: { text: string; cta: string; onStart: () => void }) {
  return (
    <View style={{ alignItems: 'center', gap: 14, paddingVertical: 24 }}>
      <Muted style={{ textAlign: 'center' }}>{text}</Muted>
      <Button variant="marker" icon="play" title={cta} onPress={onStart} />
    </View>
  );
}

/* ---------------- 🧠 Lật thẻ trí nhớ ---------------- */
export function MemoryGame({ cards }: { cards: GameCard[] }) {
  const [round, setRound] = useState(0);
  const tiles = useMemo(
    () =>
      shuffle(
        shuffle(cards)
          .slice(0, 8)
          .flatMap((c) => [
            { key: `${c.id}f`, pair: c.id, text: c.front, back: false },
            { key: `${c.id}b`, pair: c.id, text: c.back, back: true },
          ]),
      ),
    [cards, round], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const [open, setOpen] = useState<string[]>([]);
  const [done, setDone] = useState<Set<string>>(new Set());
  const [moves, setMoves] = useState(0);
  const [result, setResult] = useState<{ moves: number; record: boolean } | null>(null);
  const pairs = tiles.length / 2;
  const restart = () => {
    setRound((r) => r + 1);
    setOpen([]);
    setDone(new Set());
    setMoves(0);
    setResult(null);
  };
  const flip = (key: string) => {
    if (open.length === 2 || open.includes(key) || result) return;
    const t = tiles.find((x) => x.key === key)!;
    if (done.has(t.pair)) return;
    const now = [...open, key];
    setOpen(now);
    if (now.length < 2) return;
    const m = moves + 1;
    setMoves(m);
    const [a, b] = now.map((k) => tiles.find((x) => x.key === k)!);
    if (a.pair === b.pair) {
      const next = new Set(done).add(a.pair);
      setTimeout(() => {
        setDone(next);
        setOpen([]);
        if (next.size === pairs) setResult({ moves: m, record: saveBest('memory', m, true) });
      }, 350);
    } else setTimeout(() => setOpen([]), 950);
  };
  return (
    <View style={{ gap: 12 }}>
      <Row style={{ flexWrap: 'nowrap' }}>
        <Text style={{ flex: 1, fontWeight: '800', fontSize: 17, color: colors.text }}>🧠 {tr('Lật thẻ trí nhớ')}</Text>
        <Text style={{ color: colors.text }}>
          {tr('Lượt')}: <Text style={{ fontWeight: '800' }}>{moves}</Text> · {done.size}/{pairs}
        </Text>
      </Row>
      {result ? (
        <Result emoji={result.record ? '🏆' : '🧠'} title={result.record ? tr('Kỷ lục mới: {0} lượt!', result.moves) : tr('Xong sau {0} lượt', result.moves)} note={tr('Lượt tối thiểu có thể là {0}.', pairs)} onAgain={restart} />
      ) : (
        <>
          <Muted>{tr('Lật 2 thẻ mỗi lượt, ghép mặt trước với mặt sau. Càng ít lượt càng giỏi.')}</Muted>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {tiles.map((t) => {
              const isDone = done.has(t.pair);
              const shown = open.includes(t.key) || isDone;
              return (
                <Pressable
                  key={t.key}
                  onPress={() => flip(t.key)}
                  accessibilityRole="button"
                  accessibilityLabel={shown ? t.text : tr('Thẻ úp')}
                  style={{
                    width: '23.6%',
                    minHeight: 78,
                    padding: 6,
                    borderRadius: 10,
                    borderWidth: 1.5,
                    alignItems: 'center',
                    justifyContent: 'center',
                    borderColor: isDone ? colors.success : colors.text,
                    backgroundColor: isDone ? colors.successSoft : shown ? (t.back ? colors.surface2 : colors.surface) : colors.text,
                  }}
                >
                  <Text numberOfLines={4} style={{ textAlign: 'center', fontWeight: '700', fontSize: shown ? 12.5 : 20, color: shown ? colors.text : colors.onText }}>
                    {shown ? t.text : '?'}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </>
      )}
    </View>
  );
}

/* ---------------- 🌧 Mưa từ ---------------- */
const FIELD = 280;
const CARD_H = 60;
export function RainGame({ cards }: { cards: GameCard[] }) {
  const deck = useRef<GameCard[]>([]);
  const draw = () => {
    if (!deck.current.length) deck.current = shuffle(cards);
    const c = deck.current.pop()!;
    return { card: c, opts: optionsFor(c, cards) };
  };
  const [round, setRound] = useState(draw);
  const y = useRef(new Animated.Value(0)).current;
  const yNow = useRef(0);
  const st = useRef({ lives: 3, score: 0, level: 1, hits: 0 });
  const [lives, setLives] = useState(3);
  const [score, setScore] = useState(0);
  const [level, setLevel] = useState(1);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<{ score: number; level: number; hits: number; record: boolean } | null>(null);
  const [flash, setFlash] = useState<{ ok: boolean; text: string } | null>(null);
  const fallMs = (lv: number) => Math.max(2600, 9000 * Math.pow(0.88, lv - 1));
  useEffect(() => {
    const id = y.addListener(({ value }) => (yNow.current = value));
    return () => y.removeListener(id);
  }, [y]);

  const lose = (answer: string) => {
    const s = st.current;
    s.lives -= 1;
    setLives(s.lives);
    setFlash({ ok: false, text: tr('Đáp án đúng: {0}', answer) });
    if (s.lives <= 0) {
      setRunning(false);
      setResult({ score: s.score, level: s.level, hits: s.hits, record: saveBest('rain', s.score, false) });
    } else setRound(draw());
  };

  // mỗi thẻ mới: rơi từ trên xuống trong fallMs; chạm đáy = mất mạng
  useEffect(() => {
    if (!running) return;
    y.setValue(0);
    const anim = Animated.timing(y, { toValue: 1, duration: fallMs(st.current.level), easing: Easing.linear, useNativeDriver: true });
    anim.start(({ finished }) => finished && lose(round.card.back));
    return () => anim.stop();
  }, [running, round]); // eslint-disable-line react-hooks/exhaustive-deps

  const begin = () => {
    deck.current = [];
    st.current = { lives: 3, score: 0, level: 1, hits: 0 };
    setLives(3);
    setScore(0);
    setLevel(1);
    setResult(null);
    setFlash(null);
    setRound(draw());
    setRunning(true);
  };
  const pick = (o: string) => {
    if (!running) return;
    const s = st.current;
    if (o === round.card.back) {
      s.score += Math.round((10 + (1 - yNow.current) * 20) * s.level);
      s.hits += 1;
      if (s.hits % 5 === 0) s.level += 1;
      setScore(s.score);
      setLevel(s.level);
      setFlash({ ok: true, text: `✓ ${o}` });
      setRound(draw());
    } else lose(round.card.back);
  };

  if (result) return <Result emoji={result.record ? '🏆' : '🌧'} title={result.record ? tr('Kỷ lục mới: {0} điểm!', result.score) : tr('{0} điểm', result.score)} note={tr('Tới cấp {0} · trả lời đúng {1} thẻ', result.level, result.hits)} onAgain={begin} />;
  if (!running) return <Intro text={tr('Thẻ rơi từ trên xuống – chọn đúng nghĩa trước khi chạm đáy. Cứ 5 thẻ đúng lên 1 cấp và rơi nhanh hơn. Sai hoặc để rơi mất 1 mạng (có 3 mạng).')} cta={tr('Bắt đầu')} onStart={begin} />;
  return (
    <View style={{ gap: 10 }}>
      <Row style={{ flexWrap: 'nowrap' }}>
        <Text style={{ flex: 1, fontSize: 16 }}>
          {'❤️'.repeat(lives)}
          {'🤍'.repeat(3 - lives)}
        </Text>
        <Text style={{ color: colors.text }}>
          {tr('Cấp')} <Text style={{ fontWeight: '800' }}>{level}</Text> · {tr('Điểm')}: <Text style={{ fontWeight: '800' }}>{score}</Text>
        </Text>
      </Row>
      <View style={{ height: FIELD, borderRadius: 16, borderWidth: 1.5, borderColor: colors.text, backgroundColor: colors.surface2, overflow: 'hidden' }}>
        <Animated.View
          style={{
            position: 'absolute',
            left: 24,
            right: 24,
            minHeight: CARD_H,
            justifyContent: 'center',
            alignItems: 'center',
            padding: 10,
            borderRadius: 12,
            borderWidth: 1.5,
            borderColor: colors.text,
            backgroundColor: colors.marker,
            transform: [{ translateY: y.interpolate({ inputRange: [0, 1], outputRange: [0, FIELD - CARD_H - 6] }) }],
          }}
        >
          <Text numberOfLines={3} style={{ fontWeight: '800', fontSize: 18, color: colors.onMarker, textAlign: 'center' }}>
            {round.card.front}
          </Text>
        </Animated.View>
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 6, backgroundColor: colors.danger, opacity: 0.6 }} />
      </View>
      {flash && <Text style={{ color: flash.ok ? colors.success : colors.danger, fontSize: 13 }}>{flash.ok ? flash.text : `✕ ${flash.text}`}</Text>}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {round.opts.map((o, i) => (
          <Pressable
            key={`${o}-${i}`}
            onPress={() => pick(o)}
            accessibilityRole="button"
            style={({ pressed }) => ({ width: '48.6%', minHeight: 54, padding: 10, borderRadius: 12, borderWidth: 1, borderColor: colors.borderStrong, backgroundColor: pressed ? colors.markerSoft : colors.surface, justifyContent: 'center' })}
          >
            <Text numberOfLines={3} style={{ color: colors.text, fontWeight: '600' }}>
              {o}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

/* ---------------- ⌨️ Gõ đáp án ---------------- */
export function TypeGame({ cards }: { cards: GameCard[] }) {
  const LIMIT = 90;
  const deck = useRef<GameCard[]>([]);
  const next = () => {
    if (!deck.current.length) deck.current = shuffle(cards);
    return deck.current.pop()!;
  };
  const [card, setCard] = useState<GameCard>(() => next());
  const [typed, setTyped] = useState('');
  const [hint, setHint] = useState(0);
  const [score, setScore] = useState(0);
  const [stats, setStats] = useState({ exact: 0, close: 0, wrong: 0 });
  const [feedback, setFeedback] = useState<{ kind: 'exact' | 'close' | 'wrong'; answer: string } | null>(null);
  const [left, setLeft] = useState(LIMIT);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<{ score: number; record: boolean } | null>(null);
  const endAt = useRef(0);
  const scoreRef = useRef(0);
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => {
      const l = Math.max(0, Math.ceil((endAt.current - Date.now()) / 1000));
      setLeft(l);
      if (l === 0) {
        setRunning(false);
        setResult({ score: scoreRef.current, record: saveBest('type', scoreRef.current, false) });
      }
    }, 250);
    return () => clearInterval(id);
  }, [running]);
  const begin = () => {
    deck.current = [];
    endAt.current = Date.now() + LIMIT * 1000;
    scoreRef.current = 0;
    setScore(0);
    setStats({ exact: 0, close: 0, wrong: 0 });
    setResult(null);
    setFeedback(null);
    setTyped('');
    setHint(0);
    setCard(next());
    setLeft(LIMIT);
    setRunning(true);
  };
  const submit = (skip = false) => {
    if (!running) return;
    const kind = skip ? 'wrong' : judge(typed, card.back);
    scoreRef.current += Math.max(0, (kind === 'exact' ? 30 : kind === 'close' ? 15 : 0) - hint * 5);
    setScore(scoreRef.current);
    setStats((x) => ({ ...x, [kind]: x[kind] + 1 }));
    setFeedback({ kind, answer: card.back });
    setTyped('');
    setHint(0);
    setCard(next());
  };
  if (result)
    return <Result emoji={result.record ? '🏆' : '⌨️'} title={result.record ? tr('Kỷ lục mới: {0} điểm!', result.score) : tr('{0} điểm', result.score)} note={tr('Đúng hẳn {0} · gần đúng {1} · sai/bỏ qua {2}', stats.exact, stats.close, stats.wrong)} onAgain={begin} />;
  if (!running) return <Intro text={tr('Nhìn mặt trước, tự gõ mặt sau. Đúng hẳn 30 điểm, gần đúng (thiếu dấu, sai 1 chữ) 15 điểm. Mỗi chữ gợi ý trừ 5 điểm. 90 giây.')} cta={tr('Bắt đầu 90 giây')} onStart={begin} />;
  return (
    <View style={{ gap: 12 }}>
      <Row style={{ flexWrap: 'nowrap' }}>
        <Text style={{ flex: 1, color: colors.text }}>⏱ {left}s</Text>
        <Text style={{ color: colors.text }}>
          {tr('Điểm')}: <Text style={{ fontWeight: '800' }}>{score}</Text>
        </Text>
      </Row>
      <View style={{ alignItems: 'center', gap: 6, padding: 22, borderRadius: 16, borderWidth: 1.5, borderColor: colors.borderStrong, backgroundColor: colors.surface }}>
        <Text style={{ fontSize: 24, fontWeight: '800', color: colors.text, textAlign: 'center' }}>{card.front}</Text>
        <Muted>{hint ? `${card.back.slice(0, hint)}${'•'.repeat(Math.max(0, card.back.length - hint))}` : tr('{0} ký tự', card.back.length)}</Muted>
      </View>
      <TextInput value={typed} onChangeText={setTyped} placeholder={tr('Gõ đáp án…')} autoFocus autoCorrect={false} returnKeyType="send" onSubmitEditing={() => typed.trim() && submit()} blurOnSubmit={false} style={s.input} />
      <Row style={{ flexWrap: 'nowrap' }}>
        <Button small variant="ghost" title={`💡 ${tr('Gợi ý 1 chữ (−5)')}`} disabled={hint >= card.back.length - 1} onPress={() => setHint((h) => h + 1)} style={{ flex: 1 }} />
        <Button small variant="ghost" title={tr('Bỏ qua')} onPress={() => submit(true)} style={{ flex: 1 }} />
        <Button small variant="marker" title={tr('Trả lời')} disabled={!typed.trim()} onPress={() => submit()} style={{ flex: 1 }} />
      </Row>
      {feedback && (
        <Text style={{ color: feedback.kind === 'wrong' ? colors.danger : colors.success }}>
          {feedback.kind === 'exact' ? `✓ ${tr('Chính xác!')}` : feedback.kind === 'close' ? `≈ ${tr('Gần đúng – đáp án: {0}', feedback.answer)}` : `✕ ${tr('Đáp án đúng: {0}', feedback.answer)}`}
        </Text>
      )}
    </View>
  );
}
