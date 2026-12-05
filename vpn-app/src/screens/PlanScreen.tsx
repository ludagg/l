import React, { useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { useApp } from '../core/store';
import { Card, Dim, T } from '../components/Ui';
import { fmtBytes } from '../core/format';
import { c } from '../theme';

export default function PlanScreen() {
  const { deviceId, plan, activate } = useApp();
  const [token, setToken] = useState('');
  const [msg, setMsg] = useState('');
  return (
    <View style={{ flex: 1, padding: 20 }}>
      <Card><Dim>Identifiant de l'appareil</Dim><T>{deviceId || '…'}</T></Card>
      <Card>
        <Dim>Jeton d'activation</Dim>
        <TextInput value={token} onChangeText={setToken} autoCapitalize="none" placeholder="Collez votre jeton"
          placeholderTextColor={c.dim} style={{ color: c.text, borderColor: c.border, borderWidth: 1, borderRadius: 8, padding: 10, marginVertical: 10 }} />
        <Pressable onPress={async () => { try { await activate(token.trim()); setMsg('Forfait activé'); } catch (e) { setMsg((e as Error).message); } }}
          style={{ backgroundColor: c.accent, padding: 12, borderRadius: 8, alignItems: 'center' }}><T>Activer</T></Pressable>
        {!!msg && <Dim style={{ marginTop: 8 }}>{msg}</Dim>}
      </Card>
      <Card>
        <Dim>Forfait</Dim>
        <T>{plan.active ? `${fmtBytes(plan.totalBytes - plan.usedBytes)} restants sur ${fmtBytes(plan.totalBytes)}` : 'Aucun forfait actif'}</T>
        {plan.expiresAt && <Dim>Expire le {new Date(plan.expiresAt).toLocaleDateString()}</Dim>}
      </Card>
    </View>
  );
}
