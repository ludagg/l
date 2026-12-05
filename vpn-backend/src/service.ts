import { createHash, randomBytes, randomInt, randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';

const GB = 1024 ** 3;
const DAY = 86_400_000;
// Alphabet sans caractères ambigus (0/O, 1/I/L)
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export interface Plan { active: boolean; totalBytes: number; usedBytes: number; expiresAt: string | null }
export interface ServerRow { id: string; name: string; protocol: 'vless-reality' | 'dnstt'; host: string; port: number; params: Record<string, string>; weight: number; active: number }
export interface PlanOffer { id: string; name: string; bytes: number; days: number; price: number; currency: string }

export class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export const normalizeCode = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, '');
export const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');
export const hashCode = (code: string) => sha256(normalizeCode(code));
export const isDeviceId = (s: unknown): s is string => typeof s === 'string' && /^[A-Za-z0-9_-]{8,64}$/.test(s);

export function generateCode(): string {
  const part = () => Array.from({ length: 4 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');
  return `${part()}-${part()}-${part()}`; // ~59 bits d'entropie
}

interface DeviceRow { id: string; total_bytes: number; used_bytes: number; expires_at: number | null; trial_used: number; secret: string | null; blocked: number }

export class Service {
  constructor(private db: DatabaseSync, private now: () => number = Date.now) {}

  private tx<T>(fn: () => T): T {
    this.db.exec('BEGIN IMMEDIATE');
    try { const r = fn(); this.db.exec('COMMIT'); return r; }
    catch (e) { this.db.exec('ROLLBACK'); throw e; }
  }

  // ---------- limitation d'abus ----------
  private hits(kind: string, key: string, windowMs: number): number {
    return (this.db.prepare('SELECT COUNT(*) n FROM events WHERE kind=? AND key=? AND at>?').get(kind, key, this.now() - windowMs) as { n: number }).n;
  }
  private record(kind: string, key: string) {
    this.db.prepare('INSERT INTO events (kind,key,at) VALUES (?,?,?)').run(kind, key, this.now());
    this.db.prepare('DELETE FROM events WHERE at < ?').run(this.now() - 7 * DAY);
  }

  // ---------- appareils ----------
  getDevice(id: string): DeviceRow | undefined {
    return this.db.prepare('SELECT * FROM devices WHERE id = ?').get(id) as unknown as DeviceRow | undefined;
  }
  private mustDevice(id: string): DeviceRow {
    const d = this.getDevice(id);
    if (!d) throw new HttpError(404, 'Appareil inconnu');
    if (d.blocked) throw new HttpError(403, 'Appareil bloqué');
    return d;
  }

  /** Premier enregistrement : émet le secret de signature (retourné une seule fois). */
  register(deviceId: string, ip: string): { secret: string } {
    if (this.getDevice(deviceId)) throw new HttpError(409, 'Appareil déjà enregistré');
    if (this.hits('register', ip, 3_600_000) >= 20) throw new HttpError(429, 'Trop d\'inscriptions depuis cette adresse');
    const secret = randomBytes(32).toString('hex');
    this.db.prepare('INSERT INTO devices (id, created_at, secret) VALUES (?,?,?)').run(deviceId, this.now(), secret);
    this.record('register', ip);
    return { secret };
  }

  private toPlan(d: Pick<DeviceRow, 'total_bytes' | 'used_bytes' | 'expires_at'>): Plan {
    const live = d.expires_at !== null && d.expires_at > this.now() && d.used_bytes < d.total_bytes;
    return {
      active: live,
      totalBytes: d.total_bytes,
      usedBytes: Math.min(d.used_bytes, d.total_bytes),
      expiresAt: d.expires_at ? new Date(d.expires_at).toISOString() : null,
    };
  }

  accessState(deviceId: string): Plan { return this.toPlan(this.mustDevice(deviceId)); }

  private grant(dev: DeviceRow, bytes: number, durationMs: number): Plan {
    const now = this.now();
    const alive = dev.expires_at !== null && dev.expires_at > now && dev.used_bytes < dev.total_bytes;
    // Forfait encore actif : on cumule. Sinon on repart de zéro.
    const total = (alive ? dev.total_bytes - dev.used_bytes : 0) + bytes;
    const expires = (alive ? dev.expires_at! : now) + durationMs;
    this.db.prepare('UPDATE devices SET total_bytes=?, used_bytes=0, expires_at=? WHERE id=?').run(total, expires, dev.id);
    return this.toPlan({ total_bytes: total, used_bytes: 0, expires_at: expires });
  }

  // ---------- jetons ----------
  createTokens(count: number, gb: number, days: number, note?: string, resellerId?: number): string[] {
    const bytes = Math.round(gb * GB);
    const codes: string[] = [];
    this.tx(() => {
      const ins = this.db.prepare('INSERT INTO tokens (hash, hint, bytes, days, note, created_at, reseller_id) VALUES (?,?,?,?,?,?,?)');
      for (let i = 0; i < count; i++) {
        const code = generateCode();
        ins.run(hashCode(code), code.slice(-4), bytes, days, note ?? null, this.now(), resellerId ?? null);
        codes.push(code);
      }
    });
    return codes;
  }

  activate(deviceId: string, code: string): Plan {
    return this.tx(() => {
      const dev = this.mustDevice(deviceId);
      const claimed = this.db.prepare(
        "UPDATE tokens SET status='used', device_id=?, redeemed_at=? WHERE hash=? AND status='unused' RETURNING bytes, days",
      ).get(deviceId, this.now(), hashCode(code)) as { bytes: number; days: number } | undefined;
      if (!claimed) throw new HttpError(400, 'Jeton invalide ou déjà utilisé');
      return this.grant(dev, claimed.bytes, claimed.days * DAY);
    });
  }

  trial(deviceId: string, gb: number, hours: number, ip: string): Plan {
    if (gb <= 0 || hours <= 0) throw new HttpError(404, 'Essai indisponible');
    return this.tx(() => {
      const dev = this.mustDevice(deviceId);
      if (dev.trial_used) throw new HttpError(409, 'Essai déjà utilisé');
      if (this.hits('trial', ip, DAY) >= 3) throw new HttpError(429, 'Essai indisponible depuis cette adresse');
      this.db.prepare('UPDATE devices SET trial_used = 1 WHERE id = ?').run(deviceId);
      this.record('trial', ip);
      return this.grant(dev, Math.round(gb * GB), hours * 3_600_000);
    });
  }

  /** Trafic déclaré par le client : indicatif. Le décompte fiable passe par applyUsage. */
  reportTraffic(deviceId: string, upBytes: number, downBytes: number): void {
    const delta = upBytes + downBytes;
    if (!Number.isFinite(delta) || delta < 0 || delta > 20 * GB) throw new HttpError(400, 'Volume invalide');
    this.mustDevice(deviceId);
    // Le client ne peut qu'afficher : on n'écrit PAS used_bytes pour ne pas doubler le décompte serveur.
  }

  // ---------- catalogue ----------
  listPlans(): PlanOffer[] {
    return this.db.prepare('SELECT id,name,bytes,days,price,currency FROM plans WHERE active=1 ORDER BY price').all() as unknown as PlanOffer[];
  }
  upsertPlan(p: { id: string; name: string; gb: number; days: number; price: number; currency?: string; active?: boolean }) {
    this.db.prepare(`INSERT INTO plans (id,name,bytes,days,price,currency,active) VALUES (?,?,?,?,?,?,?)
      ON CONFLICT(id) DO UPDATE SET name=excluded.name, bytes=excluded.bytes, days=excluded.days, price=excluded.price, currency=excluded.currency, active=excluded.active`)
      .run(p.id, p.name, Math.round(p.gb * GB), p.days, p.price, p.currency ?? 'XAF', p.active === false ? 0 : 1);
  }

  // ---------- serveurs ----------
  private mapServer(r: any): ServerRow { return { ...r, params: JSON.parse(r.params) }; }
  listServers(all = false): ServerRow[] {
    const rows = this.db.prepare(`SELECT * FROM servers ${all ? '' : 'WHERE active=1'} ORDER BY weight DESC, name`).all();
    return rows.map((r) => this.mapServer(r));
  }
  upsertServer(s: { id: string; name: string; protocol: string; host: string; port: number; params?: Record<string, string>; weight?: number; active?: boolean }) {
    if (s.protocol !== 'vless-reality' && s.protocol !== 'dnstt') throw new HttpError(400, 'protocole invalide');
    this.db.prepare(`INSERT INTO servers (id,name,protocol,host,port,params,weight,active) VALUES (?,?,?,?,?,?,?,?)
      ON CONFLICT(id) DO UPDATE SET name=excluded.name, protocol=excluded.protocol, host=excluded.host, port=excluded.port, params=excluded.params, weight=excluded.weight, active=excluded.active`)
      .run(s.id, s.name, s.protocol, s.host, s.port, JSON.stringify(s.params ?? {}), s.weight ?? 1, s.active === false ? 0 : 1);
  }
  deleteServer(id: string): boolean { return this.db.prepare('DELETE FROM servers WHERE id=?').run(id).changes > 0; }

  /** Identifiants de tunnel de l'appareil ; refusé si le forfait n'est pas actif. */
  connectConfig(deviceId: string, serverId: string) {
    const dev = this.mustDevice(deviceId);
    if (!this.toPlan(dev).active) throw new HttpError(402, 'Aucun forfait actif');
    const server = this.listServers().find((s) => s.id === serverId);
    if (!server) throw new HttpError(404, 'Serveur introuvable');
    let c = this.db.prepare('SELECT name, uuid, password FROM device_creds WHERE device_id=?').get(deviceId) as { name: string; uuid: string; password: string } | undefined;
    if (!c) {
      c = { name: 'd' + randomBytes(5).toString('hex'), uuid: randomUUID(), password: randomBytes(18).toString('base64url') };
      this.db.prepare('INSERT INTO device_creds (device_id,name,uuid,password) VALUES (?,?,?,?)').run(deviceId, c.name, c.uuid, c.password);
    }
    return { server, credentials: c };
  }

  // ---------- intégration serveur VPN (clé interne) ----------
  /** Utilisateurs autorisés : appareils avec forfait actif ayant déjà demandé une config. */
  singboxUsers() {
    return this.db.prepare(`SELECT c.name, c.uuid, c.password FROM device_creds c JOIN devices d ON d.id=c.device_id
      WHERE d.blocked=0 AND d.expires_at > ? AND d.used_bytes < d.total_bytes ORDER BY c.name`).all(this.now()) as { name: string; uuid: string; password: string }[];
  }
  /** Consommation mesurée côté serveur : deltas en octets par utilisateur. */
  applyUsage(usage: { name: string; bytes: number }[]): number {
    let n = 0;
    this.tx(() => {
      const upd = this.db.prepare(`UPDATE devices SET used_bytes = MIN(used_bytes + ?, total_bytes)
        WHERE id = (SELECT device_id FROM device_creds WHERE name = ?)`);
      for (const u of usage) {
        if (!Number.isFinite(u.bytes) || u.bytes < 0 || u.bytes > 1000 * GB) continue;
        n += Number(upd.run(Math.round(u.bytes), u.name).changes);
      }
    });
    return n;
  }

  // ---------- paiements ----------
  createPayment(deviceId: string, planId: string): { ref: string; amount: number; currency: string } {
    this.mustDevice(deviceId);
    const plan = this.db.prepare('SELECT * FROM plans WHERE id=? AND active=1').get(planId) as any;
    if (!plan) throw new HttpError(404, 'Forfait introuvable');
    const ref = 'PAY-' + randomBytes(9).toString('base64url');
    this.db.prepare('INSERT INTO payments (ref,device_id,plan_id,amount,created_at) VALUES (?,?,?,?,?)').run(ref, deviceId, planId, plan.price, this.now());
    return { ref, amount: plan.price, currency: plan.currency };
  }
  paymentStatus(ref: string, deviceId: string) {
    const p = this.db.prepare('SELECT ref,status,amount,plan_id FROM payments WHERE ref=? AND device_id=?').get(ref, deviceId);
    if (!p) throw new HttpError(404, 'Paiement introuvable');
    return p;
  }
  /** Idempotent : un même événement rejoué ne crédite qu'une fois. */
  settlePayment(ref: string, success: boolean, amount?: number): { credited: boolean } {
    return this.tx(() => {
      const p = this.db.prepare('SELECT * FROM payments WHERE ref=?').get(ref) as any;
      if (!p) throw new HttpError(404, 'Paiement introuvable');
      if (p.status !== 'pending') return { credited: false };
      if (!success) { this.db.prepare("UPDATE payments SET status='failed' WHERE ref=?").run(ref); return { credited: false }; }
      if (amount !== undefined && amount < p.amount) throw new HttpError(400, 'Montant insuffisant');
      const plan = this.db.prepare('SELECT * FROM plans WHERE id=?').get(p.plan_id) as any;
      this.db.prepare("UPDATE payments SET status='paid', paid_at=? WHERE ref=?").run(this.now(), ref);
      this.grant(this.mustDevice(p.device_id), plan.bytes, plan.days * DAY);
      return { credited: true };
    });
  }

  // ---------- revendeurs ----------
  createReseller(name: string): { id: number; apiKey: string } {
    const apiKey = 'rk_' + randomBytes(24).toString('base64url');
    const r = this.db.prepare('INSERT INTO resellers (name,key_hash,created_at) VALUES (?,?,?)').run(name, sha256(apiKey), this.now());
    return { id: Number(r.lastInsertRowid), apiKey };
  }
  resellerByKey(key: string): { id: number; name: string } | undefined {
    return this.db.prepare('SELECT id,name FROM resellers WHERE key_hash=? AND active=1').get(sha256(key)) as any;
  }

  // ---------- administration ----------
  listTokens(opts: { status?: string; resellerId?: number } = {}) {
    const where: string[] = []; const args: (string | number)[] = [];
    if (opts.status) { where.push('status=?'); args.push(opts.status); }
    if (opts.resellerId !== undefined) { where.push('reseller_id=?'); args.push(opts.resellerId); }
    return this.db.prepare(`SELECT hint, bytes, days, note, status, device_id, reseller_id, created_at, redeemed_at FROM tokens
      ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY created_at DESC LIMIT 500`).all(...args);
  }
  revokeToken(code: string): boolean {
    return this.db.prepare("UPDATE tokens SET status='revoked' WHERE hash=? AND status='unused'").run(hashCode(code)).changes > 0;
  }
  listDevices() {
    return this.db.prepare('SELECT id, created_at, total_bytes, used_bytes, expires_at, trial_used, blocked FROM devices ORDER BY created_at DESC LIMIT 500').all();
  }
  setBlocked(id: string, blocked: boolean): boolean {
    return this.db.prepare('UPDATE devices SET blocked=? WHERE id=?').run(blocked ? 1 : 0, id).changes > 0;
  }
  stats() {
    const one = (sql: string, ...a: number[]) => (this.db.prepare(sql).get(...a) as { n: number }).n;
    const now = this.now();
    return {
      devices: one('SELECT COUNT(*) n FROM devices'),
      activeDevices: one('SELECT COUNT(*) n FROM devices WHERE expires_at > ? AND used_bytes < total_bytes', now),
      tokensUnused: one("SELECT COUNT(*) n FROM tokens WHERE status='unused'"),
      tokensUsed: one("SELECT COUNT(*) n FROM tokens WHERE status='used'"),
      revenue: one("SELECT COALESCE(SUM(amount),0) n FROM payments WHERE status='paid'"),
    };
  }
}
