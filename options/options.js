'use strict';

// Manager UI state
const state = { q: '' };

const $ = (sel) => document.querySelector(sel);
const byId = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

init();

async function init() {
  await YTSM.load();
  render();

  byId('search').addEventListener('input', (e) => {
    state.q = e.target.value.trim().toLowerCase();
    render();
  });
  byId('addCat').addEventListener('click', addCategory);
  byId('addChanForm').addEventListener('submit', addChannelFromForm);
  byId('exportBtn').addEventListener('click', exportData);
  byId('importBtn').addEventListener('click', () => byId('importFile').click());
  byId('importFile').addEventListener('change', importData);
  byId('resetBtn').addEventListener('click', async () => {
    if (!confirm('Delete ALL categories and channels stored by the extension?')) return;
    await chrome.storage.local.set({ [YTSM.STORE_KEY]: { categories: [], channels: {} } });
    await YTSM.load(true);
    render();
  });
  YTSM.onChange(async () => {
    await YTSM.load(true);
    render();
  });
}

// ---------- rendering ----------

function matches(q, ...fields) {
  if (!q) return true;
  return fields.some((f) => (f || '').toLowerCase().includes(q));
}

function render() {
  renderCategories();
  renderChannels();
}

function renderCategories() {
  const wrap = byId('catsList');
  wrap.textContent = '';
  const d = YTSM.data;

  if (!d.categories.length) {
    const n = document.createElement('div');
    n.className = 'empty-note';
    n.textContent = 'No categories yet. Create one to group channels.';
    wrap.appendChild(n);
    return;
  }

  for (const cat of [...d.categories].sort((a, b) => a.name.localeCompare(b.name))) {
    if (!matches(state.q, cat.name)) continue;
    const card = el('div', 'card');

    const head = el('div', 'cat-head');
    const nameIn = el('input', 'name');
    nameIn.type = 'text';
    nameIn.value = cat.name;
    nameIn.addEventListener('change', () => {
      const v = nameIn.value.trim();
      if (!v) { render(); return; }
      YTSM.update((dt) => { dt.categories.find((c) => c.id === cat.id).name = v; }).then(render);
    });
    const badge = el('span', 'badge ' + cat.type);
    badge.textContent = cat.type;

    const typeSel = el('select');
    for (const t of ['inclusive', 'exclusive']) {
      const o = el('option');
      o.value = t;
      o.textContent = t === 'inclusive'
        ? 'Inclusive (channel stays in normal feed)'
        : 'Exclusive (channel hidden from normal feed)';
      typeSel.appendChild(o);
    }
    typeSel.value = cat.type;
    typeSel.addEventListener('change', () => {
      YTSM.update((dt) => { dt.categories.find((c) => c.id === cat.id).type = typeSel.value; }).then(render);
    });

    const del = el('button', 'danger');
    del.textContent = 'Delete';
    del.addEventListener('click', () => {
      if (!confirm(`Delete category "${cat.name}"? Channels are not removed from the manager.`)) return;
      YTSM.deleteCategory(cat.id).then(render);
    });

    head.append(nameIn, badge, typeSel, del);
    card.appendChild(head);

    const members = el('div', 'members');
    const chans = cat.channels.map((cid) => d.channels[cid]).filter(Boolean)
      .sort((a, b) => a.name.localeCompare(b.name));
    if (!chans.length) {
      members.appendChild(el('div', 'empty', 'No channels yet — add from a channel page or below.'));
    } else {
      for (const ch of chans) members.appendChild(chanRow(ch, { inCat: cat, showSub: false }));
    }
    card.appendChild(members);
    wrap.appendChild(card);
  }
}

function renderChannels() {
  const wrap = byId('chansList');
  wrap.textContent = '';
  const d = YTSM.data;

  const recs = Object.values(d.channels)
    .filter((c) => matches(state.q, c.name, c.handle))
    .sort((a, b) => a.name.localeCompare(b.name));

  if (!recs.length) {
    const n = document.createElement('div');
    n.className = 'empty-note';
    n.textContent = state.q ? 'No channels match your search.' :
      'No channels yet. Visit a YouTube channel and use the category button next to the subscribe button, or paste a channel URL above.';
    wrap.appendChild(n);
    return;
  }

  const card = el('div', 'card');
  for (const ch of recs) card.appendChild(chanRow(ch, { showSub: true }));
  if (card.children.length) wrap.appendChild(card);
}

