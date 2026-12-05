import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, Share, TextInput, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { LinearGradient } from 'expo-linear-gradient';
import { useApp } from '../core/store';
import { Card, Dim, T, Title } from '../components/Ui';
import Btn from '../components/Btn';
import { fmtBytes } from '../core/format';
import { c, font } from '../theme';
import { t, locale } from '../i18n';

const input = { color: c.text, fontFamily: font.regular, borderColor: c.glassBorder, borderWidth: 1, borderRadius: 12, padding: 12, marginVertical: 10, backgroundColor: 'rgba(255,255,255,0.04)' } as const;

export default function PlanScreen() {
  const { deviceId, plan, activate, startTrial, offers, checkout, waitPayment, pendingToken, clearPendingToken } = useApp();
  const [token, setToken] = useState('');
  const [phone, setPhone] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [payMsg, setPayMsg] = useState('');
  const left = plan.totalBytes - plan.usedBytes;
  const pct = plan.totalBytes ? Math.max(0, Math.min(1, left / plan.totalBytes)) : 0;

  const run = async (key: string, fn: () => Promise<void>) => { setBusy(key); setMsg(''); try { await fn(); } catch (e) { setMsg((e as Error).message); } finally { setBusy(null); } };
  const doActivate = (code: string) => run('act', async () => { await activate(code.trim()); setMsg(t('plan.activated')); setToken(''); });

  useEffect(() => { if (pendingToken) { setToken(pendingToken); clearPendingToken(); doActivate(pendingToken); } }, [pendingToken]); // eslint-disable-line react-hooks/exhaustive-deps

  const buy = (planId: string) => run('pay:' + planId, async () => {
    const r = await checkout(planId, phone.trim() || undefined);
    setPayMsg(`${r.instructions}\n${t('plan.waiting')}`);
    const st = await waitPayment(r.ref);
    setPayMsg(st === 'paid' ? t('plan.paid') : st === 'failed' ? t('plan.failed') : `${t('plan.waiting')}`);
  });

  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 22 }}>
      <Title>{t('plan.title')}</Title>
      <Card>
        <Dim>{t('plan.left')}</Dim>
        <T w="bold" style={{ fontSize: 34, marginTop: 2 }}>{plan.active ? fmtBytes(left) : '—'}</T>
        <View style={{ height: 8, borderRadius: 8, backgroundColor: 'rgba(255,255,255,0.14)', marginTop: 10, overflow: 'hidden' }}>
          <LinearGradient colors={[c.violetLight, c.cyan]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ width: `${pct * 100}%`, height: 8 }} />
        </View>
        <Dim style={{ marginTop: 8 }}>{plan.active ? (plan.expiresAt ? `${t('plan.expires')} ${new Date(plan.expiresAt).toLocaleDateString(locale)}` : t('plan.noExpiry')) : t('plan.none')}</Dim>
      </Card>

      <Card>
        <Dim>{t('plan.token')}</Dim>
        <TextInput value={token} onChangeText={setToken} autoCapitalize="characters" autoCorrect={false} placeholder={t('plan.tokenPh')} placeholderTextColor={c.dim} style={input} />
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Btn ghost style={{ flex: 1 }} label={t('plan.paste')} onPress={async () => setToken((await Clipboard.getStringAsync()).trim())} />
          <Btn style={{ flex: 2 }} label={t('plan.activate')} busy={busy === 'act'} disabled={token.trim().length < 6} onPress={() => doActivate(token)} />
        </View>
        {!!msg && <Dim style={{ marginTop: 8, color: c.text }}>{msg}</Dim>}
      </Card>

      <Card>
        <T w="semi">{t('plan.trial')}</T>
        <Dim style={{ marginVertical: 6 }}>{t('plan.trialSub')}</Dim>
        <Btn ghost label={t('plan.trialBtn')} busy={busy === 'trial'} onPress={() => run('trial', startTrial)} />
      </Card>

      <Card>
        <T w="semi">{t('plan.buy')}</T>
        {offers.length === 0 ? <Dim style={{ marginTop: 6 }}>{t('plan.noOffers')}</Dim> : (
          <>
            <TextInput value={phone} onChangeText={setPhone} keyboardType="phone-pad" placeholder={t('plan.phone')} placeholderTextColor={c.dim} style={input} />
            {offers.map((o) => (
              <View key={o.id} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 8 }}>
                <View><T w="semi">{o.name}</T><Dim>{fmtBytes(o.bytes)} · {o.days} {t('plan.days')}</Dim></View>
                <Btn style={{ width: 120 }} label={`${o.price} ${o.currency === 'XAF' ? 'FCFA' : o.currency}`} busy={busy === 'pay:' + o.id} onPress={() => buy(o.id)} />
              </View>
            ))}
            {!!payMsg && <Dim style={{ marginTop: 6, color: c.text }}>{payMsg}</Dim>}
          </>
        )}
      </Card>

      <Card>
        <Dim>{t('plan.device')}</Dim>
        <T w="semi" style={{ marginTop: 2, fontSize: 13 }}>{deviceId || '…'}</T>
        <Pressable onPress={() => Share.share({ message: deviceId })} accessibilityRole="button"><Dim style={{ marginTop: 8, color: c.cyanSoft }}>{t('plan.share')}</Dim></Pressable>
      </Card>
    </ScrollView>
  );
}
