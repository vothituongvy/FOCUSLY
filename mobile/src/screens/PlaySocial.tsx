/**
 * Nội dung xã hội của "Chơi cùng nhau" trên app: Thử thách tập trung, Khu vườn chung, chọn bạn bè để mời.
 * Cùng API với web: /play/challenges, /play/gardens, /social/friends.
 */
import React, { useCallback, useEffect, useState } from 'react';
import { Keyboard, Modal, Pressable, ScrollView, View } from 'react-native';
import { Text, TextInput } from '../components/AppText';
import { Button, Card, Chip, Chips, dismissKeyboardOr, H3, ModalKeyboard, Muted, ProgressBar, Row, s } from '../components/ui';
import { showAlert } from '../components/Dialog';
import { api, errorMessage } from '../api/client';
import { onSocket } from '../socket';
import { colors, fonts } from '../theme';
import { tr } from '../i18n';

const TONE = '#ef6f6c';
export interface FriendLite {
  id: string;
  name: string;
}

export function useFriends() {
  const [friends, setFriends] = useState<FriendLite[] | null>(null);
  useEffect(() => {
    api<{ items: (FriendLite & { status: string })[] }>('/social/friends')
      .then((r) => setFriends(r.items.filter((f) => f.status === 'accepted')))
      .catch(() => setFriends([]));
  }, []);
  return friends;
}

function Sheet({ open, title, onClose, children }: { open: boolean; title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={onClose}>
      <ModalKeyboard>
      <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' }} onPress={dismissKeyboardOr(onClose)}>
        <Pressable onPress={() => Keyboard.dismiss()} style={{ backgroundColor: colors.surface, borderTopLeftRadius: 18, borderTopRightRadius: 18, maxHeight: '85%', padding: 16, gap: 12 }}>
          <Row style={{ flexWrap: 'nowrap' }}>
            <Text style={{ flex: 1, fontSize: 18, fontWeight: '800', color: colors.text, fontFamily: fonts.display }}>{title}</Text>
            <Button small variant="ghost" title="✕" onPress={onClose} />
          </Row>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 12, paddingBottom: 12 }}>
            {children}
          </ScrollView>
        </Pressable>
      </Pressable>
      </ModalKeyboard>
    </Modal>
  );
}

function FriendChips({ friends, sel, setSel }: { friends: FriendLite[] | null; sel: string[]; setSel: (v: string[]) => void }) {
  if (!friends) return <Muted>{tr('Đang tải…')}</Muted>;
  if (!friends.length) return <Muted>{tr('Bạn chưa có bạn bè nào. Kết bạn ở mục Bạn bè & xếp hạng nhé.')}</Muted>;
  return (
    <Chips wrap>
      {friends.map((f) => (
        <Chip key={f.id} label={`${sel.includes(f.id) ? '✓ ' : ''}${f.name}`} active={sel.includes(f.id)} onPress={() => setSel(sel.includes(f.id) ? sel.filter((x) => x !== f.id) : [...sel, f.id])} />
      ))}
    </Chips>
  );
}

