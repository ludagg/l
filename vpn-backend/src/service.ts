import { createHash, randomInt } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';

const GB = 1024 ** 3;
const DAY = 86_400_000;
// Alphabet sans caractères ambigus (0/O, 1/I/L)
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export interface Plan { active: boolean; totalBytes: number; usedBytes: number; expiresAt: string | null }

export class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export const normalizeCode = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, '');
export const hashCode = (code: string) => createHash('sha256').update(normalizeCode(code)).digest('hex');
export const isDeviceId = (s: unknown): s is string => typeof s === 'string' && /^[A-Za-z0-9_-]{8,64}$/.test(s);

export function generateCode(): string {
  const part = () => Array.from({ length: 4 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');
  return `${part()}-${part()}-${part()}`; // ~59 bits d'entropie
}

interface DeviceRow { id: string; total_bytes: number; used_bytes: number; expires_at: number | null; trial_used: number }

export class Service {
  constructor(private db: DatabaseSync, private now: () => number = Date.now) {}

  private tx<T>(fn: () => T): T {
    this.db.exec('BEGIN IMMEDIATE');
    try { const r = fn(); this.db.exec('COMMIT'); return r; }
    catch (e) { this.db.exec('ROLLBACK'); throw e; }
  }

  private ensureDevice(id: string): DeviceRow {
    this.db.prepare('INSERT OR IGNORE INTO devices (id, created_at) VALUES (?, ?)').run(id, this.now());
    return this.db.prepare('SELECT * FROM devices WHERE id = ?').get(id) as unknown as DeviceRow;
  }

  private toPlan(d: DeviceRow): Plan {
    const live = d.expires_at !== null && d.expires_at > this.now() && d.used_bytes < d.total_bytes;
    return {
      active: live,
      totalBytes: d.total_bytes,
      usedBytes: Math.min(d.used_bytes, d.total_bytes),
      expiresAt: d.expires_at ? new Date(d.expires_at).toISOString() : null,
    };
  }

  accessState(deviceId: string): Plan {
    return this.toPlan(this.ensureDevice(deviceId));
  }

  /** Crée des jetons ; les codes en clair ne sont retournés qu'ici. */
  createTokens(count: number, gb: number, days: number, note?: string): string[] {
    const bytes = Math.round(gb * GB);
    const codes: string[] = [];
    this.tx(() => {
      const ins = this.db.prepare('INSERT INTO tokens (hash, hint, bytes, days, note, created_at) VALUES (?,?,?,?,?,?)');
      for (let i = 0; i < count; i++) {
        const code = generateCode();
        ins.run(hashCode(code), code.slice(-4), bytes, days, note ?? null, this.now());
        codes.push(code);
      }
    });
    return codes;
  }

  /** Active un jeton : le quota s'additionne, la validité se prolonge (cumul). */
  activate(deviceId: string, code: string): Plan {
    return this.tx(() => {
      const dev = this.ensureDevice(deviceId);
      const claimed = this.db.prepare(
        "UPDATE tokens SET status='used', device_id=?, redeemed_at=? WHERE hash=? AND status='unused' RETURNING bytes, days",
      ).get(deviceId, this.now(), hashCode(code)) as { bytes: number; days: number } | undefined;
      if (!claimed) throw new HttpError(400, 'Jeton invalide ou déjà utilisé');
      return this.grant(dev, claimed.bytes, claimed.days * DAY);
    });
  }

  /** Essai gratuit : une seule fois par appareil. */
  trial(deviceId: string, gb: number, hours: number): Plan {
    if (gb <= 0 || hours <= 0) throw new HttpError(404, 'Essai indisponible');
    return this.tx(() => {
      const dev = this.ensureDevice(deviceId);
      if (dev.trial_used) throw new HttpError(409, 'Essai déjà utilisé');
      this.db.prepare('UPDATE devices SET trial_used = 1 WHERE id = ?').run(deviceId);
      return this.grant(dev, Math.round(gb * GB), hours * 3_600_000);
    });
  }

  private grant(dev: DeviceRow, bytes: number, durationMs: number): Plan {
    const now = this.now();
    const alive = dev.expires_at !== null && dev.expires_at > now && dev.used_bytes < dev.total_bytes;
    // Forfait encore actif : on cumule. Sinon on repart de zéro.
    const total = (alive ? dev.total_bytes - dev.used_bytes : 0) + bytes;
    const expires = (alive ? dev.expires_at! : now) + durationMs;
    this.db.prepare('UPDATE devices SET total_bytes=?, used_bytes=0, expires_at=? WHERE id=?').run(total, expires, dev.id);
    return this.toPlan({ ...dev, total_bytes: total, used_bytes: 0, expires_at: expires });
  }

  /** Remontée de trafic déclarée par le client (indicative : le décompte fiable se fait côté serveur VPN). */
  reportTraffic(deviceId: string, upBytes: number, downBytes: number): void {
    const delta = upBytes + downBytes;
    if (!Number.isFinite(delta) || delta < 0 || delta > 20 * GB) throw new HttpError(400, 'Volume invalide');
    const r = this.db.prepare('UPDATE devices SET used_bytes = MIN(used_bytes + ?, total_bytes) WHERE id = ?').run(Math.round(delta), deviceId);
    if (!r.changes) throw new HttpError(404, 'Appareil inconnu');
  }

  // --- administration ---
  listTokens(status?: string) {
    const rows = status
      ? this.db.prepare('SELECT hint, bytes, days, note, status, device_id, created_at, redeemed_at FROM tokens WHERE status=? ORDER BY created_at DESC LIMIT 500').all(status)
      : this.db.prepare('SELECT hint, bytes, days, note, status, device_id, created_at, redeemed_at FROM tokens ORDER BY created_at DESC LIMIT 500').all();
    return rows;
  }

  revokeToken(code: string): boolean {
    return this.db.prepare("UPDATE tokens SET status='revoked' WHERE hash=? AND status='unused'").run(hashCode(code)).changes > 0;
  }

  stats() {
    const one = (sql: string) => (this.db.prepare(sql).get() as { n: number }).n;
    return {
      devices: one('SELECT COUNT(*) n FROM devices'),
      activeDevices: one(`SELECT COUNT(*) n FROM devices WHERE expires_at > ${this.now()} AND used_bytes < total_bytes`),
      tokensUnused: one("SELECT COUNT(*) n FROM tokens WHERE status='unused'"),
      tokensUsed: one("SELECT COUNT(*) n FROM tokens WHERE status='used'"),
    };
  }
}
