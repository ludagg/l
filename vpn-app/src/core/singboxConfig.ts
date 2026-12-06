import { ConnectConfig, Settings } from './types';

/** Port local où dnstt-client écoute (il relaie vers le SOCKS du serveur à travers le DNS). */
export const DNSTT_LOCAL_PORT = 7000;
/** Port local où le client SSH-sur-WebSocket expose son SOCKS (mode Discret, option CDN). */
export const SSHWS_LOCAL_PORT = 7001;

/**
 * Configuration sing-box côté client : interface TUN (tout le trafic du téléphone),
 * sortie VLESS Reality (mode Rapide) ou SOCKS vers dnstt-client local (mode Secours).
 * Fonction pure : le module natif ne fait que la passer à libbox.
 */
/** Remplacé par le module natif avec le résolveur DNS de l'opérateur, lu avant l'ouverture du tunnel. */
export const SYSTEM_DNS = '@@SYSTEM_DNS@@';

export function buildSingboxConfig({ server, credentials }: ConnectConfig, s: Settings, bootstrapDns = '1.1.1.1') {
  const dns = server.protocol === 'dnstt';
  const sshws = server.protocol === 'ssh-ws';
  const ws = server.protocol === 'vless-ws';
  const outbound = sshws
    ? { type: 'socks', tag: 'proxy', server: '127.0.0.1', server_port: SSHWS_LOCAL_PORT, version: '5' }
    : ws
    ? {
        type: 'vless', tag: 'proxy', server: server.host, server_port: server.port, uuid: credentials.uuid,
        tls: { enabled: true, server_name: server.params.sni || server.host, ...(server.params.insecure === '1' ? { insecure: true } : {}), utls: { enabled: true, fingerprint: 'chrome' } },
        transport: { type: 'ws', path: server.params.path || '/ws', headers: { Host: server.params.ws_host || server.host } },
      }
    : dns
    ? { type: 'socks', tag: 'proxy', server: '127.0.0.1', server_port: DNSTT_LOCAL_PORT, version: '5', username: credentials.name, password: credentials.password }
    : {
        type: 'vless', tag: 'proxy', server: server.host, server_port: server.port, uuid: credentials.uuid, flow: 'xtls-rprx-vision',
        tls: { enabled: true, server_name: server.params.sni, utls: { enabled: true, fingerprint: 'chrome' }, reality: { enabled: true, public_key: server.params.public_key, short_id: server.params.short_id } },
      };
  // « sniff » d'abord : sans lui, la règle « protocol: dns » ne reconnaît jamais les requêtes DNS du téléphone (plus aucune résolution).
  const rules: object[] = [{ action: 'sniff' }, { protocol: 'dns', action: 'hijack-dns' }];
  if (s.blockQuic) rules.push({ network: 'udp', port: 443, action: 'reject' }); // force HTTP/2 sur TCP
  return {
    log: { level: 'warn' },
    // « bootstrap » (sans détour) résout le domaine du serveur VPN lui-même : sans lui, le serveur ne se joint qu'à travers lui-même
    // (impasse). « remote » sert au trafic de l'utilisateur, via le tunnel.
    dns: { servers: [{ type: 'udp', tag: 'bootstrap', server: bootstrapDns }, { type: 'https', tag: 'remote', server: '1.1.1.1', detour: 'proxy' }], final: 'remote' },
    inbounds: [{ type: 'tun', tag: 'tun-in', address: ['172.19.0.1/30', 'fdfe:dcba:9876::1/126'], auto_route: true, strict_route: s.killSwitch, stack: 'mixed' }],
    outbounds: [outbound, { type: 'direct', tag: 'direct' }],
    route: { rules, final: 'proxy', auto_detect_interface: true, default_domain_resolver: 'bootstrap' },
  };
}

/** Paramètres de dnstt-client (mode Secours) : binaire/bibliothèque Go lancé par le module natif. */
export function buildDnsttArgs({ server }: ConnectConfig) {
  return { domain: server.params.domain, pubkey: server.params.public_key, resolver: server.params.resolver ?? '', listen: `127.0.0.1:${DNSTT_LOCAL_PORT}` };
}

/** Paramètres du client SSH-sur-WebSocket (mode Discret via CDN) : lancés par le module natif. */
export function buildSshwsArgs({ server, credentials }: ConnectConfig) {
  const front = server.params.front_host || server.host;            // en-tête Host de la VRAIE requête = distribution CDN
  const bughost = server.host;                                      // hôte TCP joint (bug host si opérateur, sinon distribution)
  const path = server.params.path || '/ssh-ws';
  // Vraie requête d'upgrade (comme le .npvt). À défaut, on en fabrique une minimale (Host = distribution).
  let payload = server.params.payload || `GET ${path} HTTP/1.1[crlf]Host: ${front}[crlf]Upgrade: websocket[crlf]Connection: Upgrade[crlf]User-Agent: [ua][crlf][crlf]`;
  // Bug host (0 Mo) : on préfixe une requête LEURRE dont le Host est le bug host (whitelisté par
  // l'opérateur -> son proxy transparent laisse passer), suivie de [split] puis de la vraie requête
  // vers la distribution. C'est la technique de l'app de référence. Pas de double préfixe.
  if (bughost && front && bughost !== front && !payload.includes('[split]')) {
    payload = `GET / HTTP/1.1[crlf]Host: ${bughost}[crlf][crlf][split]` + payload;
  }
  return {
    connectAddr: server.host,                                       // TCP vers le bug host (ou la distribution)
    port: server.port || 80,
    payload,
    username: credentials.name,
    password: credentials.password,
    listen: `127.0.0.1:${SSHWS_LOCAL_PORT}`,
  };
}
