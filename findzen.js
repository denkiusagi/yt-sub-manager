const fs = require('fs');
const html = fs.readFileSync(process.argv[2], 'utf8');
for (const needle of ['前夜', 'ヒマ', 'Zenya', 'zenya']) {
  const idxs = [];
  let i = -1;
  while ((i = html.indexOf(needle, i + 1)) !== -1) idxs.push(i);
  console.log('===', needle, 'count', idxs.length);
  idxs.slice(0, 10).forEach((p) => {
    console.log(JSON.stringify(html.slice(Math.max(0, p - 160), p + 160)));
  });
}
