import { createAuthClient } from 'better-auth/react';
import { expoClient } from '@better-auth/expo/client';
import { passkeyClient } from '@better-auth/passkey/client';
import { inferAdditionalFields } from 'better-auth/client/plugins';
import * as SecureStore from 'expo-secure-store';

// Must match the server's BETTER_AUTH_URL (see server/src/auth.ts).
const baseURL = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000';

export const authClient = createAuthClient({
  baseURL,
  plugins: [
    expoClient({
      scheme: 'roadsiderooms',
      storagePrefix: 'rr',
      storage: SecureStore,
    }),
    passkeyClient(),
    // Custom columns on the server's user table (server/src/auth.ts)
    inferAdditionalFields({
      user: {
        phone: { type: 'string', required: false },
        role: { type: 'string', required: false },
      },
    }),
  ],
});
