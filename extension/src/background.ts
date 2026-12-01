/**
 * FOCUSLY Focus Shield – service worker (Manifest V3)
 *
 * Hai mức bảo vệ:
 *  - Thường (nhắc nhở): mở trang trong Block List sẽ hiện trang nhắc; vẫn vào được nếu bấm
 *    "Vẫn vào" (ghi vào Nhật ký phân tâm). Giờ nghỉ: bấm "Vào trong giờ nghỉ" (không tính phân tâm).
 *  - NGHIÊM NGẶT: chặn MỌI website trừ FOCUSLY và Allow List, đồng thời KHOÁ TAB:
 *    chuyển sang tab khác sẽ bị kéo về tab học. Mỗi lần cố thoát được ghi lại
 *    để FOCUSLY đưa vào Nhật ký phân tâm.
 *
 * Nguồn trạng thái:
 *  1. Web FOCUSLY gửi SHIELD_ON / SHIELD_OFF (tức thì, biết tab đang học)
 *  2. Poll /api/shield/state mỗi phút bằng extension token (phiên bắt đầu trên Mobile, Focus Schedule)
 *  3. Chặn thủ công từ popup
 */
export {};

interface SourceState {
  active: boolean;
  strict: boolean;
  blockList: string[];
  allowList: string[];
  goal: string;
  sessionId: string;
  /** Phiên đang trong giờ nghỉ */
  onBreak?: boolean;
  at: number;
}

interface Attempt {
  host: string;
  kind: 'site' | 'tab' | 'bypass';
  at: number;
}

interface Stored {
  apiUrl?: string;
  webUrl?: string;
  token?: string;
  web?: SourceState;
  remote?: SourceState;
  manual?: { until: number; blockList: string[] };
  focusTabId?: number;
  attempts?: Attempt[];
  lastError?: string;
  lastPollAt?: number;
  /** Trang Block List được mở tạm (bấm "Vẫn vào"): host -> hết hạn lúc */
  bypass?: Record<string, number>;
}

const DEFAULT_BLOCK = ['facebook.com', 'youtube.com', 'tiktok.com', 'instagram.com'];
/** Web FOCUSLY khi extension chưa biết địa chỉ (chưa kết nối từ web) */
const DEFAULT_WEB = 'https://focusly-nu-sage.vercel.app';
const ALWAYS_ALLOWED = ['localhost', '127.0.0.1', 'accounts.google.com'];
const POLL_ALARM = 'focusly-poll';
const MANUAL_ALARM = 'focusly-manual-end';
const STRICT_RULE_ID = 9000;
const BYPASS_ALARM = 'focusly-bypass-end';
/** Bấm "Vẫn vào" khi đang học: mở được trang đó trong 5 phút; giờ nghỉ: 15 phút */
const BYPASS_FOCUS_MIN = 5;
const BYPASS_BREAK_MIN = 15;

const load = () => chrome.storage.local.get(null) as Promise<Stored>;
const save = (patch: Partial<Stored>) => chrome.storage.local.set(patch);

