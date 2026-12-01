/**
 * Logic thuần (không giao diện) cho các trò chơi mini – dùng chung y hệt cho web và app
 * (bản gốc: web/src/lib/minigames.ts, bản sao: mobile/src/minigames.ts – sửa một nơi thì chép sang nơi kia).
 */

export function shuffleArr<T>(a: T[]): T[] {
  const r = [...a];
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [r[i], r[j]] = [r[j], r[i]];
  }
  return r;
}

/* ======================= Sắp xếp màu (Ball sort) ======================= */
export const SORT_COLORS = ['#e5484d', '#3e8ef7', '#30a46c', '#f5a524', '#8e4ec6', '#ff7ab6', '#12a594', '#7c5f46'];
export const TUBE_CAP = 4;
export type Tubes = number[][]; // mỗi ống: mảng màu từ đáy lên đỉnh

/** Ván chắc chắn giải được: đi ngược từ trạng thái đã xếp xong bằng các nước hợp lệ */
export function newSort(colors: number): Tubes {
  for (let attempt = 0; attempt < 20; attempt++) {
    const t: Tubes = Array.from({ length: colors }, (_, c) => Array(TUBE_CAP).fill(c));
    t.push([], []);
    for (let k = 0; k < 400 * colors; k++) {
      const a = Math.floor(Math.random() * t.length);
      const b = Math.floor(Math.random() * t.length);
      if (a === b || !t[a].length || t[b].length >= TUBE_CAP) continue;
      const ball = t[a][t[a].length - 1];
      // nước ngược hợp lệ: sau khi rút, đỉnh ống a phải trống hoặc cùng màu (để đi xuôi lại được)
      const below = t[a][t[a].length - 2];
      if (below !== undefined && below !== ball) continue;
      t[b].push(t[a].pop()!);
    }
    if (!sortSolved(t)) return t;
  }
  return newSort(colors);
}
export function canPour(t: Tubes, from: number, to: number) {
  if (from === to || !t[from].length || t[to].length >= TUBE_CAP) return false;
  const top = t[to][t[to].length - 1];
  return top === undefined || top === t[from][t[from].length - 1];
}
/** Đổ 1 viên trên cùng */
export function pour(t: Tubes, from: number, to: number): Tubes {
  const n = t.map((x) => [...x]);
  n[to].push(n[from].pop()!);
  return n;
}
export const sortSolved = (t: Tubes) => t.every((x) => x.length === 0 || (x.length === TUBE_CAP && x.every((c) => c === x[0])));

/* ======================= 2048 ======================= */
export type Grid = number[]; // 16 ô, 0 = trống
export function spawn(g: Grid): Grid {
  const empty = g.map((v, i) => (v ? -1 : i)).filter((i) => i >= 0);
  if (!empty.length) return g;
  const n = [...g];
  n[empty[Math.floor(Math.random() * empty.length)]] = Math.random() < 0.9 ? 2 : 4;
  return n;
}
export const new2048 = (): Grid => spawn(spawn(Array(16).fill(0)));
/** dir: 0 trái, 1 phải, 2 lên, 3 xuống. Trả về lưới mới, điểm cộng thêm, có thay đổi không */
export function slide(g: Grid, dir: 0 | 1 | 2 | 3) {
  const n = Array(16).fill(0) as Grid;
  let gained = 0;
  for (let k = 0; k < 4; k++) {
    const idx = [0, 1, 2, 3].map((j) => (dir < 2 ? k * 4 + j : j * 4 + k));
    if (dir === 1 || dir === 3) idx.reverse();
    const vals = idx.map((i) => g[i]).filter(Boolean);
    const out: number[] = [];
    for (let j = 0; j < vals.length; j++) {
      if (vals[j] === vals[j + 1]) {
        out.push(vals[j] * 2);
        gained += vals[j] * 2;
        j++;
      } else out.push(vals[j]);
    }
    idx.forEach((i, j) => (n[i] = out[j] ?? 0));
  }
  const moved = n.some((v, i) => v !== g[i]);
  return { grid: n, gained, moved };
}
export const canMove2048 = (g: Grid) => ([0, 1, 2, 3] as const).some((d) => slide(g, d).moved);

