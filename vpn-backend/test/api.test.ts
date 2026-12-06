import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { openDb } from '../src/db.js';
import { buildServer } from '../src/server.js';

const KEY = 'a'.repeat(32), INT = 'i'.repeat(32);
const GB = 1024 ** 3;
let t = 1_700_000_000_000;
const setup = (extra: object = {}) => buildServer(openDb(':memory:'), { adminKey: KEY, internalKey: INT, whatsapp: '237690000000', trialGb: 1, trialHours: 24, minVersion: '1.2.0', latestVersion: '1.3.0', ...extra }, () => t);
type App = ReturnType<typeof setup>;
const admin = { authorization: `Bearer ${KEY}` };

/** Appareil enregistré avec requêtes signées. */
async function device(app: App, id = 'device-aaaaaaaa') {
  const r = await app.inject({ method: 'POST', url: '/mobile/register', payload: { deviceId: id } });
  assert.equal(r.statusCode, 200);
  const secret = r.json().secret as string;
  const call = (method: 'GET' | 'POST', url: string, body?: object) => {
    const raw = body ? JSON.stringify(body) : '';
    const sig = createHmac('sha256', secret).update(`${t}\n${method}\n${url}\n${raw}`).digest('hex');
    return app.inject({ method, url, payload: raw || undefined, headers: { 'x-device': id, 'x-ts': String(t), 'x-sig': sig, ...(raw ? { 'content-type': 'application/json' } : {}) } });
  };
  return { id, call };
}
async function mint(app: App, gb = 10, days = 30) {
  return (await app.inject({ method: 'POST', url: '/admin/tokens', headers: admin, payload: { gb, days } })).json().codes[0] as string;
}
const state = async (d: Awaited<ReturnType<typeof device>>) => (await d.call('GET', '/mobile/access-state')).json();

test('signature obligatoire et vérifiée', async () => {
  const app = setup(); const d = await device(app);
  assert.equal((await app.inject({ url: '/mobile/access-state' })).statusCode, 401);
  assert.equal((await app.inject({ url: '/mobile/access-state', headers: { 'x-device': d.id, 'x-ts': String(t), 'x-sig': 'x'.repeat(64) } })).statusCode, 401);
  assert.equal((await d.call('GET', '/mobile/access-state')).statusCode, 200);
  assert.equal((await app.inject({ method: 'POST', url: '/mobile/register', payload: { deviceId: d.id } })).statusCode, 409);
  const stale = createHmac('sha256', 's').update('x').digest('hex');
  assert.equal((await app.inject({ url: '/mobile/access-state', headers: { 'x-device': d.id, 'x-ts': String(t - 10 * 60_000), 'x-sig': stale } })).statusCode, 401);
});

test('activation, usage unique et cumul', async () => {
  const app = setup(); const a = await device(app), b = await device(app, 'device-bbbbbbbb');
  const code = await mint(app, 10, 30);
  let r = await a.call('POST', '/provision/activatePlan', { token: code.toLowerCase() });
  assert.equal(r.json().active, true); assert.equal(r.json().totalBytes, 10 * GB);
  assert.equal((await b.call('POST', '/provision/activatePlan', { token: code })).statusCode, 400);
  r = await a.call('POST', '/provision/activatePlan', { token: await mint(app, 5, 10) });
  assert.equal(r.json().totalBytes, 15 * GB);
});

