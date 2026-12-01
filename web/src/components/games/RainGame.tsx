'use client';

import { useEffect, useRef, useState } from 'react';
import { tr } from '@/lib/i18n';
import { Icon } from '@/components/Icon';
import { options, saveBest, shuffle, type GameCard } from '@/lib/games';

/**
 * 🌧 Mưa từ: thẻ rơi từ trên xuống, chọn đúng nghĩa trước khi chạm đáy.
 * Càng lên cấp càng rơi nhanh; sai hoặc để rơi mất 1 mạng (có 3 mạng).
 */
export function RainGame({ cards }: { cards: GameCard[] }) {
  const deck = useRef<GameCard[]>([]);
  const draw = () => {
    if (!deck.current.length) deck.current = shuffle(cards);
    const c = deck.current.pop()!;
    return { card: c, opts: options(c, cards) };
  };
  const [round, setRound] = useState(draw);
  const [pos, setPos] = useState(0); // 0..1 (đáy)
  const [lives, setLives] = useState(3);
  const [score, setScore] = useState(0);
  const [level, setLevel] = useState(1);
  const [hits, setHits] = useState(0);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<{ score: number; level: number; record: boolean } | null>(null);
  const [flash, setFlash] = useState<{ ok: boolean; answer: string } | null>(null);
  const state = useRef({ pos: 0, lives: 3, score: 0, level: 1, hits: 0, last: 0 });

  // thời gian rơi hết màn: cấp 1 = 9 giây, mỗi cấp nhanh hơn ~12%, tối thiểu 2,6 giây
  const fallMs = (lv: number) => Math.max(2600, 9000 * Math.pow(0.88, lv - 1));

  const lose = (answer: string) => {
    const s = state.current;
    s.lives -= 1;
    setLives(s.lives);
    setFlash({ ok: false, answer });
    if (s.lives <= 0) {
      setRunning(false);
      setResult({ score: s.score, level: s.level, record: saveBest('rain', s.score, false) });
      return;
    }
    s.pos = 0;
    setPos(0);
    setRound(draw());
  };

  useEffect(() => {
    if (!running) return;
    let raf = 0;
    state.current.last = performance.now();
    const step = (t: number) => {
      const s = state.current;
      const dt = t - s.last;
      s.last = t;
      s.pos += dt / fallMs(s.level);
      if (s.pos >= 1) {
        lose(round.card.back);
      } else setPos(s.pos);
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [running, round]); // eslint-disable-line react-hooks/exhaustive-deps

  const begin = () => {
    deck.current = [];
    state.current = { pos: 0, lives: 3, score: 0, level: 1, hits: 0, last: performance.now() };
    setLives(3);
    setScore(0);
    setLevel(1);
    setHits(0);
    setPos(0);
    setResult(null);
    setFlash(null);
    setRound(draw());
    setRunning(true);
  };

  const pick = (opt: string) => {
    if (!running) return;
    const s = state.current;
    if (opt === round.card.back) {
      // rơi càng ít càng nhiều điểm
      s.score += Math.round((10 + (1 - s.pos) * 20) * s.level);
      s.hits += 1;
      if (s.hits % 5 === 0) s.level += 1;
      setScore(s.score);
      setHits(s.hits);
      setLevel(s.level);
      setFlash({ ok: true, answer: opt });
      s.pos = 0;
      setPos(0);
      setRound(draw());
    } else lose(round.card.back);
  };

  useEffect(() => {
    if (!running) return;
    const onKey = (e: KeyboardEvent) => {
      const i = ['1', '2', '3', '4'].indexOf(e.key);
      if (i >= 0 && round.opts[i]) pick(round.opts[i]);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (result)
    return (
      <div className="game-result">
        <span className="game-emoji" aria-hidden>{result.record ? '🏆' : '🌧'}</span>
        <h2>{result.record ? tr('Kỷ lục mới: {0} điểm!', result.score) : tr('{0} điểm', result.score)}</h2>
        <p className="muted">{tr('Tới cấp {0} · trả lời đúng {1} thẻ', result.level, hits)}</p>
        <button className="btn marker" onClick={begin}>
          <Icon name="repeat" size={16} /> {tr('Chơi lại')}
        </button>
      </div>
    );
  if (!running)
    return (
      <div className="game-result">
        <p className="muted">{tr('Thẻ rơi từ trên xuống – chọn đúng nghĩa trước khi chạm đáy. Cứ 5 thẻ đúng lên 1 cấp và rơi nhanh hơn. Sai hoặc để rơi mất 1 mạng (có 3 mạng). Bàn phím: 1–4.')}</p>
        <button className="btn marker" onClick={begin}>
          <Icon name="play" size={16} /> {tr('Bắt đầu')}
        </button>
      </div>
    );
  return (
    <div className="col" style={{ gap: 12 }}>
      <div className="row between">
        <span aria-label={tr('{0} mạng', lives)}>{'❤️'.repeat(lives)}{'🤍'.repeat(3 - lives)}</span>
        <span>
          {tr('Cấp')} <b>{level}</b> · {tr('Điểm')}: <b>{score}</b>
        </span>
      </div>
      <div className="rain-field">
        <div className="rain-card" style={{ top: `calc(${pos * 100}% - ${pos * 64}px)` }}>
          {round.card.front}
        </div>
        <div className="rain-floor" />
      </div>
      {flash && (
        <p className="small" role="status" style={{ color: flash.ok ? 'var(--go)' : 'var(--stop)', margin: 0 }}>
          {flash.ok ? `✓ ${flash.answer}` : `✕ ${tr('Đáp án đúng: {0}', flash.answer)}`}
        </p>
      )}
      <div className="rain-options">
        {round.opts.map((o, i) => (
          <button key={`${o}-${i}`} className="btn secondary" onClick={() => pick(o)}>
            <span className="muted small">{i + 1}</span> {o}
          </button>
        ))}
      </div>
    </div>
  );
}
