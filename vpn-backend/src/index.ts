import { openDb } from './db.js';
import { buildServer } from './server.js';

const need = (k: string) => { const v = process.env[k]; if (!v) { console.error(`${k} manquante (voir .env.example)`); process.exit(1); } return v; };

const db = openDb(process.env.DB_PATH ?? './data/vpn.db');
const app = buildServer(db, {
  adminKey: need('ADMIN_KEY'), internalKey: need('INTERNAL_KEY'), whatsapp: process.env.WHATSAPP_NUMBER || undefined,
  trialGb: Number(process.env.TRIAL_GB ?? 1), trialHours: Number(process.env.TRIAL_HOURS ?? 24),
  minVersion: process.env.MIN_VERSION, latestVersion: process.env.LATEST_VERSION, downloadUrl: process.env.DOWNLOAD_URL,
  trustProxy: process.env.TRUST_PROXY === '1', tunnelIps: (process.env.TUNNEL_IPS ?? '').split(','), corsOrigin: process.env.CORS_ORIGIN || undefined, logger: true,
});
await app.listen({ port: Number(process.env.PORT ?? 8080), host: process.env.HOST ?? '0.0.0.0' });
