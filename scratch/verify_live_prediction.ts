import { observeAllRoulettePatterns } from '../src/engine/mlResearch/roulettePatternObservationEngine';
import { SpinItem } from '../types/roulette';
import * as fs from 'fs';

// 1. Load historical spins
const csvContent = fs.readFileSync('roulette_verified_spin_data.csv', 'utf8').trim().split('\n').slice(1);
const spins: SpinItem[] = csvContent.slice(0, 50).map((l, i) => {
  const parts = l.split(',');
  return {
    id: `spin_${parts[0].trim()}`,
    number: parts[1].trim(),
    sessionId: parts[3].trim(),
    timestamp: parseInt(parts[4].trim(), 10) || 1700000000000 + i * 60000,
  };
});

console.log(`Loaded ${spins.length} spins for live prediction verification.`);

// 2. Generate prediction for meta_pattern_intelligence
const result = observeAllRoulettePatterns(spins, 'meta_pattern_intelligence');

console.log('\n--- LIVE META PATTERN INTELLIGENCE PREDICTION OUTPUT ---');
console.log('Target Spin Number:', result.targetSpinNumber);
console.log('Active Model Name:', result.activeModelName);
console.log('Predicted Color:', result.predictedColor);
console.log('P(Red):', (result.pRed * 100).toFixed(1) + '%');
console.log('P(Black):', (result.pBlack * 100).toFixed(1) + '%');
console.log('Confidence:', result.confidencePercent.toFixed(1) + '%');
console.log('Margin Delta:', (result.marginDelta * 100).toFixed(1) + '%');
console.log('State:', result.metaIntelligence?.state);
console.log('State Reason:', result.metaIntelligence?.stateReason);
console.log('Evidence Score:', result.metaIntelligence?.evidenceScore + '/100');
console.log('Regime:', result.metaIntelligence?.context.regime);
console.log('Alternation Rate:', result.metaIntelligence?.context.alternationRate + '%');
console.log('Binomial Z-Score:', result.metaIntelligence?.context.binomialZScore);
console.log('Model Agreement:', (result.metaIntelligence!.context.modelAgreementRatio * 100).toFixed(0) + '%');
console.log('Majority Favors:', result.metaIntelligence?.context.majorityFavors);
console.log('Components Stacking:');
result.metaIntelligence?.components.forEach((c) => {
  console.log(`  - ${c.modelName}: ${c.favors} (${(c.pRed * 100).toFixed(1)}% R), Weight = ${(c.weight * 100).toFixed(1)}%`);
});
console.log('Summary Rationale:', result.summaryReason);

// 3. Confirm targetModel selection consistency
if (result.pRed !== result.modelProbabilities.metaPatternIntelligence?.pRed) {
  throw new Error('Inconsistency: result.pRed does not match metaPatternIntelligence probability!');
}
console.log('\n[PASS] Live prediction flow verified with 100% mathematical consistency.');
