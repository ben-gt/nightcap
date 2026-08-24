// TTLockDriver — the real integration with the TTLock open platform (v3 API).
//
// Ships INERT: it needs an approved developer app on the TTLock open platform
// (clientId/clientSecret), which we do not have yet — a TTHotel end-user
// account is a different product and does NOT work here. The driver therefore
// fails loudly on construction when credentials are missing. It must NEVER
// silently fall back to simulation: a fake code presented as real is how
// dishonest data ships.
//
// Regional servers: TTLock runs separate API hosts per region (EU:
// https://euapi.ttlock.com, global: https://api.ttlock.com) and an account
// registered on one does NOT exist on the other. TTLOCK_API_BASE selects the
// host; we default to the EU one.
//
// v3 API conventions implemented here:
//  - OAuth2 password grant at /oauth2/token; the account password MUST be
//    md5-hashed (lowercase hex) before sending — sending it raw yields
//    errcode 10007 "invalid username or password".
//  - Every business request is form-encoded POST carrying clientId,
//    accessToken and `date` (current Unix time in MILLISECONDS).
//  - /v3/keyboardPwd/get returns a cloud-generated OFFLINE passcode — no
//    gateway needed; the lock derives it from its own clock. This is our
//    primary path. keyboardPwdType 3 = "period" (time-limited).
//  - /v3/keyboardPwd/delete and /v3/lock/unlock only work when the lock is
//    reachable through a TTLock gateway. Without one they return a clear
//    `unsupported` result instead of pretending to succeed.

const crypto = require('crypto');
const { computeValidityWindow } = require('./validity');

const DEFAULT_API_BASE = 'https://euapi.ttlock.com'; // EU region; see header note

class TTLockError extends Error {
  constructor(message, { errcode, endpoint } = {}) {
    super(message);
    this.name = 'TTLockError';
    this.errcode = errcode;
    this.endpoint = endpoint;
  }
}

class TTLockDriver {
  /**
   * @param {object} cfg
   * @param {string} cfg.clientId      TTLock open platform app client id
   * @param {string} cfg.clientSecret  TTLock open platform app client secret
   * @param {string} cfg.username      TTLock account username (the app account the locks are registered to)
   * @param {string} cfg.password      TTLock account password, PLAINTEXT — md5-hashed here before sending
   * @param {string} [cfg.apiBase]     regional API host (default EU)
   * @param {boolean} [cfg.hasGateway] whether a TTLock gateway is installed (enables delete/unlock)
   */
  constructor(cfg = {}) {
    const missing = ['clientId', 'clientSecret', 'username', 'password'].filter((k) => !cfg[k]);
    if (missing.length > 0) {
      throw new TTLockError(
        `TTLockDriver is missing required credentials: ${missing.join(', ')}. ` +
          'Set TTLOCK_CLIENT_ID, TTLOCK_CLIENT_SECRET, TTLOCK_USERNAME and TTLOCK_PASSWORD ' +
          '(these come from an approved developer app on the TTLock open platform — a TTHotel ' +
          'account will not work). Refusing to start rather than silently simulating.'
      );
    }
    this.name = 'ttlock';
    this.clientId = cfg.clientId;
    this.clientSecret = cfg.clientSecret;
    this.username = cfg.username;
    this.password = cfg.password;
    this.apiBase = (cfg.apiBase || DEFAULT_API_BASE).replace(/\/+$/, '');
    this.hasGateway = Boolean(cfg.hasGateway);
    /** @type {{ accessToken: string, refreshToken: string, expiresAt: number } | null} */
    this.token = null;
  }

