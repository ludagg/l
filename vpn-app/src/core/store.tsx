import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import * as Linking from 'expo-linking';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createEngine, engineLogs, engineMessages, takeCrashReport } from './engine';
import { Api, ApiError, Identity } from './api';
import { API_URL, APP_VERSION } from './config';
import { getDeviceId, getSecret, saveSecret, secureGetJson, secureSetJson } from './device';
import { FALLBACK_SERVERS, applyOperator, fallbackOrder, modeOf, orderServers } from './servers';
import { t } from '../i18n';
export type TabKey = 'home' | 'servers' | 'plan' | 'settings';
import { AccountDevices, ConnectConfig, LogEntry, Mode, Network, Plan, PlanOffer, Server, Settings, TrafficStats, VersionInfo, VpnStatus } from './types';


const DEFAULTS: Settings = { killSwitch: false, autoReconnect: true, blockQuic: false, dnsFallback: true, apiUrl: '', operator: '' };
const NO_PLAN: Plan = { active: false, unlimited: false, totalBytes: 0, usedBytes: 0, expiresAt: null };
const ZERO: TrafficStats = { upBps: 0, downBps: 0, upBytes: 0, downBytes: 0 };

export interface ToastMsg { id: number; msg: string; kind: 'error' | 'success' | 'info' }

interface Ctx {
  toast: ToastMsg | null; notify(msg: string, kind?: ToastMsg['kind']): void;
  connectedAt: number | null; downHistory: number[]; trialUsed: boolean;
  ready: boolean; boot: string; onboarded: boolean; finishOnboarding(): void;
  tab: TabKey; setTab(t: TabKey): void;
  status: VpnStatus; stats: TrafficStats; plan: Plan; deviceId: string; logs: LogEntry[]; online: boolean;
  servers: Server[]; network: Network; server: Server; setServer(s: Server): void; mode: Mode; setMode(m: Mode): void;
  offers: PlanOffer[]; whatsapp: string | null; version: VersionInfo | null;
  settings: Settings; updateSettings(p: Partial<Settings>): void;
  pendingToken: string | null; clearPendingToken(): void;
  toggle(): Promise<void>; activate(token: string): Promise<void>; startTrial(): Promise<void>;
  accountDevices(): Promise<AccountDevices>; linkCode(): Promise<{ code: string; expiresAt: string }>; joinPlan(code: string): Promise<void>; removeDevice(ref: string): Promise<void>; leavePlan(): Promise<void>;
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
  const [boot, setBoot] = useState('démarrage…');
  const [tab, setTab] = useState<TabKey>('home');
  const [status, setStatus] = useState<VpnStatus>('disconnected');
  const [stats, setStats] = useState(ZERO);
  const [plan, setPlan] = useState(NO_PLAN);
  const [deviceId, setDeviceId] = useState('');
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [online, setOnline] = useState(true);
  const [servers, setServers] = useState<Server[]>(FALLBACK_SERVERS);
  const [server, setServerState] = useState<Server>(FALLBACK_SERVERS[0]);
  const [network, setNetwork] = useState<Network>({ cdnFirst: false, operators: [] });
  const [offers, setOffers] = useState<PlanOffer[]>([]);
  const [whatsapp, setWhatsapp] = useState<string | null>(null);
  const [version, setVersion] = useState<VersionInfo | null>(null);
  const [settings, setSettings] = useState(DEFAULTS);
  const [pendingToken, setPendingToken] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastMsg | null>(null);
  const [connectedAt, setConnectedAt] = useState<number | null>(null);
  const [downHistory, setDownHistory] = useState<number[]>([]);
  const [trialUsed, setTrialUsed] = useState(false);
  const identity = useRef<Identity>({ deviceId: '', secret: null, saveSecret });
  const wantConnected = useRef(false);
  const retries = useRef(0);

  const notify = useCallback((msg: string, kind: ToastMsg['kind'] = 'info') => setToast({ id: Date.now(), msg, kind }), []);
  const log = useCallback((level: LogEntry['level'], msg: string) => setLogs((l) => [...l.slice(-199), { t: Date.now(), level, msg }]), []);
  const api = useMemo(() => (ready ? new Api(settings.apiUrl || API_URL, identity.current) : null), [ready, settings.apiUrl]);

