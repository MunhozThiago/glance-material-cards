# glance-material-cards

Material You–inspired cards for Glance's **bookmarks** widget: big icons,
descriptions, elevation, and subtle CSS-only microanimations, instead of
small text links.

> Unofficial community theme. Not affiliated with Google or glanceapp.
> Colors come from your Glance theme preset — this pack ships no palette of
> its own (see `theme-presets.yml` for optional presets).

Verified on **Glance v0.8.0 and v0.8.8** (binary smoke test, 2026-12-30:
config validation + live render of Home/category pages); other versions
are untested.
MIT licensed, original CSS only. The one exception: `docs/fixtures/`
contains a small rendered-HTML snapshot of Glance's own bookmarks output,
kept purely as a regression fixture (see its provenance comment) — no
Glance templates or assets are redistributed beyond that fixture.
Requires no JavaScript and no extra server: a single stylesheet loaded
via Glance's documented `theme.custom-css-file`.

![cards](docs/screenshot-desktop.png)

### Mobile

![cards on mobile](docs/screenshot-mobile.png)

## Install

> **Using the official docker-compose-template?** You're 90% there: it
> already sets `assets-path: /app/assets` and `custom-css-file:
> /assets/user.css`. The zero-config shortcut is to overwrite
> `assets/user.css` with `cards.css` and change nothing. Everything
> below is for other layouts, and for the optional `tabs.js`.

0. Get the files **pinned to a release** (never a moving branch) —
   either as one tarball (CSS + JS + template examples):

   ```bash
   curl -fsSL -o glance-material-cards.tar.gz https://github.com/MunhozThiago/glance-material-cards/releases/download/v0.6.1/glance-material-cards-v0.6.1.tar.gz
   tar xzf glance-material-cards.tar.gz
   ```

   or file by file:

   ```bash
   curl -fsSL -o cards.css https://raw.githubusercontent.com/MunhozThiago/glance-material-cards/v0.6.1/cards.css
   curl -fsSL -o tabs.js   https://raw.githubusercontent.com/MunhozThiago/glance-material-cards/v0.6.1/tabs.js
   ```

   (`MunhozThiago` is filled in once the GitHub repo is published.)

1. Put `cards.css` (and `tabs.js` if you want the optional module) in
   your Glance assets directory.
   **Warning:** everything under the assets path is served
   unauthenticated at `/assets/…` — keep only public CSS/JS/icons there,
   never config or secrets.

2. Wire it up in the **main** config file. Note these are two different
   paths (`assets-path` = filesystem, `custom-css-file` = URL) — the
   classic trap. **Replace** any existing `custom-css-file:` line
   (stock template ships `/assets/user.css`) — never duplicate the key:

   ```yaml
   server:
     assets-path: /app/assets        # filesystem path (container) — see Binary below
   theme:
     custom-css-file: /assets/cards.css   # URL path, served under /assets/
   ```

   File mapping (split template layout in brackets):

   | Fragment | Goes in | Action |
   | --- | --- | --- |
   | `server.assets-path` | `config/glance.yml` | add if missing (template: present) |
   | `theme.custom-css-file` | `config/glance.yml` | **replace** the `user.css` line |
   | `document.head` (tabs.js) | `config/glance.yml` | add (see tabs.js section) |
   | bookmarks widget | `config/home.yml` (split) or under `pages:` (single file) | add/replace widget |

   A complete, annotated example set for the split layout lives in
   [`examples/template/`](examples/template/) (`glance.yml` + `home.yml` +
   compose patch) — validated against Glance v0.8.8.

3. Enrich your bookmarks (icons/descriptions are what make cards work —
   CSS cannot invent them). Group headings use `title:`, not `name:`.
   In the split layout this lives in `home.yml` under
   `columns[].widgets[]`; single-file under `pages[].columns[].widgets[]`:

   ```yaml
   - title: Headlamp
     url: http://192.0.2.10:8001
     icon: di:kubernetes
     description: Kubernetes web UI
   ```
   `si:` (Simple Icons) and `di:` (Dashboard Icons) prefixes are supported
   by Glance itself and load from a CDN in the browser; for a LAN-only
   instance download the SVGs into your assets folder and reference them
   as `/assets/<name>.svg` instead. Links without an icon render as
   text-forward cards.
4. Restart Glance (`docker compose restart glance`, or bounce the pod):
   the CSS URL is cache-busted by server start time.
5. **Smoke test** (all layouts):

   ```bash
   curl -fsS http://localhost:8080/assets/cards.css | head -3   # must print our header comment
   curl -s http://localhost:8080/ | grep -o 'cards.css[^"]*'    # must be linked
   ```

   If the CSS 404s, your `assets-path` (filesystem) doesn't match where
   the files actually are, or the volume mount is missing — the page
   still returns 200, so this check is the only signal. Then hard-refresh
   (Ctrl+F5): upstream template notes assets are browser-cached.

### Upgrading

Re-download both files at the new release pin, bump the `?v=` in
`document.head` to match, restart Glance, re-run the smoke test.

### Docker Compose

Add the volumes to your existing `glance` service — this is a patch,
keep your template's `ports:`/`env_file:` lines (full example in
[`examples/template/docker-compose.yml`](examples/template/docker-compose.yml)).
Pin your image to a version you have tested; this pack is verified on
Glance **v0.8.0 and v0.8.8** (binary smoke test, 2026-12-30):

```yaml
services:
  glance:
    image: glanceapp/glance:v0.8.8
    volumes:
      - ./config:/app/config:ro
      - ./assets:/app/assets:ro
```

