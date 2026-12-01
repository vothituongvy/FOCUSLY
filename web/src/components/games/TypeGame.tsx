'use client';

import { useEffect, useRef, useState } from 'react';
import { tr } from '@/lib/i18n';
import { Icon } from '@/components/Icon';
import { judge, saveBest, shuffle, type GameCard } from '@/lib/games';

/** ⌨️ Gõ đáp án: nhìn mặt trước, tự gõ mặt sau. 90 giây. Gợi ý chữ cái bị trừ điểm. */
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
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => {
      const l = Math.max(0, Math.ceil((endAt.current - Date.now()) / 1000));
      setLeft(l);
      if (l === 0) {
        setRunning(false);
        setResult({ score: scoreRef.current, record: saveBest('type', scoreRef.current, false) });
      }
    }, 200);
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
    setTimeout(() => input.current?.focus(), 50);
  };

  const submit = (skip = false) => {
    if (!running) return;
    const kind = skip ? 'wrong' : judge(typed, card.back);
    const base = kind === 'exact' ? 30 : kind === 'close' ? 15 : 0;
    const gained = Math.max(0, base - hint * 5);
    scoreRef.current += gained;
    setScore(scoreRef.current);
    setStats((s) => ({ ...s, [kind]: s[kind] + 1 }));
    setFeedback({ kind, answer: card.back });
    setTyped('');
    setHint(0);
    setCard(next());
    input.current?.focus();
  };

  if (result)
    return (
      <div className="game-result">
        <span className="game-emoji" aria-hidden>{result.record ? '🏆' : '⌨️'}</span>
        <h2>{result.record ? tr('Kỷ lục mới: {0} điểm!', result.score) : tr('{0} điểm', result.score)}</h2>
        <p className="muted">{tr('Đúng hẳn {0} · gần đúng {1} · sai/bỏ qua {2}', stats.exact, stats.close, stats.wrong)}</p>
        <button className="btn marker" onClick={begin}>
          <Icon name="repeat" size={16} /> {tr('Chơi lại')}
        </button>
      </div>
    );
  if (!running)
    return (
      <div className="game-result">
        <p className="muted">{tr('Nhìn mặt trước, tự gõ mặt sau. Đúng hẳn 30 điểm, gần đúng (thiếu dấu, sai 1 chữ) 15 điểm. Mỗi chữ gợi ý trừ 5 điểm. 90 giây.')}</p>
        <button className="btn marker" onClick={begin}>
          <Icon name="play" size={16} /> {tr('Bắt đầu 90 giây')}
        </button>
      </div>
    );
  const shownHint = card.back.slice(0, hint);
  return (
    <div className="col" style={{ gap: 14 }}>
      <div className="row between">
        <span>⏱ {left}s</span>
        <span>
          {tr('Điểm')}: <b>{score}</b>
        </span>
      </div>
      <div className="tf-card">
        <div className="tf-front">{card.front}</div>
        <div className="muted small">
          {shownHint
            ? `${shownHint}${'•'.repeat(Math.max(0, card.back.length - hint))}`
            : tr('{0} ký tự', card.back.length)}
        </div>
      </div>
      <form
        className="row"
        style={{ gap: 8 }}
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <input ref={input} value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={tr('Gõ đáp án rồi Enter…')} aria-label={tr('Đáp án')} autoComplete="off" style={{ flex: 1 }} />
        <button className="btn marker" disabled={!typed.trim()}>
          {tr('Trả lời')}
        </button>
      </form>
      <div className="row" style={{ gap: 8 }}>
        <button className="btn ghost sm" type="button" disabled={hint >= card.back.length - 1} onClick={() => (setHint((h) => h + 1), input.current?.focus())}>
          💡 {tr('Gợi ý 1 chữ (−5)')}
        </button>
        <button className="btn ghost sm" type="button" onClick={() => submit(true)}>
          {tr('Bỏ qua')}
        </button>
      </div>
      {feedback && (
        <p className={`small ${feedback.kind === 'wrong' ? 'error-text' : ''}`} role="status" style={feedback.kind !== 'wrong' ? { color: 'var(--go)' } : undefined}>
          {feedback.kind === 'exact' ? `✓ ${tr('Chính xác!')}` : feedback.kind === 'close' ? `≈ ${tr('Gần đúng – đáp án: {0}', feedback.answer)}` : `✕ ${tr('Đáp án đúng: {0}', feedback.answer)}`}
        </p>
      )}
    </div>
  );
}
