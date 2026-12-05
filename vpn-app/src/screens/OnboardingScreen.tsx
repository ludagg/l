import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { Background, T } from '../components/Ui';
import Btn from '../components/Btn';
import { c } from '../theme';
import { t } from '../i18n';
import { useApp } from '../core/store';

const Icon = ({ i }: { i: number }) => {
  const p = { width: 84, height: 84, viewBox: '0 0 24 24', fill: 'none', stroke: '#fff', strokeWidth: 1.5, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  if (i === 0) return <Svg {...p}><Path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6l7-3z" /><Path d="M9 12l2 2 4-4" /></Svg>;
  if (i === 1) return <Svg {...p}><Path d="M2 9a15 15 0 0 1 20 0M5 12.5a10 10 0 0 1 14 0M8.5 16a5 5 0 0 1 7 0" /><Circle cx="12" cy="19.5" r="1" /></Svg>;
  return <Svg {...p}><Path d="M13 2L4 14h7l-1 8 9-12h-7l1-8z" /></Svg>;
};

export default function OnboardingScreen() {
  const { finishOnboarding, setTab } = useApp();
  const [i, setI] = useState(0);
  const last = i === 2;
  return (
    <Background>
      <View style={{ flex: 1, padding: 28, justifyContent: 'center', alignItems: 'center' }}>
        <View style={{ width: 160, height: 160, borderRadius: 80, backgroundColor: c.glass, borderWidth: 1, borderColor: c.glassBorder, alignItems: 'center', justifyContent: 'center' }}><Icon i={i} /></View>
        <T w="bold" style={{ fontSize: 28, marginTop: 36, textAlign: 'center' }}>{t(`ob.t${i + 1}`)}</T>
        <T style={{ color: c.dim, marginTop: 10, textAlign: 'center', lineHeight: 22 }}>{t(`ob.d${i + 1}`)}</T>
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 32 }}>
          {[0, 1, 2].map((k) => <View key={k} style={{ width: k === i ? 22 : 8, height: 8, borderRadius: 4, backgroundColor: k === i ? c.violetLight : 'rgba(255,255,255,0.2)' }} />)}
        </View>
        <View style={{ width: '100%', marginTop: 40, gap: 12 }}>
          <Btn label={last ? t('ob.start') : t('ob.next')} onPress={() => { if (last) { setTab('plan'); finishOnboarding(); } else setI(i + 1); }} />
          {!last && <Pressable onPress={finishOnboarding} accessibilityRole="button" style={{ alignItems: 'center', padding: 8 }}><T style={{ color: c.dim }}>{t('ob.skip')}</T></Pressable>}
        </View>
      </View>
    </Background>
  );
}
