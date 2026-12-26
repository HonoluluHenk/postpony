import { describe, expect, test } from 'vitest';
import { appVersion } from '../../lib/app-version';
import { aPlayer, aSession } from '../../lib/__test-utils__/builders';
import { getTranslation, languageOptions } from '../../locales';
import { TOKEN } from './__test-utils__/join-session';
import { JoinPage, type JoinPageProps } from './join';

describe('JoinPage direct render', () => {
  function joinPageProps(overrides: Partial<JoinPageProps> = {}): JoinPageProps {
    return {
      t: (key, params) => getTranslation('en-US', key, params),
      locale: 'en-US',
      isPartial: false,
      baseUrl: 'https://game-scheduler.localhost:3000',
      languageOptions: languageOptions(),
      year: 2026,
      appVersion: appVersion({ version: '1.1.0' }),
      sessionId: 'session-1',
      team: 'home',
      session: aSession({ homeTeam: 'Thun', guestTeam: 'Ostermundigen' }),
      token: TOKEN,
      players: [aPlayer({ id: 'player-1', name: 'Alice' })],
      planningWindowEnded: false,
      dateOffered: true,
      ...overrides,
    };
  }

  test('defaults pending votes to empty, leaving the register action unpolluted', () => {
    const html = (
      JoinPage(joinPageProps()) as {
        toString(): string;
      }
    ).toString();

    expect(html).toContain(`action="/join/session-1/home/register?token=${TOKEN}"`);
  });

  test('the name list goes straight to the name field: its label carries the "or"', () => {
    const html = (
      JoinPage(joinPageProps()) as {
        toString(): string;
      }
    ).toString();

    expect(html).toMatch(
      /<\/fieldset><div class="field label border"><input type="text" id="newPlayerName"/,
    );
    expect(html).toContain('<label for="newPlayerName">Or enter your name</label>');
  });

  test.each([
    ['en-US', 'Your name'],
    ['de-CH', 'Dein Name'],
  ] as const)(
    '%s: with no players listed, the field label does not start with "Or"',
    (locale, label) => {
      const html = (
        JoinPage(
          joinPageProps({
            locale,
            t: (key, params) => getTranslation(locale, key, params),
            players: [],
          }),
        ) as {
          toString(): string;
        }
      ).toString();

      expect(html).toContain(`<label for="newPlayerName">${label}</label>`);
    },
  );

  test('error with players listed: the radio group is invalid, described by the error, and its first radio takes focus', () => {
    const html = (
      JoinPage(
        joinPageProps({
          players: [
            aPlayer({ id: 'player-1', name: 'Alice' }),
            aPlayer({ id: 'player-2', name: 'Bob' }),
          ],
          error: 'Select your name or enter a new one.',
        }),
      ) as {
        toString(): string;
      }
    ).toString();

    expect(html).toContain(
      '<fieldset class="field border radio-group invalid" aria-invalid="true" aria-describedby="join-error">',
    );
    expect(html).toContain('<input type="radio" name="playerId" value="player-1" autofocus=""/>');
    expect(html).toContain('<input type="radio" name="playerId" value="player-2"/>');
    expect(html.match(/autofocus/g)).toHaveLength(1);
  });

  test('error with no players listed: the name field takes focus', () => {
    const html = (
      JoinPage(joinPageProps({ players: [], error: 'Select your name or enter a new one.' })) as {
        toString(): string;
      }
    ).toString();

    expect(html).toMatch(/<input type="text" id="newPlayerName"[^>]* autofocus=""/);
  });

  test('the error is a plain alert: no icon beside the text that already says it', () => {
    const html = (
      JoinPage(joinPageProps({ error: 'Select your name or enter a new one.' })) as {
        toString(): string;
      }
    ).toString();

    expect(html).toContain(
      '<div id="join-error" class="error padding white-text" role="alert"><p>Select your name or enter a new one.</p></div>',
    );
  });

  test('without an error nothing takes focus and nothing is marked invalid', () => {
    const html = (
      JoinPage(joinPageProps()) as {
        toString(): string;
      }
    ).toString();

    expect(html).not.toMatch(/autofocus|aria-invalid|join-error/);
  });
});
