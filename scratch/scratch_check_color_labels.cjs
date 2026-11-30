const fs = require('fs');
const d = JSON.parse(fs.readFileSync('audit_p3_live_extracted.json', 'utf8')).origin5175;

const p3EvalsAll = d.tables.colorP3Evaluations || [];

const RED_POCKETS = [1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36];
const BLACK_POCKETS = [2, 4, 6, 8, 10, 11, 13, 15, 17, 20, 22, 24, 26, 28, 29, 31, 33, 35];

console.log('=== AUDITING COLOR LABELS ACROSS ALL 692 EVALUATIONS ===\n');

let labelErrors = 0;
p3EvalsAll.forEach((e, idx) => {
  const pocketNum = parseInt(e.actualPocket, 10);
  let expectedColor = 'ZERO';
  if (pocketNum === 0 || e.actualPocket === '00') {
    expectedColor = 'ZERO';
  } else if (RED_POCKETS.includes(pocketNum)) {
    expectedColor = 'RED';
  } else if (BLACK_POCKETS.includes(pocketNum)) {
    expectedColor = 'BLACK';
  }

  if (e.actualColor !== expectedColor) {
    console.log(`Mismatch at Eval #${idx + 1} (Run ${e.validationRunId}, Spin #${e.spinNumber}): pocket=${e.actualPocket}, recordedColor=${e.actualColor}, expectedColor=${expectedColor}`);
    labelErrors++;
  }
});

console.log(`Audited ${p3EvalsAll.length} records. Color Label Errors: ${labelErrors}`);
