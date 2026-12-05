import React, { useEffect, useRef } from 'react';
import { Animated, Platform, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp } from '../core/store';
import { c, radius, space } from '../theme';
import { T } from './Ui';
import Icon from './Icon';

/** Message bref en haut de l'écran (remplace les textes d'erreur dispersés). */
export default function Toast() {
  const { toast } = useApp();
  const insets = useSafeAreaInsets();
  const y = useRef(new Animated.Value(-120)).current;
  useEffect(() => {
    if (!toast) return;
    Animated.spring(y, { toValue: 0, useNativeDriver: Platform.OS !== 'web', bounciness: 6 }).start();
    const id = setTimeout(() => Animated.timing(y, { toValue: -120, duration: 220, useNativeDriver: Platform.OS !== 'web' }).start(), 3200);
    return () => clearTimeout(id);
  }, [toast, y]);
  if (!toast) return null;
  const col = toast.kind === 'error' ? c.err : toast.kind === 'success' ? c.ok : c.cyanSoft;
  return (
    <Animated.View pointerEvents="none" accessibilityLiveRegion="polite" style={{ position: 'absolute', top: insets.top + space.sm, left: space.lg, right: space.lg, transform: [{ translateY: y }] }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md + 2, borderRadius: radius.md, backgroundColor: c.bgElev, borderWidth: 1, borderColor: col }}>
        <Icon name={toast.kind === 'error' ? 'alert' : toast.kind === 'success' ? 'check' : 'info'} size={20} color={col} />
        <View style={{ flex: 1 }}><T v="bodyStrong">{toast.msg}</T></View>
      </View>
    </Animated.View>
  );
}
