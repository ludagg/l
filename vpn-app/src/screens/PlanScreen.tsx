import React, { useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useApp } from '../core/store';
import { Card, Dim, T, Title } from '../components/Ui';
import { fmtBytes } from '../core/format';
import { c, font } from '../theme';

export default function PlanScreen() {
  const { deviceId, plan, activate } = useApp();
  const [token, setToken] = useState('');
  const [msg, setMsg] = useState('');
  const left = plan.totalBytes - plan.usedBytes;
  const pct = plan.totalBytes ? Math.max(0, Math.min(1, left / plan.totalBytes)) : 0;
  return (
    <View style={{ flex: 1, padding: 22 }}>
      <Title>Forfait</Title>
      <Card>
        <Dim>Données restantes</Dim>
        <T w="bold" style={{ fontSize: 34, marginTop: 2 }}>{plan.active ? fmtBytes(left) : '—'}</T>
        <View style={{ height: 8, borderRadius: 8, backgroundColor: 'rgba(255,255,255,0.14)', marginTop: 10, overflow: 'hidden' }}>
          <LinearGradient colors={[c.violetLight, c.cyan]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ width: `${pct * 100}%`, height: 8 }} />
        </View>
        <Dim style={{ marginTop: 8 }}>{plan.active ? (plan.expiresAt ? `Expire le ${new Date(plan.expiresAt).toLocaleDateString()}` : 'Sans expiration') : 'Aucun forfait actif'}</Dim>
      </Card>
      <Card>
        <Dim>Jeton d'activation</Dim>
        <TextInput value={token} onChangeText={setToken} autoCapitalize="none" placeholder="Collez votre jeton" placeholderTextColor={c.dim}
          style={{ color: c.text, fontFamily: font.regular, borderColor: c.glassBorder, borderWidth: 1, borderRadius: 12, padding: 12, marginVertical: 10, backgroundColor: 'rgba(255,255,255,0.04)' }} />
        <Pressable onPress={async () => { try { await activate(token.trim()); setMsg('Forfait activé'); setToken(''); } catch (e) { setMsg((e as Error).message); } }}>
          <LinearGradient colors={[c.violet, c.cyan]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ padding: 14, borderRadius: 14, alignItems: 'center' }}>
            <T w="semi">Activer</T>
          </LinearGradient>
        </Pressable>
        {!!msg && <Dim style={{ marginTop: 8 }}>{msg}</Dim>}
      </Card>
      <Card><Dim>Identifiant de l'appareil</Dim><T w="semi" style={{ marginTop: 2, fontSize: 13 }}>{deviceId || '…'}</T></Card>
    </View>
  );
}