/* ======================= Mini Sudoku (4x4, 6x6) ======================= */
export interface Sudoku {
  n: number; // 4 hoặc 6
  br: number; // số hàng của một khối (4x4: 2, 6x6: 2)
  bc: number; // số cột của một khối (4x4: 2, 6x6: 3)
  puzzle: number[]; // 0 = trống
  solution: number[];
}
function solveCount(b: number[], n: number, br: number, bc: number, limit = 2): number {
  const i = b.indexOf(0);
  if (i < 0) return 1;
  const r = Math.floor(i / n);
  const c = i % n;
  let count = 0;
  for (let v = 1; v <= n && count < limit; v++) {
    if (!fits(b, n, br, bc, r, c, v)) continue;
    b[i] = v;
    count += solveCount(b, n, br, bc, limit - count);
    b[i] = 0;
  }
  return count;
}
function fits(b: number[], n: number, br: number, bc: number, r: number, c: number, v: number) {
  for (let k = 0; k < n; k++) if (b[r * n + k] === v || b[k * n + c] === v) return false;
  const r0 = Math.floor(r / br) * br;
  const c0 = Math.floor(c / bc) * bc;
  for (let y = r0; y < r0 + br; y++) for (let x = c0; x < c0 + bc; x++) if (b[y * n + x] === v) return false;
  return true;
}
/** level: 'easy' (4x4) | 'hard' (6x6) */
export function newSudoku(level: 'easy' | 'hard'): Sudoku {
  const n = level === 'easy' ? 4 : 6;
  const br = 2;
  const bc = n / 2;
  // lưới gốc hợp lệ theo công thức dịch vòng, rồi xáo hàng trong dải, cột trong cột khối, đổi số
  const base = (r: number, c: number) => ((bc * (r % br) + Math.floor(r / br) + c) % n) + 1;
  const bands = shuffleArr([...Array(n / br).keys()]);
  const rows = bands.flatMap((b) => shuffleArr([...Array(br).keys()]).map((x) => b * br + x));
  const stacks = shuffleArr([...Array(n / bc).keys()]);
  const cols = stacks.flatMap((s) => shuffleArr([...Array(bc).keys()]).map((x) => s * bc + x));
  const digits = shuffleArr([...Array(n).keys()].map((x) => x + 1));
  const solution = rows.flatMap((r) => cols.map((c) => digits[base(r, c) - 1]));
  // bỏ bớt số mà vẫn chỉ có một lời giải
  const puzzle = [...solution];
  const target = level === 'easy' ? 9 : 20;
  let removed = 0;
  for (const i of shuffleArr([...Array(n * n).keys()])) {
    if (removed >= target) break;
    const keep = puzzle[i];
    puzzle[i] = 0;
    if (solveCount([...puzzle], n, br, bc) === 1) removed++;
    else puzzle[i] = keep;
  }
  return { n, br, bc, puzzle, solution };
}
/** các ô đang trùng số với ô khác cùng hàng / cột / khối */
export function conflicts(b: number[], s: Pick<Sudoku, 'n' | 'br' | 'bc'>): Set<number> {
  const bad = new Set<number>();
  const { n, br, bc } = s;
  for (let i = 0; i < n * n; i++) {
    if (!b[i]) continue;
    const r = Math.floor(i / n);
    const c = i % n;
    for (let j = 0; j < n * n; j++) {
      if (i === j || b[j] !== b[i]) continue;
      const r2 = Math.floor(j / n);
      const c2 = j % n;
      if (r === r2 || c === c2 || (Math.floor(r / br) === Math.floor(r2 / br) && Math.floor(c / bc) === Math.floor(c2 / bc))) bad.add(i);
    }
  }
  return bad;
}

/* ======================= Ghi nhớ hình ảnh ======================= */
export const PICTURES = ['🍎', '🐱', '🚀', '🌈', '🎸', '⚽', '🐢', '🍩', '🌵', '🦊', '🎈', '🍉', '🐳', '🌻', '🍓', '🦄'];
export const newPictureDeck = (pairs = 8) => shuffleArr(shuffleArr(PICTURES).slice(0, pairs).flatMap((p, k) => [{ key: `${k}a`, pic: p }, { key: `${k}b`, pic: p }]));

/* ======================= Hít thở ======================= */
export const BREATH_PATTERNS = {
  calm: { name: 'Thư giãn 4-6', steps: [['in', 4], ['out', 6]] },
  box: { name: 'Hộp 4-4-4-4', steps: [['in', 4], ['hold', 4], ['out', 4], ['hold2', 4]] },
  sleep: { name: '4-7-8 dễ ngủ', steps: [['in', 4], ['hold', 7], ['out', 8]] },
} as const;
export type BreathPattern = keyof typeof BREATH_PATTERNS;
