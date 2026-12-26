import { version as packageVersion } from '../../package.json';

const REPOSITORY_URL = 'https://github.com/HonoluluHenk/postpony';
/** A full commit hash, as `git rev-parse HEAD` prints it. */
export const FULL_COMMIT = /^[0-9a-f]{40}$/;

/** Which build a page comes from: the text it shows and the page of its code on GitHub. */
export interface AppVersion {
  readonly label: string;
  readonly url: string;
  /** Tells two deploys apart: the full commit, or the version number when it is not known. */
  readonly build: string;
}

export interface Build {
  /** `X.Y.Z` for a release, `X.Y.Z-dev` otherwise. Empty or absent: the number in `package.json`. */
  readonly version?: string;
  /** The full 40-character hash. Anything else counts as not known. */
  readonly commit?: string;
}

export function appVersion({ version = '', commit = '' }: Build): AppVersion {
  const number = version || packageVersion;
  const label = `v${number}`;
  const commitKnown = FULL_COMMIT.test(commit);
  const build = commitKnown ? commit : number;

  if (!number.endsWith('-dev')) {
    return { label, url: `${REPOSITORY_URL}/releases/tag/${label}`, build };
  }
  if (!commitKnown) {
    return { label, url: REPOSITORY_URL, build };
  }
  // Cut here, not by git: shallow and full clones abbreviate the same hash differently.
  return {
    label: `${label} (${commit.slice(0, 7)})`,
    url: `${REPOSITORY_URL}/commit/${commit}`,
    build,
  };
}
