const express = require('express');
const supertokens = require('supertokens-node');
const { middleware, errorHandler } = require('supertokens-node/framework/express');
const Session = require('supertokens-node/recipe/session');
const Passwordless = require('supertokens-node/recipe/passwordless');
const UserRoles = require('supertokens-node/recipe/userroles');
const UserMetadata = require('supertokens-node/recipe/usermetadata');
const WebAuthn = require('supertokens-node/recipe/webauthn');
const AccountLinking = require('supertokens-node/recipe/accountlinking');
const { verifySession } = require('supertokens-node/recipe/session/framework/express');

const PORT = 3001;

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
    // Account linking is ONLY used to attach a passkey to the user who is
    // already signed in (webauthn signup with shouldTryLinkingWithSessionUser).
    // With no session we never auto-link, so a plain passkey sign-up and a
    // plain phone sign-up remain separate users and nothing is merged
    // implicitly.
    AccountLinking.init({
      shouldDoAutomaticAccountLinking: async (_newAccountInfo, _user, session) => {
        if (session !== undefined) {
          // Phone is already OTP-verified; the passkey email is not verified
          // (we have no email delivery) so don't require verification.
          return { shouldAutomaticallyLink: true, shouldRequireVerification: false };
        }
        return { shouldAutomaticallyLink: false };
      },
    }),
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

app.use(errorHandler());

// eslint-disable-next-line no-unused-vars
app.use((err, _req, res, _next) => {
  console.error('Unhandled error:', err);
  res.status(500).json({ error: 'internal error' });
});

app.listen(PORT, () => {
  console.log(`nightcap auth API listening on :${PORT}`);
});
