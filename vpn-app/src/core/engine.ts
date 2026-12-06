import { nativeEngineReady, takeCrashReport, VpnBridge, vpnBridgeEvents } from '../../modules/vpn-bridge';
export { takeCrashReport };
import { buildDnsttArgs, buildSingboxConfig, buildSshwsArgs, SYSTEM_DNS } from './singboxConfig';
import { ConnectConfig, Settings, TrafficStats, VpnStatus } from './types';

/**
 * Contrat entre l'UI et le moteur réseau. L'UI ne connaît que ceci :
 * on peut donc brancher un module Android natif (VpnService + sing-box/dnstt)
 * sans toucher aux écrans.
 */
export interface VpnEngine {
  connect(config: ConnectConfig, settings: Settings): Promise<void>;
  disconnect(): Promise<void>;
  onStatus(cb: (s: VpnStatus) => void): () => void;
  onStats(cb: (s: TrafficStats) => void): () => void;
}

type Listener<T> = (v: T) => void;
class Emitter<T> {
  private ls = new Set<Listener<T>>();
  on(cb: Listener<T>) { this.ls.add(cb); return () => { this.ls.delete(cb); }; }
  emit(v: T) { this.ls.forEach((l) => l(v)); }
}

/** Messages d'erreur du moteur natif (libbox, VPN refusé…) : affichés dans le journal de l'app. */
export const engineMessages = new Emitter<string>();
/** Journal du moteur natif (avertissements/erreurs sing-box) : affiché dans le journal, sans alerte. */
export const engineLogs = new Emitter<string>();

/** Moteur de simulation : permet de développer l'UI sans module natif. */
export class MockEngine implements VpnEngine {
  private status = new Emitter<VpnStatus>();
  private stats = new Emitter<TrafficStats>();
  private timer?: ReturnType<typeof setInterval>;
  private up = 0; private down = 0;

  async connect() {
    this.status.emit('connecting');
    await new Promise((r) => setTimeout(r, 1200));
    this.status.emit('connected');
    this.timer = setInterval(() => {
      const upBps = Math.random() * 40_000, downBps = Math.random() * 400_000;
      this.up += upBps; this.down += downBps;
      this.stats.emit({ upBps, downBps, upBytes: this.up, downBytes: this.down });
    }, 1000);
  }
  async disconnect() {
    this.status.emit('disconnecting');
    if (this.timer) clearInterval(this.timer);
    await new Promise((r) => setTimeout(r, 400));
    this.status.emit('disconnected');
  }
  onStatus(cb: Listener<VpnStatus>) { return this.status.on(cb); }
  onStats(cb: Listener<TrafficStats>) { return this.stats.on(cb); }
}

/** Moteur réel : délègue au module natif Android (VpnService + sing-box [+ dnstt]). */
export class NativeEngine implements VpnEngine {
  private status = new Emitter<VpnStatus>();
  private stats = new Emitter<TrafficStats>();
  private up = 0; private down = 0;

  constructor() {
    vpnBridgeEvents?.addListener('onStatus', (e: { status: VpnStatus; message?: string }) => {
      if (e.status === 'error' && e.message) engineMessages.emit(e.message);
      this.status.emit(e.status);
    });
    vpnBridgeEvents?.addListener('onLog', (e: { message: string }) => { if (e?.message) engineLogs.emit(e.message); });
    vpnBridgeEvents?.addListener('onStats', (e: { up: number; down: number }) => {
      this.up += e.up; this.down += e.down;
      this.stats.emit({ upBps: e.up, downBps: e.down, upBytes: this.up, downBytes: this.down });
    });
  }
  async connect(config: ConnectConfig, settings: Settings) {
    if (!(await VpnBridge!.prepare())) throw new Error('Autorisation VPN refusée');
    this.up = 0; this.down = 0;
    const dns = config.server.protocol === 'dnstt' ? JSON.stringify(buildDnsttArgs(config)) : null;
    const sshws = config.server.protocol === 'ssh-ws' ? JSON.stringify(buildSshwsArgs(config)) : null;
    await VpnBridge!.start(JSON.stringify(buildSingboxConfig(config, settings, SYSTEM_DNS)), dns, sshws);
  }
  async disconnect() { await VpnBridge!.stop(); }
  onStatus(cb: Listener<VpnStatus>) { return this.status.on(cb); }
  onStats(cb: Listener<TrafficStats>) { return this.stats.on(cb); }
}

/** Moteur réel si le module natif est prêt, sinon simulation (web, Expo Go, tunnel non intégré). */
export function createEngine(): VpnEngine {
  return nativeEngineReady() ? new NativeEngine() : new MockEngine();
}
