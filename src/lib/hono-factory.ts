import type { Context } from 'hono';
import { createFactory } from 'hono/factory';
import { App } from '../app';
import type { AppLocale } from '../locales';
import type { AppVersion } from './app-version';
import type { ClickTT } from './click-tt-scraper';
import type { AppClock } from './clock';
import type { SessionStore } from './session-store';

export interface HonoEnv {
  Variables: {
    locale: AppLocale;
    sessionStore: SessionStore;
    /** The app's click-tt, set by `buildApp`. */
    clickTT: ClickTT;
    /** This request's clock, set by `buildApp`. */
    clock: AppClock;
    /** The running build, set by `buildApp`. */
    appVersion: AppVersion;
  };
}

export const factory = createFactory<HonoEnv>();

export function handleAppRequest(handler: (app: App) => Response | Promise<Response>) {
  return async (c: Context<HonoEnv>): Promise<Response> => {
    return handler(
      App.create(c, c.get('sessionStore'), c.get('clickTT'), c.get('clock'), c.get('appVersion')),
    );
  };
}
