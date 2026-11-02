const fs = require('fs');
const p = 'C:/Users/Raito/AppData/Local/Temp/opencode/ytsmtest/test-dom.js';
let s = fs.readFileSync(p, 'utf8');
s = s.replace("      return { ok: false, text: async () => '' };\n    } }));\n    await settle(500);\n    let bar = d.getElementById('ytsm-feedbar');\n    [...bar.querySelectorAll('button')].find((b) => b.textContent.startsWith('Quirk')).click();",
  "      return { ok: false, text: async () => '' };\n    } });\n    await settle(500);\n    let bar = d.getElementById('ytsm-feedbar');\n    [...bar.querySelectorAll('button')].find((b) => b.textContent.startsWith('Quirk')).click();");
fs.writeFileSync(p, s);
