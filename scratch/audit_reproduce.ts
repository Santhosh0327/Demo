import * as fs from 'fs';
import { observeAllRoulettePatterns } from '../src/engine/mlResearch/roulettePatternObservationEngine';
import { computeMetaIntelligencePrediction, computeMetaValidationMetrics } from '../src/engine/mlResearch/metaPatternIntelligenceEngine';
import { getPocketColor } from '../src/utils/rouletteRules';
import { SpinItem } from '../src/types/roulette';

const csvContent = fs.readFileSync('roulette_verified_spin_data.csv', 'utf8').trim().split('\n');
const allSpins: SpinItem[] = [];
for (let i = 1; i < csvContent.length; i++) {
  const parts = csvContent[i].split(',');
  if (parts.length >= 5) {
    allSpins.push({
      id: 'spin_' + parts[0].trim(),
      number: parts[1].trim(),
      timestamp: parseInt(parts[4].trim(), 10) || (1700000000000 + i * 60000),
      sessionId: parts[3].trim(),
    });
  }
}

console.log(`Loaded ${allSpins.length} verified historical spins.`);

interface StepRecord {
  t: number; // 21 to 490
  actualPocket: string;
  actualColor: 'RED' | 'BLACK' | 'ZERO';
  displayPredictedColor: 'RED' | 'BLACK';
  predictedColor: 'RED' | 'BLACK' | 'NO_SIGNAL';
  pRed: number;
  pBlack: number;
  isActionable: boolean;
  state: string;
  evidenceScore: number;
  // Base models
  pLR: number;
  pNB: number;
  pGBDT: number;
  pEns: number;
  pBoost: number;
  pTriCore: number;
}

const records: StepRecord[] = [];

for (let t = 20; t < allSpins.length; t++) {
  const history = allSpins.slice(0, t);
  const target = allSpins[t];
  const targetColRaw = getPocketColor(target.number);
  const actualColor: 'RED' | 'BLACK' | 'ZERO' =
    targetColRaw === 'red' ? 'RED' : targetColRaw === 'black' ? 'BLACK' : 'ZERO';

  const obs = observeAllRoulettePatterns(history, 'meta_pattern_intelligence');
  const meta = obs.metaIntelligence!;

  records.push({
    t: t + 1,
    actualPocket: target.number,
    actualColor,
    displayPredictedColor: meta.displayPredictedColor,
    predictedColor: meta.predictedColor,
    pRed: meta.pRed,
    pBlack: meta.pBlack,
    isActionable: meta.isActionable,
    state: meta.state,
    evidenceScore: meta.evidenceScore,
    pLR: obs.modelProbabilities.logisticRegression?.pRed ?? 0.5,
    pNB: obs.modelProbabilities.gaussianNaiveBayes?.pRed ?? 0.5,
    pGBDT: obs.modelProbabilities.gradientBoostedTrees?.pRed ?? 0.5,
    pEns: obs.modelProbabilities.ensemble?.pRed ?? 0.5,
    pBoost: obs.modelProbabilities.bayesianBoostFusion?.pRed ?? 0.5,
    pTriCore: obs.modelProbabilities.triCoreFusion?.pRed ?? 0.5,
  });
}

console.log(`Generated ${records.length} walk-forward evaluation records (spins #21 to #${allSpins.length}).`);

// Split at index 330:
// dev: index 0 to 329 -> spins #21 to #350 (count = 330)
// holdout: index 330 to 469 -> spins #351 to #490 (count = 140)

const devRecords = records.slice(0, 330);
const holdoutRecords = records.slice(330);

console.log('\n======================================================');
console.log('1. VERIFYING PARTITIONS & ZERO COUNTS');
console.log('======================================================');
const countZeros = (recs: StepRecord[]) => recs.filter(r => r.actualColor === 'ZERO').length;
const countDecisive = (recs: StepRecord[]) => recs.filter(r => r.actualColor !== 'ZERO').length;

console.log(`Development Partition: Total = ${devRecords.length}, Decisive = ${countDecisive(devRecords)}, Zeroes = ${countZeros(devRecords)}`);
console.log(`Holdout Partition:     Total = ${holdoutRecords.length}, Decisive = ${countDecisive(holdoutRecords)}, Zeroes = ${countZeros(holdoutRecords)}`);
console.log(`Combined:              Total = ${records.length}, Decisive = ${countDecisive(records)}, Zeroes = ${countZeros(records)}`);

console.log('\n======================================================');
console.log('2. EVALUATING CURRENT PRODUCTION CODE: computeMetaIntelligencePrediction');
console.log('======================================================');

function evalSet(name: string, recs: StepRecord[], useStrictActionable = false) {
  let hits = 0;
  let misses = 0;
  let zeroes = 0;
  let skipped = 0;
  let brierSum = 0;
  let logLossSum = 0;

  for (const r of recs) {
    if (r.actualColor === 'ZERO') {
      zeroes++;
      continue;
    }
    if (useStrictActionable && !r.isActionable) {
      skipped++;
      continue;
    }
    const pred = useStrictActionable ? r.predictedColor : r.displayPredictedColor;
    if (pred === 'NO_SIGNAL') {
      skipped++;
      continue;
    }
    if (pred === r.actualColor) {
      hits++;
    } else {
      misses++;
    }
    const y = r.actualColor === 'RED' ? 1.0 : 0.0;
    brierSum += Math.pow(r.pRed - y, 2);
    const pClamped = Math.max(1e-4, Math.min(1 - 1e-4, r.pRed));
    logLossSum += -(y * Math.log(pClamped) + (1 - y) * Math.log(1 - pClamped));
  }

  const decisive = hits + misses;
  const total = decisive + zeroes + skipped;
  const decAcc = decisive > 0 ? (hits / decisive) * 100 : 0;
  const allAcc = total > 0 ? (hits / total) * 100 : 0;
  const meanBrier = decisive > 0 ? brierSum / decisive : 0.25;
  const meanLogLoss = decisive > 0 ? logLossSum / decisive : 0.6931;

  console.log(`[${name}]`);
  console.log(`  Decisive Accuracy: ${decAcc.toFixed(2)}% (${hits}/${decisive})`);
  console.log(`  All-Spins Accuracy: ${allAcc.toFixed(2)}% (${hits}/${total})`);
  console.log(`  Zeroes: ${zeroes}, Skipped/Abstained: ${skipped}`);
  console.log(`  Mean Brier: ${meanBrier.toFixed(4)}, Mean LogLoss: ${meanLogLoss.toFixed(4)}`);
  return { hits, misses, decisive, decAcc, zeroes, skipped, meanBrier, meanLogLoss };
}

console.log('\n--- (A) Unforced/Display Prediction (100% decisive coverage) ---');
evalSet('Dev (Spins #21-#350)', devRecords, false);
evalSet('Holdout (Spins #351-#490)', holdoutRecords, false);
evalSet('Combined (#21-#490)', records, false);

console.log('\n--- (B) Strict Actionable Only (with uncertainty gating) ---');
evalSet('Dev (Spins #21-#350) [Gated]', devRecords, true);
evalSet('Holdout (Spins #351-#490) [Gated]', holdoutRecords, true);
evalSet('Combined (#21-#490) [Gated]', records, true);
