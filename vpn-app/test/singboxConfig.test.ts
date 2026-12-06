import test from 'node:test';
import assert from 'node:assert/strict';
import { applyOperator, fallbackOrder, orderServers } from '../src/core/servers';
import { buildDnsttArgs, buildSingboxConfig, buildSshwsArgs } from '../src/core/singboxConfig';
import { ConnectConfig, Settings } from '../src/core/types';

const S: Settings = { killSwitch: false, autoReconnect: true, blockQuic: false, dnsFallback: true, apiUrl: '', operator: '' };
const creds = { name: 'dabc', uuid: '11111111-1111-1111-1111-111111111111', password: 'pw' };
const fast: ConnectConfig = { credentials: creds, server: { id: 'm', name: 'M', host: 'vpn.test', port: 443, protocol: 'vless-reality', params: { sni: 'www.x.com', public_key: 'PUB', short_id: 'ab' } } };
const dns: ConnectConfig = { credentials: creds, server: { id: 'd', name: 'D', host: 'ns.test', port: 53, protocol: 'dnstt', params: { domain: 't.test', public_key: 'K' } } };

test('mode rapide : VLESS Reality', () => {
  const c = buildSingboxConfig(fast, S) as any;
  assert.equal(c.outbounds[0].type, 'vless'); assert.equal(c.outbounds[0].tls.reality.public_key, 'PUB'); assert.equal(c.outbounds[0].uuid, creds.uuid);
  assert.equal(c.inbounds[0].strict_route, false);
});
test('mode secours : SOCKS vers dnstt local, avec identifiants', () => {
  const c = buildSingboxConfig(dns, S) as any;
  assert.equal(c.outbounds[0].type, 'socks'); assert.equal(c.outbounds[0].server_port, 7000); assert.equal(c.outbounds[0].username, 'dabc');
  assert.deepEqual(buildDnsttArgs(dns), { domain: 't.test', pubkey: 'K', resolver: '', listen: '127.0.0.1:7000' });
});
test('options : kill switch et blocage QUIC', () => {
  const c = buildSingboxConfig(fast, { ...S, killSwitch: true, blockQuic: true }) as any;
  assert.equal(c.inbounds[0].strict_route, true);
  assert.ok(c.route.rules.some((r: any) => r.port === 443 && r.action === 'reject'));
});
test('format DNS sing-box ≥ 1.14 (anciennes formes supprimées)', () => {
  const c = buildSingboxConfig(fast, S) as any;
  const remote = c.dns.servers.find((x: any) => x.tag === 'remote');
  assert.equal(remote.type, 'https'); assert.equal(remote.server, '1.1.1.1'); assert.equal(remote.address, undefined);
  assert.ok(c.dns.servers.every((x: any) => x.address === undefined));
  assert.equal(c.route.default_domain_resolver, 'bootstrap');
});
test('mode discret : VLESS en WebSocket TLS via CDN, sans flow Vision', () => {
  const cdn = { server: { id: 'c', name: 'CDN', host: 'dxxxx.cloudfront.net', port: 443, protocol: 'vless-ws', params: { path: '/ws' } }, credentials: creds } as any;
  const o = (buildSingboxConfig(cdn, S) as any).outbounds[0];
  assert.equal(o.type, 'vless'); assert.equal(o.flow, undefined);
  assert.equal(o.transport.type, 'ws'); assert.equal(o.transport.path, '/ws'); assert.equal(o.transport.headers.Host, 'dxxxx.cloudfront.net');
  assert.equal(o.tls.server_name, 'dxxxx.cloudfront.net'); assert.equal(o.tls.reality, undefined);
});
test('ordre de bascule : rapide -> discret -> secours', () => {
  const mk = (id: string, protocol: any) => ({ id, name: id, host: 'h', port: 1, protocol, params: {} });
  const all = [mk('d', 'dnstt'), mk('w', 'vless-ws'), mk('r', 'vless-reality')];
  assert.deepEqual(fallbackOrder(all[2], all, true).map((s) => s.id), ['r', 'w', 'd']);
  assert.deepEqual(fallbackOrder(all[1], all, true).map((s) => s.id), ['w', 'd']);
  assert.deepEqual(fallbackOrder(all[2], all, false).map((s) => s.id), ['r']);
});

