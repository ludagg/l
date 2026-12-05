import React from 'react';
import { View } from 'react-native';
import { useApp } from '../core/store';
import { fmtBytes } from '../core/format';
import { Card, Dim, T } from '../components/Ui';
import PowerButton from '../components/PowerButton';
import { c } from '../theme';

const LABEL = { disconnected: 'Non protégé', connecting: 'Connexion…', connected: 'Protégé', disconnecting: 'Déconnexion…', error: 'Erreur' } as const;

export default function HomeScreen() {
  const { status, stats, server, toggle, plan } = useApp();
  const on = status === 'connected';
  return (
    <View style={{ flex: 1, paddingHorizontal: 22 }}>
      <View style={{ alignItems: 'center', marginTop: 22 }}>
        <PowerButton status={status} onPress={toggle} />
        <T w="bold" style={{ fontSize: 28, marginTop: 14, color: status === 'error' ? c.err : c.text }}>{LABEL[status]}</T>
        <T style={{ color: c.dim, fontSize: 14, marginTop: 4 }}>{on ? 'Touchez pour vous déconnecter' : 'Touchez pour vous connecter'}</T>
      </View>
      <View style={{ marginTop: 26 }}>
        <Card style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <View><Dim>Serveur</Dim><T w="semi" style={{ marginTop: 2 }}>{server.name}</T></View>
          <T style={{ color: c.cyanSoft, fontSize: 13 }}>{server.protocol === 'dnstt' ? 'secours' : 'rapide'}</T>
        </Card>
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <Card style={{ flex: 1 }}><Dim>Envoi</Dim><T w="bold" style={{ fontSize: 19, marginTop: 2 }}>{fmtBytes(stats.upBps)}/s</T></Card>
          <Card style={{ flex: 1 }}><Dim>Réception</Dim><T w="bold" style={{ fontSize: 19, marginTop: 2 }}>{fmtBytes(stats.downBps)}/s</T></Card>
        </View>
        <Card>
          <Dim>Session</Dim>
          <T w="semi" style={{ marginTop: 2 }}>↑ {fmtBytes(stats.upBytes)}    ↓ {fmtBytes(stats.downBytes)}</T>
          {plan.totalBytes > 0 && <Dim style={{ marginTop: 6 }}>Quota restant : {fmtBytes(plan.totalBytes - plan.usedBytes)}</Dim>}
        </Card>
      </View>
    </View>
  );
}
