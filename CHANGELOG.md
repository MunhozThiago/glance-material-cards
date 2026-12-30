# Changelog

All notable changes to glance-material-cards are documented here.
Format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/);
releases are tagged `vX.Y.Z` and versioned against tested Glance versions.

## [Unreleased]

Nothing yet.

## [0.6.1] - 2026-12-30

### Fixed

- Combobox ARIA state no longer goes stale on no-match/indexing branches;
  toast transition respects `prefers-reduced-motion`.
- Version pins aligned across README, tabs.js header and examples
  (asserted by `tests/check.sh`); CSS-only screenshot retaken without
  tabs.js loaded; verified-version wording unified (0.8.0 + 0.8.8).

## [0.6.0] - 2026-12-30

### Added

- Page-scoped search on category tabs (global on Home), with a
  "Search everywhere instead" escape on scoped no-matches.
- Search result cards show their source category; title matches rank
  first with a "+N more" overflow line.

### Changed

- Empty Favorites is a compact hint bar; empty Recents hides until the
  first click. Recents display excludes current Favorites.
- Search widget auto-hides on singleton category pages (<=1 bookmark).
- Star: 44px hit area, accessible name, toast confirmation, refusal
  message at the favorites cap. Middle-click now records recents.

### Fixed

- Security/a11y hardening: http(s) URL allowlist everywhere (storage,
  content API, DOM), sanitized recents/favorites storage, combobox ARIA
  semantics with live-region announcements, reduced-motion cascade,
  focus preservation after unstarring, icon error fallback.
- Verified against Glance v0.8.8 (binary) in addition to v0.8.0;
  complete annotated examples/template/ install set.

## [0.5.1] - 2026-12-30

### Fixed

- Injected widgets no longer require a native widget anchor: on a Home page
  whose full column has no native widgets (e.g. only Search/Favorites/
  Recents), widgets are appended to the column instead of waiting forever.

## [0.5.0] - 2026-12-30

### Changed

- Search is now page-scoped on category tabs (filters only that page's
  bookmarks, parsed from the live DOM); Home search remains global across
  all tabs.

## [0.4.0] - 2026-12-30

### Added

- Star toggle on every bookmark card (any tab): per-browser favorites in
  `localStorage`, rendered as a Favorites widget on Home. YAML-pinned
  bookmarks stay device-synced under a separate "Pinned" group.

## [0.3.0] - 2026-12-30

### Added

- Search widget now injected on every tab (global index over all pages);
  Recents remains Home-only.

### Changed

- Card grid layout now applies on every page, not just Home (the
  `html.mc-home` scoping is gone; the class is still set as a hook).

## [0.2.5] - 2026-12-30

### Fixed

- Icons in Search/Recents cards were invisible: Glance's CSS hides lazy
  images until its JS adds `.loaded`, which only happens for images present
  at page init. Injected cards now get `loaded cached` on load, and the
  pack CSS rule wins the specificity tie (`img.bookmarks-icon`).
- Behavior hardening from runtime audits: sanitized recents storage with
  memory fallback, index retry/TTL/"indexing" state, page-resolved icon
  URLs, preserved per-bookmark `target`, right-click guard, cross-tab
  `storage` sync, `maxWait` debounce, immediate `mc-home` sync, broken-icon
  chip removal, light-scheme chip contrast, reduced-motion focus parity.

## [0.2.4] - 2026-12-30

### Fixed

- Behavior hardening from audit: recents storage is sanitized on read
  (poisoned entries can no longer wedge the widget) with an in-memory
  fallback; search index retries after transient failures, expires after
  60s, and shows an "Indexing…" state instead of a false empty result;
  result/recents icon URLs resolve against the page (not `about:blank`)
  and are relativized per-origin; broken icons drop their chip instead of
  showing a broken glyph; right-clicks/drags no longer record recents;
  cross-tab recents sync via the `storage` event; per-bookmark `target`
  preserved in search/recents cards; observer debounce gained `maxWait`
  and `mc-home` now syncs immediately (plus a pre-paint inline script).
