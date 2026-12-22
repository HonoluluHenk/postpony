import { describe, expect, it } from 'vitest';
import { type AppLocale, getTranslation } from '../../../locales';
import { StatusChip, type StatusChipProps } from './status-chip';

function render(props: Partial<StatusChipProps> = {}, locale: AppLocale = 'en-US'): string {
  const node: { toString(): string } = (
    <StatusChip
      role="organizer"
      status="Voting"
      planningWindowEnded={false}
      dateOffered
      t={(key, params) => getTranslation(locale, key, params)}
      {...props}
    />
  );
  return node.toString();
}

/** The popup's content under its title. */
function details(html: string): string | undefined {
  return /<p class="chip-details-title">Next steps<\/p>(.*)<\/div>$/.exec(html)?.[1];
}

const ROLES = ['organizer', 'opponent', 'player'] as const;

describe('StatusChip', () => {
  it('is a chip that opens the next steps', () => {
    const html = render();

    expect(html).toMatch(
      /^<button type="button" id="status-chip" class="chip" popovertarget="status-chip-details"><span>Status: Voting<\/span>/,
    );
    expect(html).toContain('<div id="status-chip-details" class="chip-details" popover="auto">');
  });

  it.each([
    [
      'organizer',
      [
        "Send both links under 'Sharing links'.",
        'Wait until the opponent captain accepts a date.',
        'Confirm an accepted date.',
      ],
    ],
    [
      'opponent',
      [
        "Switch off 'Votable' for dates that don't work.",
        "Send your players 'My team invitation link'.",
        "Check 'Accepted' on the dates your team can play, then tell the organizer.",
      ],
    ],
    ['player', ['Vote on each date.', 'The organizer then confirms one date.']],
  ] as const)('numbers the steps of the %s in Voting', (role, steps) => {
    expect(details(render({ role }))?.replaceAll('&#39;', "'")).toBe(
      `<ol class="chip-details-steps">${steps.map((step) => `<li>${step}</li>`).join('')}</ol>`,
    );
  });

  it.each([
    ['organizer', 'Propose dates.'],
    ['opponent', 'Wait until the organizer proposes dates.'],
    ['player', 'Wait until the organizer proposes dates.'],
  ] as const)('gives the %s one step in Draft', (role, step) => {
    expect(details(render({ role, status: 'Draft' }))).toBe(`<p>${step}</p>`);
  });

  it.each(ROLES)('is plain text for the %s in Draft once the Planning Window has ended', (role) => {
    expect(render({ role, status: 'Draft', planningWindowEnded: true })).toBe(
      '<span id="status-chip">Status: Draft</span>',
    );
  });

  it('keeps the steps in Voting after the Planning Window has ended', () => {
    expect(render({ planningWindowEnded: true })).toBe(render());
  });

  it('lists what the organizer can do in Confirmed, in no order', () => {
    expect(details(render({ status: 'Confirmed' }))).toBe(
      '<ul class="chip-details-steps"><li>Export the date to your calendar.</li>'
        + '<li>To change the date, reopen the postponement.</li></ul>',
    );
  });

  it('offers the opponent captain the calendar export in Confirmed', () => {
    expect(details(render({ role: 'opponent', status: 'Confirmed' }))).toBe(
      '<p>Export the date to your calendar.</p>',
    );
  });

  it('is plain text for a player in Confirmed', () => {
    expect(render({ role: 'player', status: 'Confirmed' })).toBe(
      '<span id="status-chip">Status: Confirmed</span>',
    );
  });

  it("starts with the name on the join page's name step", () => {
    expect(details(render({ role: 'player', choosingName: true }))).toBe(
      '<ol class="chip-details-steps"><li>Enter or select your name, then vote on each date.</li>'
        + '<li>The organizer then confirms one date.</li></ol>',
    );
  });

  it('waits for dates on the name step in Draft', () => {
    expect(details(render({ role: 'player', status: 'Draft', choosingName: true }))).toBe(
      '<p>Wait until the organizer proposes dates.</p>',
    );
  });

  it('is plain text for a player without a date to vote on', () => {
    expect(render({ role: 'player', dateOffered: false })).toBe(
      '<span id="status-chip">Status: Voting</span>',
    );
  });

  it('lets the opponent captain wait while the organizer hides every date', () => {
    expect(details(render({ role: 'opponent', dateOffered: false }))).toBe(
      '<p>Wait until the organizer proposes dates.</p>',
    );
  });

  it('starts with showing a date while the organizer hides every one', () => {
    const steps = details(render({ dateOffered: false }));

    expect(steps).toMatch(
      /^<ol class="chip-details-steps"><li>Show a date\.<\/li><li>Send both links/,
    );
    expect(steps?.match(/<li>/g)).toHaveLength(4);
    expect(render({ dateOffered: false }, 'de-CH')).toContain('<li>Blende einen Termin ein.</li>');
  });

  it('names no calendar export the page does not offer', () => {
    expect(details(render({ status: 'Confirmed', dateOffered: false }))).toBe(
      '<p>To change the date, reopen the postponement.</p>',
    );
    expect(render({ role: 'opponent', status: 'Confirmed', dateOffered: false })).toBe(
      '<span id="status-chip">Status: Confirmed</span>',
    );
  });

  it('speaks German', () => {
    const html = render({}, 'de-CH');

    expect(html).toContain('<p class="chip-details-title">Nächste Schritte</p>');
    expect(html).toContain('<li>Schick beide Links unter «Links zum Teilen» weiter.</li>');
  });
});
