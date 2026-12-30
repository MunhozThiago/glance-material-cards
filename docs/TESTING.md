# Testing checklist (per Glance release)

The pack has no upstream test harness to lean on. This checklist is the
tripwire: run it against each new Glance minor before claiming support.
Support is claimed for Glance v0.8.0 and v0.8.8, and only for the items
marked done below (2026-12-30).

## Fixture scenarios

Use a scratch Glance instance (or your own) with `example-bookmarks.yml`
plus these edge cases added temporarily:

- [ ] 1-link group and a page with a single link total (no stretched monster)
- [x] Link with no `icon:` renders text-forward, no dead icon slot
      (verified in the maintainer's instance before that link got its own
      vendored SVG; also demoed by the iconless example link)
- [ ] Link with no `description:` — no dead vertical gap
- [x] Group titles render from `title:` (not `name:` — a real bug caught
      by this checklist's DOM check; see git history)
- [ ] Long title (3+ words, >40 chars) — wraps, never truncated
- [ ] `hide-arrow: true` link — repositioned arrow must stay suppressed
- [ ] 12+ links in one group — entrance stagger caps at 8, rest shares
      the last delay immediately after (rule present, visually unverified)
- [ ] `css-class: mc-tall` variant renders taller cards

## Viewports & themes

- [x] Desktop ≥1600px, dark preset — cards separate from widget bg
      (screenshot in repo root README, Glance v0.8.0, 2026-12-30)
- [x] Light preset screenshot — card bg/border/shadow still visible;
      flat icons invert (verified in maintainer's real browser,
      2026-12-30, default-light preset; restored to dark after).
- [x] ≤550px viewport (Glance mobile root drop to 9.4px) — no overflow
      (390px screenshot in README)
- [ ] 320px wide + 200% zoom — no horizontal scroll, titles wrap
- [ ] Small (300px) column hosts the widget — pack relies on upstream's
      `@container widget` queries; verify cards shrink gracefully there

## tabs.js (search + recents) — functional test

Automated DOM-level tests (Chrome headless, stubbed content API):
main suite — widget injection, index dedupe across tabs, filters,
keyboard active state + Enter-to-open, click/icon-click recording,
focus/pageshow re-render without reload, anti-flicker DOM-identity
guard, search-result icon URL resolution, right-click ignored,
poisoned/corrupt `localStorage` sanitization, cross-tab `storage`
event sync, SPA Home↔category navigation. **37/37 PASS** (incl. widgets append with no native anchor) (incl. category-page search scoping:
foreign services excluded, own-page services matched) (incl. star toggle on/off, star from search results,
Favorites widget render, no-recent-on-star-click) (incl. search injected on category pages, Recents
Home-only).
Failure suite — content API down at first index, then recovery:
hint states and index retry. **4/4 PASS** (2026-12-30, tabs.js v0.5.1).
Not device-verified: real iOS Safari, 320px foldables.

## Interaction & accessibility

- [x] Whole card clickable (icon, description, padding — stretched link;
      verified by DOM structure + pointer events in the live instance)
- [x] Keyboard: Tab to a card — focus ring on the whole card,
      visible (verified in maintainer's real browser, 2026-12-30:
      2px solid outline on the focused card's <li>)
- [ ] `prefers-reduced-motion: reduce` visual pass (CSS present, kills
      pack animation/transition/transforms; device-unverified)
- [ ] Windows forced-colors visual pass (CSS: 1px `ButtonText` border)
- [ ] Screen reader: browse mode reads title + description adjacently;
      links-list mode announces title only (documented upstream limitation)
- [x] Contrast calculated from Glance's HSL vars (not eyeballed):
      description 4.95:1 dark / 5.39:1 light, title 11.37:1 / 14.18:1 —
      both ≥4.5:1. Recompute per preset you ship screenshots with.
- [ ] axe (or equivalent) run on the page — no new violations vs stock Glance

## Deploy smoke test (any install)

- [x] `curl -fsS <glance>/assets/cards.css` returns 200 and the file header
      (maintainer instance, 2026-12-30; byte-identical to repo file)
- [x] Page source links `cards.css`, hard-refresh screenshot taken
- [x] Glance logs: no config errors after deploy
- [x] Rollback drill: remove `custom-css-file:` + `document:` → stock
      look returns (verified on Glance v0.8.8 binary, 2026-12-30:
      config validates, serves stock bookmarks, no pack assets linked)

## Regression fixture

`docs/fixtures/bookmarks-v0.8.8.html` is the bookmarks widget subtree as
rendered by Glance v0.8.8 from the annotated `examples/template/` config
(captured 2026-12-30 via `/api/pages/home/content/` — provenance in the
file header).
If a Glance release changes class names, diff the new output against the
fixture first — the fragile selectors live in the labelled shim in
`cards.css`.
