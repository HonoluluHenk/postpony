import { E2E_COMMIT } from './fixed-version';
import type { APIResponse, Page } from '@playwright/test';
import { isoToLocaleTokens } from './pages/locale-tokens';

interface FormSubmission {
  /** Where the form posts: its `hx-post`, else its `action`. */
  readonly target: string;
  readonly fields: readonly (readonly [name: string, value: string])[];
}

/**
 * What a browser would submit for the first form matching `selector` in
 * `html`. The markup is parsed off-screen (`DOMParser`), so nothing loads or
 * renders. A CSS selector, because no rendered page exists to query by role.
 */
async function formSubmission(page: Page, html: string, selector: string): Promise<FormSubmission> {
  return page.evaluate(
    ([markup, formSelector]) => {
      const form = new DOMParser()
        .parseFromString(markup, 'text/html')
        .querySelector<HTMLFormElement>(formSelector);
      if (!form) {
        throw new Error(`no form matches ${formSelector}`);
      }
      return {
        target: form.getAttribute('hx-post') ?? form.getAttribute('action') ?? '',
        fields: Array.from(new FormData(form), ([name, value]) => [
          name,
          typeof value === 'string' ? value : '',
        ]),
      };
    },
    [html, selector] as const,
  );
}

async function htmlOf(response: APIResponse, step: string): Promise<string> {
  if (!response.ok()) {
    throw new Error(
      `seeding a session failed at the ${step}: ${response.status()} ${response.url()}`,
    );
  }
  return response.text();
}

function urlEncoded(fields: FormSubmission['fields']): string {
  return new URLSearchParams(fields.map(([name, value]) => [name, value])).toString();
}

/**
 * Mints a Postponement with the requests the scrape wizard's last step and the
 * "Add proposed date" form send, without rendering a page: the forms come from
 * the server's own HTML, so the seeded data is what a click-through produces.
 * Returns the edit URL. The wizard's screens are tested in
 * `scraping-flow.e2e.ts`; every other test only needs the result.
 *
 * @param matchesUrl the wizard's Matches step for the team
 * @param matchDate the Match to postpone, by its click-tt date (`dd.mm.yyyy`)
 * @param dates the Proposed Dates to add, ISO (`YYYY-MM-DDTHH:mm`)
 * @param guestTeam another name for the guest team, such as a long one no fixture has
 */
export async function seedSession(
  page: Page,
  matchesUrl: string,
  matchDate: string,
  dates: readonly string[],
  guestTeam?: string,
): Promise<string> {
  // Raw requests carry no Accept-Language; send the browser's, so the server
  // resolves the same locale as for a click.
  const language = { 'Accept-Language': await page.evaluate(() => navigator.language) };
  const form = { ...language, 'Content-Type': 'application/x-www-form-urlencoded' };

  const matches = await htmlOf(
    await page.request.get(matchesUrl, { headers: language }),
    'Matches step',
  );
  const match = await formSubmission(
    page,
    matches,
    `form[action="/create/scrape/match"]:has(input[name="date"][value="${matchDate}"])`,
  );
  const created = await page.request.post(match.target, {
    headers: form,
    data: urlEncoded(
      match.fields.map(([name, value]) => [
        name,
        name === 'guestTeam' ? (guestTeam ?? value) : value,
      ]),
    ),
    maxRedirects: 0,
  });
  const editUrl = created.headers()['location'];
  if (created.status() !== 302 || editUrl === undefined) {
    throw new Error(
      `seeding a session failed at the match selection (${matchDate}): ${created.status()} ${created.url()}`,
    );
  }

  // What HTMX sends: without it the server answers with the full page, which no form asks for.
  const htmx = {
    ...form,
    'HX-Request': 'true',
    'PostPony-Build': E2E_COMMIT,
    'HX-Current-URL': new URL(editUrl, created.url()).href,
  };
  for (const date of dates) {
    // Each load carries the form's defaults for the next date.
    const edit = await htmlOf(await page.request.get(editUrl, { headers: language }), 'edit page');
    const lang = /<html lang="([^"]+)"/.exec(edit)?.[1] ?? null;
    const addDate = await formSubmission(page, edit, 'form:has(input[name="proposedDateTime"])');
    const fields = addDate.fields.map(([name, value]) =>
      name === 'proposedDateTime'
        ? ([name, isoToLocaleTokens(lang, date)] as const)
        : ([name, value] as const),
    );
    await htmlOf(
      await page.request.post(addDate.target, { headers: htmx, data: urlEncoded(fields) }),
      `Proposed Date ${date}`,
    );
  }
  return editUrl;
}

/** The opponent team's invite link, read from the opponent captain page without showing it. */
export async function opponentTeamInviteHref(
  page: Page,
  opponentCaptainHref: string,
): Promise<string | null> {
  const html = await htmlOf(await page.request.get(opponentCaptainHref), 'opponent captain page');
  return page.evaluate(
    (markup) =>
      new DOMParser()
        .parseFromString(markup, 'text/html')
        .querySelector('a[href*="/away?token="]')
        ?.getAttribute('href') ?? null,
    html,
  );
}