const hostOf = (url?: string) => {
  try {
    return new URL(url ?? '').hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
};

function effective(s: Stored) {
  const sources = [s.web, s.remote].filter(Boolean) as SourceState[];
  const latest = sources.sort((a, b) => b.at - a.at)[0];
  const manualOn = Boolean(s.manual && s.manual.until > Date.now());
  const domains = new Set<string>();
  if (latest?.active) latest.blockList.forEach((d) => domains.add(d));
  if (manualOn) s.manual!.blockList.forEach((d) => domains.add(d));
  const strict = Boolean(latest?.active && latest.strict);
  const webHost = hostOf(s.webUrl);
  return {
    active: Boolean(latest?.active) || manualOn,
    sessionActive: Boolean(latest?.active),
    strict,
    manualOn,
    manualUntil: s.manual?.until ?? 0,
    domains: [...domains],
    allowed: [...new Set([...(latest?.allowList ?? []), ...ALWAYS_ALLOWED, ...(webHost ? [webHost] : []), ...(s.apiUrl ? [hostOf(s.apiUrl)] : [])])].filter(Boolean),
    goal: latest?.active ? latest.goal : manualOn ? 'Chặn thủ công' : '',
    onBreak: Boolean(latest?.active && latest.onBreak),
    sessionId: latest?.sessionId ?? '',
  };
}

const isAllowed = (host: string, allowed: string[]) => allowed.some((a) => host === a || host.endsWith(`.${a}`));

/** Cập nhật luật declarativeNetRequest */
async function apply(): Promise<void> {
  const s = await load();
  const eff = effective(s);
  const existing = await chrome.declarativeNetRequest.getDynamicRules();
  const addRules: chrome.declarativeNetRequest.Rule[] = [];

  if (eff.strict) {
    // Chặn mọi trang http(s) trừ danh sách cho phép
    addRules.push({
      id: STRICT_RULE_ID,
      priority: 1,
      action: {
        type: chrome.declarativeNetRequest.RuleActionType.REDIRECT,
        redirect: { regexSubstitution: `${chrome.runtime.getURL('blocked.html')}?strict=1&d=\\1` },
      },
      condition: {
        regexFilter: '^https?://(?:www\\.)?([^/:?#]+)',
        resourceTypes: [chrome.declarativeNetRequest.ResourceType.MAIN_FRAME],
        excludedRequestDomains: eff.allowed,
      },
    });
  } else if (eff.active) {
    // Nhắc nhở: chuyển sang trang nhắc (có nút "Vẫn vào"); trang vừa được mở tạm thì bỏ qua
    const now = Date.now();
    const bypass = s.bypass ?? {};
    const flags = `${eff.sessionActive ? '&soft=1' : ''}${eff.onBreak ? '&break=1' : ''}`; // chặn thủ công từ popup: chặn cứng
    eff.domains
      .filter((domain) => !((bypass[domain] ?? 0) > now))
      .forEach((domain, i) =>
        addRules.push({
          id: i + 1,
          priority: 1,
          action: {
            type: chrome.declarativeNetRequest.RuleActionType.REDIRECT,
            // u= để cuối: giữ nguyên địa chỉ gốc để "Vẫn vào" mở lại đúng trang
            redirect: { regexSubstitution: `${chrome.runtime.getURL('blocked.html')}?d=${encodeURIComponent(domain)}${flags}&u=\\0` },
          },
          condition: { regexFilter: '^https?://.*', requestDomains: [domain], resourceTypes: [chrome.declarativeNetRequest.ResourceType.MAIN_FRAME] },
        }),
      );
  }

  await chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds: existing.map((r) => r.id), addRules });
  const wasStrict = existing.some((r) => r.id === STRICT_RULE_ID);
  if (eff.strict && !wasStrict) await sweepTabs();
  await chrome.action.setBadgeText({ text: eff.strict ? 'LOCK' : eff.active ? 'ON' : '' });
  await chrome.action.setBadgeBackgroundColor({ color: eff.strict ? '#b8402f' : '#16203a' });
}

async function recordAttempt(host: string, kind: Attempt['kind']) {
  const s = await load();
  const list = s.attempts ?? [];
  const last = list[list.length - 1];
  // gộp các lần liên tiếp cùng trang trong 15 giây
  if (last && last.host === host && Date.now() - last.at < 15_000) return;
  await save({ attempts: [...list, { host, kind, at: Date.now() }].slice(-200) });
}

/* ---------- KHOÁ TAB trong phiên nghiêm ngặt ---------- */
const blockedUrl = (host: string, original?: string) =>
  `${chrome.runtime.getURL('blocked.html')}?strict=1&d=${encodeURIComponent(host || 'tab')}${original && /^https?:/.test(original) ? `&u=${original}` : ''}`;
/** Tab có được mở trong phiên nghiêm ngặt không (FOCUSLY, Trang được phép, trang chặn của extension) */
function tabAllowed(tab: chrome.tabs.Tab, allowed: string[]) {
  const url = tab.url || tab.pendingUrl || '';
  if (url.startsWith(chrome.runtime.getURL(''))) return true;
  if (!/^https?:/.test(url)) return false; // tab mới, chrome://… cũng không được dùng
  const host = hostOf(url);
  return Boolean(host) && isAllowed(host, allowed);
}

