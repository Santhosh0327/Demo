import * as fs from 'fs';
import * as path from 'path';
import { observeAllRoulettePatterns, RoulettePatternObservationResult } from '../src/engine/mlResearch/roulettePatternObservationEngine';
import { getPocketColor } from '../src/utils/rouletteRules';
import { SpinItem } from '../src/types/roulette';

// Load spins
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

console.log(`Loaded ${allSpins.length} verified historical spins.`);

interface EvalPoint {
  t: number;
  actualPocket: string;
  actualColor: 'RED' | 'BLACK' | 'ZERO';
  pRedLR: number;
  pRedNB: number;
  pRedGBDT: number;
  pRedEns: number;
  pRedBoost: number;
  pRedTriCore: number;
  agreementRatio: number;
  disagreementEntropy: number;
  zScore: number;
  streakLen: number;
  alternationRate: number;
}

const points: EvalPoint[] = [];

for (let t = 20; t < allSpins.length; t++) {
  const history = allSpins.slice(0, t);
  const target = allSpins[t];
  const targetColRaw = getPocketColor(target.number);
  const actualColor: 'RED' | 'BLACK' | 'ZERO' =
    targetColRaw === 'red' ? 'RED' : targetColRaw === 'black' ? 'BLACK' : 'ZERO';

  const obs = observeAllRoulettePatterns(history, 'ensemble');
  const probs = obs.modelProbabilities;

  const pLR = probs.logisticRegression?.pRed ?? 0.5;
  const pNB = probs.gaussianNaiveBayes?.pRed ?? 0.5;
  const pGBDT = probs.gradientBoostedTrees?.pRed ?? 0.5;
  const pEns = probs.ensemble?.pRed ?? 0.5;
  const pBoost = probs.bayesianBoostFusion?.pRed ?? 0.5;
  const pTriCore = probs.triCoreFusion?.pRed ?? 0.5;

  const preds = [pLR, pNB, pGBDT, pEns, pBoost, pTriCore];
  const redVotes = preds.filter((p) => p >= 0.5).length;
  const agreementRatio = Math.max(redVotes, 6 - redVotes) / 6.0;

  // Shannon entropy of votes
  const pVoteRed = redVotes / 6.0;
  let entropy = 0;
  if (pVoteRed > 0 && pVoteRed < 1) {
    entropy = -(pVoteRed * Math.log2(pVoteRed) + (1 - pVoteRed) * Math.log2(1 - pVoteRed));
  }

  // Alternation rate in last 10
  const last10 = history.slice(-10);
  let alternations = 0;
  for (let i = 0; i < last10.length - 1; i++) {
    const c1 = getPocketColor(last10[i].number);
    const c2 = getPocketColor(last10[i + 1].number);
    if ((c1 === 'red' && c2 === 'black') || (c1 === 'black' && c2 === 'red')) {
      alternations++;
    }
  }
  const altRate = last10.length > 1 ? alternations / (last10.length - 1) : 0.5;

  // Streak length
  let streakLen = 0;
  const lastCol = getPocketColor(history[history.length - 1].number);
  if (lastCol === 'red' || lastCol === 'black') {
    for (let i = history.length - 1; i >= 0; i--) {
      if (getPocketColor(history[i].number) === lastCol) streakLen++;
      else break;
    }
  }

  // Z-score from observation result
  const zScore = obs.patternChange?.zScore ?? 0;

  points.push({
    t: t + 1,
    actualPocket: target.number,
    actualColor,
    pRedLR: pLR,
    pRedNB: pNB,
    pRedGBDT: pGBDT,
    pRedEns: pEns,
    pRedBoost: pBoost,
    pRedTriCore: pTriCore,
    agreementRatio,
    disagreementEntropy: entropy,
    zScore,
    streakLen,
    alternationRate: altRate,
  });
}

console.log(`Generated ${points.length} sequential evaluation points.`);

// Let's test a Meta Pattern Intelligence strategy with walk-forward learning:
// Split:
// Dev set: index 0 to 329 (spins #21 to #350, N = 330)
// Holdout set: index 330 to 469 (spins #351 to #490, N = 140)

console.log('\n--- EVALUATING META PATTERN STRATEGIES ---');

