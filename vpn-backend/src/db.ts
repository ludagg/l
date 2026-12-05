import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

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
    CREATE TABLE IF NOT EXISTS tokens (
      hash        TEXT PRIMARY KEY,      -- sha256 du code : le code en clair n'est jamais stocké
      hint        TEXT NOT NULL,         -- 4 derniers caractères, pour l'administration
      bytes       INTEGER NOT NULL,
      days        INTEGER NOT NULL,
      note        TEXT,
      created_at  INTEGER NOT NULL,
      status      TEXT NOT NULL DEFAULT 'unused' CHECK (status IN ('unused','used','revoked')),
      device_id   TEXT REFERENCES devices(id),
      redeemed_at INTEGER
    );
    CREATE INDEX IF NOT EXISTS tokens_device ON tokens(device_id);
  `);
  return db;
}
