import React, { useState } from 'react';
import { Linking, Pressable, Share, Switch, Text, TextInput, View } from 'react-native';
import { useApp } from '../core/store';
import { Card, Dim, Divider, Label, Row, T, Title } from '../components/Ui';
import Screen from '../components/Screen';
import Btn from '../components/Btn';
import Icon, { IconName } from '../components/Icon';
import { LogoMark } from '../components/Logo';
import { c, font, HIT, radius, space } from '../theme';
import { Settings } from '../core/types';
import { APP_VERSION, BRAND, SUPPORT } from '../core/config';
import { t } from '../i18n';

const ROWS: [Exclude<keyof Settings, 'apiUrl' | 'operator'>, IconName, string, string][] = [
  ['killSwitch', 'lock', 'settings.kill', 'settings.killSub'], ['autoReconnect', 'refresh', 'settings.reconnect', 'settings.reconnectSub'],
  ['blockQuic', 'shield', 'settings.quic', 'settings.quicSub'], ['dnsFallback', 'wifi', 'settings.dns', 'settings.dnsSub'],
];

function Faq() {
  const [open, setOpen] = useState<number | null>(null);
  return (
    <>
      {[1, 2, 3].map((n, i) => (
        <View key={n}>
          {i > 0 && <Divider />}
          <Pressable onPress={() => setOpen(open === n ? null : n)} accessibilityRole="button" accessibilityState={{ expanded: open === n }} style={{ minHeight: HIT, justifyContent: 'center', paddingVertical: space.sm }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
              <View style={{ flex: 1 }}><T v="bodyStrong">{t(`help.q${n}`)}</T></View>
              <View style={{ transform: [{ rotate: open === n ? '90deg' : '0deg' }] }}><Icon name="chevron" size={18} color={c.dim} /></View>
            </View>
            {open === n && <Dim v="body" style={{ marginTop: 6 }}>{t(`help.a${n}`)}</Dim>}
          </Pressable>
        </View>
      ))}
    </>
  );
}

export default function SettingsScreen() {
  const { settings, updateSettings, logs, whatsapp, network } = useApp();
  const [adv, setAdv] = useState(false);
  const contact = whatsapp ? `https://wa.me/${whatsapp}` : SUPPORT.whatsapp ? `https://wa.me/${SUPPORT.whatsapp}` : SUPPORT.telegram ? `https://t.me/${SUPPORT.telegram}` : SUPPORT.email ? `mailto:${SUPPORT.email}` : '';
  return (
    <Screen>
      <Title>{t('settings.title')}</Title>

      <Label>{t('settings.conn')}</Label>
      <Card style={{ paddingVertical: space.sm }}>
        {ROWS.map(([k, icon, title, sub], i) => (
          <View key={k}>
            {i > 0 && <Divider />}
            <Row icon={icon} title={t(title)} sub={t(sub)}
              right={<Switch value={settings[k]} onValueChange={(v) => updateSettings({ [k]: v })} trackColor={{ true: c.violet, false: 'rgba(255,255,255,0.18)' }} thumbColor="#fff" accessibilityLabel={t(title)} />} />
          </View>
        ))}
      </Card>

      {network.operators.length > 0 && (
        <Card>
          <Row icon="wifi" title={t('settings.operator')} sub={t('settings.operatorSub')} />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginTop: space.md }}>
            {[{ id: '', name: t('settings.operatorAuto') }, ...network.operators].map((o) => {
              const on = settings.operator === o.id;
              return (
                <Pressable key={o.id || 'auto'} onPress={() => updateSettings({ operator: o.id })} accessibilityRole="button" accessibilityState={{ selected: on }}
                  style={{ minHeight: HIT, paddingHorizontal: space.lg, justifyContent: 'center', borderRadius: radius.md, borderWidth: 1.5, borderColor: on ? c.violet : c.glassBorder, backgroundColor: on ? 'rgba(154,137,255,0.16)' : 'rgba(255,255,255,0.05)' }}>
                  <T v="bodyStrong" color={on ? c.text : c.dim}>{o.name}</T>
                </Pressable>
              );
            })}
          </View>
        </Card>
      )}

      <Label>{t('settings.support')}</Label>
      <Card>
        <Faq />
        <View style={{ marginTop: space.md }}>
          <Btn variant="secondary" icon="chat" disabled={!contact} label={contact ? t('help.contact') : t('settings.noContact')} onPress={() => Linking.openURL(contact)} />
        </View>
      </Card>

      <Label>{t('settings.advanced')}</Label>
      <Card>
        <Pressable onPress={() => setAdv(!adv)} accessibilityRole="button" accessibilityState={{ expanded: adv }}>
          <Row icon="terminal" title={`${t('settings.api')} · ${t('settings.log')}`} right={<View style={{ transform: [{ rotate: adv ? '90deg' : '0deg' }] }}><Icon name="chevron" size={18} color={c.dim} /></View>} />
        </Pressable>
        {adv && (
          <View style={{ marginTop: space.md }}>
            <Dim>{t('settings.api')}</Dim>
            <TextInput value={settings.apiUrl} onChangeText={(v) => updateSettings({ apiUrl: v })} autoCapitalize="none" autoCorrect={false} placeholder="https://api.exemple.com" placeholderTextColor={c.faint}
              style={{ marginTop: 6, minHeight: HIT, color: c.text, fontFamily: font.regular, borderColor: c.glassBorder, borderWidth: 1.5, borderRadius: radius.md, paddingHorizontal: space.lg, backgroundColor: 'rgba(255,255,255,0.05)' }} />
            <Dim style={{ marginTop: space.lg }}>{t('settings.log')}</Dim>
            <View style={{ marginTop: 6, padding: space.md, borderRadius: radius.sm, backgroundColor: 'rgba(0,0,0,0.3)' }}>
              {logs.length === 0 && <Dim>—</Dim>}
              {logs.slice(-25).map((l, i) => (
                <Text key={i} style={{ color: l.level === 'error' ? c.err : l.level === 'warn' ? c.warn : c.dim, fontFamily: 'monospace', fontSize: 11, lineHeight: 16 }}>{new Date(l.t).toLocaleTimeString()} {l.msg}</Text>
              ))}
            </View>
            <Btn variant="secondary" icon="share" style={{ marginTop: space.md }} label={t('settings.exportLog')} onPress={() => Share.share({ message: logs.map((l) => `${new Date(l.t).toISOString()} [${l.level}] ${l.msg}`).join('\n') || '—' })} />
          </View>
        )}
      </Card>

      <View style={{ alignItems: 'center', marginTop: space.xl, gap: space.sm }}>
        <LogoMark size={36} />
        <T v="bodyStrong">{BRAND}</T>
        <Dim>{t('settings.version')} {APP_VERSION}</Dim>
      </View>
    </Screen>
  );
}
