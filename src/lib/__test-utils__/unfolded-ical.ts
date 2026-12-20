/** A calendar response's body with its folded lines joined, so a URL reads in one piece. */
export async function unfoldedIcal(response: Response): Promise<string> {
  return (await response.text()).replace(/\r\n /g, '');
}
