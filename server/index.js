const express = require('express');
const supertokens = require('supertokens-node');
const { middleware, errorHandler } = require('supertokens-node/framework/express');
const Session = require('supertokens-node/recipe/session');
const Passwordless = require('supertokens-node/recipe/passwordless');
const UserRoles = require('supertokens-node/recipe/userroles');
const UserMetadata = require('supertokens-node/recipe/usermetadata');
const WebAuthn = require('supertokens-node/recipe/webauthn');
const { verifySession } = require('supertokens-node/recipe/session/framework/express');
const {
  createLockService,
  createFallbackLockService,
  derivedLockId,
  lockIdForListing,
} = require('./lock');

const PORT = 3001;

// Fails fast (loudly) if LOCK_PROVIDER=ttlock is selected without credentials.
const lockService = createLockService();
// Properties without a connected lock (anything a host just listed) get
// honestly-labelled demo codes from the simulated driver instead of a 404.
const fallbackLockService = createFallbackLockService();
console.log(`Lock provider: ${lockService.name}`);

const WEBSITE_DOMAIN = process.env.WEBSITE_DOMAIN || 'https://nightcap.gnrl.tech';
// WebAuthn relying party: must match the hostname the browser sees, otherwise
// the authenticator refuses the challenge ("relyingPartyId mismatch").
const RP_ID = process.env.WEBAUTHN_RP_ID || new URL(WEBSITE_DOMAIN).hostname;

supertokens.init({
  framework: 'express',
  supertokens: {
    connectionURI: process.env.SUPERTOKENS_CONNECTION_URI || 'http://supertokens:3567',
    apiKey: process.env.SUPERTOKENS_API_KEY,
  },
  appInfo: {
    appName: 'Roadside Rooms',
    apiDomain: process.env.API_DOMAIN || 'https://nightcap.gnrl.tech',
    websiteDomain: WEBSITE_DOMAIN,
    apiBasePath: '/api/auth',
    websiteBasePath: '/login',
  },
  recipeList: [
    Passwordless.init({
      contactMethod: 'PHONE',
      flowType: 'USER_INPUT_CODE',
      smsDelivery: {
        // No SMS provider is wired up: in dev the OTP is logged to stdout.
        // Grep it with: docker compose logs api | grep 'OTP for'
        override: (originalImplementation) => ({
          ...originalImplementation,
          sendSms: async (input) => {
            console.log(`=== OTP for ${input.phoneNumber}: ${input.userInputCode} ===`);
          },
        }),
      },
    }),
    // Passkeys. Mounts /api/auth/webauthn/* (options/register, options/signin,
    // signup, signin, credential/register, email/exists, ...).
    WebAuthn.init({
      getRelyingPartyId: RP_ID,
      getRelyingPartyName: 'Nightcap',
      getOrigin: async () => WEBSITE_DOMAIN,
    }),
    // NOTE: passkey users are identified by email and phone users by phone
    // number, and they are SEPARATE users. Attaching a passkey to an existing
    // phone account needs the AccountLinking recipe, which the self-hosted
    // core rejects with 402 "Account linking feature is not enabled for this
    // app" (it is a licensed feature), so it is deliberately not configured.
    Session.init(),
    UserRoles.init(),
    UserMetadata.init(),
  ],
});

const app = express();

app.get('/api/healthz', (_req, res) => {
  res.type('text/plain').send('ok');
});

// Mounts all /api/auth/* routes (signinup/code, signinup/code/consume,
// session refresh, signout, ...).
app.use(middleware());

app.get('/api/me', verifySession(), async (req, res, next) => {
  try {
    const session = req.session;
    const userId = session.getUserId();
    const user = await supertokens.getUser(userId);
    const { roles } = await UserRoles.getRolesForUser(session.getTenantId(), userId);
    res.json({
      userId,
      phoneNumber: user?.phoneNumbers?.[0] ?? null,
      email: user?.emails?.[0] ?? null,
      // One entry per login method linked to this user (e.g. passwordless +
      // webauthn once a passkey has been added to a phone account).
      loginMethods: (user?.loginMethods ?? []).map((lm) => ({
        recipeId: lm.recipeId,
        phoneNumber: lm.phoneNumber ?? null,
        email: lm.email ?? null,
      })),
      roles,
      timeJoined: user?.timeJoined ?? null,
    });
  } catch (err) {
    next(err);
  }
});

// ── Door codes ─────────────────────────────────────────────────────────────
//
// Bookings themselves live client-side (deliberate pass-1 scope), so this
// endpoint is intentionally minimal: a signed-in user asks for a passcode for
// a stay window at a listing, the server maps the listing to a lock and asks
// the active lock driver. The client stores the result on its booking record.

