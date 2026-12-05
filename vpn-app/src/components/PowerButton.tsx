import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Platform, Pressable, useWindowDimensions, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import { c } from '../theme';
import { VpnStatus } from '../core/types';
import Icon from './Icon';
import { t } from '../i18n';

const native = Platform.OS !== 'web';

/** Bouton principal : anneaux animés (pulsation en connexion, respiration quand protégé). */
export default function PowerButton({ status, onPress }: { status: VpnStatus; onPress: () => void }) {
  const { height } = useWindowDimensions();
  const SIZE = height < 700 ? 140 : 184, BOX = SIZE + 92; // réduit sur les petits écrans
  const on = status === 'connected';
  const busy = status === 'connecting' || status === 'disconnecting';
  const pulse = useRef(new Animated.Value(0)).current;
  const press = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    pulse.setValue(0);
    if (!on && !busy) return;
    const loop = Animated.loop(Animated.timing(pulse, { toValue: 1, duration: busy ? 1100 : 2800, easing: Easing.out(Easing.quad), useNativeDriver: native }));
    loop.start();
    return () => loop.stop();
  }, [on, busy, pulse]);

  const ring = (delay: number) => {
    const p = Animated.modulo(Animated.add(pulse, delay), 1);
    return { opacity: p.interpolate({ inputRange: [0, 1], outputRange: [0.5, 0] }), transform: [{ scale: p.interpolate({ inputRange: [0, 1], outputRange: [1, 1.48] }) }] };
  };
  const tint = status === 'error' ? c.err : on ? c.cyan : busy ? c.violetLight : 'rgba(255,255,255,0.4)';

  return (
    <View style={{ width: BOX, height: BOX, alignItems: 'center', justifyContent: 'center' }}>
      {(on || busy) && [0, 0.5].map((d) => (
        <Animated.View key={d} pointerEvents="none" style={[{ position: 'absolute', width: SIZE, height: SIZE, borderRadius: SIZE, borderWidth: 2, borderColor: on ? c.cyan : c.violetLight }, ring(d)]} />
      ))}
      <View pointerEvents="none" style={{ position: 'absolute', width: SIZE + 56, height: SIZE + 56, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.03)' }} />
      <View pointerEvents="none" style={{ position: 'absolute', width: SIZE + 26, height: SIZE + 26, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.045)' }} />
      <Animated.View style={{ transform: [{ scale: press }] }}>
        <Pressable
          onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {}); onPress(); }}
          onPressIn={() => Animated.spring(press, { toValue: 0.95, useNativeDriver: native }).start()}
          onPressOut={() => Animated.spring(press, { toValue: 1, useNativeDriver: native }).start()}
          accessibilityRole="button" accessibilityLabel={on ? t('a11y.disconnect') : t('a11y.connect')} accessibilityState={{ busy }}
        >
          {on ? (
            <LinearGradient colors={[c.violetLight, c.cyan]} start={{ x: 0.15, y: 0 }} end={{ x: 0.85, y: 1 }}
              style={{ width: SIZE, height: SIZE, borderRadius: SIZE, alignItems: 'center', justifyContent: 'center', shadowColor: c.cyan, shadowOpacity: 0.65, shadowRadius: 32, elevation: 16 }}>
              <Icon name="power" size={SIZE * 0.35} color="#fff" stroke={2.2} />
            </LinearGradient>
          ) : (
            <View style={{ width: SIZE, height: SIZE, borderRadius: SIZE, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.07)', borderWidth: 1.5, borderColor: tint }}>
              <Icon name="power" size={SIZE * 0.35} color={status === 'error' ? c.err : busy ? c.violetLight : 'rgba(255,255,255,0.88)'} stroke={2.2} />
            </View>
          )}
        </Pressable>
      </Animated.View>
    </View>
  );
}
