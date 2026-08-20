import { betterAuth } from 'better-auth';
import { passkey } from '@better-auth/passkey';
import { expo } from '@better-auth/expo';
import Database from 'better-sqlite3';
import path from 'node:path';
import fs from 'node:fs';

// On Fly this lives on the mounted volume (see fly.toml); locally it's ./data.
const dbPath = process.env.DATABASE_PATH ?? path.join(process.cwd(), 'data', 'auth.db');
fs.mkdirSync(path.dirname(dbPath), { recursive: true });

const baseURL = process.env.BETTER_AUTH_URL ?? 'http://localhost:3000';
const webOrigin = process.env.WEB_ORIGIN ?? 'http://localhost:8081';

export const auth = betterAuth({
  baseURL,
  database: new Database(dbPath),
  emailAndPassword: {
    enabled: true,
  },
  user: {
    additionalFields: {
      phone: { type: 'string', required: false, defaultValue: '' },
      role: { type: 'string', required: false, defaultValue: 'guest', input: false },
    },
  },
  trustedOrigins: [
    webOrigin,
    // Expo native deep-link scheme (see app.json) and Expo Go dev client
    'roadsiderooms://',
    'exp://',
  ],
  plugins: [
    passkey({
      rpID: process.env.PASSKEY_RP_ID ?? new URL(webOrigin).hostname,
      rpName: 'Roadside Rooms',
      origin: webOrigin,
    }),
    expo(),
  ],
});