  // ----- démarrage -----
  useEffect(() => {
    // Chaque étape est protégée : un stockage récalcitrant ne doit jamais laisser l'écran vide. L'étape en cours est affichée.
    const step = async <T,>(name: string, fn: () => Promise<T>, fallback: T, ms = 5000): Promise<T> => {
      setBoot(name);
      try { return await Promise.race([fn(), new Promise<T>((_, rej) => setTimeout(() => rej(new Error('délai dépassé')), ms))]); }
      catch (e) { setBoot(`${name} : ${(e as Error).message}`); log('error', `démarrage, ${name} : ${(e as Error).message}`); return fallback; }
    };
    (async () => {
      const id = await step('identifiant appareil', getDeviceId, '');
      identity.current.deviceId = id; identity.current.secret = await step('secret appareil', getSecret, null);
      setDeviceId(id);
      const s = await step('réglages', () => cached<Settings>('settings'), null); if (s) setSettings({ ...DEFAULTS, ...s });
      setOnboarded((await step('premier lancement', () => AsyncStorage.getItem('onboarded'), null)) === '1');
      const p = await cached<Plan>('plan'); if (p) setPlan(p);
      const nw = await cached<Network>('network'); if (nw) setNetwork(nw);
      const sv = await cached<Server[]>('servers'); if (sv?.length) { const o = orderServers(sv, !!nw?.cdnFirst); setServers(o); setServerState(o[0]); }
      const of = await cached<PlanOffer[]>('offers'); if (of) setOffers(of);
      setWhatsapp(await step('contact', () => AsyncStorage.getItem('whatsapp'), null));
      setTrialUsed((await step('essai', () => AsyncStorage.getItem('trialUsed'), null)) === '1');
    })().catch((e) => { setBoot(`erreur : ${(e as Error).message}`); log('error', `démarrage : ${(e as Error).message}`); }).finally(() => setReady(true));
  }, [log]);

  useEffect(() => {
    const a = engine.onStatus((s) => {
      setStatus(s); log('info', `état : ${s}`);
      setConnectedAt(s === 'connected' ? Date.now() : null);
      if (s === 'connected') setDownHistory([]);
    });
    const b = engine.onStats((st) => { setStats(st); setDownHistory((h) => [...h.slice(-29), st.downBps]); });
    const m = engineMessages.on((msg) => { log('error', `moteur : ${msg}`); notify(msg.slice(0, 140), 'error'); });
    const g = engineLogs.on((msg) => log('warn', `moteur : ${msg}`));
    const crash = takeCrashReport();
    if (crash) { log('error', `plantage précédent du moteur :\n${crash}`); notify('Le moteur avait planté : détails dans Réglages > Avancé (journal)', 'error'); }
    return () => { a(); b(); m(); g(); };
  }, [engine, log, notify]);

  // ----- réseau -----
  const guard = useCallback(async <T,>(fn: () => Promise<T>): Promise<T> => {
    try { const r = await fn(); setOnline(true); return r; }
    catch (e) { if (e instanceof ApiError && e.offline) setOnline(false); throw e; }
  }, []);

  const refreshAll = useCallback(async () => {
    if (!api) return;
    try {
      const [p, svr, of] = await guard(() => Promise.all([api.accessState(), api.servers(), api.plans()]));
      const sv = orderServers(svr.servers, svr.network.cdnFirst); setNetwork(svr.network); cache('network', svr.network);
      setPlan(p); cache('plan', p);
      if (sv.length) { setServers(sv); cache('servers', sv); setServerState((cur) => sv.find((x) => x.id === cur.id) ?? sv[0]); }
      setOffers(of.plans); cache('offers', of.plans);
      setWhatsapp(of.whatsapp); if (of.whatsapp) AsyncStorage.setItem('whatsapp', of.whatsapp);
    } catch (e) { log('warn', `synchronisation : ${(e as Error).message}`); }
    api.version(APP_VERSION).then(setVersion).catch(() => {});
  }, [api, guard, log]);

