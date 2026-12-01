/**
 * Trò chơi mini ôn bài – dùng chính flashcard của người học (thiếu thẻ thì dùng bộ mẫu).
 */
export interface GameCard {
  id: string;
  front: string;
  back: string;
}

/** Bộ mẫu khi người học chưa có đủ thẻ */
export const SAMPLE: GameCard[] = [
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

export function shuffle<T>(a: T[]): T[] {
  const r = [...a];
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [r[i], r[j]] = [r[j], r[i]];
  }
  return r;
}

/** Thẻ dùng được cho trò chơi: mặt trước/sau ngắn, không trùng */
export function playable(cards: GameCard[]) {
  const seen = new Set<string>();
  return cards.filter((c) => {
    const f = c.front.trim();
    const b = c.back.trim();
    if (!f || !b || f.length > 80 || b.length > 80 || seen.has(f.toLowerCase())) return false;
    seen.add(f.toLowerCase());
    return true;
  });
}

const KEY = 'focusly_game_best';
export function getBest(game: string): number | null {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '{}')[game];
    return typeof v === 'number' ? v : null;
  } catch {
    return null;
  }
}
/** lowerIsBetter: thời gian (ghép cặp); ngược lại: điểm (đúng/sai) */
export function saveBest(game: string, value: number, lowerIsBetter: boolean) {
  const prev = getBest(game);
  const better = prev === null || (lowerIsBetter ? value < prev : value > prev);
  if (!better) return false;
  try {
    const all = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    all[game] = value;
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    /* chế độ riêng tư */
  }
  return true;
}

/** So đáp án gõ tay: bỏ dấu, hoa/thường, dấu câu; sai 1 ký tự (từ dài) vẫn tính "gần đúng" */
export const foldAnswer = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

export function editDistance(a: string, b: string) {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++) dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return dp[a.length][b.length];
}

/** 'exact' | 'close' (sai chính tả nhẹ / thiếu dấu) | 'wrong' */
export function judge(typed: string, answer: string): 'exact' | 'close' | 'wrong' {
  if (typed.trim().toLowerCase() === answer.trim().toLowerCase()) return 'exact';
  const a = foldAnswer(typed);
  const b = foldAnswer(answer);
  if (!a) return 'wrong';
  if (a === b) return 'close';
  // đáp án có nhiều cách ghi "a / b", "a, b", "a; b"
  if (answer.split(/[\/;,]| hoặc | or /).some((x) => foldAnswer(x) === a)) return 'close';
  if (b.length >= 5 && editDistance(a, b) <= (b.length >= 10 ? 2 : 1)) return 'close';
  return 'wrong';
}

/** 1 đáp án đúng + 3 đáp án nhiễu từ thẻ khác */
export function options(card: GameCard, pool: GameCard[]) {
  const others = shuffle(pool.filter((c) => c.id !== card.id && foldAnswer(c.back) !== foldAnswer(card.back))).slice(0, 3);
  return shuffle([card.back, ...others.map((o) => o.back)]);
}
