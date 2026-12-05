import React from 'react';
import { Pressable, View } from 'react-native';
import { useApp } from '../core/store';
import { SERVERS } from '../core/servers';
import { Card, Dim, T } from '../components/Ui';
import { c } from '../theme';

export default function ServersScreen() {
  const { server, setServer, status } = useApp();
  return (
    <View style={{ flex: 1, padding: 20 }}>
      {SERVERS.map((s) => (
        <Pressable key={s.id} disabled={status !== 'disconnected'} onPress={() => setServer(s)}>
          <Card style={server.id === s.id ? { borderColor: c.accent } : undefined}>
            <T>{s.name}</T><Dim>{s.protocol} · {s.host}:{s.port}</Dim>
          </Card>
        </Pressable>
      ))}
      {status !== 'disconnected' && <Dim>Déconnectez-vous pour changer de serveur.</Dim>}
    </View>
  );
}
