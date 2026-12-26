import { factory } from '../hono-factory';
import { HxRequestHeader, HxResponseHeader } from '../hx-headers';

/**
 * A tab that was open during a deploy still runs the old scripts, which may not
 * understand the new answers. Every htmx request names the build of its page; when that is
 * not the running one, the browser loads the page anew. A page from before this check
 * names none and counts as old (ADR-0037).
 */
export const stalePageMiddleware = factory.createMiddleware(async (c, next) => {
  const isHtmx = c.req.header(HxRequestHeader.Request) !== undefined;
  if (!isHtmx || c.req.header(HxRequestHeader.Build) === c.get('appVersion').build) {
    return next();
  }

  // Not HX-Refresh: the user goes to the page or sort order they asked for.
  if (c.req.method === 'GET') {
    const { pathname, search } = new URL(c.req.url);
    c.header(HxResponseHeader.Redirect, pathname + search);
    return c.body(null);
  }

  await next();
  // htmx looks at HX-Refresh first, so it would hide where the change sends the browser.
  if (!c.res.headers.has(HxResponseHeader.Redirect)) {
    c.header(HxResponseHeader.Refresh, 'true');
  }
});