test('Discret en premier : liste et repli réordonnés', () => {
  const mk = (id: string, protocol: any) => ({ id, name: id, host: 'h', port: 1, protocol, params: {} });
  const all = [mk('d', 'dnstt'), mk('r', 'vless-reality'), mk('w', 'vless-ws')];
  assert.deepEqual(orderServers(all, false).map((s) => s.id), ['r', 'w', 'd']);
  assert.deepEqual(orderServers(all, true).map((s) => s.id), ['w', 'r', 'd']);
  assert.deepEqual(fallbackOrder(all[2], all, true, true).map((s) => s.id), ['w', 'r', 'd']);
  assert.deepEqual(fallbackOrder(all[1], all, true, true).map((s) => s.id), ['r', 'd']);
});
test('profil opérateur : remplace le SNI du mode Discret seulement', () => {
  const net = { cdnFirst: false, operators: [{ id: 'mtn', name: 'MTN', sni: 'mtnplay.com' }] };
  const ws = { id: 'w', name: 'w', host: 'd.cloudfront.net', port: 443, protocol: 'vless-ws' as const, params: { sni: 'd.cloudfront.net', ws_host: 'o.example.com' } };
  const rl = { id: 'r', name: 'r', host: 'h', port: 443, protocol: 'vless-reality' as const, params: { sni: 'x.com' } };
  const o = applyOperator(ws, net, 'mtn');
  assert.equal(o.params.sni, 'mtnplay.com'); assert.equal(o.params.insecure, '1'); assert.equal(o.params.ws_host, 'o.example.com'); assert.equal(o.host, 'd.cloudfront.net');
  assert.equal(ws.params.sni, 'd.cloudfront.net');                       // l'original n'est pas modifié
  assert.equal(applyOperator(rl, net, 'mtn'), rl);
  const f = applyOperator(ws, { ...net, frontHost: 'd1abc.cloudfront.net' }, 'mtn');   // via CloudFront : on vise le bug host
  assert.equal(f.host, 'mtnplay.com'); assert.equal(f.port, 443); assert.equal(f.params.sni, 'mtnplay.com');
  assert.equal(f.params.ws_host, 'd1abc.cloudfront.net'); assert.equal(f.params.insecure, undefined);                        // Rapide : inchangé
  assert.equal(applyOperator(ws, net, ''), ws); assert.equal(applyOperator(ws, net, 'inconnu'), ws);
});

test('DNS : le domaine du serveur VPN est résolu hors tunnel (« bootstrap »), le trafic utilisateur via « remote »', () => {
  const ws = { server: { id: 'w', name: 'w', host: 'cdn.exemple.com', port: 8443, protocol: 'vless-ws' as const, params: {} }, credentials: { name: 'n', uuid: 'u', password: 'p' } };
  const c: any = buildSingboxConfig(ws, S, '9.9.9.9');
  const boot = c.dns.servers.find((x: any) => x.tag === 'bootstrap'), remote = c.dns.servers.find((x: any) => x.tag === 'remote');
  assert.equal(boot.server, '9.9.9.9'); assert.equal(boot.detour, undefined);      // direct : pas de détour par le tunnel
  assert.equal(remote.detour, 'proxy'); assert.equal(c.dns.final, 'remote');
  assert.equal(c.route.default_domain_resolver, 'bootstrap');                      // sinon : impasse (le serveur se résout à travers lui-même)
  assert.equal((buildSingboxConfig(ws, S) as any).dns.servers[0].server, '1.1.1.1');
});
test('TUN : DNS détecté (sniff avant hijack-dns) et IPv6 capturé (pas de fuite hors tunnel)', () => {
  const c: any = buildSingboxConfig(fast, S);
  const i = c.route.rules.findIndex((r: any) => r.action === 'sniff'), j = c.route.rules.findIndex((r: any) => r.action === 'hijack-dns');
  assert.ok(i >= 0 && j > i);
  assert.ok(c.inbounds[0].address.some((a: string) => a.includes(':')));
});

test('Discret SSH-WS : sortie SOCKS locale + arguments + bug host opérateur', () => {
  const srv = { id: 'discret', name: 'Discret', host: 'd1x.cloudfront.net', port: 80, protocol: 'ssh-ws' as const, params: { path: '/ssh-ws', front_host: 'd1x.cloudfront.net' } };
  const cfg = { server: srv, credentials: { name: 'compte1', uuid: '', password: 'secret' } };
  const sb: any = buildSingboxConfig(cfg, { killSwitch: false, autoReconnect: true, blockQuic: true, dnsFallback: true, apiUrl: '', operator: '' } as any, '1.1.1.1');
  const out = sb.outbounds.find((o: any) => o.tag === 'proxy');
  assert.equal(out.type, 'socks'); assert.equal(out.server, '127.0.0.1'); assert.equal(out.server_port, 7001);
  const args = buildSshwsArgs(cfg);
  assert.equal(args.connectAddr, 'd1x.cloudfront.net'); assert.equal(args.port, 80);
  assert.ok(args.payload.includes('Host: d1x.cloudfront.net')); assert.ok(args.payload.includes('GET /ssh-ws'));
  assert.ok(!args.payload.includes('[split]'));                   // sans opérateur (connexion directe) : pas de leurre
  assert.equal(args.username, 'compte1'); assert.equal(args.password, 'secret'); assert.equal(args.listen, '127.0.0.1:7001');
  // opérateur : on se connecte au bug host, requête leurre (Host = bug host) + [split] + vraie requête (Host = distribution)
  const net = { cdnFirst: false, frontHost: 'd1x.cloudfront.net', operators: [{ id: 'orange-cm', name: 'Orange CM', sni: 'm.batch.com' }] };
  const o = applyOperator(srv, net, 'orange-cm');
  assert.equal(o.host, 'm.batch.com'); assert.equal(o.params.front_host, 'd1x.cloudfront.net');
  const oargs = buildSshwsArgs({ server: o, credentials: cfg.credentials });
  assert.equal(oargs.connectAddr, 'm.batch.com');                 // TCP vers le bug host
  const [leurre, vraie] = oargs.payload.split('[split]');
  assert.ok(oargs.payload.includes('[split]'));                   // leurre + coupure présents
  assert.ok(leurre.includes('Host: m.batch.com'));                // leurre : Host = bug host (whitelisté)
  assert.ok(vraie.includes('Host: d1x.cloudfront.net'));          // vraie requête : Host = distribution
  assert.ok(vraie.includes('Upgrade: websocket'));
});
