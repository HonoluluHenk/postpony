import { type Client, createClient, type InValue } from '@libsql/client';
import { beforeEach, describe, expect, test } from 'vitest';
import { POSTPONEMENT_STATUSES, TEAMS, VENUE_OCCUPANCY_LIMITS, VOTE_TYPES } from './models';
import { SqliteSessionStore } from './session-store';

type Row = Readonly<Record<string, InValue>>;
type Table = 'postponement' | 'player' | 'venue' | 'proposed_date' | 'vote';

const POSTPONEMENT: Row = {
  id: 's-1',
  club_id: 'club',
  name: 'Thun - Bern',
  status: 'Voting',
  organizer_team: 'home',
  reopen_count: 0,
  home_team: 'Thun',
  guest_team: 'Bern',
  match_format_name: 'Best of 5',
  match_format_min_players: 3,
  match_format_max_players: 3,
  organizer_captain_password_hash: 'h1',
  opponent_captain_password_hash: 'h2',
  home_player_password_hash: 'h3',
  away_player_password_hash: 'h4',
  opponent_captain_password: 'p1',
  home_player_password: 'p2',
  away_player_password: 'p3',
  created_at: '2026-12-01T10:00:00.000Z',
};
const PLAYER: Row = {
  id: 'pl-1',
  postponement_id: 's-1',
  team_id: 'home',
  name: 'Ann',
  name_key: 'ann',
};
const VENUE: Row = {
  venue_number: 1,
  postponement_id: 's-1',
  name: 'Turnhalle',
  short_name: 'TH',
  address: 'Weg 1',
  postal_code: '3600',
  city: 'Thun',
};
const PROPOSED_DATE: Row = {
  id: 'pd-1',
  postponement_id: 's-1',
  starts_at: '2026-12-10T20:00:00',
  ends_at: '2026-12-10T22:00:00',
  proposer_id: 'organizer',
  votable: 1,
  opponent_votable: 1,
  accepted: 0,
};
const VOTE: Row = {
  id: 'v-1',
  postponement_id: 's-1',
  proposed_date_id: 'pd-1',
  participant_id: 'pl-1',
  type: 'Yes',
};

function insertInto(table: Table, row: Row): { sql: string; args: InValue[] } {
  const columns = Object.keys(row);
  return {
    sql: `INSERT INTO ${table} (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`,
    args: Object.values(row),
  };
}

function guard(expected: number, actual: number | null): { sql: string; args: InValue[] } {
  return {
    sql: 'INSERT INTO conflict_guard (expected, actual) VALUES (?, ?)',
    args: [expected, actual],
  };
}