test('décompte serveur, épuisement, expiration', async () => {
  const app = setup(); const d = await device(app);
  await d.call('POST', '/provision/activatePlan', { token: await mint(app, 1, 1) });
  await app.inject({ method: 'POST', url: '/admin/servers', headers: admin, payload: { id: 'main', name: 'Principal', protocol: 'vless-reality', host: 'vpn.test', port: 443, params: { sni: 'x.com' } } });
  const cfg = (await d.call('POST', '/mobile/connect', { serverId: 'main' })).json();
  assert.equal(cfg.server.host, 'vpn.test'); assert.ok(cfg.credentials.uuid);
  // le client ne peut pas modifier le décompte
  await d.call('POST', '/mobile/vpn/traffic', { upBytes: 5 * GB, downBytes: 0 });
  assert.equal((await state(d)).usedBytes, 0);
  // le serveur VPN le peut (clé interne)
  assert.equal((await app.inject({ method: 'POST', url: '/internal/usage', payload: { usage: [] } })).statusCode, 401);
  const ih = { authorization: `Bearer ${INT}` };
  assert.equal((await app.inject({ method: 'GET', url: '/internal/singbox-users', headers: ih })).json().users.length, 1);
  await app.inject({ method: 'POST', url: '/internal/usage', headers: ih, payload: { usage: [{ name: cfg.credentials.name, bytes: 300 }] } });
  assert.equal((await state(d)).usedBytes, 300);
  await app.inject({ method: 'POST', url: '/internal/usage', headers: ih, payload: { usage: [{ name: cfg.credentials.name, bytes: 2 * GB }] } });
  assert.equal((await state(d)).active, false);
  assert.equal((await app.inject({ method: 'GET', url: '/internal/singbox-users', headers: ih })).json().users.length, 0);
  assert.equal((await d.call('POST', '/mobile/connect', { serverId: 'main' })).statusCode, 402);
  // expiration
  const e = await device(app, 'device-cccccccc');
  await e.call('POST', '/provision/activatePlan', { token: await mint(app, 1, 1) });
  t += 2 * 86_400_000;
  assert.equal((await state(e)).active, false);
});

test('essai gratuit : une fois par appareil, 3 par IP et par jour', async () => {
  const app = setup(); const d = await device(app);
  assert.equal((await d.call('POST', '/mobile/trial', {})).json().active, true);
  assert.equal((await d.call('POST', '/mobile/trial', {})).statusCode, 409);
  for (const id of ['device-dddddddd', 'device-eeeeeeee']) assert.equal((await (await device(app, id)).call('POST', '/mobile/trial', {})).statusCode, 200);
  assert.equal((await (await device(app, 'device-ffffffff')).call('POST', '/mobile/trial', {})).statusCode, 429);
});

test('anti force brute sur les jetons', async () => {
  const app = setup(); const d = await device(app);
  for (let i = 0; i < 5; i++) await d.call('POST', '/provision/activatePlan', { token: 'FAUX-FAUX-FAUX' });
  assert.equal((await d.call('POST', '/provision/activatePlan', { token: await mint(app) })).statusCode, 429);
});

test('vente manuelle WhatsApp : offres, crédit par l\'admin, statistiques', async () => {
  const app = setup(); const d = await device(app);
  await app.inject({ method: 'POST', url: '/admin/plans', headers: admin, payload: { id: 'p50', name: '50 Go', gb: 50, days: 30, price: 2000 } });
  const offers = (await d.call('GET', '/mobile/plans')).json();
  assert.equal(offers.plans.length, 1); assert.equal(offers.whatsapp, '237690000000');
  assert.equal((await d.call('POST', '/pay/checkout', { planId: 'p50' })).statusCode, 404); // plus de paiement en ligne
  // l'admin reçoit le paiement par WhatsApp puis crédite l'appareil
  assert.equal((await app.inject({ method: 'POST', url: '/admin/devices/credit', payload: { id: d.id, planId: 'p50' } })).statusCode, 401);
  const r = await app.inject({ method: 'POST', url: '/admin/devices/credit', headers: admin, payload: { id: d.id, planId: 'p50', note: 'Orange Money 12/05' } });
  assert.equal(r.statusCode, 200); assert.equal(r.json().plan.totalBytes, 50 * GB);
  assert.equal((await state(d)).totalBytes, 50 * GB);
  assert.equal((await app.inject({ url: '/admin/stats', headers: admin })).json().revenue, 2000);
  assert.equal((await app.inject({ method: 'POST', url: '/admin/devices/credit', headers: admin, payload: { id: 'inconnu-0000', planId: 'p50' } })).statusCode, 404);
  assert.equal((await app.inject({ method: 'POST', url: '/admin/devices/credit', headers: admin, payload: { id: d.id, planId: 'nope' } })).statusCode, 404);
});

