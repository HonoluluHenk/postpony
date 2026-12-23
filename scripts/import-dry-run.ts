/**
 * `npm run db:import-dry-run`: checks that every Postponement stored as a blob in `APP_DB_URL`
 * can move into the tables, without writing to that database. Exits non-zero on a failure.
 */
import { createClient } from '@libsql/client';
import config from '../src/config';
import { importDryRun } from '../src/lib/import-dry-run';

const authToken = config.get('db-auth-token');
const source = createClient({ url: config.get('db-url'), ...(authToken ? { authToken } : {}) });

process.exitCode = await importDryRun(source, console.log);
source.close();
