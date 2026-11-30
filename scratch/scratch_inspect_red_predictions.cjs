const fs = require('fs');
const d = JSON.parse(fs.readFileSync('audit_p3_live_extracted.json', 'utf8')).origin5175;

const p3CyclesAll = d.tables.colorP3PredictionCycles || [];

console.log('=== AUDITING RED PREDICTIONS IN RUN #3 & RUN #4 ===\n');

const redCycles = p3CyclesAll.filter(c => c.phase3Output?.predictedColor === 'RED');
console.log(`Total RED predictions in entire dataset: ${redCycles.length}`);

redCycles.slice(0, 10).forEach(c => {
  const o = c.phase3Output;
  const feat = o.features;
  const groups = o.redundancyGroups;
  console.log(`Run ${c.validationRunId} Spin #${c.spinNumber} (Hist: ${c.historyLength}):`);
  console.log(`  pRed=${o.pRed}, margin=${Math.abs(o.pRed - 0.5).toFixed(4)}, uncert=${o.uncertainty}, agree=${o.effectiveIndependentEvidenceCount}`);
  console.log(`  w5=${feat.windows.w5.redShare}, w10=${feat.windows.w10.redShare}, w20=${feat.windows.w20.redShare}, w50=${feat.windows.w50.redShare}, w100=${feat.windows.w100.redShare}`);
  console.log(`  Short: ${groups.shortMomentum.score} (${groups.shortMomentum.modelDirection})`);
  console.log(`  Med:   ${groups.mediumHorizon.score} (${groups.mediumHorizon.modelDirection})`);
  console.log(`  Long:  ${groups.longBaseline.score} (${groups.longBaseline.modelDirection})`);
  console.log(`  Div:   ${groups.divergence.score} (${groups.divergence.modelDirection})`);
  console.log(`  Trans: ${groups.transition.score} (${groups.transition.modelDirection})`);
  console.log('------------------------------------------------------------');
});