test('revendeurs, administration, version, blocage', async () => {
  const app = setup(); const d = await device(app);
  assert.equal((await app.inject({ url: '/admin/stats' })).statusCode, 401);
  assert.equal((await app.inject({ url: '/admin/stats', headers: { authorization: 'Bearer nope' } })).statusCode, 401);
  await app.inject({ method: 'POST', url: '/admin/plans', headers: admin, payload: { id: 'p10', name: '10 Go', gb: 10, days: 7, price: 500 } });
  const rk = (await app.inject({ method: 'POST', url: '/admin/resellers', headers: admin, payload: { name: 'Boutique A' } })).json().apiKey as string;
  const rh = { authorization: `Bearer ${rk}` };
  const codes = (await app.inject({ method: 'POST', url: '/reseller/tokens', headers: rh, payload: { count: 3, planId: 'p10' } })).json().codes;
  assert.equal(codes.length, 3);
  assert.equal((await app.inject({ url: '/reseller/tokens', headers: rh })).json().tokens.length, 3);
  assert.equal((await app.inject({ url: '/reseller/tokens', headers: admin })).statusCode, 401);
  assert.equal((await d.call('POST', '/provision/activatePlan', { token: codes[0] })).json().totalBytes, 10 * GB);
  // révocation
  assert.equal((await app.inject({ method: 'POST', url: '/admin/tokens/revoke', headers: admin, payload: { code: codes[1] } })).statusCode, 200);
  assert.equal((await d.call('POST', '/provision/activatePlan', { token: codes[1] })).statusCode, 400);
  // version
  assert.equal((await app.inject({ url: '/mobile/version?v=1.1.0' })).json().forceUpdate, true);
  assert.equal((await app.inject({ url: '/mobile/version?v=1.3.0' })).json().updateAvailable, false);
  // blocage
  await app.inject({ method: 'POST', url: '/admin/devices/block', headers: admin, payload: { id: d.id, blocked: true } });
  assert.equal((await d.call('GET', '/mobile/access-state')).statusCode, 403);
  assert.equal((await app.inject({ url: '/admin/stats', headers: admin })).json().devices, 1);
  assert.ok((await app.inject({ url: '/admin-ui' })).body.includes('Administration'));
});

test('serveur « vless-ws » (mode Discret) accepté, protocole inconnu refusé', async () => {
  const app = setup(); const d = await device(app);
  await d.call('POST', '/provision/activatePlan', { token: await mint(app, 1, 1) });
  const post = (protocol: string) => app.inject({ method: 'POST', url: '/admin/servers', headers: admin, payload: { id: 'cdn', name: 'CDN', protocol, host: 'dxxxx.cloudfront.net', port: 443, params: { path: '/ws' } } });
  assert.equal((await post('vless-ws')).statusCode, 200);
  assert.equal((await post('wireguard')).statusCode, 400);
  const cfg = (await d.call('POST', '/mobile/connect', { serverId: 'cdn' })).json();
  assert.equal(cfg.server.protocol, 'vless-ws'); assert.equal(cfg.server.params.path, '/ws');
});

test('migration : ancienne table servers sans « vless-ws »', async () => {
  const { DatabaseSync } = await import('node:sqlite');
  const { openDb: open } = await import('../src/db.js');
  const dir = (await import('node:fs')).mkdtempSync('/tmp/krypton-mig-'); const path = `${dir}/v.db`;
  const old = new DatabaseSync(path);
  old.exec(`CREATE TABLE servers (id TEXT PRIMARY KEY, name TEXT NOT NULL, protocol TEXT NOT NULL CHECK (protocol IN ('vless-reality','dnstt')), host TEXT NOT NULL, port INTEGER NOT NULL, params TEXT NOT NULL DEFAULT '{}', weight INTEGER NOT NULL DEFAULT 1, active INTEGER NOT NULL DEFAULT 1);
    INSERT INTO servers VALUES ('a','A','dnstt','h',53,'{}',1,1);`); old.close();
  const db = open(path);
  db.prepare("INSERT INTO servers (id,name,protocol,host,port) VALUES ('b','B','vless-ws','h',443)").run();
  assert.equal((db.prepare('SELECT COUNT(*) n FROM servers').get() as { n: number }).n, 2);
});

test('limites par IP hors tunnel : 20 inscriptions/h puis 429', async () => {
  const app = setup();
  for (let i = 0; i < 20; i++) await device(app, `device-direct${String(i).padStart(2, '0')}`);
  assert.equal((await app.inject({ method: 'POST', url: '/mobile/register', payload: { deviceId: 'device-direct99' } })).statusCode, 429);
});

