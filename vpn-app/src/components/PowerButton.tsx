import React from 'react';
import { Pressable, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Path } from 'react-native-svg';
import { c } from '../theme';
import { VpnStatus } from '../core/types';

const SIZE = 188;
const Icon = ({ size, color }: { size: number; color: string }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
    <Path d="M12 3v8" /><Path d="M6.3 6.8a8 8 0 1 0 11.4 0" />
  </Svg>
);

export default function PowerButton({ status, onPress }: { status: VpnStatus; onPress: () => void }) {
  const on = status === 'connected';
  const busy = status === 'connecting' || status === 'disconnecting';
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={on ? 'Couper le VPN' : 'Activer le VPN'} style={{ width: SIZE + 60, height: SIZE + 60, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ position: 'absolute', width: SIZE + 60, height: SIZE + 60, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.03)' }} />
      <View style={{ position: 'absolute', width: SIZE + 28, height: SIZE + 28, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.04)' }} />
      {on ? (
        <LinearGradient colors={[c.violetLight, c.cyan]} start={{ x: 0.2, y: 0 }} end={{ x: 0.8, y: 1 }}
          style={{ width: SIZE, height: SIZE, borderRadius: SIZE, alignItems: 'center', justifyContent: 'center', shadowColor: c.cyan, shadowOpacity: 0.7, shadowRadius: 30, elevation: 14 }}>
          <Icon size={64} color="#fff" />
        </LinearGradient>
      ) : (
        <View style={{ width: SIZE, height: SIZE, borderRadius: SIZE, alignItems: 'center', justifyContent: 'center', backgroundColor: c.glass, borderWidth: 1, borderColor: 'rgba(255,255,255,0.28)', opacity: busy ? 0.6 : 1 }}>
          <Icon size={64} color="rgba(255,255,255,0.85)" />
        </View>
      )}
    </Pressable>
  );
}
