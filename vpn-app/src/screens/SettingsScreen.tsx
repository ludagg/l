import React, { useState } from 'react';
import { Linking, Pressable, ScrollView, Share, Switch, Text, TextInput, View } from 'react-native';
import { useApp } from '../core/store';
import { Card, Dim, T, Title } from '../components/Ui';
import Btn from '../components/Btn';
import { c, font } from '../theme';
import { Settings } from '../core/types';
import { APP_VERSION, SUPPORT } from '../core/config';
import { t } from '../i18n';

const ROWS: [keyof Omit<Settings, 'apiUrl'>, string][] = [
  ['killSwitch', 'settings.kill'], ['autoReconnect', 'settings.reconnect'], ['blockQuic', 'settings.quic'], ['dnsFallback', 'settings.dns'],
];

function Faq() {
  const [open, setOpen] = useState<number | null>(null);
  return (
    <>
      {[1, 2, 3].map((n) => (
        <Pressable key={n} onPress={() => setOpen(open === n ? null : n)} accessibilityRole="button" accessibilityState={{ expanded: open === n }} style={{ paddingVertical: 8 }}>
          <T w="semi" style={{ fontSize: 14 }}>{t(`help.q${n}`)}</T>
          {open === n && <Dim style={{ marginTop: 4, lineHeight: 18 }}>{t(`help.a${n}`)}</Dim>}
        </Pressable>
      ))}
    </>
  );
}

export default function SettingsScreen() {
  const { settings, updateSettings, logs, whatsapp } = useApp();
  const contact = whatsapp ? `https://wa.me/${whatsapp}` : SUPPORT.whatsapp ? `https://wa.me/${SUPPORT.whatsapp}` : SUPPORT.telegram ? `https://t.me/${SUPPORT.telegram}` : SUPPORT.email ? `mailto:${SUPPORT.email}` : '';
  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 22 }}>
      <Title>{t('settings.title')}</Title>
      <Card>
        {ROWS.map(([k, label]) => (
          <View key={k} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 6 }}>
            <T>{t(label)}</T>
            <Switch value={settings[k]} onValueChange={(v) => updateSettings({ [k]: v })} trackColor={{ true: c.violet, false: 'rgba(255,255,255,0.18)' }} thumbColor="#fff" accessibilityLabel={t(label)} />
          </View>
        ))}
      </Card>
      <Card>
        <T w="semi" style={{ marginBottom: 4 }}>{t('settings.help')}</T>
        <Faq />
        {!!contact && <Btn ghost style={{ marginTop: 10 }} label={t('help.contact')} onPress={() => Linking.openURL(contact)} />}
      </Card>
      <Card>
        <Dim>{t('settings.api')}</Dim>
        <TextInput value={settings.apiUrl} onChangeText={(v) => updateSettings({ apiUrl: v })} autoCapitalize="none" autoCorrect={false} placeholder="https://api.example.com" placeholderTextColor={c.dim}
          style={{ color: c.text, fontFamily: font.regular, borderColor: c.glassBorder, borderWidth: 1, borderRadius: 12, padding: 12, marginTop: 8, backgroundColor: 'rgba(255,255,255,0.04)' }} />
      </Card>
      <Card>
        <Dim>{t('settings.log')}</Dim>
        {logs.slice(-30).map((l, i) => (
          <Text key={i} style={{ color: l.level === 'error' ? c.err : l.level === 'warn' ? c.warn : c.dim, fontFamily: 'monospace', fontSize: 12, marginTop: 2 }}>
            {new Date(l.t).toLocaleTimeString()} {l.msg}
          </Text>
        ))}
        <Btn ghost style={{ marginTop: 10 }} label={t('settings.exportLog')} onPress={() => Share.share({ message: logs.map((l) => `${new Date(l.t).toISOString()} [${l.level}] ${l.msg}`).join('\n') || '—' })} />
      </Card>
      <Dim style={{ textAlign: 'center' }}>{t('settings.about')} · {t('settings.version')} {APP_VERSION}</Dim>
    </ScrollView>
  );
}
