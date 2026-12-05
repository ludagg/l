import { NativeModules } from 'react-native';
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

/**
 * À implémenter côté Android : un module natif "VpnBridge" exposant
 * connect(configJson) / disconnect(), et émettant "status" et "stats".
 * Tant qu'il n'existe pas, on retombe sur le MockEngine.
 */
export function createEngine(): VpnEngine {
  if ((NativeModules as any).VpnBridge) {
    // TODO: NativeEngine basé sur NativeModules.VpnBridge + NativeEventEmitter
  }
  return new MockEngine();
}
