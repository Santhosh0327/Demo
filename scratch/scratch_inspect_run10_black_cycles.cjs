const fs = require('fs');
const d = JSON.parse(fs.readFileSync('audit_p3_live_extracted.json', 'utf8')).origin5175;

const p3CyclesAll = d.tables.colorP3PredictionCycles || [];
const run10Id = 'val_color_p3_1795837663575_barkim';
const cycles10 = p3CyclesAll.filter(c => c.validationRunId === run10Id);

console.log('=== RUN #10 (TODAY) ALL 15 BLACK PREDICTIONS ===\n');

cycles10.filter(c => c.phase3Output.predictedColor === 'BLACK').forEach(c => {
  const o = c.phase3Output;
  const margin = Math.abs(o.pRed - 0.5);
  const groups = o.redundancyGroups;
  console.log(`Spin #${c.spinNumber} (Hist: ${c.historyLength}): pRed=${o.pRed}, pBlack=${o.pBlack}, margin=${margin.toFixed(4)}, uncert=${o.uncertainty}, agree=${o.effectiveIndependentEvidenceCount}, signal=${o.signalLevel}`);
  console.log(`   ShortContrib: ${groups.shortMomentum.effectiveContribution} (${groups.shortMomentum.modelDirection})`);
  console.log(`   MedContrib:   ${groups.mediumHorizon.effectiveContribution} (${groups.mediumHorizon.modelDirection})`);
  console.log(`   LongContrib:  ${groups.longBaseline.effectiveContribution} (${groups.longBaseline.modelDirection})`);
  console.log(`   DivContrib:   ${groups.divergence.effectiveContribution} (${groups.divergence.modelDirection})`);
  console.log(`   TransContrib: ${groups.transition.effectiveContribution} (${groups.transition.modelDirection})`);
  console.log('------------------------------------------------------------');
});