test('trafic via le tunnel (IP de nos serveurs) : limites par appareil, pas par IP', async () => {
  const app = setup({ tunnelIps: ['127.0.0.1'] });
  // 30 appareils derrière la même IP de sortie : aucun blocage (plafond global 120/h)
  const devs = [];
  for (let i = 0; i < 30; i++) devs.push(await device(app, `device-tunnel${String(i).padStart(2, '0')}`));
  // essais : 4 appareils différents depuis la même IP (la limite directe est de 3/jour)
  for (const d of devs.slice(0, 4)) assert.equal((await d.call('POST', '/mobile/trial', {})).statusCode, 200);
  // jetons faux : l'appareil fautif est bloqué après 5 essais, les autres appareils non
  for (let i = 0; i < 5; i++) assert.equal((await devs[10].call('POST', '/provision/activatePlan', { token: 'FAUX-FAUX-FAUX' })).statusCode, 400);
  assert.equal((await devs[10].call('POST', '/provision/activatePlan', { token: 'FAUX-FAUX-FAUX' })).statusCode, 429);
  assert.equal((await devs[11].call('POST', '/provision/activatePlan', { token: 'FAUX-FAUX-FAUX' })).statusCode, 400);
});

test('limite de débit par appareil : 120 requêtes par minute', async () => {
  const app = setup(); const d = await device(app);
  let last = 200;
  for (let i = 0; i < 125; i++) last = (await d.call('GET', '/mobile/access-state')).statusCode;
  assert.equal(last, 429);
  t += 61_000;                                     // la fenêtre se vide
  assert.equal((await d.call('GET', '/mobile/access-state')).statusCode, 200);
});

test('limite d\'appareils par forfait : codes d\'appairage, quota partagé, retrait', async () => {
  const app = setup();
  const own = await device(app, 'device-owner001'), b = await device(app, 'device-second02'), c = await device(app, 'device-third003');
  // forfait à 2 appareils (jeton avec devices: 2)
  const code = (await app.inject({ method: 'POST', url: '/admin/tokens', headers: admin, payload: { gb: 1, days: 30, devices: 2 } })).json().codes[0];
  // sans forfait : pas de code d'appairage
  assert.equal((await own.call('POST', '/mobile/devices/link-code', {})).statusCode, 402);
  assert.equal((await own.call('POST', '/provision/activatePlan', { token: code })).json().devices.max, 2);

  const link = (await own.call('POST', '/mobile/devices/link-code', {})).json().code;
  assert.equal((await c.call('POST', '/mobile/devices/join', { code: 'AAAA-BBBB' })).statusCode, 400);
  const joined = (await b.call('POST', '/mobile/devices/join', { code: link })).json();
  assert.equal(joined.active, true); assert.equal(joined.role, 'member'); assert.equal(joined.devices.used, 2);
  assert.equal((await c.call('POST', '/mobile/devices/join', { code: link })).statusCode, 400);   // code à usage unique

  // limite atteinte : plus de code, et un 3e appareil ne peut pas rejoindre
  assert.equal((await own.call('POST', '/mobile/devices/link-code', {})).statusCode, 409);
  assert.equal((await b.call('POST', '/mobile/devices/link-code', {})).statusCode, 403);          // un membre ne peut pas inviter

  // les deux appareils ont leurs identifiants de tunnel ; le trafic de l'un consomme le quota commun
  await app.inject({ method: 'POST', url: '/admin/servers', headers: admin, payload: { id: 'main', name: 'P', protocol: 'vless-reality', host: 'v.test', port: 443, params: {} } });
  const ca = (await own.call('POST', '/mobile/connect', { serverId: 'main' })).json().credentials;
  const cb = (await b.call('POST', '/mobile/connect', { serverId: 'main' })).json().credentials;
  assert.notEqual(ca.uuid, cb.uuid);
  const ih = { authorization: `Bearer ${INT}` };
  assert.equal((await app.inject({ method: 'GET', url: '/internal/singbox-users', headers: ih })).json().users.length, 2);
  await app.inject({ method: 'POST', url: '/internal/usage', headers: ih, payload: { usage: [{ name: cb.name, bytes: 400 }, { name: ca.name, bytes: 100 }] } });
  assert.equal((await state(own)).usedBytes, 500); assert.equal((await state(b)).usedBytes, 500);

  // le propriétaire retire le membre : il perd le forfait et sort de sing-box
  const list = (await own.call('GET', '/mobile/devices')).json();
  assert.equal(list.devices.length, 2); assert.equal(list.canManage, true);
  const member = list.devices.find((d: any) => !d.owner);
  assert.equal((await b.call('POST', '/mobile/devices/remove', { ref: member.ref })).statusCode, 403);
  assert.equal((await own.call('POST', '/mobile/devices/remove', { ref: member.ref })).statusCode, 200);
  assert.equal((await state(b)).active, false);
  assert.equal((await app.inject({ method: 'GET', url: '/internal/singbox-users', headers: ih })).json().users.length, 1);
  assert.equal((await b.call('POST', '/mobile/connect', { serverId: 'main' })).statusCode, 402);

  // la place est libre : un autre appareil peut rejoindre, puis quitter de lui-même
  const link2 = (await own.call('POST', '/mobile/devices/link-code', {})).json().code;
  assert.equal((await c.call('POST', '/mobile/devices/join', { code: link2 })).json().active, true);
  assert.equal((await c.call('POST', '/mobile/devices/leave', {})).statusCode, 200);
  assert.equal((await own.call('POST', '/mobile/devices/leave', {})).statusCode, 409);             // le propriétaire ne quitte pas
});

