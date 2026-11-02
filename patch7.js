const fs = require('fs');
const p = 'content/feed.js';
let s = fs.readFileSync(p, 'utf8');

// helper after matchAll
const anchor = `  function handleOf(rec) {`;
if (!s.includes('function fetchT(')) {
  s = s.replace(anchor, `  // fetch that cannot hang forever (a stuck request would block every
  // following apply pass, so injected cards would never appear)
  function fetchT(url, opts, ms) {
    if (typeof AbortController !== 'function') return fetch(url, opts);
    const ac = new AbortController();
    const t = setTimeout(() => ac.abort(), ms || 10000);
    return fetch(url, { ...(opts || {}), signal: ac.signal }).finally(() => clearTimeout(t));
  }

${anchor}`);
}

s = s.replace("const res = await fetch(target, { credentials: 'omit' });",
  "const res = await fetchT(target, { credentials: 'omit' }, 10000);");
s = s.replace("const res = await fetch('https://www.youtube.com/' + rec.handle, { credentials: 'omit' });",
  "const res = await fetchT('https://www.youtube.com/' + rec.handle, { credentials: 'omit' }, 10000);");
s = s.replace("const res = await fetch('https://www.youtube.com/feeds/videos.xml?channel_id=' + cid, { credentials: 'omit' });",
  "const res = await fetchT('https://www.youtube.com/feeds/videos.xml?channel_id=' + cid, { credentials: 'omit' }, 10000);");

fs.writeFileSync(p, s);
console.log('patched feed.js');
