import type { CaptainAccess } from '../../captain/open-as-captain';

/** The Organizer's way in: the organizerCaptain password, which gives full edit access. */
export const organizerCaptain: CaptainAccess = {
  passwordParam: 'organizerPassword',
  passwordHash: (session) => session.organizerCaptainPasswordHash,
  wrongPassword: 'invalid_organizer_password',
};

/** Appends the organizer password to a request URL, preserving any existing query. */
export function withOrganizerPassword(url: string, organizerPassword: string | undefined): string {
  if (!organizerPassword) {
    return url;
  }
  return `${url}${url.includes('?') ? '&' : '?'}organizerPassword=${organizerPassword}`;
}
