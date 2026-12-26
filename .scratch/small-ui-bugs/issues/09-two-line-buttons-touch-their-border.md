# 09: Two-line buttons on the vote page have room for their text

Status: needs-triage

**What to build:** A button of the vote page whose text wraps grows with its text.

**Seen on:** Vote page, German, 320 and 360 px: "Nicht du? Als jemand anderes abstimmen", at 320 px also "Als Kalender exportieren (.ics)". With 200 % text the text runs out of the button. Severity: low. Already on `main` before tickets 01 to 07 (UX review of the built pages, 2026-12-26).

**Cause:** BeerCSS fixes the button height at 40 px.

**Idea:** For these two buttons: `block-size: auto; min-block-size: 2.5rem; padding-block: 0.4375rem`. Tried with 0.5rem: it fits, but a one-line button grows to 42 px.

**Blocked by:** None.

- [ ] At 320 px in German, the text of both buttons keeps clear of the border.
- [ ] A one-line button stays 40 px high.

## Comments
