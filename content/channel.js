'use strict';

// Channel pages: injects a category icon next to the subscribe/bell button and
// opens a category-assignment menu (search + list + create new).

(() => {
  const BTN_ID = 'ytsm-catbtn';
  const HOST_ID = 'ytsm-menuhost';
  const CSS_ID = 'ytsm-css';

  const ICON =
    '<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true">' +
    '<path d="M10 4H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-8l-2-2z"/></svg>';

  const CSS = `
.ytsm-btn{display:inline-flex;align-items:center;justify-content:center;width:40px;height:36px;
  margin-inline-start:8px;background:transparent;border:1px solid #0000001f;border-radius:18px;
  cursor:pointer;color:var(--yt-spec-text-primary,#0f0f0f);vertical-align:middle;padding:0;flex:none}
html[dark] .ytsm-btn,.ytsm-dark .ytsm-btn{color:#f1f1f1;border-color:#ffffff1f}
.ytsm-btn:hover{background:#0000000d}
.ytsm-dark.ytsm-btn:hover{background:#ffffff0d}
.ytsm-menu{min-width:280px;max-height:360px;overflow-y:auto;overflow-x:hidden;
  background:var(--surface-1,#fff);color:var(--yt-spec-text-primary,#0f0f0f);border-radius:12px;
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

  const mountedIn = new WeakSet();
  let menuHost = null;
  let channel = null; // { id, name, handle, thumb, subbed }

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
      id: realId || handle, // fall back to handle as pseudo-id (feed script uses stored handles too)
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
  let scanPending = false;
  let scanTries = 0;

  function scan() {
    scanPending = false;
    if (document.hidden) return; // pause work in background tabs
    injectCss();

    const onChannel =
      pathId() || pathHandle() ||
      document.querySelector('ytd-subscribe-button-renderer, yt-subscribe-button-view-model') != null;

    if (!onChannel) { teardown(); return; }

    let container = null;
    for (const sel of SUBSCRIBE_SELECTORS) {
      const el = document.querySelector(sel);
      if (el && (el.offsetWidth || el.offsetHeight)) { container = el; break; }
    }
    if (!container) {
      if (scanTries++ < 600) scheduleScan(); // stop scanning after ~10s idle
      return;
    }
    if (mountedIn.has(container)) return;

    const btn = document.createElement('button');
    btn.id = BTN_ID;
    btn.className = 'ytsm-btn' + (isDark() ? ' ytsm-dark' : '');
    btn.title = 'Manage categories for this channel';
    btn.setAttribute('aria-label', 'YT Sub Manager categories');
    btn.innerHTML = ICON;
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      openMenu(btn);
    });
    container.appendChild(btn);
    mountedIn.add(container);
  }

  function teardown() {
    document.getElementById(BTN_ID)?.remove();
    menuHost?.remove();
    menuHost = null;
    mountedIn.clear();
    channel = null;
  }

  // ---------- menu (shadow DOM) ----------

  function closeMenu() {
    if (!menuHost) return;
    menuHost.remove();
    if (menuHost.__off) menuHost.__off();
    menuHost = null;
  }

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
      (r.right + scrollX) + 'px;width:0;height:0;z-index:220000';
    (document.documentElement).appendChild(menuHost);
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
    menu.appendChild(listEl);

    const newBox = document.createElement('div');
    newBox.className = 'ytsm-new';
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
    newBox.append(newRow2, err);
    menu.appendChild(newBox);

    const exitNew = document.createElement('div');
    exitNew.className = 'ytsm-item t';
    exitNew.textContent = '+ Create new category';
    newBox.insertBefore(exitNew, newRow2);

    renderList(search.value);

    function renderList(filter) {
      listEl.textContent = '';
      const f = (filter || '').trim().toLowerCase();
      let shown = 0;
      for (const c of YTSM.data.categories) {
        if (f && !c.name.toLowerCase().includes(f)) continue;
        shown++;
        const row = document.createElement('div');
        row.classList.add('ytsm-item');
        row.classList.toggle('on', c.channels.includes(channel.id));
        const nm = document.createElement('span');
        nm.textContent = c.name;
        const ty = document.createElement('span');
        ty.className = 'ytsm-type';
        ty.textContent = c.type === 'exclusive' ? 'exclusive' : 'inclusive';
        const ck = document.createElement('span');
        ck.className = 'ytsm-check' + (c.channels.includes(channel.id) ? ' on' : '');
        ck.textContent = '✓';
        row.append(nm, ty, ck);
        row.addEventListener('click', async () => {
          if (!c.channels.includes(channel.id)) await YTSM.ensureChannel(channel);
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

    search.addEventListener('input', () => renderList(search.value));
    exitNew.addEventListener('click', () => {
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
      if (d.categories.some((c) => c.name.toLowerCase() === name.toLowerCase())) {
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

  // re-scan when navigating across pages (SPA events) and on DOM growth
  document.addEventListener('yt-navigate-finish', () => {
    teardown();
    scanTries = 0;
    scheduleScan();
  });
  new MutationObserver(scheduleBreathing).observe(document.body, { childList: true, subtree: true });
  let breatheTimer = 0;
  function scheduleBreathing() {
    if (breatheTimer) return;
    breatheTimer = setTimeout(() => {
      breatheTimer = 0;
      scheduleScan();
    }, 300);
  }
})();
