import React, { useState } from 'react';
import { Pressable, SafeAreaView, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useFonts, PlusJakartaSans_400Regular, PlusJakartaSans_600SemiBold, PlusJakartaSans_800ExtraBold } from '@expo-google-fonts/plus-jakarta-sans';
import { AppProvider, useApp } from './src/core/store';
import HomeScreen from './src/screens/HomeScreen';
import PlanScreen from './src/screens/PlanScreen';
import ServersScreen from './src/screens/ServersScreen';
import SettingsScreen from './src/screens/SettingsScreen';
import { Background, Dim, T } from './src/components/Ui';
import { c } from './src/theme';
import { fmtBytes } from './src/core/format';

const TABS = [
  { key: 'home', label: 'Tunnel', C: HomeScreen },
  { key: 'servers', label: 'Serveurs', C: ServersScreen },
  { key: 'plan', label: 'Forfait', C: PlanScreen },
  { key: 'settings', label: 'Réglages', C: SettingsScreen },
];

function Header() {
  const { plan } = useApp();
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 22, paddingTop: 16 }}>
      <T w="bold" style={{ fontSize: 20 }}>aurore</T>
      <View style={{ paddingHorizontal: 12, paddingVertical: 6, borderRadius: 99, backgroundColor: c.glassStrong, borderWidth: 1, borderColor: c.glassBorder }}>
        <Dim style={{ color: c.text }}>{plan.active ? `Forfait · ${fmtBytes(plan.totalBytes - plan.usedBytes)}` : 'Aucun forfait'}</Dim>
      </View>
    </View>
  );
}

function Shell() {
  const [tab, setTab] = useState('home');
  const Active = TABS.find((t) => t.key === tab)!.C;
  return (
    <Background>
      <SafeAreaView style={{ flex: 1 }}>
        <StatusBar style="light" />
        <Header />
        <View style={{ flex: 1 }}><Active /></View>
        <View style={{ flexDirection: 'row', backgroundColor: c.glass, borderTopColor: c.glassBorder, borderTopWidth: 1 }}>
          {TABS.map((t) => (
            <Pressable key={t.key} onPress={() => setTab(t.key)} accessibilityRole="tab" accessibilityState={{ selected: tab === t.key }} style={{ flex: 1, paddingVertical: 16, alignItems: 'center' }}>
              <T w={tab === t.key ? 'semi' : 'regular'} style={{ color: tab === t.key ? c.text : c.dim, fontSize: 12 }}>{t.label}</T>
            </Pressable>
          ))}
        </View>
      </SafeAreaView>
    </Background>
  );
}

export default function App() {
  const [loaded] = useFonts({ PlusJakartaSans_400Regular, PlusJakartaSans_600SemiBold, PlusJakartaSans_800ExtraBold });
  if (!loaded) return <View style={{ flex: 1, backgroundColor: c.bg }} />;
  return <AppProvider><Shell /></AppProvider>;
}
