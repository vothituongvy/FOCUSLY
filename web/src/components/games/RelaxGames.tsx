'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { tr } from '@/lib/i18n';
import { Icon } from '@/components/Icon';
import { getBest, saveBest } from '@/lib/games';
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
} from '@/lib/minigames';

/* ======================= 🫧 Hít thở ======================= */
export function BreathingGame() {
  const [pattern, setPattern] = useState<BreathPattern>('calm');
  const [minutes, setMinutes] = useState(1);
  const [running, setRunning] = useState(false);
  const [phase, setPhase] = useState<{ kind: string; secs: number; left: number }>({ kind: 'in', secs: 4, left: 4 });
  const [remain, setRemain] = useState(60);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!running) return;
    const steps = BREATH_PATTERNS[pattern].steps;
    let k = 0;
    let left: number = steps[0][1];
    let total = minutes * 60;
    setPhase({ kind: steps[0][0], secs: steps[0][1], left });
    setRemain(total);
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
        setPhase({ kind: steps[k][0], secs: steps[k][1], left });
      } else setPhase((p) => ({ ...p, left }));
    }, 1000);
    return () => clearInterval(id);
  }, [running, pattern, minutes]);

  const label = phase.kind === 'in' ? tr('Hít vào') : phase.kind === 'out' ? tr('Thở ra') : tr('Giữ hơi');
  const big = phase.kind === 'in' || phase.kind === 'hold';
  return (
    <div className="col" style={{ gap: 16, alignItems: 'center' }}>
      {!running && (
        <div className="col" style={{ gap: 10, alignItems: 'center' }}>
          <div className="chips" style={{ justifyContent: 'center' }}>
            {(Object.keys(BREATH_PATTERNS) as BreathPattern[]).map((p) => (
              <button key={p} className={`chip ${pattern === p ? 'active' : ''}`} onClick={() => setPattern(p)}>
                {tr(BREATH_PATTERNS[p].name)}
              </button>
            ))}
          </div>
          <div className="chips" style={{ justifyContent: 'center' }}>
            {[1, 2, 3].map((m) => (
              <button key={m} className={`chip ${minutes === m ? 'active' : ''}`} onClick={() => setMinutes(m)}>
                {tr('{0} phút', m)}
              </button>
            ))}
          </div>
        </div>
      )}
      <div className="breath-stage">
        <div
          className={`breath-ball ${running ? phase.kind : ''}`}
          style={{ transform: `scale(${running ? (big ? 1 : 0.45) : 0.6})`, transitionDuration: running ? `${phase.kind.startsWith('hold') ? 0.3 : phase.secs}s` : '0.6s' }}
        />
        <div className="breath-label">
          {done ? '🌿' : running ? label : tr('Sẵn sàng')}
          {running && <span className="breath-count">{phase.left}</span>}
        </div>
      </div>
      {running ? (
        <>
          <span className="muted">{tr('Còn {0}', `${Math.floor(remain / 60)}:${String(remain % 60).padStart(2, '0')}`)}</span>
          <button className="btn ghost sm" onClick={() => setRunning(false)}>
            {tr('Dừng')}
          </button>
        </>
      ) : (
        <>
          {done && <p className="muted">{tr('Tốt lắm! Cơ thể đã thả lỏng hơn – sẵn sàng học tiếp.')}</p>}
          <button className="btn marker" onClick={() => (setDone(false), setRunning(true))}>
            <Icon name="play" size={16} /> {done ? tr('Thở thêm một lượt') : tr('Bắt đầu')}
          </button>
        </>
      )}
    </div>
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
    if (sel === null) return tubes[i].length && setSel(i);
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
    <div className="col" style={{ gap: 14 }}>
      <div className="row between" style={{ flexWrap: 'wrap', gap: 8 }}>
        <div className="chips">
          {[3, 4, 5, 6].map((lv) => (
            <button key={lv} className={`chip ${level === lv ? 'active' : ''}`} onClick={() => start(lv)}>
              {tr('{0} màu', lv)}
            </button>
          ))}
        </div>
        <span>
          {tr('Nước đi')}: <b>{moves}</b>
          {best !== null && <span className="muted small"> · {tr('Kỷ lục: {0}', best)}</span>}
        </span>
      </div>
      {win ? (
        <div className="game-result">
          <span className="game-emoji" aria-hidden>{win.record ? '🏆' : '🎨'}</span>
          <h2>{win.record ? tr('Kỷ lục mới: {0} nước!', moves) : tr('Xếp xong sau {0} nước', moves)}</h2>
          <button className="btn marker" onClick={() => start(Math.min(6, level + 1))}>
            {level < 6 ? tr('Lên {0} màu', level + 1) : tr('Chơi lại')}
          </button>
        </div>
      ) : (
        <>
          <p className="muted small" style={{ margin: 0 }}>{tr('Chọn một ống rồi chọn ống khác để đổ viên trên cùng sang. Chỉ đổ được vào ống trống hoặc có viên trên cùng cùng màu. Mỗi ống chứa 4 viên.')}</p>
          <div className="sort-board">
            {tubes.map((t, i) => (
              <button key={i} className={`sort-tube ${sel === i ? 'sel' : ''}`} onClick={() => tap(i)} aria-label={tr('Ống {0}', i + 1)}>
                {Array.from({ length: TUBE_CAP }, (_, k) => (
                  <span key={k} className="sort-ball" style={{ background: t[k] !== undefined ? SORT_COLORS[t[k]] : 'transparent' }} />
                ))}
              </button>
            ))}
          </div>
          <div className="row" style={{ gap: 8 }}>
            <button className="btn ghost sm" disabled={!history.length} onClick={() => (setTubes(history[history.length - 1]), setHistory((h) => h.slice(0, -1)), setSel(null))}>
              ↶ {tr('Hoàn tác')}
            </button>
            <button className="btn ghost sm" onClick={() => start()}>
              <Icon name="repeat" size={14} /> {tr('Ván mới')}
            </button>
          </div>
        </>
      )}
    </div>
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
    <div className="col" style={{ gap: 14 }}>
      <div className="row between">
        <span className="muted small">{tr('Lật 2 thẻ mỗi lượt, tìm hai hình giống nhau.')}</span>
        <span>
          {tr('Lượt')}: <b>{moves}</b>
        </span>
      </div>
      {result ? (
        <div className="game-result">
          <span className="game-emoji" aria-hidden>{result.record ? '🏆' : '🖼'}</span>
          <h2>{result.record ? tr('Kỷ lục mới: {0} lượt!', moves) : tr('Xong sau {0} lượt', moves)}</h2>
          <p className="muted">{tr('Thời gian: {0} giây', result.secs)}</p>
          <button className="btn marker" onClick={restart}>
            <Icon name="repeat" size={16} /> {tr('Chơi lại')}
          </button>
        </div>
      ) : (
        <div className="memory-grid">
          {deck.map((c) => {
            const shown = open.includes(c.key) || done.has(c.pic);
            return (
              <button key={c.key} className={`memory-tile pic ${shown ? 'shown' : ''} ${done.has(c.pic) ? 'done' : ''}`} onClick={() => flip(c.key)} aria-label={shown ? c.pic : tr('Thẻ úp')}>
                {shown ? c.pic : '?'}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ======================= 🔢 2048 ======================= */
export function Game2048() {
  const [grid, setGrid] = useState<Grid>(() => new2048());
  const [score, setScore] = useState(0);
  const [over, setOver] = useState(false);
  const [won, setWon] = useState(false);
  const [keepGoing, setKeepGoing] = useState(false);
  const [record, setRecord] = useState(false);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const state = useRef({ grid, score, over });
  state.current = { grid, score, over };

  const move = (d: 0 | 1 | 2 | 3) => {
    const s = state.current;
    if (s.over) return;
    const r = slide(s.grid, d);
    if (!r.moved) return;
    const g = spawn(r.grid);
    const sc = s.score + r.gained;
    setGrid(g);
    setScore(sc);
    if (!won && g.includes(2048)) setWon(true);
    if (!canMove2048(g)) {
      setOver(true);
      setRecord(saveBest('2048', sc, false));
    }
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const d = ({ ArrowLeft: 0, ArrowRight: 1, ArrowUp: 2, ArrowDown: 3 } as Record<string, 0 | 1 | 2 | 3>)[e.key];
      if (d === undefined) return;
      e.preventDefault();
      move(d);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
  const restart = () => (setGrid(new2048()), setScore(0), setOver(false), setWon(false), setKeepGoing(false), setRecord(false));
  const best = getBest('2048');
  return (
    <div className="col" style={{ gap: 12, alignItems: 'center' }}>
      <div className="row between" style={{ width: '100%', maxWidth: 380 }}>
        <span>
          {tr('Điểm')}: <b>{score}</b>
        </span>
        <span className="muted small">{best !== null ? tr('Kỷ lục: {0}', best) : ''}</span>
        <button className="btn ghost sm" onClick={restart}>
          <Icon name="repeat" size={14} /> {tr('Ván mới')}
        </button>
      </div>
      <div
        className="g2048"
        onTouchStart={(e) => (touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY })}
        onTouchEnd={(e) => {
          if (!touch.current) return;
          const dx = e.changedTouches[0].clientX - touch.current.x;
          const dy = e.changedTouches[0].clientY - touch.current.y;
          touch.current = null;
          if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
          move(Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 0 : 1) : dy < 0 ? 2 : 3);
        }}
      >
        {grid.map((v, i) => (
          <div key={i} className={`g2048-cell v${Math.min(v, 4096)}`}>
            {v || ''}
          </div>
        ))}
        {(over || (won && !keepGoing)) && (
          <div className="g2048-over">
            <b>{over ? (record ? tr('Kỷ lục mới: {0} điểm!', score) : tr('Hết nước đi – {0} điểm', score)) : tr('Bạn đã ghép được 2048! 🎉')}</b>
            {won && !over && (
              <button className="btn secondary sm" onClick={() => setKeepGoing(true)}>
                {tr('Chơi tiếp')}
              </button>
            )}
            <button className="btn marker sm" onClick={restart}>
              {tr('Ván mới')}
            </button>
          </div>
        )}
      </div>
      <p className="muted small" style={{ margin: 0 }}>{tr('Dùng phím mũi tên hoặc vuốt để dồn các ô; hai ô cùng số chạm nhau sẽ ghép thành một.')}</p>
    </div>
  );
}

/* ======================= 🔢 Mini Sudoku ======================= */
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
  const put = (v: number) => {
    if (sel === null || game.puzzle[sel] || win) return;
    const b = [...board];
    b[sel] = v;
    setBoard(b);
    if (b.every((x, i) => x === game.solution[i])) {
      const secs = Math.round((Date.now() - start) / 1000) + hints * 30;
      setWin({ secs, record: saveBest(`sudoku-${level}`, secs, true) });
    }
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const v = Number(e.key);
      if (v >= 1 && v <= game.n) put(v);
      if (e.key === 'Backspace' || e.key === 'Delete' || e.key === '0') put(0);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
  const hint = () => {
    const empty = board.map((v, i) => (v !== game.solution[i] ? i : -1)).filter((i) => i >= 0);
    if (!empty.length) return;
    const i = sel !== null && board[sel] !== game.solution[sel] ? sel : empty[Math.floor(Math.random() * empty.length)];
    setSel(i);
    setHints((h) => h + 1);
    const b = [...board];
    b[i] = game.solution[i];
    setBoard(b);
    if (b.every((x, k) => x === game.solution[k])) setWin({ secs: Math.round((Date.now() - start) / 1000) + (hints + 1) * 30, record: false });
  };
  const best = getBest(`sudoku-${level}`);
  return (
    <div className="col" style={{ gap: 12, alignItems: 'center' }}>
      <div className="row between" style={{ width: '100%', maxWidth: 420, flexWrap: 'wrap', gap: 8 }}>
        <div className="chips">
          <button className={`chip ${level === 'easy' ? 'active' : ''}`} onClick={() => newGame('easy')}>
            4×4 {tr('Dễ')}
          </button>
          <button className={`chip ${level === 'hard' ? 'active' : ''}`} onClick={() => newGame('hard')}>
            6×6 {tr('Khó')}
          </button>
        </div>
        <span className="muted small">{best !== null ? tr('Kỷ lục: {0} giây', best) : ''}</span>
      </div>
      {win ? (
        <div className="game-result">
          <span className="game-emoji" aria-hidden>{win.record ? '🏆' : '🧩'}</span>
          <h2>{win.record ? tr('Kỷ lục mới: {0} giây!', win.secs) : tr('Giải xong trong {0} giây', win.secs)}</h2>
          {hints > 0 && <p className="muted">{tr('Đã dùng {0} gợi ý (+30 giây mỗi lần)', hints)}</p>}
          <button className="btn marker" onClick={() => newGame()}>
            <Icon name="repeat" size={16} /> {tr('Ván mới')}
          </button>
        </div>
      ) : (
        <>
          <div className="sudoku" style={{ gridTemplateColumns: `repeat(${game.n}, 1fr)` }}>
            {board.map((v, i) => {
              const r = Math.floor(i / game.n);
              const c = i % game.n;
              const fixed = !!game.puzzle[i];
              const peer = sel !== null && (Math.floor(sel / game.n) === r || sel % game.n === c);
              return (
                <button
                  key={i}
                  className={`sudoku-cell ${fixed ? 'fixed' : ''} ${sel === i ? 'sel' : peer ? 'peer' : ''} ${bad.has(i) ? 'bad' : ''}`}
                  style={{
                    borderRightWidth: (c + 1) % game.bc === 0 && c < game.n - 1 ? 3 : 1,
                    borderBottomWidth: (r + 1) % game.br === 0 && r < game.n - 1 ? 3 : 1,
                  }}
                  onClick={() => setSel(i)}
                  aria-label={tr('Hàng {0} cột {1}', r + 1, c + 1)}
                >
                  {v || ''}
                </button>
              );
            })}
          </div>
          <div className="row" style={{ gap: 6, flexWrap: 'wrap', justifyContent: 'center' }}>
            {Array.from({ length: game.n }, (_, k) => (
              <button key={k} className="btn secondary sudoku-key" onClick={() => put(k + 1)}>
                {k + 1}
              </button>
            ))}
            <button className="btn ghost sudoku-key" onClick={() => put(0)} aria-label={tr('Xoá số')}>
              ⌫
            </button>
          </div>
          <div className="row" style={{ gap: 8 }}>
            <button className="btn ghost sm" onClick={hint}>
              💡 {tr('Gợi ý (+30 giây)')}
            </button>
            <button className="btn ghost sm" onClick={() => newGame()}>
              <Icon name="repeat" size={14} /> {tr('Ván mới')}
            </button>
          </div>
          <p className="muted small" style={{ margin: 0, textAlign: 'center' }}>
            {tr('Điền số 1–{0} sao cho mỗi hàng, mỗi cột và mỗi khối viền đậm đều có đủ các số, không trùng nhau.', game.n)}
          </p>
        </>
      )}
    </div>
  );
}
