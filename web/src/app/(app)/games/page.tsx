'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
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

/** Trò chơi không cần flashcard: thư giãn & giải trí (Focus Garden là trang riêng) */
type FunGame = 'breath' | 'sort' | 'picmem' | '2048' | 'sudoku';
const FUN: { group: 'relax' | 'fun'; id: FunGame; emoji: string; title: string; desc: string; time: string }[] = [
  { group: 'relax', id: 'breath', emoji: '🫧', title: 'Hít thở', desc: 'Hình tròn phóng to, thu nhỏ theo nhịp thở – làm theo để thả lỏng.', time: '1–2 phút' },
  { group: 'relax', id: 'sort', emoji: '🧪', title: 'Sắp xếp màu', desc: 'Đổ các viên màu sang ống khác sao cho mỗi ống chỉ còn một màu.', time: '1–3 phút' },
  { group: 'relax', id: 'picmem', emoji: '🖼', title: 'Ghi nhớ hình ảnh', desc: 'Lật thẻ, tìm hai hình giống nhau với ít lượt nhất.', time: '1–3 phút' },
  { group: 'fun', id: '2048', emoji: '🔢', title: '2048', desc: 'Dồn và ghép các ô cùng số để tạo số lớn hơn – tới được 2048 không?', time: '2–5 phút' },
  { group: 'fun', id: 'sudoku', emoji: '✏️', title: 'Mini Sudoku', desc: 'Sudoku 4×4 (dễ) hoặc 6×6 (khó): mỗi hàng, cột, khối đủ số không trùng.', time: '3–5 phút' },
];

/** Danh sách trò chơi: dễ -> khó */
const GAMES: { id: Game; emoji: string; title: string; desc: string; level: 1 | 2 | 3; best: (v: number) => string }[] = [
  { id: 'match', emoji: '🧩', title: 'Ghép cặp', desc: 'Ghép mặt trước với mặt sau của 6 thẻ nhanh nhất có thể.', level: 1, best: (v) => tr('Kỷ lục: {0} giây', v) },
  { id: 'truefalse', emoji: '⚡', title: 'Đúng hay sai', desc: '60 giây: đáp án này đúng hay sai? Trả lời liên tiếp để nhân điểm.', level: 1, best: (v) => tr('Kỷ lục: {0} điểm', v) },
  { id: 'memory', emoji: '🧠', title: 'Lật thẻ trí nhớ', desc: '16 thẻ úp: lật 2 thẻ mỗi lượt, nhớ vị trí để ghép đúng cặp với ít lượt nhất.', level: 2, best: (v) => tr('Kỷ lục: {0} lượt', v) },
  { id: 'rain', emoji: '🌧', title: 'Mưa từ', desc: 'Thẻ rơi ngày càng nhanh – chọn đúng nghĩa trước khi chạm đáy. 3 mạng.', level: 3, best: (v) => tr('Kỷ lục: {0} điểm', v) },
  { id: 'type', emoji: '⌨️', title: 'Gõ đáp án', desc: 'Không có lựa chọn: tự gõ mặt sau của thẻ trong 90 giây. Khó nhất!', level: 3, best: (v) => tr('Kỷ lục: {0} điểm', v) },
];

type Game = 'match' | 'truefalse' | 'type' | 'rain' | 'memory';

