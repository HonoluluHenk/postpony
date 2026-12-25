/** Appends the organizer password to a request URL, preserving any existing query. */
export function withOrganizerPassword(url: string, organizerPassword: string | undefined): string {
  if (!organizerPassword) {
    return url;
  }
  return `${url}${url.includes('?') ? '&' : '?'}organizerPassword=${organizerPassword}`;
}
