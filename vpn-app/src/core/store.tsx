import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createEngine } from './engine';
import { Api } from './api';
import { getDeviceId } from './device';
import { SERVERS } from './servers';
import { LogEntry, Plan, Server, Settings, TrafficStats, VpnStatus } from './types';

const DEFAULTS: Settings = { killSwitch: false, autoReconnect: true, blockQuic: false, dnsFallback: true, apiUrl: '' };
const NO_PLAN: Plan = { active: false, totalBytes: 0, usedBytes: 0, expiresAt: null };
const ZERO: TrafficStats = { upBps: 0, downBps: 0, upBytes: 0, downBytes: 0 };

interface Ctx {
  status: VpnStatus; stats: TrafficStats; plan: Plan; deviceId: string; logs: LogEntry[];
  server: Server; setServer(s: Server): void;
  settings: Settings; updateSettings(p: Partial<Settings>): void;
  toggle(): Promise<void>; activate(token: string): Promise<void>; refreshPlan(): Promise<void>;
}
const C = createContext<Ctx>(null as any);
export const useApp = () => useContext(C);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const engine = useRef(createEngine()).current;
  const [status, setStatus] = useState<VpnStatus>('disconnected');
  const [stats, setStats] = useState(ZERO);
  const [plan, setPlan] = useState(NO_PLAN);
  const [deviceId, setDeviceId] = useState('');
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [server, setServer] = useState(SERVERS[0]);
  const [settings, setSettings] = useState(DEFAULTS);

  const log = (level: LogEntry['level'], msg: string) => setLogs((l) => [...l.slice(-199), { t: Date.now(), level, msg }]);
  const api = useMemo(() => (settings.apiUrl ? new Api(settings.apiUrl) : null), [settings.apiUrl]);

  useEffect(() => {
    getDeviceId().then(setDeviceId);
    AsyncStorage.getItem('settings').then((v) => v && setSettings({ ...DEFAULTS, ...JSON.parse(v) }));
    const a = engine.onStatus((s) => { setStatus(s); log('info', `état: ${s}`); });
    const b = engine.onStats(setStats);
    return () => { a(); b(); };
  }, [engine]);

  const refreshPlan = async () => {
    if (!api || !deviceId) return;
    try { setPlan(await api.accessState(deviceId)); } catch (e) { log('error', `forfait: ${(e as Error).message}`); }
  };
  useEffect(() => { refreshPlan(); }, [api, deviceId]);

  const value: Ctx = {
    status, stats, plan, deviceId, logs, server, setServer, settings, refreshPlan,
    updateSettings: (p) => setSettings((s) => { const n = { ...s, ...p }; AsyncStorage.setItem('settings', JSON.stringify(n)); return n; }),
    toggle: async () => {
      if (status === 'connected') return engine.disconnect();
      if (status !== 'disconnected' && status !== 'error') return;
      if (api && !plan.active) { log('warn', 'aucun forfait actif'); return; }
      try { log('info', `connexion à ${server.name}`); await engine.connect(server, settings); }
      catch (e) { setStatus('error'); log('error', (e as Error).message); }
    },
    activate: async (token) => {
      if (!api) throw new Error("Renseignez l'URL de l'API dans Réglages");
      setPlan(await api.activate(deviceId, token)); log('info', 'forfait activé');
    },
  };
  return <C.Provider value={value}>{children}</C.Provider>;
}
