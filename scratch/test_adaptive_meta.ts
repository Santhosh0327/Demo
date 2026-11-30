import * as fs from 'fs';
import { observeAllRoulettePatterns } from '../src/engine/mlResearch/roulettePatternObservationEngine';
import { getPocketColor } from '../src/utils/rouletteRules';
import { SpinItem } from '../src/types/roulette';

const csvContent = fs.readFileSync('roulette_verified_spin_data.csv', 'utf8').trim().split('\n');
const allSpins: SpinItem[] = [];
for (let i = 1; i < csvContent.length; i++) {
  const parts = csvContent[i].split(',');
  if (parts.length >= 5) {
    allSpins.push({
      id: `spin_${parts[0].trim()}`,
      number: parts[1].trim(),
      timestamp: parseInt(parts[4].trim(), 10) || (1700000000000 + i * 60000),
      sessionId: parts[3].trim(),
    });
  }
}

interface StepData {
  t: number;
  actualColor: 'RED' | 'BLACK' | 'ZERO';
  pLR: number;
  pNB: number;
  pGBDT: number;
  pEns: number;
  pBoost: number;
  pTriCore: number;
}

const steps: StepData[] = [];
for (let t = 20; t < allSpins.length; t++) {
  const history = allSpins.slice(0, t);
  const target = allSpins[t];
  const targetColRaw = getPocketColor(target.number);
  const actualColor = targetColRaw === 'red' ? 'RED' : targetColRaw === 'black' ? 'BLACK' : 'ZERO';
  const obs = observeAllRoulettePatterns(history, 'ensemble');
  steps.push({
    t: t + 1,
    actualColor,
    pLR: obs.modelProbabilities.logisticRegression?.pRed ?? 0.5,
    pNB: obs.modelProbabilities.gaussianNaiveBayes?.pRed ?? 0.5,
    pGBDT: obs.modelProbabilities.gradientBoostedTrees?.pRed ?? 0.5,
    pEns: obs.modelProbabilities.ensemble?.pRed ?? 0.5,
    pBoost: obs.modelProbabilities.bayesianBoostFusion?.pRed ?? 0.5,
    pTriCore: obs.modelProbabilities.triCoreFusion?.pRed ?? 0.5,
  });
}

// Compare various dynamic combinations strictly causal (up to t-1)
console.log('Testing dynamic meta weighting schemes:');

function runSimulation(name: string, computeMetaP: (step: StepData, prevSteps: StepData[]) => { pRed: number; isInsuff?: boolean }) {
  let devHits = 0, devMiss = 0, devZero = 0, devInsuff = 0;
  let holdHits = 0, holdMiss = 0, holdZero = 0, holdInsuff = 0;

  for (let i = 0; i < steps.length; i++) {
    const s = steps[i];
    const prev = steps.slice(0, i);
    const { pRed, isInsuff } = computeMetaP(s, prev);

    const isHoldout = i >= 330;
    const isZero = s.actualColor === 'ZERO';
    const predColor = pRed >= 0.5 ? 'RED' : 'BLACK';
    const isHit = !isZero && predColor === s.actualColor;

    if (isHoldout) {
      if (isInsuff) holdInsuff++;
      if (isZero) holdZero++;
      else if (isHit) holdHits++;
      else holdMiss++;
    } else {
      if (isInsuff) devInsuff++;
      if (isZero) devZero++;
      else if (isHit) devHits++;
      else devMiss++;
    }
  }

  const devDec = devHits + devMiss;
  const holdDec = holdHits + holdMiss;
  const totDec = devDec + holdDec;
  const totHits = devHits + holdHits;

  console.log(`[${name}]`);
  console.log(`  DEV: ${devDec > 0 ? (devHits/devDec*100).toFixed(2) : 0}% (${devHits}/${devDec}), Insuff: ${devInsuff}`);
  console.log(`  HOLDOUT: ${holdDec > 0 ? (holdHits/holdDec*100).toFixed(2) : 0}% (${holdHits}/${holdDec}), Insuff: ${holdInsuff}`);
  console.log(`  TOTAL: ${totDec > 0 ? (totHits/totDec*100).toFixed(2) : 0}% (${totHits}/${totDec})`);
}

// Scheme A: Rolling Brier weights over last 30 spins
runSimulation('Scheme A: Rolling Brier (W=30, Base Models)', (s, prev) => {
  if (prev.length < 20) {
    return { pRed: (s.pLR + s.pEns + s.pNB + s.pGBDT) / 4, isInsuff: true };
  }
  const window = prev.slice(-30);
  const models = [
    { name: 'lr', p: s.pLR, getHistP: (st: StepData) => st.pLR },
    { name: 'nb', p: s.pNB, getHistP: (st: StepData) => st.pNB },
    { name: 'gbdt', p: s.pGBDT, getHistP: (st: StepData) => st.pGBDT },
    { name: 'ens', p: s.pEns, getHistP: (st: StepData) => st.pEns },
  ];

  let totalW = 0;
  const weights = models.map((m) => {
    let brierSum = 0;
    let count = 0;
    for (const h of window) {
      if (h.actualColor === 'ZERO') continue;
      const y = h.actualColor === 'RED' ? 1.0 : 0.0;
      brierSum += Math.pow(m.getHistP(h) - y, 2);
      count++;
    }
    const brier = count > 0 ? brierSum / count : 0.25;
    const skill = Math.max(0, 0.2500 - brier) + 0.05; // lambda = 0.05
    totalW += skill;
    return skill;
  });

  let pRed = 0;
  for (let k = 0; k < models.length; k++) {
    pRed += (weights[k] / totalW) * models[k].p;
  }

  const isInsuff = Math.abs(pRed - 0.50) < 0.015;
  return { pRed, isInsuff };
});

// Scheme B: Context-Conditioned Leader Selection (Follow leader with shrinkage)
runSimulation('Scheme B: Rolling Leader (W=25) + LogReg Regularization', (s, prev) => {
  if (prev.length < 20) {
    return { pRed: s.pLR, isInsuff: true };
  }
  const window = prev.slice(-25);
  const models = [
    { p: s.pLR, getHistP: (st: StepData) => st.pLR },
    { p: s.pNB, getHistP: (st: StepData) => st.pNB },
    { p: s.pGBDT, getHistP: (st: StepData) => st.pGBDT },
    { p: s.pEns, getHistP: (st: StepData) => st.pEns },
  ];

  let bestModel = models[0];
  let bestHits = -1;
  for (const m of models) {
    let hits = 0;
    for (const h of window) {
      if (h.actualColor === 'ZERO') continue;
      const pred = m.getHistP(h) >= 0.5 ? 'RED' : 'BLACK';
      if (pred === h.actualColor) hits++;
    }
    if (hits > bestHits) {
      bestHits = hits;
      bestModel = m;
    }
  }

  // 70% best leader, 30% conservative Logistic Regression anchor
  const pRed = 0.70 * bestModel.p + 0.30 * s.pLR;
  const isInsuff = Math.abs(pRed - 0.50) < 0.015;
  return { pRed, isInsuff };
});