test('appareil à forfait unique par défaut ; appareil avec forfait actif ne peut pas rejoindre ; codes expirent', async () => {
  const app = setup();
  const a = await device(app, 'device-aaaa0001'), b = await device(app, 'device-bbbb0002');
  await a.call('POST', '/provision/activatePlan', { token: await mint(app, 1, 30) });
  assert.equal((await state(a)).devices.max, 1);
  assert.equal((await a.call('POST', '/mobile/devices/link-code', {})).statusCode, 409);          // 1 appareil : déjà plein
  const x = await device(app, 'device-cccc0003');
  const code = (await app.inject({ method: 'POST', url: '/admin/tokens', headers: admin, payload: { gb: 1, days: 30, devices: 3 } })).json().codes[0];
  await x.call('POST', '/provision/activatePlan', { token: code });
  const link = (await x.call('POST', '/mobile/devices/link-code', {})).json().code;
  assert.equal((await a.call('POST', '/mobile/devices/join', { code: link })).statusCode, 409);   // a a déjà un forfait actif
  t += 16 * 60_000;                                                                                  // le code expire après 15 min
  assert.equal((await b.call('POST', '/mobile/devices/join', { code: link })).statusCode, 400);
  // cumul de jetons : le nombre d'appareils garde le maximum
  await x.call('POST', '/provision/activatePlan', { token: await mint(app, 1, 30) });
  assert.equal((await state(x)).devices.max, 3);
});

