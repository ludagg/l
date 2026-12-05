export type VpnStatus = 'disconnected' | 'connecting' | 'connected' | 'disconnecting' | 'error';
export type Protocol = 'vless-reality' | 'dnstt';

export interface Server {
  id: string;
  name: string;
  host: string;
  port: number;
  protocol: Protocol;
  /** Paramètres propres au protocole (clé publique, domaine NS, sni…). */
  params: Record<string, string>;
}

export interface Plan {
  active: boolean;
  totalBytes: number;
  usedBytes: number;
  expiresAt: string | null;
}

export interface TrafficStats { upBps: number; downBps: number; upBytes: number; downBytes: number }

export interface Settings { killSwitch: boolean; autoReconnect: boolean; blockQuic: boolean; dnsFallback: boolean; apiUrl: string }

export interface LogEntry { t: number; level: 'info' | 'warn' | 'error'; msg: string }
