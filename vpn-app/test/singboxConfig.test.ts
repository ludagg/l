import test from 'node:test';
import assert from 'node:assert/strict';
import { buildDnsttArgs, buildSingboxConfig } from '../src/core/singboxConfig';
import { ConnectConfig, Settings } from '../src/core/types';

const S: Settings = { killSwitch: false, autoReconnect: true, blockQuic: false, dnsFallback: true, apiUrl: '' };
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
  assert.equal(c.dns.servers[0].type, 'https'); assert.equal(c.dns.servers[0].server, '1.1.1.1'); assert.equal(c.dns.servers[0].address, undefined);
  assert.equal(c.route.default_domain_resolver, 'remote');
});