function chanRow(ch, { inCat = null, showSub = true } = {}) {
  const d = YTSM.data;
  const row = el('div', 'chan-row');

  const img = el('img');
  if (ch.thumb) img.src = ch.thumb;
  img.alt = ch.name;
  row.appendChild(img);

  const nm = el('div', 'nm');
  const a = el('a');
  a.href = 'https://www.youtube.com/' + (ch.handle ? ch.handle : 'channel/' + ch.id);
  a.textContent = ch.name;
  a.target = '_blank';
  a.rel = 'noopener';
  nm.appendChild(a);
  row.appendChild(nm);

  const meta = el('div', 'meta');
  if (showSub) {
    const cats = d.categories.filter((c) => c.channels.includes(ch.id)).map((c) => c.name);
    meta.textContent = cats.length ? 'In: ' + cats.join(', ') : 'Not in any category';
  } else {
    const otherCats = d.categories.filter((c) => c.id !== inCat.id && c.channels.includes(ch.id));
    meta.textContent = otherCats.length ? 'Also in: ' + otherCats.map((c) => c.name).join(', ') : '';
  }
  row.appendChild(meta);

  if (showSub) {
    const catsCell = el('div', 'cats-cell');
    for (const c of d.categories) {
      const chip = el('span', 'cat-chip' + (c.channels.includes(ch.id) ? ' on' : ''));
      chip.textContent = c.name;
      chip.title = 'Toggle membership in ' + c.name;
      chip.addEventListener('click', () => {
        YTSM.toggleCategory(ch.id, c.id).then(render);
      });
      catsCell.appendChild(chip);
    }
    row.appendChild(catsCell);

    const sub = el('label', 'sub');
    sub.title = 'Subscribed on YouTube? Subscribed channels in exclusive categories get hidden from your normal subscriptions feed; unsubscribed ones get their latest videos injected when you open their category.';
    const cb = el('input');
    cb.type = 'checkbox';
    cb.checked = !!ch.subbed;
    cb.addEventListener('change', () => {
      YTSM.update((dt) => { dt.channels[ch.id].subbed = cb.checked; }).then(render);
    });
    sub.append(cb, document.createTextNode('On YT'));
    row.appendChild(sub);

    const rm = el('button', 'danger');
    rm.textContent = 'Remove';
    rm.title = 'Remove channel from the manager entirely';
    rm.addEventListener('click', () => {
      if (!confirm(`Remove "${ch.name}" from the manager?`)) return;
      YTSM.update((dt) => {
        delete dt.channels[ch.id];
        for (const c of dt.categories) {
          const i = c.channels.indexOf(ch.id);
          if (i !== -1) c.channels.splice(i, 1);
        }
      }).then(render);
    });
    row.appendChild(rm);
  }

  if (inCat) {
    const rm = el('button', 'danger');
    rm.textContent = 'Remove';
    rm.title = 'Remove from this category';
    rm.addEventListener('click', () => {
      YTSM.update((dt) => {
        const c = dt.categories.find((x) => x.id === inCat.id);
        const i = c.channels.indexOf(ch.id);
        if (i !== -1) c.channels.splice(i, 1);
      }).then(render);
    });
    row.appendChild(rm);
  }

  return row;
}

// ---------- actions ----------

async function addCategory() {
  const name = prompt('New category name:');
  if (!name || !name.trim()) return;
  const v = name.trim();
  const d = await YTSM.load();
  if (d.categories.some((c) => c.name.toLowerCase() === v.toLowerCase())) {
    alert('A category with that name already exists.');
    return;
  }
  await YTSM.createCategory(v, 'inclusive');
  render();
}

