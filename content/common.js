'use strict';

// Shared storage layer for YT Sub Manager content scripts.
// Data shape:
// {
//   categories: [{ id, name, types: ['videos'|'shorts'|'live'], channels: [channelId,...], subsOnly }],
//   channels:   { [channelId]: { id, name, handle, thumb, subbed } }
// }

const YTSM = (() => {
  const STORE_KEY = 'ytsm_data_v2';
  const TYPES = ['videos', 'shorts', 'live'];
  let data = null; // in-memory cache; always hydrated after first load
  const listeners = [];

  function normTypes(value) {
    if (!Array.isArray(value)) return ['videos'];
    const out = [...new Set(value.filter((t) => TYPES.includes(t)))];
    return out.length || value.length === 0 ? out : ['videos'];
  }

  function hydrate(raw) {
    raw = raw && typeof raw === 'object' ? raw : {};
    data = {
      categories: (Array.isArray(raw.categories) ? raw.categories : [])
        .filter((c) => c && typeof c === 'object' && c.id && typeof c.name === 'string')
        .map((c) => ({
          id: c.id,
          name: c.name,
          types: normTypes(c.types),
          channels: Array.isArray(c.channels) ? c.channels.filter((x) => typeof x === 'string') : [],
          subsOnly: !!c.subsOnly
        })),
      channels: {}
    };
    if (raw.channels && typeof raw.channels === 'object') {
      for (const [id, ch] of Object.entries(raw.channels)) {
        if (!ch || typeof ch !== 'object') continue;
        data.channels[id] = {
          id,
          name: typeof ch.name === 'string' ? ch.name : id,
          handle: typeof ch.handle === 'string' ? ch.handle : null,
          thumb: typeof ch.thumb === 'string' ? ch.thumb : null,
          subbed: !!ch.subbed,
          // provenance of the subscription flag (channel page, options, live)
          ...(typeof ch.subbedSrc === 'string' ? { subbedSrc: ch.subbedSrc } : {})
        };
      }
    }
  }

  async function load(force = false) {
    if (data && !force) return data;
    const res = await chrome.storage.local.get(STORE_KEY);
    hydrate(res[STORE_KEY]);
    return data;
  }

  async function save() {
    if (!data) return;
    await chrome.storage.local.set({ [STORE_KEY]: data });
  }

  // run a mutation on cached data and persist it
  async function update(mutator) {
    await load();
    await mutator(data);
    await save();
    return data;
  }

  function onChange(listener) {
    listeners.push(listener);
  }

  // NOTE: storage.onChanged also fires for our own writes; the cache is kept
  // valid at all times so no reader can ever observe `null`.
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local' || !changes[STORE_KEY]) return;
    hydrate(changes[STORE_KEY].newValue);
    for (const l of listeners) l();
  });

  const uid = () => 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

  async function ensureChannel({ id, name, handle, thumb, subbed, subbedSrc }) {
    await update((d) => {
      const ch = (d.channels[id] = d.channels[id] || { id, subbed: false });
      ch.name = name || ch.name || id;
      ch.handle = handle ?? ch.handle ?? null;
      ch.thumb = thumb || ch.thumb || null;
      if (subbed !== undefined) {
        ch.subbed = !!subbed;
        ch.subbedSrc = subbedSrc || 'channel';
      }
    });
  }

  async function toggleCategory(channelId, catId) {
    await update((d) => {
      const cat = d.categories.find((c) => c.id === catId);
      if (!cat) return;
      const i = cat.channels.indexOf(channelId);
      if (i === -1) {
        cat.channels.push(channelId);
        if (!d.channels[channelId]) {
          d.channels[channelId] = { id: channelId, name: channelId, handle: null, thumb: null, subbed: false };
        }
      } else {
        cat.channels.splice(i, 1);
      }
    });
  }

  async function createCategory(name) {
    const cat = { id: uid(), name, types: ['videos'], channels: [], subsOnly: false };
    await update((d) => { d.categories.push(cat); });
    return cat;
  }

  async function deleteCategory(catId) {
    await update((d) => {
      const i = d.categories.findIndex((c) => c.id === catId);
      if (i !== -1) d.categories.splice(i, 1);
    });
  }

  return {
    STORE_KEY,
    get data() { return data; },
    load, update, onChange, uid,
    ensureChannel, toggleCategory, createCategory, deleteCategory
  };
})();
