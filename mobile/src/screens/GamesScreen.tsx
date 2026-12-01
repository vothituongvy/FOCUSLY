import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useBackToClose } from '../backToClose';
import { Animated, Pressable, ScrollView, View } from 'react-native';
import { Text } from '../components/AppText';
import { useData } from '../store/data';
import { colors, fonts } from '../theme';
import { Button, Card, Chip, Chips, H3, Muted, Row, Screen } from '../components/ui';
import { prefGet, prefSet, tr } from '../i18n';
import { MemoryGame, RainGame, TypeGame } from './GamesMore';
import { BreathingGame, ColorSortGame, Game2048, PictureMemoryGame, SudokuGame } from './FunGames';
import { PlayTogetherScreen } from './PlayTogetherScreen';
import { GardenScreen } from './GardenScreen';

type FunId = 'breath' | 'sort' | 'picmem' | '2048' | 'sudoku';
type StudyId = 'match' | 'truefalse' | 'memory' | 'rain' | 'type';
type Tab = 'relax' | 'fun' | 'study' | 'together' | 'garden';

/** Mỗi nhóm một màu nhấn (dải màu trên thẻ, tab đang chọn) */
const TONE: Record<Tab, string> = { relax: '#3fae7a', fun: '#6c63ff', study: '#e0a800', together: '#ef6f6c', garden: '#7a9a3a' };
const TABS: { id: Tab; emoji: string; label: string; hint: string }[] = [
  { id: 'relax', emoji: '🌿', label: 'Thư giãn', hint: 'Vài phút nhẹ nhàng để đầu óc nghỉ ngơi.' },
  { id: 'fun', emoji: '🎮', label: 'Giải trí', hint: 'Trò trí tuệ ngắn, phá kỷ lục của chính bạn.' },
  { id: 'study', emoji: '📚', label: 'Ôn bài', hint: 'Vừa chơi vừa ôn lại flashcard của bạn.' },
  { id: 'together', emoji: '👥', label: 'Chơi cùng nhau', hint: 'Chơi cùng bạn bè, tạo thử thách tập trung.' },
  { id: 'garden', emoji: '🌻', label: 'Khu vườn', hint: 'Mỗi phiên tập trung từ 20 phút cho bạn 1 hạt giống.' },
];

function bestOf(keys: string[], lower: boolean): number | null {
  const vals = keys.map((k) => getBest(k)).filter((v): v is number => v !== null);
  if (!vals.length) return null;
  return lower ? Math.min(...vals) : Math.max(...vals);
}
const fmt = (v: number | null, f: (n: number) => string) => (v === null ? null : f(v));

interface Entry {
  id: FunId | StudyId;
  tab: Tab;
  emoji: string;
  title: string;
  desc: string;
  tag: string;
  best?: () => string | null;
}
const ENTRIES: Entry[] = [
  { tab: 'relax', id: 'breath', emoji: '🫧', title: 'Hít thở', desc: 'Làm theo vòng tròn phóng to, thu nhỏ để thả lỏng.', tag: '1–2 phút' },
  { tab: 'relax', id: 'sort', emoji: '🧪', title: 'Sắp xếp màu', desc: 'Đổ viên màu sang ống khác cho mỗi ống chỉ một màu.', tag: '1–3 phút', best: () => fmt(bestOf(['sort3', 'sort4', 'sort5', 'sort6'], true), (v) => tr('{0} nước', v)) },
  { tab: 'relax', id: 'picmem', emoji: '🖼', title: 'Ghi nhớ hình ảnh', desc: 'Lật thẻ, tìm hai hình giống nhau với ít lượt nhất.', tag: '1–3 phút', best: () => fmt(getBest('picmem'), (v) => tr('{0} lượt', v)) },
  { tab: 'fun', id: '2048', emoji: '🔢', title: '2048', desc: 'Dồn và ghép các ô cùng số để tạo số lớn hơn.', tag: '2–5 phút', best: () => fmt(getBest('2048'), (v) => tr('{0} điểm', v)) },
  { tab: 'fun', id: 'sudoku', emoji: '✏️', title: 'Mini Sudoku', desc: '4×4 (dễ) hoặc 6×6 (khó): không trùng số ở hàng, cột, khối.', tag: '3–5 phút', best: () => fmt(bestOf(['sudoku-easy', 'sudoku-hard'], true), (v) => tr('{0} giây', v)) },
  { tab: 'study', id: 'match', emoji: '🧩', title: 'Ghép cặp', desc: 'Ghép mặt trước với mặt sau của 6 thẻ nhanh nhất.', tag: 'Dễ', best: () => fmt(getBest('match'), (v) => tr('{0} giây', v)) },
  { tab: 'study', id: 'truefalse', emoji: '⚡', title: 'Đúng hay sai', desc: '60 giây: đáp án đúng hay sai? Trả lời liên tiếp để nhân điểm.', tag: 'Dễ', best: () => fmt(getBest('truefalse'), (v) => tr('{0} điểm', v)) },
  { tab: 'study', id: 'memory', emoji: '🧠', title: 'Lật thẻ trí nhớ', desc: '16 thẻ úp: nhớ vị trí để ghép đúng cặp.', tag: 'Vừa', best: () => fmt(getBest('memory'), (v) => tr('{0} lượt', v)) },
  { tab: 'study', id: 'rain', emoji: '🌧', title: 'Mưa từ', desc: 'Chọn đúng nghĩa trước khi thẻ rơi chạm đáy. 3 mạng.', tag: 'Khó', best: () => fmt(getBest('rain'), (v) => tr('{0} điểm', v)) },
  { tab: 'study', id: 'type', emoji: '⌨️', title: 'Gõ đáp án', desc: 'Tự gõ mặt sau của thẻ trong 90 giây.', tag: 'Khó', best: () => fmt(getBest('type'), (v) => tr('{0} điểm', v)) },
];

