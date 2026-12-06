import { createHash, randomBytes, randomInt, randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';

const GB = 1024 ** 3;
/** Forfaits par durée : octets « illimités » (au-dessus de tout usage réel, sous MAX_SAFE_INTEGER). Seule l'échéance compte. */
export const UNLIMITED = 1e15;
const DAY = 86_400_000;
// Alphabet sans caractères ambigus (0/O, 1/I/L)
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export interface Plan {
  active: boolean; unlimited: boolean; totalBytes: number; usedBytes: number; expiresAt: string | null;
  /** Appareils rattachés au forfait (propriétaire inclus) / maximum autorisé ; rôle de CET appareil. */
  devices: { used: number; max: number }; role: 'owner' | 'member';
}
export interface ServerRow { id: string; name: string; protocol: 'vless-reality' | 'vless-ws' | 'dnstt' | 'ssh-ws'; host: string; port: number; params: Record<string, string>; weight: number; active: number }
export interface PlanOffer { id: string; name: string; bytes: number; days: number; price: number; currency: string; max_devices: number }

export class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export const normalizeCode = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, '');
export const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');
export const hashCode = (code: string) => sha256(normalizeCode(code));
export const isDeviceId = (s: unknown): s is string => typeof s === 'string' && /^[A-Za-z0-9_-]{8,64}$/.test(s);

