const fs = require('fs');
const p = 'C:/Users/Raito/AppData/Local/Temp/opencode/ytsmtest/test-dom.js';
let s = fs.readFileSync(p, 'utf8');
const n = s.split('    } });').length - 1;
console.log('occurrences of "    } });":', n);
s = s.split('    } });').join('    } }));');
fs.writeFileSync(p, s);
console.log('fixed');