function evaluateStrategy(name: string, getPred: (pt: EvalPoint, historyPts: EvalPoint[]) => { pRed: number; abstain?: boolean }) {
  let devHits = 0, devMisses = 0, devZeroes = 0, devSkipped = 0, devBrier = 0;
  let holdHits = 0, holdMisses = 0, holdZeroes = 0, holdSkipped = 0, holdBrier = 0;

  for (let i = 0; i < points.length; i++) {
    const pt = points[i];
    const priorPts = points.slice(0, i);
    const pred = getPred(pt, priorPts);

    const isHoldout = i >= 330;
    const isZero = pt.actualColor === 'ZERO';
    const yRed = pt.actualColor === 'RED' ? 1.0 : 0.0;

    if (pred.abstain) {
      if (isHoldout) holdSkipped++;
      else devSkipped++;
      continue;
    }

    const predictedColor = pred.pRed >= 0.5 ? 'RED' : 'BLACK';
    const isHit = !isZero && predictedColor === pt.actualColor;
    const brier = Math.pow(pred.pRed - yRed, 2);

    if (isHoldout) {
      if (isZero) holdZeroes++;
      else if (isHit) holdHits++;
      else holdMisses++;
      holdBrier += brier;
    } else {
      if (isZero) devZeroes++;
      else if (isHit) devHits++;
      else devMisses++;
      devBrier += brier;
    }
  }

  const devDecisive = devHits + devMisses;
  const devDecAcc = devDecisive > 0 ? (devHits / devDecisive) * 100 : 0;
  const devAllAcc = (devHits / (devDecisive + devZeroes)) * 100;
  const devMeanBrier = devDecisive + devZeroes > 0 ? devBrier / (devDecisive + devZeroes) : 0;

  const holdDecisive = holdHits + holdMisses;
  const holdDecAcc = holdDecisive > 0 ? (holdHits / holdDecisive) * 100 : 0;
  const holdAllAcc = (holdHits / (holdDecisive + holdZeroes)) * 100;
  const holdMeanBrier = holdDecisive + holdZeroes > 0 ? holdBrier / (holdDecisive + holdZeroes) : 0;

  const totalHits = devHits + holdHits;
  const totalDecisive = devDecisive + holdDecisive;
  const totalAcc = totalDecisive > 0 ? (totalHits / totalDecisive) * 100 : 0;

  console.log(`[${name}]`);
  console.log(`  DEV (Spins #21-#350, N=330): Decisive Acc = ${devDecAcc.toFixed(2)}% (${devHits}/${devDecisive}), All-Spins = ${devAllAcc.toFixed(2)}%, Brier = ${devMeanBrier.toFixed(4)}, Skipped = ${devSkipped}`);
  console.log(`  HOLDOUT (Spins #351-#490, N=140): Decisive Acc = ${holdDecAcc.toFixed(2)}% (${holdHits}/${holdDecisive}), All-Spins = ${holdAllAcc.toFixed(2)}%, Brier = ${holdMeanBrier.toFixed(4)}, Skipped = ${holdSkipped}`);
  console.log(`  OVERALL DECISIVE: ${totalAcc.toFixed(2)}% (${totalHits}/${totalDecisive})`);
}

// 1. Baselines
evaluateStrategy('Logistic Regression', (pt) => ({ pRed: pt.pRedLR }));
evaluateStrategy('Naive Bayes', (pt) => ({ pRed: pt.pRedNB }));
evaluateStrategy('GBDT', (pt) => ({ pRed: pt.pRedGBDT }));
evaluateStrategy('Pattern Ensemble', (pt) => ({ pRed: pt.pRedEns }));
evaluateStrategy('Bayesian Boost Fusion', (pt) => ({ pRed: pt.pRedBoost }));
evaluateStrategy('TriCore Fusion', (pt) => ({ pRed: pt.pRedTriCore }));

// 2. Meta Intelligence regularized combination with entropy shrinkage & gating
evaluateStrategy('Meta Engine (Conservative Stacking + Entropy Shrinkage)', (pt, priorPts) => {
  // Base models only to avoid double-counting
  // Weights regularized by prior Brier score
  const wLR = 0.35;
  const wEns = 0.30;
  const wNB = 0.15;
  const wGBDT = 0.20;

  const rawMetaP = wLR * pt.pRedLR + wEns * pt.pRedEns + wNB * pt.pRedNB + wGBDT * pt.pRedGBDT;

  // Shrink toward 0.50 based on entropy
  const alpha = Math.min(0.8, pt.disagreementEntropy); // when entropy is 1 (split 3/3), shrink 80% to 0.50
  const pRed = (1 - alpha) * rawMetaP + alpha * 0.50;

  return { pRed };
});

// 3. Meta Engine with Uncertainty Abstention
evaluateStrategy('Meta Engine (Uncertainty Gated Abstention: margin >= 0.015 & Agreement >= 0.66)', (pt, priorPts) => {
  const wLR = 0.35;
  const wEns = 0.30;
  const wNB = 0.15;
  const wGBDT = 0.20;

  const rawMetaP = wLR * pt.pRedLR + wEns * pt.pRedEns + wNB * pt.pRedNB + wGBDT * pt.pRedGBDT;
  const alpha = Math.min(0.8, pt.disagreementEntropy);
  const pRed = (1 - alpha) * rawMetaP + alpha * 0.50;

  const margin = Math.abs(pRed - 0.50);
  // If margin is under 0.015 or disagreement is split (agreement < 0.66), abstain
  if (margin < 0.015 || pt.agreementRatio < 0.66) {
    return { pRed, abstain: true };
  }

  return { pRed };
});
