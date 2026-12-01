'use client';

/**
 * Nội dung xã hội của "Chơi cùng nhau": Thử thách tập trung, Khu vườn chung và chọn bạn bè để mời.
 * Dùng API /play/challenges, /play/gardens, /social/friends.
 */
import { FormEvent, useCallback, useEffect, useState } from 'react';
import { del, errorMessage, get, post } from '@/lib/api';
import { tr } from '@/lib/i18n';
import { useSocketEvent } from '@/lib/socket';
import { uiConfirm } from '@/lib/dialog';
import { Avatar, Modal, Progress, Spinner } from '@/components/ui';

export interface FriendLite {
  id: string;
  name: string;
  avatarUrl: string | null;
}

export function useFriends() {
  const [friends, setFriends] = useState<FriendLite[] | null>(null);
  useEffect(() => {
    get<{ items: (FriendLite & { status: string })[] }>('/social/friends')
      .then((r) => setFriends(r.items.filter((f) => f.status === 'accepted')))
      .catch(() => setFriends([]));
  }, []);
  return friends;
}

/** Hộp chọn bạn bè (nhiều người) */
export function FriendPicker({ open, title, exclude = [], onClose, onPick, okLabel }: { open: boolean; title: string; exclude?: string[]; onClose: () => void; onPick: (ids: string[]) => Promise<void> | void; okLabel?: string }) {
  const friends = useFriends();
  const [sel, setSel] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    if (open) {
      setSel([]);
      setError('');
    }
  }, [open]);
  const list = (friends ?? []).filter((f) => !exclude.includes(f.id));
  const toggle = (id: string) => setSel((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  return (
    <Modal open={open} onClose={onClose} title={title} width={440}>
      {!friends ? (
        <Spinner />
      ) : !list.length ? (
        <p className="muted">{friends.length ? tr('Tất cả bạn bè đã có trong danh sách.') : tr('Bạn chưa có bạn bè nào. Kết bạn ở mục Bạn bè & xếp hạng nhé.')}</p>
      ) : (
        <div className="col friend-pick" style={{ gap: 6 }}>
          {list.map((f) => (
            <label key={f.id} className={`friend-pick-row ${sel.includes(f.id) ? 'on' : ''}`}>
              <input type="checkbox" checked={sel.includes(f.id)} onChange={() => toggle(f.id)} />
              <Avatar name={f.name} url={f.avatarUrl} />
              <span className="grow">{f.name}</span>
            </label>
          ))}
        </div>
      )}
      {error && <p className="error-text">{error}</p>}
      <div className="row" style={{ justifyContent: 'flex-end', gap: 8, marginTop: 14 }}>
        <button className="btn ghost" onClick={onClose}>{tr('Huỷ')}</button>
        <button
          className="btn"
          disabled={!sel.length || busy}
          onClick={async () => {
            setBusy(true);
            setError('');
            try {
              await onPick(sel);
              onClose();
            } catch (e) {
              setError(errorMessage(e));
            } finally {
              setBusy(false);
            }
          }}
        >
          {okLabel ?? tr('Gửi lời mời')} {sel.length ? `(${sel.length})` : ''}
        </button>
      </div>
    </Modal>
  );
}

/* ---------------- Thử thách tập trung ---------------- */
type ChallengeKind = 'minutes' | 'sessions' | 'streak' | 'tasks' | 'group_hours';
interface Challenge {
  id: string;
  name: string;
  kind: ChallengeKind;
  target: number;
  startsAt: string;
  endsAt: string;
  ownerId: string;
  accepted: boolean;
  members: { id: string; name: string; accepted: boolean }[];
  progress: { value: number; target: number; percent: number };
}
export const CHALLENGE_KINDS: { id: ChallengeKind; emoji: string; label: string; unit: string; def: number }[] = [
  { id: 'minutes', emoji: '⏱', label: 'Tổng phút tập trung', unit: 'phút', def: 300 },
  { id: 'sessions', emoji: '✅', label: 'Số phiên hoàn thành', unit: 'phiên', def: 10 },
  { id: 'streak', emoji: '🔥', label: 'Chuỗi ngày học liên tiếp', unit: 'ngày', def: 5 },
  { id: 'tasks', emoji: '📝', label: 'Số việc hoàn thành', unit: 'việc', def: 10 },
  { id: 'group_hours', emoji: '🤝', label: 'Cả nhóm cùng góp phút', unit: 'phút', def: 600 },
];
const kindOf = (k: ChallengeKind) => CHALLENGE_KINDS.find((x) => x.id === k)!;
const daysLeft = (iso: string) => Math.ceil((new Date(iso).getTime() - Date.now()) / 86_400_000);

export function ChallengesPanel({ userId }: { userId: string }) {
  const [items, setItems] = useState<Challenge[] | null>(null);
  const [error, setError] = useState('');
  const [creating, setCreating] = useState(false);
  const [inviteFor, setInviteFor] = useState<Challenge | null>(null);
  const load = useCallback(() => get<{ items: Challenge[] }>('/play/challenges').then((r) => setItems(r.items)).catch((e) => setError(errorMessage(e))), []);
  useEffect(() => void load(), [load]);
  useSocketEvent('session:ended', () => void load());
  const act = async (fn: () => Promise<unknown>) => {
    setError('');
    try {
      await fn();
      await load();
    } catch (e) {
      setError(errorMessage(e));
    }
  };
  if (!items) return <Spinner />;
  const invites = items.filter((c) => !c.accepted && daysLeft(c.endsAt) > 0);
  const active = items.filter((c) => c.accepted && daysLeft(c.endsAt) > 0);
  const ended = items.filter((c) => c.accepted && daysLeft(c.endsAt) <= 0);
  return (
    <div className="col" style={{ gap: 14 }}>
      <div className="row between" style={{ flexWrap: 'wrap', gap: 10 }}>
        <p className="muted" style={{ margin: 0 }}>{tr('Đặt mục tiêu cùng bạn bè – tiến độ tự cập nhật sau mỗi phiên tập trung.')}</p>
        <button className="btn" onClick={() => setCreating(true)}>+ {tr('Tạo thử thách')}</button>
      </div>
      {error && <p className="error-text">{error}</p>}
      {invites.length > 0 && (
        <section className="col" style={{ gap: 8 }}>
          <h3 style={{ margin: 0 }}>📨 {tr('Lời mời')}</h3>
          {invites.map((c) => (
            <div key={c.id} className="social-card invite">
              <span className="game-emoji" aria-hidden>{kindOf(c.kind).emoji}</span>
              <div className="col grow" style={{ gap: 2, minWidth: 0 }}>
                <b>{c.name}</b>
                <span className="muted small">{tr(kindOf(c.kind).label)} · {tr('Mục tiêu')} {c.target} {tr(kindOf(c.kind).unit)} · {tr('còn {0} ngày', daysLeft(c.endsAt))}</span>
              </div>
              <div className="row" style={{ gap: 6 }}>
                <button className="btn sm" onClick={() => act(() => post(`/play/challenges/${c.id}/join`))}>{tr('Tham gia')}</button>
                <button className="btn ghost sm" onClick={() => act(() => del(`/play/challenges/${c.id}`))}>{tr('Từ chối')}</button>
              </div>
            </div>
          ))}
        </section>
      )}
      {!active.length && !invites.length && (
        <div className="social-empty">
          <span aria-hidden>🏁</span>
          <b>{tr('Chưa có thử thách nào')}</b>
          <span className="muted small">{tr('Rủ bạn bè cùng đặt mục tiêu: 5 giờ tập trung trong tuần, 10 phiên, hay chuỗi 7 ngày học liên tiếp.')}</span>
        </div>
      )}
      <div className="social-grid">
        {active.map((c) => {
          const k = kindOf(c.kind);
          const done = c.progress.percent >= 100;
          const isOwner = c.ownerId === userId;
          return (
            <div key={c.id} className={`social-card col ${done ? 'done' : ''}`} style={{ alignItems: 'stretch' }}>
              <div className="row" style={{ gap: 10 }}>
                <span className="game-emoji" aria-hidden>{done ? '🏆' : k.emoji}</span>
                <div className="col grow" style={{ gap: 2, minWidth: 0 }}>
                  <b>{c.name}</b>
                  <span className="muted small">{tr(k.label)} · {tr('còn {0} ngày', daysLeft(c.endsAt))}</span>
                </div>
              </div>
              <div className="row between small">
                <span>{c.kind === 'group_hours' ? tr('Cả nhóm') : tr('Bạn')}: <b>{c.progress.value}</b> / {c.target} {tr(k.unit)}</span>
                <b>{c.progress.percent}%</b>
              </div>
              <Progress value={c.progress.percent / 100} />
              <div className="row" style={{ flexWrap: 'wrap', gap: 4 }}>
                {c.members.map((m) => (
                  <span key={m.id} className="badge" title={m.accepted ? '' : tr('Chưa nhận lời')}>
                    {m.accepted ? '' : '⏳ '}
                    {m.id === userId ? tr('Bạn') : m.name}
                  </span>
                ))}
              </div>
              <div className="row" style={{ gap: 6, justifyContent: 'flex-end' }}>
                {isOwner && <button className="btn ghost sm" onClick={() => setInviteFor(c)}>+ {tr('Mời thêm')}</button>}
                <button
                  className="btn ghost sm"
                  onClick={async () => {
                    if (await uiConfirm(isOwner ? tr('Xoá thử thách này cho mọi người?') : tr('Rời thử thách này?'), { danger: true }))
                      void act(() => del(`/play/challenges/${c.id}`));
                  }}
                >
                  {isOwner ? tr('Xoá') : tr('Rời')}
                </button>
              </div>
            </div>
          );
        })}
      </div>
      {ended.length > 0 && (
        <details>
          <summary className="muted small">{tr('Đã kết thúc ({0})', ended.length)}</summary>
          <div className="col" style={{ gap: 6, marginTop: 8 }}>
            {ended.map((c) => (
              <div key={c.id} className="list-item">
                <span className="grow">{c.progress.percent >= 100 ? '🏆' : '⌛'} {c.name}</span>
                <span className="small muted">{c.progress.value}/{c.target} {tr(kindOf(c.kind).unit)}</span>
              </div>
            ))}
          </div>
        </details>
      )}
      <CreateChallenge open={creating} onClose={() => setCreating(false)} onDone={() => void load()} />
      <FriendPicker
        open={!!inviteFor}
        title={tr('Mời thêm bạn')}
        exclude={inviteFor?.members.map((m) => m.id)}
        onClose={() => setInviteFor(null)}
        onPick={async (ids) => {
          await post(`/play/challenges/${inviteFor!.id}/invite`, { friendIds: ids });
          await load();
        }}
      />
    </div>
  );
}

function CreateChallenge({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: () => void }) {
  const friends = useFriends();
  const [name, setName] = useState('');
  const [kind, setKind] = useState<ChallengeKind>('minutes');
  const [target, setTarget] = useState(300);
  const [days, setDays] = useState(7);
  const [sel, setSel] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!open) return;
    setName('');
    setKind('minutes');
    setTarget(300);
    setDays(7);
    setSel([]);
    setError('');
  }, [open]);
  const k = kindOf(kind);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await post('/play/challenges', { name: name.trim() || `${tr(k.label)} ${target} ${tr(k.unit)}`, kind, target, endsAt: new Date(Date.now() + days * 86_400_000).toISOString(), friendIds: sel });
      onDone();
      onClose();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open={open} onClose={onClose} title={tr('Tạo thử thách')} width={520}>
      <form className="col" style={{ gap: 12 }} onSubmit={submit}>
        <div className="kind-pick">
          {CHALLENGE_KINDS.map((x) => (
            <button
              type="button"
              key={x.id}
              className={`kind-pill ${kind === x.id ? 'on' : ''}`}
              onClick={() => {
                setKind(x.id);
                setTarget(x.def);
              }}
            >
              <span aria-hidden>{x.emoji}</span> {tr(x.label)}
            </button>
          ))}
        </div>
        <label className="field">
          {tr('Tên thử thách')}
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={100} placeholder={`${tr(k.label)} ${target} ${tr(k.unit)}`} />
        </label>
        <div className="row" style={{ gap: 10 }}>
          <label className="field grow">
            {tr('Mục tiêu')} ({tr(k.unit)})
            <input type="number" min={1} max={100000} value={target} onChange={(e) => setTarget(Math.max(1, Number(e.target.value) || 1))} />
          </label>
          <label className="field grow">
            {tr('Thời hạn')}
            <select value={days} onChange={(e) => setDays(Number(e.target.value))}>
              {[1, 3, 7, 14, 30].map((d) => (
                <option key={d} value={d}>{tr('{0} ngày', d)}</option>
              ))}
            </select>
          </label>
        </div>
        <div className="col" style={{ gap: 6 }}>
          <span className="small muted">{tr('Mời bạn bè (không bắt buộc)')}</span>
          {!friends ? (
            <Spinner />
          ) : !friends.length ? (
            <span className="small muted">{tr('Bạn chưa có bạn bè nào. Kết bạn ở mục Bạn bè & xếp hạng nhé.')}</span>
          ) : (
            <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>
              {friends.map((f) => (
                <button type="button" key={f.id} className={`chip ${sel.includes(f.id) ? 'active' : ''}`} onClick={() => setSel((s) => (s.includes(f.id) ? s.filter((x) => x !== f.id) : [...s, f.id]))}>
                  {sel.includes(f.id) ? '✓ ' : ''}
                  {f.name}
                </button>
              ))}
            </div>
          )}
        </div>
        {error && <p className="error-text">{error}</p>}
        <div className="row" style={{ justifyContent: 'flex-end', gap: 8 }}>
          <button type="button" className="btn ghost" onClick={onClose}>{tr('Huỷ')}</button>
          <button className="btn" disabled={busy}>{tr('Tạo thử thách')}</button>
        </div>
      </form>
    </Modal>
  );
}

