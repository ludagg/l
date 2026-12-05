import React from 'react';
import Svg, { Circle, Path } from 'react-native-svg';

export type TabKey = 'home' | 'servers' | 'plan' | 'settings';

export default function TabIcon({ name, color, size = 24 }: { name: TabKey; color: string; size?: number }) {
  const p = { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: color, strokeWidth: 1.9, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  switch (name) {
    case 'home': // bouclier
      return <Svg {...p}><Path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6l7-3z" /><Path d="M9 12l2 2 4-4" /></Svg>;
    case 'servers': // globe
      return <Svg {...p}><Circle cx="12" cy="12" r="9" /><Path d="M3 12h18" /><Path d="M12 3c2.5 2.7 3.8 5.7 3.8 9s-1.3 6.3-3.8 9c-2.5-2.7-3.8-5.7-3.8-9S9.5 5.7 12 3z" /></Svg>;
    case 'plan': // ticket
      return <Svg {...p}><Path d="M4 8a2 2 0 0 0 0 4v0a2 2 0 0 1 0 4v1h16v-1a2 2 0 0 1 0-4v0a2 2 0 0 0 0-4V7H4v1z" transform="translate(0 -0.5)" /><Path d="M14 7v10" strokeDasharray="2 2.5" /></Svg>;
    default: // réglages
      return <Svg {...p}><Path d="M4 7h9M17 7h3M4 17h3M11 17h9" /><Circle cx="15" cy="7" r="2" /><Circle cx="9" cy="17" r="2" /></Svg>;
  }
}
