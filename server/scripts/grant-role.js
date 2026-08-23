// Grant a role to a user identified by phone number.
//
//   docker compose exec api node scripts/grant-role.js +61400000000 vendor
//
// Creates the role if it does not exist yet. The frontend maps the
// "vendor" (or "admin") role to `isVendor`, which gates /admin/*.
const supertokens = require('supertokens-node');
const Session = require('supertokens-node/recipe/session');
const Passwordless = require('supertokens-node/recipe/passwordless');
const UserRoles = require('supertokens-node/recipe/userroles');
const UserMetadata = require('supertokens-node/recipe/usermetadata');

const [phoneNumber, role] = process.argv.slice(2);
if (!phoneNumber || !role) {
  console.error('Usage: node scripts/grant-role.js <phoneNumber E.164> <role>');
  process.exit(1);
}

supertokens.init({
  supertokens: {
    connectionURI: process.env.SUPERTOKENS_CONNECTION_URI || 'http://supertokens:3567',
    apiKey: process.env.SUPERTOKENS_API_KEY,
  },
  appInfo: {
    appName: 'Roadside Rooms',
    apiDomain: process.env.API_DOMAIN || 'https://nightcap.gnrl.tech',
    websiteDomain: process.env.WEBSITE_DOMAIN || 'https://nightcap.gnrl.tech',
    apiBasePath: '/api/auth',
  },
  recipeList: [Passwordless.init({ contactMethod: 'PHONE', flowType: 'USER_INPUT_CODE' }), Session.init(), UserRoles.init(), UserMetadata.init()],
});

(async () => {
  const users = await supertokens.listUsersByAccountInfo('public', { phoneNumber });
  if (users.length === 0) {
    console.error(`No user found with phone ${phoneNumber} — log in once first.`);
    process.exit(1);
  }
  await UserRoles.createNewRoleOrAddPermissions(role, []);
  const result = await UserRoles.addRoleToUser('public', users[0].id, role);
  console.log(`Granted role "${role}" to ${phoneNumber} (user ${users[0].id}):`, result.status);
  process.exit(0);
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
