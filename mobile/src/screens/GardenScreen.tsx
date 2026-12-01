import React, { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Text } from '../components/AppText';
import { api, errorMessage } from '../api/client';
import { useApi } from '../components/useApi';
import { onSocket } from '../socket';
import { colors } from '../theme';
import { Button, Card, H3, Muted, Row, Screen, s } from '../components/ui';
import { tr } from '../i18n';

/** 🌱 Focus Garden – trồng cây bằng hạt giống nhận từ các phiên tập trung (≥ 20 phút) */
interface Plot {
  i: number;
  type: 'plant' | 'decor';
  kind: string;
  stage: 1 | 2 | 3;
  emoji: string;
  progress: number;
  minutesToNext: number;
}
interface GardenView {
  size: number;
  seeds: number;
  totalMinutes: number;
  grownCount: number;
  plots: Plot[];
  plants: { id: string; emoji: string; name: string }[];
  decor: { id: string; emoji: string; name: string; need: number; unlocked: boolean }[];
  rules: { seedMinMinutes: number };
}

export function GardenScreen({ embedded = false }: { embedded?: boolean } = {}) {
  const Wrap = embedded ? EmbeddedWrap : Screen;
  const nav = useNavigation<{ navigate: (s: string, p?: object) => void }>();
  const g = useApi<GardenView>('/garden');
  const [tool, setTool] = useState<{ type: 'plant' | 'decor'; kind: string } | null>(null);
  const [info, setInfo] = useState<Plot | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const a = onSocket('garden:changed', () => void g.reload());
    const b = onSocket('session:updated', () => void g.reload());
    return () => {
      a();
      b();
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  if (!g.data) return <Wrap>{g.error ? <Text style={s.error}>{g.error}</Text> : <Muted>{tr('Đang tải…')}</Muted>}</Wrap>;
  const v = g.data;
  const byIndex = new Map(v.plots.map((p) => [p.i, p]));

  const tap = async (i: number) => {
    setError('');
    const p = byIndex.get(i);
    if (p) return setInfo(p);
    setInfo(null);
    if (!tool) return setError(v.seeds ? tr('Chọn một loại cây hoặc đồ trang trí bên dưới rồi chạm vào ô đất trống.') : tr('Hoàn thành một phiên tập trung từ {0} phút để nhận hạt giống.', v.rules.seedMinMinutes));
    setBusy(true);
    try {
      const r = await api<GardenView>(tool.type === 'plant' ? '/garden/plant' : '/garden/decorate', { method: 'POST', body: { i, kind: tool.kind } });
      g.setData(r);
      if (tool.type === 'decor' || r.seeds <= 0) setTool(null);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Wrap>
      <Muted>{tr('Mỗi phiên tập trung hoàn thành từ {0} phút cho bạn 1 hạt giống. Cây lớn dần khi bạn học tiếp – và không bao giờ héo.', v.rules.seedMinMinutes)}</Muted>
      <Row style={{ flexWrap: 'nowrap' }}>
        {(
          [
            [`🌰 ${v.seeds}`, tr('Hạt giống')],
            [`🌳 ${v.grownCount}`, tr('Cây trưởng thành')],
            [`⏱ ${v.totalMinutes}`, tr('Phút tập trung')],
          ] as const
        ).map(([val, label]) => (
          <Card key={label} style={{ flex: 1, padding: 10, gap: 2, alignItems: 'center' }}>
            <Text style={{ fontWeight: '800', fontSize: 18, color: colors.text }}>{val}</Text>
            <Muted style={{ fontSize: 11.5, textAlign: 'center' }}>{label}</Muted>
          </Card>
        ))}
      </Row>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', padding: 8, borderRadius: 18, backgroundColor: '#7fc46b', borderWidth: 2, borderColor: '#4f8a3f' }}>
        {Array.from({ length: v.size }, (_, i) => {
          const p = byIndex.get(i);
          return (
            <View key={i} style={{ width: `${100 / 6}%`, aspectRatio: 1, padding: 3 }}>
              <Pressable
                onPress={() => void tap(i)}
                disabled={busy}
                accessibilityRole="button"
                accessibilityLabel={p ? p.emoji : tr('Ô đất trống')}
                style={{ flex: 1, borderRadius: 9, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', backgroundColor: p?.type === 'decor' ? '#a7dc93' : '#a6764d', borderWidth: tool && !p ? 1.5 : 0, borderColor: colors.marker }}
              >
                {p ? <Text style={{ fontSize: p.stage === 1 ? 18 : p.stage === 2 ? 22 : 28 }}>{p.emoji}</Text> : tool ? <Text style={{ color: 'rgba(255,255,255,0.75)', fontSize: 18, fontWeight: '800' }}>+</Text> : null}
                {p?.type === 'plant' && p.stage < 3 && <View style={{ position: 'absolute', left: 0, bottom: 0, height: 3, width: `${p.progress * 100}%`, backgroundColor: colors.marker }} />}
              </Pressable>
            </View>
          );
        })}
      </View>
      {!!error && <Text style={s.error}>{error}</Text>}
      {tool && <Muted>👉 {tr('Chạm vào ô đất trống để đặt.')}</Muted>}

      {info && (
        <Card style={{ gap: 6 }}>
          <Row style={{ flexWrap: 'nowrap' }}>
            <Text style={{ flex: 1, fontWeight: '700', color: colors.text }}>
              {info.emoji} {info.type === 'plant' ? (info.stage === 3 ? tr('Đã trưởng thành') : info.stage === 2 ? tr('Cây non') : tr('Mầm')) : tr('Đồ trang trí')}
            </Text>
            <Pressable onPress={() => setInfo(null)} hitSlop={8}>
              <Text style={{ color: colors.muted }}>✕</Text>
            </Pressable>
          </Row>
          {info.type === 'plant' && info.stage < 3 && <Muted>{tr('Học thêm {0} phút để cây lớn tiếp.', info.minutesToNext)}</Muted>}
          {info.type === 'decor' && (
            <Button
              small
              variant="ghost"
              icon="trash"
              title={tr('Cất đi')}
              onPress={() =>
                void api<GardenView>(`/garden/decor/${info.i}`, { method: 'DELETE' })
                  .then((r) => (g.setData(r), setInfo(null)))
                  .catch((e) => setError(errorMessage(e)))
              }
            />
          )}
        </Card>
      )}

      <Card style={{ gap: 8 }}>
        <H3>{v.seeds ? `${tr('Trồng cây')} · ${tr('còn {0} hạt', v.seeds)}` : tr('Trồng cây')}</H3>
        {v.seeds ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {v.plants.map((p) => (
              <Pick key={p.id} emoji={p.emoji} label={tr(p.name)} on={tool?.kind === p.id} onPress={() => setTool(tool?.kind === p.id ? null : { type: 'plant', kind: p.id })} />
            ))}
          </View>
        ) : (
          <>
            <Muted>{tr('Chưa có hạt giống. Hoàn thành một phiên tập trung từ {0} phút để nhận hạt.', v.rules.seedMinMinutes)}</Muted>
            <Button small variant="marker" icon="focus" title={tr('Bắt đầu học')} onPress={() => nav.navigate('Tabs', { screen: 'Focus' })} />
          </>
        )}
      </Card>
      <Card style={{ gap: 8 }}>
        <H3>{tr('Trang trí')}</H3>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {v.decor.map((d) => (
            <Pick key={d.id} emoji={d.unlocked ? d.emoji : '🔒'} label={d.unlocked ? tr(d.name) : tr('{0} cây', d.need)} on={tool?.kind === d.id} disabled={!d.unlocked} onPress={() => setTool(tool?.kind === d.id ? null : { type: 'decor', kind: d.id })} />
          ))}
        </View>
        <Muted style={{ fontSize: 12 }}>{tr('Đồ trang trí mở khoá theo số cây trưởng thành. Đặt lại ở ô khác để dời chỗ.')}</Muted>
      </Card>
    </Wrap>
  );
}

/** Khi nhúng vào tab Khu vườn của màn Trò chơi: không bọc Screen (đã có cuộn bên ngoài) */
function EmbeddedWrap({ children }: { children: React.ReactNode }) {
  return <View style={{ gap: 14 }}>{children}</View>;
}

function Pick({ emoji, label, on, disabled, onPress }: { emoji: string; label: string; on?: boolean; disabled?: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ selected: on, disabled }}
      style={{ width: '23.5%', alignItems: 'center', gap: 2, paddingVertical: 8, borderRadius: 10, borderWidth: 1.5, borderColor: on ? colors.text : colors.borderStrong, backgroundColor: on ? colors.markerSoft : colors.surface, opacity: disabled ? 0.5 : 1 }}
    >
      <Text style={{ fontSize: 24 }}>{emoji}</Text>
      <Text numberOfLines={1} style={{ fontSize: 11, color: colors.text }}>
        {label}
      </Text>
    </Pressable>
  );
}
