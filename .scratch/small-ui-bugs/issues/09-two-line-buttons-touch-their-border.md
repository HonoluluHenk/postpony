# 09: Two-line buttons on the vote page have room for their text

Status: done

**What to build:** A button of the vote page whose text wraps grows with its text.

**Seen on:** Vote page, German, 320 and 360 px: "Nicht du? Als jemand anderes abstimmen", at 320 px also "Als Kalender exportieren (.ics)". With 200 % text the text runs out of the button. Severity: low. Already on `main` before tickets 01 to 07 (UX review of the built pages, 2026-12-26).

**Cause:** BeerCSS fixes the button height at 40 px.

**Idea:** For these two buttons: `block-size: auto; min-block-size: 2.5rem; padding-block: 0.4375rem`. Tried with 0.5rem: it fits, but a one-line button grows to 42 px.

**Blocked by:** None.

- [x] At 320 px in German, the text of both buttons keeps clear of the border.
- [x] A one-line button stays 40 px high.

## Comments

- Done on 2026-12-27, for these two buttons only.
- Evidence: `layout.e2e.ts`, "a button grows with a text that wraps, and only then", was red in German at 320 px: 1 px between text and border, and 36 px outside the button with the text size doubled. Green now with at least 6 px. The same test holds the one-line height at 40 px at 1280 px.
