'use strict';

// Channel pages: injects a category icon to the LEFT of the subscribe button
// and opens a category-assignment menu (search + list + create new).

(() => {
  const BTN_ID = 'ytsm-catbtn';
  const BTN_CLS = 'ytsm-btn';
  const HOST_ID = 'ytsm-menuhost';
  const CSS_ID = 'ytsm-css';

  const ICON =
    '<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true">' +
    '<path d="M10 4H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-8l-2-2z"/></svg>';

  const CSS = `
.ytsm-btn{display:inline-flex;align-items:center;justify-content:center;width:40px;height:36px;
  margin:0 8px 0 0;background:transparent;border:1px solid #0000001f;border-radius:18px;
  cursor:pointer;color:var(--yt-spec-text-primary,#0f0f0f);vertical-align:middle;padding:0;flex:none;
  align-self:center}
html[dark] .ytsm-btn,.ytsm-dark .ytsm-btn{color:#f1f1f1;border-color:#ffffff1f}
.ytsm-btn:hover{background:#0000000d}
.ytsm-dark.ytsm-btn:hover{background:#ffffff0d}
.ytsm-menu{min-width:280px;max-height:360px;overflow-y:auto;overflow-x:hidden;
  background:var(--yt-spec-menu-background,#fff);color:var(--yt-spec-text-primary,#0f0f0f);border-radius:12px;
  box-shadow:0 4px 18px #00000038,0 0 0 1px #0000001a;font:13px/1.45 Roboto,Arial,sans-serif;padding:8px 0;
  box-sizing:border-box}
html[dark] .ytsm-menu,.ytsm-dark .ytsm-menu{background:#282828;color:#f1f1f1;box-shadow:0 4px 18px #0009,0 0 0 1px #ffffff1a}
.ytsm-menu input[type=text]{width:calc(100% - 24px);margin:0 12px 8px;box-sizing:border-box;padding:7px 10px;
  border:1px solid #8884;border-radius:8px;background:transparent;color:inherit;outline:none;font:inherit}
.ytsm-item{display:flex;align-items:center;gap:8px;padding:8px 12px;cursor:pointer;white-space:nowrap}
.ytsm-item:hover{filter:brightness(0.95)}
.ytsm-item .ytsm-type{font-size:10px;padding:1px 6px;border-radius:8px;border:1px solid currentColor;opacity:.65;flex:none}
.ytsm-item .ytsm-check{margin-left:auto;flex:none}
.ytsm-item .ytsm-check:not(.on){visibility:hidden}
.ytsm-new{border-top:1px solid #8884;margin-top:4px;padding-top:6px;cursor:pointer}
.ytsm-new .t{padding:6px 12px 2px}
.ytsm-new .row2{display:none;padding:2px 12px;gap:6px}
.ytsm-new.open .row2{display:flex;flex-wrap:wrap}
.ytsm-new select{background:transparent;color:inherit;border:1px solid #8884;border-radius:6px;padding:4px;font:inherit}
.ytsm-new button{border:1px solid #8884;border-radius:6px;background:transparent;color:inherit;padding:4px 10px;cursor:pointer}
.ytsm-new .row2 input{flex:1;min-width:60px}
.ytsm-err{color:#d33;font-size:11px;padding:2px 12px 4px}
`;

  const SUBSCRIBE_SELECTORS = [
    'ytd-subscribe-button-renderer',
    'yt-subscribe-button-view-model',
    '#subscribe-button'
  ];
  const SEL_ALL = SUBSCRIBE_SELECTORS.join(', ');

  let btnEl = null;      // currently mounted button (any page state)
  let menuHost = null;
  let channel = null;    // { id, name, handle, thumb, subbed }
  let scanPending = false;
  let scanTries = 0;
  let domObserver = null;
  let breatheTimer = 0;

  // ---------- helpers ----------

  function injectCss() {
    if (document.getElementById(CSS_ID)) return;
    const s = document.createElement('style');
    s.id = CSS_ID;
    s.textContent = CSS;
    (document.head || document.documentElement).appendChild(s);
  }

  function isDark() {
    return document.documentElement.hasAttribute('dark') ||
      document.querySelector('ytd-app[dark]') != null;
  }

  function pathId() {
    const m = location.pathname.match(/^\/channel\/(UC[\w-]{22})/);
    return m ? m[1] : null;
  }

  function pathHandle() {
    const m = location.pathname.match(/^\/(@[^/?#]+)/);
    return m ? m[1] : null;
  }

  function metaId() {
    const m = document.querySelector('meta[itemprop="externalId"], meta[itemprop="channelId"]');
    const v = m?.content;
    return v && /^UC[\w-]{22}$/.test(v) ? v : null;
  }

  function jsonLdId() {
    for (const s of document.querySelectorAll('script[type="application/ld+json"]')) {
      const m = s.textContent?.match(/"https:\/\/www\.youtube\.com\/channel\/(UC[\w-]{22})"/);
      if (m) return m[1];
    }
    return null;
  }

  function headerId() {
    const a = document.querySelector('a[href^="/channel/UC"]');
    const m = a?.getAttribute('href').match(/(UC[\w-]{22})/);
    return m ? m[1] : null;
  }

  function channelName() {
    const el =
      document.querySelector('yt-page-header-view-model .yt-content-metadata-view-model span') ||
      document.querySelector('ytd-channel-name yt-formatted-string') ||
      document.querySelector('#page-header h1');
    return el?.textContent?.trim() || document.title.replace(/ - YouTube$/, '').trim();
  }

  function channelThumb() {
    const img = document.querySelector(
      'ytd-page-header-renderer img[src*="googleusercontent"], #page-header img[src*="googleusercontent"], yt-page-header-view-model img[src*="googleusercontent"], yt-img-shadow#avatar img');
    return img?.src || null;
  }

  const handleIds = new Map(); // in-memory cache per SPA session
  async function resolveHandle(handle) {
    if (handleIds.has(handle)) return handleIds.get(handle);
    try {
      const res = await fetch('https://www.youtube.com/' + handle, { credentials: 'omit' });
      if (res.ok) {
        const m = (await res.text()).match(/"externalId"\s*:\s*"(UC[\w-]{22})"/);
        if (m) {
          handleIds.set(handle, m[1]);
          // persist handle->id mapping for the feed script
          chrome.storage.local.get('ytsm_handles').then((r) => {
            const h = r.ytsm_handles || {};
            h[handle] = m[1];
            chrome.storage.local.set({ ytsm_handles: h });
          });
          return m[1];
        }
      }
    } catch (_) { /* ignore */ }
    return null;
  }

  function subbedState() {
    const btn = document.querySelector('ytd-subscribe-button-renderer, yt-subscribe-button-view-model');
    const t = (btn?.textContent || '').trim();
    if (t === 'Subscribed') return true;
    if (t === 'Subscribe') return false;
    return null; // unknown locale
  }

  async function resolveChannel() {
    const id = pathId() || metaId() || jsonLdId() || headerId();
    const handle = pathHandle();
    if (!id && !handle) return null;
    const realId = id || (handle ? await resolveHandle(handle) : null);
    return {
      id: realId || handle, // pseudo-id (handle) is fine; feed script stores handle mappings too
      name: channelName(),
      handle: handle,
      thumb: channelThumb(),
      subbed: subbedState() ?? undefined
    };
  }

  // ---------- button mounting ----------

  function scheduleScan() {
    if (scanPending) return;
    scanPending = true;
    requestAnimationFrame(scan);
  }

  function scan() {
    scanPending = false;
    if (document.hidden) return; // resume via visibilitychange
    injectCss();

    const onChannel =
      pathId() || pathHandle() ||
      document.querySelector(SEL_ALL) != null;

    if (!onChannel) {
      if (domObserver) { domObserver.disconnect(); domObserver = null; }
      teardown(false);
      return;
    }

    // observe while on channel/watch pages so late-rendered headers are caught
    if (!domObserver) {
      domObserver = new MutationObserver(scheduleBreathing);
      domObserver.observe(document.body, { childList: true, subtree: true });
    }

    // pick the first visible subscribe container
    let container = null;
    for (const sel of SUBSCRIBE_SELECTORS) {
      for (const el of document.querySelectorAll(sel)) {
        if (el.offsetWidth || el.offsetHeight || el.getClientRects().length) { container = el; break; }
      }
      if (container) break;
    }
    if (!container) {
      if (scanTries++ < 900) scheduleScan(); // keep polling until it renders (~15s)
      return;
    }
    scanTries = 0;

    // never leave stale/duplicate buttons behind
    for (const old of document.querySelectorAll('.' + BTN_CLS + ', #' + BTN_ID)) old.remove();

    // insert to the LEFT of the actual visible subscribe button
    let anchor = null;
    for (const b of container.querySelectorAll('button')) {
      if (b.offsetWidth || b.offsetHeight) { anchor = b; break; }
    }
    const parent = anchor ? anchor.parentElement : container;
    const beforeNode = anchor || container.firstChild;

    const btn = document.createElement('button');
    btn.id = BTN_ID;
    btn.className = BTN_CLS + (isDark() ? ' ytsm-dark' : '');
    btn.title = 'Manage categories for this channel';
    btn.setAttribute('aria-label', 'YT Sub Manager categories');
    btn.innerHTML = ICON;
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      openMenu(btn);
    });
    parent.insertBefore(btn, beforeNode);
    btnEl = btn;
  }

  function teardown(removeObserver) {
    btnEl?.remove();
    document.getElementById(BTN_ID)?.remove();
    document.querySelectorAll('.' + BTN_CLS).forEach((b) => b.remove());
    btnEl = null;
    closeMenu();
    channel = null;
    if (removeObserver && domObserver) { domObserver.disconnect(); domObserver = null; }
  }

  function closeMenu() {
    if (!menuHost) return;
    menuHost.remove();
    if (menuHost.__off) menuHost.__off();
    menuHost = null;
  }

  // ---------- menu (shadow DOM) ----------

  async function openMenu(btn) {
    closeMenu();
    await YTSM.load();
    if (!channel) channel = await resolveChannel();
    if (!channel) return;

    // persist channel + its subscription state once, on open
    await YTSM.ensureChannel(channel);

    const dark = isDark();
    const r = btn.getBoundingClientRect();
    menuHost = document.createElement('div');
    menuHost.id = HOST_ID;
    menuHost.style.cssText = 'position:absolute;top:' + (r.bottom + scrollY + 6) + 'px;left:' +
      (r.left + scrollX) + 'px;width:0;height:0;z-index:220000';
    document.documentElement.appendChild(menuHost);
    const shadow = menuHost.attachShadow({ mode: 'open' });
    const css = document.createElement('style');
    css.textContent = CSS;
    shadow.appendChild(css);

    const menu = document.createElement('div');
    menu.className = 'ytsm-menu' + (dark ? ' ytsm-dark' : '');
    shadow.appendChild(menu);

    const search = document.createElement('input');
    search.type = 'text';
    search.placeholder = 'Search categories...';
    menu.appendChild(search);

    const listEl = document.createElement('div');
    listEl.textContent = 'Loading...';
    menu.appendChild(listEl);

    const newBox = document.createElement('div');
    newBox.className = 'ytsm-new';
    const newLabel = document.createElement('div');
    newLabel.className = 'ytsm-item t';
    newLabel.textContent = '+ Create new category';
    const newRow2 = document.createElement('div');
    newRow2.className = 'row2';
    const nameIn = document.createElement('input');
    nameIn.type = 'text';
    nameIn.placeholder = 'Category name';
    const typeSel = document.createElement('select');
    for (const t of ['inclusive', 'exclusive']) {
      const o = document.createElement('option');
      o.value = t;
      o.textContent = t;
      typeSel.appendChild(o);
    }
    const createBtn = document.createElement('button');
    createBtn.textContent = 'Create';
    const err = document.createElement('div');
    err.className = 'ytsm-err';
    newRow2.append(nameIn, typeSel, createBtn);
    newBox.append(newLabel, newRow2, err);
    menu.appendChild(newBox);

    // re-render from FRESH storage data every time; never trust the cache
    async function renderList(filter) {
      const d = await YTSM.load();
      listEl.textContent = '';
      const f = (filter || '').trim().toLowerCase();
      let shown = 0;
      for (const c of d.categories) {
        if (f && !(c.name || '').toLowerCase().includes(f)) continue;
        shown++;
        const isMember = c.channels.includes(channel.id);
        const row = document.createElement('div');
        row.classList.add('ytsm-item');
        row.classList.toggle('on', isMember);
        const nm = document.createElement('span');
        nm.textContent = c.name;
        const ty = document.createElement('span');
        ty.className = 'ytsm-type';
        ty.textContent = c.type === 'exclusive' ? 'exclusive' : 'inclusive';
        const ck = document.createElement('span');
        ck.className = 'ytsm-check' + (isMember ? ' on' : '');
        ck.textContent = '✓';
        row.append(nm, ty, ck);
        row.addEventListener('click', async () => {
          const dd = await YTSM.load();
          const cc = dd.categories.find((x) => x.id === c.id);
          if (!cc) { renderList(filter); return; }
          if (!cc.channels.includes(channel.id)) await YTSM.ensureChannel(channel);
          await YTSM.toggleCategory(channel.id, c.id);
          renderList(search.value);
        });
        listEl.appendChild(row);
      }
      if (!shown) {
        const empty = document.createElement('div');
        empty.className = 'ytsm-item';
        empty.textContent = filter ? 'No match' : 'No categories yet';
        listEl.appendChild(empty);
      }
    }

    search.addEventListener('input', () => void renderList(search.value));
    newLabel.addEventListener('click', () => {
      newBox.classList.toggle('open');
      if (newBox.classList.contains('open')) nameIn.focus();
    });
    nameIn.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') createBtn.click();
      if (e.key === 'Escape') closeMenu();
    });
    createBtn.addEventListener('click', async () => {
      const name = nameIn.value.trim();
      if (!name) { err.textContent = 'Enter a name.'; return; }
      const d = await YTSM.load();
      if (d.categories.some((c) => (c.name || '').toLowerCase() === name.toLowerCase())) {
        err.textContent = 'Category already exists.';
        return;
      }
      err.textContent = '';
      const cat = await YTSM.createCategory(name, typeSel.value);
      await YTSM.ensureChannel(channel);
      await YTSM.toggleCategory(channel.id, cat.id);
      nameIn.value = '';
      newBox.classList.remove('open');
      renderList(search.value);
    });
    renderList('');
    setTimeout(() => search.focus(), 0);

    // close on outside click / Escape
    const outside = (e) => {
      if (e.composedPath().includes(menuHost)) return;
      closeMenu();
    };
    const esc = (e) => {
      if (e.key === 'Escape') closeMenu();
    };
    document.addEventListener('mousedown', outside, true);
    document.addEventListener('keydown', esc, true);
    menuHost.__off = () => {
      document.removeEventListener('mousedown', outside, true);
      document.removeEventListener('keydown', esc, true);
    };
  }

  // observer activity path: debounce ~200ms so YouTube's render churn doesn't
  // trigger a scan every animation frame
  function scheduleBreathing() {
    if (breatheTimer) return;
    breatheTimer = setTimeout(() => {
      breatheTimer = 0;
      scheduleScan();
    }, 200);
  }

  // SPA navigation (works for initial loads too; YouTube fires this on first paint)
  window.addEventListener('yt-navigate-finish', () => {
    teardown(false);
    scanTries = 0;
    scheduleScan();
  });
  // some flows only emit the older event
  window.addEventListener('yt-page-data-updated', () => {
    scanTries = 0;
    scheduleScan();
  });
  // if a rescan was skipped while hidden, resume when visible
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) scheduleScan();
  });

  scheduleScan();
})();
