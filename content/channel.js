'use strict';

// Channel & video pages: injects a folder-plus icon to the LEFT of the
// subscribe button and opens the category-assignment menu.

(() => {
  // YouTube Music uses a completely different UI; nothing to mount there
  if (location.hostname.startsWith('music.')) return;

  const BTN_ID = 'ytsm-catbtn';
  const BTN_CLS = 'ytsm-btn';
  const HOST_ID = 'ytsm-menuhost';
  const CSS_ID = 'ytsm-css';

  const ICON =
    '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' +
    '<path d="M3.5 5.5H9l2 2h9a1 1 0 0 1 1 1V18a1 1 0 0 1-1 1H3.5a1 1 0 0 1-1-1v-11.5a1 1 0 0 1 1-1z"/>' +
    '<path d="M12 10.5v5M9.5 13h5"/></svg>';

  const CSS = `
.ytsm-btn{display:inline-flex;align-items:center;justify-content:center;width:36px;height:36px;
  margin:0 4px 0 0;background:transparent;border:1px solid #0000001f;border-radius:18px;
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
.ytsm-item .ytsm-type{font-size:10px;padding:1px 6px;border-radius:8px;border:1px solid currentColor;
  opacity:.65;flex:none;margin-left:auto}
.ytsm-item .ytsm-check{flex:none}
.ytsm-item .ytsm-check:not(.on){visibility:hidden}
.ytsm-new{border-top:1px solid #8884;margin-top:4px;padding-top:6px;cursor:pointer}
.ytsm-new .lbl{padding:6px 12px 2px}
.ytsm-new .row1{display:none;padding:2px 12px 0}
.ytsm-new.open .row1{display:block}
.ytsm-new .row2{display:none;padding:4px 12px 2px;gap:8px;align-items:center}
.ytsm-new.open .row2{display:flex}
.ytsm-new select{background:transparent;color:inherit;border:1px solid #8884;border-radius:6px;padding:4px;font:inherit;flex:1}
.ytsm-create{border:0!important;border-radius:6px!important;background:#a5e8ae!important;color:#12341a!important;
  font-weight:600;padding:6px 14px!important;cursor:pointer}
.ytsm-create:hover{filter:brightness(.95)}
.ytsm-err{color:#d33;font-size:11px;padding:2px 12px 4px}
`;

  const SUBSCRIBE_SELECTORS = [
    'ytd-subscribe-button-renderer',
    'yt-subscribe-button-view-model',
    '#subscribe-button',
    'ytd-watch-metadata #subscribe-button',
    'yt-watch-metadata #subscribe-button',
    'yt-video-owner-view-model #subscribe-button',
    '#owner #subscribe-button',
    'ytd-reel-player-overlay-renderer ytd-subscribe-button-renderer',
    'ytd-shorts ytd-subscribe-button-renderer'
  ];

  function isChannelPath() {
    return /^\/(channel\/UC[\w-]{22}|@[^/?#]+|c\/[^/?#]+|user\/[^/?#]+)/.test(location.pathname) ||
      pathId() != null || pathHandle() != null;
  }

  function isWatchPath() {
    return location.pathname === '/watch' || /^\/shorts\//.test(location.pathname);
  }

  // Page-wide scan: find the actual subscribe button regardless of YouTube's
  // element/class renaming. Matches by button text or aria-label; the masthead
  // is always excluded so global nav elements can never match.
  function findSubscribeButton() {
    const mast = document.querySelector('ytd-masthead');
    for (const b of document.querySelectorAll('button, [role="button"]')) {
      if (mast && mast.contains(b)) continue;
      const t = (b.textContent || '').trim();
      const a = b.getAttribute('aria-label') || '';
      if (/^(un)?subscribe(d)?$/i.test(t) || /^(un)?subscribe/i.test(a)) {
        if (b.offsetWidth || b.offsetHeight || b.getClientRects().length) return b;
      }
    }
    return null;
  }

  // Notification bell (shown for channels you ARE subscribed to). Some builds
  // shorten the subscribed state to a bell-only button with no "Subscribed" text.
  const BELL_SELS = [
    'yt-bell-button-renderer',
    'yt-bell-button-view-model',
    'ytd-notification-preference-button-renderer',
    '#notification-preference-button',
    'button[aria-label*="notification" i]',
    'button[aria-label*="bell" i]',
    '[title*="notification" i]',
    '[id*="notification-preference" i]'
  ];

  function findBellButton() {
    const mast = document.querySelector('ytd-masthead');
    for (const sel of BELL_SELS) {
      for (const el of document.querySelectorAll(sel)) {
        if (mast && mast.contains(el)) continue;
        if (el.offsetWidth || el.offsetHeight || el.getClientRects().length) return el;
      }
    }
    return null;
  }

  // Does this page expose anything we could anchor to at all? Used to avoid
  // alarming diagnostics on pages that simply have no subscribe UI (own
  // channel, Shorts of a subscribed channel, etc.).
  function hasSubscribeAffordance() {
    const mast = document.querySelector('ytd-masthead');
    for (const sel of SUBSCRIBE_SELECTORS) {
      for (const el of document.querySelectorAll(sel)) {
        if (!(mast && mast.contains(el))) return true;
      }
    }
    for (const sel of BELL_SELS) {
      for (const el of document.querySelectorAll(sel)) {
        if (!(mast && mast.contains(el))) return true;
      }
    }
    for (const b of document.querySelectorAll('button, [role="button"]')) {
      if (mast && mast.contains(b)) continue;
      const t = (b.textContent || '').trim();
      const a = b.getAttribute('aria-label') || '';
      if (/subscribe/i.test(t) || /subscribe/i.test(a)) return true;
    }
    return false;
  }

  function isSubscribeBtn(b) {
    const t = (b.textContent || '').trim();
    const a = b.getAttribute('aria-label') || '';
    return /^(un)?subscribe(d)?$/i.test(t) || /^(un)?subscribe/i.test(a);
  }

  function matchingButton(scope) {
    for (const b of scope.querySelectorAll('button')) {
      if ((b.offsetWidth || b.offsetHeight) && isSubscribeBtn(b)) return b;
    }
    return null;
  }

  function firstVisibleButton(scope) {
    for (const b of scope.querySelectorAll('button')) {
      if (b.offsetWidth || b.offsetHeight) return b;
    }
    return null;
  }

  let menuHost = null;
  let scanPending = false;
  let retryTimer = 0;
  let breatheTimer = 0;
  let chanPromise = null;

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

  // URLs keep handles percent-encoded; store/compare them decoded
  function decHandle(s) {
    if (!s) return s;
    try { return decodeURIComponent(s); } catch (_) { return s; }
  }

  function pathHandle() {
    const m = location.pathname.match(/^\/(@[^/?#]+)/);
    return m ? decHandle(m[1]) : null;
  }

  function metaId() {
    const m = document.querySelector('meta[itemprop="externalId"], meta[itemprop="channelId"]');
    const v = m?.content;
    return v && /^UC[\w-]{16,24}$/.test(v) ? v : null;
  }

  // watch pages: ytInitialPlayerResponse embeds the owner channel id
  function watchChannelId() {
    for (const s of document.querySelectorAll('script:not([src])')) {
      const t = s.textContent;
      if (!t || !t.includes('"videoDetails"')) continue;
      const m = t.match(/"videoDetails":\s*\{[\s\S]{0,600}?"channelId":\s*"(UC[\w-]{22})"/);
      if (m) return m[1];
    }
    return null;
  }

  // watch pages: owner renderer link
  function ownerHandle() {
    const a = document.querySelector(
      'ytd-video-owner-renderer a[href^="/@"], ytd-video-owner-renderer a[href^="/channel/"], ' +
      'yt-video-owner-view-model a[href^="/@"], #owner a[href^="/@"]');
    if (!a) return null;
    return decHandle((a.getAttribute('href').match(/\/(@[^/?#]+)/) || [null, null])[1]);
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

  const watchThumbSel = 'yt-img-shadow#avatar img, ytd-video-owner-renderer img[src*="googleusercontent"]';
  function channelThumb() {
    const img = document.querySelector(
      'ytd-page-header-renderer img[src*="googleusercontent"], #page-header img[src*="googleusercontent"], ' +
      'yt-page-header-view-model img[src*="googleusercontent"], ' + watchThumbSel);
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
    // page's authoritative signal first (matches the real saved DOM); scoped so
    // hydrated recommendations can't leak "subscribed" from other channels
    const subbedScoped = document.querySelector([
      'ytd-watch-metadata ytd-video-owner-renderer[subscribed]',
      '#below ytd-subscribe-button-renderer[subscribed]',
      'yt-page-header-view-model [subscribed]',
      'ytd-page-header-renderer [subscribed]'
    ].join(','));
    if (subbedScoped) return true;
    // actual subscribe button text (authoritative otherwise)
    const sub = findSubscribeButton();
    if (sub) {
      const t = (sub.textContent || '').trim().toLowerCase();
      const a = (sub.getAttribute('aria-label') || '').trim().toLowerCase();
      if (t === 'subscribe') return false;
      if (t === 'subscribed' || t.startsWith('unsubscribe')) return true;
      if (a.startsWith('un')) return true;           // "Unsubscribe..." state
      if (a.startsWith('subscribe')) return false;   // "Subscribe to..." state
    }
    // a visible notification bell is only rendered for subscribed channels
    if (findBellButton()) return true;
    const legacy = document.querySelector('ytd-subscribe-button-renderer, yt-subscribe-button-view-model');
    const tt = (legacy?.textContent || '').trim();
    if (/subscribed/i.test(tt)) return true;
    if (/^unsubscribe/i.test(tt)) return true;
    if (/^subscribe$/i.test(tt)) return false;
    return null; // unknown locale / undecided
  }

  async function resolveChannel() {
    const id = pathId() || metaId() || watchChannelId() || jsonLdId() || headerId();
    const handle = pathHandle() || (id ? null : ownerHandle());
    if (!id && !handle) return null;
    const realId = id || (handle ? await resolveHandle(handle) : null);
    return {
      id: realId || handle, // pseudo-id (handle) is fine; feed script stores handle mappings too
      name: channelName(),
      handle,
      thumb: channelThumb(),
      subbed: subbedState() ?? undefined
    };
  }

  // resolves once per page state (reset on navigation)
  function chanInfo() {
    if (!chanPromise) chanPromise = resolveChannel();
    return chanPromise;
  }

  // ---------- button mounting ----------

  function scheduleScan() {
    if (scanPending) return;
    scanPending = true;
    requestAnimationFrame(scan);
  }

  function retryScan() {
    clearTimeout(retryTimer);
    retryTimer = setTimeout(() => { retryTimer = 0; scan(); }, 300);
  }
  let tries = 0;

  function scan() {
    scanPending = false;
    if (document.hidden) return; // resume via visibilitychange
    injectCss();

    const isWatch = isWatchPath();
    const onChannel = isChannelPath() || isWatch;

    if (!onChannel) { removeButtons(); return; }

    // resolve channel info once (used by the menu; also persists the channel)
    chanInfo().catch(() => {});

    // pick the first visible subscribe container
    let container = null;
    for (const sel of SUBSCRIBE_SELECTORS) {
      for (const el of document.querySelectorAll(sel)) {
        if (el.offsetWidth || el.offsetHeight || el.getClientRects().length) { container = el; break; }
      }
      if (container) break;
    }

    // anchor: prefer the actual subscribe button within the container (avoid
    // anchoring on the bell that may live beside it), else first visible button
    let anchor = null;
    if (container) {
      anchor = matchingButton(container) || firstVisibleButton(container);
    }
    // fall back to page-wide scans: subscribe text, then bell-only UIs.
    // both scans skip the masthead, and the bell fallback only makes sense on
    // channel/watch pages (elsewhere the global bell would false-match).
    if (!anchor) {
      const sub = findSubscribeButton();
      if (sub) {
        anchor = sub;
        container = sub.parentElement || container;
      }
    }
    if (!anchor) {
      const bell = findBellButton();
      if (bell) {
        anchor = bell;
        container = bell.parentElement || container;
      }
    }
    // last resort on watch pages: the owner row itself (avatar, name, actions)
    if (!anchor && isWatch) {
      for (const sel of ['ytd-video-owner-renderer', 'yt-video-owner-view-model', '#owner']) {
        for (const el of document.querySelectorAll(sel)) {
          if (el.offsetWidth || el.offsetHeight || el.getClientRects().length) {
            anchor = firstVisibleButton(el);
            container = el;
            if (anchor) break;
          }
        }
        if (anchor) break;
      }
    }

    if (!container) {
      if (tries < 60) {
        if (tries === 59) {
          // Only worth a warning when the page actually has a subscribe/bell
          // somewhere; otherwise this is a page with nothing to mount on.
          if (hasSubscribeAffordance()) dumpDiagnostics();
          else console.debug('[YT Sub Manager] no subscribe button or notification bell on this page — nothing to mount:', location.href);
        }
        tries++;
        retryScan();
      }
      return;
    }
    tries = 0;
    clearTimeout(retryTimer);
    retryTimer = 0;

    // insert to the LEFT of the whole subscribe/bell cluster — climb out of
    // YouTube's animation internals (smartimation/masking + button shapes)
    // where our icon would be clipped or hidden by YouTube's own renderers
    const cluster = anchor ? clusterTop(anchor) : null;
    const parent = cluster ? cluster.parentElement : container;
    const beforeNode = cluster || container.firstChild;

    // ensure the wrapper we insert into lays out horizontally (some wrappers,
    // like #subscribe-button in watch metadata, are plain block containers that
    // would stack our icon above the button)
    flexRowOnce(parent);

    // idempotent: don't touch the DOM if the button is already in place
    const existing = document.getElementById(BTN_ID);
    if (cluster && existing && existing.isConnected && existing.parentElement === parent) return;

    // never leave stale/duplicate buttons behind
    removeButtons();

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
  }

  function removeButtons() {
    document.querySelectorAll('.' + BTN_CLS + ', #' + BTN_ID).forEach((b) => b.remove());
  }

  // Some wrappers YouTube uses (e.g. #subscribe-button inside watch metadata)
  // are plain block containers: our icon would stack above the button cluster.
  // Once per wrapper, nudge it into a horizontally centered flex row.
  const flexed = new WeakSet();
  function flexRowOnce(parent) {
    if (!parent || flexed.has(parent)) return;
    flexed.add(parent);
    try {
      // do not touch complex containers (rows holding avatar/name, etc.)
      if (parent.children.length > 3) return;
      const cs = getComputedStyle(parent);
      if (cs.display === 'flex' || cs.display === 'inline-flex') {
        if ((cs.flexDirection || '').includes('column')) parent.style.flexDirection = 'row';
        if (cs.alignItems !== 'center') parent.style.alignItems = 'center';
        return;
      }
      parent.style.display = 'inline-flex';
      parent.style.alignItems = 'center';
    } catch (_) { /* ignore */ }
  }

  // climb from an anchor button up to the top of YouTube-managed wrappers so
  // that we can insert OUTSIDE the clipped/animated subtree. ytSmartImationsContent
  // is kept as a boundary because that is the horizontal row that lays out the
  // subscribed button and bell side by side.
  function clusterTop(anchor) {
    const skipTag = /^(YT-SMARTIMATION|YT-BUTTON-SHAPE|YTD-SUBSCRIBE-BUTTON-RENDERER|YTD-SUBSCRIPTION-NOTIFICATION-TOGGLE-BUTTON-RENDERER-NEXT|YTD-SUBSCRIBE-NOTIFICATION-PREFERENCE-BUTTON-RENDERER|YTD-NOTIFICATION-PREFERENCE-BUTTON-RENDERER|YT-SUBSCRIBE-BUTTON-VIEW-MODEL|YT-BUTTON-VIEW-MODEL|YTD-BUTTON-RENDERER|YT-BUTTON-RENDERER|YT-SLIM-SUBSCRIBE-BUTTON-RENDERER)$/i;
    const skipCls = /ytAnimatedAction/i;
    let top = anchor;
    while (top.parentElement && (
      skipTag.test(top.parentElement.tagName) ||
      skipCls.test(top.parentElement.className))) {
      top = top.parentElement;
    }
    return top;
  }

  // one-shot console report of what the page looks like to the scanner; used to
  // diagnose pages where the button never mounts
  function dumpDiagnostics() {
    try {
      const info = { url: location.href };
      info.subscribeSelectors = SUBSCRIBE_SELECTORS.map((sel) => {
        const els = [...document.querySelectorAll(sel)];
        return sel + ' x' + els.length + (els.some((e) => e.offsetWidth || e.offsetHeight) ? ' (visible)' : ' (hidden/none visible)');
      });
      info.subscribeLikeButtons = [...document.querySelectorAll('button, [role="button"]')]
        .filter((b) => /ubscri/i.test((b.textContent || '') + (b.getAttribute('aria-label') || '')))
        .slice(0, 10)
        .map((b) => { const t = (b.textContent || '').trim(); const a = b.getAttribute('aria-label') || ''; return `<${(b.tagName + '.' + b.className).slice(0, 40)}> text="${t.slice(0, 24)}" aria="${a.slice(0, 40)}"`; });
      info.bellSelectors = BELL_SELS.map((sel) => {
        const els = [...document.querySelectorAll(sel)];
        return sel + ' x' + els.length + (els.some((e) => e.offsetWidth || e.offsetHeight) ? ' (visible)' : ' (hidden)');
      });
      info.notificationish = [...document.querySelectorAll('button, [role="button"], [aria-label], [title]')]
        .filter((e) => {
          const a = (e.getAttribute('aria-label') || '') + (e.getAttribute('title') || '');
          return /notif|bell/i.test(a);
        })
        .slice(0, 10)
        .map((e) => `<${(e.tagName + '.' + (e.className.baseVal !== undefined ? e.className.baseVal : e.className)).slice(0, 40)}> aria="${(e.getAttribute('aria-label') || '').slice(0, 40)}"`);
      info.ownerRow = ['ytd-video-owner-renderer', 'yt-video-owner-view-model', '#owner']
        .map((sel) => sel + ' x' + document.querySelectorAll(sel).length);
      info.mounted = document.getElementById(BTN_ID) != null;
      info.hint = 'Subscribe/bell elements exist on this page but none could be anchored to. ' +
        'Please report this URL with the object above.';
      console.warn('[YT Sub Manager] could not mount the category button — diagnostics:', info);
    } catch (err) { console.warn('[YT Sub Manager] diagnostic error', err); }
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
    let channel = await chanInfo();
    if (!channel) { // retry a beat later (DOM may not be parsed yet)
      await new Promise((r) => setTimeout(r, 400));
      channel = await chanInfo();
    }
    if (!channel || !channel.id) return;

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
    newLabel.className = 'ytsm-item lbl';
    newLabel.textContent = '+ Create new category';
    const row1 = document.createElement('div');
    row1.className = 'row1';
    const nameIn = document.createElement('input');
    nameIn.type = 'text';
    nameIn.placeholder = 'Category name';
    row1.appendChild(nameIn);
    const row2 = document.createElement('div');
    row2.className = 'row2';
    const typeSel = document.createElement('select');
    for (const t of ['inclusive', 'exclusive']) {
      const o = document.createElement('option');
      o.value = t;
      o.textContent = t;
      typeSel.appendChild(o);
    }
    const createBtn = document.createElement('button');
    createBtn.className = 'ytsm-create';
    createBtn.textContent = 'Create';
    const err = document.createElement('div');
    err.className = 'ytsm-err';
    row2.append(typeSel, createBtn);
    newBox.append(newLabel, row1, row2, err);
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
        const ck = document.createElement('span');
        ck.className = 'ytsm-check' + (isMember ? ' on' : '');
        ck.textContent = '✓';
        const nm = document.createElement('span');
        nm.textContent = c.name;
        const ty = document.createElement('span');
        ty.className = 'ytsm-type';
        ty.textContent = c.type === 'exclusive' ? 'exclusive' : 'inclusive';
        row.append(ck, nm, ty);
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

    search.addEventListener('input', () => renderList(search.value));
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

  // ---------- lifecycle ----------

  // SPA navigation: reset page state and rescan
  window.addEventListener('yt-navigate-finish', () => {
    closeMenu();
    chanPromise = null;
    tries = 0;
    scheduleScan();
  });
  window.addEventListener('yt-page-data-updated', () => {
    chanPromise = null;
    tries = 0;
    scheduleScan();
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) scheduleScan();
  });

  // always-on (debounced) DOM watcher: catches late-rendered subscribe
  // buttons and YouTube's constant re-renders without missing any
  new MutationObserver(() => {
    if (breatheTimer) return;
    breatheTimer = setTimeout(() => {
      breatheTimer = 0;
      scheduleScan();
    }, 250);
  }).observe(document.documentElement, { childList: true, subtree: true });

  scheduleScan();
})();
