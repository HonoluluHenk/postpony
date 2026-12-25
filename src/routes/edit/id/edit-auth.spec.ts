import { describe, expect, test } from 'vitest';
import { withOrganizerPassword } from './edit-auth';

describe('withOrganizerPassword', () => {
  test('appends the password to a URL without an existing query', () => {
    expect(withOrganizerPassword('/edit/1', 'pw')).toBe('/edit/1?organizerPassword=pw');
  });

  test('appends the password to a URL with an existing query', () => {
    expect(withOrganizerPassword('/edit/1/proposed-date-delete?proposedDateId=pd-1', 'pw')).toBe(
      '/edit/1/proposed-date-delete?proposedDateId=pd-1&organizerPassword=pw',
    );
  });

  test('leaves the URL unchanged when the password is absent', () => {
    expect(withOrganizerPassword('/edit/1', undefined)).toBe('/edit/1');
    expect(withOrganizerPassword('/edit/1?sort=date', '')).toBe('/edit/1?sort=date');
  });
});
