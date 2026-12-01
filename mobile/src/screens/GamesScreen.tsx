import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Pressable, View } from 'react-native';
import { Text } from '../components/AppText';
import { useData } from '../store/data';
import { colors, fonts } from '../theme';
import { Button, Card, Chip, Chips, H3, Muted, Row, Screen } from '../components/ui';
import { prefGet, prefSet, tr } from '../i18n';
import { MemoryGame, RainGame, TypeGame } from './GamesMore';
import { BreathingGame, ColorSortGame, Game2048, PictureMemoryGame, SudokuGame } from './FunGames';
import { useNavigation } from '@react-navigation/native';

type FunId = 'breath' | 'sort' | 'picmem' | '2048' | 'sudoku';
const FUN: { group: 'relax' | 'fun'; id: FunId; emoji: string; title: string; desc: string; time: string }[] = [
  { group: 'relax', id: 'breath', emoji: '🫧', title: 'Hít thở', desc: 'Hình tròn phóng to, thu nhỏ theo nhịp thở – làm theo để thả lỏng.', time: '1–2 phút' },
  { group: 'relax', id: 'sort', emoji: '🧪', title: 'Sắp xếp màu', desc: 'Đổ các viên màu sang ống khác sao cho mỗi ống chỉ còn một màu.', time: '1–3 phút' },
  { group: 'relax', id: 'picmem', emoji: '🖼', title: 'Ghi nhớ hình ảnh', desc: 'Lật thẻ, tìm hai hình giống nhau với ít lượt nhất.', time: '1–3 phút' },
  { group: 'fun', id: '2048', emoji: '🔢', title: '2048', desc: 'Dồn và ghép các ô cùng số để tạo số lớn hơn – tới được 2048 không?', time: '2–5 phút' },
  { group: 'fun', id: 'sudoku', emoji: '✏️', title: 'Mini Sudoku', desc: 'Sudoku 4×4 (dễ) hoặc 6×6 (khó): mỗi hàng, cột, khối đủ số không trùng.', time: '3–5 phút' },
];

function GameTile({ emoji, title, desc, badge, onPress }: { emoji: string; title: string; desc: string; badge?: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1 })}>
      <Card style={{ gap: 4 }}>
        <Row style={{ flexWrap: 'nowrap' }}>
          <Text style={{ fontSize: 30 }}>{emoji}</Text>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={{ fontSize: 17, fontWeight: '800', color: colors.text, fontFamily: fonts.display }}>{title}</Text>
            <Muted>{desc}</Muted>
          </View>
        </Row>
        {!!badge && <Text style={{ alignSelf: 'flex-start', fontSize: 12, color: colors.text2, backgroundColor: colors.surface2, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6, overflow: 'hidden' }}>{badge}</Text>}
      </Card>
    </Pressable>
  );
}

/**
 * Trò chơi ôn bài: Ghép cặp & Đúng hay sai – dùng chính flashcard của người học
 * (chưa đủ thẻ thì dùng bộ mẫu). Kỷ lục lưu trên máy.
 */
interface GameCard {
  id: string;
  front: string;
  back: string;
}
const SAMPLE: GameCard[] = [
  ['apple', 'quả táo'],
  ['library', 'thư viện'],
  ['focus', 'tập trung'],
  ['knowledge', 'kiến thức'],
  ['improve', 'cải thiện'],
  ['habit', 'thói quen'],
  ['schedule', 'lịch trình'],
  ['achieve', 'đạt được'],
  ['curious', 'tò mò'],
  ['patient', 'kiên nhẫn'],
  ['H₂O', 'Nước'],
  ['Thủ đô của Nhật Bản', 'Tokyo'],
].map(([front, back], i) => ({ id: `s${i}`, front, back }));

function shuffle<T>(a: T[]): T[] {
  const r = [...a];
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [r[i], r[j]] = [r[j], r[i]];
  }
  return r;
}
const getBest = (g: string) => {
  const v = Number(prefGet(`game.best.${g}`));
  return Number.isFinite(v) && v > 0 ? v : null;
};
function saveBest(g: string, v: number, lowerIsBetter: boolean) {
  const p = getBest(g);
  if (p !== null && (lowerIsBetter ? v >= p : v <= p)) return false;
  prefSet(`game.best.${g}`, String(v));
  return true;
}

