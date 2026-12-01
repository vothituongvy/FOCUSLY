export {};

const params = new URLSearchParams(location.search);
const domain = params.get('d') ?? 'website này';
const strict = params.get('strict') === '1';
/** Focus Shield thường (nhắc nhở): có nút "Vẫn vào" */
const soft = !strict && params.get('soft') === '1';
const onBreak = params.get('break') === '1';
// u= luôn ở cuối và không mã hoá: lấy nguyên phần sau "u="
const rawU = location.search.indexOf('&u=') >= 0 ? location.search.slice(location.search.indexOf('&u=') + 3) : '';
const original = /^https?:\/\//.test(rawU) ? rawU : '';
const $ = (id: string) => document.getElementById(id) as HTMLElement;
$('domain').textContent = domain;
if (strict) {
  $('title').textContent = 'Phiên nghiêm ngặt đang bật';
  $('reason').textContent = 'Chỉ FOCUSLY và các trang bạn cho phép mới mở được cho tới khi hết phiên.';
} else if (onBreak) {
  document.body.classList.add('on-break');
  $('title').textContent = 'Đang trong giờ nghỉ';
  $('state').textContent = 'nằm trong danh sách gây phân tâm.';
  $('reason').textContent = 'Giờ nghỉ bạn vẫn có thể vào, nhưng nhớ quay lại khi hết giờ nghỉ nhé.';
  $('hint').textContent = 'Lần mở trong giờ nghỉ không tính là phân tâm.';
} else if (soft) {
  $('title').textContent = 'Khoan đã – bạn đang học';
  $('state').textContent = 'nằm trong danh sách gây phân tâm.';
  $('reason').textContent = 'Bạn vẫn có thể vào, nhưng lần này sẽ được ghi là một lần phân tâm.';
  $('hint').textContent = 'Hít thở vài nhịp rồi quyết định nhé.';
}
// Ghi lại lần cố mở để FOCUSLY đưa vào Nhật ký phân tâm (giờ nghỉ & nhắc nhở thì chỉ ghi khi bấm "Vẫn vào")
if (!soft && !onBreak) void chrome.runtime.sendMessage({ type: 'RECORD_ATTEMPT', host: domain });

if ((soft || onBreak) && !strict) {
  const btn = document.getElementById('bypass') as HTMLButtonElement;
  btn.hidden = false;
  btn.textContent = onBreak ? 'Vào trong giờ nghỉ' : 'Vẫn vào trang này';
  btn.addEventListener('click', async () => {
    btn.disabled = true;
    const r = (await chrome.runtime.sendMessage({ type: 'BYPASS', host: domain }).catch(() => null)) as { ok?: boolean; minutes?: number } | null;
    if (!r?.ok) {
      btn.disabled = false;
      $('bypassNote').hidden = false;
      $('bypassNote').textContent = 'Không mở được lúc này – thử lại sau.';
      return;
    }
    location.replace(original || `https://${domain}/`);
  });
  $('bypassNote').hidden = false;
  $('bypassNote').textContent = onBreak ? 'Mở được trong 15 phút hoặc tới khi hết giờ nghỉ.' : 'Mở được trong 5 phút, sau đó trang nhắc sẽ hiện lại.';
}

chrome.runtime.sendMessage({ type: 'GET_STATE' }).then((s: { goal?: string; webUrl?: string; active?: boolean }) => {
  if (s?.goal) (document.getElementById('goal') as HTMLElement).textContent = `Mục tiêu: ${s.goal}`;
  const back = document.getElementById('back') as HTMLAnchorElement;
  back.href = `${(s?.webUrl || 'https://focusly-nu-sage.vercel.app').replace(/\/$/, '')}/focus`;
  if (s && !s.active) {
    (document.getElementById('hint') as HTMLElement).textContent = 'Phiên học đã kết thúc – bạn có thể mở lại trang.';
    // Trang bị thay bằng trang chặn lúc bắt đầu phiên: cho mở lại đúng địa chỉ cũ
    if (original) {
      const btn = document.getElementById('bypass') as HTMLButtonElement;
      btn.hidden = false;
      btn.textContent = 'Mở lại trang';
      btn.onclick = () => location.replace(original);
    }
  }
});

let n = 4;
const breathe = document.getElementById('breathe') as HTMLElement;
setInterval(() => {
  n = n === 0 ? 4 : n - 1;
  breathe.textContent = n % 2 === 0 ? 'Hít vào…' : 'Thở ra…';
}, 4000);

// "Quay lại phiên học": về đúng tab FOCUSLY đang mở thay vì mở trang mới
(document.getElementById('back') as HTMLAnchorElement).addEventListener('click', (e) => {
  e.preventDefault();
  void chrome.runtime.sendMessage({ type: 'GO_FOCUS' }).catch(() => {
    location.href = (e.currentTarget as HTMLAnchorElement).href;
  });
});