/* ---------------- Khu vườn chung ---------------- */
type SharedKind = 'sprout' | 'flower' | 'tree';
interface GardenItem {
  id: string;
  code: string;
  name: string;
  ownerId: string;
  ownerName?: string;
  isOwner: boolean;
  pending?: boolean;
  members: string[];
  plots: { i: number; kind: SharedKind }[];
  energyMinutes: number;
  totalFocusMinutes: number;
}
interface GardenDetail extends Omit<GardenItem, 'members' | 'plots'> {
  members: { id: string; name: string; avatarUrl: string | null }[];
  plots: { i: number; kind: SharedKind; stage: number; progress: number }[];
}
export const SHARED_PLANTS: { id: SharedKind; label: string; stages: [string, string, string] }[] = [
  { id: 'sprout', label: 'Cây non', stages: ['🌱', '🌿', '🪴'] },
  { id: 'flower', label: 'Hoa', stages: ['🌱', '🌷', '🌻'] },
  { id: 'tree', label: 'Cây lớn', stages: ['🌱', '🌲', '🌳'] },
];
const PLOTS = 36;
const PLANT_COST = 60;

export function SharedGardensPanel() {
  const [items, setItems] = useState<GardenItem[] | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');
  const load = useCallback(() => get<{ items: GardenItem[] }>('/play/gardens').then((r) => setItems(r.items)).catch((e) => setError(errorMessage(e))), []);
  useEffect(() => void load(), [load]);
  useSocketEvent<{ kind: string }>('play:social', (e) => e.kind === 'garden' && void load());
  if (!items) return <Spinner />;
  if (openId) return <SharedGardenView id={openId} onBack={() => { setOpenId(null); void load(); }} />;
  return (
    <div className="col" style={{ gap: 14 }}>
      <div className="row between" style={{ flexWrap: 'wrap', gap: 10 }}>
        <p className="muted" style={{ margin: 0 }}>{tr('Mỗi phút tập trung của thành viên tích thành năng lượng chung. Đủ {0} phút là trồng được một cây.', PLANT_COST)}</p>
        <button className="btn" onClick={() => setCreating(true)}>+ {tr('Tạo khu vườn')}</button>
      </div>
      {error && <p className="error-text">{error}</p>}
      {!items.length && (
        <div className="social-empty">
          <span aria-hidden>🏡</span>
          <b>{tr('Chưa có khu vườn chung nào')}</b>
          <span className="muted small">{tr('Tạo một khu vườn và mời bạn bè – cả nhóm cùng học để vườn xanh hơn.')}</span>
        </div>
      )}
      <div className="social-grid">
        {items.map((g) => (
          <div key={g.id} className={`social-card col ${g.pending ? 'invite' : ''}`} style={{ alignItems: 'stretch' }}>
            <div className="row" style={{ gap: 10 }}>
              <span className="game-emoji" aria-hidden>{g.plots.length ? '🌳' : '🏡'}</span>
              <div className="col grow" style={{ gap: 2, minWidth: 0 }}>
                <b>{g.name}</b>
                <span className="muted small">
                  {g.pending ? tr('{0} mời bạn tham gia', g.ownerName ?? '') : `${tr('{0} thành viên', g.members.length)} · ${tr('{0} cây', g.plots.length)}`}
                </span>
              </div>
            </div>
            {!g.pending && (
              <div className="garden-mini" aria-hidden>
                {Array.from({ length: PLOTS }, (_, i) => {
                  const p = g.plots.find((x) => x.i === i);
                  return <span key={i}>{p ? SHARED_PLANTS.find((x) => x.id === p.kind)?.stages[2] : ''}</span>;
                })}
              </div>
            )}
            <div className="row between small">
              {!g.pending && <span>⚡ {g.energyMinutes} {tr('phút năng lượng')}</span>}
              {g.pending ? (
                <div className="row" style={{ gap: 6, marginLeft: 'auto' }}>
                  <button className="btn sm" onClick={() => void post('/play/gardens/join', { code: g.code }).then(() => load()).catch((e) => setError(errorMessage(e)))}>{tr('Tham gia')}</button>
                  <button className="btn ghost sm" onClick={() => void del(`/play/gardens/${g.id}`).then(() => load()).catch((e) => setError(errorMessage(e)))}>{tr('Từ chối')}</button>
                </div>
              ) : (
                <button className="btn sm" onClick={() => setOpenId(g.id)}>{tr('Vào vườn')}</button>
              )}
            </div>
          </div>
        ))}
      </div>
      <CreateGarden open={creating} onClose={() => setCreating(false)} onDone={() => void load()} />
    </div>
  );
}

