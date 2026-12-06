import React, { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useApp } from '../core/store';
import { fmtBytes } from '../core/format';
import { Card, Chip, Dim, Label, T } from '../components/Ui';
import Screen from '../components/Screen';
import PowerButton from '../components/PowerButton';
import Sparkline from '../components/Sparkline';
import Icon from '../components/Icon';
import { c, radius, space } from '../theme';
import { t } from '../i18n';
import { MODE_ICON, modeOf } from '../core/servers';

const pad = (n: number) => String(n).padStart(2, '0');
const clock = (ms: number) => { const s = Math.max(0, Math.floor(ms / 1000)); return `${pad(Math.floor(s / 3600))}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}`; };

export default function HomeScreen() {
  const { status, stats, server, mode, setMode, setTab, toggle, plan, servers, connectedAt, downHistory, refreshAll } = useApp();
  const [now, setNow] = useState(Date.now());
  const [refreshing, setRefreshing] = useState(false);
  const on = status === 'connected';
  const locked = status !== 'disconnected' && status !== 'error';
  const hasDns = servers.some((s) => modeOf(s) === 'dns');
  const hasCdn = servers.some((s) => modeOf(s) === 'cdn');
  useEffect(() => { if (!on) return; const id = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(id); }, [on]);

  const left = plan.totalBytes - plan.usedBytes;
  const pct = plan.totalBytes ? Math.max(0, Math.min(1, left / plan.totalBytes)) : 0;
  const daysLeft = plan.expiresAt ? Math.max(0, Math.ceil((new Date(plan.expiresAt).getTime() - Date.now()) / 86_400_000)) : null;

  return (
    <Screen onRefresh={async () => { setRefreshing(true); await refreshAll(); setRefreshing(false); }} refreshing={refreshing}>
      <View style={{ alignItems: 'center', marginTop: -space.sm }}>
        <PowerButton status={status} onPress={toggle} />
        <T v="display" color={status === 'error' ? c.err : on ? c.cyanSoft : c.text} style={{ marginTop: -space.sm }}>{t(`status.${status}`)}</T>
        <Dim v="body" style={{ marginTop: 4 }}>{on && connectedAt ? `${t('home.since')} ${clock(now - connectedAt)}` : on ? t('home.tapOff') : t('home.tapOn')}</Dim>
      </View>

      {/* Mode */}
      <View style={{ marginTop: space.xxl, flexDirection: 'row', padding: 4, borderRadius: radius.md + 2, backgroundColor: c.glass, borderWidth: 1, borderColor: c.glassBorder, opacity: locked ? 0.5 : 1 }}>
        {([['fast', true], ['cdn', hasCdn], ['dns', hasDns]] as const).map(([m, avail]) => {
          const sel = mode === m;
          return (
            <Pressable key={m} disabled={locked || !avail} onPress={() => setMode(m)} accessibilityRole="button" accessibilityState={{ selected: sel, disabled: locked || !avail }}
              style={{ flex: 1, minHeight: 56, justifyContent: 'center', borderRadius: radius.md, alignItems: 'center', opacity: avail ? 1 : 0.4, backgroundColor: sel ? 'rgba(154,137,255,0.28)' : 'transparent', borderWidth: sel ? 1 : 0, borderColor: 'rgba(154,137,255,0.5)' }}>
              <T v="bodyStrong">{t(`mode.${m}`)}</T><Dim>{t(`mode.${m}Sub`)}</Dim>
            </Pressable>
          );
        })}
      </View>

      {!plan.active && (
        <Pressable onPress={() => setTab('plan')} accessibilityRole="button" style={{ marginTop: space.md }}>
          <Card tone="warn" style={{ marginBottom: 0, flexDirection: 'row', alignItems: 'center', gap: space.md }}>
            <Icon name="alert" size={22} color={c.warn} />
            <View style={{ flex: 1 }}><T v="bodyStrong">{t('err.noPlan')}</T><Dim>{t('home.noPlan')}</Dim></View>
            <Icon name="chevron" size={18} color={c.dim} />
          </Card>
        </Pressable>
      )}

      {/* Serveur */}
      <Pressable onPress={() => setTab('servers')} accessibilityRole="button" accessibilityLabel={`${t('home.server')} ${server.name}`} style={{ marginTop: space.md }}>
        <Card style={{ marginBottom: 0, flexDirection: 'row', alignItems: 'center', gap: space.md }}>
          <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: 'rgba(43,208,224,0.14)', alignItems: 'center', justifyContent: 'center' }}><Icon name={MODE_ICON[mode]} size={20} color={c.cyan} /></View>
          <View style={{ flex: 1 }}><Dim>{t('home.server')}</Dim><T v="bodyStrong" numberOfLines={1}>{server.name}</T></View>
          <Chip label={t(`mode.${mode}`)} tone="accent" />
          <Icon name="chevron" size={18} color={c.dim} />
        </Card>
      </Pressable>

      {/* Débit */}
      <View style={{ flexDirection: 'row', gap: space.md, marginTop: space.md }}>
        <Card style={{ flex: 1, marginBottom: 0 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><Icon name="down" size={15} color={c.cyan} stroke={2.4} /><Dim>{t('home.down')}</Dim></View>
          <T v="title" style={{ marginTop: 2 }}>{fmtBytes(stats.downBps)}<T v="caption" color={c.dim}>/s</T></T>
          <View style={{ marginTop: space.sm, marginLeft: -2 }}><Sparkline values={on ? downHistory : []} width={118} /></View>
        </Card>
        <Card style={{ flex: 1, marginBottom: 0 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><Icon name="up" size={15} color={c.violetLight} stroke={2.4} /><Dim>{t('home.up')}</Dim></View>
          <T v="title" style={{ marginTop: 2 }}>{fmtBytes(stats.upBps)}<T v="caption" color={c.dim}>/s</T></T>
          <Dim style={{ marginTop: space.md }}>{t('home.session')}</Dim>
          <T v="bodyStrong">{fmtBytes(stats.upBytes + stats.downBytes)}</T>
        </Card>
      </View>

      {/* Quota */}
      {plan.active && (
        <Pressable onPress={() => setTab('plan')} accessibilityRole="button" style={{ marginTop: space.md }}>
          <Card style={{ marginBottom: 0 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
              <T v="bodyStrong">{plan.unlimited ? t('home.unlimited') : fmtBytes(left)} {!plan.unlimited && <T v="caption" color={c.dim}>{t('home.quotaLeft').toLowerCase()}</T>}</T>
              <Dim>{daysLeft === null ? t('home.noExpiry') : `${t('home.expiresIn')} ${daysLeft} ${t('home.days')}`}</Dim>
            </View>
            {!plan.unlimited && (
            <View style={{ height: 6, borderRadius: 6, backgroundColor: 'rgba(255,255,255,0.1)', marginTop: space.md, overflow: 'hidden' }}>
              <View style={{ width: `${pct * 100}%`, height: 6, borderRadius: 6, backgroundColor: pct < 0.15 ? c.warn : c.cyan }} />
            </View>
            )}
          </Card>
        </Pressable>
      )}
      {mode === 'dns' && <Dim style={{ marginTop: space.md, textAlign: 'center' }}>{t('home.tip')}</Dim>}
    </Screen>
  );
}
