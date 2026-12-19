'use strict';

(() => {
  const CSS_ID = 'ytsm-feedcss';
  const BAR_ID = 'ytsm-feedbar';
  const PAGE_ID = 'ytsm-page';
  const HASH_RE = /^#ytsm-cat=(.+)$/;
  const RSS_TTL = 5 * 60 * 1000;
  const PAGE_TTL = 15 * 60 * 1000;
  const SEEN_KEY = 'ytsm_seen_v1';
  const TYPES = [
    { id: 'videos', label: 'Videos', path: 'videos' },
    { id: 'shorts', label: 'Shorts', path: 'shorts' },
    { id: 'live', label: 'Live', path: 'streams', title: 'Live streams' }
  ];
  const TYPE_IDS = TYPES.map((t) => t.id);
  const HIDE_Q = 'ytd-two-column-browse-results-renderer, ytd-playlist-sidebar-renderer, ' +
    'ytd-playlist-header-renderer, ytd-settings-sidebar-renderer, #survey, #metadata, #footer';

  const CSS = `
#${BAR_ID}{display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin:8px 0 4px 16px}
#${BAR_ID} .yb{all:unset;display:inline-flex;align-items:center;gap:5px;padding:6px 12px;border-radius:8px;
  cursor:pointer;font:13px Roboto,Arial,sans-serif;background:var(--yt-spec-badge-chip-background,#0000000d);
  color:var(--yt-spec-text-secondary,#606060)}
html[dark] #${BAR_ID} .yb{background:#ffffff1a;color:#aaa}
#${BAR_ID} .yb:hover{color:var(--yt-spec-text-primary,#0f0f0f)}
#${BAR_ID} .yb.on{background:var(--yt-spec-text-primary,#0f0f0f);color:var(--yt-spec-static-brand-white,#fff)}
html[dark] #${BAR_ID} .yb.on{background:#f1f1f1;color:#0f0f0f}
#${BAR_ID} .title{font:600 13px Roboto,Arial,sans-serif;color:var(--yt-spec-text-primary,#0f0f0f)}
html[dark] #${BAR_ID} .title{color:#f1f1f1}
${HIDE_Q.split(',').map((s) => 'ytd-browse[page-subtype="subscriptions"].ytsm-page-open > ' + s.trim()).join(',\n')}{display:none!important}

#${PAGE_ID}{display:block;margin:8px 0 48px;font-family:Roboto,Arial,sans-serif;color:var(--yt-spec-text-primary,#0f0f0f)}
html[dark] #${PAGE_ID}{color:#f1f1f1}
#${PAGE_ID} .head{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin:0 16px 12px}
#${PAGE_ID} .back{all:unset;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;
  width:36px;height:36px;border-radius:50%;font-size:18px;background:var(--yt-spec-badge-chip-background,#0000000d);color:inherit}
html[dark] #${PAGE_ID} .back{background:#ffffff1a}
#${PAGE_ID} .back:hover{background:#0000001a}
#${PAGE_ID} h2{margin:0;font:600 20px/28px Roboto,Arial,sans-serif}
#${PAGE_ID} .meta{font:12px Roboto,Arial,sans-serif;color:var(--yt-spec-text-secondary,#606060)}
html[dark] #${PAGE_ID} .meta{color:#aaa}
#${PAGE_ID} .types{display:flex;flex-wrap:wrap;gap:16px;align-items:center;margin:0 16px 10px;
  font:400 13px Roboto,Arial,sans-serif;color:var(--yt-spec-text-secondary,#606060)}
html[dark] #${PAGE_ID} .types{color:#aaa}
#${PAGE_ID} .types label{display:inline-flex;align-items:center;gap:6px;cursor:pointer;user-select:none}
#${PAGE_ID} .types input{width:15px;height:15px;margin:0;accent-color:#065fd4;cursor:pointer}
#${PAGE_ID} .acts{margin-left:auto;display:flex;gap:8px;align-items:center;flex-wrap:wrap}
#${PAGE_ID} .acts button,#${PAGE_ID} .status button{all:unset;cursor:pointer;padding:6px 12px;border-radius:16px;
  background:var(--yt-spec-badge-chip-background,#0000000d);font:13px Roboto,Arial,sans-serif;color:inherit}
html[dark] #${PAGE_ID} .acts button,html[dark] #${PAGE_ID} .status button{background:#ffffff1a}
#${PAGE_ID} .acts button:hover,#${PAGE_ID} .status button:hover{background:#0000001a}
#${PAGE_ID} .acts button.on{background:var(--yt-spec-text-primary,#0f0f0f);color:var(--yt-spec-static-brand-white,#fff)}
html[dark] #${PAGE_ID} .acts button.on{background:#f1f1f1;color:#0f0f0f}
#${PAGE_ID} .newpill{font:600 11px/16px Roboto,Arial,sans-serif;padding:2px 8px;border-radius:8px;background:#065fd4;color:#fff}
#${PAGE_ID} .status{min-height:18px;margin:0 16px 10px;font:12px Roboto,Arial,sans-serif;color:var(--yt-spec-text-secondary,#606060)}
#${PAGE_ID} .status .err{color:#c00}
html[dark] #${PAGE_ID} .status .err{color:#f28b82}
#${PAGE_ID} .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:24px 16px;padding:0 16px}
#${PAGE_ID} .sect{grid-column:1/-1;display:flex;align-items:center;gap:8px;margin:12px 0 -6px;font:600 15px Roboto,Arial,sans-serif}
#${PAGE_ID} .sect img{width:28px;height:28px;border-radius:50%;object-fit:cover;background:#00000014}
#${PAGE_ID} .sect a{color:inherit;text-decoration:none}
#${PAGE_ID} .sect .cnt{font:400 12px Roboto,Arial,sans-serif;color:var(--yt-spec-text-secondary,#606060)}
#${PAGE_ID} .empty{padding:36px 16px;color:var(--yt-spec-text-secondary,#606060);font:14px Roboto,Arial,sans-serif;
  display:flex;flex-direction:column;gap:12px;align-items:flex-start}
#${PAGE_ID} .foot{margin:28px 16px 0;font:12px Roboto,Arial,sans-serif;color:var(--yt-spec-text-secondary,#606060)}
#${PAGE_ID} .more{display:flex;justify-content:center;align-items:center;gap:10px;margin:26px 16px 0;
  font:12px Roboto,Arial,sans-serif;color:var(--yt-spec-text-secondary,#606060)}
html[dark] #${PAGE_ID} .more{color:#aaa}
#${PAGE_ID} .more button{all:unset;cursor:pointer;padding:8px 18px;border-radius:18px;
  background:var(--yt-spec-badge-chip-background,#0000000d);font:13px Roboto,Arial,sans-serif;color:inherit}
html[dark] #${PAGE_ID} .more button{background:#ffffff1a}
#${PAGE_ID} .more button:hover{background:#0000001a}
#${PAGE_ID} .more .err{color:#c00}
html[dark] #${PAGE_ID} .more .err{color:#f28b82}
#${PAGE_ID} .ytsm-skel{aspect-ratio:16/9;border-radius:12px;background:var(--yt-spec-badge-chip-background,#0000000d);
  animation:ytsm-pulse 1.2s ease-in-out infinite}
@keyframes ytsm-pulse{0%,100%{opacity:.55}50%{opacity:1}}

.ytsm-card{display:flex;flex-direction:column;min-width:0;width:100%;box-sizing:border-box;
  align-items:flex-start;font-family:Roboto,Arial,sans-serif;color:var(--yt-spec-text-primary,#0f0f0f)}
html[dark] .ytsm-card{color:#f1f1f1}
.ytsm-card .ytsm-thumb{position:relative;display:block;width:100%;aspect-ratio:16/9;border-radius:12px;
  overflow:hidden;background:#00000014}
.ytsm-card .ytsm-thumb img{width:100%;height:100%;object-fit:cover;display:block}
.ytsm-card .ytsm-new{position:absolute;top:8px;left:8px;z-index:1;background:#065fd4;color:#fff;
  font:600 10px/16px Roboto,Arial,sans-serif;letter-spacing:.4px;padding:2px 6px;border-radius:4px}
.ytsm-card .ytsm-dur{position:absolute;right:6px;bottom:6px;z-index:1;padding:1px 4px;border-radius:4px;
  background:rgba(0,0,0,.8);color:#fff;font:500 12px/18px Roboto,Arial,sans-serif;letter-spacing:.3px}
.ytsm-card .ytsm-live{background:#cc0000}
.ytsm-card .ytsm-prev{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;
  opacity:0;transition:opacity .15s;z-index:0;pointer-events:none}
.ytsm-card .ytsm-thumb .ytsm-prev.on{opacity:1}
.ytsm-card .ytsm-row{display:flex;width:100%;gap:12px;margin-top:12px;align-items:flex-start}
.ytsm-card .ytsm-av{flex:none;width:36px;height:36px;border-radius:50%;overflow:hidden;
  background:#00000014;display:flex;align-items:center;justify-content:center;
  font:600 15px Roboto,Arial,sans-serif;color:#606060;text-decoration:none}
.ytsm-card .ytsm-av img{width:100%;height:100%;object-fit:cover}
.ytsm-card .ytsm-txt{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}
.ytsm-card .ytsm-title{font:500 14px/20px Roboto,Arial,sans-serif;color:inherit;text-decoration:none;
  display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.ytsm-card .ytsm-sub{font:400 12px/18px Roboto,Arial,sans-serif;color:var(--yt-spec-text-secondary,#606060);
  display:flex;flex-wrap:wrap;gap:4px}
.ytsm-card .ytsm-sub a{color:inherit;text-decoration:none}
html[dark] .ytsm-card .ytsm-sub{color:#aaa}
`;

  let bar = null;              // categories bar

  let pageCat = null;          // id of the open category page
  let pageEl = null;           // #ytsm-page node
  let pageVideos = null;
  let pageErrors = null;
  let pageFeeds = null;        // pagination feeds: { rec, type, token, cfg, queue, chthumb }
  let pageSeen = null;         // ids currently rendered on the category page
  let pageLoadingMore = false;
  let pageMoreIO = null;
  let pageReq = 0;
  let pageOpenedAt = 0;
  let groupByChannel = false;
  let guardTimer = null;
  const pageCache = new Map(); // category id -> { t, videos, errors, feeds }

  const rssCache = new Map();  // realChannelId -> { t, vids }
  const tabCache = new Map();  // channel record id|type -> { t, vids, token, cfg }
  const realIdRes = new Map();
  const realIdFail = new Map();
  const avatarRes = new Map();
  const enrichRes = new Map();
  const enrichFail = new Map();
  let rss404 = 0;              // 404s during the current category load
  let rssDownUntil = 0;        // skip RSS for a while when feeds look dead

  let seen = null;
  let seenP = null;

  injectCss().then(boot);

  function injectCss() {
    return new Promise((res) => {
      if (document.getElementById(CSS_ID)) return res();
      const run = () => {
        if (document.getElementById(CSS_ID)) return res();
        const s = document.createElement('style');
        s.id = CSS_ID;
        s.textContent = CSS;
        (document.head || document.documentElement).appendChild(s);
        res();
      };
      document.head ? run() : document.addEventListener('DOMContentLoaded', run, { once: true });
    });
  }

  function boot() {
    YTSM.load().then(() => {
      ensureBar();
      hookNav();
      hookPop();
      loadSeen();
      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && pageCat) {
          e.stopPropagation();
          closePage({ push: true });
        }
      }, true);
      YTSM.onChange(() => {
        if (pageCat && !YTSM.data.categories.some((c) => c.id === pageCat)) {
          closePage({ push: false });
          return;
        }
        renderChips();
      });
      const id = catFromHash();
      if (id && location.pathname === '/feed/subscriptions') openPage(id, { push: false });
    });
  }

  function hookNav() {
    window.addEventListener('yt-navigate-finish', () => {
      const hadPage = !!pageCat;
      if (hadPage) closePage({ silent: true, push: false });
      pageReq++;
      stopMoreObserver();
      pageEl?.remove();
      pageEl = null;
      pageVideos = null;
      pageErrors = null;
      pageFeeds = null;
      pageSeen = null;
      pageLoadingMore = false;
      browseHost()?.classList.remove('ytsm-page-open');
      bar?.remove();
      bar = null;
      if (location.pathname === '/feed/subscriptions') {
        ensureBar();
        const id = catFromHash();
        if (id) openPage(id, { push: false });
      }
    });
  }

  function hookPop() {
    window.addEventListener('popstate', () => {
      const id = catFromHash();
      if (id) openPage(id, { push: false });
      else closePage({ push: false });
    });
  }

  // ---------- bar UI ----------

  function ensureBar() {
    const host = browseHost();
    if (!host) { bar = null; return; }
    bar = document.getElementById(BAR_ID) || document.createElement('div');
    bar.id = BAR_ID;
    if (!bar.firstChild) {
      const t = document.createElement('span');
      t.className = 'title';
      t.textContent = 'Categories:';
      bar.appendChild(t);
      host.insertBefore(bar, host.firstChild);
    }
    renderChips();
  }

  function renderChips() {
    if (!bar) return;
    for (const el of [...bar.querySelectorAll('button, .note, .diag')]) el.remove();
    const d = YTSM.data;
    if (!d) return;

    const chip = (id, label) => {
      const b = document.createElement('button');
      b.className = 'yb' + ((id === null ? !pageCat : pageCat === id) ? ' on' : '');
      b.appendChild(document.createTextNode(label));
      b.addEventListener('click', () => {
        if (id === null) { if (pageCat) closePage({ push: true }); return; }
        if (pageCat === id) { closePage({ push: true }); return; }
        openPage(id, { push: true });
      });
      bar.appendChild(b);
    };

    chip(null, 'All');
    for (const c of d.categories) {
      chip(c.id, c.name);
    }
  }

  // ---------- native feed helpers ----------

  function browseHost() {
    return document.querySelector('ytd-browse[page-subtype="subscriptions"]');
  }

  function fetchT(url, opts, ms) {
    if (typeof AbortController !== 'function') return fetch(url, opts);
    const ac = new AbortController();
    const t = setTimeout(() => ac.abort(), ms || 10000);
    return fetch(url, { ...(opts || {}), signal: ac.signal }).finally(() => clearTimeout(t));
  }

  function chanHref(handle, id) {
    if (handle) return 'https://www.youtube.com/' + handle;
    return id && String(id).startsWith('UC') ? 'https://www.youtube.com/channel/' + id : null;
  }

  // ---------- category page ----------

  function catFromHash() {
    const m = (location.hash || '').match(HASH_RE);
    if (!m) return null;
    try { return decodeURIComponent(m[1]); } catch (_) { return m[1]; }
  }

  function pushCatHash(id) {
    try {
      const base = location.pathname + location.search;
      history.pushState({ ytsmCat: id || null }, '',
        id ? base + '#ytsm-cat=' + encodeURIComponent(id) : base);
    } catch (_) { /* hash routing is best-effort */ }
  }

  function mountPageEl(host) {
    if (!pageEl) return;
    const results = host.querySelector(':scope > ytd-two-column-browse-results-renderer');
    if (results) {
      if (results.nextSibling !== pageEl) host.insertBefore(pageEl, results.nextSibling);
    } else if (pageEl.parentElement !== host) {
      host.appendChild(pageEl);
    }
  }

  function mkBtn(label, cls, onClick) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = cls || '';
    b.textContent = label;
    b.addEventListener('click', onClick);
    return b;
  }

  function openOptions() {
    try {
      if (chrome.runtime && typeof chrome.runtime.sendMessage === 'function') {
        const p = chrome.runtime.sendMessage({ type: 'ytsm:open-options' });
        if (p && typeof p.catch === 'function') p.catch(() => {});
        return;
      }
    } catch (_) { /* fall through */ }
    try {
      const url = chrome.runtime && chrome.runtime.getURL('options/options.html');
      if (url) window.open(url, '_blank');
    } catch (_) { /* ignore */ }
  }

  function pageShell(cat) {
    const el = document.createElement('div');
    el.id = PAGE_ID;

    const head = document.createElement('div');
    head.className = 'head';
    const back = mkBtn('←', 'back', () => closePage({ push: true }));
    back.title = 'Back to All';
    back.setAttribute('aria-label', 'Back to All');
    const h2 = document.createElement('h2');
    h2.textContent = cat.name;
    const meta = document.createElement('span');
    meta.className = 'meta';
    const acts = document.createElement('div');
    acts.className = 'acts';
    const newp = document.createElement('span');
    newp.className = 'newpill';
    newp.hidden = true;
    const subsBtn = mkBtn('Subs only', '', () => {
      const next = !cat.subsOnly;
      cat.subsOnly = next;
      subsBtn.classList.toggle('on', next);
      YTSM.update((dt) => {
        const c = dt.categories.find((x) => x.id === cat.id);
        if (c) c.subsOnly = next;
      }).catch(() => {});
      if (pageVideos) renderVideos(cat, pageVideos, pageErrors || [], { loading: false });
    });
    subsBtn.classList.toggle('on', !!cat.subsOnly);
    subsBtn.title = "Only show videos from channels you're subscribed to on YouTube";
    const groupBtn = mkBtn('Group by channel', '', () => {
      groupByChannel = !groupByChannel;
      groupBtn.classList.toggle('on', groupByChannel);
      if (pageVideos) renderVideos(cat, pageVideos, pageErrors || [], { loading: false });
    });
    groupBtn.classList.toggle('on', groupByChannel);
    const refresh = mkBtn('Refresh', '', () => openPage(cat.id, { push: false, force: true }));
    acts.append(newp, subsBtn, groupBtn, refresh);
    head.append(back, h2, meta, acts);

    const typesRow = document.createElement('div');
    typesRow.className = 'types';
    const enabled = catTypes(cat);
    for (const t of TYPES) {
      const label = document.createElement('label');
      if (t.title) label.title = t.title;
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.value = t.id;
      cb.checked = enabled.includes(t.id);
      cb.addEventListener('change', () => {
        const next = [...typesRow.querySelectorAll('input:checked')].map((i) => i.value);
        YTSM.update((dt) => {
          const c = dt.categories.find((x) => x.id === cat.id);
          if (c) c.types = next;
        }).then(() => {
          pageCache.delete(cat.id);
          openPage(cat.id, { push: false });
        }).catch(() => {});
      });
      label.append(cb, document.createTextNode(' ' + t.label));
      typesRow.appendChild(label);
    }

    const status = document.createElement('div');
    status.className = 'status';
    const grid = document.createElement('div');
    grid.className = 'grid';
    const more = document.createElement('div');
    more.className = 'more';
    more.hidden = true;
    const foot = document.createElement('div');
    foot.className = 'foot';
    foot.textContent = 'Newest uploads from each channel. Scroll for older videos, shorts and streams.';
    el.append(head, typesRow, status, grid, more, foot);
    return el;
  }

  async function openPage(catId, opts = {}) {
    const d = YTSM.data;
    const cat = d && d.categories.find((c) => c.id === catId);
    if (!cat) {
      if (opts.push !== false) pushCatHash(null);
      closePage({ push: false });
      return;
    }
    const host = browseHost();
    if (!host) {
      if ((opts.tries || 0) < 20) {
        setTimeout(() => openPage(catId, { ...opts, tries: (opts.tries || 0) + 1 }), 300);
      }
      return;
    }
    if (opts.push !== false) pushCatHash(cat.id);
    stopMoreObserver();
    pageCat = cat.id;
    pageOpenedAt = Date.now();
    pageVideos = [];
    pageErrors = [];
    pageFeeds = [];
    pageSeen = new Set();
    pageLoadingMore = false;
    pageReq++;
    const token = pageReq;

    host.classList.add('ytsm-page-open');
    pageEl?.remove();
    pageEl = pageShell(cat);
    mountPageEl(host);
    setupMoreObserver();
    renderChips();
    renderLoading(cat);
    startGuard();

    await loadSeen();
    const cached = opts.force ? null : pageCache.get(cat.id);
    if (cached && Date.now() - cached.t < RSS_TTL) {
      pageVideos = cached.videos;
      pageErrors = cached.errors;
      pageFeeds = cached.feeds || [];
      for (const f of pageFeeds) {
        if (f.rec) f.rec = (YTSM.data.channels && YTSM.data.channels[f.rec.id]) || f.rec;
      }
      pageSeen = new Set((pageVideos || []).map((v) => v.id));
      renderVideos(cat, pageVideos, pageErrors, { loading: false });
      return;
    }

    const partial = { done: false };
    const timer = setTimeout(() => {
      if (token !== pageReq || partial.done) return;
      if (pageVideos.length) renderVideos(cat, pageVideos.slice(), pageErrors.slice(), { loading: true });
    }, 3500);

    try {
      const res = await loadCategory(cat, !!opts.force, (p) => {
        if (token !== pageReq) return;
        pageVideos = p.videos;
        pageErrors = p.errors;
      });
      partial.done = true;
      if (token !== pageReq) return;
      pageVideos = res.videos;
      pageErrors = res.errors;
      pageFeeds = res.feeds || [];
      pageSeen = new Set(pageVideos.map((v) => v.id));
      pageCache.set(cat.id, { t: Date.now(), videos: res.videos, errors: res.errors, feeds: pageFeeds });
      renderVideos(cat, res.videos, res.errors, { loading: false });
    } catch (err) {
      partial.done = true;
      if (token !== pageReq) return;
      pageFeeds = [];
      pageErrors = [{ id: '', name: 'category', why: String((err && err.message) || err) }];
      renderVideos(cat, pageVideos || [], pageErrors, { loading: false });
    } finally {
      clearTimeout(timer);
    }
  }

  function closePage(opts = {}) {
    const cat = pageCat;
    if (cat) {
      pageCat = null;
      pageReq++;
      stopGuard();
      stopMoreObserver();
      pageEl?.remove();
      pageEl = null;
      pageVideos = null;
      pageErrors = null;
      pageFeeds = null;
      pageSeen = null;
      pageLoadingMore = false;
      browseHost()?.classList.remove('ytsm-page-open');
      if (Date.now() - pageOpenedAt > 1500) markSeen(cat);
      renderChips();
    }
    if (opts.push) pushCatHash(null);
    if (!opts.silent && location.pathname === '/feed/subscriptions') ensureBar();
  }

  function pagePending() {
    return (pageFeeds || []).some((f) => f && (f.token || (f.queue && f.queue.length)));
  }

  function syncMore() {
    if (!pageEl) return;
    const more = pageEl.querySelector('.more');
    if (!more) return;
    more.innerHTML = '';
    if (pageLoadingMore) {
      more.hidden = false;
      more.textContent = 'Loading more…';
      return;
    }
    const failed = (pageFeeds || []).some((f) => f && f.errAt);
    if (!pagePending()) {
      more.hidden = true;
      return;
    }
    more.hidden = false;
    const btn = mkBtn('Load more', '', () => {
      for (const f of pageFeeds || []) f.errAt = 0;
      loadMore();
    });
    more.appendChild(btn);
    if (failed) {
      const s = document.createElement('span');
      s.className = 'err';
      s.textContent = 'Some channels failed to load more.';
      more.appendChild(s);
    }
  }

  function setupMoreObserver() {
    stopMoreObserver();
    if (typeof IntersectionObserver !== 'function' || !pageEl) return;
    const more = pageEl.querySelector('.more');
    if (!more) return;
    pageMoreIO = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (e && e.isIntersecting) { loadMore(); return; }
      }
    }, { rootMargin: '900px 0px' });
    pageMoreIO.observe(more);
  }

  function stopMoreObserver() {
    if (pageMoreIO) { pageMoreIO.disconnect(); pageMoreIO = null; }
  }

  async function loadMore() {
    if (!pageCat || !pageEl || pageLoadingMore) return;
    const cat = YTSM.data && YTSM.data.categories.find((c) => c.id === pageCat);
    if (!cat) return;
    if (!pagePending()) return;
    const req = pageReq;
    pageLoadingMore = true;
    syncMore();

    const feeds = pageFeeds || [];
    await poolAll(feeds, 4, async (f) => {
      if (req !== pageReq) return;
      if (f.queue && f.queue.length) return;
      if (!f.token || f.done) return;
      if (f.errAt && Date.now() - f.errAt < 60_000) return;
      try {
        const r = await fetchTabMore(f);
        if (req !== pageReq) return;
        f.token = r.token || null;
        if (!f.token) f.done = true;
        f.queue = r.items || [];
        f.errAt = 0;
      } catch (e) {
        f.errAt = Date.now();
        f.err = String((e && e.message) || e);
      }
    });
    if (req !== pageReq) { pageLoadingMore = false; return; }

    for (const f of feeds) {
      const q = f.queue || [];
      let n = 0;
      while (q.length && n < 15) {
        const raw = q.shift();
        if (!raw || !raw.id || pageSeen.has(raw.id)) continue;
        pageSeen.add(raw.id);
        pageVideos.push({
          ...raw,
          type: f.type,
          yc: f.rec.id,
          chname: raw.author || f.rec.name || '',
          chhandle: f.rec.handle || (f.rec.id.startsWith('@') ? f.rec.id : null),
          chthumb: f.chthumb || f.rec.thumb || null
        });
        n++;
      }
    }

    pageVideos.sort((a, b) => (b.live ? 1 : 0) - (a.live ? 1 : 0) || (b.pub || 0) - (a.pub || 0));
    pageLoadingMore = false;
    pageCache.set(cat.id, { t: Date.now(), videos: pageVideos, errors: pageErrors || [], feeds: pageFeeds });
    renderVideos(cat, pageVideos, pageErrors || [], { loading: false });
  }

  function startGuard() {
    if (guardTimer) return;
    guardTimer = setInterval(() => {
      if (!pageCat) { stopGuard(); return; }
      const host = browseHost();
      if (!host) return;
      if (!host.classList.contains('ytsm-page-open')) host.classList.add('ytsm-page-open');
      if (!pageEl || pageEl.parentElement !== host) {
        mountPageEl(host);
        const cat = YTSM.data?.categories.find((c) => c.id === pageCat);
        if (cat && pageEl) renderVideos(cat, pageVideos || [], pageErrors || [], { loading: false });
      }
      if (!document.getElementById(BAR_ID)) ensureBar();
    }, 1000);
  }

  function stopGuard() {
    if (guardTimer) { clearInterval(guardTimer); guardTimer = null; }
  }

  function renderLoading(cat) {
    if (!pageEl) return;
    const meta = pageEl.querySelector('.meta');
    if (meta) meta.textContent = cat.channels.length + ' channel' + (cat.channels.length === 1 ? '' : 's');
    const status = pageEl.querySelector('.status');
    if (status) status.textContent = 'Loading ' + cat.channels.length + ' channel' + (cat.channels.length === 1 ? '' : 's') + '…';
    const grid = pageEl.querySelector('.grid');
    if (!grid) return;
    grid.innerHTML = '';
    for (let i = 0; i < 8; i++) {
      const s = document.createElement('div');
      s.className = 'ytsm-skel';
      grid.appendChild(s);
    }
  }

  function fmtViews(n) {
    if (!(n > 0)) return '';
    if (n >= 1e9) return (n / 1e9).toFixed(1).replace(/\.0$/, '') + 'B';
    if (n >= 1e6) return (n / 1e6).toFixed(1).replace(/\.0$/, '') + 'M';
    if (n >= 1e3) return (n / 1e3).toFixed(1).replace(/\.0$/, '') + 'K';
    return String(n);
  }

  function renderVideos(cat, videos, errors, opts) {
    if (!pageEl || pageCat !== cat.id) return;
    const visible = cat.subsOnly
      ? videos.filter((v) => {
        const ch = YTSM.data && YTSM.data.channels[v.yc];
        return !!(ch && ch.subbed);
      })
      : videos;
    const seenTs = (seen && seen[cat.id]) || 0;
    const newCount = seenTs
      ? visible.filter((v) => !v.live && v.pub && v.pub > seenTs).length
      : 0;

    const meta = pageEl.querySelector('.meta');
    if (meta) {
      meta.textContent = visible.length + ' video' + (visible.length === 1 ? '' : 's') +
        ' · ' + cat.channels.length + ' channel' + (cat.channels.length === 1 ? '' : 's') +
        (cat.subsOnly ? ' · subs only' : '');
    }
    const np = pageEl.querySelector('.newpill');
    if (np) {
      np.hidden = !newCount;
      np.textContent = newCount + ' new';
    }

    const status = pageEl.querySelector('.status');
    if (status) {
      status.innerHTML = '';
      if (opts.loading) {
        status.textContent = 'Still loading…';
      } else if (errors && errors.length) {
        const span = document.createElement('span');
        span.className = 'err';
        const short = (why) => String(why || 'failed')
          .replace(/^rss (\d+)$/, 'feed $1')
          .replace(/channel id unresolved/, 'id unresolved')
          .replace(/failed to fetch/i, 'network error');
        const shown = errors.slice(0, 3).map((e) => (e.name || e.id) + ' (' + short(e.why) + ')').join(', ');
        span.textContent = errors.length + ' channel' + (errors.length === 1 ? '' : 's') +
          ' failed: ' + shown + (errors.length > 3 ? '…' : '');
        span.title = errors.map((e) => (e.name || e.id) + ' [' + e.id + ']\n' + e.why).join('\n\n');
        try { console.warn('[YT Sub Manager] category channels failed', errors); } catch (_) { /* ignore */ }
        const retry = mkBtn('Retry', '', () => openPage(cat.id, { push: false, force: true }));
        status.append(span, document.createTextNode(' '), retry);
      }
    }

    const grid = pageEl.querySelector('.grid');
    if (!grid) return;
    grid.innerHTML = '';
    if (!visible.length) {
      const more = pageEl.querySelector('.more');
      if (more) more.hidden = true;
      const empty = document.createElement('div');
      empty.className = 'empty';
      if (!cat.channels.length) {
        empty.appendChild(document.createTextNode('No channels in this category yet.'));
        empty.appendChild(mkBtn('Open settings', '', openOptions));
      } else if (!catTypes(cat).length) {
        empty.appendChild(document.createTextNode('No content types selected. Tick Videos, Shorts or Live above.'));
      } else if (opts.loading) {
        empty.appendChild(document.createTextNode('Loading…'));
      } else if (cat.subsOnly) {
        empty.appendChild(document.createTextNode('No videos from channels you are subscribed to.'));
      } else {
        empty.appendChild(document.createTextNode('No videos found from the channels in this category.'));
      }
      grid.appendChild(empty);
      return;
    }

    for (const v of visible) v.isNew = !!(!v.live && seenTs && v.pub && v.pub > seenTs);
    if (groupByChannel) renderGrouped(visible, grid);
    else for (const v of visible) grid.appendChild(buildCard(v));
    syncMore();
  }

  function renderGrouped(videos, grid) {
    const groups = new Map();
    for (const v of videos) {
      const k = v.yc || v.chname || '?';
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(v);
    }
    const list = [...groups.values()].map((vs) => vs.sort((a, b) => (b.pub || 0) - (a.pub || 0)));
    list.sort((a, b) => (b[0]?.pub || 0) - (a[0]?.pub || 0));
    for (const vs of list) {
      const first = vs[0];
      const h = document.createElement('div');
      h.className = 'sect';
      if (first.chthumb) {
        const img = document.createElement('img');
        img.loading = 'lazy';
        img.alt = '';
        img.src = first.chthumb;
        h.appendChild(img);
      }
      const href = chanHref(first.chhandle, first.yc);
      const name = document.createElement(href ? 'a' : 'span');
      name.textContent = first.chname || first.yc || '';
      if (href) name.href = href;
      const cnt = document.createElement('span');
      cnt.className = 'cnt';
      cnt.textContent = vs.length + ' video' + (vs.length === 1 ? '' : 's');
      h.append(name, cnt);
      grid.appendChild(h);
      for (const v of vs) grid.appendChild(buildCard(v));
    }
  }

  function catTypes(cat) {
    const list = Array.isArray(cat && cat.types) ? cat.types : ['videos'];
    return TYPE_IDS.filter((id) => list.includes(id));
  }

  async function loadCategory(cat, force, onProgress) {
    const d = YTSM.data;
    rss404 = 0;
    if (force) rssDownUntil = 0;
    const types = catTypes(cat);
    if (!types.length) return { videos: [], errors: [], feeds: [] };
    const recs = [];
    const errors = [];
    for (const cid of cat.channels) {
      const rec = d.channels[cid];
      if (rec) recs.push(rec);
      else errors.push({ id: cid, name: cid, why: 'missing record' });
    }
    const videos = [];
    const feedsList = [];
    const seenVids = new Set();
    let done = 0;
    const emit = () => {
      if (onProgress) onProgress({ videos, errors, done, total: recs.length });
    };

    await poolAll(recs, 8, async (rec) => {
      try {
        await enrichRecord(rec);
        const [res, thumb] = await Promise.all([loadChannelVideos(rec, force, types), channelAvatar(rec)]);
        const vids = res.items;
        for (const v of vids) {
          if (seenVids.has(v.id)) continue;
          seenVids.add(v.id);
          videos.push({
            ...v,
            yc: rec.id,
            chname: v.author || rec.name || '',
            chhandle: rec.handle || (rec.id.startsWith('@') ? rec.id : null),
            chthumb: thumb || rec.thumb || null
          });
        }
        for (const f of res.feeds) {
          f.rec = rec;
          f.chthumb = thumb || rec.thumb || null;
          feedsList.push(f);
        }
        if (!rec.name || rec.name === rec.id) {
          const author = vids.map((v) => v.author).find(Boolean);
          if (author) {
            rec.name = author;
            YTSM.update((dt) => {
              const rr = dt.channels[rec.id];
              if (rr && (!rr.name || rr.name === rr.id)) rr.name = author;
            }).catch(() => {});
          }
        }
      } catch (err) {
        errors.push({ id: rec.id, name: rec.name, why: String((err && err.message) || err) });
      } finally {
        done++;
        emit();
      }
    });

    videos.sort((a, b) => (b.live ? 1 : 0) - (a.live ? 1 : 0) || (b.pub || 0) - (a.pub || 0));
    return { videos, errors, feeds: feedsList };
  }

  async function poolAll(list, limit, fn) {
    let i = 0;
    const n = Math.min(limit, list.length);
    await Promise.all(Array.from({ length: n }, async () => {
      while (i < list.length) {
        const item = list[i++];
        await fn(item);
      }
    }));
  }

  // ---------- seen state ----------

  function loadSeen() {
    if (seen) return Promise.resolve(seen);
    if (seenP) return seenP;
    seenP = Promise.resolve(chrome.storage.local.get(SEEN_KEY)).then((r) => {
      const raw = r && r[SEEN_KEY];
      seen = raw && typeof raw === 'object' ? { ...raw } : {};
      seenP = null;
      return seen;
    }).catch(() => {
      seen = {};
      seenP = null;
      return seen;
    });
    return seenP;
  }

  function markSeen(catId) {
    if (!catId) return;
    if (!seen) seen = {};
    seen[catId] = Date.now();
    try {
      const p = chrome.storage.local.set({ [SEEN_KEY]: seen });
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch (_) { /* ignore */ }
  }

  // ---------- records / RSS ----------

  const handleIdCache = new Map();

  function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

  function normHandle(h) {
    if (!h || typeof h !== 'string') return null;
    h = h.trim();
    if (!h) return null;
    if (!h.startsWith('@')) h = '@' + h;
    return /^@[\w.-]+$/.test(h) ? h : null;
  }

  function recHandle(rec) {
    return normHandle(rec.handle) ||
      (/^[\w.-]+$/.test(rec.id || '') && !rec.id.startsWith('UC') ? normHandle(rec.id) : null);
  }

  function matchChannelId(html) {
    if (!html) return null;
    const m = html.match(/"externalId"\s*:\s*"(UC[\w-]{22})"/) ||
      html.match(/<link rel="canonical" href="https:\/\/www\.youtube\.com\/channel\/(UC[\w-]{22})"/) ||
      html.match(/<link rel="alternate" type="application\/rss\+xml"[^>]*channel_id=(UC[\w-]{22})/) ||
      html.match(/<meta itemprop="(?:identifier|channelId)" content="(UC[\w-]{22})"/);
    return m ? m[1] : null;
  }

  function noteHandleId(handle, id) {
    const h = normHandle(handle);
    if (!h || !id) return;
    handleIdCache.set(h, id);
    try {
      chrome.storage.local.get('ytsm_handles').then((r) => {
        const map = (r && r.ytsm_handles) || {};
        if (map[h] === id) return;
        map[h] = id;
        chrome.storage.local.set({ ytsm_handles: map });
      }).catch(() => {});
    } catch (_) { /* ignore */ }
  }

  function extractAssignedJson(html, marker) {
    const at = html.indexOf(marker);
    if (at < 0) return null;
    const start = html.indexOf('{', at + marker.length);
    if (start < 0) return null;
    let depth = 0, inStr = false, esc = false;
    for (let i = start; i < html.length; i++) {
      const c = html[i];
      if (inStr) {
        if (esc) esc = false;
        else if (c === '\\') esc = true;
        else if (c === '"') inStr = false;
        continue;
      }
      if (c === '"') inStr = true;
      else if (c === '{') depth++;
      else if (c === '}') { depth--; if (depth === 0) return html.slice(start, i + 1); }
    }
    return null;
  }

  function collectLockups(node, out) {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { for (const v of node) collectLockups(v, out); return; }
    if (node.lockupViewModel) out.push(node.lockupViewModel);
    for (const k in node) collectLockups(node[k], out);
  }

  function parseShortNumber(t) {
    const m = String(t || '').replace(/,/g, '').match(/([\d.]+)\s*([KMB])?/i);
    if (!m) return null;
    const n = parseFloat(m[1]);
    if (!isFinite(n)) return null;
    const mult = { k: 1e3, m: 1e6, b: 1e9 }[(m[2] || '').toLowerCase()] || 1;
    return Math.round(n * mult) || null;
  }

  function relToTs(txt) {
    const s = String(txt || '').toLowerCase().replace(/,/g, '');
    const m = s.match(/(\d+)\s*(mo|months?|minutes?|m|years?|y|weeks?|w|days?|d|hours?|h|seconds?|s)\b/);
    if (!m) return 0;
    const n = Number(m[1]);
    const u = m[2];
    const ms = u.startsWith('mo') || u.startsWith('month') ? 2592000000
      : u.startsWith('min') || u === 'm' ? 60000
        : u.startsWith('y') ? 31536000000
          : u.startsWith('w') ? 604800000
            : u.startsWith('d') ? 86400000
              : u.startsWith('h') ? 3600000
                : 1000;
    return Date.now() - n * ms;
  }

  function activeGrid(data) {
    const c = data && data.contents;
    const tabs = (c && (c.twoColumnBrowseResultsRenderer
      ? c.twoColumnBrowseResultsRenderer.tabs
      : c.tabs)) || [];
    for (const t of tabs) {
      const r = t && t.tabRenderer;
      const g = r && r.selected && r.content && r.content.richGridRenderer;
      if (g) return g.contents || [];
    }
    for (const t of tabs) {
      const r = t && t.tabRenderer;
      const g = r && r.content && r.content.richGridRenderer;
      if (g && (g.contents || []).length) return g.contents;
    }
    return null;
  }

  function continuationToken(items) {
    for (let i = (items || []).length - 1; i >= 0; i--) {
      const c = items[i] && items[i].continuationItemRenderer;
      const cmd = c && c.continuationEndpoint && c.continuationEndpoint.continuationCommand;
      if (cmd && cmd.token) return cmd.token;
    }
    return null;
  }

  function continuationItemsOf(data) {
    const acts = (data && data.onResponseReceivedActions) || [];
    for (const a of acts) {
      const x = a && (a.appendContinuationItemsAction || a.reloadContinuationItemsCommand);
      if (x && Array.isArray(x.continuationItems)) return x.continuationItems;
    }
    const gc = data && data.continuationContents && data.continuationContents.gridContinuation;
    return (gc && gc.items) || [];
  }

  function extractTabCfg(html) {
    const key = (html.match(/"INNERTUBE_API_KEY"\s*:\s*"([^"]+)"/) || [])[1] || '';
    let ctx = null;
    const raw = extractAssignedJson(html, '"INNERTUBE_CONTEXT":');
    if (raw) { try { ctx = JSON.parse(raw); } catch (_) { ctx = null; } }
    if (!ctx) {
      const ver = (html.match(/"INNERTUBE_CLIENT_VERSION"\s*:\s*"([^"]+)"/) || [])[1] ||
        '2.20250101.00.00';
      ctx = { client: { clientName: 'WEB', clientVersion: ver, hl: 'en', gl: 'US' } };
    }
    return { key, ctx };
  }

  function parseChannelTabHtml(html, type) {
    const json = extractAssignedJson(html, 'ytInitialData = ') ||
      extractAssignedJson(html, 'ytInitialData=') ||
      extractAssignedJson(html, 'window["ytInitialData"] = ');
    if (!json) return null;
    let data;
    try { data = JSON.parse(json); } catch (_) { return null; }
    const cfg = extractTabCfg(html);
    const grid = activeGrid(data);
    if (!grid) return { items: [], token: null, cfg };
    return {
      items: type === 'shorts' ? parseShortsItems(grid) : parseVideoItems(grid),
      token: continuationToken(grid),
      cfg
    };
  }

  function parseVideoItems(items) {
    const lockups = [];
    collectLockups(items, lockups);
    const out = [];
    const seenIds = new Set();
    for (const l of lockups) {
      if (!l || l.contentType !== 'LOCKUP_CONTENT_TYPE_VIDEO' || !l.contentId) continue;
      if (seenIds.has(l.contentId)) continue;
      seenIds.add(l.contentId);
      const md = l.metadata && l.metadata.lockupMetadataViewModel;
      const title = (md && md.title &&
        (md.title.content || (md.title.runs || []).map((r) => r.text).join(''))) || '(untitled)';
      const rows = (md && md.metadata && md.metadata.contentMetadataViewModel &&
        md.metadata.contentMetadataViewModel.metadataRows) || [];
      let views = null, pub = 0, ageText = '', watchText = '';
      for (const row of rows) {
        for (const part of (row.metadataParts || [])) {
          const txt = (part.text && part.text.content) || '';
          const acc = part.accessibilityLabel || '';
          if (views == null && (/view/i.test(acc) || part.leadingIcon)) views = parseShortNumber(txt);
          if (!watchText && /\bwatching\b/i.test(txt)) watchText = txt;
          if (!pub && (/\bago\b/i.test(acc) || /\bago\b/i.test(txt))) {
            pub = relToTs(acc || txt);
            ageText = txt;
          }
        }
      }
      const img = l.contentImage && l.contentImage.thumbnailViewModel && l.contentImage.thumbnailViewModel.image;
      const sources = (img && img.sources) || [];
      const thumb = sources.length ? sources[sources.length - 1].url : null;
      const overlays = (l.contentImage && l.contentImage.thumbnailViewModel &&
        l.contentImage.thumbnailViewModel.overlays) || [];
      let dur = '', preview = '', live = false;
      for (const o of overlays) {
        const badges = o && o.thumbnailBottomOverlayViewModel && o.thumbnailBottomOverlayViewModel.badges;
        for (const b of (badges || [])) {
          const bm = b && b.thumbnailBadgeViewModel;
          const txt = bm && bm.text;
          if (bm && (bm.badgeStyle === 'THUMBNAIL_OVERLAY_BADGE_STYLE_LIVE' || txt === 'LIVE')) live = true;
          if (!dur && txt && /^\d{1,2}:\d{2}(?::\d{2})?$/.test(txt)) dur = txt;
        }
        if (!preview) {
          const srcs = o && o.animatedThumbnailOverlayViewModel &&
            o.animatedThumbnailOverlayViewModel.thumbnail &&
            o.animatedThumbnailOverlayViewModel.thumbnail.sources;
          for (const s of (srcs || [])) {
            const u = s && s.url;
            if (u && /^https:\/\/i\.ytimg\.com\/an_webp\//.test(u)) { preview = u; break; }
          }
        }
        if (dur && preview) break;
      }
      out.push({
        id: l.contentId,
        title,
        thumb,
        pub: live ? Date.now() : pub,
        views,
        dur,
        preview,
        live,
        age: live ? (watchText || 'live now') : (pub ? timeAgo(pub) : ageText)
      });
    }
    return out;
  }

  function collectShorts(n, out) {
    if (!n || typeof n !== 'object') return;
    if (n.shortsLockupViewModel) { out.push(n.shortsLockupViewModel); return; }
    for (const k in n) collectShorts(n[k], out);
  }

  function parseShortsItems(items) {
    const lockups = [];
    collectShorts(items, lockups);
    const out = [];
    const seenIds = new Set();
    for (const s of lockups) {
      const tap = s && s.onTap && s.onTap.innertubeCommand && s.onTap.innertubeCommand.reelWatchEndpoint;
      let id = tap && tap.videoId;
      if (!id && typeof s.entityId === 'string') id = s.entityId.replace(/^shorts-shelf-item-/, '');
      if (!id || seenIds.has(id)) continue;
      seenIds.add(id);
      const md = s.overlayMetadata || {};
      const title = (md.primaryText && md.primaryText.content) || '(untitled)';
      const views = parseShortNumber(md.secondaryText && md.secondaryText.content);
      const tv = s.thumbnailViewModel && s.thumbnailViewModel.thumbnailViewModel;
      const sources = (tv && tv.image && tv.image.sources) || [];
      const thumb = sources.length ? sources[sources.length - 1].url : null;
      out.push({ id, title, thumb, pub: 0, views, dur: '', preview: '', live: false, age: '' });
    }
    return out;
  }

  function typePath(type) {
    const t = TYPES.find((x) => x.id === type);
    return t ? t.path : 'videos';
  }

  function fetchChannelTab(rec, type, force) {
    const key = rec.id + '|' + type;
    const c = tabCache.get(key);
    if (!force && c && Date.now() - c.t < PAGE_TTL) return Promise.resolve(c);
    return (async () => {
      const path = typePath(type);
      const urls = [];
      if (rec.id && rec.id.startsWith('UC')) {
        urls.push('https://www.youtube.com/channel/' + rec.id + '/' + path + '?hl=en');
      }
      const h = recHandle(rec);
      if (h) urls.push('https://www.youtube.com/' + h + '/' + path + '?hl=en');
      if (!urls.length) throw new Error('no channel url');
      let lastErr = null;
      for (const url of urls) {
        try {
          const res = await fetchT(url, { credentials: 'omit' }, 15000);
          if (!res.ok) {
            lastErr = new Error('page ' + (res.status || 'error'));
          } else {
            const html = await res.text();
            const parsed = parseChannelTabHtml(html, type);
            if (parsed) {
              const rid = matchChannelId(html);
              if (rid) noteHandleId(rec.handle || h, rid);
              const og = html.match(/<meta property="og:image" content="(https:\/\/yt3\.[^"]+)"/);
              if (og && !rec.thumb) rec.thumb = og[1];
              const entry = { t: Date.now(), vids: parsed.items, token: parsed.token, cfg: parsed.cfg };
              tabCache.set(key, entry);
              return entry;
            }
            lastErr = new Error('page empty');
          }
        } catch (e) { lastErr = e; }
        await sleep(300);
      }
      throw lastErr || new Error('page failed');
    })();
  }

  async function fetchTabMore(feed) {
    const cfg = feed.cfg || {};
    const ctx = cfg.ctx ||
      { client: { clientName: 'WEB', clientVersion: '2.20250101.00.00', hl: 'en', gl: 'US' } };
    const url = 'https://www.youtube.com/youtubei/v1/browse?prettyPrint=false' +
      (cfg.key ? '&key=' + encodeURIComponent(cfg.key) : '');
    const res = await fetchT(url, {
      method: 'POST',
      credentials: 'omit',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ context: ctx, continuation: feed.token })
    }, 15000);
    if (!res.ok) throw new Error('more ' + (res.status || 'error'));
    const data = await res.json();
    const items = continuationItemsOf(data);
    return {
      items: feed.type === 'shorts' ? parseShortsItems(items) : parseVideoItems(items),
      token: continuationToken(items)
    };
  }

  function rssItems(vids) {
    return (vids || []).map((v) => ({ ...v, type: 'videos', live: false }));
  }

  async function loadChannelVideos(rec, force, types) {
    const wanted = (Array.isArray(types) && types.length ? types : ['videos'])
      .filter((t) => TYPE_IDS.includes(t));
    const ridP = realChannelId(rec).catch(() => null);
    const rssP = (async () => {
      const rid = await ridP;
      if (!rid || Date.now() < rssDownUntil) return { vids: null, err: null };
      try { return { vids: await fetchFeed(rid, force), err: null }; }
      catch (e) { return { vids: null, err: e }; }
    })();
    const tabs = wanted.map((type) => fetchChannelTab(rec, type, force).then(
      (tab) => ({ type, tab }),
      (err) => ({ type, err })
    ));
    const results = await Promise.all(tabs);
    const ok = results.filter((r) => r.tab && Array.isArray(r.tab.vids));
    const rss = ok.length
      ? await Promise.race([rssP, sleep(2000).then(() => null)])
      : await rssP;
    const rssVids = rss && rss.vids;
    if (!ok.length) {
      if (wanted.includes('videos') && rssVids && rssVids.length) {
        return { items: rssItems(rssVids), feeds: [] };
      }
      const why = results.map((r) => (wanted.length > 1 ? r.type + ': ' : '') +
        ((r.err && r.err.message) || 'page failed')).join('; ');
      throw new Error((rss && rss.err ? rss.err.message + '; ' : '') + why);
    }
    const rssById = new Map();
    if (rssVids) for (const v of rssVids) rssById.set(v.id, v);
    const feeds = [];
    const out = [];
    const seenIds = new Set();
    for (const r of ok) {
      const items = [];
      const seenFeed = new Set();
      for (const v of r.tab.vids) {
        if (seenFeed.has(v.id)) continue;
        seenFeed.add(v.id);
        const item = { ...v, type: r.type };
        const rr = rssById.get(v.id);
        if (rr && !item.live) {
          if (rr.pub) { item.pub = rr.pub; item.age = timeAgo(rr.pub); }
          if (item.views == null && rr.views != null) item.views = rr.views;
        }
        items.push(item);
      }
      feeds.push({
        type: r.type,
        token: r.tab.token || null,
        cfg: r.tab.cfg || null,
        queue: items.slice(15)
      });
      for (const item of items.slice(0, 15)) {
        if (seenIds.has(item.id)) continue;
        seenIds.add(item.id);
        out.push(item);
      }
    }
    if (!out.length && results.some((r) => r.err) && wanted.includes('videos') && rssVids && rssVids.length) {
      return { items: rssItems(rssVids), feeds: [] };
    }
    out.sort((a, b) => (b.live ? 1 : 0) - (a.live ? 1 : 0) || (b.pub || 0) - (a.pub || 0));
    return { items: out, feeds };
  }

  function enrichRecord(rec) {
    const h0 = recHandle(rec);
    if (h0 && rec.name && rec.name !== rec.id) return Promise.resolve();
    if (enrichRes.has(rec.id)) return enrichRes.get(rec.id);
    const failAt = enrichFail.get(rec.id);
    if (failAt && Date.now() - failAt < 60_000) return Promise.resolve();
    const p = (async () => {
      let learned = false;
      try {
        const target = h0 ? 'https://www.youtube.com/' + h0
          : (rec.id.startsWith('UC') ? 'https://www.youtube.com/channel/' + rec.id : null);
        if (target) {
          const res = await fetchT(target, { credentials: 'omit' }, 10000);
          if (res.ok) {
            const html = await res.text();
            const handleM = html.match(/"canonicalBaseUrl"\s*:\s*"\/(@[^"]+)"/);
            const nameM = html.match(/<meta property="og:title" content="([^"]*)"/);
            const avM = html.match(/"avatar":\{"thumbnails":\[\{"url":"(https:\/\/yt3\.[^"]+)"/) ||
              html.match(/<meta property="og:image" content="(https:\/\/yt3\.[^"]+)"/);
            const handle = handleM ? handleM[1] : null;
            const name = nameM ? nameM[1].replace(/ - YouTube$/, '') : null;
            const thumb = avM ? avM[1] : null;
            const rid = matchChannelId(html);
            if (rid && (handle || h0)) noteHandleId(handle || h0, rid);
            if (handle || name || thumb) {
              learned = true;
              if (handle && !rec.handle) rec.handle = handle;
              if (name && (!rec.name || rec.name === rec.id)) rec.name = name;
              if (thumb && !rec.thumb) rec.thumb = thumb;
              await YTSM.update((d) => {
                const r = d.channels[rec.id];
                if (!r) return;
                if (handle && !r.handle) r.handle = handle;
                if (name && (!r.name || r.name === rec.id)) r.name = name;
                if (thumb && !r.thumb) r.thumb = thumb;
              });
            }
          }
        }
      } catch (_) { /* ignore */ }
      if (!learned) enrichFail.set(rec.id, Date.now());
    })();
    enrichRes.set(rec.id, p);
    p.then(() => { enrichRes.delete(rec.id); });
    return p;
  }

  function channelAvatar(rec) {
    if (rec.thumb) return Promise.resolve(rec.thumb);
    if (avatarRes.has(rec.id)) return avatarRes.get(rec.id);
    const p = (async () => {
      try {
        const h = recHandle(rec);
        const target = h ? 'https://www.youtube.com/' + h
          : (rec.id.startsWith('UC') ? 'https://www.youtube.com/channel/' + rec.id : null);
        if (!target) return null;
        const res = await fetchT(target, { credentials: 'omit' }, 10000);
        if (!res.ok) return null;
        const html = await res.text();
        const m = html.match(/"avatar":\{"thumbnails":\[\{"url":"(https:\/\/yt3\.[^"]+)"/) ||
          html.match(/<meta property="og:image" content="(https:\/\/yt3\.[^"]+)"/);
        if (!m) return null;
        if (!rec.thumb) rec.thumb = m[1];
        await YTSM.update((d) => {
          const r = d.channels[rec.id];
          if (r && !r.thumb) r.thumb = m[1];
        });
        return m[1];
      } catch (_) { return null; }
    })();
    avatarRes.set(rec.id, p);
    p.then((u) => { if (!u) setTimeout(() => avatarRes.delete(rec.id), 60_000); });
    return p;
  }

  async function realChannelId(rec) {
    if (rec.id.startsWith('UC')) return rec.id;
    const h = recHandle(rec);
    const cached = h && handleIdCache.get(h);
    if (cached) return cached;
    if (realIdRes.has(rec.id)) return realIdRes.get(rec.id);
    const failAt = realIdFail.get(rec.id);
    if (failAt && Date.now() - failAt < 60_000) return null;
    const p = (async () => {
      if (!h) return null;
      try {
        const stored = await chrome.storage.local.get('ytsm_handles');
        const map = (stored && stored.ytsm_handles) || {};
        if (map[h]) { handleIdCache.set(h, map[h]); return map[h]; }
      } catch (_) { /* ignore */ }
      try {
        const res = await fetchT('https://www.youtube.com/' + h, { credentials: 'omit' }, 12000);
        if (res.ok) {
          const id = matchChannelId(await res.text());
          if (id) { noteHandleId(h, id); return id; }
        }
      } catch (_) { /* ignore */ }
      return null;
    })();
    realIdRes.set(rec.id, p);
    const id = await p;
    if (!id) {
      realIdRes.delete(rec.id);
      realIdFail.set(rec.id, Date.now());
    }
    return id;
  }

  async function fetchFeed(cid, force) {
    const c = rssCache.get(cid);
    if (!force && c && Date.now() - c.t < RSS_TTL) return c.vids;
    const url = 'https://www.youtube.com/feeds/videos.xml?channel_id=' + cid;
    let last = null;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const res = await fetchT(url, { credentials: 'omit' }, 10000);
        if (res.ok) {
          const vids = parseRss(await res.text());
          rssCache.set(cid, { t: Date.now(), vids });
          return vids;
        }
        if (res.status === 404) {
          rss404++;
          if (rss404 >= 3) rssDownUntil = Date.now() + 10 * 60_000;
          throw new Error('rss 404');
        }
        last = new Error('rss ' + (res.status || 'error'));
      } catch (e) {
        if (e && e.message === 'rss 404') throw e;
        last = e;
      }
      if (attempt === 0) await sleep(400);
    }
    throw last || new Error('rss failed');
  }

  function parseRss(xml) {
    const doc = new DOMParser().parseFromString(xml, 'text/xml');
    const out = [];
    for (const e of doc.getElementsByTagName('entry')) {
      const id = e.getElementsByTagName('yt:videoId')[0]?.textContent;
      if (!id) continue;
      const title = e.getElementsByTagName('title')[0]?.textContent || '(untitled)';
      const thumb = e.getElementsByTagName('media:thumbnail')[0]?.getAttribute('url');
      const pub = Date.parse(e.getElementsByTagName('published')[0]?.textContent || '') || 0;
      const author = e.getElementsByTagName('author')[0]?.getElementsByTagName('name')[0]?.textContent || '';
      const viewsRaw = e.getElementsByTagName('media:statistics')[0]?.getAttribute('views');
      const views = viewsRaw ? Number(viewsRaw) : null;
      out.push({ id, title, thumb, pub, author, views, age: timeAgo(pub) });
    }
    return out;
  }

  function timeAgo(ts) {
    if (!ts) return 'recently';
    const s = Math.floor((Date.now() - ts) / 1000);
    const units = [[31536000, 'year'], [2592000, 'month'], [604800, 'week'], [86400, 'day'], [3600, 'hour'], [60, 'minute']];
    for (const [sec, name] of units) {
      if (s >= sec) {
        const n = Math.floor(s / sec);
        return n + ' ' + name + (n === 1 ? '' : 's') + ' ago';
      }
    }
    return 'just now';
  }

  // ---------- cards ----------

  function buildCard(v) {
    const card = document.createElement('div');
    card.className = 'ytsm-card';
    card.setAttribute('ytsm-chan', v.yc || '');

    const watch = v.type === 'shorts'
      ? 'https://www.youtube.com/shorts/' + encodeURIComponent(v.id)
      : 'https://www.youtube.com/watch?v=' + encodeURIComponent(v.id);
    const author = v.chname || v.author || '';
    const chHref = chanHref(v.chhandle, v.yc);

    const thumb = document.createElement('a');
    thumb.className = 'ytsm-thumb';
    thumb.href = watch;
    thumb.setAttribute('aria-label', v.title);
    if (v.isNew) {
      const badge = document.createElement('span');
      badge.className = 'ytsm-new';
      badge.textContent = 'NEW';
      thumb.appendChild(badge);
    }
    const img = document.createElement('img');
    img.loading = 'lazy';
    img.decoding = 'async';
    img.alt = '';
    const fallbackThumb = v.thumb || `https://i.ytimg.com/vi/${encodeURIComponent(v.id)}/hqdefault.jpg`;
    img.onerror = () => {
      img.onerror = null;
      if (img.src !== fallbackThumb) img.src = fallbackThumb;
    };
    img.src = `https://i.ytimg.com/vi/${encodeURIComponent(v.id)}/hq720.jpg`;
    thumb.appendChild(img);
    if (v.preview) {
      const prev = document.createElement('img');
      prev.className = 'ytsm-prev';
      prev.alt = '';
      prev.decoding = 'async';
      prev.dataset.preview = v.preview;
      let hoverT = 0;
      let hovering = false;
      prev.addEventListener('load', () => {
        if (hovering) prev.classList.add('on');
      });
      prev.addEventListener('error', () => {
        prev.dataset.dead = '1';
        prev.classList.remove('on');
      });
      thumb.addEventListener('mouseenter', () => {
        hovering = true;
        if (prev.dataset.dead) return;
        clearTimeout(hoverT);
        hoverT = setTimeout(() => {
          if (!hovering) return;
          if (!prev.getAttribute('src')) prev.src = v.preview;
          if (prev.complete && prev.naturalWidth) prev.classList.add('on');
        }, 120);
      });
      thumb.addEventListener('mouseleave', () => {
        hovering = false;
        clearTimeout(hoverT);
        prev.classList.remove('on');
      });
      thumb.appendChild(prev);
    }
    if (v.live) {
      const live = document.createElement('span');
      live.className = 'ytsm-dur ytsm-live';
      live.textContent = 'LIVE';
      thumb.appendChild(live);
    } else if (v.dur) {
      const dur = document.createElement('span');
      dur.className = 'ytsm-dur';
      dur.textContent = v.dur;
      thumb.appendChild(dur);
    }
    card.appendChild(thumb);

    const row = document.createElement('div');
    row.className = 'ytsm-row';

    const av = document.createElement(chHref ? 'a' : 'div');
    av.className = 'ytsm-av';
    if (chHref) av.href = chHref;
    if (v.chthumb) {
      const ai = document.createElement('img');
      ai.loading = 'lazy';
      ai.alt = '';
      ai.src = v.chthumb;
      av.appendChild(ai);
    } else {
      av.textContent = (author.trim().charAt(0) || '?').toUpperCase();
    }

    const txt = document.createElement('div');
    txt.className = 'ytsm-txt';

    const title = document.createElement('a');
    title.className = 'ytsm-title';
    title.href = watch;
    title.title = v.title;
    title.textContent = v.title;

    const sub = document.createElement('div');
    sub.className = 'ytsm-sub';
    const chan = document.createElement(chHref ? 'a' : 'span');
    chan.textContent = author;
    if (chHref) chan.href = chHref;
    sub.appendChild(chan);
    const sep = (text) => {
      const d = document.createElement('span');
      d.textContent = '•';
      sub.appendChild(d);
      const t = document.createElement('span');
      t.textContent = text;
      return t;
    };
    const views = fmtViews(v.views);
    if (views) sub.appendChild(sep(views + ' views'));
    if (v.age) sub.appendChild(sep(v.age));

    txt.append(title, sub);
    row.append(av, txt);
    card.append(row);
    return card;
  }
})();
