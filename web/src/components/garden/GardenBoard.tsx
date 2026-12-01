'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useResource } from '@/lib/hooks';
import { useSocketEvent } from '@/lib/socket';
import { del, errorMessage, post } from '@/lib/api';
import { tr } from '@/lib/i18n';
import { Spinner } from '@/components/ui';
import { Icon } from '@/components/Icon';
import type { GardenPlot, GardenView } from '@/lib/garden';

/** 🌱 Focus Garden – trồng cây bằng hạt giống nhận từ các phiên tập trung (trang /garden và tab Khu vườn ở Trò chơi) */
export function GardenBoard({ embedded = false }: { embedded?: boolean }) {
  const g = useResource<GardenView>('/garden');
  useSocketEvent('garden:changed', () => void g.reload());
  useSocketEvent('session:updated', () => void g.reload());
  const [tool, setTool] = useState<{ type: 'plant' | 'decor'; kind: string } | null>(null);
  const [info, setInfo] = useState<GardenPlot | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (!g.data) return g.error ? <p className="error-text">{g.error}</p> : <Spinner />;
  const v = g.data;
  const byIndex = new Map(v.plots.map((p) => [p.i, p]));

  const tap = async (i: number) => {
    setError('');
    const p = byIndex.get(i);
    if (p) return setInfo(p);
    if (!tool) return setError(v.seeds ? tr('Chọn một loại cây hoặc đồ trang trí bên dưới rồi bấm vào ô đất trống.') : tr('Hoàn thành một phiên tập trung từ {0} phút để nhận hạt giống.', v.rules.seedMinMinutes));
    setBusy(true);
    try {
      const r = await post<GardenView>(tool.type === 'plant' ? '/garden/plant' : '/garden/decorate', { i, kind: tool.kind });
      g.setData(r);
      if (tool.type === 'decor' || r.seeds <= 0) setTool(null);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="col" style={{ gap: 18 }}>
      {!embedded && (
      <div className="page-header">
        <div>
          <h1>🌱 {tr('Focus Garden')}</h1>
          <p className="muted">{tr('Mỗi phiên tập trung hoàn thành từ {0} phút cho bạn 1 hạt giống. Cây lớn dần khi bạn học tiếp – và không bao giờ héo.', v.rules.seedMinMinutes)}</p>
        </div>
        <Link href="/games?tab=garden" className="btn ghost sm">
          ← {tr('Trò chơi')}
        </Link>
      </div>
      )}

      <div className="garden-stats">
        <div>
          <span className="muted small">{tr('Hạt giống')}</span>
          <b>🌰 {v.seeds}</b>
        </div>
        <div>
          <span className="muted small">{tr('Cây trưởng thành')}</span>
          <b>🌳 {v.grownCount}</b>
        </div>
        <div>
          <span className="muted small">{tr('Tổng phút tập trung')}</span>
          <b>⏱ {v.totalMinutes}</b>
        </div>
      </div>

      <div className="garden-layout">
        <div className="garden" role="grid" aria-label={tr('Khu vườn')}>
          {Array.from({ length: v.size }, (_, i) => {
            const p = byIndex.get(i);
            return (
              <button key={i} className={`garden-plot ${p ? p.type : 'empty'} ${tool && !p ? 'target' : ''}`} onClick={() => void tap(i)} disabled={busy} aria-label={p ? `${p.emoji}` : tr('Ô đất trống')}>
                {p ? <span className={`garden-emoji stage${p.stage}`}>{p.emoji}</span> : tool ? <span className="garden-ghost">+</span> : null}
                {p?.type === 'plant' && p.stage < 3 && <span className="garden-bar" style={{ width: `${p.progress * 100}%` }} />}
              </button>
            );
          })}
        </div>

        <div className="col" style={{ gap: 14 }}>
          <section className="card col" style={{ gap: 10 }}>
            <b>{tr('Trồng cây')} {v.seeds ? `· ${tr('còn {0} hạt', v.seeds)}` : ''}</b>
            {v.seeds ? (
              <div className="garden-palette">
                {v.plants.map((p) => (
                  <button key={p.id} className={`garden-pick ${tool?.kind === p.id ? 'on' : ''}`} onClick={() => setTool(tool?.kind === p.id ? null : { type: 'plant', kind: p.id })} title={tr(p.name)}>
                    <span>{p.emoji}</span>
                    <small>{tr(p.name)}</small>
                  </button>
                ))}
              </div>
            ) : (
              <p className="muted small" style={{ margin: 0 }}>
                {tr('Chưa có hạt giống. Hoàn thành một phiên tập trung từ {0} phút để nhận hạt.', v.rules.seedMinMinutes)}{' '}
                <Link href="/focus">{tr('Bắt đầu học')}</Link>
              </p>
            )}
          </section>
          <section className="card col" style={{ gap: 10 }}>
            <b>{tr('Trang trí')}</b>
            <div className="garden-palette">
              {v.decor.map((d) => (
                <button
                  key={d.id}
                  className={`garden-pick ${tool?.kind === d.id ? 'on' : ''} ${d.unlocked ? '' : 'locked'}`}
                  disabled={!d.unlocked}
                  onClick={() => setTool(tool?.kind === d.id ? null : { type: 'decor', kind: d.id })}
                  title={d.unlocked ? tr(d.name) : tr('Mở khoá khi có {0} cây trưởng thành', d.need)}
                >
                  <span>{d.unlocked ? d.emoji : '🔒'}</span>
                  <small>{d.unlocked ? tr(d.name) : tr('{0} cây', d.need)}</small>
                </button>
              ))}
            </div>
            <p className="muted small" style={{ margin: 0 }}>{tr('Đặt lại đồ trang trí ở ô khác để dời chỗ.')}</p>
          </section>
          {tool && (
            <p className="small" role="status" style={{ margin: 0 }}>
              👉 {tr('Bấm vào ô đất trống để đặt.')}{' '}
              <button className="btn ghost sm" onClick={() => setTool(null)}>
                {tr('Huỷ')}
              </button>
            </p>
          )}
          {error && <p className="error-text small">{error}</p>}
          {info && (
            <section className="card col" style={{ gap: 6 }}>
              <div className="row between">
                <b>
                  {info.emoji}{' '}
                  {info.type === 'plant'
                    ? info.stage === 3
                      ? tr('Đã trưởng thành')
                      : info.stage === 2
                        ? tr('Cây non')
                        : tr('Mầm')
                    : tr('Đồ trang trí')}
                </b>
                <button className="icon-btn" onClick={() => setInfo(null)} aria-label={tr('Đóng')}>
                  ✕
                </button>
              </div>
              {info.type === 'plant' && info.stage < 3 && <span className="muted small">{tr('Học thêm {0} phút để cây lớn tiếp.', info.minutesToNext)}</span>}
              {info.type === 'decor' && (
                <button
                  className="btn ghost sm"
                  onClick={async () => {
                    try {
                      g.setData(await del<GardenView>(`/garden/decor/${info.i}`));
                      setInfo(null);
                    } catch (e) {
                      setError(errorMessage(e));
                    }
                  }}
                >
                  <Icon name="trash" size={14} /> {tr('Cất đi')}
                </button>
              )}
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
