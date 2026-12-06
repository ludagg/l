import React, { useEffect, useState } from 'react';
import { Linking, Share, TextInput, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { useApp } from '../core/store';
import { Card, Chip, Dim, Label, Row, T, Title } from '../components/Ui';
import Screen from '../components/Screen';
import Btn from '../components/Btn';
import QuotaRing from '../components/QuotaRing';
import DevicesCard, { JoinCard } from '../components/DevicesCard';
import { fmtBytes } from '../core/format';
import { c, font, HIT, radius, space } from '../theme';
import { t, locale } from '../i18n';
import { PlanOffer } from '../core/types';

export default function PlanScreen() {
  const { deviceId, plan, activate, startTrial, trialUsed, offers, whatsapp, pendingToken, clearPendingToken, notify, refreshAll } = useApp();
  const [token, setToken] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [focus, setFocus] = useState(false);
  const [err, setErr] = useState('');
  const left = plan.totalBytes - plan.usedBytes;
  const pct = plan.totalBytes ? Math.max(0, Math.min(1, left / plan.totalBytes)) : 0;
  const daysLeft = plan.expiresAt ? Math.max(0, Math.ceil((new Date(plan.expiresAt).getTime() - Date.now()) / 86_400_000)) : null;

  const run = async (key: string, fn: () => Promise<void>) => { setBusy(key); setErr(''); try { await fn(); } catch (e) { const m = (e as Error).message; setErr(m); notify(m, 'error'); } finally { setBusy(null); } };
  const doActivate = (code: string) => run('act', async () => { await activate(code.trim()); setToken(''); });
  useEffect(() => { if (pendingToken) { setToken(pendingToken); clearPendingToken(); doActivate(pendingToken); } }, [pendingToken]); // eslint-disable-line react-hooks/exhaustive-deps

  // Vente manuelle : WhatsApp s'ouvre avec la commande (forfait + identifiant de l'appareil pour le crédit).
  const order = (o: PlanOffer) => {
    const text = `${t('plan.wa')} ${o.name} (${o.price} ${o.currency === 'XAF' ? 'FCFA' : o.currency}).\nID: ${deviceId}\nRéf: ${o.id}`;
    Linking.openURL(`https://wa.me/${whatsapp}?text=${encodeURIComponent(text)}`).catch(() => notify(t('plan.noWhatsapp'), 'error'));
  };
  const perGb = (o: PlanOffer) => (o.bytes > 0 ? o.price / (o.bytes / 1024 ** 3) : Infinity);
  const anyBytes = offers.some((o) => o.bytes > 0);
  const best = anyBytes && offers.length > 1 ? offers.reduce((a, b) => (perGb(b) < perGb(a) ? b : a)).id : null;

  return (
    <Screen onRefresh={refreshAll}>
      <Title>{t('plan.title')}</Title>

      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: space.xl }}>
        <QuotaRing pct={plan.active ? (plan.unlimited ? 1 : pct) : 0}>
          <T v="title">{plan.active ? (plan.unlimited ? '∞' : Math.round(pct * 100) + '%') : '0%'}</T>
        </QuotaRing>
        <View style={{ flex: 1 }}>
          <Dim>{t('plan.left')}</Dim>
          <T v="display">{!plan.active ? '—' : plan.unlimited ? t('home.unlimited') : fmtBytes(left)}</T>
          <Dim style={{ marginTop: 4 }}>
            {plan.active ? (daysLeft === null ? t('plan.noExpiry') : `${daysLeft} ${t('plan.daysLeft')} · ${new Date(plan.expiresAt!).toLocaleDateString(locale)}`) : t('plan.none')}
          </Dim>
        </View>
      </Card>

      {!trialUsed && !plan.active && plan.role !== 'member' && (
        <Card tone="accent">
          <Row icon="gift" title={t('plan.trial')} sub={t('plan.trialSub')} />
          <Btn style={{ marginTop: space.md }} label={t('plan.trialBtn')} busy={busy === 'trial'} onPress={() => run('trial', startTrial)} />
        </Card>
      )}

      <DevicesCard />

      {plan.role !== 'member' && <Card>
        <Row icon="ticket" title={t('plan.activateTitle')} sub={t('plan.token')} />
        <TextInput
          value={token} onChangeText={(v) => { setToken(v); setErr(''); }} autoCapitalize="characters" autoCorrect={false} placeholder={t('plan.tokenPh')} placeholderTextColor={c.faint}
          onFocus={() => setFocus(true)} onBlur={() => setFocus(false)} accessibilityLabel={t('plan.token')} returnKeyType="done" onSubmitEditing={() => token.trim().length >= 6 && doActivate(token)}
          style={{ marginTop: space.md, minHeight: HIT, color: c.text, fontFamily: font.semi, fontSize: 17, letterSpacing: 1.5, borderRadius: radius.md, paddingHorizontal: space.lg, backgroundColor: 'rgba(255,255,255,0.05)', borderWidth: 1.5, borderColor: err ? c.err : focus ? c.violetLight : c.glassBorder }}
        />
        {!!err && <Dim style={{ color: c.err, marginTop: 6 }}>{err}</Dim>}
        <View style={{ flexDirection: 'row', gap: space.md, marginTop: space.md }}>
          <Btn variant="secondary" style={{ flex: 1 }} label={t('plan.paste')} onPress={async () => setToken((await Clipboard.getStringAsync()).trim())} />
          <Btn style={{ flex: 1.4 }} label={t('plan.activate')} busy={busy === 'act'} disabled={token.trim().length < 6} onPress={() => doActivate(token)} />
        </View>
      </Card>}

      <JoinCard />

      <Label>{t('plan.buy')}</Label>
      {offers.length === 0 ? <Dim style={{ marginBottom: space.md }}>{t('plan.noOffers')}</Dim> : (
        <>
          <Dim style={{ marginBottom: space.md }}>{whatsapp ? t('plan.howto') : t('plan.noWhatsapp')}</Dim>
          {offers.map((o) => (
            <Card key={o.id} tone={o.id === best ? 'accent' : undefined}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}><T v="heading">{o.name}</T>{o.id === best && <Chip label={t('plan.best')} tone="ok" />}</View>
                  <Dim>{o.bytes > 0 ? fmtBytes(o.bytes) : t('home.unlimited')} · {o.days} {t('plan.days')}{(o.max_devices ?? 1) > 1 ? ` · ${o.max_devices} ${t('devices.title').toLowerCase()}` : ''}{o.bytes > 0 ? ` · ≈ ${Math.round(perGb(o))} ${o.currency === 'XAF' ? 'FCFA' : o.currency} ${t('plan.perGb')}` : ''}</Dim>
                </View>
              </View>
              <Btn style={{ marginTop: space.md }} icon="chat" disabled={!whatsapp} label={`${t('plan.order')} · ${o.price} ${o.currency === 'XAF' ? 'FCFA' : o.currency}`} onPress={() => order(o)} />
            </Card>
          ))}
        </>
      )}

      <Card style={{ marginTop: space.sm }}>
        <Row icon="lock" title={t('plan.device')} sub={deviceId || '…'} />
        <View style={{ flexDirection: 'row', gap: space.md, marginTop: space.md }}>
          <Btn variant="secondary" icon="copy" style={{ flex: 1 }} label={t('plan.copy')} onPress={async () => { await Clipboard.setStringAsync(deviceId); notify(t('plan.copied'), 'success'); }} />
          <Btn variant="secondary" icon="share" style={{ flex: 1 }} label={t('plan.share')} onPress={() => Share.share({ message: deviceId })} />
        </View>
      </Card>
    </Screen>
  );
}
