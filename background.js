'use strict';

const STORE_KEY = 'ytsm_data_v2';

function defaultData() {
  return { categories: [], channels: {} };
}

const action = (globalThis.browser && globalThis.browser.action) || chrome.action;

chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.local.get(STORE_KEY).then((res) => {
    if (!res[STORE_KEY]) chrome.storage.local.set({ [STORE_KEY]: defaultData() });
  });
});

action.onClicked.addListener(() => chrome.runtime.openOptionsPage());

chrome.runtime.onMessage.addListener((msg) => {
  if (msg && msg.type === 'ytsm:open-options') chrome.runtime.openOptionsPage();
});