export function GamesScreen() {
  const { decks, cards } = useData();
  const [deck, setDeck] = useState('all');
  const [game, setGame] = useState<'match' | 'truefalse' | 'memory' | 'rain' | 'type' | FunId | null>(null);
  const nav = useNavigation<{ navigate: (s: string) => void }>();
  const pool = useMemo(() => {
    const seen = new Set<string>();
    return cards
      .filter((c) => !c.suspended && !(c as { deletedAt?: string | null }).deletedAt && (deck === 'all' || c.deck === deck))
      .map((c) => ({ id: c.id, front: c.front.trim(), back: c.back.trim() }))
      .filter((c) => c.front && c.back && c.front.length <= 80 && c.back.length <= 80 && !seen.has(c.front.toLowerCase()) && (seen.add(c.front.toLowerCase()), true));
  }, [cards, deck]);
  const sample = pool.length < 6;
  const source = sample ? SAMPLE : pool;

  if (game) {
    return (
      <Screen>
        <Button small variant="ghost" title={`← ${tr('Chọn trò khác')}`} onPress={() => setGame(null)} style={{ alignSelf: 'flex-start' }} />
        {game === 'breath' ? (
          <BreathingGame />
        ) : game === 'sort' ? (
          <ColorSortGame />
        ) : game === 'picmem' ? (
          <PictureMemoryGame />
        ) : game === '2048' ? (
          <Game2048 />
        ) : game === 'sudoku' ? (
          <SudokuGame />
        ) : game === 'match' ? (
          <MatchGame cards={source} />
        ) : game === 'truefalse' ? (
          <TrueFalseGame cards={source} />
        ) : game === 'memory' ? (
          <MemoryGame cards={source} />
        ) : game === 'rain' ? (
          <RainGame cards={source} />
        ) : (
          <TypeGame cards={source} />
        )}
      </Screen>
    );
  }
  return (
    <Screen>
      <Muted>{tr('Trò chơi ngắn cho giờ nghỉ: thư giãn, giải trí, chăm khu vườn tập trung, hoặc vừa chơi vừa ôn flashcard.')}</Muted>
      <Button title={`🎮 ${tr('Play Together')}`} variant="secondary" onPress={() => nav.navigate('PlayTogether')} />
      {(['relax', 'fun'] as const).map((grp) => (
        <View key={grp} style={{ gap: 8 }}>
          <H3>{grp === 'relax' ? `🌿 ${tr('Thư giãn nhanh')}` : `🎮 ${tr('Giải trí')}`}</H3>
          {FUN.filter((f) => f.group === grp).map((f) => (
            <GameTile key={f.id} emoji={f.emoji} title={tr(f.title)} desc={tr(f.desc)} badge={`⏱ ${tr(f.time)}`} onPress={() => setGame(f.id)} />
          ))}
        </View>
      ))}
      <H3>🌱 {tr('Sáng tạo')}</H3>
      <GameTile emoji="🌻" title={tr('Focus Garden – Khu vườn tập trung')} desc={tr('Mỗi phiên tập trung từ 20 phút cho bạn 1 hạt giống: trồng cây, chăm vườn và mở khoá đồ trang trí.')} badge={tr('Theo phiên học')} onPress={() => nav.navigate('Garden')} />
      <H3>📚 {tr('Ôn bài bằng flashcard')}</H3>
      <Text style={{ fontWeight: '700', color: colors.text }}>{tr('Lấy thẻ từ')}</Text>
      <Chips>
        <Chip label={tr('Tất cả bộ thẻ')} active={deck === 'all'} onPress={() => setDeck('all')} />
        {decks
          .filter((d) => !(d as { deletedAt?: string | null }).deletedAt)
          .map((d) => (
            <Chip key={d.id} label={d.title} active={deck === d.id} onPress={() => setDeck(d.id)} />
          ))}
      </Chips>
      {sample && <Muted>{tr('Bộ này chưa đủ 6 thẻ nên dùng bộ mẫu.')}</Muted>}
      {(
        [
          ['match', '🧩', tr('Ghép cặp'), tr('Ghép mặt trước với mặt sau của 6 thẻ nhanh nhất có thể.'), getBest('match') !== null ? tr('Kỷ lục: {0} giây', getBest('match')!) : tr('Chưa có kỷ lục'), 1],
          ['truefalse', '⚡', tr('Đúng hay sai'), tr('60 giây: đáp án này đúng hay sai? Trả lời liên tiếp để nhân điểm.'), getBest('truefalse') !== null ? tr('Kỷ lục: {0} điểm', getBest('truefalse')!) : tr('Chưa có kỷ lục'), 1],
          ['memory', '🧠', tr('Lật thẻ trí nhớ'), tr('16 thẻ úp: lật 2 thẻ mỗi lượt, nhớ vị trí để ghép đúng cặp với ít lượt nhất.'), getBest('memory') !== null ? tr('Kỷ lục: {0} lượt', getBest('memory')!) : tr('Chưa có kỷ lục'), 2],
          ['rain', '🌧', tr('Mưa từ'), tr('Thẻ rơi ngày càng nhanh – chọn đúng nghĩa trước khi chạm đáy. 3 mạng.'), getBest('rain') !== null ? tr('Kỷ lục: {0} điểm', getBest('rain')!) : tr('Chưa có kỷ lục'), 3],
          ['type', '⌨️', tr('Gõ đáp án'), tr('Không có lựa chọn: tự gõ mặt sau của thẻ trong 90 giây. Khó nhất!'), getBest('type') !== null ? tr('Kỷ lục: {0} điểm', getBest('type')!) : tr('Chưa có kỷ lục'), 3],
        ] as const
      ).map(([id, emoji, title, desc, best, lv]) => (
        <Pressable key={id} onPress={() => setGame(id)} accessibilityRole="button" style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1 })}>
          <Card style={{ gap: 6 }}>
            <Row style={{ flexWrap: 'nowrap' }}>
              <Text style={{ fontSize: 32 }}>{emoji}</Text>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={{ fontSize: 18, fontWeight: '800', color: colors.text, fontFamily: fonts.display }}>{title}</Text>
                <Muted>{desc}</Muted>
              </View>
            </Row>
            <Row style={{ flexWrap: 'nowrap' }}>
              <Text style={{ flex: 1, color: colors.text2, fontSize: 13 }}>{best}</Text>
              <Text style={{ fontSize: 12, fontWeight: '800', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6, overflow: 'hidden', color: lv === 3 ? colors.danger : lv === 2 ? colors.onMarker : colors.text2, backgroundColor: lv === 3 ? colors.dangerSoft : lv === 2 ? colors.marker : colors.surface2 }}>
                {lv === 1 ? tr('Dễ') : lv === 2 ? tr('Vừa') : tr('Khó')}
              </Text>
            </Row>
          </Card>
        </Pressable>
      ))}
    </Screen>
  );
}