### Binary / native install

No container? `assets-path` is a host filesystem path (Windows paths work
the same way). For example:

```yaml
server:
  assets-path: /home/user/glance-assets   # host path on your machine
theme:
  custom-css-file: /assets/cards.css      # unchanged — URL space, not disk
```

Copy `cards.css` into that folder; done.

### Kubernetes

Create the assets ConfigMap from the file, then mount it as a **whole
directory** (no `subPath` — those don't refresh when the ConfigMap
changes):

```bash
kubectl create configmap glance-assets \
  --from-file=cards.css=cards.css \
  -n <namespace> --dry-run=client -o yaml | kubectl apply -f -
```

```yaml
# in your Deployment — assets-path must equal this mountPath
volumeMounts:
  - name: assets
    mountPath: /app/assets
    readOnly: true
volumes:
  - name: assets
    configMap:
      name: glance-assets
```

That ConfigMap must contain **only public CSS/icons** (served
unauthenticated — see step 1). Apply it before the Deployment.
Smoke test: `curl -fsS <glance-url>/assets/cards.css` and a hard-refresh
screenshot (full list in `docs/TESTING.md`).

## Optional: tabs, search & recents (`tabs.js`)

Glance **pages are tabs**: the first page is Home, the rest appear in the
nav. A good layout is one page per category (Cluster, Meshtastic, Apps…)
with a curated **Favorites** group pinned on Home — categories are pure
`glance.yml`, nothing else to configure.

For search-across-tabs and recents, serve `tabs.js` from the same assets
folder and load it on every page:

```yaml
document:
  head: |
    <script>if(['/','/home'].indexOf(location.pathname)>=0)document.documentElement.classList.add('mc-home')</script>
    <script src="/assets/tabs.js?v=0.6.1"></script>
```

(The inline script sets `html.mc-home` before first paint so the Home grid
doesn't snap in late; bump the `?v=` on every `tabs.js` upgrade — Glance
cache-busts only its own CSS, and a stale JS with fresh CSS can break the
widgets silently. `tests/check-sync.sh` asserts the pin matches.)

What it does (no server changes):

- Injects a **Search services** widget on every page. On Home it is
  global (indexes every tab live from Glance's content API); on any other
  tab it is scoped to that page's own bookmarks (parsed from the DOM).
  ↑↓ to move, Enter to open, `/` anywhere to focus.
- Injects a **Recents** widget (Home only) fed by a capture-phase click listener:
  every bookmark you open is kept (last 8) in `localStorage`.
- **Star button on every card** (any tab, search results included): toggles a
  per-browser favorite kept in `localStorage`, rendered as a **Favorites**
  widget on Home. If you also pin bookmarks in YAML they stay separate and
  sync across devices. Recents and stars are per-browser by design — no
  account, no backend.

Security: same status as the CSS — **review `tabs.js` before serving it**
(it runs on your dashboard origin), pin it to a release, and note the
hardening baked in: same-origin requests only, all Glance strings inserted
via `textContent`, storage/fetch failures degrade silently instead of
breaking the page. Gate: `tests/check.sh` also scans `tabs.js`
(no `eval`, no HTML-string insertion, no external URLs; CI runs
`node --check`).

## Variants

- Default: compact card-rows (what most launchers want at 6–12 links).
- Tall cards: add `css-class: mc-tall` to the bookmarks widget.

## Uninstall

1. Remove the `custom-css-file:` line (or restore your previous
   `/assets/user.css` if you overwrote the template's file).
2. If you added the optional module, also remove the `document:` /
   `head:` script lines that load `tabs.js`.
3. Restart Glance. **Caution:** only remove `assets-path:`/the assets
   mount if nothing else (monitor icons, logos) uses that folder.

## Security — read this

`custom-css-file` loads arbitrary CSS into your Glance origin. CSS cannot
run JavaScript, but it *can* restyle/redress the UI and make third-party
requests. Treat this file like code:

- **Review `cards.css` before use**, and pin installs to a release tag or
  commit SHA — never fetch from a moving branch.
- This pack ships **no** remote imports, no external loads, no remote
  fonts, no `data:` URIs — enforced by `tests/check.sh`, which runs in CI
  (`.github/workflows/ci.yml`) and locally.

## Accessibility notes

- Motion budget: 300ms item duration, start delay capped (+245ms),
  opacity/transform only, and
  `@media (prefers-reduced-motion: reduce)` disables this pack's
  animations/transitions entirely (it does not claim to disable Glance's
  own page entrance).
- Focus ring is drawn on the whole card (`:has(:focus-visible)`);
  contrast of the chosen preset must be verified per theme (see
  `docs/TESTING.md`) — a dark-on-dark preset will defeat any stylesheet.
- Known limitation (upstream markup): the description is a sibling of the
  link in Glance's template, so screen-reader "links list" announces the
  title only. Fixing that requires a template change upstream; it is
  documented, not hidden.

## Maintenance & support boundary

This pack depends on Glance's documented widget classes
(`.widget-type-bookmarks` is documented upstream) plus a small, isolated
compatibility shim for undocumented internals — see the header of
`cards.css`. If a Glance release renames those, the shim is the one place
to fix. The maintainer will update within **30 days** of a breaking
Glance release and accepts removal from any upstream listing if that
stops happening.

**Support belongs to this repository, not to Glance.** Compatibility is
best-effort and not guaranteed across Glance upgrades; upstream may
remove any link to this pack at its discretion and cannot fix selectors
broken by its own releases. Please report pack issues here, not in
`glanceapp/glance`.

## License

MIT — see `LICENSE`.
