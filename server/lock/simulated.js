// SimulatedLockDriver — the default lock provider. No credentials, no hardware.
//
// Every passcode it issues is marked `simulated: true`, and that flag travels
// all the way to the client so the UI can say, in words, that the code does
// not open a real door. A simulated code must never be mistakable for a real
// one in data, whatever the UI does with it.
//
// Codes are deterministic: HMAC-SHA256(secret, `${name}:${lockId}`) reduced to
// six digits, so re-issuing for the same stay always returns the same code
// (surviving restarts and retries). Validity windows go through the SAME
// hour-rounding rules as the real TTLock driver (computeValidityWindow), so
// switching providers changes nothing about window behaviour.

const crypto = require('crypto');
const { computeValidityWindow } = require('./validity');

class SimulatedLockDriver {
  /**
   * @param {{ secret: string }} opts server-side HMAC secret; never leaves the server.
   */
  constructor({ secret }) {
    if (!secret) throw new Error('SimulatedLockDriver needs a secret for deterministic codes');
    this.name = 'simulated';
    this.secret = secret;
    /** @type {Map<string, Map<string, object>>} lockId -> providerRef -> passcode record */
    this.store = new Map();
  }

  #codeFor(seed) {
    const digest = crypto.createHmac('sha256', this.secret).update(seed).digest();
    // 6 significant digits, never starting with 0 (keypads treat it fine, but
    // a leading zero invites "my code is only 5 digits" confusion).
    const n = digest.readUInt32BE(0) % 900000;
    return String(100000 + n);
  }

  async issuePasscode({ lockId, startsAt, endsAt, name }) {
    if (!lockId) throw new Error('issuePasscode: lockId is required');
    const window = computeValidityWindow(startsAt, endsAt);
    const seed = `${name || 'anonymous'}:${lockId}`;
    const code = this.#codeFor(seed);
    const providerRef = `sim-${crypto.createHash('sha1').update(seed).digest('hex').slice(0, 10)}`;

    const record = {
      providerRef,
      code,
      name: name || null,
      startsAt: window.startsAt.toISOString(),
      endsAt: window.endsAt.toISOString(),
      simulated: true,
    };
    if (!this.store.has(String(lockId))) this.store.set(String(lockId), new Map());
    this.store.get(String(lockId)).set(providerRef, record);

    return {
      code,
      simulated: true,
      providerRef,
      startsAt: record.startsAt,
      endsAt: record.endsAt,
    };
  }

  async revokePasscode({ lockId, providerRef }) {
    const forLock = this.store.get(String(lockId));
    if (!forLock || !forLock.has(providerRef)) {
      return { ok: false, notFound: true };
    }
    forLock.delete(providerRef);
    return { ok: true };
  }

  async listPasscodes({ lockId }) {
    const forLock = this.store.get(String(lockId));
    return { simulated: true, passcodes: forLock ? Array.from(forLock.values()) : [] };
  }

  async getAccessRecords({ lockId: _lockId }) {
    // There is no lock, so there are no access records. Returning an empty
    // list is the honest answer — fabricating entries here is exactly the
    // pattern this app just spent three passes removing.
    return { simulated: true, records: [] };
  }
}

module.exports = { SimulatedLockDriver };
