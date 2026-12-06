export type VpnStatus = 'disconnected' | 'connecting' | 'connected' | 'disconnecting' | 'error';
export type Protocol = 'vless-reality' | 'vless-ws' | 'dnstt' | 'ssh-ws';
/** Rapide = Reality direct ; Discret = WebSocket via CDN ; Secours = tunnel DNS. */
export type Mode = 'fast' | 'cdn' | 'dns';

export interface Server {
  id: string;
  name: string;
  host: string;
  port: number;
  protocol: Protocol;
  /** Paramètres propres au protocole (sni, clé publique, domaine NS…). */
  params: Record<string, string>;
}

/** Identifiants personnels de l'appareil, délivrés par /mobile/connect. */
export interface Credentials { name: string; uuid: string; password: string }
export interface ConnectConfig { server: Server; credentials: Credentials }

export interface Plan {
  active: boolean; unlimited?: boolean; totalBytes: number; usedBytes: number; expiresAt: string | null;
  /** Appareils rattachés / maximum, et rôle de cet appareil (absents d'un forfait mis en cache avant cette fonction). */
  devices?: { used: number; max: number }; role?: 'owner' | 'member';
}
export interface AccountDevice { ref: string; owner: boolean; you: boolean; since: string }
export interface AccountDevices { devices: AccountDevice[]; used: number; max: number; canManage: boolean }
export interface PlanOffer { id: string; name: string; bytes: number; days: number; price: number; currency: string; max_devices?: number }
export interface VersionInfo { latest: string | null; min: string | null; downloadUrl: string | null; forceUpdate: boolean; updateAvailable: boolean }

export interface TrafficStats { upBps: number; downBps: number; upBytes: number; downBytes: number }

export interface Settings { killSwitch: boolean; autoReconnect: boolean; blockQuic: boolean; dnsFallback: boolean; apiUrl: string; operator: string }

/** Réglages réseau envoyés par le serveur : profils par opérateur (hôte de camouflage) et ordre par défaut. */
export interface Network { cdnFirst: boolean; frontHost?: string; operators: { id: string; name: string; sni: string }[] }

export interface LogEntry { t: number; level: 'info' | 'warn' | 'error'; msg: string }
