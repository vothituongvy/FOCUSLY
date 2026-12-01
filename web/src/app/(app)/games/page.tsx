'use client';

import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useResource } from '@/lib/hooks';
import type { Card, Deck } from '@/lib/types';
import { tr } from '@/lib/i18n';
import { Spinner } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { SAMPLE, getBest, playable, saveBest, shuffle, type GameCard } from '@/lib/games';
import { TypeGame } from '@/components/games/TypeGame';
import { RainGame } from '@/components/games/RainGame';
import { MemoryGame } from '@/components/games/MemoryGame';
import { BreathingGame, ColorSortGame, Game2048, PictureMemoryGame, SudokuGame } from '@/components/games/RelaxGames';
import { PlayTogether } from '@/components/PlayTogether';
import { GardenBoard } from '@/components/garden/GardenBoard';

type FunGame = 'breath' | 'sort' | 'picmem' | '2048' | 'sudoku';
type Game = 'match' | 'truefalse' | 'type' | 'rain' | 'memory';
type Tab = 'relax' | 'fun' | 'study' | 'together' | 'garden';

/** Mỗi nhóm một màu nhấn riêng (dùng cho dải màu trên thẻ & tab) */
const TABS: { id: Tab; emoji: string; label: string; hint: string }[] = [
  { id: 'relax', emoji: '🌿', label: 'Thư giãn', hint: 'Vài phút nhẹ nhàng để đầu óc nghỉ ngơi.' },
  { id: 'fun', emoji: '🎮', label: 'Giải trí', hint: 'Trò trí tuệ ngắn, phá kỷ lục của chính bạn.' },
  { id: 'study', emoji: '📚', label: 'Ôn bài', hint: 'Vừa chơi vừa ôn lại flashcard của bạn.' },
  { id: 'together', emoji: '👥', label: 'Chơi cùng nhau', hint: 'Chơi cùng bạn bè, tạo thử thách tập trung.' },
  { id: 'garden', emoji: '🌻', label: 'Khu vườn', hint: 'Mỗi phiên tập trung từ 20 phút cho bạn 1 hạt giống.' },
];

/** Kỷ lục tốt nhất trong các khoá (vd. nhiều cấp độ) */
function bestOf(keys: string[], lower: boolean): number | null {
  const vals = keys.map((k) => getBest(k)).filter((v): v is number => v !== null);
  if (!vals.length) return null;
  return lower ? Math.min(...vals) : Math.max(...vals);
}

interface Entry {
  id: Game | FunGame;
  tab: Tab;
  emoji: string;
  title: string;
  desc: string;
  tag: string;
  best?: () => string | null;
}

const fmt = (v: number | null, f: (n: number) => string) => (v === null ? null : f(v));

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

const isTab = (v: string | null): v is Tab => !!v && TABS.some((t) => t.id === v);

export default function GamesPage() {
  return (
    <Suspense fallback={<Spinner />}>
      <GamesInner />
    </Suspense>
  );
}

