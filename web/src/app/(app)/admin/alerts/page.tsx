'use client';

import { useState } from 'react';
import { errorMessage, patch, post } from '@/lib/api';
import { useResource } from '@/lib/hooks';
import { tr } from '@/lib/i18n';
import { Spinner, Toggle } from '@/components/ui';

type AlertType = 'extension_token_expiry' | 'system_error' | 'feedback_bug';

interface AlertSetting {
  alertType: AlertType;
  enabled: boolean;
}

interface ExtensionTokenItem {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  issuedAt: string;
  expiresAt: string;
  resolvedAt: string | null;
  lastAlertedAt: string | null;
  lastAlertPhase: 'warning' | 'expired' | null;
  status: 'ok' | 'warning' | 'expired' | 'resolved';
  daysUntilExpiry: number;
}

const ALERT_META: Record<AlertType, { title: string; desc: string }> = {
  extension_token_expiry: {
    title: 'Token extension sắp / đã hết hạn',
    desc: 'Nhắc admin trước 3 ngày và lặp lại mỗi ngày cho tới khi người dùng cấp lại token mới.',
  },
  system_error: {
    title: 'Lỗi hệ thống',
    desc: 'Thông báo cho admin khi hệ thống phát sinh lỗi nghiêm trọng cho tới khi được xử lý.',
  },
  feedback_bug: {
    title: 'Lỗi từ góp ý khách hàng',
    desc: 'Tổng hợp và nhắc admin mỗi ngày các báo lỗi (bug) từ người dùng chưa được đánh dấu đã sửa.',
  },
};

const STATUS_LABEL: Record<ExtensionTokenItem['status'], { text: string; cls: string }> = {
  ok: { text: 'Còn hạn', cls: 'chip' },
  warning: { text: 'Sắp hết hạn', cls: 'chip active' },
  expired: { text: 'Đã hết hạn', cls: 'chip active' },
  resolved: { text: 'Đã cấp lại', cls: 'chip' },
};

/** Quản lý bật/tắt cảnh báo chỉ dành cho admin & theo dõi token extension */
export default function AdminAlertsPage() {
  const [showResolved, setShowResolved] = useState(false);
  const settingsRes = useResource<{ settings: AlertSetting[] }>('/admin/alerts/settings');
  const tokensRes = useResource<{ items: ExtensionTokenItem[] }>(`/admin/alerts/extension-tokens?resolved=${showResolved}`);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');

  const toggleSetting = async (alertType: AlertType, next: boolean) => {
    setBusyKey(alertType);
    setError('');
    setMsg('');
    try {
      await patch(`/admin/alerts/settings/${alertType}`, { enabled: next });
      await settingsRes.reload();
      setMsg(tr('Đã lưu cài đặt cảnh báo ✓'));
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusyKey(null);
    }
  };

  const runCheck = async (kind: 'tokens' | 'bugs') => {
    setBusyKey(kind);
    setError('');
    setMsg('');
    try {
      const path = kind === 'tokens' ? '/admin/alerts/extension-tokens/check-now' : '/admin/alerts/feedback-bugs/check-now';
      const r = await post<{ message?: string }>(path, {});
      setMsg(r.message ?? tr('Đã kích hoạt kiểm tra ✓'));
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusyKey(null);
    }
  };

  if (settingsRes.error) return <p className="error-text">{settingsRes.error}</p>;
  if (!settingsRes.data) return <Spinner />;

  const settings = settingsRes.data.settings;
  const tokens = tokensRes.data?.items ?? [];

  return (
    <div className="col" style={{ gap: 20 }}>
      <div className="page-header">
        <div>
          <h1>{tr('Cảnh báo hệ thống')}</h1>
          <p className="muted">{tr('Chỉ tài khoản quản trị mới xem và bật/tắt được. Người dùng thường không thấy thông tin lỗi hay token.')}</p>
        </div>
      </div>

      {!!msg && <p className="success-text">{msg}</p>}
      {!!error && <p className="error-text">{error}</p>}

      <section className="card col" style={{ gap: 14 }}>
        <h3>{tr('Bật / tắt thông báo cho Admin')}</h3>
        {settings.map((s) => {
          const meta = ALERT_META[s.alertType];
          return (
            <div key={s.alertType} className="row between" style={{ gap: 16, paddingTop: 6, borderTop: '1px solid var(--border)' }}>
              <div className="col" style={{ gap: 2 }}>
                <b>{tr(meta.title)}</b>
                <span className="small muted">{tr(meta.desc)}</span>
              </div>
              <Toggle
                on={s.enabled}
                onChange={(v) => {
                  if (busyKey) return;
                  void toggleSetting(s.alertType, v);
                }}
              />
            </div>
          );
        })}
      </section>

      <section className="card col" style={{ gap: 12 }}>
        <div className="row between wrap" style={{ gap: 10 }}>
          <div>
            <h3>{tr('Theo dõi token Extension')}</h3>
            <p className="small muted">{tr('Chỉ hiển thị trạng thái và thời hạn — không hiển thị giá trị token để bảo mật.')}</p>
          </div>
          <div className="row wrap" style={{ gap: 8 }}>
            <button className="btn secondary sm" disabled={busyKey !== null} onClick={() => void runCheck('tokens')}>
              {busyKey === 'tokens' ? tr('Đang kiểm tra…') : tr('Kiểm tra token ngay')}
            </button>
            <button className="btn secondary sm" disabled={busyKey !== null} onClick={() => void runCheck('bugs')}>
              {busyKey === 'bugs' ? tr('Đang gửi…') : tr('Gửi nhắc bug ngay')}
            </button>
          </div>
        </div>

        <label className="row" style={{ gap: 8, cursor: 'pointer' }}>
          <input type="checkbox" checked={showResolved} onChange={(e) => setShowResolved(e.target.checked)} />
          <span className="small">{tr('Hiện cả token đã được cấp lại (resolved)')}</span>
        </label>

        {!tokensRes.data ? (
          <Spinner />
        ) : tokens.length === 0 ? (
          <p className="muted">{tr('Chưa có token extension nào đang theo dõi.')}</p>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>{tr('Người dùng')}</th>
                  <th>{tr('Ngày cấp')}</th>
                  <th>{tr('Hết hạn')}</th>
                  <th>{tr('Còn lại')}</th>
                  <th>{tr('Trạng thái')}</th>
                </tr>
              </thead>
              <tbody>
                {tokens.map((t) => {
                  const st = STATUS_LABEL[t.status];
                  return (
                    <tr key={t.id}>
                      <td>
                        <div><b>{t.userName || '—'}</b></div>
                        <div className="small muted">{t.userEmail}</div>
                      </td>
                      <td className="tabular">{new Date(t.issuedAt).toLocaleDateString('vi-VN')}</td>
                      <td className="tabular">{new Date(t.expiresAt).toLocaleDateString('vi-VN')}</td>
                      <td className="tabular">
                        {t.status === 'resolved'
                          ? '—'
                          : t.daysUntilExpiry <= 0
                            ? tr('Đã hết hạn')
                            : tr('{0} ngày', t.daysUntilExpiry)}
                      </td>
                      <td>
                        <span className={st.cls}>{tr(st.text)}</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

