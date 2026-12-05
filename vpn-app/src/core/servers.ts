import { Server } from './types';

/** Placeholders : à remplacer par la liste renvoyée par votre backend. */
export const SERVERS: Server[] = [
  { id: 'main', name: 'Principal (Reality)', host: 'vpn.example.com', port: 443, protocol: 'vless-reality', params: { sni: 'www.example.com' } },
  { id: 'dns', name: 'Secours (DNS tunnel)', host: 'ns.example.com', port: 53, protocol: 'dnstt', params: { domain: 't.example.com' } },
];
