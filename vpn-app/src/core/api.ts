import { Plan } from './types';

/** Client du backend (à construire) : forfaits, jetons, quota. */
export class Api {
  constructor(private base: string) {}

  private async req<T>(path: string, init?: RequestInit): Promise<T> {
    const res = await fetch(this.base.replace(/\/$/, '') + path, {
      ...init,
      headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json() as Promise<T>;
  }

  accessState(deviceId: string) {
    return this.req<Plan>(`/mobile/access-state?deviceId=${encodeURIComponent(deviceId)}`);
  }
  activate(deviceId: string, token: string) {
    return this.req<Plan>('/provision/activatePlan', { method: 'POST', body: JSON.stringify({ deviceId, token }) });
  }
  reportTraffic(deviceId: string, upBytes: number, downBytes: number) {
    return this.req<{ ok: true }>('/mobile/vpn/traffic', { method: 'POST', body: JSON.stringify({ deviceId, upBytes, downBytes }) });
  }
}
