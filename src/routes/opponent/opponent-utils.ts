/** Appends the opponent-captain password to a request URL, preserving any existing query. */
export function withOpponentPassword(url: string, password: string | undefined): string {
  if (!password) {
    return url;
  }
  return `${url}${url.includes('?') ? '&' : '?'}opponentCaptainPassword=${password}`;
}
