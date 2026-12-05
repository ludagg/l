import React from 'react';
import { Pressable, View } from 'react-native';
import { useApp } from '../core/store';
import { fmtBytes } from '../core/format';
import { Card, Dim, T } from '../components/Ui';
import { c } from '../theme';

const LABEL = { disconnected: 'Non protégé', connecting: 'Connexion…', connected: 'Protégé', disconnecting: 'Déconnexion…', error: 'Erreur' } as const;

export default function HomeScreen() {
  const { status, stats, server, toggle, plan } = useApp();
  const color = status === 'connected' ? c.ok : status === 'error' ? c.err : status === 'disconnected' ? c.dim : c.warn;
  return (
    <View style={{ flex: 1, padding: 20 }}>
      <View style={{ alignItems: 'center', marginVertical: 40 }}>
        <Pressable onPress={toggle} style={{ width: 160, height: 160, borderRadius: 80, borderWidth: 4, borderColor: color, alignItems: 'center', justifyContent: 'center' }}>
          <T style={{ fontSize: 40 }}>⏻</T>
        </Pressable>
        <T style={{ marginTop: 16, color, fontSize: 20, fontWeight: '600' }}>{LABEL[status]}</T>
        <Dim>{server.name}</Dim>
      </View>
      <Card>
        <Dim>Débit</Dim>
        <T>↑ {fmtBytes(stats.upBps)}/s   ↓ {fmtBytes(stats.downBps)}/s</T>
        <Dim style={{ marginTop: 8 }}>Session</Dim>
        <T>↑ {fmtBytes(stats.upBytes)}   ↓ {fmtBytes(stats.downBytes)}</T>
      </Card>
      {plan.totalBytes > 0 && <Card><Dim>Quota restant</Dim><T>{fmtBytes(plan.totalBytes - plan.usedBytes)}</T></Card>}
    </View>
  );
}
