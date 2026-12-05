import React from 'react';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import { c } from '../theme';

/** Mini courbe de débit (valeurs récentes). */
export default function Sparkline({ values, width = 120, height = 36, color = c.cyan }: { values: number[]; width?: number; height?: number; color?: string }) {
  const n = Math.max(values.length, 2), max = Math.max(...values, 1);
  const pts = (values.length ? values : [0, 0]).map((v, i) => [(i / (n - 1)) * width, height - 2 - (v / max) * (height - 6)] as const);
  const line = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ');
  return (
    <Svg width={width} height={height}>
      <Defs><LinearGradient id="sp" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor={color} stopOpacity="0.35" /><Stop offset="1" stopColor={color} stopOpacity="0" /></LinearGradient></Defs>
      <Path d={`${line} L${width} ${height} L0 ${height} Z`} fill="url(#sp)" />
      <Path d={line} stroke={color} strokeWidth={2} fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}
