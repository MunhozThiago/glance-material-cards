/* glance-material-cards — tabs/search/recents module (optional).
 *
 * Loaded via Glance's documented `document.head` hook on every page:
 *
 *   document:
 *     head: |
 *       <script>if(['/','/home'].indexOf(location.pathname)>=0)document.documentElement.classList.add('mc-home')</script>
 *       <script src="/assets/tabs.js?v=0.6.1"></script>
 *
 * (The inline first script sets html.mc-home pre-paint so the Home grid
 * applies immediately; bump the ?v= on every release — Glance only
 * cache-busts its own CSS, not document.head scripts.)
 *
 * What it does:
 *  - Injects a "Search services" widget on EVERY page. On Home it filters
 *    the bookmarks of ALL pages (built live from Glance's own content API,
 *    so it follows glance.yml edits with no second index to maintain).
 *    On any other tab it is scoped to that page's own bookmarks (parsed
 *    from the live DOM, no fetch). (Recents below remain Home-only.)
 *  - Records every bookmark click (capture phase, synchronous) into
 *    localStorage and renders the last 8 as a "Recents" widget on Home.
 *  - Star button on every bookmark card (any tab): toggles a per-browser
 *    favorite in localStorage; starred services render as a "Favorites"
 *    widget on Home. (YAML-pinned bookmarks remain separate, device-synced.)
 *
 * Hardening: no external requests (same-origin content API only), all
 * Glance-supplied strings are inserted with textContent only, corrupt or
 * oversized storage entries are sanitized on read, transient index failures
 * are retried (never cached), and storage/fetch failures degrade silently
 * instead of breaking the page.
 *
 * Note on navigation: Glance 0.8 loads each page as a full document and
 * fetches its content once; the popstate/observer handlers below are
 * belt-and-braces for bfcache restores and in-page content swaps.
 */
