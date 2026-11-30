const fs = require('fs');
const d = JSON.parse(fs.readFileSync('raw-audit-live-extracted.json', 'utf8')).origin5174;

console.log('--- LOCAL STORAGE KEYS & VALUES ---');
for (const k in d.localStorage) {
  console.log(`Key [${k}]:`);
  try {
    const parsed = JSON.parse(d.localStorage[k]);
    console.log(JSON.stringify(parsed, null, 2).slice(0, 500) + '...');
  } catch (e) {
    console.log(d.localStorage[k]);
  }
}

console.log('\n--- COLOR P2 VALIDATION RUNS ---');
d.tables.colorP2ValidationRuns.forEach((r, i) => {
  console.log(`Run ${i+1}: ID=${r.id}, status=${r.status}, engine=${r.engineVersion}, config=${r.configHash}, opps=${r.totalOpportunities}, evals=${r.totalEvaluations}, startingHist=${r.startingHistoryLength}, created=${r.createdAt}`);
});

console.log('\n--- COLOR P3 VALIDATION RUNS ---');
d.tables.colorP3ValidationRuns.forEach((r, i) => {
  console.log(`Run ${i+1}: ID=${r.id}, status=${r.status}, engine=${r.engineVersion}, config=${r.configHash}, opps=${r.totalOpportunities}, evals=${r.totalEvaluations}, startingHist=${r.startingHistoryLength}, created=${r.createdAt}`);
});

console.log('\n--- SPINS OVERVIEW ---');
const spins = d.tables.spins || [];
console.log(`Total spins: ${spins.length}`);
if (spins.length > 0) {
  console.log(`First spin:`, spins[0]);
  console.log(`Last spin:`, spins[spins.length - 1]);
}