/** Hộp chọn bạn bè để mời */
export function FriendPicker({ open, title, exclude = [], okLabel, header, onClose, onPick }: { open: boolean; title: string; exclude?: string[]; okLabel?: string; header?: React.ReactNode; onClose: () => void; onPick: (ids: string[]) => Promise<void> }) {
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
  const list = friends?.filter((f) => !exclude.includes(f.id)) ?? null;
  return (
    <Sheet open={open} title={title} onClose={onClose}>
      {header}
      {list && !list.length && friends?.length ? <Muted>{tr('Tất cả bạn bè đã có trong danh sách.')}</Muted> : <FriendChips friends={list} sel={sel} setSel={setSel} />}
      {!!error && <Text style={s.error}>{error}</Text>}
      <Button
        title={`${okLabel ?? tr('Gửi lời mời')}${sel.length ? ` (${sel.length})` : ''}`}
        disabled={!sel.length || busy}
        loading={busy}
        onPress={async () => {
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
      />
    </Sheet>
  );
}

/* ---------------- Thử thách tập trung ---------------- */
type ChallengeKind = 'minutes' | 'sessions' | 'streak' | 'tasks' | 'group_hours';
interface Challenge {
  id: string;
  name: string;
  kind: ChallengeKind;
  target: number;
  endsAt: string;
  ownerId: string;
  accepted: boolean;
  members: { id: string; name: string; accepted: boolean }[];
  progress: { value: number; target: number; percent: number };
}
const KINDS: { id: ChallengeKind; emoji: string; label: string; unit: string; def: number }[] = [
  { id: 'minutes', emoji: '⏱', label: 'Tổng phút tập trung', unit: 'phút', def: 300 },
  { id: 'sessions', emoji: '✅', label: 'Số phiên hoàn thành', unit: 'phiên', def: 10 },
  { id: 'streak', emoji: '🔥', label: 'Chuỗi ngày học liên tiếp', unit: 'ngày', def: 5 },
  { id: 'tasks', emoji: '📝', label: 'Số việc hoàn thành', unit: 'việc', def: 10 },
  { id: 'group_hours', emoji: '🤝', label: 'Cả nhóm cùng góp phút', unit: 'phút', def: 600 },
];
const kindOf = (k: ChallengeKind) => KINDS.find((x) => x.id === k) ?? KINDS[0];
const daysLeft = (iso: string) => Math.ceil((new Date(iso).getTime() - Date.now()) / 86_400_000);

function Emoji({ children }: { children: string }) {
  return (
    <View style={{ width: 42, height: 42, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: TONE + '26' }}>
      <Text style={{ fontSize: 22 }}>{children}</Text>
    </View>
  );
}

export function ChallengesPanel({ userId }: { userId: string }) {
  const [items, setItems] = useState<Challenge[] | null>(null);
  const [error, setError] = useState('');
  const [creating, setCreating] = useState(false);
  const [inviteFor, setInviteFor] = useState<Challenge | null>(null);
  const load = useCallback(() => api<{ items: Challenge[] }>('/play/challenges').then((r) => setItems(r.items)).catch((e) => setError(errorMessage(e))), []);
  useEffect(() => {
    void load();
    return onSocket('session:ended', () => void load());
  }, [load]);
  const act = async (fn: () => Promise<unknown>) => {
    setError('');
    try {
      await fn();
      await load();
    } catch (e) {
      setError(errorMessage(e));
    }
  };
  if (!items) return <Muted>{tr('Đang tải…')}</Muted>;
  const invites = items.filter((c) => !c.accepted && daysLeft(c.endsAt) > 0);
  const active = items.filter((c) => c.accepted && daysLeft(c.endsAt) > 0);
  return (
    <View style={{ gap: 10 }}>
      <Muted>{tr('Đặt mục tiêu cùng bạn bè – tiến độ tự cập nhật sau mỗi phiên tập trung.')}</Muted>
      <Button title={`+ ${tr('Tạo thử thách')}`} onPress={() => setCreating(true)} />
      {!!error && <Text style={s.error}>{error}</Text>}
      {invites.map((c) => (
        <Card key={c.id} style={{ gap: 8, borderStyle: 'dashed', borderColor: TONE }}>
          <Row style={{ flexWrap: 'nowrap' }}>
            <Emoji>{kindOf(c.kind).emoji}</Emoji>
            <View style={{ flex: 1 }}>
              <Text style={{ color: colors.text, fontWeight: '800' }}>📨 {c.name}</Text>
              <Muted>{tr(kindOf(c.kind).label)} · {c.target} {tr(kindOf(c.kind).unit)} · {tr('còn {0} ngày', daysLeft(c.endsAt))}</Muted>
            </View>
          </Row>
          <Row>
            <Button small title={tr('Tham gia')} onPress={() => void act(() => api(`/play/challenges/${c.id}/join`, { method: 'POST' }))} />
            <Button small variant="ghost" title={tr('Từ chối')} onPress={() => void act(() => api(`/play/challenges/${c.id}`, { method: 'DELETE' }))} />
          </Row>
        </Card>
      ))}
      {!active.length && !invites.length && (
        <Card style={{ alignItems: 'center', gap: 4 }}>
          <Text style={{ fontSize: 34 }}>🏁</Text>
          <Text style={{ color: colors.text, fontWeight: '800' }}>{tr('Chưa có thử thách nào')}</Text>
          <Muted style={{ textAlign: 'center' }}>{tr('Rủ bạn bè cùng đặt mục tiêu: 5 giờ tập trung trong tuần, 10 phiên, hay chuỗi 7 ngày học liên tiếp.')}</Muted>
        </Card>
      )}
      {active.map((c) => {
        const k = kindOf(c.kind);
        const isOwner = c.ownerId === userId;
        const done = c.progress.percent >= 100;
        return (
          <Card key={c.id} style={{ gap: 8 }}>
            <Row style={{ flexWrap: 'nowrap' }}>
              <Emoji>{done ? '🏆' : k.emoji}</Emoji>
              <View style={{ flex: 1 }}>
                <Text style={{ color: colors.text, fontWeight: '800', fontSize: 15 }}>{c.name}</Text>
                <Muted>{tr(k.label)} · {tr('còn {0} ngày', daysLeft(c.endsAt))}</Muted>
              </View>
              <Text style={{ color: colors.text, fontWeight: '800' }}>{c.progress.percent}%</Text>
            </Row>
            <ProgressBar value={c.progress.percent / 100} color={done ? colors.marker : TONE} />
            <Muted>
              {c.kind === 'group_hours' ? tr('Cả nhóm') : tr('Bạn')}: {c.progress.value}/{c.target} {tr(k.unit)} · {c.members.map((m) => `${m.accepted ? '' : '⏳'}${m.id === userId ? tr('Bạn') : m.name}`).join(', ')}
            </Muted>
            <Row>
              {isOwner && <Button small variant="secondary" title={`+ ${tr('Mời thêm')}`} onPress={() => setInviteFor(c)} />}
              <Button
                small
                variant="ghost"
                title={isOwner ? tr('Xoá') : tr('Rời')}
                onPress={() =>
                  showAlert(isOwner ? tr('Xoá thử thách này cho mọi người?') : tr('Rời thử thách này?'), undefined, [
                    { text: tr('Huỷ'), style: 'cancel' },
                    { text: isOwner ? tr('Xoá') : tr('Rời'), style: 'destructive', onPress: () => void act(() => api(`/play/challenges/${c.id}`, { method: 'DELETE' })) },
                  ])
                }
              />
            </Row>
          </Card>
        );
      })}
      <CreateChallenge open={creating} onClose={() => setCreating(false)} onDone={() => void load()} />
      <FriendPicker
        open={!!inviteFor}
        title={tr('Mời thêm bạn')}
        exclude={inviteFor?.members.map((m) => m.id)}
        onClose={() => setInviteFor(null)}
        onPick={async (ids) => {
          await api(`/play/challenges/${inviteFor!.id}/invite`, { method: 'POST', body: { friendIds: ids } });
          await load();
        }}
      />
    </View>
  );
}

function CreateChallenge({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: () => void }) {
  const friends = useFriends();
  const [name, setName] = useState('');
  const [kind, setKind] = useState<ChallengeKind>('minutes');
  const [target, setTarget] = useState('300');
  const [days, setDays] = useState(7);
  const [sel, setSel] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!open) return;
    setName('');
    setKind('minutes');
    setTarget('300');
    setDays(7);
    setSel([]);
    setError('');
  }, [open]);
  const k = kindOf(kind);
  const input = { color: colors.text, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 10, paddingVertical: 8, borderRadius: 10 };
  return (
    <Sheet open={open} title={tr('Tạo thử thách')} onClose={onClose}>
      <Chips wrap>
        {KINDS.map((x) => (
          <Chip key={x.id} label={`${x.emoji} ${tr(x.label)}`} active={kind === x.id} onPress={() => { setKind(x.id); setTarget(String(x.def)); }} />
        ))}
      </Chips>
      <Text style={{ color: colors.text, fontWeight: '700' }}>{tr('Tên thử thách')}</Text>
      <TextInput value={name} onChangeText={setName} maxLength={100} placeholder={`${tr(k.label)} ${target} ${tr(k.unit)}`} placeholderTextColor={colors.text2} style={input} />
      <Text style={{ color: colors.text, fontWeight: '700' }}>{tr('Mục tiêu')} ({tr(k.unit)})</Text>
      <TextInput value={target} onChangeText={(v) => setTarget(v.replace(/[^0-9]/g, ''))} keyboardType="number-pad" maxLength={6} style={input} />
      <Text style={{ color: colors.text, fontWeight: '700' }}>{tr('Thời hạn')}</Text>
      <Chips wrap>
        {[1, 3, 7, 14, 30].map((d) => (
          <Chip key={d} label={tr('{0} ngày', d)} active={days === d} onPress={() => setDays(d)} />
        ))}
      </Chips>
      <Text style={{ color: colors.text, fontWeight: '700' }}>{tr('Mời bạn bè (không bắt buộc)')}</Text>
      <FriendChips friends={friends} sel={sel} setSel={setSel} />
      {!!error && <Text style={s.error}>{error}</Text>}
      <Button
        title={tr('Tạo thử thách')}
        loading={busy}
        disabled={busy || !Number(target)}
        onPress={async () => {
          setBusy(true);
          setError('');
          try {
            const t = Math.max(1, Number(target) || 1);
            await api('/play/challenges', { method: 'POST', body: { name: name.trim() || `${tr(k.label)} ${t} ${tr(k.unit)}`, kind, target: t, endsAt: new Date(Date.now() + days * 86_400_000).toISOString(), friendIds: sel } });
            onDone();
            onClose();
          } catch (e) {
            setError(errorMessage(e));
          } finally {
            setBusy(false);
          }
        }}
      />
    </Sheet>
  );
}

