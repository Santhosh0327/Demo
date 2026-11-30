const fs = require('fs');
const d = JSON.parse(fs.readFileSync('audit_p3_live_extracted.json', 'utf8')).origin5175;

const p3CyclesAll = d.tables.colorP3PredictionCycles || [];

console.log('=== AGREEMENT DISTRIBUTION FOR RED vs BLACK ACROSS ALL 717 CYCLES ===\n');

let redAgreeDist = { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
let blackAgreeDist = { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };

p3CyclesAll.forEach(c => {
  const o = c.phase3Output;
  if (!o) return;
  const favored = o.pRed >= 0.5 ? 'RED' : 'BLACK';
  const agree = o.effectiveIndependentEvidenceCount;
  if (favored === 'RED') {
    redAgreeDist[agree] = (redAgreeDist[agree] || 0) + 1;
  } else {
    blackAgreeDist[agree] = (blackAgreeDist[agree] || 0) + 1;
  }
});

console.log('When RED is favored (pRed >= 0.5, total ' + Object.values(redAgreeDist).reduce((a, b) => a + b, 0) + ' cycles):');
console.table(redAgreeDist);

console.log('When BLACK is favored (pRed < 0.5, total ' + Object.values(blackAgreeDist).reduce((a, b) => a + b, 0) + ' cycles):');
console.table(blackAgreeDist);
