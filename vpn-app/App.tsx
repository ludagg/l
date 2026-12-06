import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFonts, PlusJakartaSans_400Regular, PlusJakartaSans_600SemiBold, PlusJakartaSans_800ExtraBold } from '@expo-google-fonts/plus-jakarta-sans';
import { AppProvider, TabKey, useApp } from './src/core/store';
import HomeScreen from './src/screens/HomeScreen';
import PlanScreen from './src/screens/PlanScreen';
import ServersScreen from './src/screens/ServersScreen';
import SettingsScreen from './src/screens/SettingsScreen';
import OnboardingScreen from './src/screens/OnboardingScreen';
import Banner from './src/components/Banner';
import Toast from './src/components/Toast';
import TabBar from './src/components/TabBar';
import Icon, { IconName } from './src/components/Icon';
import { Wordmark } from './src/components/Logo';
import { Background, Chip, T } from './src/components/Ui';
import { c, space } from './src/theme';
import { fmtBytes } from './src/core/format';
import { t } from './src/i18n';

const TABS: { key: TabKey; label: string; icon: IconName; C: React.ComponentType }[] = [
  { key: 'home', label: 'tab.home', icon: 'shield', C: HomeScreen },
  { key: 'servers', label: 'tab.servers', icon: 'globe', C: ServersScreen },
  { key: 'plan', label: 'tab.plan', icon: 'ticket', C: PlanScreen },
  { key: 'settings', label: 'tab.settings', icon: 'sliders', C: SettingsScreen },
];

function Header() {
  const { plan, setTab } = useApp();
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: space.xl, paddingTop: space.md, paddingBottom: space.xs }}>
      <Wordmark />
      <Pressable onPress={() => setTab('plan')} accessibilityRole="button" accessibilityLabel={t('tab.plan')} style={{ minHeight: 44, minWidth: 44, justifyContent: 'center' }}>
        <Chip icon="ticket" tone={plan.active ? 'accent' : 'warn'} label={plan.active ? fmtBytes(plan.totalBytes - plan.usedBytes) : t('header.noPlan')} />
      </Pressable>
    </View>
  );
}

function Shell() {
  const { tab, setTab, ready, boot, onboarded } = useApp();
  const insets = useSafeAreaInsets();
  if (!ready) return <View style={{ flex: 1, backgroundColor: c.bg, alignItems: 'center', justifyContent: 'center', padding: space.xl }}><Text style={{ color: c.dim, textAlign: 'center' }}>{boot}</Text></View>;
  if (!onboarded) return <OnboardingScreen />;
  const Active = TABS.find((x) => x.key === tab)!.C;
  return (
    <Background>
      <StatusBar style="light" />
      <View style={{ flex: 1, paddingTop: insets.top }}>
        <Header />
        <Banner />
        <View style={{ flex: 1 }}><Active /></View>
        <TabBar tabs={TABS} active={tab} onChange={setTab} />
      </View>
      <Toast />
    </Background>
  );
}

/** Si l'écran plante au rendu, on affiche l'erreur (capture d'écran possible) au lieu d'un écran vide. */
class ErrorBoundary extends React.Component<{ children: React.ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <View style={{ flex: 1, backgroundColor: c.bg, justifyContent: 'center', padding: space.xl }}>
        <Text style={{ color: '#fff', fontSize: 18, marginBottom: 8 }}>Erreur au démarrage</Text>
        <Text selectable style={{ color: c.dim, fontSize: 13 }}>{String(this.state.error.message).slice(0, 600)}</Text>
        <Text selectable style={{ color: c.faint, fontSize: 11, marginTop: 12 }}>{String(this.state.error.stack ?? '').slice(0, 900)}</Text>
      </View>
    );
  }
}

export default function App() {
  const [loaded, fontError] = useFonts({ PlusJakartaSans_400Regular, PlusJakartaSans_600SemiBold, PlusJakartaSans_800ExtraBold });
  const [waited, setWaited] = React.useState(false);
  React.useEffect(() => { const id = setTimeout(() => setWaited(true), 4000); return () => clearTimeout(id); }, []);
  // Police introuvable ou trop lente : on démarre quand même (police système) plutôt que de rester sur un écran vide.
  if (!loaded && !fontError && !waited) return <View style={{ flex: 1, backgroundColor: c.bg }} />;
  return <ErrorBoundary><SafeAreaProvider><AppProvider><Shell /></AppProvider></SafeAreaProvider></ErrorBoundary>;
}
