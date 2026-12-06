import { hmacSha256Hex } from './crypto';
import { AccountDevices, ConnectConfig, Network, Plan, PlanOffer, Server, VersionInfo } from './types';

export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message); }
  /** Pas de réponse du serveur (réseau coupé, DNS, délai dépassé). */
  get offline() { return this.status === 0; }
}

export interface Identity { deviceId: string; secret: string | null; saveSecret(s: string): Promise<void> }

/** Client de l'API : requêtes signées HMAC avec le secret de l'appareil (enregistré au premier appel). */
export class Api {
  constructor(private base: string, private id: Identity, private timeoutMs = 12_000) {}

  private async fetchJson<T>(path: string, init: RequestInit): Promise<T> {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), this.timeoutMs);
    try {
      const res = await fetch(this.base.replace(/\/$/, '') + path, { ...init, signal: ctl.signal });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new ApiError(res.status, (data as { error?: string }).error ?? `Erreur ${res.status}`);
      return data as T;
    } catch (e) {
      if (e instanceof ApiError) throw e;
      const err = e as Error;   // détail technique conservé pour le journal (délai, TLS, DNS…) : utile au diagnostic
      throw new ApiError(0, `Pas de connexion au serveur (${err?.name ?? 'Error'}: ${String(err?.message ?? e).slice(0, 120)} ; ${path.split('?')[0]})`);
    } finally { clearTimeout(timer); }
  }

  private registering?: Promise<string>;
  /** Un seul enregistrement à la fois : les appels simultanés partagent la même promesse. */
  private ensureSecret(): Promise<string> {
    if (this.id.secret) return Promise.resolve(this.id.secret);
    this.registering ??= this.register().finally(() => { this.registering = undefined; });
    return this.registering;
  }

  private async register(): Promise<string> {
    try {
      const r = await this.fetchJson<{ secret: string }>('/mobile/register', {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ deviceId: this.id.deviceId }),
      });
      this.id.secret = r.secret; await this.id.saveSecret(r.secret);
      return r.secret;
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) throw new ApiError(409, "Appareil déjà enregistré mais secret perdu : réinstallez l'application");
      throw e;
    }
  }

  private async signed<T>(method: 'GET' | 'POST', path: string, body?: object): Promise<T> {
    const secret = await this.ensureSecret();
    const raw = body ? JSON.stringify(body) : '';
    const ts = Date.now();
    const sig = hmacSha256Hex(secret, `${ts}\n${method}\n${path}\n${raw}`);
    return this.fetchJson<T>(path, {
      method, body: raw || undefined,
      headers: { 'x-device': this.id.deviceId, 'x-ts': String(ts), 'x-sig': sig, ...(raw ? { 'content-type': 'application/json' } : {}) },
    });
  }

  version(v: string) { return this.fetchJson<VersionInfo>(`/mobile/version?v=${encodeURIComponent(v)}`, { method: 'GET' }); }
  accessState() { return this.signed<Plan>('GET', '/mobile/access-state'); }
  servers() { return this.signed<{ servers: Server[]; network?: Network }>('GET', '/mobile/servers').then((r) => ({ servers: r.servers, network: r.network ?? { cdnFirst: false, operators: [] } })); }
  /** Offres en vente + numéro WhatsApp de vente (paiement manuel). */
  plans() { return this.signed<{ plans: PlanOffer[]; whatsapp: string | null }>('GET', '/mobile/plans'); }
  connect(serverId: string) { return this.signed<ConnectConfig>('POST', '/mobile/connect', { serverId }); }
  activate(token: string) { return this.signed<Plan>('POST', '/provision/activatePlan', { token }); }
  devices() { return this.signed<AccountDevices>('GET', '/mobile/devices'); }
  linkCode() { return this.signed<{ code: string; expiresAt: string }>('POST', '/mobile/devices/link-code', {}); }
  join(code: string) { return this.signed<Plan>('POST', '/mobile/devices/join', { code }); }
  removeDevice(ref: string) { return this.signed<{ ok: true }>('POST', '/mobile/devices/remove', { ref }); }
  leave() { return this.signed<{ ok: true }>('POST', '/mobile/devices/leave', {}); }
  trial() { return this.signed<Plan>('POST', '/mobile/trial', {}); }
}