test('tableau de bord : en ligne, envoi/réception, ventes, expirations, synchro', async () => {
  const app = setup(); const a = await device(app, 'device-dashaaa1'), b = await device(app, 'device-dashbbb2');
  const dash = async () => (await app.inject({ method: 'GET', url: '/admin/dashboard', headers: admin })).json();
  assert.equal((await app.inject({ method: 'GET', url: '/admin/dashboard' })).statusCode, 401);
  let d = await dash();
  assert.equal(d.devices.total, 2); assert.equal(d.devices.active, 0); assert.equal(d.sync.healthy, false);
  // forfait de 1 jour (expire bientôt) pour a ; vente créditée pour b
  await a.call('POST', '/provision/activatePlan', { token: await mint(app, 5, 1) });
  await app.inject({ method: 'POST', url: '/admin/plans', headers: admin, payload: { id: 'p5', name: 'P5', gb: 5, days: 30, price: 1500 } });
  await app.inject({ method: 'POST', url: '/admin/devices/credit', headers: admin, payload: { id: b.id, planId: 'p5' } });
  await app.inject({ method: 'POST', url: '/admin/servers', headers: admin, payload: { id: 'main', name: 'P', protocol: 'vless-reality', host: 'v.test', port: 443, params: {} } });
  const ca = (await a.call('POST', '/mobile/connect', { serverId: 'main' })).json().credentials;
  await b.call('POST', '/mobile/connect', { serverId: 'main' });
  const ih = { authorization: `Bearer ${INT}` };
  await app.inject({ method: 'POST', url: '/internal/usage', headers: ih, payload: { usage: [{ name: ca.name, bytes: 1000, up: 300, down: 700 }] } });
  d = await dash();
  assert.equal(d.devices.active, 2); assert.equal(d.devices.online, 1);
  assert.equal(d.traffic.up, 300); assert.equal(d.traffic.down, 700); assert.equal(d.traffic.days.at(-1).up, 300);
  assert.equal(d.sales.today.amount, 1500); assert.equal(d.sales.month.count, 1);
  assert.equal(d.expiring.length, 1); assert.equal(d.expiring[0].id, a.id);
  assert.equal(d.sync.healthy, true); assert.equal(d.servers[0].id, 'main');
  t += 4 * 60_000;                                           // 4 min sans trafic : plus « en ligne », synchro encore saine
  d = await dash(); assert.equal(d.devices.online, 0); assert.equal(d.sync.healthy, true);
  t += 2 * 60_000;                                           // 6 min sans battement : la collecte est signalée en panne
  assert.equal((await dash()).sync.healthy, false);
});

test('admin : liste filtrée, prolonger, remise à zéro, journal, revendeurs, VPS', async () => {
  const app = setup(); const a = await device(app, 'device-admaaaa1'), b = await device(app, 'device-admbbbb2');
  const post = (url: string, payload: object) => app.inject({ method: 'POST', url, headers: admin, payload });
  const list = async (qs = '') => (await app.inject({ method: 'GET', url: `/admin/devices${qs}`, headers: admin })).json();
  assert.equal((await app.inject({ method: 'GET', url: '/admin/devices' })).statusCode, 401);
  await a.call('POST', '/provision/activatePlan', { token: await mint(app, 5, 7) });
  let l = await list('?filter=active');
  assert.equal(l.devices.length, 1); assert.equal(l.devices[0].id, a.id);
  assert.equal((await list('?filter=none')).devices[0].id, b.id);
  assert.equal((await list('?q=admbbbb')).devices.length, 1);
  // prolonger : durée non autorisée refusée
  assert.equal((await post('/admin/devices/extend', { id: a.id, days: 5 })).statusCode, 400);
  const before = (await state(a)).expiresAt;
  assert.equal((await post('/admin/devices/extend', { id: a.id, days: 30 })).statusCode, 200);
  assert.ok(Date.parse((await state(a)).expiresAt) - Date.parse(before) === 30 * 86_400_000);
  assert.equal((await post('/admin/devices/extend', { id: 'inconnu-0000', days: 7 })).statusCode, 404);
  // remise à zéro
  await post('/admin/servers', { id: 'main', name: 'P', protocol: 'vless-reality', host: 'v.test', port: 443, params: {} });
  const c = (await a.call('POST', '/mobile/connect', { serverId: 'main' })).json().credentials;
  await app.inject({ method: 'POST', url: '/internal/usage', headers: { authorization: `Bearer ${INT}` }, payload: { usage: [{ name: c.name, bytes: 2 * GB }], system: { load1: 0.5, cpus: 2, memTotal: 1000, memUsed: 400, diskTotal: 5000, diskUsed: 1000, uptime: 60 } } });
  assert.equal((await state(a)).usedBytes, 2 * GB);
  await post('/admin/devices/reset-quota', { id: a.id });
  assert.equal((await state(a)).usedBytes, 0);
  // VPS
  const dash = (await app.inject({ method: 'GET', url: '/admin/dashboard', headers: admin })).json();
  assert.equal(dash.system.cpus, 2); assert.equal(dash.system.memUsed, 400);
  // revendeurs
  await post('/admin/resellers', { name: 'Boutique Z' });
  let rs = (await app.inject({ method: 'GET', url: '/admin/resellers', headers: admin })).json().resellers;
  assert.equal(rs.length, 1); assert.equal(rs[0].active, 1);
  await post('/admin/resellers/active', { id: rs[0].id, active: false });
  rs = (await app.inject({ method: 'GET', url: '/admin/resellers', headers: admin })).json().resellers;
  assert.equal(rs[0].active, 0);
  // journal
  const au = (await app.inject({ method: 'GET', url: '/admin/audit', headers: admin })).json().entries;
  const acts = au.map((e: any) => e.action);
  for (const x of ['device.extend', 'device.reset-quota', 'reseller.create', 'reseller.disable', 'tokens.create']) assert.ok(acts.includes(x), x);
  assert.equal((await app.inject({ method: 'GET', url: '/admin/audit' })).statusCode, 401);
});

