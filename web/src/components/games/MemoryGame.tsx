'use client';

import { useMemo, useState } from 'react';
import { tr } from '@/lib/i18n';
import { Icon } from '@/components/Icon';
import { saveBest, shuffle, type GameCard } from '@/lib/games';

/** 🃏 Lật thẻ trí nhớ: 16 thẻ úp (8 cặp mặt trước – mặt sau), lật 2 thẻ mỗi lượt, nhớ vị trí để ghép với ít lượt nhất. */
export function MemoryGame({ cards }: { cards: GameCard[] }) {
  const [round, setRound] = useState(0);
  const tiles = useMemo(
    () =>
      shuffle(
        shuffle(cards)
          .slice(0, 8)
          .flatMap((c) => [
            { key: `${c.id}f`, pair: c.id, text: c.front, side: 'front' },
            { key: `${c.id}b`, pair: c.id, text: c.back, side: 'back' },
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
    <div className="col" style={{ gap: 14 }}>
      <div className="row between">
        <span className="muted small">{tr('Lật 2 thẻ mỗi lượt, ghép mặt trước với mặt sau. Càng ít lượt càng giỏi.')}</span>
        <span>
          {tr('Lượt')}: <b>{moves}</b> · {done.size}/{pairs}
        </span>
      </div>
      {result ? (
        <div className="game-result">
          <span className="game-emoji" aria-hidden>{result.record ? '🏆' : '🧠'}</span>
          <h2>{result.record ? tr('Kỷ lục mới: {0} lượt!', result.moves) : tr('Xong sau {0} lượt', result.moves)}</h2>
          <p className="muted">{tr('Lượt tối thiểu có thể là {0}.', pairs)}</p>
          <button className="btn marker" onClick={restart}>
            <Icon name="repeat" size={16} /> {tr('Chơi lại')}
          </button>
        </div>
      ) : (
        <div className="memory-grid">
          {tiles.map((t) => {
            const shown = open.includes(t.key) || done.has(t.pair);
            return (
              <button key={t.key} className={`memory-tile ${shown ? 'shown' : ''} ${done.has(t.pair) ? 'done' : ''} ${t.side}`} onClick={() => flip(t.key)} aria-label={shown ? t.text : tr('Thẻ úp')}>
                {shown ? t.text : '?'}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