  useEffect(() => { refreshAll(); }, [refreshAll]);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') refreshAll(); });
    return () => sub.remove();
  }, [refreshAll]);

  // Test réel après connexion : « connecté » ne dit que le moteur a démarré. On vérifie qu'une requête passe dans le tunnel.
  useEffect(() => {
    if (status !== 'connected') return;
    let stop = false;
    const id = setTimeout(async () => {
      const t0 = Date.now();
      const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), 10_000);
      try {
        const r = await fetch('https://www.gstatic.com/generate_204', { signal: ctl.signal, cache: 'no-store' });
        if (!stop) log('info', `test du tunnel : OK (${r.status}, ${Date.now() - t0} ms)`);
      } catch (e) {
        if (stop) return;
        log('error', `test du tunnel : aucun trafic ne passe (${(e as Error)?.name}: ${(e as Error)?.message})`);
        notify(t('err.tunnelNoTraffic'), 'error');
      } finally { clearTimeout(tm); }
    }, 3000);
    return () => { stop = true; clearTimeout(id); };
  }, [status, log, notify]);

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

  // ----- liens profonds : krypton://activate?token=XXXX-XXXX-XXXX -----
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
    // Opérateur choisi (bug host, souvent 0 Mo) : l'API est facturée, donc injoignable. On part tout de suite des identifiants
    // en cache (sinon 12 s d'attente par tentative) ; l'API est appelée en arrière-plan pour les rafraîchir si elle répond.
    const cached = settings.operator && modeOf(target) === 'cdn' ? await secureGetJson<ConnectConfig['credentials']>('creds') : null;
    if (cached) {
      log('info', 'opérateur choisi : identifiants en cache, sans attendre l\'API');
      api!.connect(target.id).then((c) => secureSetJson('creds', c.credentials)).catch(() => {});
      await engine.connect({ server: applyOperator(target, network, settings.operator), credentials: cached }, settings);
      return;
    }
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
    await engine.connect({ ...cfg, server: applyOperator(cfg.server, network, settings.operator) }, settings);
  }, [api, engine, guard, log, settings, network]);

  const toggle = useCallback(async () => {
    if (status === 'connected') { wantConnected.current = false; return engine.disconnect(); }
    if (status !== 'disconnected' && status !== 'error') return;
    if (!api) return;
    wantConnected.current = true; retries.current = 0;
    const order = fallbackOrder(server, servers, settings.dnsFallback, network.cdnFirst);
    let failure = '';
    for (const target of order) {
      try { log('info', `connexion à ${target.name}`); await connectOnce(target); if (target.id !== server.id) log('warn', t('home.fallbackUsed')); return; }
      catch (e) { log('error', `${target.name} : ${(e as Error).message}`); failure = e instanceof ApiError && e.status === 402 ? t('err.noPlan') : e instanceof ApiError && e.offline ? t('net.offlineShort') : failure; if (e instanceof ApiError && (e.status === 402 || e.status === 403)) break; }
    }
    wantConnected.current = false; setStatus('error');
    notify(failure || t('err.connect'), 'error');
  }, [status, api, server, servers, network.cdnFirst, settings.dnsFallback, engine, connectOnce, log, notify]);

  // Reconnexion automatique si le tunnel tombe sans action de l'utilisateur (3 essais espacés).
  useEffect(() => {
    if (status !== 'disconnected' || !wantConnected.current || !settings.autoReconnect || retries.current >= 3) return;
    const id = setTimeout(() => { retries.current += 1; log('info', `reconnexion (${retries.current}/3)`); connectOnce(server).catch((e) => log('error', (e as Error).message)); }, 2000 * (retries.current + 1));
    return () => clearTimeout(id);
  }, [status, settings.autoReconnect, server, connectOnce, log]);

  const mode = modeOf(server);
  const value: Ctx = {
    ready, boot, onboarded, finishOnboarding: () => { setOnboarded(true); AsyncStorage.setItem('onboarded', '1'); },
    tab, setTab, status, stats, plan, deviceId, logs, online, servers, network, server, setServer: setServerState, mode,
    setMode: (m) => { const s = servers.find((x) => modeOf(x) === m); if (s) setServerState(s); else log('warn', t('err.noServer')); },
    offers, whatsapp, version, settings, refreshAll,
    updateSettings: (p) => setSettings((s) => { const n = { ...s, ...p }; cache('settings', n); return n; }),
    pendingToken, clearPendingToken: () => setPendingToken(null),
    toggle, toast, notify, connectedAt, downHistory, trialUsed,
    accountDevices: () => guard(() => api!.devices()),
    linkCode: () => guard(() => api!.linkCode()),
    joinPlan: async (code) => { const p = await guard(() => api!.join(code)); setPlan(p); cache('plan', p); notify(t('devices.joined'), 'success'); refreshAll(); },
    removeDevice: async (ref) => { await guard(() => api!.removeDevice(ref)); notify(t('devices.removed'), 'success'); refreshAll(); },
    leavePlan: async () => { await guard(() => api!.leave()); wantConnected.current = false; await engine.disconnect().catch(() => {}); notify(t('devices.left'), 'success'); refreshAll(); },
    activate: async (token) => { const p = await guard(() => api!.activate(token)); setPlan(p); cache('plan', p); log('info', t('plan.activated')); notify(t('plan.activated'), 'success'); refreshAll(); },
    startTrial: async () => {
      try { const p = await guard(() => api!.trial()); setPlan(p); cache('plan', p); refreshAll(); setTrialUsed(true); AsyncStorage.setItem('trialUsed', '1'); notify(t('plan.trialOk'), 'success'); }
      catch (e) { if (e instanceof ApiError && e.status === 409) { setTrialUsed(true); AsyncStorage.setItem('trialUsed', '1'); } throw e; }
    },
  };
  return <C.Provider value={value}>{children}</C.Provider>;
}
