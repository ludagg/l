import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import * as Linking from 'expo-linking';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createEngine } from './engine';
import { Api, ApiError, Identity } from './api';
import { API_URL, APP_VERSION } from './config';
import { getDeviceId, getSecret, saveSecret, secureGetJson, secureSetJson } from './device';
import { FALLBACK_SERVERS, modeOf } from './servers';
import { t } from '../i18n';
import type { TabKey } from '../components/TabIcon';
export type { TabKey };
import { ConnectConfig, LogEntry, Plan, PlanOffer, Server, Settings, TrafficStats, VersionInfo, VpnStatus } from './types';


const DEFAULTS: Settings = { killSwitch: false, autoReconnect: true, blockQuic: false, dnsFallback: true, apiUrl: '' };
const NO_PLAN: Plan = { active: false, totalBytes: 0, usedBytes: 0, expiresAt: null };
const ZERO: TrafficStats = { upBps: 0, downBps: 0, upBytes: 0, downBytes: 0 };

interface Ctx {
  ready: boolean; onboarded: boolean; finishOnboarding(): void;
  tab: TabKey; setTab(t: TabKey): void;
  status: VpnStatus; stats: TrafficStats; plan: Plan; deviceId: string; logs: LogEntry[]; online: boolean;
  servers: Server[]; server: Server; setServer(s: Server): void; mode: 'fast' | 'dns'; setMode(m: 'fast' | 'dns'): void;
  offers: PlanOffer[]; version: VersionInfo | null;
  settings: Settings; updateSettings(p: Partial<Settings>): void;
  pendingToken: string | null; clearPendingToken(): void;
  toggle(): Promise<void>; activate(token: string): Promise<void>; startTrial(): Promise<void>;
  checkout(planId: string, phone?: string): Promise<{ ref: string; instructions: string }>;
  waitPayment(ref: string): Promise<'paid' | 'failed' | 'pending'>;
  refreshAll(): Promise<void>;
}
const C = createContext<Ctx>(null as any);
export const useApp = () => useContext(C);

const cached = async <T,>(key: string): Promise<T | null> => { try { const v = await AsyncStorage.getItem(key); return v ? (JSON.parse(v) as T) : null; } catch { return null; } };
const cache = (key: string, v: unknown) => AsyncStorage.setItem(key, JSON.stringify(v)).catch(() => {});

