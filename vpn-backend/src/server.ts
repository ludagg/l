import Fastify from 'fastify';
import { timingSafeEqual } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { HttpError, Service, isDeviceId } from './service.js';

export interface Config { adminKey: string; trialGb: number; trialHours: number }

/** Limiteur simple en mémoire : max `limit` essais ratés par clé sur `windowMs`. */
class FailLimiter {
  private m = new Map<string, number[]>();
  constructor(private limit: number, private windowMs: number, private now: () => number) {}
  blocked(key: string) { return this.recent(key).length >= this.limit; }
  fail(key: string) { this.m.set(key, [...this.recent(key), this.now()]); }
  private recent(key: string) { const t = this.now() - this.windowMs; const a = (this.m.get(key) ?? []).filter((x) => x > t); this.m.set(key, a); return a; }
}

export function buildServer(db: DatabaseSync, cfg: Config, now: () => number = Date.now) {
  if (cfg.adminKey.length < 16) throw new Error('ADMIN_KEY trop courte (16 caractères minimum)');
  const app = Fastify({ logger: false, bodyLimit: 16 * 1024 });
  const svc = new Service(db, now);
  const limiter = new FailLimiter(5, 10 * 60_000, now);

  app.setErrorHandler((err: any, _req, reply) => {
    if (err instanceof HttpError) return reply.code(err.status).send({ error: err.message });
    if (err.statusCode && err.statusCode < 500) return reply.code(err.statusCode).send({ error: 'Requête invalide' });
    console.error(err);
    return reply.code(500).send({ error: 'Erreur interne' });
  });

  const needDevice = (v: unknown) => { if (!isDeviceId(v)) throw new HttpError(400, 'deviceId invalide'); return v; };
  const isAdmin = (header: string | undefined) => {
    const a = Buffer.from(header?.replace(/^Bearer\s+/i, '') ?? ''), b = Buffer.from(cfg.adminKey);
    return a.length === b.length && timingSafeEqual(a, b);
  };

  app.get('/health', async () => ({ ok: true }));

  // ----- API de l'application mobile -----
  app.get('/mobile/access-state', async (req) => {
    const { deviceId } = req.query as { deviceId?: string };
    return svc.accessState(needDevice(deviceId));
  });

  app.post('/provision/activatePlan', async (req) => {
    const { deviceId, token } = (req.body ?? {}) as { deviceId?: string; token?: string };
    const id = needDevice(deviceId);
    if (typeof token !== 'string' || token.length < 6 || token.length > 64) throw new HttpError(400, 'Jeton invalide');
    const keys = [`ip:${req.ip}`, `dev:${id}`];
    if (keys.some((k) => limiter.blocked(k))) throw new HttpError(429, 'Trop d\'essais, réessayez plus tard');
    try { return svc.activate(id, token); }
    catch (e) { if (e instanceof HttpError && e.status === 400) keys.forEach((k) => limiter.fail(k)); throw e; }
  });

  app.post('/mobile/trial', async (req) => {
    const { deviceId } = (req.body ?? {}) as { deviceId?: string };
    return svc.trial(needDevice(deviceId), cfg.trialGb, cfg.trialHours);
  });

  app.post('/mobile/vpn/traffic', async (req) => {
    const { deviceId, upBytes, downBytes } = (req.body ?? {}) as Record<string, unknown>;
    if (typeof upBytes !== 'number' || typeof downBytes !== 'number') throw new HttpError(400, 'Volumes invalides');
    svc.reportTraffic(needDevice(deviceId), upBytes, downBytes);
    return { ok: true };
  });

  // ----- Administration (Authorization: Bearer ADMIN_KEY) -----
  app.register(async (admin) => {
    admin.addHook('onRequest', async (req) => { if (!isAdmin(req.headers.authorization)) throw new HttpError(401, 'Non autorisé'); });

    admin.post('/tokens', async (req) => {
      const { count = 1, gb, days, note } = (req.body ?? {}) as { count?: number; gb?: number; days?: number; note?: string };
      if (!Number.isInteger(count) || count < 1 || count > 500) throw new HttpError(400, 'count: 1 à 500');
      if (typeof gb !== 'number' || gb <= 0 || gb > 10_000) throw new HttpError(400, 'gb invalide');
      if (!Number.isInteger(days) || days! < 1 || days! > 3650) throw new HttpError(400, 'days: 1 à 3650');
      return { codes: svc.createTokens(count, gb, days!, typeof note === 'string' ? note.slice(0, 200) : undefined) };
    });
    admin.get('/tokens', async (req) => ({ tokens: svc.listTokens((req.query as { status?: string }).status) }));
    admin.post('/tokens/revoke', async (req) => {
      const { code } = (req.body ?? {}) as { code?: string };
      if (typeof code !== 'string') throw new HttpError(400, 'code requis');
      if (!svc.revokeToken(code)) throw new HttpError(404, 'Jeton introuvable ou déjà utilisé');
      return { ok: true };
    });
    admin.get('/stats', async () => svc.stats());
  }, { prefix: '/admin' });

  return app;
}
