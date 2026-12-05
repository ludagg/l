import { openDb } from './db.js';
import { buildServer } from './server.js';

const adminKey = process.env.ADMIN_KEY ?? '';
if (!adminKey) { console.error('ADMIN_KEY manquante (voir .env.example)'); process.exit(1); }

const db = openDb(process.env.DB_PATH ?? './data/vpn.db');
const app = buildServer(db, {
  adminKey,
  trialGb: Number(process.env.TRIAL_GB ?? 1),
  trialHours: Number(process.env.TRIAL_HOURS ?? 24),
});
await app.listen({ port: Number(process.env.PORT ?? 8080), host: process.env.HOST ?? '0.0.0.0' });
console.log('API prête');
