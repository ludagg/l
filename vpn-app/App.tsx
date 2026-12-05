import React, { useState } from 'react';
import { Pressable, SafeAreaView, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { AppProvider } from './src/core/store';
import HomeScreen from './src/screens/HomeScreen';
import PlanScreen from './src/screens/PlanScreen';
import ServersScreen from './src/screens/ServersScreen';
import SettingsScreen from './src/screens/SettingsScreen';
import { T } from './src/components/Ui';
import { c } from './src/theme';

const TABS = [
  { key: 'home', label: 'Tunnel', C: HomeScreen },
  { key: 'servers', label: 'Serveurs', C: ServersScreen },
  { key: 'plan', label: 'Forfait', C: PlanScreen },
  { key: 'settings', label: 'Réglages', C: SettingsScreen },
];

export default function App() {
  const [tab, setTab] = useState('home');
  const Active = TABS.find((t) => t.key === tab)!.C;
  return (
    <AppProvider>
      <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
        <StatusBar style="light" />
        <View style={{ flex: 1 }}><Active /></View>
        <View style={{ flexDirection: 'row', borderTopColor: c.border, borderTopWidth: 1 }}>
          {TABS.map((t) => (
            <Pressable key={t.key} onPress={() => setTab(t.key)} style={{ flex: 1, padding: 14, alignItems: 'center' }}>
              <T style={{ color: tab === t.key ? c.accent : c.dim, fontSize: 13 }}>{t.label}</T>
            </Pressable>
          ))}
        </View>
      </SafeAreaView>
    </AppProvider>
  );
}
