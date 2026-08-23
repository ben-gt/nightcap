const express = require('express');
const supertokens = require('supertokens-node');
const { middleware, errorHandler } = require('supertokens-node/framework/express');
const Session = require('supertokens-node/recipe/session');
const Passwordless = require('supertokens-node/recipe/passwordless');
const UserRoles = require('supertokens-node/recipe/userroles');
const UserMetadata = require('supertokens-node/recipe/usermetadata');
const { verifySession } = require('supertokens-node/recipe/session/framework/express');

const PORT = 3001;

supertokens.init({
  framework: 'express',
  supertokens: {
    connectionURI: process.env.SUPERTOKENS_CONNECTION_URI || 'http://supertokens:3567',
    apiKey: process.env.SUPERTOKENS_API_KEY,
  },
  appInfo: {
    appName: 'Roadside Rooms',
    apiDomain: process.env.API_DOMAIN || 'https://nightcap.gnrl.tech',
    websiteDomain: process.env.WEBSITE_DOMAIN || 'https://nightcap.gnrl.tech',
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