/* ---------------- Khu vườn chung ---------------- */
type SharedKind = 'sprout' | 'flower' | 'tree';
interface GardenItem {
  id: string;
  code: string;
  name: string;
  ownerName?: string;
  isOwner: boolean;
  pending?: boolean;
  members: string[];
  plots: { i: number; kind: SharedKind }[];
  energyMinutes: number;
}
interface GardenDetail {
  id: string;
  name: string;
  isOwner: boolean;
  members: { id: string; name: string }[];
  plots: { i: number; kind: SharedKind; stage: number }[];
  energyMinutes: number;
  totalFocusMinutes: number;
}
const PLANTS: { id: SharedKind; label: string; stages: [string, string, string] }[] = [
  { id: 'sprout', label: 'Cây non', stages: ['🌱', '🌿', '🪴'] },
  { id: 'flower', label: 'Hoa', stages: ['🌱', '🌷', '🌻'] },
  { id: 'tree', label: 'Cây lớn', stages: ['🌱', '🌲', '🌳'] },
];
const PLOTS = 36;
const COST = 60;
const GREEN = '#7a9a3a';

export function SharedGardensPanel() {
  const [items, setItems] = useState<GardenItem[] | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const load = useCallback(() => api<{ items: GardenItem[] }>('/play/gardens').then((r) => setItems(r.items)).catch((e) => setError(errorMessage(e))), []);
  useEffect(() => {
    void load();
    return onSocket('play:social', (p) => (p as { kind?: string })?.kind === 'garden' && void load());
  }, [load]);
  if (!items) return <Muted>{tr('Đang tải…')}</Muted>;
  if (openId) return <SharedGardenView id={openId} onBack={() => { setOpenId(null); void load(); }} />;
  const act = (fn: () => Promise<unknown>) => fn().then(() => load()).catch((e) => setError(errorMessage(e)));
  return (
    <View style={{ gap: 10 }}>
      <Muted>{tr('Mỗi phút tập trung của thành viên tích thành năng lượng chung. Đủ {0} phút là trồng được một cây.', COST)}</Muted>
      <Button title={`+ ${tr('Tạo khu vườn')}`} onPress={() => { setName(''); setCreating(true); }} />
      {!!error && <Text style={s.error}>{error}</Text>}
      {!items.length && (
        <Card style={{ alignItems: 'center', gap: 4 }}>
          <Text style={{ fontSize: 34 }}>🏡</Text>
          <Text style={{ color: colors.text, fontWeight: '800' }}>{tr('Chưa có khu vườn chung nào')}</Text>
          <Muted style={{ textAlign: 'center' }}>{tr('Tạo một khu vườn và mời bạn bè – cả nhóm cùng học để vườn xanh hơn.')}</Muted>
        </Card>
      )}
      {items.map((g) => (
        <Pressable key={g.id} disabled={g.pending} onPress={() => setOpenId(g.id)}>
          <Card style={{ gap: 8, ...(g.pending ? { borderStyle: 'dashed' as const, borderColor: TONE } : null) }}>
            <Row style={{ flexWrap: 'nowrap' }}>
              <Emoji>{g.plots.length ? '🌳' : '🏡'}</Emoji>
              <View style={{ flex: 1 }}>
                <Text style={{ color: colors.text, fontWeight: '800', fontSize: 15 }}>{g.name}</Text>
                <Muted>{g.pending ? tr('{0} mời bạn tham gia', g.ownerName ?? '') : `${tr('{0} thành viên', g.members.length)} · ${tr('{0} cây', g.plots.length)} · ⚡ ${g.energyMinutes}`}</Muted>
              </View>
              {!g.pending && <Text style={{ color: colors.text2, fontSize: 18 }}>›</Text>}
            </Row>
            {g.pending && (
              <Row>
                <Button small title={tr('Tham gia')} onPress={() => void act(() => api('/play/gardens/join', { method: 'POST', body: { code: g.code } }))} />
                <Button small variant="ghost" title={tr('Từ chối')} onPress={() => void act(() => api(`/play/gardens/${g.id}`, { method: 'DELETE' }))} />
              </Row>
            )}
          </Card>
        </Pressable>
      ))}
      <FriendPicker
        open={creating}
        title={tr('Tạo khu vườn chung')}
        okLabel={tr('Tạo khu vườn')}
        header={
          <>
            <Text style={{ color: colors.text, fontWeight: '700' }}>{tr('Tên khu vườn')}</Text>
            <TextInput value={name} onChangeText={setName} maxLength={80} placeholder={tr('Vườn của nhóm học')} placeholderTextColor={colors.text2} style={{ color: colors.text, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 10, paddingVertical: 8, borderRadius: 10 }} />
            <Text style={{ color: colors.text, fontWeight: '700' }}>{tr('Chọn ít nhất một người bạn để mời')}</Text>
          </>
        }
        onClose={() => setCreating(false)}
        onPick={async (ids) => {
          await api('/play/gardens', { method: 'POST', body: { name: name.trim().length >= 2 ? name.trim() : tr('Vườn của nhóm học'), friendIds: ids } });
          await load();
        }}
      />
    </View>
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
      const [d, v] = await Promise.all([api<{ item: GardenDetail }>(`/play/gardens/${id}`), api<{ members: { id: string; name: string; minutes: number; sessions: number }[] }>(`/play/gardens/${id}/visits`)]);
      setG(d.item);
      setVisits(v.members.sort((a, b) => b.minutes - a.minutes));
    } catch (e) {
      setError(errorMessage(e));
    }
  }, [id]);
  useEffect(() => {
    void load();
    return onSocket('play:social', (p) => {
      const e = p as { kind?: string; id?: string };
      if (e?.kind === 'garden' && e.id === id) void load();
    });
  }, [id, load]);
  if (!g) return error ? <Text style={s.error}>{error}</Text> : <Muted>{tr('Đang tải…')}</Muted>;
  const canPlant = g.energyMinutes >= COST;
  const tap = async (i: number) => {
    setError('');
    if (g.plots.some((p) => p.i === i)) return;
    if (!tool) return setError(canPlant ? tr('Chọn loại cây bên dưới rồi chạm vào ô đất trống.') : tr('Nhóm cần thêm {0} phút tập trung để trồng cây.', COST - g.energyMinutes));
    setBusy(true);
    try {
      await api(`/play/gardens/${id}/plant`, { method: 'POST', body: { i, kind: tool } });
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
    <View style={{ gap: 10 }}>
      <Row>
        <Button small variant="ghost" title={`← ${tr('Khu vườn chung')}`} onPress={onBack} />
        <View style={{ flex: 1 }} />
        <Button small variant="secondary" title={`+ ${tr('Mời bạn')}`} onPress={() => setInviting(true)} />
      </Row>
      <H3>🏡 {g.name}</H3>
      <Row style={{ flexWrap: 'nowrap' }}>
        {([[`⚡ ${g.energyMinutes}`, tr('Năng lượng')], [`🌳 ${g.plots.length}`, tr('Cây đã trồng')], [`⏱ ${g.totalFocusMinutes}`, tr('Phút của nhóm')]] as const).map(([v, l]) => (
          <View key={l} style={{ flex: 1, padding: 10, borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface }}>
            <Text style={{ color: colors.text, fontWeight: '800', fontSize: 16 }}>{v}</Text>
            <Muted style={{ fontSize: 11 }}>{l}</Muted>
          </View>
        ))}
      </Row>
      <ProgressBar value={Math.min(1, g.energyMinutes / COST)} color={GREEN} />
      <Muted>{canPlant ? tr('Đủ năng lượng để trồng {0} cây!', Math.floor(g.energyMinutes / COST)) : tr('Còn {0} phút tập trung nữa để trồng cây tiếp theo.', COST - g.energyMinutes)}</Muted>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 5, padding: 8, borderRadius: 14, backgroundColor: GREEN + '29' }}>
        {Array.from({ length: PLOTS }, (_, i) => {
          const p = g.plots.find((x) => x.i === i);
          const plant = p && PLANTS.find((x) => x.id === p.kind);
          return (
            <Pressable key={i} disabled={busy} onPress={() => void tap(i)} style={{ width: '15.3%', aspectRatio: 1, borderRadius: 9, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderStyle: p ? 'solid' : 'dashed', borderColor: tool && !p ? colors.text : GREEN + '99', backgroundColor: p ? GREEN + '38' : 'rgba(160,120,70,0.14)' }}>
              <Text style={{ fontSize: 22 }}>{plant ? plant.stages[Math.max(0, p!.stage - 1)] : ''}</Text>
            </Pressable>
          );
        })}
      </View>
      <Chips wrap>
        {PLANTS.map((x) => (
          <Chip key={x.id} label={`${x.stages[2]} ${tr(x.label)} · ${COST} ${tr('phút')}`} active={tool === x.id} onPress={() => (canPlant ? setTool(tool === x.id ? null : x.id) : setError(tr('Nhóm cần thêm {0} phút tập trung để trồng cây.', COST - g.energyMinutes)))} />
        ))}
      </Chips>
      <Muted style={{ fontSize: 12 }}>{tr('Cây lớn dần theo tổng phút tập trung của cả nhóm (mỗi giai đoạn 60 phút).')}</Muted>
      {!!error && <Text style={s.error}>{error}</Text>}
      <Card style={{ gap: 8 }}>
        <H3>{tr('Đóng góp của thành viên')}</H3>
        {!visits.length ? (
          <Muted>{tr('Chưa ai đóng góp. Hoàn thành một phiên tập trung để bắt đầu!')}</Muted>
        ) : (
          visits.map((v) => (
            <View key={v.id} style={{ gap: 4 }}>
              <Row style={{ flexWrap: 'nowrap' }}>
                <Text style={{ flex: 1, color: colors.text, fontWeight: '700' }}>{v.name}</Text>
                <Muted>{v.minutes} {tr('phút')} · {v.sessions} {tr('phiên')}</Muted>
              </Row>
              <ProgressBar value={v.minutes / maxMin} color={GREEN} />
            </View>
          ))
        )}
        <Muted style={{ fontSize: 12 }}>{tr('Thành viên')}: {g.members.map((m) => m.name).join(', ')}</Muted>
      </Card>
      <Button
        variant="ghost"
        title={g.isOwner ? tr('Xoá vườn') : tr('Rời vườn')}
        onPress={() =>
          showAlert(g.isOwner ? tr('Xoá khu vườn này cho mọi người?') : tr('Rời khu vườn này?'), undefined, [
            { text: tr('Huỷ'), style: 'cancel' },
            { text: g.isOwner ? tr('Xoá') : tr('Rời'), style: 'destructive', onPress: () => void api(`/play/gardens/${id}`, { method: 'DELETE' }).then(onBack).catch((e) => setError(errorMessage(e))) },
          ])
        }
      />
      <FriendPicker
        open={inviting}
        title={tr('Mời bạn vào vườn')}
        exclude={g.members.map((m) => m.id)}
        onClose={() => setInviting(false)}
        onPick={async (ids) => {
          await api(`/play/gardens/${id}/invite`, { method: 'POST', body: { friendIds: ids } });
        }}
      />
    </View>
  );
}
