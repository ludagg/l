import React from 'react';
import Svg, { Circle, Path } from 'react-native-svg';

export type IconName = 'power' | 'shield' | 'globe' | 'ticket' | 'sliders' | 'chevron' | 'check' | 'copy' | 'chat' | 'bolt' | 'wifi' | 'alert' | 'info' | 'share' | 'refresh' | 'down' | 'up' | 'lock' | 'clock' | 'help' | 'terminal' | 'gift' | 'cloud-off';

const P: Record<IconName, React.ReactNode> = {
  power: <><Path d="M12 3v8" /><Path d="M6.3 6.8a8 8 0 1 0 11.4 0" /></>,
  shield: <><Path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6l7-3z" /><Path d="M9 12l2 2 4-4" /></>,
  globe: <><Circle cx="12" cy="12" r="9" /><Path d="M3 12h18" /><Path d="M12 3c2.5 2.7 3.8 5.7 3.8 9s-1.3 6.3-3.8 9c-2.5-2.7-3.8-5.7-3.8-9S9.5 5.7 12 3z" /></>,
  ticket: <><Path d="M4 8.5a2 2 0 0 0 0 4v0a2 2 0 0 1 0 4v.5h16v-.5a2 2 0 0 1 0-4v0a2 2 0 0 0 0-4V7.5H4v1z" /><Path d="M14 7.5v9" strokeDasharray="2 2.5" /></>,
  sliders: <><Path d="M4 7h9M17 7h3M4 17h3M11 17h9" /><Circle cx="15" cy="7" r="2" /><Circle cx="9" cy="17" r="2" /></>,
  chevron: <Path d="M9 6l6 6-6 6" />,
  check: <Path d="M5 12.5l4.5 4.5L19 7.5" />,
  copy: <><Path d="M9 9h10v11H9z" /><Path d="M5 15V4h10" /></>,
  chat: <><Path d="M4 5h16v11H9l-5 4V5z" /></>,
  bolt: <Path d="M13 2L4 14h7l-1 8 9-12h-7l1-8z" />,
  wifi: <><Path d="M2 9a15 15 0 0 1 20 0M5 12.5a10 10 0 0 1 14 0M8.5 16a5 5 0 0 1 7 0" /><Circle cx="12" cy="19.5" r="1" /></>,
  alert: <><Path d="M12 3l10 18H2L12 3z" /><Path d="M12 10v5M12 18v.5" /></>,
  info: <><Circle cx="12" cy="12" r="9" /><Path d="M12 11v6M12 7.5v.5" /></>,
  share: <><Path d="M12 3v12M7 8l5-5 5 5" /><Path d="M5 14v6h14v-6" /></>,
  refresh: <><Path d="M20 11a8 8 0 1 0-2 6" /><Path d="M20 4v7h-7" /></>,
  down: <Path d="M12 5v14M6 13l6 6 6-6" />,
  up: <Path d="M12 19V5M6 11l6-6 6 6" />,
  lock: <><Path d="M6 11h12v9H6z" /><Path d="M8.5 11V8a3.5 3.5 0 0 1 7 0v3" /></>,
  clock: <><Circle cx="12" cy="12" r="9" /><Path d="M12 7v5l3 2" /></>,
  help: <><Circle cx="12" cy="12" r="9" /><Path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 .9-1 1.7M12 17v.5" /></>,
  terminal: <><Path d="M4 5h16v14H4z" /><Path d="M7.5 10l3 2.5-3 2.5M13 15h4" /></>,
  gift: <><Path d="M4 10h16v10H4zM3 7h18v3H3zM12 7v13" /><Path d="M12 7C10 3 6.5 4 7.5 6.5 8 7.5 10 7 12 7zM12 7c2-4 5.500-3 4.500-.5C16 7.500 14 7 12 7z" /></>,
  'cloud-off': <><Path d="M3 3l18 18" /><Path d="M7 18a4.500 4.500 0 0 1-.5-9A6 6 0 0 1 12 5c1.200 0 2.300.4 3.200 1M18 18.500A3.500 3.500 0 0 0 19 12a5 5 0 0 0-1-.2" /></>,
};

export default function Icon({ name, size = 22, color = '#fff', stroke = 1.9 }: { name: IconName; size?: number; color?: string; stroke?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {P[name]}
    </Svg>
  );
}
