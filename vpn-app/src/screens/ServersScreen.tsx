import React, { useState } from 'react';
import { Pressable, ScrollView } from 'react-native';
import { useApp } from '../core/store';
import { Card, Dim, T, Title } from '../components/Ui';
import Btn from '../components/Btn';
import { c } from '../theme';
import { t } from '../i18n';

export default function ServersScreen() {
  const { servers, server, setServer, status, refreshAll } = useApp();
  const [busy, setBusy] = useState(false);
  const locked = status !== 'disconnected' && status !== 'error';
  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 22 }}>
      <Title>{t('servers.title')}</Title>
      {servers.length === 0 && <Dim style={{ marginBottom: 12 }}>{t('servers.empty')}</Dim>}
      {servers.map((s) => (
        <Pressable key={s.id} disabled={locked} onPress={() => setServer(s)} accessibilityRole="button" accessibilityState={{ selected: server.id === s.id }}>
          <Card style={server.id === s.id ? { borderColor: c.violetLight, backgroundColor: c.glassStrong } : undefined}>
            <T w="semi">{s.name}</T>
            <Dim style={{ marginTop: 2 }}>{s.protocol === 'dnstt' ? t('servers.dns') : t('servers.fast')}</Dim>
          </Card>
        </Pressable>
      ))}
      {locked && <Dim style={{ marginBottom: 12 }}>{t('servers.locked')}</Dim>}
      <Btn ghost label={t('servers.refresh')} busy={busy} onPress={async () => { setBusy(true); await refreshAll(); setBusy(false); }} />
    </ScrollView>
  );
}
