import { Platform } from 'react-native';
import SuperTokens from 'supertokens-web-js';
import Session from 'supertokens-web-js/recipe/session';
import Passwordless from 'supertokens-web-js/recipe/passwordless';
import WebAuthn from 'supertokens-web-js/recipe/webauthn';

let initialized = false;

/**
 * Initialise the SuperTokens web SDK against the same-origin auth API
 * (nginx proxies /api/ to the internal api container). Using
 * window.location.origin keeps the static bundle environment-independent —
 * no domains are baked in at build time.
 *
 * No-op during static export (no window) and on native platforms; web is
 * the only real target.
 */
export function initSuperTokens(): void {
  if (initialized || Platform.OS !== 'web' || typeof window === 'undefined') return;
  SuperTokens.init({
    appInfo: {
      appName: 'Roadside Rooms',
      apiDomain: window.location.origin,
      apiBasePath: '/api/auth',
    },
    // Passwordless = phone + OTP; WebAuthn = passkeys (email identified).
    recipeList: [Session.init(), Passwordless.init(), WebAuthn.init()],
  });
  initialized = true;
}
