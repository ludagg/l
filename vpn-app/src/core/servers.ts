import { Mode, Network, Server } from './types';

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
export function fallbackOrder(current: Server, all: Server[], auto: boolean, cdnFirst = false): Server[] {
  if (!auto) return [current];
  const rank = rankOf(cdnFirst);
  const later = all.filter((s) => rank[modeOf(s)] > rank[modeOf(current)]).sort((a, b) => rank[modeOf(a)] - rank[modeOf(b)]);
  return [current, ...later];
}

const rankOf = (cdnFirst: boolean): Record<Mode, number> => (cdnFirst ? { cdn: 0, fast: 1, dns: 2 } : { fast: 0, cdn: 1, dns: 2 });

/** Liste dans l'ordre voulu par le serveur (Discret en premier ou non) ; le tri est stable. */
export const orderServers = (all: Server[], cdnFirst: boolean): Server[] => {
  const rank = rankOf(cdnFirst);
  return [...all].sort((a, b) => rank[modeOf(a)] - rank[modeOf(b)]);
};

/** Profil d'opérateur choisi : remplace le SNI (hôte de camouflage) du mode Discret. Les autres modes ne changent pas. */
export function applyOperator(server: Server, network: Network, operatorId: string): Server {
  const op = operatorId ? network.operators.find((o) => o.id === operatorId) : undefined;
  if (!op || modeOf(server) !== 'cdn') return server;
  // Avec une distribution CloudFront : connexion AU bug host (lui-même sur CloudFront, non facturé), SNI = bug host (certificat
  // valide), Host = notre distribution, qui route vers le serveur.
  if (network.frontHost) return { ...server, host: op.sni, port: 443, params: { ...server.params, sni: op.sni, ws_host: network.frontHost } };
  // Sans distribution : notre domaine avec le SNI de l'opérateur (le certificat ne peut pas correspondre).
  return { ...server, params: { ...server.params, sni: op.sni, insecure: '1' } };
}
