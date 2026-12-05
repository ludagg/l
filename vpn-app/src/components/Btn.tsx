import React from 'react';
import { ActivityIndicator, Pressable, StyleProp, ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { c } from '../theme';
import { T } from './Ui';

export default function Btn({ label, onPress, busy, ghost, disabled, style }: { label: string; onPress: () => void; busy?: boolean; ghost?: boolean; disabled?: boolean; style?: StyleProp<ViewStyle> }) {
  const off = busy || disabled;
  const inner = busy ? <ActivityIndicator color="#fff" /> : <T w="semi">{label}</T>;
  return (
    <Pressable onPress={onPress} disabled={off} accessibilityRole="button" accessibilityLabel={label} style={[{ opacity: off ? 0.6 : 1 }, style]}>
      {ghost ? (
        <Pressable style={{ padding: 13, borderRadius: 14, alignItems: 'center', borderWidth: 1, borderColor: c.glassBorder, backgroundColor: c.glass }} onPress={onPress} disabled={off}>{inner}</Pressable>
      ) : (
        <LinearGradient colors={[c.violet, c.cyan]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ padding: 14, borderRadius: 14, alignItems: 'center' }}>{inner}</LinearGradient>
      )}
    </Pressable>
  );
}
