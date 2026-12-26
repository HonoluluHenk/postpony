import { aSession } from '../../../lib/__test-utils__/builders';
import { hashPassword } from '../../../lib/crypto-utils';

/** The Player Password both teams of a seeded Postponement share. */
export const TOKEN = 'player-pw';

export async function seedSession(
  overrides: Parameters<typeof aSession>[0] = {},
  build: typeof aSession = aSession,
): Promise<ReturnType<typeof aSession>> {
  return build({
    homePlayerPasswordHash: await hashPassword(TOKEN),
    awayPlayerPasswordHash: await hashPassword(TOKEN),
    ...overrides,
  });
}