/** Code d'appairage court (8 caractères, valable 15 minutes, un seul usage). */
export function generateLinkCode(): string {
  const part = () => Array.from({ length: 4 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');
  return `${part()}-${part()}`;
}
const LINK_TTL = 15 * 60_000;
export const MAX_DEVICES_LIMIT = 10;

export function generateCode(): string {
  const part = () => Array.from({ length: 4 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');
  return `${part()}-${part()}-${part()}`; // ~59 bits d'entropie
}

interface DeviceRow { id: string; total_bytes: number; used_bytes: number; expires_at: number | null; created_at: number; trial_used: number; secret: string | null; blocked: number; owner_id: string | null; max_devices: number; joined_at: number | null }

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
  register(deviceId: string, ip: string, tunneled = false): { secret: string } {
    if (this.getDevice(deviceId)) throw new HttpError(409, 'Appareil déjà enregistré');
    // Via le tunnel, l'IP est celle de nos serveurs : plafond global plus large plutôt qu'une limite par IP.
    const key = tunneled ? 'tunnel' : ip;
    if (this.hits('register', key, 3_600_000) >= (tunneled ? 120 : 20)) throw new HttpError(429, 'Trop d\'inscriptions depuis cette adresse');
    const secret = randomBytes(32).toString('hex');
    this.db.prepare('INSERT INTO devices (id, created_at, secret) VALUES (?,?,?)').run(deviceId, this.now(), secret);
    this.record('register', key);
    return { secret };
  }

  /** Ligne qui porte le forfait : l'appareil lui-même, ou son propriétaire s'il est rattaché. */
  private account(dev: DeviceRow): DeviceRow {
    if (!dev.owner_id) return dev;
    return this.getDevice(dev.owner_id) ?? dev;
  }
  private memberCount(ownerId: string): number {
    return (this.db.prepare('SELECT COUNT(*) n FROM devices WHERE owner_id=?').get(ownerId) as { n: number }).n + 1;
  }
  private isLive(d: Pick<DeviceRow, 'total_bytes' | 'used_bytes' | 'expires_at'>) {
    return d.expires_at !== null && d.expires_at > this.now() && d.used_bytes < d.total_bytes;
  }

  private toPlan(dev: DeviceRow): Plan {
    const d = this.account(dev);
    return {
      active: this.isLive(d) && !d.blocked,
      unlimited: d.total_bytes >= UNLIMITED,
      totalBytes: d.total_bytes,
      usedBytes: Math.min(d.used_bytes, d.total_bytes),
      expiresAt: d.expires_at ? new Date(d.expires_at).toISOString() : null,
      devices: { used: this.memberCount(d.id), max: d.max_devices },
      role: dev.owner_id ? 'member' : 'owner',
    };
  }

  accessState(deviceId: string): Plan { return this.toPlan(this.mustDevice(deviceId)); }

  private grant(dev: DeviceRow, bytes: number, durationMs: number, maxDevices = 1): Plan {
    if (dev.owner_id) throw new HttpError(409, 'Cet appareil est rattaché au forfait d\'un autre appareil : quittez-le d\'abord');
    const now = this.now();
    const alive = this.isLive(dev);
    // bytes <= 0 : forfait par durée (illimité). Sinon forfait en octets, cumulé s'il est encore actif.
    const total = bytes <= 0 ? UNLIMITED : (alive ? dev.total_bytes - dev.used_bytes : 0) + bytes;
    const expires = (alive ? dev.expires_at! : now) + durationMs;
    const max = Math.max(dev.max_devices, Math.min(maxDevices, MAX_DEVICES_LIMIT));
    this.db.prepare('UPDATE devices SET total_bytes=?, used_bytes=0, expires_at=?, max_devices=? WHERE id=?').run(total, expires, max, dev.id);
    return this.toPlan(this.getDevice(dev.id)!);
  }

  // ---------- appareils d'un forfait ----------
  private ref(ownerId: string, deviceId: string) { return sha256(`${ownerId}:${deviceId}`).slice(0, 10); }

  /** Appareils rattachés au même forfait (le propriétaire en premier). `ref` est opaque : jamais l'identifiant réel. */
  listAccountDevices(deviceId: string) {
    const dev = this.mustDevice(deviceId); const owner = this.account(dev);
    const rows = this.db.prepare('SELECT id, joined_at, created_at FROM devices WHERE owner_id=? ORDER BY joined_at').all(owner.id) as { id: string; joined_at: number | null; created_at: number }[];
    const all = [{ id: owner.id, since: owner.created_at, owner: true }, ...rows.map((r) => ({ id: r.id, since: r.joined_at ?? r.created_at, owner: false }))];
    return { devices: all.map((d) => ({ ref: this.ref(owner.id, d.id), owner: d.owner, you: d.id === deviceId, since: new Date(d.since).toISOString() })),
      used: all.length, max: owner.max_devices, canManage: !dev.owner_id };
  }

  /** Le propriétaire crée un code à saisir sur l'autre appareil. Refusé si la limite est déjà atteinte. */
  createLinkCode(deviceId: string): { code: string; expiresAt: string } {
    return this.tx(() => {
      const dev = this.mustDevice(deviceId);
      if (dev.owner_id) throw new HttpError(403, 'Seul l\'appareil propriétaire du forfait peut ajouter des appareils');
      if (!this.isLive(dev)) throw new HttpError(402, 'Aucun forfait actif');
      if (this.memberCount(dev.id) >= dev.max_devices) throw new HttpError(409, `Limite atteinte : ${dev.max_devices} appareil(s) pour ce forfait`);
      this.db.prepare('DELETE FROM links WHERE owner_id=? AND used_by IS NULL').run(dev.id);   // un seul code en attente
      const code = generateLinkCode(); const exp = this.now() + LINK_TTL;
      this.db.prepare('INSERT INTO links (hash, owner_id, expires_at) VALUES (?,?,?)').run(hashCode(code), dev.id, exp);
      return { code, expiresAt: new Date(exp).toISOString() };
    });
  }

  /** Rattache cet appareil au forfait de celui qui a créé le code. */
  joinWithCode(deviceId: string, code: string): Plan {
    return this.tx(() => {
      const dev = this.mustDevice(deviceId);
      if (dev.owner_id) throw new HttpError(409, 'Cet appareil est déjà rattaché à un forfait');
      if (this.isLive(dev)) throw new HttpError(409, 'Cet appareil a déjà un forfait actif : il ne peut pas en rejoindre un autre');
      const link = this.db.prepare('SELECT owner_id FROM links WHERE hash=? AND used_by IS NULL AND expires_at>?').get(hashCode(code), this.now()) as { owner_id: string } | undefined;
      if (!link) throw new HttpError(400, 'Code invalide ou expiré');
      const owner = this.getDevice(link.owner_id);
      if (!owner || owner.owner_id || !this.isLive(owner)) throw new HttpError(402, 'Le forfait de ce code n\'est plus actif');
      if (this.memberCount(owner.id) >= owner.max_devices) throw new HttpError(409, `Limite atteinte : ${owner.max_devices} appareil(s) pour ce forfait`);
      this.db.prepare('UPDATE links SET used_by=? WHERE hash=?').run(deviceId, hashCode(code));
      this.db.prepare('UPDATE devices SET owner_id=?, joined_at=?, total_bytes=0, used_bytes=0, expires_at=NULL WHERE id=?').run(owner.id, this.now(), deviceId);
      return this.toPlan(this.getDevice(deviceId)!);
    });
  }

  /** Un appareil quitte le forfait (lui-même), ou le propriétaire en retire un (par `ref`). Le tunnel est coupé à la prochaine synchro. */
  removeDevice(callerId: string, ref?: string): void {
    this.tx(() => {
      const caller = this.mustDevice(callerId);
      let targetId = callerId;
      if (ref) {
        if (caller.owner_id) throw new HttpError(403, 'Seul le propriétaire peut retirer un appareil');
        const rows = this.db.prepare('SELECT id FROM devices WHERE owner_id=?').all(caller.id) as { id: string }[];
        const hit = rows.find((r) => this.ref(caller.id, r.id) === ref);
        if (!hit) throw new HttpError(404, 'Appareil introuvable');
        targetId = hit.id;
      } else if (!caller.owner_id) throw new HttpError(409, 'Le propriétaire ne peut pas quitter son propre forfait');
      this.db.prepare('UPDATE devices SET owner_id=NULL, joined_at=NULL WHERE id=?').run(targetId);
    });
  }

  // ---------- jetons ----------
  createTokens(count: number, gb: number, days: number, note?: string, resellerId?: number, maxDevices = 1): string[] {
    if (!Number.isInteger(maxDevices) || maxDevices < 1 || maxDevices > MAX_DEVICES_LIMIT) throw new HttpError(400, `appareils : 1 à ${MAX_DEVICES_LIMIT}`);
    const bytes = Math.round(gb * GB);
    const codes: string[] = [];
    this.tx(() => {
      const ins = this.db.prepare('INSERT INTO tokens (hash, hint, bytes, days, note, created_at, reseller_id, max_devices) VALUES (?,?,?,?,?,?,?,?)');
      for (let i = 0; i < count; i++) {
        const code = generateCode();
        ins.run(hashCode(code), code.slice(-4), bytes, days, note ?? null, this.now(), resellerId ?? null, maxDevices);
        codes.push(code);
      }
    });
    return codes;
  }

  activate(deviceId: string, code: string): Plan {
    return this.tx(() => {
      const dev = this.mustDevice(deviceId);
      const claimed = this.db.prepare(
        "UPDATE tokens SET status='used', device_id=?, redeemed_at=? WHERE hash=? AND status='unused' RETURNING bytes, days, max_devices",
      ).get(deviceId, this.now(), hashCode(code)) as { bytes: number; days: number; max_devices: number } | undefined;
      if (!claimed) throw new HttpError(400, 'Jeton invalide ou déjà utilisé');
      return this.grant(dev, claimed.bytes, claimed.days * DAY, claimed.max_devices);
    });
  }

  trial(deviceId: string, gb: number, hours: number, ip: string, tunneled = false): Plan {
    if (gb <= 0 || hours <= 0) throw new HttpError(404, 'Essai indisponible');
    return this.tx(() => {
      const dev = this.mustDevice(deviceId);
      if (dev.trial_used) throw new HttpError(409, 'Essai déjà utilisé');
      const key = tunneled ? 'tunnel' : ip;
      if (this.hits('trial', key, DAY) >= (tunneled ? 60 : 3)) throw new HttpError(429, 'Essai indisponible depuis cette adresse');
      this.db.prepare('UPDATE devices SET trial_used = 1 WHERE id = ?').run(deviceId);
      this.record('trial', key);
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
  listPlans(all = false): PlanOffer[] {
    return this.db.prepare(`SELECT id,name,bytes,days,price,currency,max_devices${all ? ',active' : ''} FROM plans ${all ? '' : 'WHERE active=1'} ORDER BY price`).all() as unknown as PlanOffer[];
  }
  upsertPlan(p: { id: string; name: string; gb: number; days: number; price: number; currency?: string; active?: boolean; maxDevices?: number }) {
    const md = p.maxDevices ?? 1;
    if (!Number.isInteger(md) || md < 1 || md > MAX_DEVICES_LIMIT) throw new HttpError(400, `appareils : 1 à ${MAX_DEVICES_LIMIT}`);
    this.db.prepare(`INSERT INTO plans (id,name,bytes,days,price,currency,active,max_devices) VALUES (?,?,?,?,?,?,?,?)
      ON CONFLICT(id) DO UPDATE SET name=excluded.name, bytes=excluded.bytes, days=excluded.days, price=excluded.price, currency=excluded.currency, active=excluded.active, max_devices=excluded.max_devices`)
      .run(p.id, p.name, Math.round(p.gb * GB), p.days, p.price, p.currency ?? 'XAF', p.active === false ? 0 : 1, md);
  }

  // ---------- serveurs ----------
  private mapServer(r: any): ServerRow { return { ...r, params: JSON.parse(r.params) }; }
  listServers(all = false): ServerRow[] {
    const rows = this.db.prepare(`SELECT * FROM servers ${all ? '' : 'WHERE active=1'} ORDER BY weight DESC, name`).all();
    return rows.map((r) => this.mapServer(r));
  }
  upsertServer(s: { id: string; name: string; protocol: string; host: string; port: number; params?: Record<string, string>; weight?: number; active?: boolean }) {
    if (!['vless-reality', 'vless-ws', 'dnstt', 'ssh-ws'].includes(s.protocol)) throw new HttpError(400, 'protocole invalide');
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
    if (server.protocol === 'ssh-ws') {
      const creds = this.discretCreds();
      if (!creds) throw new HttpError(503, 'Config Discret non définie : collez le .npvt dans la console (onglet Réseau).');
      return { server, credentials: { name: creds.username, uuid: '', password: creds.password } };
    }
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
    // Un appareil rattaché hérite du forfait (quota, durée, blocage) de son propriétaire.
    return this.db.prepare(`SELECT c.name, c.uuid, c.password FROM device_creds c JOIN devices d ON d.id=c.device_id
      JOIN devices o ON o.id = COALESCE(d.owner_id, d.id)
      WHERE d.blocked=0 AND o.blocked=0 AND o.expires_at > ? AND o.used_bytes < o.total_bytes ORDER BY c.name`).all(this.now()) as { name: string; uuid: string; password: string }[];
  }
  /** Consommation mesurée côté serveur : deltas en octets par utilisateur. */
  applyUsage(usage: { name: string; bytes: number; up?: number; down?: number }[]): number {
    let n = 0;
    const day = new Date(this.now()).toISOString().slice(0, 10);
    this.tx(() => {
      this.db.prepare("INSERT INTO meta (k,v) VALUES ('usage_at',?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").run(String(this.now()));   // battement : la collecte tourne
      const seen = this.db.prepare('UPDATE devices SET up_bytes=up_bytes+?, down_bytes=down_bytes+?, last_seen=? WHERE id=(SELECT device_id FROM device_creds WHERE name=?)');
      const daily = this.db.prepare('INSERT INTO traffic_daily (day,up,down) VALUES (?,?,?) ON CONFLICT(day) DO UPDATE SET up=up+excluded.up, down=down+excluded.down');
      // Le décompte s'ajoute au forfait du propriétaire, quel que soit l'appareil du groupe qui consomme.
      const upd = this.db.prepare(`UPDATE devices SET used_bytes = MIN(used_bytes + ?, total_bytes)
        WHERE id = (SELECT COALESCE(d.owner_id, d.id) FROM device_creds c JOIN devices d ON d.id=c.device_id WHERE c.name = ?)`);
      for (const u of usage) {
        if (!Number.isFinite(u.bytes) || u.bytes < 0 || u.bytes > 1000 * GB) continue;
        const changed = Number(upd.run(Math.round(u.bytes), u.name).changes);
        n += changed;
        if (changed && u.bytes > 0) {
          const up = Number.isFinite(u.up) && u.up! >= 0 && u.up! <= u.bytes ? Math.round(u.up!) : 0;   // sans détail, tout compte en réception
          const down = Math.round(u.bytes) - up;
          seen.run(up, down, this.now(), u.name); daily.run(day, up, down);
        }
      }
    });
    return n;
  }

  // ---------- ventes manuelles (WhatsApp) ----------
  /** Crédite directement un appareil après un paiement reçu hors application ; trace la vente pour les statistiques. */
  creditDevice(deviceId: string, planId: string, note?: string): { plan: Plan; ref: string } {
    return this.tx(() => {
      const dev = this.mustDevice(deviceId);
      const offer = this.db.prepare('SELECT * FROM plans WHERE id=?').get(planId) as any;
      if (!offer) throw new HttpError(404, 'Forfait introuvable');
      const ref = 'MAN-' + randomBytes(6).toString('base64url');
      this.db.prepare("INSERT INTO payments (ref,device_id,plan_id,amount,status,created_at,paid_at,note) VALUES (?,?,?,?, 'paid', ?, ?, ?)")
        .run(ref, deviceId, planId, offer.price, this.now(), this.now(), note ?? 'whatsapp');
      return { plan: this.grant(dev, offer.bytes, offer.days * DAY, offer.max_devices), ref };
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
    return this.db.prepare(`SELECT hint, bytes, days, note, max_devices, status, device_id, reseller_id, created_at, redeemed_at FROM tokens
      ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY created_at DESC LIMIT 500`).all(...args);
  }
  revokeToken(code: string): boolean {
    return this.db.prepare("UPDATE tokens SET status='revoked' WHERE hash=? AND status='unused'").run(hashCode(code)).changes > 0;
  }
  listDevices() {
    return this.db.prepare('SELECT id, created_at, total_bytes, used_bytes, expires_at, trial_used, blocked, owner_id, max_devices FROM devices ORDER BY created_at DESC LIMIT 500').all();
  }
  setBlocked(id: string, blocked: boolean): boolean {
    return this.db.prepare('UPDATE devices SET blocked=? WHERE id=?').run(blocked ? 1 : 0, id).changes > 0;
  }
  // ---------- journal d'audit ----------
  audit(actor: string, action: string, target?: string, detail?: string) {
    this.db.prepare('INSERT INTO audit (at,actor,action,target,detail) VALUES (?,?,?,?,?)').run(this.now(), actor.slice(0, 80), action, target?.slice(0, 120) ?? null, detail?.slice(0, 300) ?? null);
    this.db.prepare('DELETE FROM audit WHERE at < ?').run(this.now() - 180 * DAY);   // 6 mois d'historique
  }
  listAudit(limit = 100, before?: number) {
    return this.db.prepare('SELECT id, at, actor, action, target, detail FROM audit WHERE (? IS NULL OR id < ?) ORDER BY id DESC LIMIT ?').all(before ?? null, before ?? null, Math.min(Math.max(limit, 1), 500));
  }

  // ---------- appareils : liste filtrée et actions ----------
  /** Statut vu par l'administrateur, calculé sur le forfait effectif (celui du propriétaire). */
  private deviceStatus(d: DeviceRow & { last_seen: number | null }, o: DeviceRow): 'blocked' | 'online' | 'active' | 'exhausted' | 'expired' | 'trial' | 'none' {
    const now = this.now();
    if (d.blocked || o.blocked) return 'blocked';
    if (o.expires_at === null) return d.trial_used ? 'trial' : 'none';
    if (o.expires_at <= now) return 'expired';
    if (o.used_bytes >= o.total_bytes) return 'exhausted';
    return d.last_seen && d.last_seen > now - 3 * 60_000 ? 'online' : 'active';
  }
  listDevicesAdmin(filter = 'all', q = '', limit = 100, offset = 0) {
    const rows = this.db.prepare('SELECT * FROM devices ORDER BY COALESCE(last_seen, 0) DESC, created_at DESC').all() as unknown as (DeviceRow & { last_seen: number | null; up_bytes: number; down_bytes: number })[];
    const byId = new Map(rows.map((r) => [r.id, r]));
    const query = q.trim().toLowerCase();
    const out = [] as object[];
    const counts: Record<string, number> = { all: 0 };
    for (const d of rows) {
      const o = (d.owner_id && byId.get(d.owner_id)) || d;
      const status = this.deviceStatus(d, o);
      if (query && !d.id.toLowerCase().includes(query)) continue;
      counts.all++; counts[status] = (counts[status] ?? 0) + 1;
      if (status === 'online') counts.active = (counts.active ?? 0) + 1;   // « actif » inclut les appareils en ligne
      if (d.trial_used) counts.trial = (counts.trial ?? 0) + (status === 'trial' ? 0 : 1);
      const match = filter === 'all' || filter === status || (filter === 'active' && status === 'online') || (filter === 'trial' && !!d.trial_used);
      if (!match) continue;
      out.push({ id: d.id, status, trial: !!d.trial_used, member: !!d.owner_id, owner_id: d.owner_id, created_at: d.created_at,
        total_bytes: o.total_bytes, used_bytes: Math.min(o.used_bytes, o.total_bytes), expires_at: o.expires_at, max_devices: o.max_devices,
        up_bytes: d.up_bytes, down_bytes: d.down_bytes, last_seen: d.last_seen });
    }
    return { devices: out.slice(offset, offset + limit), total: out.length, counts };
  }
  /** Prolonge le forfait du compte de l'appareil (celui du propriétaire s'il est rattaché). */
  extendDevice(id: string, days: number): { expiresAt: string } {
    if (![1, 3, 7, 15, 30, 90, 180, 365].includes(days)) throw new HttpError(400, 'durée non autorisée');
    return this.tx(() => {
      const o = this.account(this.mustDeviceAny(id));
      const base = o.expires_at !== null && o.expires_at > this.now() ? o.expires_at : this.now();
      const exp = base + days * DAY;
      this.db.prepare('UPDATE devices SET expires_at=? WHERE id=?').run(exp, o.id);
      return { expiresAt: new Date(exp).toISOString() };
    });
  }
  /** Remet la consommation du forfait à zéro (geste commercial, ou erreur de décompte). */
  resetQuota(id: string): void {
    this.tx(() => { const o = this.account(this.mustDeviceAny(id)); this.db.prepare('UPDATE devices SET used_bytes=0 WHERE id=?').run(o.id); });
  }
  private mustDeviceAny(id: string): DeviceRow {
    const d = this.getDevice(id); if (!d) throw new HttpError(404, 'Appareil introuvable'); return d;
  }

  // ---------- revendeurs ----------
  listResellers() {
    return this.db.prepare(`SELECT r.id, r.name, r.active, r.created_at,
        (SELECT COUNT(*) FROM tokens t WHERE t.reseller_id=r.id) AS minted,
        (SELECT COUNT(*) FROM tokens t WHERE t.reseller_id=r.id AND t.status='used') AS redeemed
      FROM resellers r ORDER BY r.created_at DESC`).all();
  }
  setResellerActive(id: number, active: boolean): boolean {
    return this.db.prepare('UPDATE resellers SET active=? WHERE id=?').run(active ? 1 : 0, id).changes > 0;
  }

  // ---------- état du VPS (envoyé par collect_usage.py) ----------
  setSystem(s: Record<string, unknown>) {
    const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : 0);
    const clean = { load1: num(s.load1), cpus: Math.max(1, num(s.cpus)), memTotal: num(s.memTotal), memUsed: num(s.memUsed), swapTotal: num(s.swapTotal), swapUsed: num(s.swapUsed), diskTotal: num(s.diskTotal), diskUsed: num(s.diskUsed), uptime: num(s.uptime), at: this.now() };
    this.db.prepare("INSERT INTO meta (k,v) VALUES ('system',?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").run(JSON.stringify(clean));
  }

  // ---------- réseau : profils par opérateur, ordre de repli ----------
  /**
   * frontHost : distribution CloudFront (ex. d1x68zdhn1vim1.cloudfront.net) mise dans l'en-tête Host quand l'app passe par le
   * bug host d'un opérateur. Le bug host (ex. m.batch.com) est lui-même sur CloudFront : l'app s'y connecte avec ce SNI, l'opérateur
   * ne facture pas, et CloudFront route d'après le Host vers notre distribution (puis vers le serveur).
   */
  getNetwork(): { cdnFirst: boolean; frontHost: string; operators: { id: string; name: string; sni: string }[] } {
    const raw = (this.db.prepare("SELECT v FROM meta WHERE k='network'").get() as { v: string } | undefined)?.v;
    const n = raw ? JSON.parse(raw) : {};
    return { cdnFirst: !!n.cdnFirst, frontHost: typeof n.frontHost === 'string' ? n.frontHost : '', operators: Array.isArray(n.operators) ? n.operators : [] };
  }
  setNetwork(n: { cdnFirst?: unknown; frontHost?: unknown; operators?: unknown }) {
    const host = /^[a-z0-9]([a-z0-9.-]{0,251}[a-z0-9])?$/i;
    const ops = Array.isArray(n.operators) ? n.operators : [];
    if (ops.length > 10) throw new HttpError(400, '10 opérateurs au maximum');
    const seen = new Set<string>();
    const operators = ops.map((o: any) => {
      const name = typeof o?.name === 'string' ? o.name.trim().slice(0, 40) : '';
      const sni = typeof o?.sni === 'string' ? o.sni.trim().toLowerCase() : '';
      if (!name || !host.test(sni)) throw new HttpError(400, 'opérateur invalide : nom et domaine requis');
      const id = name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 20) || 'op';
      if (seen.has(id)) throw new HttpError(400, 'opérateur en double : ' + name);
      seen.add(id);
      return { id, name, sni };
    });
    const frontHost = typeof n.frontHost === 'string' ? n.frontHost.trim().toLowerCase() : '';
    if (frontHost && !host.test(frontHost)) throw new HttpError(400, 'distribution CDN invalide (ex. d123abc.cloudfront.net)');
    const clean = { cdnFirst: n.cdnFirst === true, frontHost, operators };
    this.db.prepare("INSERT INTO meta (k,v) VALUES ('network',?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").run(JSON.stringify(clean));
    return clean;
  }
  /** Serveur du mode Discret (le premier vless-ws), modifiable depuis la console. */
  getDiscret() { return this.listServers(true).find((s) => s.protocol === 'vless-ws') ?? null; }
  setDiscret(d: { host?: unknown; port?: unknown; sni?: unknown; ws_host?: unknown; path?: unknown; name?: unknown }) {
    const host = /^[a-z0-9]([a-z0-9.-]{0,251}[a-z0-9])?$/i;
    const h = typeof d.host === 'string' ? d.host.trim().toLowerCase() : '';
    const sni = typeof d.sni === 'string' && d.sni.trim() ? d.sni.trim().toLowerCase() : h;
    const wsHost = typeof d.ws_host === 'string' && d.ws_host.trim() ? d.ws_host.trim().toLowerCase() : h;
    const path = typeof d.path === 'string' && d.path.trim() ? d.path.trim() : '/ws';
    if (![h, sni, wsHost].every((x) => host.test(x))) throw new HttpError(400, 'domaine invalide');
    if (!/^\/[A-Za-z0-9._~\/-]{0,100}$/.test(path)) throw new HttpError(400, 'chemin invalide (ex. /ws)');
    const port = d.port === undefined || d.port === '' || d.port === null ? undefined : Number(d.port);
    if (port !== undefined && (!Number.isInteger(port) || port < 1 || port > 65535)) throw new HttpError(400, 'port invalide');
    const cur = this.getDiscret();
    this.upsertServer({ id: cur?.id ?? 'discret', name: typeof d.name === 'string' && d.name.trim() ? d.name.trim().slice(0, 40) : cur?.name ?? 'Discret (CDN)', protocol: 'vless-ws', host: h, port: port ?? cur?.port ?? 443,
      params: { sni, ws_host: wsHost, path }, weight: cur?.weight ?? 1, active: cur ? !!cur.active : true });
  }

  // ---------- Discret : SSH-sur-WebSocket via CDN (compte partagé, config collée depuis un .npvt) ----------

  /** Analyse un fichier .npvt (NapsternetV / format NPVOx) collé : en extrait l'hôte CDN, le port, le chemin, le payload et le compte. */
  static parseNpvt(text: string): { host: string; port: number; path: string; payload: string; frontHost: string; username: string; password: string; name: string } {
    if (typeof text !== 'string' || !text.trim()) throw new HttpError(400, 'Collez le contenu du fichier .npvt');
    const brace = text.indexOf('{');                         // ignorer l'en-tête éventuel (ex. « NPVO1 » en 1re ligne)
    let data: any;
    try { data = JSON.parse(brace >= 0 ? text.slice(brace) : text); } catch { throw new HttpError(400, 'Fichier .npvt illisible (JSON invalide)'); }
    const c = Array.isArray(data?.configs) ? data.configs[0] : data;
    if (!c || typeof c !== 'object') throw new HttpError(400, 'Aucun profil trouvé dans le .npvt');
    const ssh = (c.sshConfig && typeof c.sshConfig === 'object') ? c.sshConfig : c;
    const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
    const host = str(ssh.sshHost) || str(c.address);
    const username = str(ssh.sshUsername) || str(c.username);
    const password = str(ssh.sshPassword) || str(c.password);
    const payload = str(ssh.payload) || str(c.payload);
    const portRaw = ssh.sshPort ?? c.port ?? 80;
    const port = Number(portRaw);
    if (!host || !username || !password) throw new HttpError(400, 'Profil incomplet : hôte, utilisateur et mot de passe requis');
    if (!Number.isInteger(port) || port < 1 || port > 65535) throw new HttpError(400, 'Port invalide dans le .npvt');
    // chemin et Host (en-tête WebSocket) lus dans le payload, sinon valeurs par défaut.
    const norm = payload.replace(/\[crlf\]/gi, '\n');
    const mPath = norm.match(/^\s*(?:GET|POST|CONNECT|PUT)\s+(\S+)\s+HTTP/im);
    const path = mPath ? mPath[1] : '/ssh-ws';
    const mHost = norm.match(/\bHost:\s*([^\s\[\]]+)/im);
    const frontHost = (mHost ? mHost[1] : host).toLowerCase();
    const name = str(c.name) || str(ssh.remarks) || 'Discret (CDN)';
    return { host: host.toLowerCase(), port, path, payload, frontHost, username, password, name };
  }

  /** Enregistre la config Discret SSH-WS : partie publique dans le serveur « discret », identifiants partagés dans meta. */
  setDiscretSsh(cfg: { host: string; port: number; path: string; payload: string; frontHost: string; username: string; password: string; name: string }) {
    const host = /^[a-z0-9]([a-z0-9.-]{0,251}[a-z0-9])?$/i;
    if (![cfg.host, cfg.frontHost].every((x) => host.test(x))) throw new HttpError(400, 'domaine invalide');
    if (!/^\/[A-Za-z0-9._~\/-]{0,100}$/.test(cfg.path)) throw new HttpError(400, 'chemin invalide (ex. /ssh-ws)');
    if (!Number.isInteger(cfg.port) || cfg.port < 1 || cfg.port > 65535) throw new HttpError(400, 'port invalide');
    if (!cfg.username || !cfg.password) throw new HttpError(400, 'identifiants requis');
    const cur = this.listServers(true).find((x) => x.id === 'discret' || x.protocol === 'ssh-ws' || x.protocol === 'vless-ws');
    this.upsertServer({ id: cur?.id ?? 'discret', name: cfg.name.slice(0, 40), protocol: 'ssh-ws', host: cfg.host, port: cfg.port,
      params: { path: cfg.path, payload: cfg.payload, front_host: cfg.frontHost }, weight: cur?.weight ?? 1, active: cur ? !!cur.active : true });
    this.db.prepare("INSERT INTO meta (k,v) VALUES ('discret_creds',?) ON CONFLICT(k) DO UPDATE SET v=excluded.v")
      .run(JSON.stringify({ username: cfg.username, password: cfg.password }));
    const net = this.getNetwork();                           // le Host WebSocket (distribution) est la source unique côté réseau
    this.setNetwork({ cdnFirst: net.cdnFirst, frontHost: cfg.frontHost, operators: net.operators });
  }

  private discretCreds(): { username: string; password: string } | null {
    const raw = (this.db.prepare("SELECT v FROM meta WHERE k='discret_creds'").get() as { v: string } | undefined)?.v;
    return raw ? JSON.parse(raw) : null;
  }

  /** Vue admin de la config Discret (mot de passe masqué). */
  getDiscretSsh() {
    const srv = this.listServers(true).find((s) => s.protocol === 'ssh-ws');
    const creds = this.discretCreds();
    if (!srv) return null;
    return { host: srv.host, port: srv.port, path: srv.params.path ?? '/ssh-ws', payload: srv.params.payload ?? '', frontHost: srv.params.front_host ?? srv.host,
      username: creds?.username ?? '', hasPassword: !!creds?.password, active: !!srv.active, name: srv.name };
  }

  // ---------- sauvegarde / restauration (JSON) ----------
  private static BACKUP_TABLES = ['devices', 'resellers', 'tokens', 'plans', 'servers', 'device_creds', 'payments', 'links', 'traffic_daily', 'audit'];
  /** Export complet. Contient les secrets d'appareils et les empreintes de jetons : à conserver comme un mot de passe. */
  backup() {
    const tables: Record<string, unknown[]> = {};
    for (const t of Service.BACKUP_TABLES) tables[t] = this.db.prepare(`SELECT * FROM ${t}`).all();
    return { app: 'krypton', version: 1, at: new Date(this.now()).toISOString(), network: this.getNetwork(), tables };
  }
  /** Remplace TOUTES les données par celles de la sauvegarde (transaction : tout ou rien). */
  restore(data: any): Record<string, number> {
    if (!data || data.app !== 'krypton' || data.version !== 1 || typeof data.tables !== 'object') throw new HttpError(400, 'Fichier de sauvegarde invalide');
    const counts: Record<string, number> = {};
    this.tx(() => {
      this.db.exec('PRAGMA defer_foreign_keys = ON');
      for (const t of [...Service.BACKUP_TABLES].reverse()) this.db.exec(`DELETE FROM ${t}`);
      for (const t of Service.BACKUP_TABLES) {
        const rows = data.tables[t] ?? [];
        if (!Array.isArray(rows)) throw new HttpError(400, `table ${t} invalide`);
        const cols = new Set((this.db.prepare(`PRAGMA table_info(${t})`).all() as { name: string }[]).map((c) => c.name));
        for (const r of rows) {
          const keys = Object.keys(r ?? {});
          if (!keys.length || keys.some((k) => !cols.has(k)) || keys.some((k) => !['string', 'number'].includes(typeof r[k]) && r[k] !== null)) throw new HttpError(400, `ligne invalide dans ${t}`);
          this.db.prepare(`INSERT INTO ${t} (${keys.join(',')}) VALUES (${keys.map(() => '?').join(',')})`).run(...keys.map((k) => r[k]));
        }
        counts[t] = rows.length;
      }
      if (data.network) this.setNetwork(data.network);
    });
    return counts;
  }

  /** Indicateurs du tableau de bord d'administration. */
  dashboard() {
    const now = this.now();
    const one = (sql: string, ...a: (number | string)[]) => (this.db.prepare(sql).get(...a) as { n: number }).n;
    const live = 'o.expires_at > ? AND o.used_bytes < o.total_bytes AND d.blocked=0 AND o.blocked=0';
    const total = one('SELECT COUNT(*) n FROM devices');
    const active = one(`SELECT COUNT(*) n FROM devices d JOIN devices o ON o.id=COALESCE(d.owner_id,d.id) WHERE ${live}`, now);
    const online = one('SELECT COUNT(*) n FROM devices WHERE last_seen > ?', now - 3 * 60_000);
    const tr = this.db.prepare('SELECT COALESCE(SUM(up_bytes),0) up, COALESCE(SUM(down_bytes),0) down FROM devices').get() as { up: number; down: number };
    const days: { day: string; up: number; down: number }[] = [];
    for (let i = 6; i >= 0; i--) {
      const day = new Date(now - i * DAY).toISOString().slice(0, 10);
      const r = this.db.prepare('SELECT up, down FROM traffic_daily WHERE day=?').get(day) as { up: number; down: number } | undefined;
      days.push({ day, up: r?.up ?? 0, down: r?.down ?? 0 });
    }
    const dayStart = new Date(now).setUTCHours(0, 0, 0, 0);
    const sales = (since: number) => this.db.prepare("SELECT COUNT(*) n, COALESCE(SUM(amount),0) s FROM payments WHERE status='paid' AND paid_at>=?").get(since) as { n: number; s: number };
    const today = sales(dayStart), month = sales(now - 30 * DAY);
    const expiring = this.db.prepare(`SELECT id, expires_at, max_devices FROM devices WHERE owner_id IS NULL AND expires_at > ? AND expires_at < ? AND used_bytes < total_bytes AND blocked=0 ORDER BY expires_at LIMIT 20`).all(now, now + 3 * DAY) as { id: string; expires_at: number; max_devices: number }[];
    const atLimit = (this.db.prepare('SELECT id, max_devices FROM devices WHERE owner_id IS NULL AND max_devices > 1 AND expires_at > ?').all(now) as { id: string; max_devices: number }[]).filter((o) => this.memberCount(o.id) >= o.max_devices).length;
    const usageAt = Number((this.db.prepare("SELECT v FROM meta WHERE k='usage_at'").get() as { v: string } | undefined)?.v ?? 0);
    const age = usageAt ? Math.round((now - usageAt) / 1000) : null;
    return {
      devices: { total, active, online, atLimit },
      traffic: { up: tr.up, down: tr.down, days },
      sales: { today: { count: today.n, amount: today.s }, month: { count: month.n, amount: month.s } },
      tokens: { unused: one("SELECT COUNT(*) n FROM tokens WHERE status='unused'") },
      expiring: expiring.map((e) => ({ id: e.id, expiresAt: new Date(e.expires_at).toISOString(), devices: e.max_devices })),
      servers: this.listServers(true).map((s) => ({ id: s.id, name: s.name, protocol: s.protocol, active: !!s.active })),
      sync: { ageSeconds: age, healthy: age !== null && age < 5 * 60 },
      system: this.systemInfo(),
    };
  }

  private systemInfo() {
    const raw = (this.db.prepare("SELECT v FROM meta WHERE k='system'").get() as { v: string } | undefined)?.v;
    if (!raw) return null;
    const s = JSON.parse(raw) as Record<string, number>;
    return { ...s, ageSeconds: Math.round((this.now() - s.at) / 1000) };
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
