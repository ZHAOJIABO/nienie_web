import { fileURLToPath } from 'node:url';
import { Store } from './db.mjs';
import { setAdmin } from './admin.mjs';

const [action, username, extra] = process.argv.slice(2);
if (!['grant','revoke'].includes(action) || !username || extra) {
  console.error('Usage: node server/admin-cli.mjs grant|revoke <existing-username>');
  process.exit(1);
}
const store = new Store(process.env.SQUISHY_DB || fileURLToPath(new URL('data/app.db', import.meta.url)));
try {
  const user = store.findUserByUsername(username);
  if (!user) throw Error('Unknown user. Register and verify ownership first.');
  setAdmin(store, user, action === 'grant');
  console.log(`${action}: ${user.username}. Previous sessions invalidated. Sign in again.`);
} finally { store.close(); }
