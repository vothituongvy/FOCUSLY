'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { errorMessage, post } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useLearning } from '@/lib/learning';
import { useNow } from '@/lib/hooks';
import { fmtClock, fmtDuration } from '@/lib/format';
import { extensionActiveContext, extensionAttempts, extensionShieldOff, isExtensionInstalled } from '@/lib/extension';
import type { FocusSession, Segment } from '@/lib/types';
import { DistractionModal } from '../DistractionModal';
import { QuickReset } from '../QuickReset';
import { Modal } from '../ui';
import { Icon } from '@/components/Icon';
import { TranslatePanel } from '@/components/TranslatePanel';
import { tr } from '@/lib/i18n';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { NAV_GROUPS } from '@/lib/nav';
import { uiAlert, uiConfirm } from '@/lib/dialog';

const LEFT_KEY = 'focusly_left_focus';

function beep() {
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    [0, 0.25, 0.5].forEach((t) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = 880;
      g.gain.setValueAtTime(0.15, ctx.currentTime + t);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + t + 0.2);
      o.connect(g).connect(ctx.destination);
      o.start(ctx.currentTime + t);
      o.stop(ctx.currentTime + t + 0.2);
    });
  } catch {
    /* ignore */
  }
}

function notify(title: string, body: string) {
  if ('Notification' in window && Notification.permission === 'granted') {
    try {
      new Notification(title, { body, tag: 'focusly' });
    } catch {
      /* ignore */
    }
  }
}

const segSeconds = (s: Segment, now: number) => Math.max(0, ((s.endedAt ? +new Date(s.endedAt) : now) - +new Date(s.startedAt)) / 1000);

