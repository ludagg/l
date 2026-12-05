import React from 'react';
import { Pressable, View } from 'react-native';
import { useApp } from '../core/store';
import { fmtBytes } from '../core/format';
import { Card, Dim, T } from '../components/Ui';
import PowerButton from '../components/PowerButton';
import { c } from '../theme';
import { t } from '../i18n';

export default function HomeScreen() {
  const { status, stats, server, mode, setMode, toggle, plan, servers } = useApp();
  const on = status === 'connected';
  const locked = status !== 'disconnected' && status !== 'error';
  const hasDns = servers.some((s) => s.protocol === 'dnstt');
  return (
    <View style={{ flex: 1, paddingHorizontal: 22 }}>
      <View style={{ alignItems: 'center', marginTop: 8 }}>
        <PowerButton status={status} onPress={toggle} />
        <T w="bold" style={{ fontSize: 28, marginTop: 14, color: status === 'error' ? c.err : c.text }}>{t(`status.${status}`)}</T>
        <T style={{ color: c.dim, fontSize: 14, marginTop: 4 }}>{on ? t('home.tapOff') : t('home.tapOn')}</T>
      </View>
      <View style={{ marginTop: 22, flexDirection: 'row', padding: 4, borderRadius: 16, backgroundColor: c.glass, borderWidth: 1, borderColor: c.glassBorder, opacity: locked ? 0.5 : 1 }}>
        {([['fast', true], ['dns', hasDns]] as const).map(([m, avail]) => {
          const sel = mode === m;
          return (
            <Pressable key={m} disabled={locked || !avail} onPress={() => setMode(m)} accessibilityRole="button" accessibilityState={{ selected: sel }}
              style={{ flex: 1, paddingVertical: 10, borderRadius: 12, alignItems: 'center', opacity: avail ? 1 : 0.4, backgroundColor: sel ? 'rgba(143,123,255,0.30)' : 'transparent' }}>
              <T w="semi" style={{ fontSize: 14 }}>{t(`mode.${m}`)}</T><Dim>{t(`mode.${m}Sub`)}</Dim>
            </Pressable>
          );
        })}
      </View>
      <View style={{ marginTop: 14 }}>
        {!plan.active && <Card style={{ borderColor: c.warn }}><Dim style={{ color: c.text }}>{t('home.noPlan')}</Dim></Card>}
        <Card><Dim>{t('home.server')}</Dim><T w="semi" style={{ marginTop: 2 }}>{server.name}</T></Card>
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <Card style={{ flex: 1 }}><Dim>{t('home.up')}</Dim><T w="bold" style={{ fontSize: 19, marginTop: 2 }}>{fmtBytes(stats.upBps)}/s</T></Card>
          <Card style={{ flex: 1 }}><Dim>{t('home.down')}</Dim><T w="bold" style={{ fontSize: 19, marginTop: 2 }}>{fmtBytes(stats.downBps)}/s</T></Card>
        </View>
        <Card>
          <Dim>{t('home.session')}</Dim>
          <T w="semi" style={{ marginTop: 2 }}>↑ {fmtBytes(stats.upBytes)}    ↓ {fmtBytes(stats.downBytes)}</T>
          {plan.totalBytes > 0 && <Dim style={{ marginTop: 6 }}>{t('home.quotaLeft')} : {fmtBytes(plan.totalBytes - plan.usedBytes)}</Dim>}
        </Card>
      </View>
    </View>
  );
}
