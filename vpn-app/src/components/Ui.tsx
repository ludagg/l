import React from 'react';
import { StyleProp, Text, TextStyle, View, ViewStyle } from 'react-native';
import { c, radius, space, type, TypeKey } from '../theme';
import Icon, { IconName } from './Icon';

type TP = { children: React.ReactNode; style?: StyleProp<TextStyle>; v?: TypeKey; color?: string; w?: 'regular' | 'semi' | 'bold'; numberOfLines?: number };
const LEGACY: Record<string, TypeKey> = { regular: 'body', semi: 'bodyStrong', bold: 'title' };
/** Texte : toujours passer par une variante de l'échelle typographique (`v`). */
export const T = ({ children, style, v, w, color = c.text, numberOfLines }: TP) => (
  <Text maxFontSizeMultiplier={1.3} numberOfLines={numberOfLines} style={[type[v ?? LEGACY[w ?? 'regular']], { color }, style]}>{children}</Text>
);
export const Dim = ({ children, style, v = 'caption' }: Omit<TP, 'color' | 'w'>) => <T v={v} color={c.dim} style={style}>{children}</T>;
export const Label = ({ children }: { children: React.ReactNode }) => <T v="label" color={c.faint} style={{ textTransform: 'uppercase', marginBottom: space.sm }}>{children}</T>;
export const Title = ({ children, sub }: { children: React.ReactNode; sub?: string }) => (
  <View style={{ marginBottom: space.xl }}><T v="title">{children}</T>{!!sub && <Dim style={{ marginTop: 4 }} v="body">{sub}</Dim>}</View>
);

export const Card = ({ children, style, tone }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; tone?: 'warn' | 'accent' }) => (
  <View style={[{ backgroundColor: c.glass, borderColor: tone === 'warn' ? 'rgba(255,184,107,0.5)' : tone === 'accent' ? c.violetLight : c.glassBorder, borderWidth: 1, borderRadius: radius.lg, padding: space.lg, marginBottom: space.md }, style]}>{children}</View>
);

export const Chip = ({ label, icon, tone = 'neutral' }: { label: string; icon?: IconName; tone?: 'neutral' | 'ok' | 'accent' | 'warn' }) => {
  const col = tone === 'ok' ? c.ok : tone === 'warn' ? c.warn : tone === 'accent' ? c.cyanSoft : c.dim;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.pill, backgroundColor: 'rgba(255,255,255,0.07)', alignSelf: 'flex-start' }}>
      {icon && <Icon name={icon} size={13} color={col} stroke={2.2} />}
      <T v="micro" color={col}>{label}</T>
    </View>
  );
};

export const Divider = () => <View style={{ height: 1, backgroundColor: c.hairline, marginVertical: space.sm }} />;

/** Ligne de liste : icône, titre, sous-titre, élément de droite. */
export const Row = ({ icon, title, sub, right }: { icon?: IconName; title: string; sub?: string; right?: React.ReactNode }) => (
  <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 52 }}>
    {icon && <View style={{ width: 36, height: 36, borderRadius: 11, backgroundColor: 'rgba(154,137,255,0.16)', alignItems: 'center', justifyContent: 'center' }}><Icon name={icon} size={19} color={c.violetLight} /></View>}
    <View style={{ flex: 1 }}><T v="bodyStrong">{title}</T>{!!sub && <Dim>{sub}</Dim>}</View>
    {right}
  </View>
);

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
    <Glow color={c.violet} size={440} opacity={0.6} style={{ top: -170, right: -180 }} />
    <Glow color={c.cyan} size={420} opacity={0.32} style={{ bottom: 60, left: -220 }} />
    {children}
  </View>
);

export const Empty = ({ icon, title, sub, children }: { icon: IconName; title: string; sub?: string; children?: React.ReactNode }) => (
  <View style={{ alignItems: 'center', paddingVertical: space.huge, paddingHorizontal: space.xl }}>
    <View style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: c.glass, borderWidth: 1, borderColor: c.glassBorder, alignItems: 'center', justifyContent: 'center', marginBottom: space.lg }}><Icon name={icon} size={30} color={c.dim} /></View>
    <T v="heading" style={{ textAlign: 'center' }}>{title}</T>
    {!!sub && <Dim v="body" style={{ textAlign: 'center', marginTop: 6 }}>{sub}</Dim>}
    {children && <View style={{ marginTop: space.lg, alignSelf: 'stretch' }}>{children}</View>}
  </View>
);