export function FocusRunning({
  session,
  offsetMs,
  onChange,
  onEnded,
}: {
  session: FocusSession;
  offsetMs: number;
  onChange: (s: FocusSession) => void;
  onEnded: (s: FocusSession) => void;
}) {
  const user = useAuth((s) => s.user);
  const subject = useLearning((s) => s.subjects.find((x) => x.id === (typeof session.subject === 'string' ? session.subject : null)));
  const nowLocal = useNow(500);
  const now = nowLocal + offsetMs;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [showDistraction, setShowDistraction] = useState(false);
  const [endAt, setEndAt] = useState<Date | null>(null);
  const [leaveBanner, setLeaveBanner] = useState<number | null>(null);
  const [escapes, setEscapes] = useState(0);
  const [showTranslate, setShowTranslate] = useState(false);
  const [extOk, setExtOk] = useState<boolean | null>(null);
  /** Phiên nghiêm ngặt: màn chắn khi quay lại sau khi rời FOCUSLY / thoát toàn màn hình */
  const [guard, setGuard] = useState<null | { kind: 'leave' | 'fullscreen' | 'break_leave'; seconds?: number }>(null);
  /** Focus Shield thường: vừa thoát toàn màn hình */
  const [fsNotice, setFsNotice] = useState(false);
  const selfFsToggle = useRef(false);
  const wasFullscreen = useRef(false);
  /** Phiên này đã học ở chế độ toàn màn hình (để "Học tiếp" đưa về lại toàn màn hình) */
  const usedFullscreen = useRef(false);
  const strict = Boolean(session.strict);
  const [breakOver, setBreakOver] = useState(false);
  const [recover, setRecover] = useState<{ distractionId?: string; trigger: 'manual' | 'distraction' | 'app_leave' } | null>(null);
  const autoRef = useRef<string>('');
  const leftAt = useRef<number | null>(null);
  const reminderTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const focusMode = session.shieldEnabled && (user?.shield.hideDistractions ?? true);
  const router = useRouter();
  const [navOpen, setNavOpen] = useState(false);
  const sessionRef = useRef(session);
  sessionRef.current = session;
  // Nghiêm ngặt: đang học thì không rời màn tập trung; giờ nghỉ được xem trang khác (cần xác nhận)
  const canLeavePage = session.shieldEnabled && (!strict || session.status === 'on_break');

  /* ---------- Chuyển sang trang khác trong FOCUSLY khi đang có Focus Shield ---------- */
  useEffect(() => {
    if (!session.shieldEnabled) return;
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
      const a = (e.target as HTMLElement | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
      if (!a || a.target === '_blank') return;
      const url = new URL(a.href, window.location.href);
      if (url.origin !== window.location.origin || url.pathname.startsWith('/focus')) return;
      e.preventDefault();
      e.stopPropagation();
      setNavOpen(false);
      const s = sessionRef.current;
      void (async () => {
        if (s.strict && s.status !== 'on_break') {
          await uiAlert(tr('Phiên nghiêm ngặt đang chạy: chưa rời màn tập trung được. Tới giờ nghỉ bạn sẽ xem được các mục khác.'), { title: tr('Đang học') });
          return;
        }
        const onBreak = s.status === 'on_break';
        const ok = await uiConfirm(
          onBreak ? tr('Chuyển sang mục khác trong lúc nghỉ? Hết giờ nghỉ nhớ quay lại học nhé.') : tr('Rời màn tập trung sẽ được ghi là một lần rời phiên. Đồng hồ vẫn chạy. Vẫn chuyển?'),
          { title: onBreak ? tr('Đang trong giờ nghỉ') : tr('Bạn đang trong phiên tập trung'), okLabel: tr('Vẫn chuyển'), cancelLabel: onBreak ? tr('Ở lại') : tr('Ở lại học'), danger: false },
        );
        if (!ok) return;
        if (s.status === 'active') {
          try {
            sessionStorage.setItem(LEFT_KEY, JSON.stringify({ id: s.id, at: Date.now() }));
          } catch {
            /* chế độ riêng tư */
          }
        }
        router.push(url.pathname + url.search);
      })();
    };
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, [session.shieldEnabled, router]);

  /* ---------- Quay lại màn tập trung -> ghi một lần rời phiên ---------- */
  useEffect(() => {
    let left: { id: string; at: number } | null = null;
    try {
      left = JSON.parse(sessionStorage.getItem(LEFT_KEY) ?? 'null');
      sessionStorage.removeItem(LEFT_KEY);
    } catch {
      left = null;
    }
    if (!left || left.id !== session.id || session.status !== 'active') return;
    const seconds = Math.round((Date.now() - left.at) / 1000);
    if (seconds < 10) return;
    setLeaveBanner(seconds);
    post<{ session: FocusSession }>(`/sessions/${session.id}/app-leave`, {
      leftAt: new Date(left.at + offsetMs).toISOString(),
      returnedAt: new Date(Date.now() + offsetMs).toISOString(),
      device: 'web',
    })
      .then((r) => onChange(r.session))
      .catch(() => undefined);
  }, [session.id]); // eslint-disable-line react-hooks/exhaustive-deps

  /* ---------- Tính thời gian ---------- */
  const segs = session.segments;
  const focusTotal = segs.filter((s) => s.type === 'focus').reduce((a, s) => a + segSeconds(s, now), 0);
  const lastBreakIdx = segs.map((s) => s.type).lastIndexOf('break');
  const focusSinceBreak = segs
    .slice(lastBreakIdx + 1)
    .filter((s) => s.type === 'focus')
    .reduce((a, s) => a + segSeconds(s, now), 0);
  const current = segs[segs.length - 1];
  const p = session.pomodoro;
  const cycles = p.completedCycles ?? 0;
  const isLongBreak = cycles > 0 && cycles % p.cyclesBeforeLongBreak === 0;

  let target = 0;
  let elapsed = focusTotal;
  let phaseLabel = tr('Tập trung');
  if (session.mode === 'pomodoro') {
    if (session.status === 'on_break') {
      target = (isLongBreak ? p.longBreakMinutes : p.breakMinutes) * 60;
      elapsed = current && !current.endedAt ? segSeconds(current, now) : 0;
      phaseLabel = isLongBreak ? tr('Nghỉ dài') : tr('Nghỉ ngắn');
    } else {
      target = p.focusMinutes * 60;
      elapsed = focusSinceBreak;
      phaseLabel = `Pomodoro ${cycles + 1}`;
    }
  } else if (session.mode === 'custom') {
    if (session.status === 'on_break') {
      elapsed = current && !current.endedAt ? segSeconds(current, now) : 0;
      phaseLabel = tr('Đang nghỉ');
    } else {
      target = session.plannedMinutes * 60;
      phaseLabel = tr('Phiên tuỳ chỉnh');
    }
  } else if (session.status === 'on_break') {
    elapsed = current && !current.endedAt ? segSeconds(current, now) : 0;
    phaseLabel = tr('Đang nghỉ');
  }
  const remaining = target ? Math.max(0, target - elapsed) : elapsed;
  const ratio = target ? Math.min(1, elapsed / target) : (elapsed % 3600) / 3600;

  /* ---------- Hành động ---------- */
  const act = useCallback(
    async (action: 'pause' | 'resume' | 'break', at?: Date) => {
      setBusy(true);
      setError('');
      try {
        const { session: s } = await post<{ session: FocusSession }>(`/sessions/${session.id}/${action}`, at ? { at: at.toISOString() } : {});
        onChange(s);
        setBreakOver(false);
      } catch (e) {
        setError(errorMessage(e));
      } finally {
        setBusy(false);
      }
    },
    [session.id, onChange],
  );

  // Tự chuyển Pomodoro: hết giờ tập trung -> nghỉ; hết giờ nghỉ -> nhắc quay lại
  useEffect(() => {
    if (!target || remaining > 0) return;
    const key = `${session.status}-${segs.length}`;
    if (autoRef.current === key) return;
    autoRef.current = key;
    beep();
    if (session.mode === 'pomodoro' && session.status === 'active') {
      notify(tr('Hết giờ tập trung '), tr('Đến giờ nghỉ ngắn rồi!'));
      void act('break');
    } else if (session.status === 'on_break') {
      notify(tr('Hết giờ nghỉ'), tr('Quay lại mục tiêu: {0}', session.goal));
      setBreakOver(true);
    } else if (session.mode === 'custom' && session.status === 'active') {
      notify(tr('Hoàn thành thời lượng phiên '), tr('Ghi nhận kết quả phiên học nhé.'));
      setEndAt(new Date(now));
    }
  }, [remaining, target, session.status, session.mode, segs.length, act, session.goal, now]);

  // Heartbeat 30s: để server biết phiên vẫn đang mở (khôi phục khi đóng app/mất mạng)
  useEffect(() => {
    const id = setInterval(() => {
      post<{ session: FocusSession }>(`/sessions/${session.id}/heartbeat`)
        .then((r) => r.session.updatedAt !== session.updatedAt && onChange(r.session))
        .catch(() => undefined);
    }, 30_000);
    return () => clearInterval(id);
  }, [session.id, session.updatedAt, onChange]);

  // Focus Shield: phát hiện rời tab / chuyển sang ứng dụng khác.
  // Trình duyệt không cấm được việc chuyển ứng dụng – chỉ phát hiện được:
  //  - Nhắc nhở: thông báo nhắc quay lại + hỏi nguyên nhân khi quay lại (vẫn cho rời đi).
  //  - Nghiêm ngặt: rời FOCUSLY quá 2 giây là đồng hồ tự dừng (tính lùi về lúc rời đi),
  //    quay lại thì gặp màn chắn phải bấm "Học tiếp". Giờ nghỉ cũng không được rời FOCUSLY: bị ghi lại + nhắc.
  // "Rời đi" = tab bị ẩn HOẶC cửa sổ mất focus (Alt+Tab khi cửa sổ vẫn hiện trên màn hình).
  // Đang xem Trang được phép (hỏi extension) thì KHÔNG tính là rời đi.
  useEffect(() => {
    if (!session.shieldEnabled) return;
    let graceTimer: ReturnType<typeof setTimeout> | null = null;
    let checkTimer: ReturnType<typeof setInterval> | null = null;
    /** Đã thật sự rời (ra trang/ứng dụng không được phép) từ lúc nào – null = chưa */
    let leftFor: number | null = null;
    let paused = false;
    const isAway = () => document.visibilityState === 'hidden' || !document.hasFocus();
    const clearTimers = () => {
      if (graceTimer) clearTimeout(graceTimer);
      if (checkTimer) clearInterval(checkTimer);
      if (reminderTimer.current) clearTimeout(reminderTimer.current);
      graceTimer = checkTimer = reminderTimer.current = null;
    };
    /** Đang ở Trang được phép (hoặc trang chặn của extension sắp kéo về) thì chưa tính */
    const awayIsAllowed = async () => {
      const ctx = await extensionActiveContext().catch(() => null);
      return Boolean(ctx?.ok && ctx.chromeFocused && (ctx.allowed || ctx.blocked));
    };
    const evaluate = async () => {
      if (!isAway() || leftFor !== null) return;
      if (await awayIsAllowed()) {
        // đang xem tài liệu được phép: thời gian này vẫn là học. Dời mốc "rời đi" tới bây giờ,
        // để nếu sau đó chuyển sang chỗ khác thì chỉ tính từ lúc rời trang được phép (trước đây bị trừ cả lúc đọc tài liệu)
        if (leftAt.current) leftAt.current = Date.now();
        return;
      }
      if (!isAway() || leftFor !== null) return;
      const st = sessionRef.current.status;
      const at = leftAt.current ?? Date.now();
      leftFor = at;
      if (strict && st === 'active' && !paused) {
        paused = true;
        void act('pause', new Date(at + offsetMs));
      }
      const onBreak = st === 'on_break';
      reminderTimer.current = setTimeout(
        () =>
          onBreak
            ? notify(tr('Phiên nghiêm ngặt'), tr('Giờ nghỉ chỉ dùng FOCUSLY – quay lại tab FOCUSLY nhé.'))
            : notify(tr('Phiên học vẫn đang chờ bạn'), session.goal || tr('Quay lại FOCUSLY để học tiếp')),
        strict ? 1000 : 3000,
      );
    };
    const onAway = () => {
      if (!isAway() || leftAt.current) return;
      const st = sessionRef.current.status;
      // Tạm dừng: tự do. Nhắc nhở trong giờ nghỉ: tự do. Nghiêm ngặt: cả giờ nghỉ cũng tính.
      if (st === 'paused' || (st === 'on_break' && !strict)) return;
      // focus nằm trong khung nhúng (bản dịch, video tài liệu…) không phải là rời đi
      if (document.visibilityState === 'visible' && document.activeElement?.tagName === 'IFRAME') return;
      leftAt.current = Date.now();
      leftFor = null;
      paused = false;
      graceTimer = setTimeout(() => void evaluate(), strict ? 2000 : 5000);
      checkTimer = setInterval(() => void evaluate(), 3000); // từ Trang được phép chuyển sang chỗ khác
    };
    const onBack = () => {
      if (isAway() || !leftAt.current) return;
      const realLeft = leftFor;
      leftAt.current = null;
      leftFor = null;
      clearTimers();
      if (realLeft === null) return; // chỉ xem Trang được phép / rời rất ngắn: không tính
      const seconds = Math.round((Date.now() - realLeft) / 1000);
      const st = sessionRef.current.status;
      if (strict && st === 'on_break') {
        setGuard({ kind: 'break_leave', seconds });
        void post('/distractions', {
          session: session.id,
          reason: 'left_app',
          note: tr('Rời FOCUSLY {0} trong giờ nghỉ của phiên nghiêm ngặt', fmtDuration(seconds)),
          occurredAt: new Date(realLeft + offsetMs).toISOString(),
          source: 'auto',
          device: 'web',
        }).catch(() => undefined);
        return;
      }
      if (strict) setGuard({ kind: 'leave', seconds });
      else setLeaveBanner(seconds);
      post<{ session: FocusSession }>(`/sessions/${session.id}/app-leave`, {
        leftAt: new Date(realLeft + offsetMs).toISOString(),
        returnedAt: new Date(Date.now() + offsetMs).toISOString(),
        device: 'web',
      })
        .then((r) => onChange(r.session))
        .catch(() => undefined);
    };
    // Đợi trình duyệt chuyển focus xong rồi mới xét: bấm vào khung nhúng (iframe) làm cửa sổ "blur"
    // trước khi focus vào khung – xét ngay sẽ tưởng là rời đi và ghi sai mốc thời gian.
    let disposed = false;
    let settle: ReturnType<typeof setTimeout> | null = null;
    const onChangeVis = () => {
      if (settle) clearTimeout(settle);
      settle = setTimeout(() => {
        if (!disposed) (isAway() ? onAway() : onBack());
      }, 60);
    };
    document.addEventListener('visibilitychange', onChangeVis);
    window.addEventListener('blur', onChangeVis);
    window.addEventListener('focus', onChangeVis);
    return () => {
      document.removeEventListener('visibilitychange', onChangeVis);
      window.removeEventListener('blur', onChangeVis);
      window.removeEventListener('focus', onChangeVis);
      disposed = true;
      if (settle) clearTimeout(settle);
      clearTimers();
    };
  }, [session.id, session.shieldEnabled, session.goal, offsetMs, onChange, strict, act]);

  // Thoát toàn màn hình khi đang học (Esc, F11…):
  //  - Nhắc nhở: hiện thanh nhắc, có nút vào lại.
  //  - Nghiêm ngặt: màn chắn, phải bấm "Vào lại toàn màn hình" mới học tiếp; ghi vào Nhật ký phân tâm.
  useEffect(() => {
    if (!session.shieldEnabled) return;
    wasFullscreen.current = Boolean(document.fullscreenElement);
    if (wasFullscreen.current) usedFullscreen.current = true;
    const onFs = () => {
      const full = Boolean(document.fullscreenElement);
      if (full) usedFullscreen.current = true;
      const was = wasFullscreen.current;
      wasFullscreen.current = full;
      if (full) {
        setFsNotice(false);
        setGuard((g) => (g?.kind === 'fullscreen' ? null : g));
        return;
      }
      if (!was || selfFsToggle.current) {
        if (selfFsToggle.current) usedFullscreen.current = false; // tự bấm thoát: không ép vào lại
        selfFsToggle.current = false;
        return;
      }
      // chờ một chút: đổi tab cũng làm thoát toàn màn hình – trường hợp đó đã có xử lý "rời đi"
      setTimeout(() => {
        if (document.fullscreenElement || sessionRef.current.status !== 'active') return; // giờ nghỉ / tạm dừng: tự do
        if (document.visibilityState === 'hidden' || !document.hasFocus()) return;
        onFsExit();
      }, 400);
    };
    const onFsExit = () => {
      if (strict) {
        setGuard((g) => g ?? { kind: 'fullscreen' });
        void post('/distractions', {
          session: session.id,
          reason: 'left_app',
          note: tr('Thoát toàn màn hình trong phiên nghiêm ngặt'),
          occurredAt: new Date(Date.now() + offsetMs).toISOString(),
          source: 'auto',
          device: 'web',
        }).catch(() => undefined);
      } else setFsNotice(true);
    };
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, [session.id, session.shieldEnabled, strict, offsetMs]);

  const enterFullscreen = () => document.documentElement.requestFullscreen?.().catch(() => undefined);

  // Phiên nghiêm ngặt: lấy các lần cố mở trang bị chặn / chuyển tab từ extension, ghi vào Nhật ký phân tâm
  useEffect(() => {
    if (!session.shieldEnabled) return;
    void isExtensionInstalled().then(setExtOk);
    const sync = async () => {
      const list = await extensionAttempts();
      for (const a of list) {
        setEscapes((n) => n + 1);
        await post('/distractions', {
          session: session.id,
          reason: 'blocked_site',
          note: a.kind === 'tab' ? tr('Chuyển sang tab {0}', a.host) : a.kind === 'bypass' ? tr('Vẫn vào {0} (trang gây phân tâm)', a.host) : tr('Cố mở {0}', a.host),
          occurredAt: new Date(a.at).toISOString(),
          source: 'auto',
          device: 'web',
        }).catch(() => undefined);
      }
    };
    const id = setInterval(() => void sync(), 8000);
    return () => {
      clearInterval(id);
      void sync();
    };
  }, [session.shieldEnabled, session.id]);

  const R = 136;
  const C = 2 * Math.PI * R;
  // Vòng thời gian: vàng dạ quang khi đang tập trung, xanh khi nghỉ, xám khi tạm dừng
  const ringColor = session.status === 'on_break' ? '#4cc38a' : session.status === 'paused' ? '#8a93a8' : focusMode ? 'var(--marker)' : 'var(--ink)';

  const content = (
    <div className="focus-stage" style={{ width: '100%', maxWidth: 720 }}>
      <div className="row wrap" style={{ justifyContent: 'center' }}>
        {subject && (
          <span className="badge">
            {subject.icon} {subject.name}
          </span>
        )}
        <span className="badge">{phaseLabel}</span>
        {strict ? <span className="badge">{tr('Phiên nghiêm ngặt')}</span> : session.shieldEnabled && <span className="badge">Focus Shield</span>}
        {session.device !== 'web' && <span className="badge">{tr('bắt đầu từ {0}', session.device)}</span>}
      </div>

      <p className="session-goal">{session.goal}</p>

      {session.autoPausedAt && session.status === 'paused' && (
        <div className="banner warn">{tr('Phiên đã tự tạm dừng vì ứng dụng bị đóng hoặc mất kết nối. Thời gian vắng mặt không được tính.')}</div>
      )}
      {strict && extOk === false && (
        <div className="banner warn">{tr('Chưa có FOCUSLY Extension nên trình duyệt chưa bị khoá tab. Đồng hồ vẫn tự dừng khi bạn rời trang này.')}</div>
      )}
      {leaveBanner && (
        <div className="banner warn">
          {strict
            ? tr('Bạn đã rời FOCUSLY {0}. Đồng hồ đã dừng từ lúc bạn rời đi.', fmtDuration(leaveBanner))
            : tr('Bạn vừa rời tab {0}. Có phải bạn bị phân tâm?', fmtDuration(leaveBanner))}
          {strict && session.status === 'paused' && (
            <button
              className="btn sm"
              onClick={() => {
                setLeaveBanner(null);
                void act('resume');
              }}
            >
              {tr('Học tiếp')}
            </button>
          )}
          <button className="btn sm" onClick={() => setShowDistraction(true)}>
            {tr('Ghi nguyên nhân')}
          </button>
          <button className="btn sm ghost" onClick={() => setLeaveBanner(null)}>
            {tr('Bỏ qua')}
          </button>
        </div>
      )}
      {fsNotice && session.status === 'active' && (
        <div className="banner warn">
          {tr('Bạn vừa thoát toàn màn hình. Học trong chế độ toàn màn hình giúp ít bị phân tâm hơn.')}
          <button
            className="btn sm"
            onClick={() => {
              setFsNotice(false);
              void enterFullscreen();
            }}
          >
            {tr('Vào lại toàn màn hình')}
          </button>
          <button className="btn sm ghost" onClick={() => setFsNotice(false)}>
            {tr('Bỏ qua')}
          </button>
        </div>
      )}
      {breakOver && (
        <div className="banner warn">
          <Icon name="calendar" size={16} />{' '}{tr('Hết giờ nghỉ!')} 
          <button className="btn sm" onClick={() => act('resume')}>
            {tr('Tiếp tục học')}
          </button>
        </div>
      )}

      <div className="timer-ring">
        <svg viewBox="0 0 300 300" width="100%" height="100%">
          <circle cx="150" cy="150" r={R} stroke={focusMode ? 'rgba(255,255,255,.08)' : 'var(--rule)'} strokeWidth="10" fill="none" />
          <circle
            cx="150"
            cy="150"
            r={R}
            stroke={ringColor}
            strokeWidth="10"
            fill="none"
            strokeLinecap="round"
            strokeDasharray={C}
            strokeDashoffset={C * (1 - ratio)}
            style={{ transition: 'stroke-dashoffset .5s linear' }}
          />
        </svg>
        <div className="timer-center">
          <div className="timer-text">{fmtClock(remaining)}</div>
          <div className="muted small">
            {session.status === 'paused' ? tr('Tạm dừng') : session.status === 'on_break' ? tr('Nghỉ giải lao') : target ? tr('còn lại') : tr('đã tập trung')}
          </div>
        </div>
      </div>

      <div className="row wrap" style={{ justifyContent: 'center', gap: 24 }}>
        <div style={{ textAlign: 'center' }}>
          <div className="muted small">{tr('Tập trung thực tế')}</div>
          <b>{fmtClock(focusTotal)}</b>
        </div>
        {session.plannedMinutes > 0 && (
          <div style={{ textAlign: 'center' }}>
            <div className="muted small">{tr('Dự kiến')}</div>
            <b>{tr('{0} phút', session.plannedMinutes)}</b>
          </div>
        )}
        <div style={{ textAlign: 'center' }}>
          <div className="muted small">{tr('Phân tâm')}</div>
          <b>{session.distractionCount}</b>
        </div>
        <div style={{ textAlign: 'center' }}>
          <div className="muted small">{tr('Rời tab/app')}</div>
          <b>{session.appLeaveCount}</b>
        </div>
        {strict && (
          <div style={{ textAlign: 'center' }}>
            <div className="muted small">{tr('Lần cố thoát')}</div>
            <b>{escapes}</b>
          </div>
        )}
      </div>

      <div className="row wrap" style={{ justifyContent: 'center' }}>
        {session.status === 'active' && (
          <button className="btn secondary lg" disabled={busy} onClick={() => act('pause')}>
            <Icon name="pause" size={16} />{' '}{tr('Tạm dừng')}
          </button>
        )}
        {(session.status === 'paused' || session.status === 'on_break') && (
          <button className="btn lg" disabled={busy} onClick={() => act('resume')}>
            <Icon name="play" size={16} /> {session.status === 'on_break' ? tr('Kết thúc nghỉ') : tr('Tiếp tục')}
          </button>
        )}
        {session.status === 'active' && session.mode !== 'custom' && (
          <button className="btn secondary lg" disabled={busy} onClick={() => act('break')}>
            <Icon name="coffee" size={16} />{' '}{tr('Nghỉ')}
          </button>
        )}
        {strict && (!target || session.mode !== 'custom' || focusTotal < session.plannedMinutes * 60) ? (
          <HoldButton disabled={busy} onDone={() => setEndAt(new Date(now))} />
        ) : (
          <button className="btn danger lg" disabled={busy} onClick={() => setEndAt(new Date(now))}>
            <Icon name="stop" size={16} />{' '}{tr('Kết thúc')}
          </button>
        )}
      </div>
      <div className="row wrap" style={{ justifyContent: 'center' }}>
        <button className="btn ghost" onClick={() => setShowDistraction(true)}>
          <Icon name="zap" size={16} />{' '}{tr('Tôi đang bị phân tâm')}
        </button>
        <button className="btn ghost" onClick={() => setRecover({ trigger: 'manual' })}>
          <Icon name="wind" size={16} /> {tr('Lấy lại tập trung')}
        </button>
        <button className="btn ghost" onClick={() => setShowTranslate((v) => !v)} aria-expanded={showTranslate}>
          <Icon name="translate" size={16} />{' '}{tr('Dịch Anh ⇄ Việt')}
        </button>
      </div>
      {showTranslate && <TranslatePanel onClose={() => setShowTranslate(false)} />}
      {error && <p className="error-text">{error}</p>}
    </div>
  );

  return (
    <>
      {focusMode ? (
        <div className="focus-mode">
          {content}
          {canLeavePage && (
            <div className="focus-nav">
              <button className="btn ghost sm" onClick={() => setNavOpen((o) => !o)} aria-expanded={navOpen}>
                <Icon name="menu" size={16} /> {tr('Mục khác')}
              </button>
              {navOpen && (
                <>
                  <div className="emoji-backdrop" onClick={() => setNavOpen(false)} />
                  <nav className="focus-nav-menu" aria-label={tr('Mục khác')}>
                    {NAV_GROUPS.flatMap((g) => g.items)
                      .filter((n) => n.href !== '/focus')
                      .map((n) => (
                        <Link key={n.href} href={n.href}>
                          <Icon name={n.icon} size={16} /> {n.label}
                        </Link>
                      ))}
                  </nav>
                </>
              )}
            </div>
          )}
          <button
            className="btn ghost sm"
            style={{ position: 'absolute', top: 16, right: 16 }}
            onClick={() => {
              if (document.fullscreenElement) selfFsToggle.current = true;
              void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => undefined);
            }}
          >
            <Icon name="maximize" size={16} />{' '}{tr('Toàn màn hình')}
          </button>
        </div>
      ) : (
        <div className="card">{content}</div>
      )}

      {guard && (
        <div className="strict-guard" role="alertdialog" aria-modal aria-labelledby="strict-guard-title">
          <div className="strict-guard-card">
            <div className="strict-guard-icon" aria-hidden>
              {guard.kind === 'break_leave' ? '☕' : '🔒'}
            </div>
            <h2 id="strict-guard-title">
              {guard.kind === 'fullscreen' ? tr('Bạn đã thoát toàn màn hình') : guard.kind === 'break_leave' ? tr('Giờ nghỉ vẫn ở trong FOCUSLY nhé') : tr('Bạn đã rời phiên nghiêm ngặt')}
            </h2>
            <p className="muted">
              {guard.kind === 'fullscreen'
                ? tr('Phiên nghiêm ngặt học ở chế độ toàn màn hình. Lần thoát này đã được ghi vào Nhật ký phân tâm.')
                : guard.kind === 'break_leave'
                  ? tr('Bạn đã rời FOCUSLY {0}. Trong phiên nghiêm ngặt, giờ nghỉ chỉ được xem các mục khác trong FOCUSLY – lần này đã được ghi lại.', fmtDuration(guard.seconds ?? 0))
                  : tr('Bạn đã rời FOCUSLY {0}. Đồng hồ đã dừng từ lúc bạn rời đi và lần rời đi đã được ghi lại.', fmtDuration(guard.seconds ?? 0))}
            </p>
            <p className="session-goal" style={{ margin: 0 }}>{session.goal}</p>
            <div className="row" style={{ gap: 8, justifyContent: 'center', flexWrap: 'wrap' }}>
              <button
                className="btn marker"
                disabled={busy}
                onClick={() => {
                  const g = guard;
                  setGuard(null);
                  if ((g.kind === 'fullscreen' || usedFullscreen.current) && !document.fullscreenElement) void enterFullscreen();
                  if (g.kind === 'leave' && sessionRef.current.status === 'paused') void act('resume');
                }}
              >
                {guard.kind === 'fullscreen' ? tr('Vào lại toàn màn hình') : guard.kind === 'break_leave' ? tr('Đã hiểu') : tr('Học tiếp')}
              </button>
              {guard.kind === 'leave' && (
                <button
                  className="btn ghost"
                  onClick={() => {
                    setGuard(null);
                    setShowDistraction(true);
                  }}
                >
                  {tr('Ghi nguyên nhân')}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
      {showDistraction && (
        <DistractionModal
          open
          sessionId={session.id}
          goal={session.goal}
          onClose={() => {
            setShowDistraction(false);
            if (leaveBanner) setRecover({ trigger: 'app_leave' });
            setLeaveBanner(null);
          }}
          onRecover={(distractionId) => setRecover({ distractionId, trigger: 'distraction' })}
        />
      )}
      {recover && (
        <QuickReset
          open
          goal={session.goal}
          sessionId={session.id}
          distractionId={recover.distractionId}
          trigger={recover.trigger}
          onClose={() => setRecover(null)}
          onResume={() => session.status !== 'active' && void act('resume')}
          onBreak={() => session.status === 'active' && void act('break')}
          onEnd={() => setEndAt(new Date(now))}
        />
      )}
      {endAt && (
        <EndSessionModal
          session={session}
          at={endAt}
          focusSeconds={focusTotal}
          onCancel={() => setEndAt(null)}
          onEnded={(s) => {
            setEndAt(null);
            void extensionShieldOff();
            selfFsToggle.current = true;
            if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
            onEnded(s);
          }}
        />
      )}
    </>
  );
}

/**
 * Phiên nghiêm ngặt: muốn kết thúc sớm phải GIỮ nút 3 giây – đủ để tự hỏi lại "mình có thật sự muốn dừng?".
 */
function HoldButton({ onDone, disabled }: { onDone: () => void; disabled?: boolean }) {
  const [progress, setProgress] = useState(0);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const HOLD_MS = 3000;
  const stop = () => {
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
    setProgress(0);
  };
  const start = () => {
    if (disabled || timer.current) return;
    const t0 = Date.now();
    timer.current = setInterval(() => {
      const p = (Date.now() - t0) / HOLD_MS;
      if (p >= 1) {
        stop();
        onDone();
      } else setProgress(p);
    }, 30);
  };
  useEffect(() => stop, []);
  return (
    <button
      className="btn danger lg"
      disabled={disabled}
      onPointerDown={start}
      onPointerUp={stop}
      onPointerLeave={stop}
      onKeyDown={(e) => (e.key === ' ' || e.key === 'Enter') && start()}
      onKeyUp={stop}
      style={{ position: 'relative', overflow: 'hidden', userSelect: 'none', touchAction: 'none' }}
      aria-label={tr('Giữ 3 giây để kết thúc sớm')}
    >
      <span aria-hidden style={{ position: 'absolute', inset: 0, width: `${progress * 100}%`, background: 'rgba(184, 64, 47, .25)' }} />
      <span style={{ position: 'relative', display: 'inline-flex', alignItems: 'center', gap: 8 }}>
        <Icon name="stop" size={16} /> {progress > 0 ? tr('Giữ tiếp…') : tr('Giữ 3 giây để kết thúc sớm')}
      </span>
    </button>
  );
}

function EndSessionModal({
  session,
  at,
  focusSeconds,
  onCancel,
  onEnded,
}: {
  session: FocusSession;
  at: Date;
  focusSeconds: number;
  onCancel: () => void;
  onEnded: (s: FocusSession) => void;
}) {
  const [goalAchieved, setGoalAchieved] = useState<boolean | null>(null);
  const [rating, setRating] = useState<number | null>(null);
  const [note, setNote] = useState('');
  const [markTaskDone, setMarkTaskDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (abandon = false) => {
    setBusy(true);
    try {
      const { session: s } = await post<{ session: FocusSession }>(`/sessions/${session.id}/end`, {
        at: at.toISOString(),
        abandon,
        goalAchieved,
        rating,
        note,
        markTaskDone,
      });
      onEnded(s);
    } catch (e) {
      setError(errorMessage(e));
      setBusy(false);
    }
  };

  return (
    <Modal open onClose={onCancel} title={tr('Kết thúc phiên học')}>
      <div className="form">
        <p className="muted">
          {tr('Bạn đã tập trung')}{' '}<b style={{ color: 'var(--text)' }}>{fmtDuration(focusSeconds)}</b>{tr('. Mục tiêu: “{0}”', session.goal)}
        </p>
        <div className="field">
          {tr('Bạn đã đạt mục tiêu phiên học chưa?')}
          <div className="chips">
            {[
              [true, tr('Đã đạt')],
              [false, tr('Chưa đạt')],
            ].map(([v, l]) => (
              <button key={String(v)} type="button" className={`chip ${goalAchieved === v ? 'active' : ''}`} onClick={() => setGoalAchieved(v as boolean)}>
                {l as string}
              </button>
            ))}
          </div>
        </div>
        <div className="field">
          {tr('Mức độ tập trung tự đánh giá')}
          <div className="chips">
            {[1, 2, 3, 4, 5].map((n) => (
              <button key={n} type="button" className={`chip ${rating === n ? 'active' : ''}`} onClick={() => setRating(n)}>
                {'★'.repeat(n)}
              </button>
            ))}
          </div>
        </div>
        <label className="field">
          {tr('Ghi chú kết quả')}
          <textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder={tr('Đã học được gì? Còn vướng chỗ nào?')} />
        </label>
        {session.task && (
          <label className="row">
            <input type="checkbox" checked={markTaskDone} onChange={(e) => setMarkTaskDone(e.target.checked)} />{' '}{tr('Đánh dấu nhiệm vụ đã hoàn thành')}
          </label>
        )}
        {error && <p className="error-text">{error}</p>}
        <div className="row between">
          <button className="btn ghost" disabled={busy} onClick={() => submit(true)} title={tr('Huỷ phiên (không tính vào thống kê hoàn thành)')}>
            {tr('Huỷ phiên')}
          </button>
          <div className="row">
            <button className="btn secondary" onClick={onCancel}>
              {tr('Học tiếp')}
            </button>
            <button className="btn" disabled={busy} onClick={() => submit(false)}>
              {tr('Lưu kết quả')}
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