  async #postForm(path, params) {
    const body = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== null) body.append(k, String(v));
    }
    const res = await fetch(this.apiBase + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
    });
    if (!res.ok) {
      throw new TTLockError(`TTLock ${path} responded HTTP ${res.status}`, { endpoint: path });
    }
    const json = await res.json();
    // Business errors come back HTTP 200 with a non-zero errcode.
    if (json && typeof json.errcode === 'number' && json.errcode !== 0) {
      throw new TTLockError(`TTLock ${path} error ${json.errcode}: ${json.errmsg || 'unknown'}`, {
        errcode: json.errcode,
        endpoint: path,
      });
    }
    return json;
  }

  async #obtainToken() {
    // WELL-KNOWN TRAP: the password must be md5(password) in lowercase hex.
    const md5Password = crypto.createHash('md5').update(this.password).digest('hex').toLowerCase();
    const json = await this.#postForm('/oauth2/token', {
      clientId: this.clientId,
      clientSecret: this.clientSecret,
      grant_type: 'password',
      username: this.username,
      password: md5Password,
    });
    if (!json.access_token) {
      throw new TTLockError('TTLock /oauth2/token returned no access_token', { endpoint: '/oauth2/token' });
    }
    this.token = {
      accessToken: json.access_token,
      refreshToken: json.refresh_token,
      // expires_in is in seconds; renew 5 minutes early.
      expiresAt: Date.now() + (Number(json.expires_in) || 0) * 1000 - 5 * 60 * 1000,
    };
  }

  async #refreshToken() {
    const json = await this.#postForm('/oauth2/token', {
      clientId: this.clientId,
      clientSecret: this.clientSecret,
      grant_type: 'refresh_token',
      refresh_token: this.token.refreshToken,
    });
    if (!json.access_token) {
      throw new TTLockError('TTLock token refresh returned no access_token', { endpoint: '/oauth2/token' });
    }
    this.token = {
      accessToken: json.access_token,
      refreshToken: json.refresh_token || this.token.refreshToken,
      expiresAt: Date.now() + (Number(json.expires_in) || 0) * 1000 - 5 * 60 * 1000,
    };
  }

  async #accessToken() {
    if (!this.token) {
      await this.#obtainToken();
    } else if (Date.now() >= this.token.expiresAt) {
      try {
        await this.#refreshToken();
      } catch {
        // Refresh token expired or revoked — fall back to a fresh grant.
        await this.#obtainToken();
      }
    }
    return this.token.accessToken;
  }

  /** Authenticated v3 call: clientId + accessToken + date (epoch MILLISECONDS) on every request. */
  async #call(path, params = {}) {
    const accessToken = await this.#accessToken();
    return this.#postForm(path, {
      clientId: this.clientId,
      accessToken,
      date: Date.now(),
      ...params,
    });
  }

  async issuePasscode({ lockId, startsAt, endsAt, name }) {
    if (!lockId) throw new TTLockError('issuePasscode: lockId is required');
    const window = computeValidityWindow(startsAt, endsAt);
    const json = await this.#call('/v3/keyboardPwd/get', {
      lockId,
      // 3 = period (time-limited). Offline cloud-generated code: no gateway needed.
      keyboardPwdType: 3,
      keyboardPwdName: name,
      startDate: window.startsAt.getTime(),
      endDate: window.endsAt.getTime(),
    });
    if (!json.keyboardPwd) {
      throw new TTLockError('TTLock /v3/keyboardPwd/get returned no keyboardPwd', {
        endpoint: '/v3/keyboardPwd/get',
      });
    }
    return {
      code: String(json.keyboardPwd),
      simulated: false,
      providerRef: String(json.keyboardPwdId),
      startsAt: window.startsAt.toISOString(),
      endsAt: window.endsAt.toISOString(),
    };
  }

  async revokePasscode({ lockId, providerRef }) {
    if (!this.hasGateway) {
      // Deleting a code pushes to the lock via a gateway. Without one the API
      // call would either fail or, worse, mark it deleted server-side while
      // the lock keeps accepting it. Be explicit instead of pretending.
      return {
        ok: false,
        unsupported: true,
        reason:
          'keyboardPwd/delete requires a TTLock gateway and none is configured (TTLOCK_HAS_GATEWAY). ' +
          'Offline codes expire on their own at the end of their validity window.',
      };
    }
    await this.#call('/v3/keyboardPwd/delete', {
      lockId,
      keyboardPwdId: providerRef,
      deleteType: 2, // 2 = delete via gateway
    });
    return { ok: true };
  }

  async unlock({ lockId }) {
    if (!this.hasGateway) {
      return {
        ok: false,
        unsupported: true,
        reason:
          'Remote unlock requires a TTLock gateway and none is configured (TTLOCK_HAS_GATEWAY).',
      };
    }
    await this.#call('/v3/lock/unlock', { lockId });
    return { ok: true };
  }

  async listPasscodes({ lockId }) {
    const json = await this.#call('/v3/lock/listKeyboardPwd', {
      lockId,
      pageNo: 1,
      pageSize: 100,
    });
    return { simulated: false, passcodes: json.list || [] };
  }

  async getAccessRecords({ lockId }) {
    const json = await this.#call('/v3/lockRecord/list', {
      lockId,
      pageNo: 1,
      pageSize: 50,
    });
    return { simulated: false, records: json.list || [] };
  }
}

module.exports = { TTLockDriver, TTLockError, DEFAULT_API_BASE };
