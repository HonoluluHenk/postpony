---
name: app-route-handlers
description: How route handlers, routers, and the App wrapper work in this project (PostPony). Use when adding or changing a Hono route, a JSX view, or a request handler, or when you need the App API (requireParam, failure/notFound, isPartial, render, t) or the guard patterns for captain and invited-participant routes.
---

# PostPony Route Handlers

This skill documents the project-specific conventions layered on top of Hono. For HTMX behaviour use the
`htmx-guidance` skill.

## When to Use This Skill

Use this skill whenever you need to:

- Add or modify a route handler (`*-get.ts` / `*-post.ts`) or its `.tsx` view component.
- Create or mount a router.
- Read/validate request params, queries, or bodies.
- Signal an error to the UI, or branch on full-page vs HTMX fragment rendering.
- Add or change a captain route (`/edit`, `/opponent`).
- Add an invited-participant route that reuses the join guards.

## The `App` wrapper

Handlers never take a raw Hono `Context`. They take an `App`
(`src/app.ts`) that wraps the context. Signature:

```ts
export function handleThingGet(app: App): Response | Promise<Response> { ...
}
```

Key members:

- `app.c` — the underlying Hono `Context` (use `app.c.req.query(...)`,
  `app.c.html(...)`, `app.c.redirect(...)`, etc.).
- `app.t(key, params?)` — localized string; `key` is typed as `TranslationKeys`
  (see the `app-localization` skill).
- `app.isPartial` — `true` when the request carries `HX-Request`. Render a fragment when partial, the full layout otherwise.
- `app.locale` — the resolved `AppLocale` (`'de-CH' | 'fr-CH' | 'it-CH' | 'en-US'`). Use it directly (e.g. for `formatLocalizedDateTime`, `parseLocaleDateTime`, `formatIsoToLocaleTokens`) — there is no `toIntlLocale` mapping anymore.
- `app.render(component)` — renders a `JSX.Element` to an HTML string via `.toString()`. The `ViewContext` (`t`, `locale`, `languageOptions`, `inputFormat`, `isPartial`, `baseUrl`) is available via `app.view` and passed as props to components. Use `pageLayout(view, content, title?)` from `src/routes/layouts/main.tsx` to handle partial vs full-page rendering. See [ADR 0019](../../../docs/adr/0019-jsx-templates.md).
- `app.requireParam(name)` / `app.requireParam(name, transform)` — reads a path param, throwing a localized `missing_param` failure if absent; the second form maps the value (e.g. to a number).
- `app.clock()` — this request's `AppClock` (`src/lib/clock.ts`): `today()` and `wallClock()` in Europe/Zurich, `now()` the instant. The only way a handler or view reads the time; pass the value on to helpers (`buildEditPartialsData(session, locale, app.clock().today())`). The e2e server may give a request a fixed clock (ADR-0034).
- `app.clickTT` — click-tt as a port (`ClickTT`, `src/lib/click-tt-scraper.ts`): `await app.clickTT.fetchMatches(championship, group, teamtable)`. The only way a handler reaches click-tt; the scraper exports no free scraping function. A spec passes a fake: `createApp({ clickTT })` with `fakeClickTT()` (`src/lib/__test-utils__/click-tt.ts`, ADR-0036).
- `app.store` — the session store (`SessionStore` interface). Use `await app.store.get(id)` to read `{ session, loaded }`, `await app.store.save(updated, loaded)` to write a change back and `await app.store.create(session)` to insert a new one. See `src/lib/session-store.ts` for the interface and its one implementation, `SqliteSessionStore` (specs run it on `:memory:`).

### Signalling errors

Do **not** build error responses by hand. Throw via these `App` helpers; the
`onError` handler in `src/build-app.tsx` turns them into the right UI response (for an HTMX request `#error-container`, routed there by `HX-Retarget`; otherwise the error page):

- `app.failure(message, status = 400)` → `AppError`; **returns `never`**, so code after an `if (!parsed) { app.failure(...) }` guard type-narrows to defined — useful for "unreachable" branches after validation.
- `app.notFound(message?)` → `StateError` (404)
- `app.internal(message?)` → `InternalError` (500)

Always pass localized messages, e.g. `app.failure(app.t('join_invalid_team'), 400)`.

## Routers and wiring

Routers are built with the shared factory and mounted in `src/index.ts`:

```ts
// src/routes/join/router.ts
import { factory, handleAppRequest } from '../../lib/hono-factory';

const joinRouter = factory.createApp();
joinRouter.post('/:id/:team/register', handleAppRequest(handleJoinRegisterPost));
joinRouter.get('/:id/:team', handleAppRequest(handleJoinGet));
export default joinRouter;
```

- `handleAppRequest(fn)` adapts an `App`-based handler into a Hono handler by calling `App.create(c)` — always wrap handlers with it.
- Register more specific routes **before** less specific ones (e.g.
  `/:id/:team/vote` before `/:id/:team`).
- Mount the router in `src/index.ts` with `app.route('/join', joinRouter)`.
- File naming: handlers and their JSX components typically share a `.tsx` file (e.g. `create-get.tsx`, `edit-id-get.tsx`); shared partials are separate `.tsx` files in the same directory.
- **Partial vs initial render**: the edit page's initial template (`edit.tsx`)
  must render every UI element that the HTMX partials (`proposed-dates-section.tsx`,
  `team-section.tsx`, etc.) render. Tests load the page fresh — they never run an HTMX request first. If a toggle or control only exists in the partial, it is invisible on page load.
- **Second page regions**: an answer that also updates an element outside the swap target (page head, status announcement, error container) wraps it in `HxPartial` (`src/routes/partials/hx-partial.tsx`); a new region adds its id to `SecondRegionId`. Render the wrapper only when `app.isPartial`; the full page renders the same component bare.

## Captain routes

Both captains' routes (`/edit`, `/opponent`) share the code in `src/routes/captain/`. Each captain is a typed role set-up (`CaptainRole`): the Captain Password, the wording of a wrong one and of the Confirmed lock, and the page renderer. They are `organizerCaptain` (`src/routes/edit/id/render-edit-partials.tsx`) and `opponentCaptain` (`src/routes/opponent/render-opponent.tsx`).

- **GET**: `const { session } = await openAsCaptain(app, role)`. It answers an unknown id with 404 and a missing or wrong Captain Password with 403. The Organizer's calendar export is the one captain route without it (accepted risk R8, arc42 §11.1).
- **POST**: `runCaptainCommand(app, role, (rules, session) => outcome)`. The module opens the Postponement, saves, renders and rewords the Confirmed lock (409). The handler parses the request, calls one rule and returns the outcome:
  - `{ kind: 'changed', session, message?, extras? }`: saved unless `session` is the very object that was loaded, answered with 200. An action without effect returns the loaded `session`, so nothing is saved. `message` is the one polite announcement.
  - `{ kind: 'refused', extras }`: a form to correct. Nothing is saved, answered with 400; `extras` carry the field errors and what was typed.
- `extras` are typed against the role's own page props. A refusal without a form to correct (409) is thrown with `app.failure`.

## Invited-participant guard pattern

Routes for token-gated participants reuse the guards in
`src/routes/join/join-utils.ts` (see [ADR 0013](../../../docs/adr/0013-join-participant-identity.md)):

- `requireTeam(app): 'home' | 'away'` — validates the `:team` path param.
- `await requireSessionAndToken(app): Promise<JoinContext>` — resolves the session via `app.store.get(id)` and verifies `?token=` against `invitationPasswordHash`. Async — always `await` it.

Reuse these for any future invited-participant route instead of re-implementing token/team checks.
