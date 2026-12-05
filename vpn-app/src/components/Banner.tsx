import React from 'react';
import { Linking, Pressable, View } from 'react-native';
import { useApp } from '../core/store';
import { Dim, T } from './Ui';
import Icon from './Icon';
import { c, radius, space } from '../theme';
import { t } from '../i18n';

const Bar = ({ icon, color, bg, children, onPress }: { icon: any; color: string; bg: string; children: React.ReactNode; onPress?: () => void }) => (
  <Pressable disabled={!onPress} onPress={onPress} accessibilityRole={onPress ? 'link' : 'alert'}
    style={{ marginHorizontal: space.xl, marginTop: space.sm, minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.md, paddingVertical: space.sm, borderRadius: radius.md, backgroundColor: bg, borderWidth: 1, borderColor: color }}>
    <Icon name={icon} size={18} color={color} />
    <View style={{ flex: 1 }}>{children}</View>
  </Pressable>
);

/** Bandeaux d'état : mise à jour (obligatoire ou disponible) et hors ligne. */
export default function Banner() {
  const { online, version } = useApp();
  const force = !!version?.forceUpdate, upd = !!version?.updateAvailable;
  const open = version?.downloadUrl ? () => Linking.openURL(version.downloadUrl!) : undefined;
  return (
    <View>
      {(force || upd) && <Bar icon="down" color={force ? c.err : c.violetLight} bg={force ? 'rgba(255,122,138,0.14)' : 'rgba(154,137,255,0.16)'} onPress={open}><T v="bodyStrong" style={{ fontSize: 13 }}>{force ? t('update.force') : t('update.avail')}{open ? ` · ${t('update.btn')}` : ''}</T></Bar>}
      {!online && <Bar icon="cloud-off" color={c.warn} bg="rgba(255,184,107,0.12)"><Dim style={{ color: c.text }}>{t('net.offline')}</Dim></Bar>}
    </View>
  );
}
