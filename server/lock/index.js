// Lock service — provider selection and the listing -> lock mapping.
//
// LOCK_PROVIDER=simulated (default) | ttlock
//
// The driver interface both implementations satisfy:
//   issuePasscode({ lockId, startsAt, endsAt, name })
//       -> { code, simulated, providerRef, startsAt, endsAt }
//   revokePasscode({ lockId, providerRef }) -> { ok, unsupported?, reason? }
//   listPasscodes({ lockId })               -> { simulated, passcodes }
//   getAccessRecords({ lockId })            -> { simulated, records }
//
// Choosing `ttlock` without full credentials throws at startup — deliberately.
// Silent fallback to simulation would let demo codes masquerade as real ones.

const { SimulatedLockDriver } = require('./simulated');
const { TTLockDriver } = require('./ttlock');

/**
 * Property id -> lock id. No real locks exist yet, so these are placeholder
 * numeric ids in the shape TTLock uses. When real locks are registered,
 * replace these with the lockIds from /v3/lock/list. Listing ids are
 * `${propertyId}-${roomTypeId}`; access is mapped per property (one shared
 * entrance lock per roadside property is the current model).
 */
const PROPERTY_LOCKS = {
  p1: 5001001,
  p2: 5001002,
  p3: 5001003,
  p4: 5001004,
  p5: 5001005,
};

/** Resolve a client listing id (`propertyId-roomTypeId`) to a lock id, or null. */
function lockIdForListing(listingId) {
  if (typeof listingId !== 'string') return null;
  const propertyId = listingId.split('-')[0];
  return PROPERTY_LOCKS[propertyId] ?? null;
}

/**
 * Stable numeric lock id for a property with no configured lock (e.g. one a
 * host just listed). Only ever used with the simulated driver, so the id
 * merely needs to be deterministic per property.
 */
function derivedLockId(propertyId) {
  let h = 0;
  for (let i = 0; i < propertyId.length; i++) h = (h * 31 + propertyId.charCodeAt(i)) >>> 0;
  return 6000000 + (h % 1000000);
}

/**
 * Fallback for properties with NO connected lock: always the simulated
 * driver, so codes for them are marked simulated:true and the client shows
 * its "Demo code — this property's lock isn't connected yet." notice. This
 * never masks a real lock: properties WITH a mapped lock keep using the
 * configured provider.
 */
function createFallbackLockService(env = process.env) {
  const secret =
    env.LOCK_SIM_SECRET || env.SUPERTOKENS_API_KEY || 'nightcap-dev-simulated-locks';
  return new SimulatedLockDriver({ secret });
}

function createLockService(env = process.env) {
  const provider = (env.LOCK_PROVIDER || 'simulated').toLowerCase();

  if (provider === 'ttlock') {
    return new TTLockDriver({
      clientId: env.TTLOCK_CLIENT_ID,
      clientSecret: env.TTLOCK_CLIENT_SECRET,
      username: env.TTLOCK_USERNAME,
      password: env.TTLOCK_PASSWORD,
      apiBase: env.TTLOCK_API_BASE,
      hasGateway: env.TTLOCK_HAS_GATEWAY === '1' || env.TTLOCK_HAS_GATEWAY === 'true',
    });
  }

  if (provider === 'simulated') {
    // Deterministic-code secret. Falls back to the SuperTokens API key (already
    // a strong server-side secret) so codes stay stable across restarts even
    // when LOCK_SIM_SECRET is unset. Dev-only final fallback.
    const secret =
      env.LOCK_SIM_SECRET || env.SUPERTOKENS_API_KEY || 'nightcap-dev-simulated-locks';
    return new SimulatedLockDriver({ secret });
  }

  throw new Error(`Unknown LOCK_PROVIDER "${provider}" — use "simulated" or "ttlock".`);
}

module.exports = {
  createLockService,
  createFallbackLockService,
  derivedLockId,
  lockIdForListing,
  PROPERTY_LOCKS,
};
