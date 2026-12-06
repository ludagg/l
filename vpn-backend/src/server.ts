import Fastify, { FastifyRequest } from 'fastify';
import { createHmac, timingSafeEqual } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { HttpError, Service, isDeviceId } from './service.js';
import { ADMIN_HTML } from './ui.js';

export interface Config {
  adminKey: string; internalKey: string; whatsapp?: string;
  trialGb: number; trialHours: number;
  minVersion?: string; latestVersion?: string; downloadUrl?: string;
  trustProxy?: boolean; corsOrigin?: string; logger?: boolean;
  /** IP publiques de vos serveurs VPN : le trafic de l'app qui passe par le tunnel en sort avec l'une d'elles. */
  tunnelIps?: string[];
}

declare module 'fastify' { interface FastifyRequest { rawBody?: string; deviceId?: string } }

const safeEq = (a: string, b: string) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && timingSafeEqual(x, y); };
const bearer = (h?: string) => h?.replace(/^Bearer\s+/i, '') ?? '';
const cmpVer = (a: string, b: string) => {
  const p = (s: string) => s.split('.').map((n) => parseInt(n, 10) || 0);
  const [x, y] = [p(a), p(b)];
  for (let i = 0; i < 3; i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) - (y[i] ?? 0);
  return 0;
};

/** Limiteur en mémoire : max `limit` événements (échecs ou requêtes) par clé sur `windowMs`. */
class FailLimiter {
  private m = new Map<string, number[]>();
  constructor(private limit: number, private windowMs: number, private now: () => number) {}
  blocked(key: string) { return this.recent(key).length >= this.limit; }
  hit(key: string) { this.fail(key); }
  fail(key: string) { this.m.set(key, [...this.recent(key), this.now()]); }
  private recent(key: string) { const t = this.now() - this.windowMs; const a = (this.m.get(key) ?? []).filter((x) => x > t); this.m.set(key, a); return a; }
}

