/**
 * Rời MÀN TẬP TRUNG sang tab khác trong app (khác với rời hẳn app).
 * Tabs ghi lại lúc rời, màn tập trung đọc khi quay lại để tính là một lần "rời phiên".
 */
let leftAt: number | null = null;
export const markLeftFocus = () => {
  leftAt = Date.now();
};
export function takeLeftFocus(): number | null {
  const t = leftAt;
  leftAt = null;
  return t;
}
