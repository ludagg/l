import React from 'react';
import { LayoutAnimation, Platform, Pressable, UIManager, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Icon, { IconName } from './Icon';
import { T } from './Ui';
import { c, space } from '../theme';
import { t } from '../i18n';

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) UIManager.setLayoutAnimationEnabledExperimental(true);

export interface TabDef { key: string; label: string; icon: IconName }

/** Barre flottante en verre : l'onglet actif se déploie en pastille dégradée avec son libellé. */
export default function TabBar({ tabs, active, onChange }: { tabs: TabDef[]; active: string; onChange: (k: any) => void }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ paddingHorizontal: space.lg, paddingTop: space.sm, paddingBottom: Math.max(insets.bottom, space.md) }}>
      <View accessibilityRole="tablist" style={{ flexDirection: 'row', alignItems: 'center', padding: 6, borderRadius: 32, backgroundColor: 'rgba(24,22,56,0.96)', borderWidth: 1, borderColor: c.glassBorder, shadowColor: '#000', shadowOpacity: 0.4, shadowRadius: 16, shadowOffset: { width: 0, height: 6 }, elevation: 12 }}>
        {tabs.map((x) => {
          const on = active === x.key;
          return (
            <Pressable
              key={x.key}
              onPress={() => { if (on) return; Haptics.selectionAsync().catch(() => {}); LayoutAnimation.configureNext(LayoutAnimation.create(180, 'easeInEaseOut', 'opacity')); onChange(x.key); }}
              accessibilityRole="tab" accessibilityLabel={t(x.label)} accessibilityState={{ selected: on }}
              style={{ flex: on ? 2.3 : 1, height: 48, borderRadius: 26, overflow: 'hidden' }}
            >
              {on ? (
                <LinearGradient colors={[c.violet, '#3d8fe8', c.cyan]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
                  <Icon name={x.icon} size={21} color="#fff" stroke={2.1} />
                  <T v="bodyStrong" color="#fff" numberOfLines={1} style={{ fontSize: 14 }}>{t(x.label)}</T>
                </LinearGradient>
              ) : (
                <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}><Icon name={x.icon} size={23} color={c.dim} stroke={1.8} /></View>
              )}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
