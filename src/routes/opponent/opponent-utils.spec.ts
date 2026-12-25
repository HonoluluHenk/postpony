import { describe, expect, test } from 'vitest';
import { withOpponentPassword } from './opponent-utils';

describe('withOpponentPassword', () => {
  test('appends the password to a URL without an existing query', () => {
    expect(withOpponentPassword('/opponent/1', 'pw')).toBe(
      '/opponent/1?opponentCaptainPassword=pw',
    );
  });

  test('appends the password to a URL with an existing query', () => {
    expect(withOpponentPassword('/opponent/1/votable?proposedDateId=pd-1', 'pw')).toBe(
      '/opponent/1/votable?proposedDateId=pd-1&opponentCaptainPassword=pw',
    );
  });

  test('leaves the URL unchanged when the password is absent', () => {
    expect(withOpponentPassword('/opponent/1', undefined)).toBe('/opponent/1');
    expect(withOpponentPassword('/opponent/1?sort=date', '')).toBe('/opponent/1?sort=date');
  });
});
