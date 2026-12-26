import { describe, expect, it } from 'vitest';
import { version as packageVersion } from '../../package.json';
import { appVersion } from './app-version';

const COMMIT = '878b1821c0ffee00c0ffee00c0ffee00c0ffee00';
const REPOSITORY = 'https://github.com/HonoluluHenk/postpony';

describe('appVersion', () => {
  it.each([
    ['without a commit', ''],
    ['with a commit', COMMIT],
  ])('names a release by its number and links to its tag, %s', (_case, commit) => {
    expect(appVersion({ version: '1.1.0', commit })).toEqual({
      label: 'v1.1.0',
      url: `${REPOSITORY}/releases/tag/v1.1.0`,
      build: commit || '1.1.0',
    });
  });

  it('adds the short commit to a development build and links to the full one', () => {
    expect(appVersion({ version: '1.1.0-dev', commit: COMMIT })).toEqual({
      label: 'v1.1.0-dev (878b182)',
      url: `${REPOSITORY}/commit/${COMMIT}`,
      build: COMMIT,
    });
  });

  it.each([
    ['missing', ''],
    ['too short', '878b182'],
    ['too long', `${COMMIT}0`],
    ['not a hash', '"><script>alert(1)</script>'],
  ])('links a development build to the repository when its commit is %s', (_case, commit) => {
    expect(appVersion({ version: '1.1.0-dev', commit })).toEqual({
      label: 'v1.1.0-dev',
      url: REPOSITORY,
      build: '1.1.0-dev',
    });
  });

  it.each([{}, { version: '' }])('takes the number from package.json when given %o', (build) => {
    expect(appVersion(build).label).toBe(`v${packageVersion}`);
  });
});
