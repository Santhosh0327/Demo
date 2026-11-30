const fs = require('fs');
const d = JSON.parse(fs.readFileSync('audit_p3_live_extracted.json', 'utf8')).origin5175;

const spins = d.tables.spins || [];
const RED_POCKETS = [1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36];
const BLACK_POCKETS = [2, 4, 6, 8, 10, 11, 13, 15, 17, 20, 22, 24, 26, 28, 29, 31, 33, 35];

console.log('=== COLOR DISTRIBUTION OF SPINS IN DATABASE (Total: ' + spins.length + ') ===\n');

let rCount = 0, bCount = 0, zCount = 0;
spins.forEach((s, idx) => {
  const n = parseInt(s.number, 10);
  if (n === 0 || s.number === '00') zCount++;
  else if (RED_POCKETS.includes(n)) rCount++;
  else if (BLACK_POCKETS.includes(n)) bCount++;

  if (idx === 205) {
    console.log(`First 206 historical spins (1 to 206):`);
    console.log(`  RED: ${rCount} (${(rCount / 206 * 100).toFixed(1)}%)`);
    console.log(`  BLACK: ${bCount} (${(bCount / 206 * 100).toFixed(1)}%)`);
    console.log(`  ZERO: ${zCount} (${(zCount / 206 * 100).toFixed(1)}%)`);
  }
});

console.log(`\nAll 241 spins:`);
console.log(`  RED: ${rCount} (${(rCount / spins.length * 100).toFixed(1)}%)`);
console.log(`  BLACK: ${bCount} (${(bCount / spins.length * 100).toFixed(1)}%)`);
console.log(`  ZERO: ${zCount} (${(zCount / spins.length * 100).toFixed(1)}%)`);
