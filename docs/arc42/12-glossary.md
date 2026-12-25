# 12. Glossary

The ubiquitous language is maintained in [`GLOSSARY.md`](../../GLOSSARY.md) — the canonical glossary of domain terms (Postponement, Match, Match Format, Organizer, Opponent Captain, Captain Password, Player Password, Player, Participant, Proposed Date, Opponent Votable, Accepted, Clash, Venue, Venue Occupancy, Venue Occupancy Limit, Vote, Status, click-tt Team Identity, Fixture Mode, Selection Window, Planning Window, iCal Export, Club, Locale, and their _Avoid_ anti-terms).

Terms specific to the architecture (not domain vocabulary):

- **Partial / initial render** — an HTMX fragment swap vs a full-page render; a partial must never render an element absent from the initial template.
- **Seam** — an overridable point of non-determinism (`newId`/`now`, `SessionStore`, scraper fixture loading) that tests substitute.
- **Fixture mode** — the scraper reads local HTML instead of the network when `click-tt-fixtures-dir` is set; e2e always runs in this mode.
- **Worker/Node parity** — one codebase runs on Cloudflare Workers (prod) and Node (dev); Node-only imports are loaded dynamically to stay out of the Worker bundle.
- **Second page region** — an element outside the main swap target that an answer updates too, sent as an `<hx-partial>` (e.g. `#error-container`, `#edit-head`).