let pulling = false;
/** Người dùng vừa sang tab `tab` (đổi tab hoặc đổi cửa sổ Chrome): không được phép thì kéo về tab học */
async function guardTab(tab: chrome.tabs.Tab | undefined) {
  if (pulling || !tab?.id) return;
  const s = await load();
  const eff = effective(s);
  if (!eff.strict || tab.id === s.focusTabId || tabAllowed(tab, eff.allowed)) return;
  const url = tab.url || tab.pendingUrl || '';
  const host = hostOf(url);
  pulling = true;
  try {
    // Trang đã mở từ trước khi bắt đầu phiên: thay bằng trang chặn (luật chặn chỉ áp dụng cho lần tải mới)
    if (/^https?:/.test(url)) await chrome.tabs.update(tab.id, { url: blockedUrl(host, url) }).catch(() => undefined);
    let back: chrome.tabs.Tab | undefined;
    if (s.focusTabId !== undefined) back = await chrome.tabs.update(s.focusTabId, { active: true }).catch(() => undefined);
    if (!back) {
      // chưa biết tab học (vd. phiên bắt đầu trên điện thoại): tìm tab FOCUSLY đang mở
      const web = hostOf(s.webUrl || DEFAULT_WEB);
      const all = await chrome.tabs.query({});
      const found = all.find((t) => t.id !== tab.id && hostOf(t.url) === web);
      if (found?.id !== undefined) {
        back = await chrome.tabs.update(found.id, { active: true }).catch(() => undefined);
        if (back) await save({ focusTabId: found.id });
      }
    }
    if (back?.windowId !== undefined) await chrome.windows.update(back.windowId, { focused: true }).catch(() => undefined);
    await recordAttempt(host || 'tab mới', 'tab');
  } finally {
    setTimeout(() => (pulling = false), 300);
  }
}

chrome.tabs.onActivated.addListener(({ tabId }) => {
  void chrome.tabs.get(tabId).then(guardTab, () => undefined);
});
// Chuyển sang cửa sổ Chrome khác (không làm đổi tab đang chọn nên onActivated không chạy)
chrome.windows.onFocusChanged.addListener((windowId) => {
  if (windowId === chrome.windows.WINDOW_ID_NONE) return; // sang ứng dụng khác: web tự xử lý
  void chrome.tabs.query({ active: true, windowId }).then(([tab]) => guardTab(tab), () => undefined);
});
// Tab đang mở chuyển sang trang không được phép bằng điều hướng nội trang (SPA, không qua luật chặn)
chrome.tabs.onUpdated.addListener((_id, info, tab) => {
  if (info.url && tab.active) void guardTab(tab);
});

/** Vừa bật phiên nghiêm ngặt: các tab đang mở sẵn (vd. github, youtube) bị thay bằng trang chặn */
async function sweepTabs() {
  const s = await load();
  const eff = effective(s);
  if (!eff.strict) return;
  const tabs = await chrome.tabs.query({});
  for (const tab of tabs) {
    if (!tab.id || tab.id === s.focusTabId || tabAllowed(tab, eff.allowed)) continue;
    const url = tab.url || '';
    if (/^https?:/.test(url)) await chrome.tabs.update(tab.id, { url: blockedUrl(hostOf(url), url) }).catch(() => undefined);
  }
}

chrome.tabs.onRemoved.addListener(async (tabId) => {
  const s = await load();
  if (s.focusTabId === tabId) await chrome.storage.local.remove('focusTabId');
});

/* ---------- Đồng bộ với máy chủ ---------- */
async function poll(): Promise<void> {
  const s = await load();
  if (!s.apiUrl || !s.token) return;
  try {
    const res = await fetch(`${s.apiUrl.replace(/\/$/, '')}/api/shield/state`, { headers: { Authorization: `Bearer ${s.token}` } });
    if (res.status === 401) {
      await save({ lastError: 'Token hết hạn – hãy kết nối lại từ trang Cài đặt FOCUSLY', lastPollAt: Date.now() });
      return;
    }
    const data = await res.json();
    await save({
      remote: {
        active: Boolean(data.active),
        strict: Boolean(data.strict),
        blockList: data.blockList ?? [],
        allowList: data.allowList ?? [],
        goal: data.session?.goal ?? (data.reason === 'schedule' ? 'Khung giờ tập trung' : ''),
        sessionId: data.session?.id ?? '',
        onBreak: data.session?.status === 'on_break',
        at: Date.now(),
      },
      lastError: '',
      lastPollAt: Date.now(),
    });
    await apply();
  } catch {
    await save({ lastError: 'Không kết nối được máy chủ', lastPollAt: Date.now() });
  }
}