describe('Postponement tables', () => {
  let client: Client;

  async function ids(table: Table): Promise<unknown[]> {
    const { rows } = await client.execute(`SELECT * FROM ${table}`);
    return rows.map((row) => row['id'] ?? row['venue_number']);
  }

  /** A migrated database holding one Postponement with one row in every child table. */
  beforeEach(async () => {
    client = createClient({ url: ':memory:' });
    await new SqliteSessionStore(client).migrate();
    await client.batch(
      [
        insertInto('postponement', POSTPONEMENT),
        insertInto('player', PLAYER),
        insertInto('venue', VENUE),
        insertInto('proposed_date', PROPOSED_DATE),
        insertInto('vote', VOTE),
      ],
      'write',
    );
  });

  describe('closed sets', () => {
    test.each<[string, Table, Row, RegExp]>([
      ['status', 'postponement', { ...POSTPONEMENT, id: 's-2', status: 'Open' }, /CHECK.*status/],
      [
        'organizer team',
        'postponement',
        { ...POSTPONEMENT, id: 's-2', organizer_team: 'guest' },
        /CHECK.*organizer_team/,
      ],
      ['team', 'player', { ...PLAYER, id: 'pl-2', team_id: 'guest' }, /CHECK.*team_id/],
      ['vote type', 'vote', { ...VOTE, id: 'v-2', type: 'Maybe' }, /CHECK.*type/],
      [
        'Venue Occupancy Limit',
        'proposed_date',
        { ...PROPOSED_DATE, id: 'pd-2', venue_occupancy_limit: 5 },
        /CHECK.*venue_occupancy_limit/,
      ],
      [
        'votable flag',
        'proposed_date',
        { ...PROPOSED_DATE, id: 'pd-2', votable: 2 },
        /CHECK.*: votable/,
      ],
      [
        'opponent votable flag',
        'proposed_date',
        { ...PROPOSED_DATE, id: 'pd-2', opponent_votable: 2 },
        /CHECK.*opponent_votable/,
      ],
      [
        'accepted flag',
        'proposed_date',
        { ...PROPOSED_DATE, id: 'pd-2', accepted: 2 },
        /CHECK.*accepted/,
      ],
    ])('refuses an unknown %s', async (_what, table, row, message) => {
      await expect(client.execute(insertInto(table, row))).rejects.toThrow(message);
    });

    test('accept every member the model knows', async () => {
      await client.batch(
        [
          ...POSTPONEMENT_STATUSES.map((status) => ({
            sql: 'UPDATE postponement SET status = ?',
            args: [status],
          })),
          ...TEAMS.flatMap((team) => [
            { sql: 'UPDATE postponement SET organizer_team = ?', args: [team] },
            { sql: 'UPDATE player SET team_id = ?', args: [team] },
          ]),
          ...VOTE_TYPES.map((type) => ({ sql: 'UPDATE vote SET type = ?', args: [type] })),
          ...VENUE_OCCUPANCY_LIMITS.map((limit) => ({
            sql: 'UPDATE proposed_date SET venue_occupancy_limit = ?',
            args: [limit],
          })),
        ],
        'write',
      );

      const { rows } = await client.execute('SELECT venue_occupancy_limit FROM proposed_date');
      expect(rows).toMatchObject([{ venue_occupancy_limit: VENUE_OCCUPANCY_LIMITS.at(-1) }]);
    });
  });

  describe('references', () => {
    test.each<[string, Table, Row]>([
      ['a Vote for an unknown Proposed Date', 'vote', { ...VOTE, proposed_date_id: 'pd-9' }],
      ['a Vote by an unknown Player', 'vote', { ...VOTE, participant_id: 'pl-9' }],
      ['a Player of an unknown Postponement', 'player', { ...PLAYER, postponement_id: 's-9' }],
      ['a venue of an unknown Postponement', 'venue', { ...VENUE, postponement_id: 's-9' }],
      [
        'a Proposed Date of an unknown Postponement',
        'proposed_date',
        { ...PROPOSED_DATE, postponement_id: 's-9' },
      ],
    ])('refuse %s', async (_what, table, row) => {
      await client.execute('DELETE FROM vote');

      await expect(client.execute(insertInto(table, row))).rejects.toThrow(/FOREIGN KEY/);
    });

    test("refuse a Vote on another Postponement's Player and Proposed Date", async () => {
      await client.execute(insertInto('postponement', { ...POSTPONEMENT, id: 's-2' }));

      await expect(
        client.execute(insertInto('vote', { ...VOTE, id: 'v-2', postponement_id: 's-2' })),
      ).rejects.toThrow(/FOREIGN KEY/);
    });

    test('refuse a confirmed date the Postponement does not have', async () => {
      await expect(
        client.batch(
          ["UPDATE postponement SET name = 'x', confirmed_proposed_date_id = 'pd-9'"],
          'write',
        ),
      ).rejects.toMatchObject({ code: 'SQLITE_CONSTRAINT' });

      const { rows } = await client.execute('SELECT name FROM postponement');
      expect(rows).toMatchObject([{ name: 'Thun - Bern' }]);
    });

    test('refuse to delete the confirmed date', async () => {
      await client.execute("UPDATE postponement SET confirmed_proposed_date_id = 'pd-1'");

      await expect(client.execute('DELETE FROM proposed_date')).rejects.toThrow(/FOREIGN KEY/);
    });

    test('let one batch delete the confirmed date before it clears the reference', async () => {
      await client.execute("UPDATE postponement SET confirmed_proposed_date_id = 'pd-1'");

      await client.batch(
        ['DELETE FROM proposed_date', 'UPDATE postponement SET confirmed_proposed_date_id = NULL'],
        'write',
      );

      expect(await ids('proposed_date')).toEqual([]);
    });
  });

  describe('uniqueness', () => {
    test('refuses a second Vote of one Participant on one date', async () => {
      await expect(
        client.execute(insertInto('vote', { ...VOTE, id: 'v-2', type: 'No' })),
      ).rejects.toThrow(/UNIQUE.*vote/);
    });

    test('refuses a second Player with the same name key in a team, not in the other team', async () => {
      await expect(
        client.execute(insertInto('player', { ...PLAYER, id: 'pl-2', name: 'ANN' })),
      ).rejects.toThrow(/UNIQUE.*name_key/);

      await client.execute(insertInto('player', { ...PLAYER, id: 'pl-2', team_id: 'away' }));
      expect(await ids('player')).toEqual(['pl-1', 'pl-2']);
    });
  });

  describe('cascades', () => {
    test.each<[string, Table]>([
      ['a Player takes their Votes along', 'player'],
      ['a Proposed Date takes its Votes along', 'proposed_date'],
    ])('deleting %s', async (_what, table) => {
      await client.execute(`DELETE FROM ${table}`);

      expect(await ids('vote')).toEqual([]);
      expect(await ids('postponement')).toEqual(['s-1']);
    });

    test('deleting a Postponement empties every child table', async () => {
      await client.execute("UPDATE postponement SET confirmed_proposed_date_id = 'pd-1'");

      await client.execute('DELETE FROM postponement');

      for (const table of ['player', 'venue', 'proposed_date', 'vote'] as const) {
        expect(await ids(table)).toEqual([]);
      }
    });
  });

  describe('conflict_guard', () => {
    test.each<[string, number | null]>([
      ['a stale value', 2],
      ['a missing row', null],
    ])('aborts the whole batch on %s', async (_what, actual) => {
      await expect(
        client.batch(
          [
            'DELETE FROM vote',
            guard(1, actual),
            insertInto('player', { ...PLAYER, id: 'pl-2', name_key: 'bea' }),
          ],
          'write',
        ),
      ).rejects.toMatchObject({
        code: 'SQLITE_CONSTRAINT',
        message: expect.stringContaining('conflict'),
      });

      expect(await ids('vote')).toEqual(['v-1']);
      expect(await ids('player')).toEqual(['pl-1']);
    });

    test('lets the batch through when the value is the expected one', async () => {
      await client.batch([guard(1, 1), 'DELETE FROM vote'], 'write');

      expect(await ids('vote')).toEqual([]);
    });
  });
});
