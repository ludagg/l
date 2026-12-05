import React from 'react';
import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { View } from 'react-native';
import { BRAND } from '../core/config';
import { T } from './Ui';

/** Symbole : une arche (le tunnel) laissant passer un point de lumière. */
export function LogoMark({ size = 32 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64" accessibilityLabel={BRAND}>
      <Defs>
        <LinearGradient id="g" x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor="#8f7bff" /><Stop offset="1" stopColor="#2bd0e0" /></LinearGradient>
      </Defs>
      <Rect width="64" height="64" rx="18" fill="url(#g)" />
      <Path d="M18 47V30a14 14 0 0 1 28 0v17" fill="none" stroke="#fff" strokeWidth="5" strokeLinecap="round" />
      <Circle cx="32" cy="38" r="4.2" fill="#fff" />
    </Svg>
  );
}

export function Wordmark() {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <LogoMark size={30} />
      <T v="heading" style={{ fontSize: 20, letterSpacing: 0.3 }}>{BRAND}</T>
    </View>
  );
}