- Installs must pin `tabs.js?v=<version>` in `document.head` (asserted by
  `tests/check-sync.sh`): Glance cache-busts only its own CSS, so an
  unpinned script can serve stale JS against fresh CSS for up to 2h.

## [0.2.3] - 2026-12-30

### Fixed

- Recents no longer flicker: the widget only re-renders when the stored
  recents actually change (signature guard), instead of rebuilding on every
  DOM mutation / focus pass and replaying the entrance animation.

## [0.2.2] - 2026-12-30

### Fixed

- Search index labeling: entries duplicated as Home Favorites now keep
  their real category label (e.g. "Home Assistant" tab vs Favorites).

## [0.2.1] - 2026-12-30

### Fixed

- Recents now re-render when returning to the Glance tab (focus/pageshow/
  visibility), and clicks on a card's icon/description are recorded too.
- Home bookmark lists (Favorites/Recents/results) use a responsive card
  grid via `html.mc-home`; category tabs keep stacked rows.

## [0.2.0] - 2026-12-30

### Added

- Optional `tabs.js`: per-category pages (tabs) with a Favorites home,
  live search across all tabs built from Glance's content API, and
  per-browser Recents via `localStorage`. Hardened: textContent-only DOM,
  same-origin fetches, graceful degradation; covered by the CI gate
  (`node --check` + forbidden-construct scan) and a DOM-level functional
  test (search filter, keyboard active state, recents flow — 10/10).

### Changed

- `tests/check-sync.sh` now also verifies the embedded `tabs.js`.

## [0.1.0] - 2026-12-30

### Added

- Initial pack: Material You–inspired cards for Glance's bookmarks widget.
  CSS-only (no JS, no server), 9.5KB, no remote loads.
- Compact card-rows (default) and `mc-tall` density variant; stretched-link
  whole-card clicks; capped entrance stagger; `prefers-reduced-motion` and
  `forced-colors` support; `@supports`-gated `:has()` focus ring with
  upstream outline fallback.
- Theme preset examples, enriched-config example, testing checklist,
  rendered-markup fixture, CI gate (`tests/check.sh`), cluster sync check
  (`tests/check-sync.sh`).
- Tested on Glance v0.8.0 (desktop + mobile screenshots in README).

[Unreleased]: https://github.com/MunhozThiago/glance-material-cards/compare/v0.6.1...HEAD
[0.6.1]: https://github.com/MunhozThiago/glance-material-cards/releases/tag/v0.6.1
[0.6.0]: https://github.com/MunhozThiago/glance-material-cards/releases/tag/v0.6.0
[0.5.1]: https://github.com/MunhozThiago/glance-material-cards/releases/tag/v0.5.1
[0.5.0]: https://github.com/MunhozThiago/glance-material-cards/releases/tag/v0.5.0
[0.4.0]: https://github.com/MunhozThiago/glance-material-cards/releases/tag/v0.4.0
[0.3.0]: https://github.com/MunhozThiago/glance-material-cards/releases/tag/v0.3.0
[0.2.5]: https://github.com/MunhozThiago/glance-material-cards/releases/tag/v0.2.5
[0.2.4]: https://github.com/MunhozThiago/glance-material-cards/releases/tag/v0.2.4
[0.2.3]: https://github.com/MunhozThiago/glance-material-cards/releases/tag/v0.2.3
[0.2.2]: https://github.com/MunhozThiago/glance-material-cards/releases/tag/v0.2.2
[0.2.1]: https://github.com/MunhozThiago/glance-material-cards/releases/tag/v0.2.1
[0.2.0]: https://github.com/MunhozThiago/glance-material-cards/releases/tag/v0.2.0
[0.1.0]: https://github.com/MunhozThiago/glance-material-cards/releases/tag/v0.1.0
