import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Background, T, Dim } from '../components/Ui';
import Btn from '../components/Btn';
import Icon, { IconName } from '../components/Icon';
import { LogoMark } from '../components/Logo';
import { c, space } from '../theme';
import { t } from '../i18n';
import { useApp } from '../core/store';

const ICONS: IconName[] = ['shield', 'wifi', 'bolt'];

export default function OnboardingScreen() {
  const { finishOnboarding, setTab } = useApp();
  const insets = useSafeAreaInsets();
  const [i, setI] = useState(0);
  const last = i === 2;
  return (
    <Background>
      <View style={{ flex: 1, paddingTop: insets.top + space.xl, paddingBottom: insets.bottom + space.xl, paddingHorizontal: space.xxl }}>
        <View style={{ alignItems: 'flex-start' }}><LogoMark size={40} /></View>
        <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
          <View style={{ width: 168, height: 168, borderRadius: 84, backgroundColor: c.glass, borderWidth: 1, borderColor: c.glassBorder, alignItems: 'center', justifyContent: 'center' }}>
            <View style={{ width: 120, height: 120, borderRadius: 60, backgroundColor: 'rgba(154,137,255,0.2)', alignItems: 'center', justifyContent: 'center' }}><Icon name={ICONS[i]} size={56} color="#fff" stroke={1.6} /></View>
          </View>
          <T v="display" style={{ marginTop: space.huge, textAlign: 'center' }}>{t(`ob.t${i + 1}`)}</T>
          <Dim v="body" style={{ marginTop: space.md, textAlign: 'center', maxWidth: 300 }}>{t(`ob.d${i + 1}`)}</Dim>
          <View style={{ flexDirection: 'row', gap: 8, marginTop: space.huge }} accessibilityLabel={`${i + 1}/3`}>
            {[0, 1, 2].map((k) => <View key={k} style={{ width: k === i ? 24 : 8, height: 8, borderRadius: 4, backgroundColor: k === i ? c.violetLight : 'rgba(255,255,255,0.2)' }} />)}
          </View>
        </View>
        <Btn label={last ? t('ob.start') : t('ob.next')} onPress={() => { if (last) { setTab('plan'); finishOnboarding(); } else setI(i + 1); }} />
        <View style={{ height: 52, justifyContent: 'center', alignItems: 'center' }}>
          {!last && <Pressable onPress={finishOnboarding} accessibilityRole="button" style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: space.xl }}><T v="bodyStrong" color={c.dim}>{t('ob.skip')}</T></Pressable>}
        </View>
      </View>
    </Background>
  );
}
