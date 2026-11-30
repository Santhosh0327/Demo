const fs = require('fs');
const d = JSON.parse(fs.readFileSync('audit_p3_live_extracted.json', 'utf8')).origin5175;

const p3CyclesAll = d.tables.colorP3PredictionCycles || [];
const run10Id = 'val_color_p3_1795837663575_barkim';
const cycles10 = p3CyclesAll.filter(c => c.validationRunId === run10Id);

console.log('=== RUN #10 SPINS 25 TO 30 RAW RED SHARES & SCORES ===\n');

[25, 26, 27, 28, 29, 30].forEach(spinNum => {
  const c = cycles10.find(c => c.spinNumber === spinNum);
  if (!c) return;
  const o = c.phase3Output;
  const feat = o.features;
  const groups = o.redundancyGroups;
  console.log(`Spin #${spinNum}:`);
  console.log(`  w5.redShare:   ${feat.windows.w5.redShare} | w10.redShare: ${feat.windows.w10.redShare}`);
  console.log(`  w20.redShare:  ${feat.windows.w20.redShare} | w30.redShare: ${feat.windows.w30.redShare}`);
  console.log(`  w50.redShare:  ${feat.windows.w50.redShare} | w100.redShare: ${feat.windows.w100.redShare}`);
  console.log(`  Groups -> short: ${groups.shortMomentum.score} (${groups.shortMomentum.modelDirection}), med: ${groups.mediumHorizon.score} (${groups.mediumHorizon.modelDirection}), long: ${groups.longBaseline.score} (${groups.longBaseline.modelDirection})`);
  console.log(`  Div: ${groups.divergence.score} (${groups.divergence.modelDirection}), Trans: ${groups.transition.score} (${groups.transition.modelDirection})`);
  console.log(`  Effective Evidence Count (Agree): ${o.effectiveIndependentEvidenceCount} for ${o.pRed >= 0.5 ? 'RED' : 'BLACK'}`);
  console.log('------------------------------------------------------------');
});