function CreateGarden({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: () => void }) {
  const [name, setName] = useState('');
  const [picking, setPicking] = useState(false);
  useEffect(() => {
    if (open) setName('');
  }, [open]);
  return (
    <>
      <Modal open={open && !picking} onClose={onClose} title={tr('Tạo khu vườn chung')} width={440}>
        <form
          className="col"
          style={{ gap: 12 }}
          onSubmit={(e) => {
            e.preventDefault();
            setPicking(true);
          }}
        >
          <label className="field">
            {tr('Tên khu vườn')}
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} placeholder={tr('Vườn của nhóm học')} autoFocus />
          </label>
          <p className="small muted" style={{ margin: 0 }}>{tr('Bước tiếp theo: chọn ít nhất một người bạn để mời.')}</p>
          <div className="row" style={{ justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn ghost" onClick={onClose}>{tr('Huỷ')}</button>
            <button className="btn">{tr('Tiếp tục')}</button>
          </div>
        </form>
      </Modal>
      <FriendPicker
        open={open && picking}
        title={tr('Mời bạn vào vườn')}
        okLabel={tr('Tạo khu vườn')}
        onClose={() => {
          setPicking(false);
          onClose();
        }}
        onPick={async (ids) => {
          await post('/play/gardens', { name: name.trim().length >= 2 ? name.trim() : tr('Vườn của nhóm học'), friendIds: ids });
          onDone();
        }}
      />
    </>
  );
}

function SharedGardenView({ id, onBack }: { id: string; onBack: () => void }) {
  const [g, setG] = useState<GardenDetail | null>(null);
  const [visits, setVisits] = useState<{ id: string; name: string; minutes: number; sessions: number }[]>([]);
  const [tool, setTool] = useState<SharedKind | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [inviting, setInviting] = useState(false);
  const load = useCallback(async () => {
    try {
      const [d, v] = await Promise.all([get<{ item: GardenDetail }>(`/play/gardens/${id}`), get<{ members: typeof visits }>(`/play/gardens/${id}/visits`)]);
      setG(d.item);
      setVisits(v.members.sort((a, b) => b.minutes - a.minutes));
    } catch (e) {
      setError(errorMessage(e));
    }
  }, [id]);
  useEffect(() => void load(), [load]);
  useSocketEvent<{ kind: string; id: string }>('play:social', (e) => e.kind === 'garden' && e.id === id && void load());
  if (!g) return error ? <p className="error-text">{error}</p> : <Spinner />;
  const canPlant = g.energyMinutes >= PLANT_COST;
  const tap = async (i: number) => {
    setError('');
    if (g.plots.some((p) => p.i === i)) return;
    if (!tool) return setError(canPlant ? tr('Chọn loại cây bên dưới rồi chạm vào ô đất trống.') : tr('Nhóm cần thêm {0} phút tập trung để trồng cây.', PLANT_COST - g.energyMinutes));
    setBusy(true);
    try {
      await post(`/play/gardens/${id}/plant`, { i, kind: tool });
      setTool(null);
      await load();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  const maxMin = Math.max(1, ...visits.map((v) => v.minutes));
  return (
    <div className="col" style={{ gap: 14 }}>
      <div className="row between" style={{ flexWrap: 'wrap', gap: 8 }}>
        <button className="btn ghost sm" onClick={onBack}>← {tr('Khu vườn chung')}</button>
        <div className="row" style={{ gap: 6 }}>
          <button className="btn ghost sm" onClick={() => setInviting(true)}>+ {tr('Mời bạn')}</button>
          <button
            className="btn ghost sm"
            onClick={async () => {
              if (await uiConfirm(g.isOwner ? tr('Xoá khu vườn này cho mọi người?') : tr('Rời khu vườn này?'), { danger: true })) {
                await del(`/play/gardens/${id}`).catch((e) => setError(errorMessage(e)));
                onBack();
              }
            }}
          >
            {g.isOwner ? tr('Xoá vườn') : tr('Rời vườn')}
          </button>
        </div>
      </div>
      <h2 style={{ margin: 0 }}>🏡 {g.name}</h2>
      <div className="garden-stats">
        <div><span className="muted small">{tr('Năng lượng')}</span><b>⚡ {g.energyMinutes}</b></div>
        <div><span className="muted small">{tr('Cây đã trồng')}</span><b>🌳 {g.plots.length}</b></div>
        <div><span className="muted small">{tr('Phút tập trung của nhóm')}</span><b>⏱ {g.totalFocusMinutes}</b></div>
      </div>
      <Progress value={Math.min(1, g.energyMinutes / PLANT_COST)} />
      <span className="small muted">{canPlant ? tr('Đủ năng lượng để trồng {0} cây!', Math.floor(g.energyMinutes / PLANT_COST)) : tr('Còn {0} phút tập trung nữa để trồng cây tiếp theo.', PLANT_COST - g.energyMinutes)}</span>
      <div className="shared-garden-grid" aria-busy={busy}>
        {Array.from({ length: PLOTS }, (_, i) => {
          const p = g.plots.find((x) => x.i === i);
          const plant = p && SHARED_PLANTS.find((x) => x.id === p.kind);
          return (
            <button key={i} className={`plot ${p ? 'filled' : ''} ${tool && !p ? 'target' : ''}`} onClick={() => void tap(i)} disabled={busy} title={p ? `${tr(plant?.label ?? '')} · ${tr('Giai đoạn {0}/3', p.stage)}` : tr('Ô đất trống')}>
              {plant ? plant.stages[Math.max(0, p!.stage - 1)] : ''}
            </button>
          );
        })}
      </div>
      <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
        {SHARED_PLANTS.map((x) => (
          <button key={x.id} className={`kind-pill ${tool === x.id ? 'on' : ''}`} disabled={!canPlant} onClick={() => setTool(tool === x.id ? null : x.id)}>
            <span aria-hidden>{x.stages[2]}</span> {tr(x.label)} · {PLANT_COST} {tr('phút')}
          </button>
        ))}
      </div>
      <span className="small muted">{tr('Cây lớn dần theo tổng phút tập trung của cả nhóm (mỗi giai đoạn 60 phút).')}</span>
      {error && <p className="error-text">{error}</p>}
      <section className="card col" style={{ gap: 8 }}>
        <h3 style={{ margin: 0 }}>{tr('Đóng góp của thành viên')}</h3>
        {!visits.length ? (
          <p className="muted small">{tr('Chưa ai đóng góp. Hoàn thành một phiên tập trung để bắt đầu!')}</p>
        ) : (
          visits.map((v) => (
            <div key={v.id} className="col" style={{ gap: 4 }}>
              <div className="row between small"><b>{v.name}</b><span>{v.minutes} {tr('phút')} · {v.sessions} {tr('phiên')}</span></div>
              <Progress value={v.minutes / maxMin} />
            </div>
          ))
        )}
        <span className="small muted">{tr('Thành viên')}: {g.members.map((m) => m.name).join(', ')}</span>
      </section>
      <FriendPicker
        open={inviting}
        title={tr('Mời bạn vào vườn')}
        exclude={g.members.map((m) => m.id)}
        onClose={() => setInviting(false)}
        onPick={async (ids) => {
          await post(`/play/gardens/${id}/invite`, { friendIds: ids });
        }}
      />
    </div>
  );
}
