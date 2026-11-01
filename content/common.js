'use strict';

// Shared storage layer for YT Sub Manager content scripts.
// Data shape:
// {
//   categories: [{ id, name, type: 'inclusive'|'exclusive', channels: [channelId,...] }],
//   channels:   { [channelId]: { id, name, handle, thumb, subbed } }
// }

const YTSM = (() => {
  const STORE_KEY = 'ytsm_data_v1';
  let data = null; // in-memory cache; refreshed from storage + change events
  const listeners = [];

  async function load(force = false) {
    if (data && !force) return data;
    const res = await chrome.storage.local.get(STORE_KEY);
    const raw = res[STORE_KEY];
    data = {
      categories: Array.isArray(raw?.categories) ? raw.categories : [],
      channels: raw?.channels && typeof raw.channels === 'object' ? raw.channels : {}
    };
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

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local' || !changes[STORE_KEY]) return;
    data = null; // external write (options page, other tab) -> refresh cache lazily
    const external = load(true);
    for (const l of listeners) l(external);
  });

  const uid = () => 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

  function categoryById(id) {
    return data?.categories.find((c) => c.id === id) || null;
  }

  function channelCats(channelId) {
    if (!data) return [];
    return data.categories.filter((c) => c.channels.includes(channelId));
  }

  function isExcluded(channelId) {
    // hidden from the normal sub feed only when subscribed on YouTube and
    // member of an exclusive category
    const ch = data?.channels[channelId];
    if (!ch?.subbed) return false;
    return data.categories.some(
      (c) => c.type === 'exclusive' && c.channels.includes(channelId)
    );
  }

  async function ensureChannel({ id, name, handle, thumb, subbed }) {
    await update((d) => {
      const ch = (d.channels[id] = d.channels[id] || { id, subbed: false });
      ch.name = name || ch.name || id;
      ch.handle = handle ?? ch.handle ?? null;
      ch.thumb = thumb || ch.thumb || null;
      if (subbed !== undefined) ch.subbed = !!subbed;
    });
  }

  async function toggleCategory(channelId, catId) {
    await update((d) => {
      const cat = d.categories.find((c) => c.id === catId);
      if (!cat) return;
      const i = cat.channels.indexOf(channelId);
      if (i === -1) {
        cat.channels.push(channelId);
        if (!d.channels[channelId]) d.channels[channelId] = putChannelDefaults(d, channelId);
      } else {
        cat.channels.splice(i, 1);
      }
    });
  }

  function putChannelDefaults(d, channelId) {
    return (
      d.channels[channelId] ||
      { id: channelId, name: channelId, handle: null, thumb: null, subbed: false }
    );
  }

  async function createCategory(name, type) {
    const cat = { id: uid(), name, type: type === 'exclusive' ? 'exclusive' : 'inclusive', channels: [] };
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
    load, save, update, onChange, uid,
    categoryById, channelCats, isExcluded,
    ensureChannel, toggleCategory, createCategory, deleteCategory
  };
})();
