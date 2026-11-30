const fs = require('fs');
const d = JSON.parse(fs.readFileSync('raw-audit-live-extracted.json', 'utf8'));

for (const orig of ['origin5174', 'origin5173']) {
  console.log('=== ' + orig + ' ===');
  if (!d[orig]) {
    console.log('None');
    continue;
  }
  const tables = d[orig].tables || {};
  for (const k in tables) {
    console.log('  ' + k + ': ' + (Array.isArray(tables[k]) ? tables[k].length : 'not-array'));
  }
  const ls = d[orig].localStorage || {};
  console.log('  localStorage keys: ' + Object.keys(ls).join(', '));
}