export function AppProvider({ children }: { children: React.ReactNode }) {
  const engine = useRef(createEngine()).current;
  const [ready, setReady] = useState(false);
  const [onboarded, setOnboarded] = useState(true);
  const [tab, setTab] = useState<TabKey>('home');
  const [status, setStatus] = useState<VpnStatus>('disconnected');
  const [stats, setStats] = useState(ZERO);
  const [plan, setPlan] = useState(NO_PLAN);
  const [deviceId, setDeviceId] = useState('');
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [online, setOnline] = useState(true);
  const [servers, setServers] = useState<Server[]>(FALLBACK_SERVERS);
  const [server, setServerState] = useState<Server>(FALLBACK_SERVERS[0]);
  const [offers, setOffers] = useState<PlanOffer[]>([]);
  const [version, setVersion] = useState<VersionInfo | null>(null);
  const [settings, setSettings] = useState(DEFAULTS);
  const [pendingToken, setPendingToken] = useState<string | null>(null);
  const identity = useRef<Identity>({ deviceId: '', secret: null, saveSecret });
  const wantConnected = useRef(false);
  const retries = useRef(0);

  const log = useCallback((level: LogEntry['level'], msg: string) => setLogs((l) => [...l.slice(-199), { t: Date.now(), level, msg }]), []);
  const api = useMemo(() => (ready ? new Api(settings.apiUrl || API_URL, identity.current) : null), [ready, settings.apiUrl]);

  // ----- démarrage -----
  useEffect(() => {
    (async () => {
      const id = await getDeviceId();
      identity.current.deviceId = id; identity.current.secret = await getSecret();
      setDeviceId(id);
      const s = await cached<Settings>('settings'); if (s) setSettings({ ...DEFAULTS, ...s });
      setOnboarded((await AsyncStorage.getItem('onboarded')) === '1');
      const p = await cached<Plan>('plan'); if (p) setPlan(p);
      const sv = await cached<Server[]>('servers'); if (sv?.length) { setServers(sv); setServerState(sv[0]); }
      const of = await cached<PlanOffer[]>('offers'); if (of) setOffers(of);
      setReady(true);
    })();
  }, []);

  useEffect(() => {
    const a = engine.onStatus((s) => { setStatus(s); log('info', `état : ${s}`); });
    const b = engine.onStats(setStats);
    return () => { a(); b(); };
  }, [engine, log]);

  // ----- réseau -----
  const guard = useCallback(async <T,>(fn: () => Promise<T>): Promise<T> => {
    try { const r = await fn(); setOnline(true); return r; }
    catch (e) { if (e instanceof ApiError && e.offline) setOnline(false); throw e; }
  }, []);

  const refreshAll = useCallback(async () => {
    if (!api) return;
    try {
      const [p, sv, of] = await guard(() => Promise.all([api.accessState(), api.servers(), api.plans()]));
      setPlan(p); cache('plan', p);
      if (sv.length) { setServers(sv); cache('servers', sv); setServerState((cur) => sv.find((x) => x.id === cur.id) ?? sv[0]); }
      setOffers(of); cache('offers', of);
    } catch (e) { log('warn', `synchronisation : ${(e as Error).message}`); }
    api.version(APP_VERSION).then(setVersion).catch(() => {});
  }, [api, guard, log]);

  useEffect(() => { refreshAll(); }, [refreshAll]);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') refreshAll(); });
    return () => sub.remove();
  }, [refreshAll]);

  // Forfait vérifié toutes les 5 min en connexion ; coupure si épuisé ou expiré.
  useEffect(() => {
    if (status !== 'connected' || !api) return;
    const id = setInterval(async () => {
      try {
        const p = await guard(() => api.accessState()); setPlan(p); cache('plan', p);
        if (!p.active) { log('warn', t('err.noPlan')); wantConnected.current = false; await engine.disconnect(); }
      } catch { /* hors ligne : on garde le tunnel */ }
    }, 5 * 60_000);
    return () => clearInterval(id);
  }, [status, api, engine, guard, log]);

  // ----- liens profonds : aurorevpn://activate?token=XXXX-XXXX-XXXX -----
  useEffect(() => {
    const handle = (url: string | null) => {
      if (!url) return;
      const { hostname, path, queryParams } = Linking.parse(url);
      if ((hostname === 'activate' || path === 'activate') && typeof queryParams?.token === 'string') { setPendingToken(queryParams.token); setTab('plan'); }
    };
    Linking.getInitialURL().then(handle).catch(() => {});
    const sub = Linking.addEventListener('url', (e) => handle(e.url));
    return () => sub.remove();
  }, []);

  // ----- connexion -----
  const connectOnce = useCallback(async (target: Server): Promise<void> => {
    let cfg: ConnectConfig;
    try {
      cfg = await guard(() => api!.connect(target.id));
      secureSetJson('creds', cfg.credentials).catch(() => {});
    } catch (e) {
      // Hors ligne (ex. 0 Mo) : on réutilise les identifiants déjà reçus.
      const creds = e instanceof ApiError && e.offline ? await secureGetJson<ConnectConfig['credentials']>('creds') : null;
      if (!creds) throw e;
      log('warn', 'hors ligne : identifiants en cache');
      cfg = { server: target, credentials: creds };
    }
    await engine.connect(cfg, settings);
  }, [api, engine, guard, log, settings]);

  const toggle = useCallback(async () => {
    if (status === 'connected') { wantConnected.current = false; return engine.disconnect(); }
    if (status !== 'disconnected' && status !== 'error') return;
    if (!api) return;
    wantConnected.current = true; retries.current = 0;
    const order = [server, ...(settings.dnsFallback && modeOf(server) === 'fast' ? servers.filter((s) => modeOf(s) === 'dns') : [])];
    for (const target of order) {
      try { log('info', `connexion à ${target.name}`); await connectOnce(target); if (target.id !== server.id) log('warn', t('home.fallbackUsed')); return; }
      catch (e) { log('error', `${target.name} : ${(e as Error).message}`); if (e instanceof ApiError && (e.status === 402 || e.status === 403)) break; }
    }
    wantConnected.current = false; setStatus('error');
  }, [status, api, server, servers, settings.dnsFallback, engine, connectOnce, log]);

  // Reconnexion automatique si le tunnel tombe sans action de l'utilisateur (3 essais espacés).
  useEffect(() => {
    if (status !== 'disconnected' || !wantConnected.current || !settings.autoReconnect || retries.current >= 3) return;
    const id = setTimeout(() => { retries.current += 1; log('info', `reconnexion (${retries.current}/3)`); connectOnce(server).catch((e) => log('error', (e as Error).message)); }, 2000 * (retries.current + 1));
    return () => clearTimeout(id);
  }, [status, settings.autoReconnect, server, connectOnce, log]);

  const mode = modeOf(server);
  const value: Ctx = {
    ready, onboarded, finishOnboarding: () => { setOnboarded(true); AsyncStorage.setItem('onboarded', '1'); },
    tab, setTab, status, stats, plan, deviceId, logs, online, servers, server, setServer: setServerState, mode,
    setMode: (m) => { const s = servers.find((x) => modeOf(x) === m); if (s) setServerState(s); else log('warn', t('err.noServer')); },
    offers, version, settings, refreshAll,
    updateSettings: (p) => setSettings((s) => { const n = { ...s, ...p }; cache('settings', n); return n; }),
    pendingToken, clearPendingToken: () => setPendingToken(null),
    toggle,
    activate: async (token) => { const p = await guard(() => api!.activate(token)); setPlan(p); cache('plan', p); log('info', t('plan.activated')); refreshAll(); },
    startTrial: async () => { const p = await guard(() => api!.trial()); setPlan(p); cache('plan', p); refreshAll(); },
    checkout: async (planId, phone) => guard(() => api!.checkout(planId, phone)),
    waitPayment: async (ref) => {
      for (let i = 0; i < 40; i++) {
        const r = await guard(() => api!.payStatus(ref));
        if (r.status !== 'pending') { if (r.status === 'paid') await refreshAll(); return r.status; }
        await new Promise((res) => setTimeout(res, 3000));
      }
      return 'pending';
    },
  };
  return <C.Provider value={value}>{children}</C.Provider>;
}
