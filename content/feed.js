'use strict';

// Subscriptions feed: category bar, exclusive-channel filtering, and RSS
// injection of videos from channels that are managed here but not
// subscribed to on YouTube.

(() => {
  if (location.pathname !== '/feed/subscriptions') return;

  const CSS_ID = 'ytsm-feedcss';
  const BAR_ID = 'ytsm-feedbar';
  const HIDE_ATTR = 'ytsm-hidden';
  const INJ_ATTR = 'ytsm-inj';
  const ITEM_Q = 'ytd-grid-video-renderer, ytd-rich-item-renderer, ytd-video-renderer, yt-lockup-view-model';
  const RSS_TTL = 5 * 60 * 1000;
  const INJ_CAP = 45;

  const CSS = `
#${BAR_ID}{display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin:8px 0 4px 16px}
#${BAR_ID} .yb{all:unset;display:inline-flex;align-items:center;gap:5px;padding:6px 12px;border-radius:8px;
  cursor:pointer;font:13px Roboto,Arial,sans-serif;background:var(--yt-spec-badge-chip-background,#0000000d);
  color:var(--yt-spec-text-secondary,#606060)}
html[dark] #${BAR_ID} .yb{background:#ffffff1a;color:#aaa}
#${BAR_ID} .yb:hover{color:var(--yt-spec-text-primary,#0f0f0f)}
#${BAR_ID} .yb.on{background:var(--yt-spec-text-primary,#0f0f0f);color:var(--yt-spec-static-brand-white,#fff)}
html[dark] #${BAR_ID} .yb.on{background:#f1f1f1;color:#0f0f0f}
#${BAR_ID} .yb .t{font-size:9px;text-transform:uppercase;letter-spacing:.5px;opacity:.7}
#${BAR_ID} .title{font:600 13px Roboto,Arial,sans-serif;color:var(--yt-spec-text-primary,#0f0f0f)}
html[dark] #${BAR_ID} .title{color:#f1f1f1}
#${BAR_ID} .note{font:12px Roboto,Arial,sans-serif;color:var(--yt-spec-text-secondary,#606060)}
html[dark] #${BAR_ID} .note{color:#aaa}
#${BAR_ID} .diag{font:11px Roboto,Arial,sans-serif;color:var(--yt-spec-text-secondary,#909090);opacity:.8;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
[${HIDE_ATTR}]{display:none!important}
/* injected cards: built by us (not YouTube Polymer), so continuation loads
   cannot re-render/empty them */
.ytsm-card{box-sizing:border-box;min-width:0;flex:0 0 auto;display:flex;flex-direction:column;
  align-items:flex-start;justify-content:center;position:relative;
  width:calc(100%/var(--ytd-rich-grid-items-per-row,4) - var(--ytd-rich-grid-item-margin,16px));
  margin-left:calc(var(--ytd-rich-grid-item-margin,16px)/2);
  margin-right:calc(var(--ytd-rich-grid-item-margin,16px)/2);
  margin-bottom:var(--ytd-rich-grid-row-margin,32px);
  font-family:Roboto,Arial,sans-serif;color:var(--yt-spec-text-primary,#0f0f0f)}
.ytsm-card .ytsm-thumb{position:relative;display:block;width:100%;aspect-ratio:16/9;border-radius:12px;
  overflow:hidden;background:#00000014;opacity:1!important;filter:none!important}
.ytsm-card .ytsm-thumb img{width:100%;height:100%;object-fit:cover;display:block;
  opacity:1!important;filter:none!important;mix-blend-mode:normal}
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

  let mode = null; // null = "All" (exclusive channels still hidden)
  let bar = null;
  let observer = null;
  let applying = false;
  let queued = false;
  let hookTries = 0;
  let diagWarned = false;
  let injWarned = false;

  const clones = new Map();   // videoId -> injected node
  const rssCache = new Map(); // realChannelId -> { t, vids }
  const realIdRes = new Map();// pseudo channel id -> Promise<realId|null>
  const realIdFail = new Map();// pseudo channel id -> ts of last failed resolution
  const avatarRes = new Map();// channel id -> Promise<avatar url|null>
  const enrichRes = new Map();// channel id -> Promise (in-flight record enrichment)
  const enrichFail = new Map();// channel id -> ts of last failed enrichment
  let liveSubs = null;        // { t, ids:Set, handles:Set } | null
  let liveSubsP = null;       // in-flight /feed/channels fetch
  let subsHealedAt = 0;       // liveSubs.t already persisted to storage

  // ---------- boot ----------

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
      hookObserver();
      hookNav();
      YTSM.onChange(() => {
        // drop stale selection if the category was deleted in the manager UI
        if (mode && !YTSM.data.categories.some((c) => c.id === mode)) {
          mode = null;
          renderChips();
        } else {
          renderChips();
        }
        scheduleApply(60);
      });
    });
  }

  function hookNav() {
    window.addEventListener('yt-navigate-finish', () => {
      if (observer) { observer.disconnect(); observer = null; }
      clones.clear();
      ageCache = new WeakMap();
      bar?.remove();
      bar = null;
      diagWarned = false;
      if (location.pathname === '/feed/subscriptions') {
        ensureBar();
        hookObserver();
        scheduleApply(80);
      }
    });
  }

  function hookObserver() {
    const root = document.querySelector('ytd-browse[page-subtype="subscriptions"]');
    if (!root) {
      if (hookTries++ < 60) setTimeout(hookObserver, 500);
      return;
    }
    hookTries = 0;
    ensureBar();
    if (!observer) {
      observer = new MutationObserver((muts) => {
        // YouTube can swap the whole browse element on some reloads; re-hook
        if (!root.isConnected) {
          observer.disconnect();
          observer = null;
          hookObserver();
          return;
        }
        // Timestamps/views updates are childList mutations too; ignore them
        // instead of re-running the whole filter (that made the grid flicker).
        if (!hasFeedItems(muts)) return;
        // Classify freshly appended cards synchronously (before the browser
        // paints) so filtered-out videos never flash into view.
        classifyAdded(muts);
        scheduleApply(160);
      });
      observer.observe(root, { childList: true, subtree: true });
    }
    scheduleApply(60);
  }

  function hasFeedItems(muts) {
    for (const m of muts) {
      for (const n of m.addedNodes) {
        if (n.nodeType !== 1) continue;
        if (n.matches?.(ITEM_Q) || n.querySelector?.(ITEM_Q)) return true;
      }
      for (const n of m.removedNodes) {
        if (n.nodeType !== 1) continue;
        if (n.matches?.(ITEM_Q) || n.querySelector?.(ITEM_Q)) return true;
      }
    }
    return false;
  }

  // apply the current category to newly inserted items before paint
  function classifyAdded(muts) {
    if (!mode) return; // "All" mode does not filter by category
    const d = YTSM.data;
    if (!d) return;
    const idx = chanIndex(d);
    const cat = d.categories.find((c) => c.id === mode);
    if (!cat) return;
    const member = catMemberSets(d, cat);
    const seen = new Set();
    let budget = 200; // never stall the page on a huge batch; apply() follows
    for (const m of muts) {
      for (const n of m.addedNodes) {
        if (n.nodeType !== 1) continue;
        const els = [
          ...(n.matches?.(ITEM_Q) ? [n] : []),
          ...(n.querySelectorAll?.(ITEM_Q) || [])
        ];
        for (const el of els) {
          if (budget-- < 0) return;
          if (seen.has(el) || el.hasAttribute(INJ_ATTR)) continue;
          seen.add(el);
          const rec = resolveChan(el, idx);
          setShown(el, !!rec && !!member && inCat(member, rec));
        }
      }
    }
  }

  // ---------- bar UI ----------

  function ensureBar() {
    const host = document.querySelector('ytd-browse[page-subtype="subscriptions"]');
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
    for (const el of [...bar.querySelectorAll('button, .note')]) el.remove();
    const d = YTSM.data;

    const chip = (id, label, badge) => {
      const b = document.createElement('button');
      b.className = 'yb' + (mode === id ? ' on' : '');
      b.appendChild(document.createTextNode(label));
      if (badge) {
        const s = document.createElement('span');
        s.className = 't';
        s.textContent = badge;
        b.appendChild(s);
      }
      b.addEventListener('click', () => {
        mode = mode === id ? null : id;
        diagWarned = false;
        injWarned = false;
        renderChips();
        scheduleApply(0);
      });
      bar.appendChild(b);
    };

    chip(null, 'All');
    for (const c of d.categories) {
      chip(c.id, c.name, c.type === 'exclusive' ? 'excl' : 'incl');
    }
    const note = document.createElement('span');
    note.className = 'note';
    bar.appendChild(note);
    const diag = document.createElement('span');
    diag.className = 'diag';
    bar.appendChild(diag);
  }

  // ---------- feed scanning / filtering ----------

  function items() {
    const list = document.querySelectorAll(
      `ytd-browse[page-subtype="subscriptions"] ${ITEM_Q}`);
    // a lockup nested inside a rich item is part of that item; handle it once
    return [...list].filter((el) => {
      const wrap = el.closest('ytd-rich-item-renderer, ytd-grid-video-renderer, ytd-video-renderer');
      return !wrap || wrap === el;
    });
  }

  // Channel identity on the current feed layout: yt-lockup-view-model renders
  // the channel name as a plain span (no link, no ytd-channel-name), so name
  // matching is the primary path; links are still used when present.
  const BLANK_RE = /[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g;
  const SEG_SPLIT = /\s*[•·・|]\s*/;

  function normName(s) {
    return (s || '').replace(BLANK_RE, '').replace(/\s+/g, ' ').trim().toLowerCase();
  }

  function normHandle(s) {
    let v = s || '';
    try { v = decodeURIComponent(v); } catch (_) { /* malformed escape: keep raw */ }
    return v.replace(BLANK_RE, '').replace(/^@/, '').trim().toLowerCase();
  }

  // fetch that cannot hang forever (a stuck request would block every
  // following apply pass, so injected cards would never appear)
  function fetchT(url, opts, ms) {
    if (typeof AbortController !== 'function') return fetch(url, opts);
    const ac = new AbortController();
    const t = setTimeout(() => ac.abort(), ms || 10000);
    return fetch(url, { ...(opts || {}), signal: ac.signal }).finally(() => clearTimeout(t));
  }

  function handleOf(rec) {
    return normHandle(rec.handle || (rec.id && rec.id.startsWith('@') ? rec.id : ''));
  }

  // collect a capture group from a global regex (fresh RegExp per call: pass a
  // literal so concurrent uses cannot share lastIndex)
  function matchAll(s, re, group) {
    const out = new Set();
    let m;
    while ((m = re.exec(s))) {
      if (!m[0].length) { re.lastIndex++; continue; }
      out.add(group == null ? m[0] : m[group]);
    }
    return out;
  }

  // lookup maps rebuilt on every apply (data may have changed)
  function chanIndex(d) {
    const byId = new Map();
    const byHandle = new Map();
    const byName = new Map();
    for (const rec of Object.values(d.channels)) {
      byId.set(rec.id, rec);
      const h = handleOf(rec);
      if (h) byHandle.set(h, rec);
      const n = normName(rec.name);
      if (n && !byName.has(n)) byName.set(n, rec);
    }
    return { byId, byHandle, byName };
  }

  function catMemberSets(d, cat) {
    const ids = new Set(cat.channels);
    const handles = new Set();
    const names = new Set();
    for (const cid of cat.channels) {
      const ch = d.channels[cid];
      if (!ch) continue;
      const h = handleOf(ch);
      if (h) handles.add(h);
      const n = normName(ch.name);
      if (n) names.add(n);
    }
    return { ids, handles, names };
  }

  function inCat(m, rec) {
    if (m.ids.has(rec.id)) return true;
    const h = handleOf(rec);
    if (h && m.handles.has(h)) return true;
    const n = normName(rec.name);
    return !!n && m.names.has(n);
  }

  function nameCandidates(item) {
    const out = new Set();
    const push = (s) => { const n = normName(s); if (n) out.add(n); };
    const cn = item.querySelector('ytd-channel-name, #channel-name');
    if (cn) push(cn.textContent);
    // channel link / plain channel span inside the metadata block
    for (const el of item.querySelectorAll(
      'yt-content-metadata-view-model a[href*="/@"], yt-content-metadata-view-model a[href*="/channel/"], ' +
      'yt-content-metadata-view-model span.ytAttributedStringHost:not([role="text"]), ' +
      '#channel-name a, ytd-channel-name a')) {
      push(el.textContent);
    }
    // new lockup metadata rows: channel name / "views • age" / short "chan • views"
    for (const row of item.querySelectorAll(
      'yt-content-metadata-view-model div[role="group"], yt-content-metadata-view-model > div')) {
      for (const part of (row.textContent || '').split(SEG_SPLIT)) push(part);
    }
    return out;
  }

  function resolveChan(item, idx) {
    // 1) direct channel-id links
    for (const a of item.querySelectorAll('a[href*="/channel/UC"]')) {
      const m = (a.getAttribute('href') || '').match(/(UC[\w-]{22})/);
      const rec = m && idx.byId.get(m[1]);
      if (rec) return rec;
    }
    // 2) handle links
    for (const a of item.querySelectorAll(
      'a[href^="/@"], a[href*="youtube.com/@"], a[href^="/c/"], a[href*="youtube.com/c/"], a[href^="/user/"]')) {
      const m = (a.getAttribute('href') || '').match(/\/(?:@|c\/|user\/)([^/?#]+)/);
      const rec = m && idx.byHandle.get(normHandle(m[1]));
      if (rec) return rec;
    }
    // 3) channel name text (new layout has no channel link at all)
    for (const cand of nameCandidates(item)) {
      const rec = idx.byName.get(cand);
      if (rec) return rec;
    }
    // 4) avatar label "<localized prefix> <channel name>" — suffix match
    if (idx.byName.size) {
      for (const el of item.querySelectorAll(
        'yt-avatar-shape [aria-label], yt-decorated-avatar-view-model [aria-label], #avatar-link[aria-label]')) {
        const label = normName(el.getAttribute('aria-label'));
        if (!label) continue;
        for (const [name, rec] of idx.byName) {
          if (label === name || label.endsWith(' ' + name)) return rec;
        }
      }
    }
    return null;
  }

  function scheduleApply(delay) {
    if (queued) return;
    queued = true;
    setTimeout(() => {
      queued = false;
      if (applying) { scheduleApply(120); return; }
      apply();
    }, delay);
  }

  async function apply() {
    applying = true; // suppress observer-triggered re-entry while we mutate DOM
    try {
      const d = YTSM.data;
      const idx = chanIndex(d);
      const matched = new Set();  // managed channels already present in the feed
      const gridRecs = new Set();// managed channels with videos in the main grid
      const mainHandles = new Set();// raw handles of channels shown in the main grid
      const feedVids = new Set(); // video ids already shown natively
      const cat = mode ? d.categories.find((c) => c.id === mode) : null;
      const member = cat ? catMemberSets(d, cat) : null;
      let total = 0;
      let shown = 0;
      for (const item of items()) {
        total++;
        // injected cards are tagged with the managed channel id
        let rec = null;
        const taggedId = item.getAttribute('ytsm-chan');
        const vid = taggedId ? null : nativeVideoId(item);
        if (vid) feedVids.add(vid);
        if (taggedId) rec = d.channels[taggedId] || null;
        if (!rec) rec = resolveChan(item, idx);
        let keep = true;
        if (!taggedId && !item.closest('ytd-rich-section-renderer')) {
          // identity of the channel itself, independent of whether the record
          // resolves: main-grid presence means the user is subscribed
          const a = item.querySelector('a[href*="/@"], a[href*="youtube.com/@"]');
          const hm = a && (a.getAttribute('href') || '').match(/\/@([^/?#]+)/);
          if (hm) mainHandles.add(normHandle(hm[1]));
        }
        if (rec && !taggedId) {
          matched.add(rec.id);
          // only main-grid items are actual subscriptions; shelf rows are
          // recommendations ("Most relevant", "Shorts") and prove nothing
          if (!item.closest('ytd-rich-section-renderer')) gridRecs.add(rec.id);
        }
        if (!cat) {
          keep = !rec || !YTSM.isExcluded(rec.id);
        } else {
          keep = !!rec && !!member && inCat(member, rec);
        }
        if (keep) shown++;
        setShown(item, keep);
      }
      const note = bar?.querySelector('.note');
      if (note) note.textContent = cat && total > 0 && shown === 0 ? 'No videos in this category' : '';
      if (cat && total > 0 && shown === 0 && !matched.size && !diagWarned) {
        diagWarned = true;
        const first = [...items()].find((n) => !n.hasAttribute(INJ_ATTR));
        console.warn('[YT Sub Manager] category filter matched 0 of', total,
          'feed items — sample item HTML:', first?.outerHTML?.slice(0, 3000));
      }
      try {
        await syncClones(feedVids, gridRecs, mainHandles);
        updateNote(total, shown, cat);
      } catch (err) {
        console.warn('[YT Sub Manager] video injection failed:', err);
      }
    } finally {
      applying = false;
    }
  }

  function updateNote(total, shown, cat) {
    const note = bar?.querySelector('.note');
    if (!note) return;
    if (!cat) { note.textContent = ''; return; }
    if (total > 0 && shown === 0) {
      note.textContent = clones.size ? '' : 'No videos in this category';
      return;
    }
    if (!clones.size) { note.textContent = ''; return; }
    // injected videos are chronological, so older ones can sit at the very end
    const container = feedContainer();
    if (!container) { note.textContent = ''; return; }
    const kids = [...container.children];
    const pos = new Map(kids.map((el, i) => [el, i]));
    let lastVisible = -1;
    for (let i = 0; i < kids.length; i++) {
      if (kids[i].matches(ITEM_Q) && !kids[i].hasAttribute(HIDE_ATTR)) lastVisible = i;
    }
    let below = 0;
    if (lastVisible >= 0) {
      for (const node of clones.values()) {
        if ((pos.get(node) ?? -1) > lastVisible) below++;
      }
    }
    note.textContent = below
      ? below + ' older video' + (below === 1 ? '' : 's') + ' from non-subscribed channels below'
      : '';
  }

  function setShown(item, keep) {
    if (keep) {
      if (item.hasAttribute(HIDE_ATTR)) {
        item.removeAttribute(HIDE_ATTR);
        item.style.display = '';
      }
    } else if (!item.hasAttribute(HIDE_ATTR)) {
      item.setAttribute(HIDE_ATTR, '');
      item.style.display = 'none';
    }
  }

  // ---------- RSS injection for managed (non-subscribed) channels ----------

  // Authoritative subscription check: the "manage subscriptions" page lists
  // every channel the user is subscribed to. Stored `subbed` flags go stale
  // (records added by URL default to false and are only refreshed by visiting
  // the channel page), so injection decisions prefer this live list.
  function liveSubscribed() {
    if (liveSubs && Date.now() - liveSubs.t < 10 * 60_000) return Promise.resolve(liveSubs);
    if (liveSubsP) return liveSubsP;
    liveSubsP = (async () => {
      try {
        // never let a hung request block the whole apply pass
        const ac = typeof AbortController === 'function' ? new AbortController() : null;
        const timer = ac ? setTimeout(() => ac.abort(), 8000) : null;
        let res;
        try {
          res = await fetch('https://www.youtube.com/feed/channels',
            ac ? { credentials: 'same-origin', signal: ac.signal } : { credentials: 'same-origin' });
        } finally {
          if (timer) clearTimeout(timer);
        }
        if (!res.ok) {
          console.info('[YT Sub Manager] subscription list unavailable: HTTP ' + res.status);
          return null;
        }
        const html = await res.text();
        // Prefer only ids/handles that sit next to a subscribed:true flag: on
        // the "all subscriptions" page every subscribed tile carries it, while
        // the loose scan can also pick up ids from recommendations/sidebars and
        // then wrongly suppress genuinely non-subscribed channels.
        const strictIds = matchAll(html, /"(?:channelId|externalId)"\s*:\s*"(UC[\w-]{22})"[\s\S]{0,1500}?"subscribed"\s*:\s*true/g, 1);
        const strictHandles = [...matchAll(html, /\/(@[\w%.-]{2,})"[\s\S]{0,1500}?"subscribed"\s*:\s*true/g, 1)]
          .map(normHandle);
        let ids = strictIds;
        let handles = new Set(strictHandles);
        let strict = true;
        if (ids.size + handles.size < 3) {
          strict = false;
          ids = matchAll(html, /(UC[\w-]{22})/g, 1);
          handles = new Set([...matchAll(html, /\/(@[\w%.-]{2,})/g, 1)].map(normHandle));
        }
        console.info('[YT Sub Manager] subscription list: ' + ids.size + ' ids, ' +
          handles.size + ' handles' + (strict ? ' (strict)' : ' (loose)'));
        if (ids.size + handles.size < 3) return null; // signed-out or unexpected page
        liveSubs = { t: Date.now(), ids, handles, strict };
        return liveSubs;
      } catch (err) {
        console.info('[YT Sub Manager] subscription list unavailable:', String((err && err.message) || err));
        return null;
      } finally {
        liveSubsP = null;
      }
    })();
    return liveSubsP;
  }

  // persist the live subscription truth so the options page and channel
  // script stop acting on stale flags. Only a high-confidence (strict) parse
  // is allowed to overwrite stored flags: a loose scan can pick up ids from
  // recommendations, and "healing" one of those would suppress the channel
  // forever.
  function healSubs(subs) {
    if (!subs || !subs.strict) return;
    if (subsHealedAt === subs.t) return;
    subsHealedAt = subs.t;
    YTSM.update((d) => {
      for (const rec of Object.values(d.channels)) {
        const h = handleOf(rec);
        const live = subs.ids.has(rec.id) || !!(h && subs.handles.has(h));
        if (live) {
          rec.subbed = true;
          rec.subbedSrc = 'live';
        } else {
          rec.subbed = false;
          rec.subbedSrc = 'live';
        }
      }
    }).catch(() => {});
  }

  function setDiag(text, title) {
    const el = bar?.querySelector('.diag');
    if (!el) return;
    el.textContent = text || '';
    if (title) el.title = title;
    else el.removeAttribute('title');
  }

  function reasonSummary(stats) {
    if (!stats.length) return 'no channels in this category';
    const parts = [];
    for (const s of stats.slice(0, 4)) {
      const r = s.why
        || (s.resolved ? (s.rss ? 'already in feed' : 'no RSS videos') : 'channel id unresolved')
        || (s.err ? 'error: ' + s.err : 'no videos');
      parts.push((s.name || s.id) + ': ' + r);
    }
    if (stats.length > 4) parts.push('+' + (stats.length - 4) + ' more');
    return 'nothing injected — ' + parts.join('; ');
  }

  // Records created from a bare /channel/URL have no handle and a name that is
  // just the raw id. The category filter then cannot recognize the channel's
  // own feed items (it hides them) while the injector duplicates the channel.
  // Fill in handle/name/thumb from the channel page so both work.
  function enrichRecord(rec) {
    if (rec.handle && rec.name && rec.name !== rec.id) return Promise.resolve();
    if (enrichRes.has(rec.id)) return enrichRes.get(rec.id);
    const failAt = enrichFail.get(rec.id);
    if (failAt && Date.now() - failAt < 60_000) return Promise.resolve();
    const p = (async () => {
      let learned = false;
      try {
        const target = rec.id.startsWith('UC') ? 'https://www.youtube.com/channel/' + rec.id
          : (rec.handle ? 'https://www.youtube.com/' + rec.handle : null);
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
            if (handle || name || thumb) {
              learned = true;
              if (handle && !rec.handle) rec.handle = handle;
              if (name && (!rec.name || rec.name === rec.id)) rec.name = name;
              if (thumb && !rec.thumb) rec.thumb = thumb;
              await YTSM.update((d) => {
                const r = d.channels[rec.id];
                if (!r) return;
                if (handle && !r.handle) r.handle = handle;
                if (name && (!r.name || r.name === r.id)) r.name = name;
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

  async function syncClones(feedVids, gridRecs, mainHandles) {
    const d = YTSM.data;
    const cat = mode ? d.categories.find((c) => c.id === mode) : null;
    if (!cat) { placeClones(null); setDiag(''); return; }

    const subs = await liveSubscribed();
    if (subs) healSubs(subs);

    // Records created from a bare /channel/URL have no handle and a name that
    // is just the raw id, so their own main-grid videos cannot be recognised
    // (filter hides them, injector would duplicate the channel). Resolve them
    // before deciding anything.
    await Promise.all(cat.channels.map((cid) => {
      const rec = d.channels[cid];
      return rec ? enrichRecord(rec) : null;
    }));

    const stats = [];
    const reqs = [];
    for (const cid of cat.channels) {
      const rec = d.channels[cid];
      const st = { id: cid, name: rec?.name, storedSubbed: !!rec?.subbed, liveSubbed: null,
        gridNative: false, resolved: false, rss: 0, injected: 0, err: null, why: null };
      stats.push(st);
      if (!rec) { st.why = 'missing record'; continue; }
      const h = handleOf(rec);
      st.liveSubbed = subs ? subs.ids.has(rec.id) || !!(h && subs.handles.has(h)) : null;
      // Main-grid presence: its own videos are already flowing in the feed, so
      // the user is subscribed. This is a local, trustworthy signal that works
      // even when the subscription page is unavailable.
      st.gridNative = gridRecs.has(rec.id) || !!(h && mainHandles.has(h));
      if (st.gridNative) { st.why = 'videos in main grid'; continue; }
      // Only a strict parse of the subscriptions page may suppress injection;
      // a loose scan can list ids that merely appear on that page.
      if (subs && subs.strict && st.liveSubbed === true) {
        st.why = 'on live subscription list'; continue;
      }
      // Stored flags default to false for records added by URL and were
      // healed with unreliable data in the past, so only trust one that a live
      // check actually confirmed (subbedSrc).
      if (subs == null && rec.subbed && rec.subbedSrc) {
        st.why = 'verified stored flag (live list unavailable)'; continue;
      }
      reqs.push(
        Promise.all([realChannelId(rec), channelAvatar(rec)])
          .then(([rid, thumb]) => {
            st.resolved = !!rid;
            return rid ? fetchFeed(rid).then((vids) => { st.rss = vids.length; return { vids, thumb }; }) : null;
          })
          .then((r) => {
            if (!r || !r.vids) return null;
            // a degenerate name can at least be filled from the RSS author
            if (!rec.name || rec.name === rec.id) {
              const author = r.vids.map((v) => v.author).find(Boolean);
              if (author) {
                rec.name = author;
                YTSM.update((dt) => {
                  const rr = dt.channels[rec.id];
                  if (rr && (!rr.name || rr.name === rr.id)) rr.name = author;
                }).catch(() => {});
              }
            }
            return r.vids.map((v) => ({
              ...v,
              yc: rec.id,
              chname: v.author || rec.name || '',
              chhandle: rec.handle || (rec.id.startsWith('@') ? rec.id : null),
              chthumb: r.thumb || rec.thumb || null
            }));
          })
          .catch((err) => { st.err = String((err && err.message) || err); return null; })
      );
    }
    const lists = await Promise.all(reqs);
    const orderedVideos = [];
    const wanted = new Set();
    for (const vids of lists) {
      if (!vids) continue;
      for (const v of vids) {
        if (wanted.has(v.id) || feedVids.has(v.id)) continue;
        wanted.add(v.id);
        orderedVideos.push(v);
      }
    }
    for (const v of orderedVideos) {
      const st = stats.find((s) => s.id === v.yc);
      if (st) st.injected++;
    }
    for (const s of stats) {
      if (!s.why && s.rss > 0 && s.injected === 0) s.why = 'already in feed';
    }
    if (!injWarned) {
      injWarned = true;
      console.info('[YT Sub Manager] injection for "' + cat.name + '":', {
        liveList: subs ? subs.ids.size + ' ids, ' + subs.handles.size + ' handles' +
          (subs.strict ? ' (strict)' : ' (loose)') : 'unavailable',
        channels: stats.map((s) => ({
          channel: s.name || s.id, storedSubbed: s.storedSubbed, liveSubbed: s.liveSubbed,
          gridNative: s.gridNative, resolved: s.resolved, rss: s.rss, injected: s.injected,
          skipped: s.why, err: s.err
        }))
      });
    }
    if (orderedVideos.length) {
      setDiag('injected ' + orderedVideos.length, JSON.stringify(stats));
    } else {
      setDiag(reasonSummary(stats), JSON.stringify(stats));
    }
    orderedVideos.sort((a, b) => b.pub - a.pub);
    placeClones(orderedVideos.slice(0, INJ_CAP));
  }

  // ---------- injected cards ----------
  // Our own DOM instead of clones of ytd-rich-item-renderer: YouTube's Polymer
  // renderer re-renders its items on continuation and empties cloned internals.

  let ageCache = new WeakMap();

  // id of the video shown by a native card (watch links, or /shorts/ cards)
  function nativeVideoId(el) {
    const a = el.querySelector('a[href*="/watch?v="], a[href*="/shorts/"]');
    const href = a?.getAttribute('href') || '';
    let m = href.match(/[?&]v=([\w-]{5,})/);
    if (m) return m[1];
    m = href.match(/\/shorts\/([\w-]{5,})/);
    return m ? m[1] : null;
  }

  function feedContainer() {
    const grids = document.querySelectorAll(
      'ytd-browse[page-subtype="subscriptions"] ytd-rich-grid-renderer');
    for (const grid of grids) {
      const c = grid.querySelector(':scope > #contents');
      if (c && c.querySelector(ITEM_Q)) return c;
    }
    const first = items().find((n) => !n.hasAttribute(INJ_ATTR));
    return first?.parentElement || null;
  }

  const AGE_MULT = { s: 1, m: 60, h: 3600, d: 86400, w: 604800, mo: 2592000, y: 31536000 };

  // approximate age (seconds) of a native card from its "3 days ago" text;
  // null when unknown (live badges, scheduled premieres, non-English UIs)
  function nativeAgeSec(el) {
    if (ageCache.has(el)) return ageCache.get(el);
    let text = '';
    const spans = el.querySelectorAll('yt-content-metadata-view-model span[role="text"]');
    if (spans.length) {
      // visible text is compact ("3d ago"); the aria-label has the full form
      const last = spans[spans.length - 1];
      text = (last.getAttribute('aria-label') || last.textContent || '').trim();
    } else {
      text = (el.querySelector('#metadata-line')?.textContent || '').trim();
    }
    let age = null;
    if (/just now/i.test(text)) age = 0;
    else if (/yesterday/i.test(text)) age = AGE_MULT.d;
    else {
      const m = text.match(/(\d+)\s*(seconds?|minutes?|hours?|days?|weeks?|months?|years?|mo|min|sec|s|m|h|d|w|y)\b/i);
      if (m) {
        const raw = m[2].toLowerCase();
        const mult = raw.startsWith('mo') ? AGE_MULT.mo : AGE_MULT[raw[0]];
        if (mult) age = Number(m[1]) * mult;
      }
    }
    ageCache.set(el, age);
    return age;
  }

  function videoAgeSec(v) {
    return v.pub ? Math.max(0, (Date.now() - v.pub) / 1000) : null;
  }

  function buildCard(v) {
    const card = document.createElement('div');
    card.className = 'ytsm-card';
    card.setAttribute(INJ_ATTR, '');
    card.setAttribute('ytsm-chan', v.yc || '');

    const watch = 'https://www.youtube.com/watch?v=' + encodeURIComponent(v.id);
    const author = v.chname || v.author || '';
    const chHref = v.chhandle ? 'https://www.youtube.com/' + v.chhandle
      : (v.yc && String(v.yc).startsWith('UC') ? 'https://www.youtube.com/channel/' + v.yc : null);

    const thumb = document.createElement('a');
    thumb.className = 'ytsm-thumb';
    thumb.href = watch;
    thumb.setAttribute('aria-label', v.title);
    const img = document.createElement('img');
    img.loading = 'lazy';
    img.decoding = 'async';
    img.alt = '';
    const fallbackThumb = v.thumb || `https://i.ytimg.com/vi/${encodeURIComponent(v.id)}/hqdefault.jpg`;
    img.onerror = () => {
      img.onerror = null;
      if (img.src !== fallbackThumb) img.src = fallbackThumb;
    };
    // RSS supplies hqdefault (4:3, lower resolution); YouTube's grid uses a
    // 16:9 hq720 thumbnail. Fall back to the RSS URL when hq720 is unavailable.
    img.src = `https://i.ytimg.com/vi/${encodeURIComponent(v.id)}/hq720.jpg`;
    thumb.appendChild(img);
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
    const dot = document.createElement('span');
    dot.textContent = '•';
    const age = document.createElement('span');
    age.textContent = v.age;
    sub.append(chan, dot, age);

    txt.append(title, sub);
    row.append(av, txt);
    card.append(row);
    return card;
  }

  function placeClones(ordered) {
    // ordered == null => remove all injected cards
    const wantIds = new Set((ordered || []).map((v) => v.id));
    for (const [vid, node] of [...clones]) {
      if (!wantIds.has(vid)) {
        node.remove();
        clones.delete(vid);
      }
    }
    if (!ordered || !ordered.length) return;

    const container = feedContainer();
    if (!container) return;

    const cards = [...ordered].sort((a, b) => (b.pub || 0) - (a.pub || 0));
    for (const v of cards) {
      if (!clones.has(v.id)) clones.set(v.id, buildCard(v));
    }
    const nodes = cards.map((v) => clones.get(v.id)).filter(Boolean);

    // Walk the grid in DOM order and anchor every card before the first native
    // video that is older than it. This doesn't rely on the natives already
    // being sorted and keeps cards in chronological order relative to each
    // other. Unknown native ages (live/scheduled) are not used as anchors.
    const refs = new Map();
    let ci = 0;
    for (const el of container.children) {
      if (el.hasAttribute(INJ_ATTR) || !el.matches(ITEM_Q)) continue;
      const nAge = nativeAgeSec(el);
      if (nAge == null) continue;
      while (ci < nodes.length) {
        const cAge = videoAgeSec(cards[ci]);
        if (cAge != null && nAge <= cAge) break; // native is newer: keep looking
        refs.set(nodes[ci], el);
        ci++;
      }
      if (ci >= nodes.length) break;
    }

    // YouTube's grid does not lay out children placed after its load-more row,
    // so cards older than everything loaded must still go before it.
    const boundary = container.querySelector(':scope > ytd-continuation-item-renderer');

    // Move only the cards that are not already in their target spot. Rewriting
    // every card on each continuation pass makes the whole grid repaint and is
    // what caused the visible flash while loading more videos.
    const baseRef = (c) => refs.get(c) || boundary || null;
    // cards that share an anchor stack newest-first, so their desired next
    // sibling is the following card rather than the anchor itself
    const desired = (i) => {
      const after = baseRef(nodes[i]);
      const next = nodes[i + 1];
      return next && baseRef(next) === after ? next : after;
    };
    // a card that is not attached yet also has no next sibling, so an
    // 'append at the end' target must also verify the parent
    const placed = (c, target) => c.parentElement === container && c.nextElementSibling === target;
    const current = [...container.children].filter((el) => el.hasAttribute(INJ_ATTR));
    let inPlace = nodes.length === current.length;
    if (inPlace) {
      for (let i = 0; i < nodes.length; i++) {
        if (!placed(nodes[i], desired(i))) { inPlace = false; break; }
      }
    }
    if (inPlace) return;
    for (let i = 0; i < nodes.length; i++) {
      const c = nodes[i];
      if (placed(c, desired(i))) continue;
      const ref = baseRef(c);
      if (ref) container.insertBefore(c, ref);
      else container.appendChild(c);
    }
  }

  // Channel avatars are not part of the RSS payload; the record usually has
  // one from when the channel was added. If not, fetch the channel page once
  // and persist the avatar.
  function channelAvatar(rec) {
    if (rec.thumb) return Promise.resolve(rec.thumb);
    if (avatarRes.has(rec.id)) return avatarRes.get(rec.id);
    const p = (async () => {
      try {
        const target = rec.handle ? 'https://www.youtube.com/' + rec.handle
          : (rec.id.startsWith('UC') ? 'https://www.youtube.com/channel/' + rec.id : null);
        if (!target) return null;
        const res = await fetch(target, { credentials: 'omit' });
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
    if (realIdRes.has(rec.id)) return realIdRes.get(rec.id);
    const failAt = realIdFail.get(rec.id);
    if (failAt && Date.now() - failAt < 60_000) return null;
    const p = (async () => {
      const h = await chrome.storage.local.get('ytsm_handles');
      const map = h.ytsm_handles || {};
      if (rec.handle && map[rec.handle]) return map[rec.handle];
      if (rec.handle) {
        try {
          const res = await fetchT('https://www.youtube.com/' + rec.handle, { credentials: 'omit' }, 10000);
          if (res.ok) {
            const html = await res.text();
            const m = html.match(/"externalId"\s*:\s*"(UC[\w-]{22})"/) ||
              html.match(/<link rel="canonical" href="https:\/\/www\.youtube\.com\/channel\/(UC[\w-]{22})"/) ||
              html.match(/"browseId"\s*:\s*"(UC[\w-]{22})"/);
            if (m) return m[1];
          }
        } catch (_) { /* ignore */ }
      }
      return null;
    })();
    realIdRes.set(rec.id, p);
    const id = await p;
    if (!id) {
      // transient network/consent failures must not disable the channel for
      // the life of the page — retry on a later pass
      realIdRes.delete(rec.id);
      realIdFail.set(rec.id, Date.now());
    }
    return id;
  }

  async function fetchFeed(cid) {
    const c = rssCache.get(cid);
    if (c && Date.now() - c.t < RSS_TTL) return c.vids;
    const res = await fetchT('https://www.youtube.com/feeds/videos.xml?channel_id=' + cid, { credentials: 'omit' }, 10000);
    if (!res.ok) throw new Error('rss ' + res.status);
    const vids = parseRss(await res.text());
    rssCache.set(cid, { t: Date.now(), vids });
    return vids;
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
      out.push({ id, title, thumb, pub, author, age: timeAgo(pub) });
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
})();