chrome.runtime.onInstalled.addListener(() => {
  void chrome.alarms.create(POLL_ALARM, { periodInMinutes: 1 });
  void apply();
});
chrome.runtime.onStartup.addListener(() => {
  void chrome.alarms.create(POLL_ALARM, { periodInMinutes: 1 });
  void poll();
});
chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === POLL_ALARM) void poll();
  if (alarm.name === MANUAL_ALARM) void apply();
  if (alarm.name === BYPASS_ALARM) void apply();
});

type Msg =
  | { type: 'PING' }
  | { type: 'CONNECT'; apiUrl: string; token: string }
  | { type: 'SHIELD_ON'; blockList: string[]; allowList?: string[]; strict?: boolean; goal?: string; sessionId?: string; onBreak?: boolean }
  | { type: 'SHIELD_OFF' }
  | { type: 'GET_STATE' }
  | { type: 'GET_ATTEMPTS' }
  | { type: 'RECORD_ATTEMPT'; host: string }
  | { type: 'MANUAL_START'; minutes: number }
  | { type: 'MANUAL_STOP' }
  | { type: 'DISCONNECT' }
  | { type: 'POLL' }
  | { type: 'GO_FOCUS' }
  | { type: 'BYPASS'; host: string }
  | { type: 'ACTIVE_CONTEXT' }
  | { type: 'SHIELD_BREAK'; onBreak: boolean };