function GamesInner() {
  const params = useSearchParams();
  const router = useRouter();
  const decks = useResource<{ items: Deck[] }>('/decks', ['decks']);
  const cards = useResource<{ items: Card[] }>('/cards?limit=1000', ['cards']);
  const [deck, setDeck] = useState<string>('all');
  const [tab, setTabState] = useState<Tab>(() => (isTab(params.get('tab')) ? (params.get('tab') as Tab) : 'relax'));
  const [game, setGame] = useState<Game | FunGame | null>(null);
  const [, bump] = useState(0);

  const setTab = (t: Tab) => {
    setTabState(t);
    router.replace(`/games?tab=${t}`, { scroll: false });
  };

  const pool = useMemo<GameCard[]>(() => {
    const all = (cards.data?.items ?? []).filter((c) => !c.suspended && (deck === 'all' || c.deck === deck));
    return playable(all.map((c) => ({ id: c.id, front: c.front, back: c.back })));
  }, [cards.data, deck]);
  const usingSample = pool.length < 6;
  const source = usingSample ? SAMPLE : pool;

  if (game) {
    const e = ENTRIES.find((x) => x.id === game)!;
    const best = e.best?.() ?? null;
    const back = () => {
      setGame(null);
      bump((n) => n + 1); // làm mới kỷ lục trên thẻ
    };
    return (
      <div className={`game-play tone-${e.tab}`}>
        <div className="game-play-head">
          <button className="btn ghost sm" onClick={back}>
            ← {tr('Trò chơi')}
          </button>
          <div className="game-play-title">
            <span aria-hidden>{e.emoji}</span>
            <b>{tr(e.title)}</b>
          </div>
          <span className="game-play-best">{best ? `🏆 ${best}` : tr('Chưa có kỷ lục')}</span>
        </div>
        {e.tab === 'study' && usingSample && <p className="small muted center">{tr('Đang dùng bộ thẻ mẫu vì bộ đã chọn chưa đủ 6 thẻ.')}</p>}
        <div className="game-stage">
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
        </div>
      </div>
    );
  }

  const current = TABS.find((t) => t.id === tab)!;

  return (
    <div className="col" style={{ gap: 16 }}>
      <div className="page-header">
        <div>
          <h1>{tr('Trò chơi')}</h1>
          <p className="muted">{tr('Trò chơi ngắn cho giờ nghỉ: thư giãn, giải trí, chăm khu vườn tập trung, hoặc vừa chơi vừa ôn flashcard.')}</p>
        </div>
      </div>

      <div className="tabs games-tabs" role="tablist">
        {TABS.map((t) => (
          <button key={t.id} role="tab" aria-selected={tab === t.id} className={`tab tone-${t.id} ${tab === t.id ? 'active' : ''}`} onClick={() => setTab(t.id)}>
            <span aria-hidden>{t.emoji}</span> {tr(t.label)}
          </button>
        ))}
      </div>
      <p className="muted small" style={{ margin: '-6px 0 0' }}>{tr(current.hint)}</p>

      {tab === 'together' ? (
        <PlayTogether embedded />
      ) : tab === 'garden' ? (
        <GardenBoard embedded />
      ) : (
        <>
          {tab === 'study' && (
            <div className="row" style={{ gap: 10, flexWrap: 'wrap' }}>
              <label className="row" style={{ gap: 8 }}>
                <span className="muted small">{tr('Lấy thẻ từ')}</span>
                <select className="filter" value={deck} onChange={(e) => setDeck(e.target.value)} disabled={!decks.data}>
                  <option value="all">{tr('Tất cả bộ thẻ')}</option>
                  {(decks.data?.items ?? []).map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.title}
                    </option>
                  ))}
                </select>
              </label>
              {!cards.data ? (
                <Spinner />
              ) : (
                usingSample && (
                  <span className="small muted">
                    {tr('Bộ này chưa đủ 6 thẻ nên dùng bộ mẫu.')} <Link href="/learn">{tr('Tạo flashcard')}</Link>
                  </span>
                )
              )}
            </div>
          )}
          <div className="game-grid">
            {ENTRIES.filter((e) => e.tab === tab).map((e) => {
              const best = e.best?.() ?? null;
              return (
                <button key={e.id} className={`game-card tone-${e.tab}`} onClick={() => setGame(e.id)} disabled={e.tab === 'study' && !cards.data}>
                  <span className="game-card-top">
                    <span className="game-emoji" aria-hidden>{e.emoji}</span>
                    <span className="game-tag">{tr(e.tag)}</span>
                  </span>
                  <b>{tr(e.title)}</b>
                  <span className="muted small grow">{tr(e.desc)}</span>
                  <span className="game-best">{best ? `🏆 ${best}` : tr('Chưa có kỷ lục')}</span>
                </button>
              );
            })}
          </div>
        </>
      )}
    </div>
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
  const tiles = useMemo<Tile[]>(() => {
    const pick = shuffle(cards).slice(0, 6);
    return shuffle(pick.flatMap((c) => [
      { key: `${c.id}f`, pair: c.id, text: c.front, side: 'front' as const },
      { key: `${c.id}b`, pair: c.id, text: c.back, side: 'back' as const },
    ]));
  }, [cards, round]);
  const [sel, setSel] = useState<Tile | null>(null);
  const [done, setDone] = useState<Set<string>>(new Set());
  const [wrong, setWrong] = useState<string[]>([]);
  const [start, setStart] = useState(() => Date.now());
  const [now, setNow] = useState(() => Date.now());
  const [mistakes, setMistakes] = useState(0);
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
    if (sel.pair === t.pair && sel.side !== t.side) {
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

  const elapsed = ((result ? result.secs * 1000 : now - start) / 1000).toFixed(1);
  return (
    <div className="col" style={{ gap: 14 }}>
      <div className="row between">
        <b>🧩 {tr('Ghép cặp')}</b>
        <span className="row" style={{ gap: 14 }}>
          <span>⏱ {elapsed}s</span>
          <span className="muted small">{tr('Sai: {0} (+2 giây mỗi lần)', mistakes)}</span>
        </span>
      </div>
      {result ? (
        <div className="game-result">
          <span className="game-emoji" aria-hidden>{result.record ? '🏆' : '🎉'}</span>
          <h2>{result.record ? tr('Kỷ lục mới: {0} giây!', result.secs) : tr('Xong trong {0} giây', result.secs)}</h2>
          <button className="btn marker" onClick={restart}>
            <Icon name="repeat" size={16} /> {tr('Chơi lại')}
          </button>
        </div>
      ) : (
        <div className="match-grid">
          {tiles.map((t) => {
            const isDone = done.has(t.pair);
            return (
              <button
                key={t.key}
                className={`match-tile ${t.side} ${sel?.key === t.key ? 'sel' : ''} ${wrong.includes(t.key) ? 'wrong' : ''} ${isDone ? 'done' : ''}`}
                onClick={() => tap(t)}
                disabled={isDone}
                aria-pressed={sel?.key === t.key}
              >
                {t.text}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ---------------- Đúng hay sai ---------------- */
function TrueFalseGame({ cards }: { cards: GameCard[] }) {
  const LIMIT = 60;
  const make = () => {
    const c = cards[Math.floor(Math.random() * cards.length)];
    const truthy = Math.random() < 0.5;
    const others = cards.filter((x) => x.id !== c.id && x.back !== c.back);
    const shown = truthy || !others.length ? c.back : others[Math.floor(Math.random() * others.length)].back;
    return { c, shown, correct: shown === c.back };
  };
  const [q, setQ] = useState(make);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [answered, setAnswered] = useState(0);
  const [flash, setFlash] = useState<'ok' | 'bad' | null>(null);
  const [left, setLeft] = useState(LIMIT);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<{ score: number; record: boolean } | null>(null);
  const endAt = useRef(0);

  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => {
      const l = Math.max(0, Math.ceil((endAt.current - Date.now()) / 1000));
      setLeft(l);
      if (l === 0) {
        setRunning(false);
        setScore((s) => {
          setResult({ score: s, record: saveBest('truefalse', s, false) });
          return s;
        });
      }
    }, 200);
    return () => clearInterval(id);
  }, [running]);

  const begin = () => {
    endAt.current = Date.now() + LIMIT * 1000;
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
      const bonus = 1 + Math.floor(streak / 3); // cứ 3 câu đúng liên tiếp thì mỗi câu thêm 1 điểm
      setScore((s) => s + 10 * bonus);
      setStreak((s) => s + 1);
    } else setStreak(0);
    setFlash(ok ? 'ok' : 'bad');
    setTimeout(() => setFlash(null), 250);
    setQ(make());
  };

  useEffect(() => {
    if (!running) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key.toLowerCase() === 'f') answer(false);
      if (e.key === 'ArrowRight' || e.key.toLowerCase() === 'j') answer(true);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return (
    <div className="col" style={{ gap: 14 }}>
      <div className="row between">
        <b>⚡ {tr('Đúng hay sai')}</b>
        <span className="row" style={{ gap: 14 }}>
          <span>⏱ {left}s</span>
          <span>
            {tr('Điểm')}: <b>{score}</b>
          </span>
          {streak >= 3 && <span className="badge in_progress">🔥 x{1 + Math.floor(streak / 3)}</span>}
        </span>
      </div>
      {result ? (
        <div className="game-result">
          <span className="game-emoji" aria-hidden>{result.record ? '🏆' : '🎉'}</span>
          <h2>{result.record ? tr('Kỷ lục mới: {0} điểm!', result.score) : tr('{0} điểm', result.score)}</h2>
          <p className="muted">{tr('Bạn đã trả lời {0} câu.', answered)}</p>
          <button className="btn marker" onClick={begin}>
            <Icon name="repeat" size={16} /> {tr('Chơi lại')}
          </button>
        </div>
      ) : !running ? (
        <div className="game-result">
          <p className="muted">{tr('Xem mặt trước và đáp án – bấm Đúng hoặc Sai càng nhanh càng tốt. Bàn phím: ← sai, → đúng.')}</p>
          <button className="btn marker" onClick={begin}>
            <Icon name="play" size={16} /> {tr('Bắt đầu 60 giây')}
          </button>
        </div>
      ) : (
        <>
          <div className={`tf-card ${flash ?? ''}`}>
            <div className="tf-front">{q.c.front}</div>
            <div className="tf-eq" aria-hidden>
              =
            </div>
            <div className="tf-back">{q.shown}</div>
          </div>
          <div className="row" style={{ gap: 12 }}>
            <button className="btn danger grow tf-btn" onClick={() => answer(false)}>
              ✕ {tr('Sai')}
            </button>
            <button className="btn success grow tf-btn" onClick={() => answer(true)}>
              ✓ {tr('Đúng')}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
