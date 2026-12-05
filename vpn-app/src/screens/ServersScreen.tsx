import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useApp } from '../core/store';
import { Card, Chip, Dim, Empty, Label, T, Title } from '../components/Ui';
import Screen from '../components/Screen';
import Btn from '../components/Btn';
import Icon from '../components/Icon';
import { c, space } from '../theme';
import { t } from '../i18n';
import { MODE_ICON, modeOf } from '../core/servers';
import { Mode, Server } from '../core/types';

export default function ServersScreen() {
  const { servers, server, setServer, status, refreshAll } = useApp();
  const [refreshing, setRefreshing] = useState(false);
  const locked = status !== 'disconnected' && status !== 'error';
  const refresh = async () => { setRefreshing(true); await refreshAll(); setRefreshing(false); };

  const group = (m: Mode) => {
    const list = servers.filter((s) => modeOf(s) === m);
    if (!list.length) return null;
    return (
      <View key={m} style={{ marginBottom: space.lg }}>
        <Label>{t(`servers.${m}Title`)}</Label>
        <Dim style={{ marginBottom: space.md }}>{t(`servers.${m}Sub`)}</Dim>
        {list.map((s: Server) => {
          const sel = server.id === s.id;
          return (
            <Pressable key={s.id} disabled={locked} onPress={() => setServer(s)} accessibilityRole="radio" accessibilityState={{ selected: sel, disabled: locked }} accessibilityLabel={s.name}>
              <Card tone={sel ? 'accent' : undefined} style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, opacity: locked && !sel ? 0.5 : 1, backgroundColor: sel ? c.glassStrong : c.glass }}>
                <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: 'rgba(43,208,224,0.14)', alignItems: 'center', justifyContent: 'center' }}><Icon name={MODE_ICON[m]} size={20} color={c.cyan} /></View>
                <View style={{ flex: 1 }}><T v="bodyStrong" numberOfLines={1}>{s.name}</T>{sel && <Chip label={t('servers.current')} tone="ok" icon="check" />}</View>
                <View style={{ width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: sel ? c.violetLight : c.faint, alignItems: 'center', justifyContent: 'center', backgroundColor: sel ? c.violetLight : 'transparent' }}>{sel && <Icon name="check" size={14} color="#fff" stroke={3} />}</View>
              </Card>
            </Pressable>
          );
        })}
      </View>
    );
  };

  return (
    <Screen onRefresh={refresh} refreshing={refreshing}>
      <Title sub={locked ? t('servers.locked') : undefined}>{t('servers.title')}</Title>
      {servers.length === 0 ? (
        <Empty icon="globe" title={t('servers.emptyTitle')} sub={t('servers.empty')}><Btn variant="secondary" icon="refresh" label={t('servers.refresh')} busy={refreshing} onPress={refresh} /></Empty>
      ) : (<>{group('fast')}{group('cdn')}{group('dns')}</>)}
    </Screen>
  );
}
