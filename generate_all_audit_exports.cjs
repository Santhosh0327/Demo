const fs = require('fs');
const d = JSON.parse(fs.readFileSync('raw-audit-live-extracted.json', 'utf8')).origin5174;
const archData = JSON.parse(fs.readFileSync('raw-color-p2-final-200.json', 'utf8'));

// 1. Runs inventory CSV
let runsCsv = 'phase,runIndex,runId,status,engineVersion,configHash,startingHistoryLength,totalOpportunities,evaluationsCount,firstSettledAt,lastSettledAt\n';

const p3Runs = d.tables.colorP3ValidationRuns || [];
const p3EvalsAll = d.tables.colorP3Evaluations || [];
p3Runs.forEach((r, idx) => {
  const evs = p3EvalsAll.filter(e => e.validationRunId === r.id || e.runId === r.id);
  evs.sort((a,b) => a.spinNumber - b.spinNumber);
  const first = evs[0]?.settledAt ? new Date(evs[0].settledAt).toISOString() : '';
  const last = evs[evs.length - 1]?.settledAt ? new Date(evs[evs.length - 1].settledAt).toISOString() : '';
  runsCsv += `Phase-3,${idx+1},${r.id},${r.status},${r.engineVersion},${r.configHash},${r.startingHistoryLength},${r.totalOpportunities},${evs.length},${first},${last}\n`;
});

const p2Runs = d.tables.colorP2ValidationRuns || [];
const p2EvalsAll = d.tables.colorP2Evaluations || [];
p2Runs.forEach((r, idx) => {
  const evs = p2EvalsAll.filter(e => e.validationRunId === r.id || e.runId === r.id);
  evs.sort((a,b) => a.spinNumber - b.spinNumber);
  const first = evs[0]?.settledAt ? new Date(evs[0].settledAt).toISOString() : '';
  const last = evs[evs.length - 1]?.settledAt ? new Date(evs[evs.length - 1].settledAt).toISOString() : '';
  runsCsv += `Phase-2,${idx+1},${r.id},${r.status},${r.engineVersion},${r.configHash},${r.startingHistoryLength},${r.totalOpportunities},${evs.length},${first},${last}\n`;
});

fs.writeFileSync('roulette_audit_runs_inventory.csv', runsCsv);
console.log('Saved roulette_audit_runs_inventory.csv');

// 2. Archived P2 200 Evaluations CSV
let p2ArchCsv = 'spinNumber,actualPocket,actualColor,p2Pred,p2Signal,p2Result,p1Pred,p1Result,b50Pred,b50Result,settledAt\n';
const archEvals = archData.tables?.colorP2Evaluations || [];
archEvals.sort((a,b) => a.spinNumber - b.spinNumber);
archEvals.forEach(e => {
  p2ArchCsv += `${e.spinNumber},"${e.actualPocket}",${e.actualColor},${e.phase2Prediction},${e.phase2Signal || ''},${e.phase2Result},${e.phase1Prediction},${e.phase1Result},${e.baseline50Prediction},${e.baseline50Result},${e.settledAt}\n`;
});
fs.writeFileSync('roulette_audit_archived_p2_evaluations.csv', p2ArchCsv);
console.log('Saved roulette_audit_archived_p2_evaluations.csv');
