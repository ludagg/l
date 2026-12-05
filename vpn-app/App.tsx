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
import TabIcon, { TabKey } from './src/components/TabIcon';

const TABS: { key: TabKey; label: string; C: React.ComponentType }[] = [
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
        <View style={{ flexDirection: 'row', backgroundColor: 'rgba(255,255,255,0.06)', borderTopColor: c.glassBorder, borderTopWidth: 1, paddingBottom: 6 }}>
          {TABS.map((t) => {
            const active = tab === t.key;
            return (
              <Pressable key={t.key} onPress={() => setTab(t.key)} accessibilityRole="tab" accessibilityLabel={t.label} accessibilityState={{ selected: active }} style={{ flex: 1, paddingTop: 10, paddingBottom: 8, alignItems: 'center', gap: 4 }}>
                <View style={{ width: 52, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: active ? 'rgba(143,123,255,0.28)' : 'transparent' }}>
                  <TabIcon name={t.key} color={active ? '#fff' : c.dim} />
                </View>
                <T w={active ? 'semi' : 'regular'} style={{ color: active ? c.text : c.dim, fontSize: 11 }}>{t.label}</T>
              </Pressable>
            );
          })}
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