export default function GamesPage() {
  const decks = useResource<{ items: Deck[] }>('/decks', ['decks']);
  const cards = useResource<{ items: Card[] }>('/cards?limit=1000', ['cards']);
  const [deck, setDeck] = useState<string>('all');
  const [game, setGame] = useState<Game | FunGame | null>(null);

  const pool = useMemo<GameCard[]>(() => {
    const all = (cards.data?.items ?? []).filter((c) => !c.suspended && (deck === 'all' || c.deck === deck));
    return playable(all.map((c) => ({ id: c.id, front: c.front, back: c.back })));
  }, [cards.data, deck]);
  const usingSample = pool.length < 6;
  const source = usingSample ? SAMPLE : pool;

  if (!cards.data || !decks.data) return <Spinner />;

  return (
    <div className="col" style={{ gap: 20 }}>
      <div className="page-header">
        <div>
          <h1>{tr('Trò chơi')}</h1>
          <p className="muted">{tr('Trò chơi ngắn cho giờ nghỉ: thư giãn, giải trí, chăm khu vườn tập trung, hoặc vừa chơi vừa ôn flashcard.')}</p>
        </div>
        <Link href="/play" className="card row between" style={{ textDecoration: 'none', color: 'inherit' }}>
          <span><b>🎮 {tr('Play Together')}</b><span className="muted small" style={{ display: 'block' }}>{tr('Chơi multiplayer, tạo thử thách focus và cùng chăm sóc Shared Garden.')}</span></span>
          <span className="btn sm">{tr('Mở')}</span>
        </Link>
      </div>

      {!game ? (
        <>
          {(['relax', 'fun'] as const).map((grp) => (
            <section key={grp} className="games-section">
              <h2>{grp === 'relax' ? `🌿 ${tr('Thư giãn nhanh')}` : `🎮 ${tr('Giải trí')}`}</h2>
              <div className="game-grid">
                {FUN.filter((g) => g.group === grp).map((g) => (
                  <button key={g.id} className="game-card" onClick={() => setGame(g.id)}>
                    <span className="row between" style={{ width: '100%' }}>
                      <span className="game-emoji" aria-hidden>{g.emoji}</span>
                      <span className="badge">⏱ {tr(g.time)}</span>
                    </span>
                    <b>{tr(g.title)}</b>
                    <span className="muted small">{tr(g.desc)}</span>
                  </button>
                ))}
              </div>
            </section>
          ))}
          <section className="games-section">
            <h2>🌱 {tr('Sáng tạo')}</h2>
            <div className="game-grid">
              <Link href="/garden" className="game-card" style={{ textDecoration: 'none' }}>
                <span className="row between" style={{ width: '100%' }}>
                  <span className="game-emoji" aria-hidden>🌻</span>
                  <span className="badge">{tr('Theo phiên học')}</span>
                </span>
                <b>{tr('Focus Garden – Khu vườn tập trung')}</b>
                <span className="muted small">{tr('Mỗi phiên tập trung từ 20 phút cho bạn 1 hạt giống: trồng cây, chăm vườn và mở khoá đồ trang trí.')}</span>
              </Link>
            </div>
          </section>
          <h2 style={{ fontSize: 18, margin: '4px 0 0' }}>📚 {tr('Ôn bài bằng flashcard')}</h2>
          <div className="row" style={{ gap: 10, flexWrap: 'wrap' }}>
            <label className="row" style={{ gap: 8 }}>
              <span className="muted small">{tr('Lấy thẻ từ')}</span>
              <select className="filter" value={deck} onChange={(e) => setDeck(e.target.value)}>
                <option value="all">{tr('Tất cả bộ thẻ')}</option>
                {decks.data.items.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.title}
                  </option>
                ))}
              </select>
            </label>
            {usingSample && (
              <span className="small muted">
                {tr('Bộ này chưa đủ 6 thẻ nên dùng bộ mẫu.')} <Link href="/learn">{tr('Tạo flashcard')}</Link>
              </span>
            )}
          </div>
          <div className="game-grid">
            {GAMES.map((g) => {
              const best = getBest(g.id);
              return (
                <button key={g.id} className="game-card" onClick={() => setGame(g.id)}>
                  <span className="row between" style={{ width: '100%' }}>
                    <span className="game-emoji" aria-hidden>{g.emoji}</span>
                    <span className={`badge ${g.level === 3 ? 'level-hard' : g.level === 2 ? 'in_progress' : ''}`}>{g.level === 1 ? tr('Dễ') : g.level === 2 ? tr('Vừa') : tr('Khó')}</span>
                  </span>
                  <b>{tr(g.title)}</b>
                  <span className="muted small">{tr(g.desc)}</span>
                  <span className="small">{best !== null ? g.best(best) : tr('Chưa có kỷ lục')}</span>
                </button>
              );
            })}
          </div>
        </>
      ) : (
        <div className="card col" style={{ gap: 16 }}>
          <button className="btn ghost sm" style={{ alignSelf: 'flex-start' }} onClick={() => setGame(null)}>
            ← {tr('Chọn trò khác')}
          </button>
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