test('admin : plans (y compris désactivés) et sauvegarde / restauration', async () => {
  const app = setup(); const a = await device(app, 'device-bakaaaa1');
  const post = (url: string, payload: object) => app.inject({ method: 'POST', url, headers: admin, payload });
  await post('/admin/plans', { id: 'p1', name: 'Un', gb: 1, days: 7, price: 500 });
  await post('/admin/plans', { id: 'p2', name: 'Deux', gb: 2, days: 7, price: 900, active: false });
  const plans = (await app.inject({ method: 'GET', url: '/admin/plans', headers: admin })).json().plans;
  assert.equal(plans.length, 2);
  await a.call('POST', '/provision/activatePlan', { token: await mint(app, 5, 30) });
  const bk = await app.inject({ method: 'GET', url: '/admin/backup', headers: admin });
  assert.equal(bk.statusCode, 200);
  const data = bk.json();
  assert.equal(data.app, 'krypton');
  // modifications après la sauvegarde
  await post('/admin/devices/block', { id: a.id, blocked: true });
  await post('/admin/plans', { id: 'p3', name: 'Trois', gb: 3, days: 7, price: 1 });
  // restauration : confirmation obligatoire, fichier invalide refusé
  assert.equal((await post('/admin/restore', { data })).statusCode, 400);
  assert.equal((await post('/admin/restore', { confirm: 'RESTAURER', data: { app: 'autre' } })).statusCode, 400);
  const r = await post('/admin/restore', { confirm: 'RESTAURER', data });
  assert.equal(r.statusCode, 200, r.body);
  assert.equal((await app.inject({ method: 'GET', url: '/admin/plans', headers: admin })).json().plans.length, 2);
  const s = await state(a);                                  // l'appareil retrouve forfait et secret
  assert.equal(s.active, true);
  assert.equal((await app.inject({ method: 'POST', url: '/admin/restore', payload: { confirm: 'RESTAURER', data } })).statusCode, 401);
});

