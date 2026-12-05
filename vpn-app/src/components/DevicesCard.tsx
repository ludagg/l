import React, { useCallback, useEffect, useState } from 'react';
import { Share, TextInput, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { useApp } from '../core/store';
import { Card, Chip, Dim, Row, T } from './Ui';
import Btn from './Btn';
import { c, font, HIT, radius, space } from '../theme';
import { t } from '../i18n';
import { AccountDevices } from '../core/types';

/** Gestion des appareils d'un forfait : liste, code d'appairage (propriétaire), départ (membre) et limite atteinte. */
export default function DevicesCard() {
  const { plan, accountDevices, linkCode, removeDevice, leavePlan, notify } = useApp();
  const [data, setData] = useState<AccountDevices | null>(null);
  const [code, setCode] = useState<{ code: string; expiresAt: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(() => accountDevices().then(setData).catch(() => setData(null)), [accountDevices]);
  useEffect(() => { if (plan.active) load(); else { setData(null); setCode(null); } }, [plan.active, plan.devices?.used, load]);

  const run = async (key: string, fn: () => Promise<void>) => { setBusy(key); try { await fn(); await load(); } catch (e) { notify((e as Error).message, 'error'); } finally { setBusy(null); } };
  if (!plan.active || !data) return null;

  const full = data.used >= data.max;
  return (
    <Card>
      <Row icon="lock" title={t('devices.title')} sub={`${data.used}/${data.max} ${t('devices.count')}`} />
      <View style={{ marginTop: space.md, gap: space.sm }}>
        {data.devices.map((d, i) => { const n = data.devices.slice(0, i + 1).filter((x) => !x.you).length; return (
          <View key={d.ref} style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: HIT }}>
            <View style={{ flex: 1 }}>
              <T v="bodyStrong">{d.you ? t('devices.you') : `${t('devices.other')} ${n}`}</T>
              <Dim>{new Date(d.since).toLocaleDateString()}</Dim>
            </View>
            {d.owner && <Chip label={t('devices.owner')} tone="ok" />}
            {data.canManage && !d.owner && <Btn variant="danger" label={t('devices.remove')} busy={busy === d.ref} onPress={() => run(d.ref, () => removeDevice(d.ref))} />}
          </View>
        ); })}
      </View>

      {data.canManage && !full && !code && (
        <Btn style={{ marginTop: space.md }} variant="secondary" icon="share" label={t('devices.add')} busy={busy === 'code'} onPress={() => run('code', async () => setCode(await linkCode()))} />
      )}
      {data.canManage && full && <Dim style={{ marginTop: space.md }}>{t('devices.full').replace('{n}', String(data.max))}</Dim>}
      {data.canManage && code && !full && (
        <View style={{ marginTop: space.md, alignItems: 'center' }}>
          <TextInput editable={false} value={code.code} accessibilityLabel={t('devices.add')} style={{ color: c.text, fontFamily: font.semi, fontSize: 28, letterSpacing: 4, textAlign: 'center' }} />
          <Dim style={{ textAlign: 'center', marginBottom: space.md }}>{t('devices.codeHelp')}</Dim>
          <View style={{ flexDirection: 'row', gap: space.md }}>
            <Btn variant="secondary" icon="copy" style={{ flex: 1 }} label={t('plan.copy')} onPress={async () => { await Clipboard.setStringAsync(code.code); notify(t('plan.copied'), 'success'); }} />
            <Btn variant="secondary" icon="share" style={{ flex: 1 }} label={t('devices.codeShare')} onPress={() => Share.share({ message: code.code })} />
          </View>
        </View>
      )}
      {!data.canManage && (
        <>
          <Dim style={{ marginTop: space.md }}>{t('devices.member')}</Dim>
          <Btn style={{ marginTop: space.md }} variant="danger" label={t('devices.leave')} busy={busy === 'leave'} onPress={() => run('leave', leavePlan)} />
        </>
      )}
    </Card>
  );
}

/** Pour un appareil sans forfait : saisie d'un code d'appairage créé sur l'appareil propriétaire. */
export function JoinCard() {
  const { joinPlan, plan, notify } = useApp();
  const [code, setCode] = useState(''); const [busy, setBusy] = useState(false); const [focus, setFocus] = useState(false); const [err, setErr] = useState('');
  if (plan.active) return null;
  const go = async () => { setBusy(true); setErr(''); try { await joinPlan(code.trim()); setCode(''); } catch (e) { setErr((e as Error).message); notify((e as Error).message, 'error'); } finally { setBusy(false); } };
  return (
    <Card>
      <Row icon="share" title={t('devices.joinTitle')} sub={t('devices.joinSub')} />
      <TextInput value={code} onChangeText={(v) => { setCode(v); setErr(''); }} autoCapitalize="characters" autoCorrect={false} placeholder="XXXX-XXXX" placeholderTextColor={c.faint}
        onFocus={() => setFocus(true)} onBlur={() => setFocus(false)} accessibilityLabel={t('devices.joinTitle')} returnKeyType="done" onSubmitEditing={() => code.trim().length >= 6 && go()}
        style={{ marginTop: space.md, minHeight: HIT, color: c.text, fontFamily: font.semi, fontSize: 17, letterSpacing: 1.5, borderRadius: radius.md, paddingHorizontal: space.lg, backgroundColor: 'rgba(255,255,255,0.05)', borderWidth: 1.5, borderColor: err ? c.err : focus ? c.violetLight : c.glassBorder }} />
      {!!err && <Dim style={{ color: c.err, marginTop: 6 }}>{err}</Dim>}
      <Btn style={{ marginTop: space.md }} label={t('devices.joinBtn')} busy={busy} disabled={code.trim().length < 6} onPress={go} />
    </Card>
  );
}