async function addChannelFromForm(e) {
  e.preventDefault();
  const msg = byId('addMsg');
  msg.textContent = '';
  const raw = byId('chanUrl').value.trim();
  if (!raw) return;

  try {
    let path;
    const m = raw.match(/youtube\.com\/(@[^/?#]+|channel\/[^/?#]+)/i);
    if (m) path = m[1];
    else if (raw.startsWith('@')) path = raw;
    else if (raw.startsWith('UC')) path = 'channel/' + raw;
    else path = raw.replace(/^\/+/, '');

    const isUC = /^channel\/(UC[\w-]{22})/.test(path) || /^UC[\w-]{22}$/.test(path);
    let id, name, handle;
    if (isUC) {
      id = path.replace(/^channel\//, '');
      id = id.match(/(UC[\w-]{22})/)?.[1];
      if (!id) throw new Error('Not a channel ID.');
      ({ name, handle } = await fetchChannelMeta('https://www.youtube.com/channel/' + id));
    } else if (path.startsWith('@')) {
      handle = path;
      ({ id, name } = await resolveHandle(handle));
      if (!id) throw new Error('Could not resolve channel ID for ' + handle + '. Try the channel page category button instead.');
    } else {
      throw new Error('Unrecognized input. Paste a channel URL (@handle or /channel/UC...).');
    }

    await YTSM.update((dt) => {
      if (!dt.channels[id]) {
        dt.channels[id] = { id, name: name || id, handle: handle ?? null, thumb: null, subbed: false };
      } else if (handle || name) {
        if (handle) dt.channels[id].handle = handle;
        if (name) dt.channels[id].name = name;
      }
    });
    byId('chanUrl').value = '';
    state.q = state.q; // keep filter
    render();
  } catch (err) {
    msg.textContent = String(err.message || err);
  }
}

async function resolveHandle(handle) {
  const res = await fetch('https://www.youtube.com/' + handle, { credentials: 'omit' });
  if (!res.ok) throw new Error('YouTube returned ' + res.status);
  const text = await res.text();
  const idM = text.match(/"externalId"\s*:\s*"(UC[\w-]{22})"/) || text.match(/channel\/(UC[\w-]{22})/);
  const nameM = text.match(/<meta property="og:title" content="([^"]*)"/);
  let name = nameM ? decodeEntities(nameM[1]) : null;
  return { id: idM ? idM[1] : null, name: name && name.replace(/ - YouTube$/, '') };
}

async function fetchChannelMeta(url) {
  try {
    const res = await fetch(url, { credentials: 'omit' });
    if (res.ok) {
      const text = await res.text();
      const nameM = text.match(/<meta property="og:title" content="([^"]*)"/);
      const handleM = text.match(/"canonicalBaseUrl"\s*:\s*"\/(@[^"]+)"/);
      return {
        name: nameM ? decodeEntities(nameM[1]).replace(/ - YouTube$/, '') : null,
        handle: handleM ? handleM[1] : null
      };
    }
  } catch (_) { /* ignore */ }
  return { name: null, handle: null };
}

function decodeEntities(s) {
  const t = document.createElement('textarea');
  t.innerHTML = s;
  return t.value;
}

function exportData() {
  const blob = new Blob([JSON.stringify(YTSM.data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = el('a');
  a.href = url;
  a.download = 'yt-sub-manager-export.json';
  a.click();
  URL.revokeObjectURL(url);
}

async function importData(e) {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  try {
    const parsed = JSON.parse(await file.text());
    if (!Array.isArray(parsed.categories) || typeof parsed.channels !== 'object') {
      throw new Error('Unexpected file format.');
    }
    await chrome.storage.local.set({ [YTSM.STORE_KEY]: {
      categories: parsed.categories.map((c) => ({
        id: c.id || YTSM.uid(),
        name: c.name || 'untitled',
        type: c.type === 'exclusive' ? 'exclusive' : 'inclusive',
        channels: Array.isArray(c.channels) ? c.channels : []
      })),
      channels: parsed.channels || {}
    } });
    await YTSM.load(true);
    render();
  } catch (err) {
    alert('Import failed: ' + (err.message || err));
  }
}

function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}
