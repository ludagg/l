import React from 'react';
import { Pressable, View } from 'react-native';
import { useApp } from '../core/store';
import { SERVERS } from '../core/servers';
import { Card, Dim, T, Title } from '../components/Ui';
import { c } from '../theme';

export default function ServersScreen() {
  const { server, setServer, status } = useApp();
  const locked = status !== 'disconnected';
  return (
    <View style={{ flex: 1, padding: 22 }}>
      <Title>Serveurs</Title>
      {SERVERS.map((s) => (
        <Pressable key={s.id} disabled={locked} onPress={() => setServer(s)} accessibilityRole="button">
          <Card style={server.id === s.id ? { borderColor: c.violetLight, backgroundColor: c.glassStrong } : undefined}>
            <T w="semi">{s.name}</T>
            <Dim style={{ marginTop: 2 }}>{s.protocol === 'dnstt' ? 'Secours DNS · lent, passe partout' : 'Rapide · nécessite un forfait'}</Dim>
          </Card>
        </Pressable>
      ))}
      {locked && <Dim>Déconnectez-vous pour changer de serveur.</Dim>}
    </View>
  );
}
