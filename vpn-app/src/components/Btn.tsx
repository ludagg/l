import React from 'react';
import { ActivityIndicator, Pressable, StyleProp, View, ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import { c, HIT, radius, space } from '../theme';
import { T } from './Ui';
import Icon, { IconName } from './Icon';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';

/** Bouton : 4 variantes, état pressé/désactivé/chargement, retour haptique, zone tactile ≥ 48 px. */
export default function Btn({ label, onPress, busy, disabled, variant, ghost, icon, style, haptic = true }: {
  label: string; onPress: () => void; busy?: boolean; disabled?: boolean; variant?: Variant; ghost?: boolean; icon?: IconName; style?: StyleProp<ViewStyle>; haptic?: boolean;
}) {
  const v: Variant = variant ?? (ghost ? 'secondary' : 'primary');
  const off = busy || disabled;
  const tint = v === 'danger' ? c.err : c.text;
  const content = (
    <View style={{ minHeight: HIT, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.sm, paddingHorizontal: space.lg }}>
      {busy ? <ActivityIndicator color={tint} /> : (<>{icon && <Icon name={icon} size={18} color={v === 'ghost' ? c.violetLight : tint} />}<T v="bodyStrong" color={v === 'ghost' ? c.violetLight : tint}>{label}</T></>)}
    </View>
  );
  return (
    <Pressable
      onPress={() => { if (haptic) Haptics.selectionAsync().catch(() => {}); onPress(); }}
      disabled={off} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: !!off, busy: !!busy }}
      style={({ pressed }) => [{ opacity: off ? 0.5 : pressed ? 0.82 : 1, transform: [{ scale: pressed ? 0.985 : 1 }], borderRadius: radius.md, overflow: 'hidden' }, style]}
    >
      {v === 'primary' ? (
        <LinearGradient colors={[c.violet, '#3d8fe8', c.cyan]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}>{content}</LinearGradient>
      ) : (
        <View style={{ backgroundColor: v === 'ghost' ? 'transparent' : v === 'danger' ? 'rgba(255,122,138,0.12)' : c.glassStrong, borderWidth: v === 'ghost' ? 0 : 1, borderColor: v === 'danger' ? 'rgba(255,122,138,0.4)' : c.glassBorder, borderRadius: radius.md }}>{content}</View>
      )}
    </Pressable>
  );
}