/* ---------------- Ghép cặp ---------------- */
interface Tile {
  key: string;
  pair: string;
  text: string;
  side: 'front' | 'back';
}
function MatchGame({ cards }: { cards: GameCard[] }) {
  const [round, setRound] = useState(0);
  const tiles = useMemo<Tile[]>(
    () =>
      shuffle(
        shuffle(cards)
          .slice(0, 6)
          .flatMap((c) => [
            { key: `${c.id}f`, pair: c.id, text: c.front, side: 'front' as const },
            { key: `${c.id}b`, pair: c.id, text: c.back, side: 'back' as const },
          ]),
      ),
    [cards, round], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const [sel, setSel] = useState<Tile | null>(null);
  const [done, setDone] = useState<Set<string>>(new Set());
  const [wrong, setWrong] = useState<string[]>([]);
  const [mistakes, setMistakes] = useState(0);
  const [start, setStart] = useState(Date.now());
  const [now, setNow] = useState(Date.now());
  const [result, setResult] = useState<{ secs: number; record: boolean } | null>(null);
  useEffect(() => {
    if (result) return;
    const id = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(id);
  }, [result]);
  const restart = () => {
    setRound((r) => r + 1);
    setSel(null);
    setDone(new Set());
    setWrong([]);
    setMistakes(0);
    setResult(null);
    setStart(Date.now());
    setNow(Date.now());
  };
  const tap = (t: Tile) => {
    if (done.has(t.pair) || wrong.length || result) return;
    if (!sel) return setSel(t);
    if (sel.key === t.key) return setSel(null);
    if (sel.pair === t.pair) {
      const next = new Set(done).add(t.pair);
      setDone(next);
      setSel(null);
      if (next.size === tiles.length / 2) {
        const secs = Math.round(((Date.now() - start) / 1000 + mistakes * 2) * 10) / 10;
        setResult({ secs, record: saveBest('match', secs, true) });
      }
    } else {
      setWrong([sel.key, t.key]);
      setMistakes((m) => m + 1);
      setTimeout(() => {
        setWrong([]);
        setSel(null);
      }, 600);
    }
  };
  const elapsed = (result ? result.secs : (now - start) / 1000).toFixed(1);
  return (
    <View style={{ gap: 12 }}>
      <Row style={{ flexWrap: 'nowrap' }}>
        <Text style={{ flex: 1, fontWeight: '800', fontSize: 17, color: colors.text }}>🧩 {tr('Ghép cặp')}</Text>
        <Text style={{ color: colors.text, fontVariant: ['tabular-nums'] }}>⏱ {elapsed}s</Text>
      </Row>
      <Muted>{tr('Sai: {0} (+2 giây mỗi lần)', mistakes)}</Muted>
      {result ? (
        <Result emoji={result.record ? '🏆' : '🎉'} title={result.record ? tr('Kỷ lục mới: {0} giây!', result.secs) : tr('Xong trong {0} giây', result.secs)} onAgain={restart} />
      ) : (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {tiles.map((t) => {
            const isDone = done.has(t.pair);
            const isSel = sel?.key === t.key;
            const isWrong = wrong.includes(t.key);
            return (
              <Pressable
                key={t.key}
                onPress={() => tap(t)}
                disabled={isDone}
                accessibilityRole="button"
                accessibilityState={{ selected: isSel, disabled: isDone }}
                style={{
                  width: '31.5%',
                  minHeight: 82,
                  padding: 8,
                  borderRadius: 12,
                  borderWidth: 1.5,
                  alignItems: 'center',
                  justifyContent: 'center',
                  opacity: isDone ? 0 : 1,
                  borderColor: isWrong ? colors.danger : isSel ? colors.marker : colors.borderStrong,
                  backgroundColor: isWrong ? colors.dangerSoft : isSel ? colors.marker : t.side === 'back' ? colors.surface2 : colors.surface,
                }}
              >
                <Text style={{ textAlign: 'center', fontWeight: '600', fontSize: 14, color: isSel ? colors.onMarker : colors.text }} numberOfLines={4}>
                  {t.text}
                </Text>
              </Pressable>
            );
          })}
        </View>
      )}
    </View>
  );
}

/* ---------------- Đúng hay sai ---------------- */
function TrueFalseGame({ cards }: { cards: GameCard[] }) {
  const LIMIT = 60;
  const make = () => {
    const c = cards[Math.floor(Math.random() * cards.length)];
    const others = cards.filter((x) => x.id !== c.id && x.back !== c.back);
    const shown = Math.random() < 0.5 || !others.length ? c.back : others[Math.floor(Math.random() * others.length)].back;
    return { c, shown, correct: shown === c.back };
  };
  const [q, setQ] = useState(make);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [answered, setAnswered] = useState(0);
  const [left, setLeft] = useState(LIMIT);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<{ score: number; record: boolean } | null>(null);
  const endAt = useRef(0);
  const scoreRef = useRef(0);
  const flash = useRef(new Animated.Value(0)).current;
  const [flashOk, setFlashOk] = useState(true);
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => {
      const l = Math.max(0, Math.ceil((endAt.current - Date.now()) / 1000));
      setLeft(l);
      if (l === 0) {
        setRunning(false);
        setResult({ score: scoreRef.current, record: saveBest('truefalse', scoreRef.current, false) });
      }
    }, 200);
    return () => clearInterval(id);
  }, [running]);
  const begin = () => {
    endAt.current = Date.now() + LIMIT * 1000;
    scoreRef.current = 0;
    setScore(0);
    setStreak(0);
    setAnswered(0);
    setLeft(LIMIT);
    setResult(null);
    setQ(make());
    setRunning(true);
  };
  const answer = (v: boolean) => {
    if (!running) return;
    const ok = v === q.correct;
    setAnswered((n) => n + 1);
    if (ok) {
      scoreRef.current += 10 * (1 + Math.floor(streak / 3));
      setScore(scoreRef.current);
      setStreak((s) => s + 1);
    } else setStreak(0);
    setFlashOk(ok);
    flash.setValue(1);
    Animated.timing(flash, { toValue: 0, duration: 300, useNativeDriver: false }).start();
    setQ(make());
  };
  const bg = flash.interpolate({ inputRange: [0, 1], outputRange: [colors.surface, flashOk ? colors.successSoft : colors.dangerSoft] });
  return (
    <View style={{ gap: 12 }}>
      <Row style={{ flexWrap: 'nowrap' }}>
        <Text style={{ flex: 1, fontWeight: '800', fontSize: 17, color: colors.text }}>⚡ {tr('Đúng hay sai')}</Text>
        <Text style={{ color: colors.text }}>⏱ {left}s</Text>
      </Row>
      <Row style={{ flexWrap: 'nowrap' }}>
        <Text style={{ flex: 1, color: colors.text }}>
          {tr('Điểm')}: <Text style={{ fontWeight: '800' }}>{score}</Text>
        </Text>
        {streak >= 3 && <Text style={{ fontWeight: '800', color: colors.onMarker, backgroundColor: colors.marker, paddingHorizontal: 8, borderRadius: 6, overflow: 'hidden' }}>🔥 x{1 + Math.floor(streak / 3)}</Text>}
      </Row>
      {result ? (
        <Result emoji={result.record ? '🏆' : '🎉'} title={result.record ? tr('Kỷ lục mới: {0} điểm!', result.score) : tr('{0} điểm', result.score)} note={tr('Bạn đã trả lời {0} câu.', answered)} onAgain={begin} />
      ) : !running ? (
        <View style={{ alignItems: 'center', gap: 14, paddingVertical: 24 }}>
          <Muted style={{ textAlign: 'center' }}>{tr('Xem mặt trước và đáp án rồi bấm Đúng hoặc Sai càng nhanh càng tốt.')}</Muted>
          <Button variant="marker" icon="play" title={tr('Bắt đầu 60 giây')} onPress={begin} />
        </View>
      ) : (
        <>
          <Animated.View style={{ alignItems: 'center', gap: 6, padding: 24, borderRadius: 16, borderWidth: 1.5, borderColor: colors.borderStrong, backgroundColor: bg }}>
            <Text style={{ fontSize: 24, fontWeight: '800', color: colors.text, textAlign: 'center' }}>{q.c.front}</Text>
            <Text style={{ color: colors.muted, fontSize: 18 }}>=</Text>
            <Text style={{ fontSize: 20, color: colors.text, textAlign: 'center' }}>{q.shown}</Text>
          </Animated.View>
          <Row style={{ flexWrap: 'nowrap', gap: 12 }}>
            <Pressable onPress={() => answer(false)} accessibilityRole="button" style={({ pressed }) => ({ flex: 1, minHeight: 58, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.danger, opacity: pressed ? 0.85 : 1 })}>
              <Text style={{ color: '#fff', fontSize: 18, fontWeight: '800' }}>✕ {tr('Sai')}</Text>
            </Pressable>
            <Pressable onPress={() => answer(true)} accessibilityRole="button" style={({ pressed }) => ({ flex: 1, minHeight: 58, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.success, opacity: pressed ? 0.85 : 1 })}>
              <Text style={{ color: '#fff', fontSize: 18, fontWeight: '800' }}>✓ {tr('Đúng')}</Text>
            </Pressable>
          </Row>
        </>
      )}
    </View>
  );
}

function Result({ emoji, title, note, onAgain }: { emoji: string; title: string; note?: string; onAgain: () => void }) {
  return (
    <View style={{ alignItems: 'center', gap: 10, paddingVertical: 28 }}>
      <Text style={{ fontSize: 44 }}>{emoji}</Text>
      <Text style={{ fontSize: 22, fontWeight: '800', color: colors.text, textAlign: 'center', fontFamily: fonts.display }}>{title}</Text>
      {!!note && <Muted>{note}</Muted>}
      <Button variant="marker" icon="repeat" title={tr('Chơi lại')} onPress={onAgain} />
    </View>
  );
}
