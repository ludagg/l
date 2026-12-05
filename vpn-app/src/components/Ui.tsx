import React from 'react';
import { StyleProp, Text, TextStyle, View, ViewStyle } from 'react-native';
import { c, font } from '../theme';

export const Card = ({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) => (
  <View style={[{ backgroundColor: c.glass, borderColor: c.glassBorder, borderWidth: 1, borderRadius: 20, padding: 16, marginBottom: 12 }, style]}>{children}</View>
);
type TP = { children: React.ReactNode; style?: StyleProp<TextStyle>; w?: 'regular' | 'semi' | 'bold' };
export const T = ({ children, style, w = 'regular' }: TP) => <Text style={[{ color: c.text, fontSize: 15, fontFamily: font[w] }, style]}>{children}</Text>;
export const Dim = ({ children, style }: Omit<TP, 'w'>) => <T style={[{ color: c.dim, fontSize: 12 }, style]}>{children}</T>;
export const Title = ({ children }: { children: React.ReactNode }) => <T w="bold" style={{ fontSize: 24, marginBottom: 16 }}>{children}</T>;

/** Halo doux fait de cercles concentriques translucides (pas de flou natif en RN). */
export const Glow = ({ color, size, opacity = 0.5, style }: { color: string; size: number; opacity?: number; style?: StyleProp<ViewStyle> }) => (
  <View pointerEvents="none" style={[{ position: 'absolute', width: size, height: size, alignItems: 'center', justifyContent: 'center' }, style]}>
    {Array.from({ length: 14 }, (_, i) => 1 - i * 0.07).map((k) => (
      <View key={k} style={{ position: 'absolute', width: size * k, height: size * k, borderRadius: size, backgroundColor: color, opacity: opacity / 14 }} />
    ))}
  </View>
);

export const Background = ({ children }: { children: React.ReactNode }) => (
  <View style={{ flex: 1, backgroundColor: c.bg, overflow: 'hidden' }}>
    <Glow color={c.violet} size={420} opacity={0.7} style={{ top: -150, right: -170 }} />
    <Glow color={c.cyan} size={420} opacity={0.45} style={{ bottom: 40, left: -210 }} />
    {children}
  </View>
);
