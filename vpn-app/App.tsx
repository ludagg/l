import React from 'react';
import { Pressable, SafeAreaView, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useFonts, PlusJakartaSans_400Regular, PlusJakartaSans_600SemiBold, PlusJakartaSans_800ExtraBold } from '@expo-google-fonts/plus-jakarta-sans';
import { AppProvider, TabKey, useApp } from './src/core/store';
import HomeScreen from './src/screens/HomeScreen';
import PlanScreen from './src/screens/PlanScreen';
import ServersScreen from './src/screens/ServersScreen';
import SettingsScreen from './src/screens/SettingsScreen';
import OnboardingScreen from './src/screens/OnboardingScreen';
import Banner from './src/components/Banner';
import TabIcon from './src/components/TabIcon';
import { Background, Dim, T } from './src/components/Ui';
import { c } from './src/theme';
import { fmtBytes } from './src/core/format';
import { t } from './src/i18n';

const TABS: { key: TabKey; label: string; C: React.ComponentType }[] = [
  { key: 'home', label: 'tab.home', C: HomeScreen },
  { key: 'servers', label: 'tab.servers', C: ServersScreen },
  { key: 'plan', label: 'tab.plan', C: PlanScreen },
  { key: 'settings', label: 'tab.settings', C: SettingsScreen },
];

function Header() {
  const { plan } = useApp();
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 22, paddingTop: 16 }}>
      <T w="bold" style={{ fontSize: 20 }}>aurore</T>
      <View style={{ paddingHorizontal: 12, paddingVertical: 6, borderRadius: 99, backgroundColor: c.glassStrong, borderWidth: 1, borderColor: c.glassBorder }}>
        <Dim style={{ color: c.text }}>{plan.active ? `${t('header.plan')} · ${fmtBytes(plan.totalBytes - plan.usedBytes)}` : t('header.noPlan')}</Dim>
      </View>
    </View>
  );
}

function Shell() {
  const { tab, setTab, ready, onboarded } = useApp();
  if (!ready) return <View style={{ flex: 1, backgroundColor: c.bg }} />;
  if (!onboarded) return <OnboardingScreen />;
  const Active = TABS.find((x) => x.key === tab)!.C;
  return (
    <Background>
      <SafeAreaView style={{ flex: 1 }}>
        <StatusBar style="light" />
        <Header />
        <Banner />
        <View style={{ flex: 1 }}><Active /></View>
        <View style={{ flexDirection: 'row', backgroundColor: 'rgba(255,255,255,0.06)', borderTopColor: c.glassBorder, borderTopWidth: 1, paddingBottom: 6 }}>
          {TABS.map((x) => {
            const active = tab === x.key;
            return (
              <Pressable key={x.key} onPress={() => setTab(x.key)} accessibilityRole="tab" accessibilityLabel={t(x.label)} accessibilityState={{ selected: active }} style={{ flex: 1, paddingTop: 10, paddingBottom: 8, alignItems: 'center', gap: 4 }}>
                <View style={{ width: 52, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: active ? 'rgba(143,123,255,0.28)' : 'transparent' }}>
                  <TabIcon name={x.key} color={active ? '#fff' : c.dim} />
                </View>
                <T w={active ? 'semi' : 'regular'} style={{ color: active ? c.text : c.dim, fontSize: 11 }}>{t(x.label)}</T>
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
