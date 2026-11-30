import * as fs from 'fs';
import { observeAllRoulettePatterns } from '../src/engine/mlResearch/roulettePatternObservationEngine';
import { computeMetaIntelligencePrediction, computeWilsonCi95 } from '../src/engine/mlResearch/metaPatternIntelligenceEngine';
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

interface Step {
  t: number;
  actualColor: 'RED' | 'BLACK' | 'ZERO';
  pLR: number;
  pNB: number;
  pGBDT: number;
  pEns: number;
  pBoost: number;
  pTriCore: number;
  pMetaCurrent: number; // what computeMetaIntelligencePrediction outputs
}

const steps: Step[] = [];

for (let t = 20; t < allSpins.length; t++) {
  const history = allSpins.slice(0, t);
  const target = allSpins[t];
  const targetColRaw = getPocketColor(target.number);
  const actualColor: 'RED' | 'BLACK' | 'ZERO' =
    targetColRaw === 'red' ? 'RED' : targetColRaw === 'black' ? 'BLACK' : 'ZERO';

  const obs = observeAllRoulettePatterns(history, 'meta_pattern_intelligence');

  steps.push({
    t: t + 1,
    actualColor,
    pLR: obs.modelProbabilities.logisticRegression?.pRed ?? 0.5,
    pNB: obs.modelProbabilities.gaussianNaiveBayes?.pRed ?? 0.5,
    pGBDT: obs.modelProbabilities.gradientBoostedTrees?.pRed ?? 0.5,
    pEns: obs.modelProbabilities.ensemble?.pRed ?? 0.5,
    pBoost: obs.modelProbabilities.bayesianBoostFusion?.pRed ?? 0.5,
    pTriCore: obs.modelProbabilities.triCoreFusion?.pRed ?? 0.5,
    pMetaCurrent: obs.metaIntelligence?.pRed ?? 0.5,
  });
}

// Holdout partition: indices 330 to 469 (spins #351 to #490, N=140)
const holdoutSteps = steps.slice(330);

interface ModelResult {
  name: string;
  hits: number;
  misses: number;
  zeroes: number;
  decisive: number;
  total: number;
  decAcc: number;
  allAcc: number;
  brier: number;
  logLoss: number;
  coverage: number;
  ci95: [number, number];
}

function evaluateModel(name: string, getP: (s: Step, i: number, all: Step[]) => number): ModelResult {
  let hits = 0;
  let misses = 0;
  let zeroes = 0;
  let brierSum = 0;
  let logLossSum = 0;

  for (let idx = 0; idx < holdoutSteps.length; idx++) {
    const s = holdoutSteps[idx];
    const globalIdx = 330 + idx;
    const pRed = getP(s, globalIdx, steps);
    const isZero = s.actualColor === 'ZERO';
    const predColor = pRed >= 0.5 ? 'RED' : 'BLACK';

    if (isZero) {
      zeroes++;
    } else {
      if (predColor === s.actualColor) hits++;
      else misses++;
    }

    const yRed = s.actualColor === 'RED' ? 1.0 : 0.0;
    brierSum += Math.pow(pRed - yRed, 2);
    const pClamped = Math.max(1e-4, Math.min(1 - 1e-4, pRed));
    logLossSum += -(yRed * Math.log(pClamped) + (1 - yRed) * Math.log(1 - pClamped));
  }

  const decisive = hits + misses;
  const total = decisive + zeroes;
  const decAcc = decisive > 0 ? Number(((hits / decisive) * 100).toFixed(2)) : 0;
  const allAcc = total > 0 ? Number(((hits / total) * 100).toFixed(2)) : 0;
  const brier = Number((brierSum / total).toFixed(4));
  const logLoss = Number((logLossSum / total).toFixed(4));
  const coverage = 100.0;
  const ci95 = computeWilsonCi95(hits, decisive);

  return {
    name,
    hits,
    misses,
    zeroes,
    decisive,
    total,
    decAcc,
    allAcc,
    brier,
    logLoss,
    coverage,
    ci95,
  };
}

console.log('=== TASK 4: ALL MODELS ON EXACT SAME HOLDOUT (Spins #351-#490, N=140, Decisive=131, Zero=9) ===\n');

const results: ModelResult[] = [
  evaluateModel('Meta Pattern (Current src code)', (s) => s.pMetaCurrent),
  evaluateModel('Meta Pattern (Scheme B from scratch)', (s, i, all) => {
    const prev = all.slice(0, i);
    const window = prev.slice(-25);
    const models = [
      { p: s.pLR, getHistP: (st: Step) => st.pLR },
      { p: s.pNB, getHistP: (st: Step) => st.pNB },
      { p: s.pGBDT, getHistP: (st: Step) => st.pGBDT },
      { p: s.pEns, getHistP: (st: Step) => st.pEns },
    ];
    let bestModel = models[0];
    let bestHits = -1;
    for (const m of models) {
      let hCount = 0;
      for (const h of window) {
        if (h.actualColor === 'ZERO') continue;
        if ((m.getHistP(h) >= 0.5 ? 'RED' : 'BLACK') === h.actualColor) hCount++;
      }
      if (hCount > bestHits) {
        bestHits = hCount;
        bestModel = m;
      }
    }
    return 0.70 * bestModel.p + 0.30 * s.pLR;
  }),
  evaluateModel('Pattern Ensemble', (s) => s.pEns),
  evaluateModel('Logistic Regression (L2)', (s) => s.pLR),
  evaluateModel('GBDT (Trees)', (s) => s.pGBDT),
  evaluateModel('TriCore Fusion', (s) => s.pTriCore),
  evaluateModel('Gaussian Naive Bayes', (s) => s.pNB),
  evaluateModel('Bayesian Boost Fusion', (s) => s.pBoost),
];

console.table(results.map(r => ({
  Model: r.name,
  'Hits/Dec': `${r.hits}/${r.decisive}`,
  'Dec Acc': `${r.decAcc}%`,
  'All Acc': `${r.allAcc}%`,
  'Zeroes': r.zeroes,
  'Brier': r.brier,
  'LogLoss': r.logLoss,
  '95% CI': `[${r.ci95[0]}%, ${r.ci95[1]}%]`
})));
