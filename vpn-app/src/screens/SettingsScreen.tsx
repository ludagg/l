import React from 'react';
import { ScrollView, Switch, Text, TextInput, View } from 'react-native';
import { useApp } from '../core/store';
import { Card, Dim, T } from '../components/Ui';
import { c } from '../theme';
import { Settings } from '../core/types';

const ROWS: [keyof Omit<Settings, 'apiUrl'>, string][] = [
  ['killSwitch', 'Kill switch'], ['autoReconnect', 'Reconnexion auto'], ['blockQuic', 'Bloquer QUIC (UDP 443)'], ['dnsFallback', 'Secours tunnel DNS'],
];

export default function SettingsScreen() {
  const { settings, updateSettings, logs } = useApp();
  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 20 }}>
      <Card>
        {ROWS.map(([k, label]) => (
          <View key={k} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 6 }}>
            <T>{label}</T><Switch value={settings[k]} onValueChange={(v) => updateSettings({ [k]: v })} />
          </View>
        ))}
      </Card>
      <Card>
        <Dim>URL de l'API</Dim>
        <TextInput value={settings.apiUrl} onChangeText={(v) => updateSettings({ apiUrl: v })} autoCapitalize="none" placeholder="https://api.example.com"
          placeholderTextColor={c.dim} style={{ color: c.text, borderColor: c.border, borderWidth: 1, borderRadius: 8, padding: 10, marginTop: 8 }} />
      </Card>
      <Card>
        <Dim>Journal</Dim>
        {logs.slice(-30).map((l, i) => (
          <Text key={i} style={{ color: l.level === 'error' ? c.err : l.level === 'warn' ? c.warn : c.dim, fontFamily: 'monospace', fontSize: 12 }}>
            {new Date(l.t).toLocaleTimeString()} {l.msg}
          </Text>
        ))}
      </Card>
    </ScrollView>
  );
}
