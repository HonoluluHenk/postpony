import type { CaptainAccess } from '../captain/open-as-captain';

/** The Opponent Captain's way in: the opponentCaptain password, scoped to the opponent team. */
export const opponentCaptain: CaptainAccess = {
  passwordParam: 'opponentCaptainPassword',
  passwordHash: (session) => session.opponentCaptainPasswordHash,
  wrongPassword: 'invalid_opponent_captain_password',
};

/** Appends the opponent-captain password to a request URL, preserving any existing query. */
export function withOpponentPassword(url: string, password: string | undefined): string {
  if (!password) {
    return url;
  }
  return `${url}${url.includes('?') ? '&' : '?'}opponentCaptainPassword=${password}`;
}
