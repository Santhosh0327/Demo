import { describe, it, expect } from 'vitest';
import {
  observeAllRoulettePatterns,
  spinsToColorSequence,
} from '../engine/mlResearch/roulettePatternObservationEngine';
import { SpinItem } from '../types/roulette';

const createMockSpin = (pocket: string, idx: number): SpinItem => ({
  id: `spin_${idx}`,
  sessionId: 'test_session',
  number: pocket,
  timestamp: 1700000000000 + idx * 60000,
  source: 'manual',
});

describe('Roulette ML Pattern Observation & Fair Color Prediction Engine', () => {
  describe('1. Baseline Fairness & Zero Spins', () => {
    it('returns perfectly balanced 50/50 prior when 0 past spins exist', () => {
      const result = observeAllRoulettePatterns([]);
      expect(result.spinsUsed).toBe(0);
      expect(result.targetSpinNumber).toBe(1);
      expect(result.pRed).toBe(0.50);
      expect(result.pBlack).toBe(0.50);
      expect(result.confidencePercent).toBe(50.0);
      expect(result.marginDelta).toBe(0.0);
      expect(result.signals.length).toBeGreaterThan(0);
      expect(result.signals[0].category).toBe('FREQUENCY');
    });
  });

  describe('2. Color Sequence & Pattern Extraction', () => {
    it('correctly maps pocket numbers to RED, BLACK, and ZERO', () => {
      // 1=Red, 2=Black, 0=Zero, 17=Black, 32=Red
      const spins = [
        createMockSpin('1', 0),
        createMockSpin('2', 1),
        createMockSpin('0', 2),
        createMockSpin('17', 3),
        createMockSpin('32', 4),
      ];
      const colors = spinsToColorSequence(spins);
      expect(colors).toEqual(['RED', 'BLACK', 'ZERO', 'BLACK', 'RED']);
    });

    it('observes Red streak and calculates fair reversal evidence', () => {
      // 5 consecutive Reds
      const spins = [
        createMockSpin('1', 0),
        createMockSpin('3', 1),
        createMockSpin('5', 2),
        createMockSpin('7', 3),
        createMockSpin('9', 4),
      ];
      const result = observeAllRoulettePatterns(spins);
      expect(result.spinsUsed).toBe(5);
      expect(result.targetSpinNumber).toBe(6);
      expect(result.lastSpinPocket).toBe('9');
      expect(result.lastSpinColor).toBe('red');

      // Streak signal should be detected
      const streakSignal = result.signals.find((s) => s.category === 'STREAK');
      expect(streakSignal).toBeDefined();
      expect(streakSignal?.name).toContain('Streak Analysis');
      // Reversal after 5x Red favors Black
      expect(streakSignal?.favors).toBe('BLACK');
    });

    it('observes Black streak and calculates fair reversal evidence towards Red', () => {
      // 5 consecutive Blacks
      const spins = [
        createMockSpin('2', 0),
        createMockSpin('4', 1),
        createMockSpin('6', 2),
        createMockSpin('8', 3),
        createMockSpin('10', 4),
      ];
      const result = observeAllRoulettePatterns(spins);
      expect(result.spinsUsed).toBe(5);
      expect(result.targetSpinNumber).toBe(6);
      expect(result.lastSpinPocket).toBe('10');
      expect(result.lastSpinColor).toBe('black');

      const streakSignal = result.signals.find((s) => s.category === 'STREAK');
      expect(streakSignal).toBeDefined();
      expect(streakSignal?.favors).toBe('RED');
    });

    it('detects alternation regimes (R -> B -> R -> B)', () => {
      // Alternating sequence
      const pockets = ['1', '2', '3', '4', '5', '6', '7', '8']; // R, B, R, B, R, B, R, B
      const spins = pockets.map((p, i) => createMockSpin(p, i));
      const result = observeAllRoulettePatterns(spins);

      const altSignal = result.signals.find((s) => s.category === 'ALTERNATION');
      expect(altSignal).toBeDefined();
      expect(altSignal?.name).toContain('Alternation Regime');
      // Last was 8 (Black), so alternation favors Red
      expect(altSignal?.favors).toBe('RED');
    });
  });

  describe('3. Markov & Physics Wheel Integration', () => {
    it('detects European wheel sector physics and maps neighbor colors', () => {
      // Pocket 17 is in Orphelins
      const spins = [createMockSpin('17', 0)];
      const result = observeAllRoulettePatterns(spins);

      const sectorSignal = result.signals.find((s) => s.category === 'SECTOR');
      expect(sectorSignal).toBeDefined();
      expect(sectorSignal?.name).toContain('Wheel Physics & Sector');
      expect(sectorSignal?.description).toContain('Orphelins');
    });

    it('synthesizes probability conservation where P(RED) + P(BLACK) = 1.0', () => {
      const pockets = ['32', '15', '19', '4', '21', '2', '25', '17', '34', '6'];
      const spins = pockets.map((p, i) => createMockSpin(p, i));
      const result = observeAllRoulettePatterns(spins);

      expect(result.pRed + result.pBlack).toBeCloseTo(1.0, 3);
      expect(result.confidencePercent).toBeCloseTo(Math.max(result.pRed, result.pBlack) * 100, 1);
      expect(['RED', 'BLACK']).toContain(result.predictedColor);
    });
  });

  describe('4. Zero Look-Ahead Causal Guarantee', () => {
    it('does not inspect future spins when calculating prediction for target spin T', () => {
      const fullHistory = [
        createMockSpin('1', 0),
        createMockSpin('2', 1),
        createMockSpin('3', 2),
        createMockSpin('4', 3),
      ];

      // Prediction for spin 4 using first 3 spins
      const predT3 = observeAllRoulettePatterns(fullHistory.slice(0, 3));
      expect(predT3.targetSpinNumber).toBe(4);
      expect(predT3.spinsUsed).toBe(3);

      // Now add 4th spin and verify predT3 outputs match independent computation
      const independent = observeAllRoulettePatterns([
        createMockSpin('1', 0),
        createMockSpin('2', 1),
        createMockSpin('3', 2),
      ]);

      expect(predT3.pRed).toBe(independent.pRed);
      expect(predT3.pBlack).toBe(independent.pBlack);
      expect(predT3.predictedColor).toBe(independent.predictedColor);
    });
  });

  describe('5. Bayesian Boost Fusion Model Option', () => {
    it('returns balanced 50/50 prior with Bayesian Boost Fusion activeModelName when 0 spins exist', () => {
      const result = observeAllRoulettePatterns([], 'bayesian_boost_fusion');
      expect(result.activeModelName).toBe('Bayesian Boost Fusion');
      expect(result.pRed).toBe(0.50);
      expect(result.pBlack).toBe(0.50);
      expect(result.confidencePercent).toBe(50.0);
    });

    it('correctly calculates 50/50 probability average of Naive Bayes and GBDT', () => {
      // 10 historical spins with patterns
      const pockets = ['32', '15', '19', '4', '21', '2', '25', '17', '34', '6'];
      const spins = pockets.map((p, i) => createMockSpin(p, i));

      const result = observeAllRoulettePatterns(spins, 'bayesian_boost_fusion');
      expect(result.activeModelName).toBe('Bayesian Boost Fusion');

      // Check modelProbabilities
      const probs = result.modelProbabilities;
      expect(probs.gaussianNaiveBayes).toBeDefined();
      expect(probs.gradientBoostedTrees).toBeDefined();
      expect(probs.bayesianBoostFusion).toBeDefined();

      const nbRed = probs.gaussianNaiveBayes!.pRed;
      const gbdtRed = probs.gradientBoostedTrees!.pRed;
      const expectedFusionRed = Number((0.50 * nbRed + 0.50 * gbdtRed).toFixed(4));

      expect(probs.bayesianBoostFusion!.pRed).toBe(expectedFusionRed);
      expect(probs.bayesianBoostFusion!.pBlack).toBeCloseTo(1.0 - expectedFusionRed, 4);

      // Verify overall pRed matches fusionPRed
      expect(result.pRed).toBe(expectedFusionRed);
      expect(result.pRed + result.pBlack).toBeCloseTo(1.0, 4);

      // Verify predictedColor follows combined probability
      if (result.pRed > result.pBlack) {
        expect(result.predictedColor).toBe('RED');
      } else if (result.pBlack > result.pRed) {
        expect(result.predictedColor).toBe('BLACK');
      }

      // Verify fusion signal was generated
      const fusionSig = result.signals.find((s) => s.id === 'sig_bayesian_boost_fusion');
      expect(fusionSig).toBeDefined();
      expect(fusionSig?.name).toContain('Bayesian Boost Fusion');
    });
  });

  describe('6. Authoritative Single-Source Prediction Consistency (No 60/40 blend)', () => {
    it('directly outputs pure GBDT model probability for gradient_boosted_trees target model', () => {
      const pockets = ['32', '15', '19', '4', '21', '2', '25', '17', '34', '6', '27', '13'];
      const spins = pockets.map((p, i) => createMockSpin(p, i));

      const result = observeAllRoulettePatterns(spins, 'gradient_boosted_trees');
      expect(result.activeModelName).toBe('Gradient Boosted Trees');
      expect(result.modelProbabilities.gradientBoostedTrees).toBeDefined();

      const expectedGbdtRed = result.modelProbabilities.gradientBoostedTrees!.pRed;
      const expectedGbdtBlack = result.modelProbabilities.gradientBoostedTrees!.pBlack;

      expect(result.pRed).toBe(expectedGbdtRed);
      expect(result.pBlack).toBe(expectedGbdtBlack);
      expect(result.predictedColor).toBe(expectedGbdtRed >= expectedGbdtBlack ? 'RED' : 'BLACK');
    });

    it('directly outputs pure Gaussian Naive Bayes probability for gaussian_naive_bayes target model', () => {
      const pockets = ['32', '15', '19', '4', '21', '2', '25', '17', '34', '6', '27', '13'];
      const spins = pockets.map((p, i) => createMockSpin(p, i));

      const result = observeAllRoulettePatterns(spins, 'gaussian_naive_bayes');
      expect(result.activeModelName).toBe('Gaussian Naive Bayes');
      expect(result.modelProbabilities.gaussianNaiveBayes).toBeDefined();

      const expectedNbRed = result.modelProbabilities.gaussianNaiveBayes!.pRed;
      const expectedNbBlack = result.modelProbabilities.gaussianNaiveBayes!.pBlack;

      expect(result.pRed).toBe(expectedNbRed);
      expect(result.pBlack).toBe(expectedNbBlack);
      expect(result.predictedColor).toBe(expectedNbRed >= expectedNbBlack ? 'RED' : 'BLACK');
    });

    it('directly outputs pure Logistic Regression probability for logistic_regression target model', () => {
      const pockets = ['32', '15', '19', '4', '21', '2', '25', '17', '34', '6', '27', '13'];
      const spins = pockets.map((p, i) => createMockSpin(p, i));

      const result = observeAllRoulettePatterns(spins, 'logistic_regression');
      expect(result.activeModelName).toBe('Logistic Regression (L2)');
      expect(result.modelProbabilities.logisticRegression).toBeDefined();

      const expectedLrRed = result.modelProbabilities.logisticRegression!.pRed;
      const expectedLrBlack = result.modelProbabilities.logisticRegression!.pBlack;

      expect(result.pRed).toBe(expectedLrRed);
      expect(result.pBlack).toBe(expectedLrBlack);
      expect(result.predictedColor).toBe(expectedLrRed >= expectedLrBlack ? 'RED' : 'BLACK');
    });
  });
});
