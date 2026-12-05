import { Mode, Server } from './types';

/**
 * Configuration de secours embarquée dans l'app : permet de joindre l'API à 0 Mo
 * (tunnel DNS) quand la liste des serveurs n'a pas pu être téléchargée.
 * À renseigner avec VOTRE serveur DNSTT (voir vpn-server/README.md).
 */
export const FALLBACK_SERVERS: Server[] = [
  { id: 'dns-fallback', name: 'Secours (DNS)', host: 'ns.example.com', port: 53, protocol: 'dnstt', params: { domain: 't.example.com', public_key: '' } },
];

export const MODE_ICON: Record<Mode, 'bolt' | 'globe' | 'wifi'> = { fast: 'bolt', cdn: 'globe', dns: 'wifi' };

export const modeOf = (s: Server): Mode => (s.protocol === 'dnstt' ? 'dns' : s.protocol === 'vless-ws' ? 'cdn' : 'fast');

/** Ordre d'essai quand la bascule automatique est active : du plus rapide au plus discret. */
export function fallbackOrder(current: Server, all: Server[], auto: boolean): Server[] {
  if (!auto) return [current];
  const rank: Record<Mode, number> = { fast: 0, cdn: 1, dns: 2 };
  const later = all.filter((s) => rank[modeOf(s)] > rank[modeOf(current)]).sort((a, b) => rank[modeOf(a)] - rank[modeOf(b)]);
  return [current, ...later];
}