export function buildServer(db: DatabaseSync, cfg: Config, now: () => number = Date.now) {
  for (const [k, v] of [['ADMIN_KEY', cfg.adminKey], ['INTERNAL_KEY', cfg.internalKey]]) {
    if (v.length < 16) throw new Error(`${k} trop courte (16 caractères minimum)`);
  }
  const app = Fastify({
    trustProxy: cfg.trustProxy ?? false, bodyLimit: 16 * 1024,
    logger: cfg.logger ? { level: 'info', redact: ['req.headers.authorization', 'req.headers["x-sig"]', 'req.headers["x-signature"]'] } : false,
  });
  const svc = new Service(db, now);
  const activateLimiter = new FailLimiter(5, 10 * 60_000, now);
  // Trafic de l'app passant par le tunnel (modes Rapide, Discret, Secours, bootstrap) : il sort de nos serveurs,
  // donc toutes les adresses IP se ressemblent. Les limites par IP sont alors remplacées par des limites par appareil
  // (authentifié par signature) et un plafond global par serveur.
  const tunnelIps = new Set((cfg.tunnelIps ?? []).map((s) => s.trim()).filter(Boolean));
  const viaTunnel = (ip: string) => tunnelIps.has(ip.replace(/^::ffff:/, ''));
  const tunnelActivate = new FailLimiter(60, 10 * 60_000, now);
  const deviceRate = new FailLimiter(120, 60_000, now);   // 120 requêtes / minute / appareil

  // Corps JSON conservé tel quel : la signature porte sur les octets reçus.
  app.addContentTypeParser('application/json', { parseAs: 'string' }, (req, body, done) => {
    req.rawBody = body as string;
    if (!body) return done(null, {});
    try { done(null, JSON.parse(body as string)); } catch { done(new HttpError(400, 'JSON invalide') as any, undefined); }
  });

  // CORS : utile seulement pour la version web de l'app (les apps natives n'en ont pas besoin).
  if (cfg.corsOrigin) {
    app.addHook('onRequest', async (req, reply) => {
      reply.header('access-control-allow-origin', cfg.corsOrigin!).header('access-control-allow-headers', 'content-type,x-device,x-ts,x-sig').header('access-control-allow-methods', 'GET,POST,OPTIONS');
      if (req.method === 'OPTIONS') return reply.code(204).send();
    });
  }

  app.setErrorHandler((err: any, _req, reply) => {
    if (err instanceof HttpError) return reply.code(err.status).send({ error: err.message });
    if (err.statusCode && err.statusCode < 500) return reply.code(err.statusCode).send({ error: 'Requête invalide' });
    app.log.error(err);
    return reply.code(500).send({ error: 'Erreur interne' });
  });

  /** Authentification appareil : HMAC-SHA256(secret, ts \n METHOD \n url \n corps), ±5 min. */
  const deviceAuth = async (req: FastifyRequest) => {
    const id = String(req.headers['x-device'] ?? ''), ts = Number(req.headers['x-ts']), sig = String(req.headers['x-sig'] ?? '');
    if (!isDeviceId(id) || !Number.isFinite(ts) || !sig) throw new HttpError(401, 'Signature manquante');
    if (Math.abs(now() - ts) > 5 * 60_000) throw new HttpError(401, 'Horloge ou requête périmée');
    const secret = svc.getDevice(id)?.secret;
    if (!secret) throw new HttpError(401, 'Appareil inconnu');
    const expected = createHmac('sha256', secret).update(`${ts}\n${req.method}\n${req.url}\n${req.rawBody ?? ''}`).digest('hex');
    if (!safeEq(expected, sig)) throw new HttpError(401, 'Signature invalide');
    if (deviceRate.blocked(id)) throw new HttpError(429, 'Trop de requêtes, patientez un instant');
    deviceRate.hit(id);
    req.deviceId = id;
  };

  app.get('/health', async () => ({ ok: true }));
  app.get('/admin-ui', async (_q, reply) => reply.type('text/html; charset=utf-8').header('content-security-policy', "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'").send(ADMIN_HTML));

  // ----- Public (sans signature) -----
  app.post('/mobile/register', async (req) => {
    const { deviceId } = (req.body ?? {}) as { deviceId?: string };
    if (!isDeviceId(deviceId)) throw new HttpError(400, 'deviceId invalide');
    return svc.register(deviceId, req.ip, viaTunnel(req.ip));
  });
  app.get('/mobile/version', async (req) => {
    const v = String((req.query as { v?: string }).v ?? '0.0.0');
    return { latest: cfg.latestVersion ?? null, min: cfg.minVersion ?? null, downloadUrl: cfg.downloadUrl ?? null,
      forceUpdate: !!cfg.minVersion && cmpVer(v, cfg.minVersion) < 0, updateAvailable: !!cfg.latestVersion && cmpVer(v, cfg.latestVersion) < 0 };
  });

  // ----- API mobile (signée) -----
  app.register(async (m) => {
    m.addHook('preHandler', deviceAuth);

    m.get('/mobile/access-state', async (req) => svc.accessState(req.deviceId!));
    m.get('/mobile/servers', async () => ({ network: svc.getNetwork(), servers: svc.listServers().map((s) => ({ id: s.id, name: s.name, protocol: s.protocol, host: s.host, port: s.port, params: s.params })) }));
    // Vente manuelle : l'app ouvre WhatsApp vers ce numéro (format international, sans +).
    m.get('/mobile/plans', async () => ({ plans: svc.listPlans(), whatsapp: cfg.whatsapp ?? null }));
    m.post('/mobile/connect', async (req) => {
      const { serverId } = (req.body ?? {}) as { serverId?: string };
      if (typeof serverId !== 'string') throw new HttpError(400, 'serverId requis');
      const { server, credentials } = svc.connectConfig(req.deviceId!, serverId);
      return { server: { id: server.id, protocol: server.protocol, host: server.host, port: server.port, params: server.params }, credentials };
    });

    m.post('/provision/activatePlan', async (req) => {
      const { token } = (req.body ?? {}) as { token?: string };
      if (typeof token !== 'string' || token.length < 6 || token.length > 64) throw new HttpError(400, 'Jeton invalide');
      const tunneled = viaTunnel(req.ip);
      const keys = [`dev:${req.deviceId}`, ...(tunneled ? [] : [`ip:${req.ip}`])];
      if (keys.some((k) => activateLimiter.blocked(k)) || (tunneled && tunnelActivate.blocked('all'))) throw new HttpError(429, "Trop d'essais, réessayez plus tard");
      try { return svc.activate(req.deviceId!, token); }
      catch (e) { if (e instanceof HttpError && e.status === 400) { keys.forEach((k) => activateLimiter.fail(k)); if (tunneled) tunnelActivate.hit('all'); } throw e; }
    });
    // ----- Appareils d'un forfait (limite par forfait) -----
    m.get('/mobile/devices', async (req) => svc.listAccountDevices(req.deviceId!));
    m.post('/mobile/devices/link-code', async (req) => svc.createLinkCode(req.deviceId!));
    m.post('/mobile/devices/join', async (req) => {
      const { code } = (req.body ?? {}) as { code?: string };
      if (typeof code !== 'string' || code.length < 6 || code.length > 20) throw new HttpError(400, 'Code invalide');
      const keys = [`join:dev:${req.deviceId}`, ...(viaTunnel(req.ip) ? [] : [`join:ip:${req.ip}`])];
      if (keys.some((k) => activateLimiter.blocked(k))) throw new HttpError(429, "Trop d'essais, réessayez plus tard");
      try { return svc.joinWithCode(req.deviceId!, code); }
      catch (e) { if (e instanceof HttpError && e.status === 400) keys.forEach((k) => activateLimiter.fail(k)); throw e; }
    });
    m.post('/mobile/devices/remove', async (req) => {
      const { ref } = (req.body ?? {}) as { ref?: string };
      if (typeof ref !== 'string' || !/^[0-9a-f]{10}$/.test(ref)) throw new HttpError(400, 'ref invalide');
      svc.removeDevice(req.deviceId!, ref); return { ok: true };
    });
    m.post('/mobile/devices/leave', async (req) => { svc.removeDevice(req.deviceId!); return { ok: true }; });
    m.post('/mobile/trial', async (req) => svc.trial(req.deviceId!, cfg.trialGb, cfg.trialHours, req.ip, viaTunnel(req.ip)));
    m.post('/mobile/vpn/traffic', async (req) => {
      const { upBytes, downBytes } = (req.body ?? {}) as Record<string, unknown>;
      if (typeof upBytes !== 'number' || typeof downBytes !== 'number') throw new HttpError(400, 'Volumes invalides');
      svc.reportTraffic(req.deviceId!, upBytes, downBytes);
      return { ok: true };
    });

  });

  // ----- Serveur VPN (clé INTERNAL_KEY) -----
  app.register(async (i) => {
    i.addHook('onRequest', async (req) => { if (!safeEq(bearer(req.headers.authorization), cfg.internalKey)) throw new HttpError(401, 'Non autorisé'); });
    i.get('/singbox-users', async () => ({ users: svc.singboxUsers() }));
    i.post('/usage', async (req) => {
      const { usage, system } = (req.body ?? {}) as { usage?: { name: string; bytes: number; up?: number; down?: number }[]; system?: Record<string, unknown> };
      if (system && typeof system === 'object') svc.setSystem(system);
      if (!Array.isArray(usage) || usage.length > 5000) throw new HttpError(400, 'usage invalide');
      return { updated: svc.applyUsage(usage.filter((u) => u && typeof u.name === 'string' && typeof u.bytes === 'number')) };
    });
  }, { prefix: '/internal' });

  // ----- Revendeurs (clé rk_…) -----
  app.register(async (r) => {
    r.decorateRequest('reseller', undefined as any);
    r.addHook('onRequest', async (req) => {
      const rs = svc.resellerByKey(bearer(req.headers.authorization));
      if (!rs) throw new HttpError(401, 'Non autorisé');
      (req as any).reseller = rs;
    });
    r.get('/plans', async () => ({ plans: svc.listPlans() }));
    r.post('/tokens', async (req) => {
      const { count = 1, planId } = (req.body ?? {}) as { count?: number; planId?: string };
      if (!Number.isInteger(count) || count < 1 || count > 100) throw new HttpError(400, 'count: 1 à 100');
      const plan = svc.listPlans().find((p) => p.id === planId);
      if (!plan) throw new HttpError(404, 'Forfait introuvable');
      const codes = svc.createTokens(count, plan.bytes / 1024 ** 3, plan.days, `revendeur:${(req as any).reseller.name}`, (req as any).reseller.id, plan.max_devices);
      svc.audit(`revendeur:${(req as any).reseller.name}`, 'tokens.create', plan.id, `${count} jeton(s)`);
      return { codes };
    });
    r.get('/tokens', async (req) => ({ tokens: svc.listTokens({ resellerId: (req as any).reseller.id }) }));
  }, { prefix: '/reseller' });

  // ----- Administration (clé ADMIN_KEY) -----
  app.register(async (admin) => {
    admin.addHook('onRequest', async (req) => { if (!safeEq(bearer(req.headers.authorization), cfg.adminKey)) throw new HttpError(401, 'Non autorisé'); });

    admin.post('/tokens', async (req) => {
      const { count = 1, gb, days, note, devices = 1 } = (req.body ?? {}) as { count?: number; gb?: number; days?: number; note?: string; devices?: number };
      if (!Number.isInteger(count) || count < 1 || count > 500) throw new HttpError(400, 'count: 1 à 500');
      if (typeof gb !== 'number' || gb < 0 || gb > 10_000) throw new HttpError(400, 'gb invalide (0 = illimité)');
      if (!Number.isInteger(days) || days! < 1 || days! > 3650) throw new HttpError(400, 'days: 1 à 3650');
      const codes = svc.createTokens(count, gb, days!, typeof note === 'string' ? note.slice(0, 200) : undefined, undefined, devices);
      svc.audit('admin', 'tokens.create', undefined, `${count} × ${gb > 0 ? gb + ' Go' : 'illimité'} · ${days} j · ${devices} appareil(s)${typeof note === 'string' && note ? ' · ' + note.slice(0, 60) : ''}`);
      return { codes };
    });
    admin.get('/tokens', async (req) => ({ tokens: svc.listTokens({ status: (req.query as { status?: string }).status || undefined }) }));
    admin.post('/tokens/revoke', async (req) => {
      const { code } = (req.body ?? {}) as { code?: string };
      if (typeof code !== 'string') throw new HttpError(400, 'code requis');
      if (!svc.revokeToken(code)) throw new HttpError(404, 'Jeton introuvable ou déjà utilisé');
      svc.audit('admin', 'tokens.revoke', '…' + code.slice(-4));
      return { ok: true };
    });
    admin.get('/dashboard', async () => svc.dashboard());
    admin.get('/devices', async (req) => {
      const q = req.query as { filter?: string; q?: string; limit?: string; offset?: string };
      const filter = ['all', 'online', 'active', 'expired', 'exhausted', 'blocked', 'trial', 'none'].includes(q.filter ?? '') ? q.filter! : 'all';
      return svc.listDevicesAdmin(filter, String(q.q ?? '').slice(0, 64), Math.min(Number(q.limit) || 50, 200), Math.max(Number(q.offset) || 0, 0));
    });
    admin.post('/devices/extend', async (req) => {
      const { id, days } = (req.body ?? {}) as { id?: string; days?: number };
      if (typeof id !== 'string' || typeof days !== 'number') throw new HttpError(400, 'id et days requis');
      const r = svc.extendDevice(id.trim(), days); svc.audit('admin', 'device.extend', id, `+${days} j`); return r;
    });
    admin.post('/devices/reset-quota', async (req) => {
      const { id } = (req.body ?? {}) as { id?: string };
      if (typeof id !== 'string') throw new HttpError(400, 'id requis');
      svc.resetQuota(id.trim()); svc.audit('admin', 'device.reset-quota', id); return { ok: true };
    });
    admin.post('/devices/block', async (req) => {
      const { id, blocked } = (req.body ?? {}) as { id?: string; blocked?: boolean };
      if (typeof id !== 'string' || typeof blocked !== 'boolean') throw new HttpError(400, 'id et blocked requis');
      if (!svc.setBlocked(id, blocked)) throw new HttpError(404, 'Appareil introuvable');
      svc.audit('admin', blocked ? 'device.block' : 'device.unblock', id);
      return { ok: true };
    });
    // Vente manuelle (WhatsApp) : crédite directement l'appareil, sans jeton.
    admin.post('/devices/credit', async (req) => {
      const { id, planId, note } = (req.body ?? {}) as { id?: string; planId?: string; note?: string };
      if (typeof id !== 'string' || typeof planId !== 'string') throw new HttpError(400, 'id et planId requis');
      const r = svc.creditDevice(id.trim(), planId, typeof note === 'string' ? note.slice(0, 200) : undefined);
      svc.audit('admin', 'device.credit', id, `${planId} · ${r.ref}`);
      return { ok: true, ref: r.ref, plan: r.plan };
    });
    admin.get('/servers', async () => ({ servers: svc.listServers(true) }));
    admin.post('/servers', async (req) => {
      const s = (req.body ?? {}) as any;
      if (typeof s.id !== 'string' || !/^[a-z0-9-]{2,40}$/.test(s.id) || typeof s.name !== 'string' || typeof s.host !== 'string' || !Number.isInteger(s.port) || s.port < 1 || s.port > 65535) throw new HttpError(400, 'serveur invalide');
      svc.upsertServer(s); svc.audit('admin', 'server.upsert', s.id, `${s.protocol} ${s.host}:${s.port}`); return { ok: true };
    });
    admin.delete('/servers/:id', async (req) => { if (!svc.deleteServer((req.params as any).id)) throw new HttpError(404, 'Introuvable'); svc.audit('admin', 'server.delete', (req.params as any).id); return { ok: true }; });
    admin.get('/network', async () => ({ ...svc.getNetwork(), discret: svc.getDiscretSsh() }));
    // Coller un fichier .npvt : l'hôte CDN, le port, le chemin, le payload et le compte partagé sont remplis automatiquement.
    admin.post('/discret/npvt', async (req) => {
      const text = ((req.body ?? {}) as { npvt?: unknown }).npvt;
      const cfg = Service.parseNpvt(typeof text === 'string' ? text : '');
      svc.setDiscretSsh(cfg);
      svc.audit('admin', 'discret.npvt', cfg.host, `compte ${cfg.username} · ${cfg.frontHost}`);
      return { ok: true, discret: svc.getDiscretSsh() };
    });
    // Modifier/compléter la config Discret à la main (sans .npvt).
    admin.post('/discret', async (req) => {
      const b = (req.body ?? {}) as Record<string, unknown>;
      const cur = svc.getDiscretSsh();
      const str = (v: unknown, d: string) => (typeof v === 'string' && v.trim() ? v.trim() : d);
      svc.setDiscretSsh({
        host: str(b.host, cur?.host ?? ''), port: Number(b.port ?? cur?.port ?? 80), path: str(b.path, cur?.path ?? '/ssh-ws'),
        payload: typeof b.payload === 'string' ? b.payload : (cur?.payload ?? ''), frontHost: str(b.frontHost, cur?.frontHost ?? ''),
        username: str(b.username, cur?.username ?? ''), password: str(b.password, ''), name: str(b.name, cur?.name ?? 'Discret (CDN)'),
      });
      svc.audit('admin', 'discret.update');
      return { ok: true, discret: svc.getDiscretSsh() };
    });
    admin.post('/network', async (req) => {
      const b = (req.body ?? {}) as { cdnFirst?: unknown; operators?: unknown; discret?: any };
      const n = svc.setNetwork(b);
      svc.audit('admin', 'network.update', undefined, `${n.operators.length} opérateur(s) · Discret en premier : ${n.cdnFirst ? 'oui' : 'non'}`);
      return { ok: true, ...n };
    });
    admin.get('/plans', async () => ({ plans: svc.listPlans(true) }));
    admin.post('/plans', async (req) => {
      const p = (req.body ?? {}) as any;
      if (typeof p.id !== 'string' || typeof p.name !== 'string' || typeof p.gb !== 'number' || p.gb < 0 || !Number.isInteger(p.days) || p.days < 1 || !Number.isInteger(p.price) || p.price < 0) throw new HttpError(400, 'forfait invalide');
      svc.upsertPlan({ ...p, maxDevices: p.devices ?? p.maxDevices }); svc.audit('admin', 'plan.upsert', p.id, `${p.gb > 0 ? p.gb + ' Go' : 'illimité'} · ${p.days} j · ${p.price}${p.active === false ? ' · désactivé' : ''}`); return { ok: true };
    });
    admin.post('/resellers', async (req) => {
      const { name } = (req.body ?? {}) as { name?: string };
      if (typeof name !== 'string' || !name.trim()) throw new HttpError(400, 'name requis');
      const r = svc.createReseller(name.trim().slice(0, 80)); // la clé n'est affichée qu'une fois
      svc.audit('admin', 'reseller.create', name.trim().slice(0, 80)); return r;
    });
    admin.get('/resellers', async () => ({ resellers: svc.listResellers() }));
    admin.post('/resellers/active', async (req) => {
      const { id, active } = (req.body ?? {}) as { id?: number; active?: boolean };
      if (!Number.isInteger(id) || typeof active !== 'boolean') throw new HttpError(400, 'id et active requis');
      if (!svc.setResellerActive(id!, active)) throw new HttpError(404, 'Revendeur introuvable');
      svc.audit('admin', active ? 'reseller.enable' : 'reseller.disable', String(id)); return { ok: true };
    });
    admin.get('/audit', async (req) => {
      const q = req.query as { limit?: string; before?: string };
      return { entries: svc.listAudit(Number(q.limit) || 100, q.before ? Number(q.before) : undefined) };
    });
    admin.get('/backup', async (req, reply) => {
      svc.audit('admin', 'backup.export');
      reply.header('content-disposition', 'attachment; filename="krypton-backup.json"'); return svc.backup();
    });
    admin.post('/restore', { bodyLimit: 50 * 1024 * 1024 }, async (req) => {
      const { confirm, data } = (req.body ?? {}) as { confirm?: string; data?: unknown };
      if (confirm !== 'RESTAURER') throw new HttpError(400, 'confirmation requise : "RESTAURER"');
      const counts = svc.restore(data); svc.audit('admin', 'backup.restore', undefined, JSON.stringify(counts)); return { ok: true, counts };
    });
    admin.get('/stats', async () => svc.stats());
  }, { prefix: '/admin' });

  return app;
}