/** Thẻ trò chơi gọn: 2 cột, dải màu nhóm phía trên, kỷ lục ở cuối */
function GameTile({ e, onPress }: { e: Entry; onPress: () => void }) {
  const tone = TONE[e.tab];
  const best = e.best?.() ?? null;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={tr(e.title)} style={({ pressed }) => ({ width: '48.5%', opacity: pressed ? 0.85 : 1, transform: [{ scale: pressed ? 0.98 : 1 }] })}>
      <View style={{ flex: 1, minHeight: 168, borderRadius: 14, borderWidth: 1.5, borderColor: colors.text, backgroundColor: colors.surface, overflow: 'hidden' }}>
        <View style={{ height: 5, backgroundColor: tone }} />
        <View style={{ flex: 1, padding: 12, gap: 6 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <View style={{ width: 42, height: 42, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: tone + '26' }}>
              <Text style={{ fontSize: 22 }}>{e.emoji}</Text>
            </View>
            <Text style={{ fontSize: 11, fontWeight: '700', color: colors.text2, borderWidth: 1, borderColor: colors.border, borderRadius: 999, paddingHorizontal: 7, paddingVertical: 1 }}>{tr(e.tag)}</Text>
          </View>
          <Text style={{ fontSize: 15, fontWeight: '800', color: colors.text, fontFamily: fonts.display }}>{tr(e.title)}</Text>
          <Text style={{ flex: 1, fontSize: 12.5, color: colors.text2, lineHeight: 17 }} numberOfLines={3}>
            {tr(e.desc)}
          </Text>
          <Text style={{ alignSelf: 'flex-start', fontSize: 12, fontWeight: '700', color: colors.text, backgroundColor: tone + '26', paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6, overflow: 'hidden' }}>
            {best ? `🏆 ${best}` : tr('Chưa có kỷ lục')}
          </Text>
        </View>
      </View>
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
  const [tab, setTabState] = useState<Tab>(() => {
    const t = prefGet('games.tab');
    return TABS.some((x) => x.id === t) ? (t as Tab) : 'relax';
  });
  const [game, setGame] = useState<FunId | StudyId | null>(null);
  const [, bump] = useState(0);
  const closeGame = useCallback(() => {
    setGame(null);
    bump((n) => n + 1); // làm mới kỷ lục trên thẻ
  }, []);
  // Đang chơi: nút Back / mũi tên trên thanh tiêu đề đưa về danh sách trò chơi
  useBackToClose(game !== null, closeGame);
  const setTab = (t: Tab) => {
    setTabState(t);
    prefSet('games.tab', t);
  };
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
    const e = ENTRIES.find((x) => x.id === game)!;
    const tone = TONE[e.tab];
    const best = e.best?.() ?? null;
    return (
      <Screen>
        <View style={{ borderRadius: 14, borderWidth: 1.5, borderColor: colors.text, backgroundColor: colors.surface, overflow: 'hidden' }}>
          <View style={{ height: 4, backgroundColor: tone }} />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, padding: 8 }}>
            <Text style={{ flex: 1, textAlign: 'left', paddingLeft: 4, fontSize: 16, fontWeight: '800', color: colors.text, fontFamily: fonts.display }} numberOfLines={1}>
              {e.emoji} {tr(e.title)}
            </Text>
            <Text style={{ fontSize: 12, fontWeight: '700', color: colors.text, backgroundColor: tone + '26', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6, overflow: 'hidden' }}>{best ? `🏆 ${best}` : '🏆 —'}</Text>
          </View>
        </View>
        {e.tab === 'study' && sample && <Muted style={{ textAlign: 'center' }}>{tr('Đang dùng bộ thẻ mẫu vì bộ đã chọn chưa đủ 6 thẻ.')}</Muted>}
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

  const current = TABS.find((t) => t.id === tab)!;
  return (
    <Screen>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingRight: 8 }} style={{ marginHorizontal: -4 }}>
        {TABS.map((t) => {
          const on = t.id === tab;
          return (
            <Pressable
              key={t.id}
              onPress={() => setTab(t.id)}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, borderWidth: 1.5, borderColor: on ? colors.text : colors.border, backgroundColor: on ? TONE[t.id] + '2e' : colors.surface }}
            >
              <Text style={{ fontSize: 15 }}>{t.emoji}</Text>
              <Text style={{ fontSize: 14, fontWeight: on ? '800' : '600', color: on ? colors.text : colors.text2 }}>{tr(t.label)}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
      <Muted>{tr(current.hint)}</Muted>

      {tab === 'together' ? (
        <PlayTogetherScreen embedded />
      ) : tab === 'garden' ? (
        <GardenScreen embedded />
      ) : (
        <>
          {tab === 'study' && (
            <>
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
            </>
          )}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 10 }}>
            {ENTRIES.filter((e) => e.tab === tab).map((e) => (
              <GameTile key={e.id} e={e} onPress={() => setGame(e.id)} />
            ))}
          </View>
        </>
      )}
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
