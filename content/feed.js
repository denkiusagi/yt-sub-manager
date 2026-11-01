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
[${INJ_ATTR}]{opacity:.75}
[${HIDE_ATTR}]{display:none!important}
`;

  let mode = null; // null = "All" (exclusive channels still hidden)
  let bar = null;
  let observer = null;
  let applying = false;
  let queued = false;
  let hookTries = 0;
  let diagWarned = false;

  const clones = new Map();   // videoId -> injected node
  const rssCache = new Map(); // realChannelId -> { t, vids }
  const realIdRes = new Map();// pseudo channel id -> Promise<realId|null>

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
      observer = new MutationObserver(() => scheduleApply(120));
      observer.observe(root, { childList: true, subtree: true });
    }
    scheduleApply(60);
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
    for (const el of [...bar.querySelectorAll('button')]) el.remove();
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
  const WATCH_HREF = /\/watch\?/;
  const BLANK_RE = /[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g;
  const SEG_SPLIT = /\s*[•·・|]\s*/;

  function normName(s) {
    return (s || '').replace(BLANK_RE, '').replace(/\s+/g, ' ').trim().toLowerCase();
  }

  function normHandle(s) {
    return (s || '').replace(BLANK_RE, '').replace(/^@/, '').trim().toLowerCase();
  }

  function handleOf(rec) {
    return normHandle(rec.handle || (rec.id && rec.id.startsWith('@') ? rec.id : ''));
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
      const seen = new Set();
      const cat = mode ? d.categories.find((c) => c.id === mode) : null;
      const member = cat ? catMemberSets(d, cat) : null;
      let total = 0;
      let shown = 0;
      for (const item of items()) {
        total++;
        // injected clones are tagged with the managed channel id
        let rec = null;
        const taggedId = item.getAttribute('ytsm-chan');
        if (taggedId) rec = d.channels[taggedId] || null;
        if (!rec) rec = resolveChan(item, idx);
        let keep = true;
        if (rec) seen.add(rec.id);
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
      if (cat && total > 0 && shown === 0 && !seen.size && !diagWarned) {
        diagWarned = true;
        const first = [...items()].find((n) => !n.hasAttribute(INJ_ATTR));
        console.warn('[YT Sub Manager] category filter matched 0 of', total,
          'feed items — sample item HTML:', first?.outerHTML?.slice(0, 3000));
      }
      await syncClones(seen);
    } finally {
      applying = false;
    }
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

  async function syncClones(seen) {
    const d = YTSM.data;
    const cat = mode ? d.categories.find((c) => c.id === mode) : null;
    if (!cat) { placeClones(null); return; }

    const reqs = [];
    for (const cid of cat.channels) {
      const rec = d.channels[cid];
      if (!rec || rec.subbed || seen.has(rec.id)) continue; // subscribed ones are already in the feed
      reqs.push(
        realChannelId(rec)
          .then((rid) => (rid ? fetchFeed(rid) : null))
          .then((vids) => (vids ? vids.map((v) => ({ ...v, yc: rec.id })) : null))
          .catch(() => null)
      );
    }
    const lists = await Promise.all(reqs);
    const orderedVideos = [];
    const wanted = new Set();
    for (const vids of lists) {
      if (!vids) continue;
      for (const v of vids) {
        if (wanted.has(v.id)) continue;
        wanted.add(v.id);
        orderedVideos.push(v);
      }
    }
    orderedVideos.sort((a, b) => b.pub - a.pub);
    placeClones(orderedVideos.slice(0, INJ_CAP));
  }

  function placeClones(ordered) {
    // ordered == null => remove all clones
    const wantIds = new Set((ordered || []).map((v) => v.id));
    for (const [vid, node] of [...clones]) {
      if (!wantIds.has(vid)) {
        node.remove();
        clones.delete(vid);
      }
    }
    if (!ordered || !ordered.length) return;

    // template should be a real feed item, not one of our injected clones
    const first = [...items()].find((n) => !n.hasAttribute(INJ_ATTR));
    const container = first?.parentElement;
    if (!container) return;

    for (const v of ordered) {
      if (clones.has(v.id)) continue;
      const node = buildClone(first, v);
      if (node) clones.set(v.id, node);
    }
    // keep clones contiguous at the end of the container, in publish order;
    // only move nodes that are actually misplaced to avoid observer churn
    for (let i = 0; i < ordered.length; i++) {
      const node = clones.get(ordered[i].id);
      if (!node) continue;
      const nextNode = clonedSib(ordered[i + 1]?.id);
      if (node.parentElement === container &&
        (nextNode ? node.nextElementSibling === nextNode : node === container.lastElementChild)) {
        continue;
      }
      container.appendChild(node);
    }
  }

  function clonedSib(vid) {
    return vid ? clones.get(vid) : null;
  }

  function buildClone(t, v) {
    const node = t.cloneNode(true);
    node.setAttribute(INJ_ATTR, '');
    node.setAttribute('ytsm-chan', v.yc || '');
    node.style.display = '';

    const watch = 'https://www.youtube.com/watch?v=' + v.id;
    for (const a of node.querySelectorAll('a[href]')) {
      if (WATCH_HREF.test(a.getAttribute('href') || '')) a.setAttribute('href', watch);
    }
    // title: old rich-grid (#video-title) and new lockup (ytLockupMetadataViewModelTitle)
    const titleEl = node.querySelector(
      'a#video-title, #video-title, a.ytLockupMetadataViewModelTitle, h3 a[href*="/watch"]');
    if (titleEl) {
      titleEl.textContent = v.title;
      titleEl.setAttribute('title', v.title);
      if (titleEl.hasAttribute('aria-label')) titleEl.setAttribute('aria-label', v.title);
      const ta = titleEl.closest('a');
      if (ta && ta !== titleEl) ta.setAttribute('href', watch);
    }
    for (const h of node.querySelectorAll('h3[title], h3[aria-label]')) {
      h.setAttribute('title', v.title);
      h.setAttribute('aria-label', v.title);
    }
    // thumbnail: ytd-thumbnail (old) or yt-thumbnail-view-model img (new)
    const img = node.querySelector('yt-thumbnail-view-model img, ytd-thumbnail img, img');
    if (img) {
      img.removeAttribute('srcset');
      if (v.thumb) img.setAttribute('src', v.thumb);
      img.setAttribute('alt', '');
    }
    // channel name: ytd-channel-name (old) or first metadata row span (new)
    const chEl = node.querySelector('ytd-channel-name, #channel-name');
    if (chEl) {
      const label = chEl.querySelector('a, yt-formatted-string') || chEl;
      label.textContent = v.author || '';
      const ca = chEl.querySelector('a');
      if (ca) ca.removeAttribute('href');
    } else {
      const row = node.querySelector('yt-content-metadata-view-model div[role="group"]');
      const span = row?.querySelector('span[role="text"]');
      if (span) span.textContent = v.author || '';
    }
    // views/age line: #metadata-line (old) or second metadata row (new)
    const meta = node.querySelector('#metadata-line');
    if (meta) {
      meta.textContent = '';
      const s = document.createElement('span');
      s.textContent = v.age;
      meta.appendChild(s);
    } else {
      const rows = node.querySelectorAll('yt-content-metadata-view-model div[role="group"]');
      const metaRow = rows[1];
      if (metaRow) {
        for (const s of [...metaRow.querySelectorAll('span[role="text"]')]) s.remove();
        const s = document.createElement('span');
        s.setAttribute('role', 'text');
        s.textContent = v.age;
        metaRow.appendChild(s);
      }
    }
    for (const bad of node.querySelectorAll(
      '#badges, ytd-badge-supported-renderer, #progress, #hover-overlays, ' +
      'ytd-thumbnail-overlay-time-status-renderer, ytd-thumbnail-overlay-resume-playback-renderer, ' +
      'yt-thumbnail-bottom-overlay-view-model, yt-thumbnail-badge-view-model, ' +
      'ytLockupMetadataViewModelMenuButton, #menu, ytd-menu-renderer'
    )) bad.remove();
    node.setAttribute('aria-label', v.title);
    return node;
  }

  async function realChannelId(rec) {
    if (rec.id.startsWith('UC')) return rec.id;
    if (realIdRes.has(rec.id)) return realIdRes.get(rec.id);
    const p = (async () => {
      const h = await chrome.storage.local.get('ytsm_handles');
      const map = h.ytsm_handles || {};
      if (rec.handle && map[rec.handle]) return map[rec.handle];
      if (rec.handle) {
        try {
          const res = await fetch('https://www.youtube.com/' + rec.handle, { credentials: 'omit' });
          if (res.ok) {
            const m = (await res.text()).match(/"externalId"\s*:\s*"(UC[\w-]{22})"/);
            if (m) return m[1];
          }
        } catch (_) { /* ignore */ }
      }
      return null;
    })();
    realIdRes.set(rec.id, p);
    return p;
  }

  async function fetchFeed(cid) {
    const c = rssCache.get(cid);
    if (c && Date.now() - c.t < RSS_TTL) return c.vids;
    const res = await fetch('https://www.youtube.com/feeds/videos.xml?channel_id=' + cid, { credentials: 'omit' });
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
    const units = [[31536000, 'years'], [2592000, 'months'], [604800, 'weeks'], [86400, 'days'], [3600, 'hours'], [60, 'minutes']];
    for (const [sec, name] of units) {
      if (s >= sec) return Math.floor(s / sec) + ' ' + name + ' ago';
    }
    return 'just now';
  }
})();
