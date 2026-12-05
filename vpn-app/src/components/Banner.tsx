import React from 'react';
import { Linking, Pressable, View } from 'react-native';
import { useApp } from '../core/store';
import { Dim, T } from './Ui';
import { c } from '../theme';
import { t } from '../i18n';

export default function Banner() {
  const { online, version } = useApp();
  const force = version?.forceUpdate, upd = version?.updateAvailable;
  return (
    <View>
      {(force || upd) && (
        <Pressable onPress={() => version?.downloadUrl && Linking.openURL(version.downloadUrl)} accessibilityRole="link"
          style={{ marginHorizontal: 22, marginTop: 10, padding: 10, borderRadius: 12, backgroundColor: force ? 'rgba(255,122,138,0.18)' : 'rgba(143,123,255,0.2)', borderWidth: 1, borderColor: force ? c.err : c.violetLight }}>
          <T w="semi" style={{ fontSize: 13 }}>{force ? t('update.force') : t('update.avail')} {version?.downloadUrl ? `· ${t('update.btn')}` : ''}</T>
        </Pressable>
      )}
      {!online && (
        <View style={{ marginHorizontal: 22, marginTop: 10, padding: 10, borderRadius: 12, backgroundColor: 'rgba(255,184,107,0.14)', borderWidth: 1, borderColor: c.warn }}>
          <Dim style={{ color: c.text }}>{t('net.offline')}</Dim>
        </View>
      )}
    </View>
  );
}