// Small in-memory rate limit: a user gets at most RATE_MAX passcode requests
// per RATE_WINDOW_MS. Enough for reserve + a few retries, hostile to loops.
const RATE_WINDOW_MS = 60 * 1000;
const RATE_MAX = 10;
const passcodeRequests = new Map(); // userId -> [timestamps]

function passcodeRateLimited(userId) {
  const now = Date.now();
  const seen = (passcodeRequests.get(userId) || []).filter((t) => now - t < RATE_WINDOW_MS);
  if (seen.length >= RATE_MAX) {
    passcodeRequests.set(userId, seen);
    return true;
  }
  seen.push(now);
  passcodeRequests.set(userId, seen);
  return false;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const STAY_ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
const MAX_STAY_NIGHTS = 31;
const MAX_DAYS_AHEAD = 366;

app.post('/api/stays/:stayId/passcode', express.json(), verifySession(), async (req, res) => {
  const userId = req.session.getUserId();
  if (passcodeRateLimited(userId)) {
    return res.status(429).json({ error: 'Too many door-code requests. Try again in a minute.' });
  }

  const { stayId } = req.params;
  const { listingId, checkIn, checkOut } = req.body || {};

  if (!STAY_ID_RE.test(stayId)) {
    return res.status(400).json({ error: 'Invalid stay id.' });
  }
  if (!DATE_RE.test(checkIn || '') || !DATE_RE.test(checkOut || '')) {
    return res.status(400).json({ error: 'checkIn and checkOut must be YYYY-MM-DD dates.' });
  }

  // Don't trust client-supplied windows blindly: the window must look like a
  // real stay — bounded length, not deep in the past, not absurdly far ahead.
  const DAY = 24 * 60 * 60 * 1000;
  const start = new Date(`${checkIn}T00:00:00Z`);
  const checkOutStart = new Date(`${checkOut}T00:00:00Z`);
  // Cover the whole check-out day: the code dies at midnight after check-out,
  // erring toward access rather than lockout (see lock/validity.js).
  const end = new Date(checkOutStart.getTime() + DAY);
  const now = Date.now();
  if (
    Number.isNaN(start.getTime()) ||
    Number.isNaN(end.getTime()) ||
    end.getTime() <= start.getTime()
  ) {
    return res.status(400).json({ error: 'Check-out must be after check-in.' });
  }
  if (end.getTime() - start.getTime() > (MAX_STAY_NIGHTS + 1) * DAY) {
    return res.status(400).json({ error: `Stays longer than ${MAX_STAY_NIGHTS} nights are not supported.` });
  }
  if (end.getTime() < now - 2 * DAY) {
    return res.status(400).json({ error: 'That stay is already over.' });
  }
  if (start.getTime() > now + MAX_DAYS_AHEAD * DAY) {
    return res.status(400).json({ error: 'That stay is too far in the future.' });
  }

  let lockId = lockIdForListing(listingId);
  let service = lockService;
  if (lockId === null) {
    // No lock is connected at this property. Never dead-end the stay: the
    // simulated driver issues a code flagged simulated:true, which the client
    // renders with its demo-code notice. A real provider is never bypassed
    // for properties that DO have a mapped lock.
    const propertyId = typeof listingId === 'string' ? listingId.split('-')[0] : '';
    if (!propertyId) {
      return res.status(400).json({ error: 'Invalid listing id.' });
    }
    lockId = derivedLockId(propertyId);
    service = fallbackLockService;
  }

  try {
    // The stay id seeds the simulated driver's deterministic code, so retrying
    // the same stay always yields the same code.
    const issued = await service.issuePasscode({
      lockId,
      startsAt: start,
      endsAt: end,
      name: `stay-${stayId}`,
    });
    res.json({
      code: issued.code,
      simulated: issued.simulated,
      startsAt: issued.startsAt,
      endsAt: issued.endsAt,
    });
  } catch (err) {
    // Never invent a code on failure — report honestly and let the client retry.
    console.error(`issuePasscode failed (provider=${service.name}, lockId=${lockId}):`, err);
    res.status(502).json({ error: 'Could not issue a door code right now.' });
  }
});

app.use(errorHandler());

// eslint-disable-next-line no-unused-vars
app.use((err, _req, res, _next) => {
  console.error('Unhandled error:', err);
  res.status(500).json({ error: 'internal error' });
});

app.listen(PORT, () => {
  console.log(`nightcap auth API listening on :${PORT}`);
});