async function handle(msg: Msg, sender?: chrome.runtime.MessageSender): Promise<unknown> {
  const senderOrigin = sender?.origin;
  switch (msg.type) {
    case 'PING':
      return { ok: true, version: chrome.runtime.getManifest().version, strictSupport: true };
    case 'CONNECT':
      await save({ apiUrl: msg.apiUrl, token: msg.token, webUrl: senderOrigin, lastError: '' });
      await poll();
      return { ok: true };
    case 'SHIELD_ON': {
      const prev = await load();
      // hết giờ nghỉ: các trang mở tạm trong giờ nghỉ bị chặn lại ngay
      if (prev.web?.onBreak && !msg.onBreak) await save({ bypass: {} });
      await save({
        web: {
          active: true,
          strict: Boolean(msg.strict),
          blockList: msg.blockList ?? [],
          allowList: msg.allowList ?? [],
          goal: msg.goal ?? '',
          sessionId: msg.sessionId ?? '',
          onBreak: Boolean(msg.onBreak),
          at: Date.now(),
        },
        ...(senderOrigin ? { webUrl: senderOrigin } : {}),
        ...(sender?.tab?.id !== undefined ? { focusTabId: sender.tab.id } : {}),
      });
      await apply();
      return { ok: true, strict: Boolean(msg.strict) };
    }
    case 'SHIELD_BREAK': {
      // Web báo vào / hết giờ nghỉ (tức thì, không chờ poll)
      const s = await load();
      if (s.web?.active) await save({ web: { ...s.web, onBreak: Boolean(msg.onBreak), at: Date.now() } });
      if (!msg.onBreak) await save({ bypass: {} }); // hết nghỉ: các trang mở tạm trong giờ nghỉ bị chặn lại
      await apply();
      return { ok: true };
    }
    case 'ACTIVE_CONTEXT': {
      // Web hỏi: người dùng đang ở đâu khi rời tab FOCUSLY? (để không tính là rời phiên khi đang xem Trang được phép)
      const s = await load();
      const eff = effective(s);
      const win = await chrome.windows.getLastFocused({ populate: true }).catch(() => undefined);
      const tab = win?.tabs?.find((t) => t.active);
      const url = tab?.url || tab?.pendingUrl || '';
      const host = hostOf(url);
      const inAllowList = Boolean(host) && /^https?:/.test(url) && isAllowed(host, eff.allowed);
      return { ok: true, chromeFocused: Boolean(win?.focused), host, allowed: inAllowList, blocked: url.startsWith(chrome.runtime.getURL('')) };
    }
    case 'BYPASS': {
      // Trang nhắc: "Vẫn vào" (đang học, ghi phân tâm) / "Vào trong giờ nghỉ"
      const s = await load();
      const eff = effective(s);
      if (eff.strict) return { ok: false, error: 'strict' }; // nghiêm ngặt: không có nút này
      const host = String(msg.host || '').toLowerCase();
      if (!host) return { ok: false };
      const minutes = eff.onBreak ? BYPASS_BREAK_MIN : BYPASS_FOCUS_MIN;
      const until = Date.now() + minutes * 60_000;
      await save({ bypass: { ...(s.bypass ?? {}), [host]: until } });
      if (!eff.onBreak) await recordAttempt(host, 'bypass');
      await chrome.alarms.create(BYPASS_ALARM, { when: until + 500 });
      await apply();
      return { ok: true, minutes };
    }
    case 'SHIELD_OFF':
      await save({ web: { active: false, strict: false, blockList: [], allowList: [], goal: '', sessionId: '', at: Date.now() } });
      await chrome.storage.local.remove(['focusTabId', 'bypass']);
      await apply();
      return { ok: true };
    case 'GO_FOCUS': {
      // Nút "Quay lại phiên học" ở trang bị chặn: chuyển về tab FOCUSLY đang mở (không mở trang mới),
      // không có thì mở trang Tập trung trên web thật (trước đây rơi vào localhost -> lỗi không vào được).
      const s = await load();
      const web = (s.webUrl || DEFAULT_WEB).replace(/\/$/, '');
      const blockedTab = sender?.tab?.id;
      let target: chrome.tabs.Tab | undefined;
      if (s.focusTabId !== undefined) target = await chrome.tabs.get(s.focusTabId).catch(() => undefined);
      if (!target) {
        const host = hostOf(web);
        const all = await chrome.tabs.query({});
        target = all.find((t) => t.id !== blockedTab && t.url && hostOf(t.url) === host);
      }
      if (target?.id !== undefined) {
        await chrome.tabs.update(target.id, { active: true });
        if (target.windowId !== undefined) await chrome.windows.update(target.windowId, { focused: true });
        if (blockedTab !== undefined && blockedTab !== target.id) await chrome.tabs.remove(blockedTab).catch(() => undefined);
      } else if (blockedTab !== undefined) {
        await chrome.tabs.update(blockedTab, { url: `${web}/focus` });
      } else {
        await chrome.tabs.create({ url: `${web}/focus` });
      }
      return { ok: true };
    }
    case 'GET_STATE': {
      const s = await load();
      return { ...effective(s), connected: Boolean(s.token), apiUrl: s.apiUrl, webUrl: s.webUrl, lastError: s.lastError, lastPollAt: s.lastPollAt, attempts: (s.attempts ?? []).length };
    }
    case 'GET_ATTEMPTS': {
      // Web lấy các lần cố thoát để ghi vào Nhật ký phân tâm, rồi xoá
      const s = await load();
      await save({ attempts: [] });
      return { ok: true, attempts: s.attempts ?? [] };
    }
    case 'RECORD_ATTEMPT': {
      const s = await load();
      const eff = effective(s);
      if (eff.active && !eff.onBreak) await recordAttempt(msg.host, 'site');
      return { ok: true };
    }
    case 'MANUAL_START': {
      const s = await load();
      const blockList = s.remote?.blockList?.length ? s.remote.blockList : s.web?.blockList?.length ? s.web.blockList : DEFAULT_BLOCK;
      const until = Date.now() + msg.minutes * 60_000;
      await save({ manual: { until, blockList } });
      await chrome.alarms.create(MANUAL_ALARM, { when: until + 500 });
      await apply();
      return { ok: true };
    }
    case 'MANUAL_STOP':
      await chrome.storage.local.remove('manual');
      await apply();
      return { ok: true };
    case 'DISCONNECT':
      await chrome.storage.local.remove(['token', 'apiUrl', 'remote']);
      await apply();
      return { ok: true };
    case 'POLL':
      await poll();
      return { ok: true };
    default:
      return { ok: false, error: 'unknown message' };
  }
}

chrome.runtime.onMessageExternal.addListener((msg: Msg, sender, sendResponse) => {
  handle(msg, sender).then(sendResponse, (e) => sendResponse({ ok: false, error: String(e) }));
  return true;
});

chrome.runtime.onMessage.addListener((msg: Msg, sender, sendResponse) => {
  // Tin nhắn nội bộ (popup, trang chặn) không được đặt tab học
  handle(msg.type === 'SHIELD_ON' ? { ...msg } : msg, msg.type === 'SHIELD_ON' ? undefined : sender).then(sendResponse, (e) => sendResponse({ ok: false, error: String(e) }));
  return true;
});
