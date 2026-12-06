import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

function addColumn(db: DatabaseSync, table: string, col: string, def: string) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[];
  if (!cols.some((c) => c.name === col)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${def}`);
}

export function openDb(path: string): DatabaseSync {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS devices (
      id          TEXT PRIMARY KEY,
      created_at  INTEGER NOT NULL,
      total_bytes INTEGER NOT NULL DEFAULT 0,
      used_bytes  INTEGER NOT NULL DEFAULT 0,
      expires_at  INTEGER,
      trial_used  INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS resellers (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      name       TEXT NOT NULL,
      key_hash   TEXT NOT NULL UNIQUE,
      active     INTEGER NOT NULL DEFAULT 1,
      created_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS tokens (
      hash        TEXT PRIMARY KEY,      -- sha256 du code : le code en clair n'est jamais stocké
      hint        TEXT NOT NULL,
      bytes       INTEGER NOT NULL,
      days        INTEGER NOT NULL,
      note        TEXT,
      created_at  INTEGER NOT NULL,
      status      TEXT NOT NULL DEFAULT 'unused' CHECK (status IN ('unused','used','revoked')),
      device_id   TEXT REFERENCES devices(id),
      redeemed_at INTEGER
    );
    CREATE INDEX IF NOT EXISTS tokens_device ON tokens(device_id);
    CREATE TABLE IF NOT EXISTS plans (
      id       TEXT PRIMARY KEY,
      name     TEXT NOT NULL,
      bytes    INTEGER NOT NULL,
      days     INTEGER NOT NULL,
      price    INTEGER NOT NULL,           -- en plus petite unité (XAF : 1 = 1 FCFA)
      currency TEXT NOT NULL DEFAULT 'XAF',
      active   INTEGER NOT NULL DEFAULT 1
    );
    CREATE TABLE IF NOT EXISTS servers (
      id       TEXT PRIMARY KEY,
      name     TEXT NOT NULL,
      protocol TEXT NOT NULL CHECK (protocol IN ('vless-reality','vless-ws','dnstt','ssh-ws')),
      host     TEXT NOT NULL,
      port     INTEGER NOT NULL,
      params   TEXT NOT NULL DEFAULT '{}', -- JSON : sni, public_key, short_id, domaine NS, clé dnstt…
      weight   INTEGER NOT NULL DEFAULT 1,
      active   INTEGER NOT NULL DEFAULT 1
    );
    -- Identifiants de tunnel propres à chaque appareil (utilisés par sing-box pour authentifier et compter)
    CREATE TABLE IF NOT EXISTS device_creds (
      device_id TEXT PRIMARY KEY REFERENCES devices(id),
      name      TEXT NOT NULL UNIQUE,      -- identifiant court, clé des statistiques sing-box
      uuid      TEXT NOT NULL,             -- VLESS
      password  TEXT NOT NULL              -- SOCKS (sortie du tunnel DNS)
    );
    CREATE TABLE IF NOT EXISTS payments (
      ref        TEXT PRIMARY KEY,
      device_id  TEXT NOT NULL REFERENCES devices(id),
      plan_id    TEXT NOT NULL REFERENCES plans(id),
      amount     INTEGER NOT NULL,
      status     TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','paid','failed')),
      created_at INTEGER NOT NULL,
      paid_at    INTEGER
    );
    CREATE TABLE IF NOT EXISTS events (    -- limitation d'abus (inscriptions / essais par IP)
      kind TEXT NOT NULL, key TEXT NOT NULL, at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS events_idx ON events(kind, key, at);
    -- Indicateurs du tableau de bord : dernière synchro du serveur VPN, trafic par jour
    CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS traffic_daily (day TEXT PRIMARY KEY, up INTEGER NOT NULL DEFAULT 0, down INTEGER NOT NULL DEFAULT 0);
    -- Journal d'audit des actions d'administration et de revente
    CREATE TABLE IF NOT EXISTS audit (
      id     INTEGER PRIMARY KEY AUTOINCREMENT,
      at     INTEGER NOT NULL,
      actor  TEXT NOT NULL,
      action TEXT NOT NULL,
      target TEXT,
      detail TEXT
    );
    CREATE INDEX IF NOT EXISTS audit_at ON audit(at);
    -- Codes d'appairage : le propriétaire d'un forfait y rattache d'autres appareils (limite : max_devices)
    CREATE TABLE IF NOT EXISTS links (
      hash       TEXT PRIMARY KEY,
      owner_id   TEXT NOT NULL REFERENCES devices(id),
      expires_at INTEGER NOT NULL,
      used_by    TEXT REFERENCES devices(id)
    );
  `);
  // Migration : anciennes bases dont la contrainte de protocole ignore « ssh-ws » (mode Discret).
  const ddl = (db.prepare("SELECT sql FROM sqlite_master WHERE name='servers'").get() as { sql: string } | undefined)?.sql ?? '';
  if (ddl && !ddl.includes('ssh-ws')) {
    db.exec(`ALTER TABLE servers RENAME TO servers_old;
      CREATE TABLE servers (id TEXT PRIMARY KEY, name TEXT NOT NULL,
        protocol TEXT NOT NULL CHECK (protocol IN ('vless-reality','vless-ws','dnstt','ssh-ws')),
        host TEXT NOT NULL, port INTEGER NOT NULL, params TEXT NOT NULL DEFAULT '{}', weight INTEGER NOT NULL DEFAULT 1, active INTEGER NOT NULL DEFAULT 1);
      INSERT INTO servers SELECT id,name,protocol,host,port,params,weight,active FROM servers_old;
      DROP TABLE servers_old;`);
  }
  addColumn(db, 'payments', 'note', 'TEXT');
  addColumn(db, 'devices', 'secret', 'TEXT');
  addColumn(db, 'devices', 'blocked', 'INTEGER NOT NULL DEFAULT 0');
  addColumn(db, 'devices', 'owner_id', 'TEXT REFERENCES devices(id)');    // NULL = propriétaire de son forfait
  addColumn(db, 'devices', 'max_devices', 'INTEGER NOT NULL DEFAULT 1');  // appareils permis sur ce forfait, propriétaire inclus
  addColumn(db, 'devices', 'joined_at', 'INTEGER');
  addColumn(db, 'devices', 'up_bytes', 'INTEGER NOT NULL DEFAULT 0');
  addColumn(db, 'devices', 'down_bytes', 'INTEGER NOT NULL DEFAULT 0');
  addColumn(db, 'devices', 'last_seen', 'INTEGER');
  addColumn(db, 'tokens', 'max_devices', 'INTEGER NOT NULL DEFAULT 1');
  addColumn(db, 'plans', 'max_devices', 'INTEGER NOT NULL DEFAULT 1');
  addColumn(db, 'tokens', 'reseller_id', 'INTEGER REFERENCES resellers(id)');
  return db;
}
