import { Server } from './types';

/**
 * Configuration de secours embarquée dans l'app : permet de joindre l'API à 0 Mo
 * (tunnel DNS) quand la liste des serveurs n'a pas pu être téléchargée.
 * À renseigner avec VOTRE serveur DNSTT (voir vpn-server/README.md).
 */
export const FALLBACK_SERVERS: Server[] = [
  { id: 'dns-fallback', name: 'Secours (DNS)', host: 'ns.example.com', port: 53, protocol: 'dnstt', params: { domain: 't.example.com', public_key: '' } },
];

export const modeOf = (s: Server): 'fast' | 'dns' => (s.protocol === 'dnstt' ? 'dns' : 'fast');