(function () {
  'use strict';

  var VERSION = '0.6.1';
  var RECENTS_KEY = 'mc-recents-v1';
  var RECENTS_MAX = 8;
  var FAV_KEY = 'mc-favorites-v1';
  var FAV_MAX = 24;
  var INDEX_TTL_MS = 60000;
  var HOME_PATHS = ['/', '/home'];

  /* ---------- small helpers ---------- */

  function normalize(s) {
    return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  }

  function debounce(fn, ms, maxWait) {
    var timer = null;
    var firstCall = 0;
    return function () {
      var args = arguments, self = this;
      var now = Date.now();
      if (!firstCall) firstCall = now;
      window.clearTimeout(timer);
      var wait = Math.min(ms, Math.max(0, (firstCall + (maxWait || 0)) - now));
      if (!maxWait) wait = ms;
      timer = window.setTimeout(function () {
        firstCall = 0;
        fn.apply(self, args);
      }, wait);
    };
  }

  /* ---------- recents storage (sanitized, with in-memory fallback) ---------- */

  var memoryRecents = null;

  // Only http(s) URLs survive, for both links and icons (kills javascript:,
  // data:, vbscript: etc. however they arrive: storage, content API, DOM).
  function safeUrl(v) {
    if (typeof v !== 'string' || !v.trim()) return '';
    try {
      var u = new URL(v.trim(), window.location.href);
      return (u.protocol === 'http:' || u.protocol === 'https:') ? u.href : '';
    } catch (e) { return ''; }
  }

  function sanitizeEntry(raw) {
    if (!raw || typeof raw !== 'object') return null;
    var title = typeof raw.title === 'string' ? raw.title.trim().slice(0, 120) : '';
    var url = safeUrl(raw.url).slice(0, 1024);
    if (!title || !url) return null;
    var icon = safeUrl(raw.icon).slice(0, 1024);
    return {
      title: title,
      url: url,
      icon: icon,
      iconClass: (typeof raw.iconClass === 'string' && /^[a-zA-Z0-9 _-]+$/.test(raw.iconClass)) ? raw.iconClass.slice(0, 80) : '',
      desc: typeof raw.desc === 'string' ? raw.desc.trim().slice(0, 200) : '',
      group: typeof raw.group === 'string' ? raw.group.trim().slice(0, 80) : '',
      target: raw.target === '_self' ? '_self' : '_blank'
    };
  }

  function readRecents() {
    var raw = null;
    try { raw = JSON.parse(window.localStorage.getItem(RECENTS_KEY) || 'null'); }
    catch (e) { raw = null; }
    if (!Array.isArray(raw)) raw = memoryRecents;
    if (!Array.isArray(raw)) return [];
    return raw.map(sanitizeEntry).filter(Boolean).slice(0, RECENTS_MAX);
  }

  function writeRecents(list) {
    memoryRecents = list;
    try {
      window.localStorage.setItem(RECENTS_KEY, JSON.stringify(list));
      return true;
    } catch (e) {
      // Quota/private-mode: retry once without icons, memory mirror already set.
      try {
        window.localStorage.setItem(RECENTS_KEY, JSON.stringify(list.map(function (r) {
          return Object.assign({}, r, { icon: '' });
        })));
        return true;
      } catch (e2) { return false; }
    }
  }

  var toastTimer = null;
  function showToast(message) {
    var toast = document.querySelector('.mc-toast');
    if (!toast) {
      toast = document.createElement('div');
      toast.className = 'mc-toast';
      toast.setAttribute('role', 'status');
      document.body.appendChild(toast);
    }
    toast.textContent = message;
    toast.classList.add('mc-toast-show');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () { toast.classList.remove('mc-toast-show'); }, 2600);
  }

  function relativize(url, keepHash) {
    // Same-origin absolute URLs -> path-relative, so bookmarks recorded on
    // one access URL (IP, hostname) still work from another.
    try {
      var u = new URL(url, window.location.href);
      return u.origin === window.location.origin ? (u.pathname + u.search + (keepHash ? u.hash : '')) : url;
    } catch (e) { return url; }
  }

  function itemFromCard(link) {
    var li = link.closest('li');
    var img = li ? li.querySelector('img.bookmarks-icon') : null;
    var descEl = li ? li.querySelector(':scope > div:not(.flex):not(.mc-group-label)') : null;
    var groupEl = link.closest('.bookmarks-group');
    var gTitle = groupEl ? groupEl.querySelector('.bookmarks-group-title') : null;
    return sanitizeEntry({
      title: (link.textContent || '').trim(),
      url: relativize(link.href, true),
      icon: img ? relativize(img.src) : '',
      iconClass: img ? img.className : '',
      desc: descEl ? (descEl.textContent || '').trim() : '',
      group: gTitle ? (gTitle.textContent || '').trim() : (li && li.dataset ? (li.dataset.mcGroup || '') : ''),
      target: link.target || '_blank'
    });
  }

  function recordRecent(link) {
    var item = itemFromCard(link);
    if (!item) return;
    var list = readRecents().filter(function (r) { return r.url !== item.url; });
    list.unshift(item);
    writeRecents(list.slice(0, RECENTS_MAX));
  }

  /* ---------- favorites (per-browser stars) ---------- */

  var memoryFavorites = null;

  function readFavorites() {
    var raw = null;
    try { raw = JSON.parse(window.localStorage.getItem(FAV_KEY) || 'null'); }
    catch (e) { raw = null; }
    if (!Array.isArray(raw)) raw = memoryFavorites;
    if (!Array.isArray(raw)) return [];
    return raw.map(sanitizeEntry).filter(Boolean).slice(0, FAV_MAX);
  }

  function writeFavorites(list) {
    memoryFavorites = list;
    try {
      window.localStorage.setItem(FAV_KEY, JSON.stringify(list));
      return true;
    } catch (e) {
      try {
        window.localStorage.setItem(FAV_KEY, JSON.stringify(list.map(function (r) {
          return Object.assign({}, r, { icon: '' });
        })));
        return true;
      } catch (e2) { return false; }
    }
  }

  function isFavorite(url) {
    return readFavorites().some(function (r) { return r.url === url; });
  }

  function syncStarButtons() {
    document.querySelectorAll('.mc-star').forEach(function (btn) {
      var fav = isFavorite(btn.dataset.url);
      btn.setAttribute('aria-pressed', fav ? 'true' : 'false');
      btn.textContent = fav ? '★' : '☆';
      btn.setAttribute('aria-label',
        (fav ? 'Remove ' : 'Add ') + (btn.dataset.title || 'service') + (fav ? ' from' : ' to') + ' favorites');
    });
  }

  function toggleFavorite(item) {
    if (!item) return;
    var hadFocusUrl = document.activeElement && document.activeElement.classList
      && document.activeElement.classList.contains('mc-star')
      ? document.activeElement.dataset.url : null;
    var list = readFavorites();
    var exists = list.some(function (r) { return r.url === item.url; });
    if (!exists && list.length >= FAV_MAX) {
      showToast('Favorites is full (' + FAV_MAX + '). Remove ' + (list[list.length - 1].title || 'one') + ' first.');
      return;
    }
    list = exists
      ? list.filter(function (r) { return r.url !== item.url; })
      : [item].concat(list).slice(0, FAV_MAX);
    writeFavorites(list);
    showToast(exists ? 'Removed from Favorites' : 'Added to Favorites — see it on Home');
    syncStarButtons();
    var host = document.querySelector('[data-mc="favorites"] .widget-content');
    if (host) renderFavorites(host);
    if (hadFocusUrl) {
      var replacement = document.querySelector('.mc-star[data-url="' + CSS.escape(hadFocusUrl) + '"]');
      if (replacement) replacement.focus();
    }
  }

  // Decorate every bookmark card (native + injected, any tab) with a star.
  function decorateCards() {
    document.querySelectorAll('.widget-type-bookmarks li').forEach(function (li) {
      if (li.querySelector(':scope > .mc-star')) return;
      var a = li.querySelector('a.bookmarks-link');
      if (!a || !a.href) return;
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'mc-star';
      btn.dataset.url = a.href;
      btn.dataset.title = (a.textContent || '').trim();
      btn.addEventListener('click', function (ev) {
        ev.preventDefault();
        ev.stopPropagation();
        toggleFavorite(itemFromCard(a));
      });
      li.appendChild(btn);
    });
    syncStarButtons();
  }

  document.addEventListener('click', function (ev) {
    // Left and middle clicks are opens; right-clicks/drags/prevented clicks
    // are not. Star toggles are not opens either.
    if ((ev.button !== 0 && ev.button !== 1) || ev.defaultPrevented) return;
    if (ev.target && ev.target.closest && ev.target.closest('.mc-star')) return;
    if (!ev.target || !ev.target.closest) return;
    // Icon/description sit OUTSIDE the <a> in Glance's markup; resolve via the
    // enclosing card <li> so clicks anywhere on a bookmark card are recorded.
    var link = ev.target.closest('a.bookmarks-link');
    if (!link) {
      var li = ev.target.closest('li');
      link = li ? li.querySelector('a.bookmarks-link') : null;
    }
    if (link) recordRecent(link);
  }, true);

  // Broken icon (404 after an asset rename etc.): drop the chip silently
  // instead of showing a broken-image glyph. Server-rendered imgs included.
  document.addEventListener('error', function (ev) {
    var t = ev.target;
    if (t && t.tagName === 'IMG' && t.classList.contains('bookmarks-icon')) {
      var box = t.closest('.bookmarks-icon-container');
      if (box) box.remove();
    }
  }, true);

  // Cross-tab live sync of recents and favorites.
  window.addEventListener('storage', function (ev) {
    if (ev.key === RECENTS_KEY || ev.key === FAV_KEY) ensureSoon();
  });

  /* ---------- service index from Glance's own content API ---------- */

  var indexPromise = null;
  var indexBuiltAt = 0;

  function pageSlugs() {
    var slugs = [];
    var anchors = document.querySelectorAll('nav a[href], .nav-links a[href]');
    anchors.forEach(function (a) {
      if (a.origin !== window.location.origin) return;
      var path = new URL(a.href).pathname.replace(/\/+$/, '') || '/';
      var slug = path === '/' ? 'home' : path.split('/').pop();
      if (slug && slug !== '.' && slug !== '..' && slugs.indexOf(slug) === -1) slugs.push(slug);
    });
    return slugs.length ? slugs : ['home'];
  }

  function resolveFromPage(raw) {
    // DOMParser documents resolve against about:blank — always resolve
    // relative refs against the real page URL, never the parsed document.
    if (!raw) return '';
    try { return new URL(raw, window.location.href).href; } catch (e) { return raw; }
  }

  function parseBookmarks(htmlText, fallbackGroup) {
    var doc = new DOMParser().parseFromString(htmlText, 'text/html');
    var items = [];
    doc.querySelectorAll('.bookmarks-group').forEach(function (group) {
      var titleEl = group.querySelector('.bookmarks-group-title');
      var groupName = titleEl ? (titleEl.textContent || '').trim() : fallbackGroup;
      group.querySelectorAll('li').forEach(function (li) {
        var a = li.querySelector('a.bookmarks-link');
        if (!a) return;
        var descEl = li.querySelector(':scope > div:not(.flex):not(.mc-group-label)');
        var img = li.querySelector('img.bookmarks-icon');
        var entry = sanitizeEntry({
          title: (a.textContent || '').trim(),
          url: resolveFromPage(a.getAttribute('href')),
          icon: img ? resolveFromPage(img.getAttribute('src')) : '',
          iconClass: img ? img.className : '',
          desc: descEl ? (descEl.textContent || '').trim() : '',
          group: groupName,
          target: a.getAttribute('target') || '_blank'
        });
        if (entry) items.push(entry);
      });
    });
    return items;
  }

  // Per-page scope (category tabs): parse this document's own bookmarks.
  // Injected widgets (search/favorites/recents) are excluded via :not(.mc-injected).
  function buildScopedIndex() {
    var items = [];
    document.querySelectorAll('.widget-type-bookmarks:not(.mc-injected) .bookmarks-group').forEach(function (group) {
      var titleEl = group.querySelector('.bookmarks-group-title');
      var groupName = titleEl ? (titleEl.textContent || '').trim() : '';
      group.querySelectorAll('li').forEach(function (li) {
        var a = li.querySelector('a.bookmarks-link');
        if (!a) return;
        var descEl = li.querySelector(':scope > div:not(.flex):not(.mc-group-label)');
        var img = li.querySelector('img.bookmarks-icon');
        var item = sanitizeEntry({
          title: (a.textContent || '').trim(),
          url: a.href,
          icon: img ? relativize(img.src) : '',
          iconClass: img ? img.className : '',
          desc: descEl ? (descEl.textContent || '').trim() : '',
          group: groupName,
          target: a.getAttribute('target') || '_blank'
        });
        if (item) items.push(item);
      });
    });
    return items;
  }

  function buildIndex() {
    if (indexPromise) return indexPromise;
    var slugs = pageSlugs();
    indexPromise = Promise.allSettled(slugs.map(function (slug) {
      return window.fetch('/api/pages/' + encodeURIComponent(slug) + '/content/', { cache: 'no-store' })
        .then(function (r) { if (!r.ok) throw new Error(r.status); return r.text(); })
        .then(function (html) { return parseBookmarks(html.slice(0, 2000000), slug); });
    })).then(function (results) {
      var byUrl = new Map();
      results.forEach(function (r) {
        if (r.status !== 'fulfilled') return;
        r.value.forEach(function (item) {
          var existing = byUrl.get(item.url);
          // Prefer a category page over Home/Favorites duplicates for labeling.
          if (!existing || ((existing.group === 'Home' || existing.group === 'Favorites' || existing.group === 'Pinned') && item.group !== existing.group)) {
            byUrl.set(item.url, item);
          }
        });
      });
      var items = Array.from(byUrl.values());
      // Do not cache an empty index: transient failures must retry next focus.
      if (!items.length) { indexPromise = null; return items; }
      indexBuiltAt = Date.now();
      return items;
    });
    return indexPromise;
  }

  function indexIsStale() {
    return indexBuiltAt && (Date.now() - indexBuiltAt > INDEX_TTL_MS);
  }

  /* ---------- card DOM (mirrors Glance bookmarks markup so cards.css applies) ---------- */

  function buildCard(item) {
    var li = document.createElement('li');
    if (item.group) li.dataset.mcGroup = item.group;
    var row = document.createElement('div');
    row.className = 'flex items-center gap-10';
    if (item.icon) {
      var box = document.createElement('div');
      box.className = 'bookmarks-icon-container';
      var img = document.createElement('img');
      img.className = ('bookmarks-icon ' + (item.iconClass || '')).trim();
      img.src = relativize(item.icon);
      img.alt = '';
      img.loading = 'lazy';
      img.referrerPolicy = 'no-referrer';
      img.addEventListener('error', function () { box.remove(); });
      // Glance's page.js only marks imgs present at init as .loaded (its CSS
      // keeps lazy imgs at opacity 0 until then); ours are created later.
      var markLoaded = function () { img.classList.add('loaded', 'cached'); };
      img.addEventListener('load', markLoaded);
      if (img.complete && img.naturalWidth) markLoaded();
      box.appendChild(img);
      row.appendChild(box);
    }
    var a = document.createElement('a');
    a.className = 'bookmarks-link color-highlight size-h4';
    a.textContent = item.title;
    a.href = item.url;
    a.setAttribute('aria-label', item.title + (item.desc ? ', ' + item.desc : '') + (item.group ? ', ' + item.group : ''));
    a.target = item.target === '_self' ? '_self' : '_blank';
    if (a.target === '_blank') a.rel = 'noreferrer';
    row.appendChild(a);
    li.appendChild(row);
    if (item.desc) {
      var desc = document.createElement('div');
      desc.className = 'margin-bottom-5';
      desc.textContent = item.desc;
      li.appendChild(desc);
    }
    if (item.group) {
      var label = document.createElement('div');
      label.className = 'margin-bottom-5 mc-group-label';
      label.textContent = item.group;
      li.appendChild(label);
    }
    return li;
  }

  function buildGroupWidget(name, groupLabel) {
    var widget = document.createElement('div');
    widget.className = 'widget widget-type-bookmarks mc-injected';
    widget.dataset.mc = name;
    var header = document.createElement('div');
    header.className = 'widget-header';
    var h2 = document.createElement('h2');
    h2.className = 'uppercase';
    h2.textContent = groupLabel;
    header.appendChild(h2);
    widget.appendChild(header);
    var content = document.createElement('div');
    content.className = 'widget-content';
    widget.appendChild(content);
    return { widget: widget, content: content };
  }

  /* ---------- search widget ---------- */

  var searchState = { input: null, resultsEl: null, hintEl: null, items: [], active: -1, cards: [], pending: false, forceGlobal: false };

  function setActive(idx, scroll) {
    searchState.cards.forEach(function (li, i) {
      li.classList.toggle('mc-active', i === idx);
      li.setAttribute('aria-selected', i === idx ? 'true' : 'false');
    });
    searchState.active = idx;
    if (searchState.input) {
      var currentLi = searchState.cards[idx];
      searchState.input.setAttribute('aria-activedescendant', currentLi ? currentLi.id : '');
      searchState.input.setAttribute('aria-expanded', currentLi ? 'true' : 'false');
    }
    if (scroll !== false) {
      var current = searchState.cards[idx];
      if (current) current.scrollIntoView({ block: 'nearest' });
    }
  }

  function renderResults(query) {
    var box = searchState.resultsEl;
    if (!box || !searchState.input) return;
    box.replaceChildren();
    searchState.cards = [];
    searchState.active = -1;
    if (!query) { box.hidden = true; searchState.forceGlobal = false; announceStatus(''); if (searchState.input) searchState.input.setAttribute('aria-expanded', 'false'); return; }
    box.hidden = false;
    if (searchState.pending && !searchState.items.length) {
      if (searchState.input) { searchState.input.setAttribute('aria-expanded', 'false'); searchState.input.setAttribute('aria-activedescendant', ''); }
      announceStatus('Indexing services');
      var p = document.createElement('p');
      p.className = 'mc-empty';
      p.textContent = 'Indexing services…';
      box.appendChild(p);
      return;
    }
    var q = normalize(query);
    var allMatches = searchState.items.filter(function (it) {
      return normalize(it.title + ' ' + it.desc + ' ' + it.group).indexOf(q) !== -1;
    });
    allMatches.sort(function (a, b) {
      var at = normalize(a.title).indexOf(q) !== -1 ? 0 : 1;
      var bt = normalize(b.title).indexOf(q) !== -1 ? 0 : 1;
      return at - bt;
    });
    var matches = allMatches.slice(0, 12);
    if (!matches.length) {
      var empty = document.createElement('p');
      empty.className = 'mc-empty';
      empty.textContent = 'No services match \u201C' + query + '\u201D.';
      announceStatus('No matching services');
      if (searchState.input) { searchState.input.setAttribute('aria-expanded', 'false'); searchState.input.setAttribute('aria-activedescendant', ''); }
      box.appendChild(empty);
      if (!isHome() && !searchState.forceGlobal) {
        var escapeBtn = document.createElement('button');
        escapeBtn.type = 'button';
        escapeBtn.className = 'mc-escape-btn';
        escapeBtn.textContent = 'Search everywhere instead';
        escapeBtn.addEventListener('click', function () {
          searchState.forceGlobal = true;
          if (searchState.hintEl) searchState.hintEl.textContent = 'Global search — all tabs.';
          refreshIndex(function () { renderResults(searchState.input.value.trim()); });
        });
        box.appendChild(escapeBtn);
      }
      return;
    }
    var ul = document.createElement('ul');
    ul.className = 'list list-gap-24 mc-results';
    ul.setAttribute('role', 'listbox');
    ul.id = 'mc-results-list';
    announceStatus(matches.length + (matches.length === 1 ? ' result' : ' results'));
    matches.forEach(function (item, i) {
      var li = buildCard(item);
      li.id = 'mc-results-list-' + i;
      li.setAttribute('role', 'option');
      li.setAttribute('aria-selected', 'false');
      li.addEventListener('mouseenter', function () { setActive(i, false); });
      ul.appendChild(li);
      searchState.cards.push(li);
    });
    box.appendChild(ul);
    if (allMatches.length > matches.length) {
      var more = document.createElement('p');
      more.className = 'mc-empty';
      more.textContent = '+' + (allMatches.length - matches.length) + ' more — refine your search';
      box.appendChild(more);
    }
    decorateCards();
    setActive(0, false);
  }

  var statusEl = null;
  function announceStatus(text) {
    if (statusEl) statusEl.textContent = text;
  }

  function refreshIndex(done) {
    if (!isHome() && !searchState.forceGlobal) {
      // Category tab: scope to this page's own bookmarks (live DOM).
      searchState.items = buildScopedIndex();
      searchState.pending = false;
      if (searchState.hintEl) searchState.hintEl.textContent = searchState.items.length
        ? searchState.items.length + ' services on this page. ↑↓ to move, Enter to open.'
        : 'No services on this page.';
      done();
      return;
    }
    if (indexIsStale()) indexPromise = null;
    searchState.pending = true;
    buildIndex().then(function (items) {
      searchState.pending = false;
      searchState.items = items;
      if (searchState.hintEl) searchState.hintEl.textContent = items.length
        ? items.length + ' services indexed. ↑↓ to move, Enter to open.'
        : 'No services could be indexed (content API unreachable).';
      done();
    }).catch(function () {
      searchState.pending = false;
      if (searchState.hintEl) searchState.hintEl.textContent = 'Search unavailable right now.';
      done();
    });
  }

  function initSearch(content) {
    var box = document.createElement('div');
    box.className = 'mc-search-box';
    var input = document.createElement('input');
    input.className = 'mc-search-input';
    input.type = 'search';
    input.placeholder = 'Search services…';
    input.setAttribute('aria-label', 'Search services');
    input.autocomplete = 'off';
    input.setAttribute('role', 'combobox');
    input.setAttribute('aria-autocomplete', 'list');
    input.setAttribute('aria-controls', 'mc-results-list');
    input.setAttribute('aria-expanded', 'false');
    input.setAttribute('aria-activedescendant', '');
    statusEl = document.createElement('div');
    statusEl.className = 'mc-sr-only';
    statusEl.setAttribute('aria-live', 'polite');
    content.appendChild(statusEl);
    searchState.input = input;

    var hint = document.createElement('p');
    hint.className = 'mc-hint';
    hint.textContent = isHome()
      ? 'Start typing — searches every tab. ↑↓ to move, Enter to open, / to focus.'
      : 'Start typing — searches this page only. ↑↓ to move, Enter to open, / to focus.';
    searchState.hintEl = hint;
    var results = document.createElement('div');
    results.className = 'bookmarks-group mc-results-wrap';
    results.hidden = true;
    searchState.resultsEl = results;

    box.appendChild(input);
    box.appendChild(hint);
    content.appendChild(box);
    content.appendChild(results);

    var runSearch = debounce(function () {
      refreshIndex(function () { renderResults(input.value.trim()); });
    }, 120);

    input.addEventListener('input', runSearch);
    input.addEventListener('focus', function () {
      refreshIndex(function () { renderResults(input.value.trim()); });
    });
    input.addEventListener('keydown', function (ev) {
      if (ev.key === 'ArrowDown' && searchState.cards.length) {
        ev.preventDefault();
        setActive(Math.min(searchState.active + 1, searchState.cards.length - 1));
      } else if (ev.key === 'ArrowUp' && searchState.cards.length) {
        ev.preventDefault();
        setActive(Math.max(searchState.active - 1, 0));
      } else if (ev.key === 'Enter' && searchState.cards.length) {
        var li = searchState.cards[Math.max(searchState.active, 0)];
        var a = li && li.querySelector('a.bookmarks-link');
        if (a) { ev.preventDefault(); a.click(); }
      } else if (ev.key === 'Escape') {
        if (input.value) {
          input.value = '';
          renderResults('');
        } else {
          input.blur();
        }
      }
    });
    // Prefetch the index shortly after mount so the first keystroke is instant.
    window.setTimeout(function () {
      if (!isHome() || !document.querySelector('[data-mc="search"]')) return;
      buildIndex().catch(function () {});
    }, 800);
  }

  /* ---------- recents widget ---------- */

  var lastRecentsSig = null;

  function renderRecents(content) {
    var favUrls = new Set(readFavorites().map(function (f) { return f.url; }));
    var recents = readRecents().filter(function (r) { return !favUrls.has(r.url); });
    // Guard: Glance mutates the DOM constantly (clock every second), and the
    // observer/focus handlers call this often. Rebuilding identical DOM would
    // replay the cards' entrance animation on every pass — visible flicker.
    // Only touch the DOM when the recents actually changed (or it's empty),
    // and only commit the signature after a successful render.
    var sig = JSON.stringify(recents);
    if (sig === lastRecentsSig && content.childNodes.length) return;
    var fragment = document.createDocumentFragment();
    if (!recents.length) {
      var p = document.createElement('p');
      p.className = 'mc-empty';
      p.textContent = 'Services you open will appear here.';
      fragment.appendChild(p);
    } else {
      var group = document.createElement('div');
      group.className = 'bookmarks-group';
      var ul = document.createElement('ul');
      ul.className = 'list list-gap-24';
      recents.forEach(function (item) { ul.appendChild(buildCard(item)); });
      group.appendChild(ul);
      fragment.appendChild(group);
    }
    content.replaceChildren(fragment);
    lastRecentsSig = sig;
    var recWidget = content.closest('[data-mc="recents"]');
    if (recWidget) recWidget.style.display = recents.length ? '' : 'none';
    decorateCards();
  }

  /* ---------- favorites widget (Home only, per-browser stars) ---------- */

  var lastFavSig = null;

  function renderFavorites(content) {
    var favorites = readFavorites();
    var sig = JSON.stringify(favorites);
    if (sig === lastFavSig && content.childNodes.length) return;
    var fragment = document.createDocumentFragment();
    if (!favorites.length) {
      var p = document.createElement('p');
      p.className = 'mc-empty';
      p.textContent = 'Star a service on any tab to pin it here.';
      fragment.appendChild(p);
    } else {
      var group = document.createElement('div');
      group.className = 'bookmarks-group';
      var ul = document.createElement('ul');
      ul.className = 'list list-gap-24';
      favorites.forEach(function (item) { ul.appendChild(buildCard(item)); });
      group.appendChild(ul);
      fragment.appendChild(group);
    }
    content.replaceChildren(fragment);
    lastFavSig = sig;
    var favWidget = content.closest('[data-mc="favorites"]');
    if (favWidget) favWidget.classList.toggle('mc-empty-widget', !favorites.length);
    decorateCards();
  }

  /* ---------- mounting on Home ---------- */

  function isHome() {
    return HOME_PATHS.indexOf(window.location.pathname) !== -1;
  }

  function syncHomeClass() {
    // Marker for hooks that only apply on Home (grid is global now; the
    // inline pre-paint script in document.head sets this before paint too).
    document.documentElement.classList.toggle('mc-home', isHome());
  }

  function ensureWidgets() {
    syncHomeClass();
    var col = document.querySelector('.page-column-full');
    if (!col) return;
    var anchor = col.querySelector(':scope > .widget:not(.mc-injected)');
    // Content not rendered yet -> wait. No native widget at all (e.g. Home
    // with only injected widgets) -> anchor stays null and we append.
    if (anchor && anchor.parentNode !== col) return;

    // Search: every page (global index over all tabs) — except singleton
    // category pages (<=1 native bookmark), where a search box outweighs
    // the single card it would filter.
    var nativeCount = col.querySelectorAll('.widget-type-bookmarks:not(.mc-injected) a.bookmarks-link').length;
    var existingSearch = col.querySelector('[data-mc="search"]');
    if (!isHome() && nativeCount <= 1) {
      if (existingSearch) existingSearch.remove();
      decorateCards();
      return;
    }
    if (!existingSearch) {
      var search = buildGroupWidget('search', 'Search services');
      initSearch(search.content);
      col.insertBefore(search.widget, anchor);
    }
    // Stars decorate every card on every page.
    decorateCards();
    if (!isHome()) return;
    // Favorites + Recents: Home only. Order: Search, Favorites, Recents, pinned.
    var favHost = col.querySelector('[data-mc="favorites"] .widget-content');
    if (!favHost) {
      var favorites = buildGroupWidget('favorites', 'Favorites');
      anchor = col.querySelector(':scope > .widget:not(.mc-injected)') || anchor;
      col.insertBefore(favorites.widget, anchor);
      favHost = favorites.content;
    }
    renderFavorites(favHost);
    var recentsHost = col.querySelector('[data-mc="recents"] .widget-content');
    if (!recentsHost) {
      var recents = buildGroupWidget('recents', 'Recents');
      anchor = col.querySelector(':scope > .widget:not(.mc-injected)') || anchor;
      col.insertBefore(recents.widget, anchor);
      recentsHost = recents.content;
    }
    renderRecents(recentsHost);
  }

  var ensureSoon = debounce(ensureWidgets, 150, 500);
  new MutationObserver(function () {
    syncHomeClass(); // cheap and immediate: grid class never waits on debounce
    ensureSoon();
  }).observe(document.documentElement, { childList: true, subtree: true });

  var popstateTimer = null;
  window.addEventListener('popstate', function () {
    window.clearTimeout(popstateTimer);
    popstateTimer = window.setTimeout(ensureWidgets, 300);
  });
  // Recents are recorded in other tabs/documents; when the user returns to
  // this Glance tab nothing in the DOM changes, so re-render on return.
  window.addEventListener('focus', ensureSoon);
  window.addEventListener('pageshow', ensureSoon);
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden) ensureSoon();
  });

  document.addEventListener('keydown', function (ev) {
    if (ev.key !== '/' || ev.metaKey || ev.ctrlKey || ev.altKey || ev.isComposing || ev.repeat) return;
    var t = ev.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
    var input = document.querySelector('.mc-search-input');
    if (input) {
      ev.preventDefault();
      ev.stopPropagation();
      input.focus();
    }
  }, true);

  ensureSoon();
  window.__mcTabs = { version: VERSION, init: ensureWidgets, buildIndex: buildIndex };
})();
