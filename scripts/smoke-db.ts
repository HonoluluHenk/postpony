/**
 * The database half of `npm run worker:smoke`: the Worker has migrated the `turso dev`
 * database at the given URL; check over HTTP that it refuses what `SessionStore` relies on
 * it to refuse. Exits non-zero on a failed check.
 */
import { createClient, LibsqlError, type InStatement } from '@libsql/client/web';

const [url] = process.argv.slice(2);
if (url === undefined) {
  throw new Error('usage: smoke-db.ts <database url>');
}
const client = createClient({ url });

function insertPostponement(id: string, confirmedProposedDateId: string | null): InStatement {
  return {
    sql: `INSERT INTO postponement (id, club_id, name, status, organizer_team, reopen_count,
        confirmed_proposed_date_id, home_team, guest_team, match_format_name,
        match_format_min_players, match_format_max_players, organizer_captain_password_hash,
        opponent_captain_password_hash, home_player_password_hash, away_player_password_hash,
        opponent_captain_password, home_player_password, away_player_password, created_at)
      VALUES (?, 'club', 'smoke', 'Voting', 'home', 0, ?, 'H', 'G', 'F', 3, 3, '', '', '', '', '', '', '', '')`,
    args: [id, confirmedProposedDateId],
  };
}

function insertPlayer(postponementId: string): InStatement {
  return {
    sql: "INSERT INTO player (id, postponement_id, team_id, name, name_key) VALUES ('p', ?, 'home', 'Ann', 'ann')",
    args: [postponementId],
  };
}

function guard(expected: number, actual: number): InStatement {
  return {
    sql: 'INSERT INTO conflict_guard (expected, actual) VALUES (?, ?)',
    args: [expected, actual],
  };
}

function report(ok: boolean, line: string): void {
  if (ok) {
    console.log(`ok    ${line}`);
    return;
  }
  console.error(`FAIL  ${line}`);
  process.exitCode = 1;
}

/** Each refused batch starts with a valid insert, so a row left over shows a missing rollback. */
async function checkRefused(what: string, statements: InStatement[]): Promise<void> {
  const outcome = await client.batch(statements, 'write').then(
    () => 'accepted',
    (error: unknown) => (error instanceof LibsqlError ? error.code : String(error)),
  );
  report(outcome.startsWith('SQLITE_CONSTRAINT'), `db: ${what} is refused -> ${outcome}`);
  const { rows } = await client.execute('SELECT id FROM postponement');
  report(rows.length === 0, `db: ${what} rolls the batch back -> ${String(rows.length)} rows left`);
}

const steps = await client.execute('SELECT step FROM schema_migration');
report(steps.rows.length > 0, `db: the Worker applied ${String(steps.rows.length)} schema steps`);

await checkRefused('a Player of an unknown Postponement', [
  insertPostponement('smoke-1', null),
  insertPlayer('smoke-9'),
]);
// Deferred: this violation surfaces at COMMIT, not at a statement.
await checkRefused('an unknown confirmed date', [insertPostponement('smoke-1', 'pd-9')]);
await checkRefused('a failed guard', [insertPostponement('smoke-1', null), guard(1, 2)]);

// The same statements without a violation pass, so the refusals above are not about them.
await client.batch(
  [insertPostponement('smoke-1', null), insertPlayer('smoke-1'), guard(1, 1)],
  'write',
);
const players = await client.execute('SELECT id FROM player');
report(players.rows.length === 1, 'db: a valid batch with a passing guard is stored');
