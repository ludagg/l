import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/db.js';
import { buildServer } from '../src/server.js';

const KEY = 'a'.repeat(32);
const DEV = 'device-aaaaaaaa';
let t = 1_700_000_000_000;
const setup = () => buildServer(openDb(':memory:'), { adminKey: KEY, trialGb: 1, trialHours: 24 }, () => t);
const admin = { authorization: `Bearer ${KEY}` };

async function mint(app: ReturnType<typeof setup>, gb = 10, days = 30) {
  const r = await app.inject({ method: 'POST', url: '/admin/tokens', headers: admin, payload: { gb, days } });
  return r.json().codes[0] as string;
}

test('nouvel appareil : aucun forfait', async () => {
  const app = setup();
  const r = await app.inject({ url: `/mobile/access-state?deviceId=${DEV}` });
  assert.equal(r.json().active, false);
});

test('activation, usage unique et cumul', async () => {
  const app = setup();
  const code = await mint(app, 10, 30);
  let r = await app.inject({ method: 'POST', url: '/provision/activatePlan', payload: { deviceId: DEV, token: code.toLowerCase() } });
  assert.equal(r.statusCode, 200);
  assert.equal(r.json().active, true);
  assert.equal(r.json().totalBytes, 10 * 1024 ** 3);
  // même jeton, autre appareil : refusé
  r = await app.inject({ method: 'POST', url: '/provision/activatePlan', payload: { deviceId: 'device-bbbbbbbb', token: code } });
  assert.equal(r.statusCode, 400);
  // second jeton : cumul du quota
  const code2 = await mint(app, 5, 10);
  r = await app.inject({ method: 'POST', url: '/provision/activatePlan', payload: { deviceId: DEV, token: code2 } });
  assert.equal(r.json().totalBytes, 15 * 1024 ** 3);
});

test('consommation, épuisement et expiration', async () => {
  const app = setup();
  await app.inject({ method: 'POST', url: '/provision/activatePlan', payload: { deviceId: DEV, token: await mint(app, 1, 1) } });
  let r = await app.inject({ method: 'POST', url: '/mobile/vpn/traffic', payload: { deviceId: DEV, upBytes: 100, downBytes: 200 } });
  assert.equal(r.statusCode, 200);
  assert.equal((await app.inject({ url: `/mobile/access-state?deviceId=${DEV}` })).json().usedBytes, 300);
  await app.inject({ method: 'POST', url: '/mobile/vpn/traffic', payload: { deviceId: DEV, upBytes: 0, downBytes: 2 * 1024 ** 3 } });
  assert.equal((await app.inject({ url: `/mobile/access-state?deviceId=${DEV}` })).json().active, false);
  r = await app.inject({ method: 'POST', url: '/mobile/vpn/traffic', payload: { deviceId: DEV, upBytes: -5, downBytes: 0 } });
  assert.equal(r.statusCode, 400);
  // expiration
  await app.inject({ method: 'POST', url: '/provision/activatePlan', payload: { deviceId: 'device-cccccccc', token: await mint(app, 1, 1) } });
  t += 2 * 86_400_000;
  assert.equal((await app.inject({ url: '/mobile/access-state?deviceId=device-cccccccc' })).json().active, false);
});

test('essai gratuit une seule fois', async () => {
  const app = setup();
  assert.equal((await app.inject({ method: 'POST', url: '/mobile/trial', payload: { deviceId: DEV } })).json().active, true);
  assert.equal((await app.inject({ method: 'POST', url: '/mobile/trial', payload: { deviceId: DEV } })).statusCode, 409);
});

test('anti force brute : blocage après 5 échecs', async () => {
  const app = setup();
  for (let i = 0; i < 5; i++) await app.inject({ method: 'POST', url: '/provision/activatePlan', payload: { deviceId: DEV, token: 'FAUX-FAUX-FAUX' } });
  const r = await app.inject({ method: 'POST', url: '/provision/activatePlan', payload: { deviceId: DEV, token: await mint(app) } });
  assert.equal(r.statusCode, 429);
});

test('administration protégée, révocation', async () => {
  const app = setup();
  assert.equal((await app.inject({ method: 'GET', url: '/admin/stats' })).statusCode, 401);
  assert.equal((await app.inject({ method: 'GET', url: '/admin/stats', headers: { authorization: 'Bearer nope' } })).statusCode, 401);
  const code = await mint(app);
  assert.equal((await app.inject({ method: 'POST', url: '/admin/tokens/revoke', headers: admin, payload: { code } })).statusCode, 200);
  const r = await app.inject({ method: 'POST', url: '/provision/activatePlan', payload: { deviceId: DEV, token: code } });
  assert.equal(r.statusCode, 400);
  assert.equal((await app.inject({ method: 'GET', url: '/admin/stats', headers: admin })).json().tokensUnused, 0);
});