test('réseau : profils par opérateur, serveur Discret, ordre de repli, sauvegarde', async () => {
  const app = setup(); const a = await device(app, 'device-netaaaa1');
  const post = (url: string, payload: object) => app.inject({ method: 'POST', url, headers: admin, payload });
  assert.equal((await app.inject({ method: 'GET', url: '/admin/network' })).statusCode, 401);
  assert.deepEqual((await a.call('GET', '/mobile/servers')).json().network, { cdnFirst: false, frontHost: '', operators: [] });
  assert.equal((await post('/admin/network', { operators: [{ name: 'Orange', sni: 'pas un domaine' }] })).statusCode, 400);
  assert.equal((await post('/admin/network', { operators: [{ name: 'Orange', sni: 'm.a.com' }, { name: 'orange', sni: 'm.b.com' }] })).statusCode, 400);
  assert.equal((await post('/admin/network', { frontHost: 'pas valide!' })).statusCode, 400);
  const ok = await post('/admin/network', { cdnFirst: true, frontHost: 'D1ABC.cloudfront.net', operators: [{ name: 'Orange CM', sni: 'M.Batch.com' }, { name: 'MTN', sni: 'mtnplay.com' }] });
  assert.equal(ok.statusCode, 200, ok.body);
  const net = (await a.call('GET', '/mobile/servers')).json();
  assert.deepEqual(net.network, { cdnFirst: true, frontHost: 'd1abc.cloudfront.net', operators: [{ id: 'orange-cm', name: 'Orange CM', sni: 'm.batch.com' }, { id: 'mtn', name: 'MTN', sni: 'mtnplay.com' }] });
  // Discret via .npvt collé : config SSH-WS extraite automatiquement
  const npvt = 'NPVO1\n' + JSON.stringify({ configs: [{ name: 'Nexus', address: 'd1x.cloudfront.net', username: 'ludo', payload: 'GET /ssh-ws HTTP/1.1[crlf]Host: d1x.cloudfront.net[crlf]Upgrade: websocket[crlf][crlf]', sshConfig: { sshHost: 'd1x.cloudfront.net', sshPort: 80, sshUsername: 'moncompte', sshPassword: 'secret123', payload: 'GET /ssh-ws HTTP/1.1[crlf]Host: d1x.cloudfront.net[crlf]Upgrade: websocket[crlf][crlf]' } }] });
  assert.equal((await post('/admin/discret/npvt', { npvt: 'pas du json' })).statusCode, 400);
  const imp = await post('/admin/discret/npvt', { npvt });
  assert.equal(imp.statusCode, 200, imp.body);
  assert.equal(imp.json().discret.host, 'd1x.cloudfront.net'); assert.equal(imp.json().discret.username, 'moncompte');
  assert.equal(imp.json().discret.path, '/ssh-ws'); assert.equal(imp.json().discret.hasPassword, true);
  const sw = (await a.call('GET', '/mobile/servers')).json().servers.find((x: any) => x.protocol === 'ssh-ws');
  assert.equal(sw.host, 'd1x.cloudfront.net'); assert.equal(sw.params.front_host, 'd1x.cloudfront.net'); assert.equal(sw.params.path, '/ssh-ws');
  assert.equal(sw.params.password, undefined);   // le mot de passe n'est jamais listé dans /mobile/servers
  assert.equal((await a.call('GET', '/mobile/servers')).json().servers.filter((s: any) => s.protocol === 'ssh-ws').length, 1);
  assert.ok((await app.inject({ method: 'GET', url: '/admin/audit', headers: admin })).json().entries.some((e: any) => e.action === 'network.update'));
  // la sauvegarde conserve le réseau
  await post('/admin/network', { cdnFirst: true, operators: [{ name: 'MTN', sni: 'mtnplay.com' }] });
  const data = (await app.inject({ method: 'GET', url: '/admin/backup', headers: admin })).json();
  await post('/admin/network', { cdnFirst: false, operators: [] });
  assert.equal((await post('/admin/restore', { confirm: 'RESTAURER', data })).statusCode, 200);
  assert.equal((await app.inject({ method: 'GET', url: '/admin/network', headers: admin })).json().operators[0].id, 'mtn');
});

test('Discret SSH-WS : forfait illimité par durée + identifiants partagés à la connexion', async () => {
  const app = setup();
  const adm1 = (url: string, payload: object) => app.inject({ method: 'POST', url, headers: admin, payload });
  // config Discret via .npvt
  const npvt = JSON.stringify({ configs: [{ name: 'Nexus', address: 'd1x.cloudfront.net', sshConfig: { sshHost: 'd1x.cloudfront.net', sshPort: 80, sshUsername: 'compte1', sshPassword: 'motdepasse', payload: 'GET /ssh-ws HTTP/1.1[crlf]Host: d1x.cloudfront.net[crlf]Upgrade: websocket[crlf][crlf]' } }] });
  assert.equal((await adm1('/admin/discret/npvt', { npvt })).statusCode, 200);
  // forfait par durée (gb = 0 => illimité), jeton, activation
  assert.equal((await adm1('/admin/plans', { id: 'duree7', name: '7 jours', gb: 0, days: 7, price: 1000 })).statusCode, 200);
  const code = (await adm1('/admin/tokens', { gb: 0, days: 7 })).json().codes[0];
  const a = await device(app, 'device-sshws001');
  const plan = (await a.call('POST', '/provision/activatePlan', { token: code })).json();
  assert.equal(plan.active, true); assert.equal(plan.unlimited, true);
  // connexion : identifiants partagés du compte, pas de creds par appareil
  const c = (await a.call('POST', '/mobile/connect', { serverId: 'discret' })).json();
  assert.equal(c.server.protocol, 'ssh-ws');
  assert.equal(c.credentials.name, 'compte1'); assert.equal(c.credentials.password, 'motdepasse');
});
