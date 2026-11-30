/**
 * theoryUnion.ts
 *
 * Computes family-normalized aggregation and deduplicated union from the 13 analytical methods.
 * Groups methods into 4 Method Families:
 *   - CORE (Frequency, Recency, Transition, Wheel Neighbour, Opposite, Sector, Bayesian)
 *   - TREND (Hot/Cold Trend, Rolling Window Shift, EWMA Time-Decay)
 *   - PHYSICAL (Wheel Distance Jump, Sector Transition Matrix)
 *   - CONDITIONAL (Markov Conditional)
 *
 * Excludes Ensemble from voting as a 14th theory (Part 7 of specification).
 * Does NOT interpret theory agreement as a calibrated winning probability.
 */

import { CandidateMethodId, CandidateSnapshotRecord } from './candidateEngineLab';
import { isValidRouletteNumber } from './casinoScores';
import { WheelType } from '../types/roulette';
import { getAllWheelNumbers, getPocketNumericValue } from './rouletteRules';
import { normalizePocket } from './candidateDiff';

// ─── Method Families ──────────────────────────────────────────────────────────

export type MethodFamilyId = 'core' | 'trend' | 'physical' | 'conditional';

export interface MethodFamilyDef {
  id: MethodFamilyId;
  name: string;
  shortName: string;
  description: string;
  methods: CandidateMethodId[];
}

export const METHOD_FAMILIES: Record<MethodFamilyId, MethodFamilyDef> = {
  core: {
    id: 'core',
    name: 'Core Number Analysis',
    shortName: 'Core',
    description: 'Direct pocket occurrence frequency, recency gaps, 1st-order transitions, wheel geometry & Bayesian smoothing.',
    methods: ['frequency', 'recency', 'transition', 'wheel_neighbour', 'opposite_pocket', 'sector', 'bayesian'],
  },
  trend: {
    id: 'trend',
    name: 'Trend Analysis',
    shortName: 'Trend',
    description: 'Hot/Cold acceleration, rolling window distribution shifts, and exponentially weighted time-decay.',
    methods: ['hot_cold', 'rolling_window', 'ewma'],
  },
  physical: {
    id: 'physical',
    name: 'Physical Wheel Analysis',
    shortName: 'Physical',
    description: 'Circular pocket jump distances and sector-to-sector physical track transition dynamics.',
    methods: ['wheel_distance', 'sector_transition'],
  },
  conditional: {
    id: 'conditional',
    name: 'Conditional Analysis',
    shortName: 'Conditional',
    description: 'Higher-order conditional state transitions across numbers, sectors, dozens, and colors.',
    methods: ['markov'],
  },
};

// ─── 13 Analytical Method Constants ───────────────────────────────────────────

export const ANALYTICAL_METHOD_ORDER: CandidateMethodId[] = [
  // CORE (7)
  'frequency',
  'recency',
  'transition',
  'wheel_neighbour',
  'opposite_pocket',
  'sector',
  'bayesian',
  // TREND (3)
  'hot_cold',
  'rolling_window',
  'ewma',
  // PHYSICAL (2)
  'wheel_distance',
  'sector_transition',
  // CONDITIONAL (1)
  'markov',
];

export const METHOD_ORDER: CandidateMethodId[] = ANALYTICAL_METHOD_ORDER;

export const METHOD_LABELS: Record<
  CandidateMethodId,
  { shortName: string; fullName: string; description: string; family: MethodFamilyId }
> = {
  frequency: {
    shortName: 'Freq',
    fullName: 'Frequency-Based',
    description: 'Top 18 pockets by historical occurrence count in the active window.',
    family: 'core',
  },
  recency: {
    shortName: 'Rec',
    fullName: 'Recency-Based',
    description: '18 most recently appearing pockets in chronological history.',
    family: 'core',
  },
  transition: {
    shortName: 'Trans',
    fullName: 'Transition (Markov)',
    description: '18 pockets with highest 1st-order transition count following the last result.',
    family: 'core',
  },
  wheel_neighbour: {
    shortName: 'Nbr',
    fullName: 'Wheel-Neighbour',
    description: '18 physical pockets adjacent to the last winning pocket on the wheel track.',
    family: 'core',
  },
  opposite_pocket: {
    shortName: 'Opp',
    fullName: 'Opposite-Pocket',
    description: '18 pockets centered around the diametrically opposite wheel pocket.',
    family: 'core',
  },
  sector: {
    shortName: 'Sec',
    fullName: 'Sector (Voisins / Quadrant)',
    description: '18 pockets from the top-hit wheel sector (EU: Voisins du Zéro; US: quadrant).',
    family: 'core',
  },
  bayesian: {
    shortName: 'Bayes',
    fullName: 'Bayesian Smoothed',
    description: '18 pockets by Laplace-smoothed Dirichlet posterior probability.',
    family: 'core',
  },
  hot_cold: {
    shortName: 'Hot/Cold',
    fullName: 'Hot / Cold Trend',
    description: 'Multi-window rate acceleration (Last 10/20/50) classifying Hot, Warming, Cooling & Cold pockets.',
    family: 'trend',
  },
  rolling_window: {
    shortName: 'RollWin',
    fullName: 'Rolling Window Shift',
    description: 'Identifies rising, falling & stable pocket representation across sliding observation windows.',
    family: 'trend',
  },
  ewma: {
    shortName: 'EWMA',
    fullName: 'EWMA Time-Decay',
    description: 'Exponential time-decay weighting higher recency over older historical spins.',
    family: 'trend',
  },
  wheel_distance: {
    shortName: 'Dist',
    fullName: 'Wheel-Distance Jump',
    description: 'Circular physical distance jump distribution between consecutive wheel outcomes.',
    family: 'physical',
  },
  sector_transition: {
    shortName: 'SecTrans',
    fullName: 'Sector Transition Matrix',
    description: 'Markov sector-to-sector physical transition probabilities following last spin.',
    family: 'physical',
  },
  markov: {
    shortName: 'Markov',
    fullName: 'Markov Conditional',
    description: 'Higher-order conditional state transitions (number, sector, dozen, color context).',
    family: 'conditional',
  },
  weighted_ensemble: {
    shortName: 'Ens',
    fullName: 'Family-Normalized Ensemble',
    description: 'Consolidated aggregation engine across all 4 method families.',
    family: 'core',
  },
};

// ─── Types ────────────────────────────────────────────────────────────────────

export interface TheoryContribution {
  methodId: CandidateMethodId;
  /** 1-based rank within this method's output (1 = first pick) */
  rankInMethod: number;
}

export interface UnionPocketEntry {
  /** Single valid roulette pocket string */
  number: string;
  /** How many applicable (sufficient-data) analytical methods included this pocket */
  agreementCount: number;
  /** Normalized family-adjusted score */
  familyAdjustedScore: number;
  /** Breakdown of normalized scores per family */
  familyScores: Record<MethodFamilyId, number>;
  /** Which theories included it (and at what rank) */
  theories: TheoryContribution[];
}

export interface TheoryUnionResult {
  /** All unique pockets suggested by at least one applicable theory, sorted by familyAdjustedScore desc, agreementCount desc, then numeric asc */
  allUnionPockets: UnionPocketEntry[];
  /** Number of analytical methods that produced valid (sufficient-data) outputs */
  applicableTheoryCount: number;
  /** IDs of theories that produced valid outputs */
  applicableTheoryIds: CandidateMethodId[];
  /** IDs of theories that were unavailable (insufficient history) */
  unavailableTheoryIds: CandidateMethodId[];
  /** History cutoff used (from snapshots) */
  historyCutoff: number;
  /** Timestamp of computation */
  timestamp: number;
}

// ─── Core computation ─────────────────────────────────────────────────────────

/**
 * Builds family-normalized aggregation and deduplicated theory-union from all method snapshots.
 */
export function buildTheoryUnion(
  allMethods: Record<CandidateMethodId, CandidateSnapshotRecord>,
  wheelType: WheelType
): TheoryUnionResult {
  const applicableTheoryIds: CandidateMethodId[] = [];
  const unavailableTheoryIds: CandidateMethodId[] = [];

  // Determine which analytical methods produced valid outputs (excluding ensemble)
  for (const methodId of ANALYTICAL_METHOD_ORDER) {
    const snap = allMethods[methodId];
    if (snap && snap.isSufficientData && snap.selectedNumbers.length > 0) {
      const allValid = snap.selectedNumbers.every((n) => isValidRouletteNumber(n, wheelType));
      if (allValid) {
        applicableTheoryIds.push(methodId);
      } else {
        unavailableTheoryIds.push(methodId);
      }
    } else {
      unavailableTheoryIds.push(methodId);
    }
  }

  // Count applicable methods per family
  const familyApplicableCount: Record<MethodFamilyId, number> = {
    core: 0,
    trend: 0,
    physical: 0,
    conditional: 0,
  };

  applicableTheoryIds.forEach((methodId) => {
    const family = METHOD_LABELS[methodId]?.family || 'core';
    familyApplicableCount[family]++;
  });

  // Build union map: pocket → UnionPocketEntry
  const unionMap = new Map<string, UnionPocketEntry>();

  for (const methodId of applicableTheoryIds) {
    const snap = allMethods[methodId];
    const family = METHOD_LABELS[methodId]?.family || 'core';

    snap.selectedNumbers.forEach((pocket, idx) => {
      if (!isValidRouletteNumber(pocket, wheelType)) return;

      if (!unionMap.has(pocket)) {
        unionMap.set(pocket, {
          number: pocket,
          agreementCount: 0,
          familyAdjustedScore: 0,
          familyScores: { core: 0, trend: 0, physical: 0, conditional: 0 },
          theories: [],
        });
      }

      const entry = unionMap.get(pocket)!;
      entry.agreementCount += 1;
      entry.theories.push({
        methodId,
        rankInMethod: idx + 1,
      });

      // Score contribution: rank 1 = 1.0, rank 18 = 1/18
      const rankScore = (19 - (idx + 1)) / 18;
      entry.familyScores[family] += rankScore;
    });
  }

  // Normalize family scores and compute overall familyAdjustedScore
  const activeFamilyCount = Object.values(familyApplicableCount).filter((c) => c > 0).length || 1;

  unionMap.forEach((entry) => {
    let sumFamilyScores = 0;
    (Object.keys(METHOD_FAMILIES) as MethodFamilyId[]).forEach((fam) => {
      const count = familyApplicableCount[fam];
      if (count > 0) {
        entry.familyScores[fam] = entry.familyScores[fam] / count;
      } else {
        entry.familyScores[fam] = 0;
      }
      sumFamilyScores += entry.familyScores[fam];
    });
    entry.familyAdjustedScore = sumFamilyScores / activeFamilyCount;
  });

  // Convert to sorted array: familyAdjustedScore desc, agreementCount desc, numeric asc
  const allUnionPockets = Array.from(unionMap.values()).sort((a, b) => {
    const diffScore = b.familyAdjustedScore - a.familyAdjustedScore;
    if (Math.abs(diffScore) > 1e-6) return diffScore;

    if (b.agreementCount !== a.agreementCount) return b.agreementCount - a.agreementCount;

    const aNum = a.number === '00' ? -0.5 : parseInt(a.number, 10);
    const bNum = b.number === '00' ? -0.5 : parseInt(b.number, 10);
    return aNum - bNum;
  });

  const firstSnap = applicableTheoryIds.length > 0 ? allMethods[applicableTheoryIds[0]] : null;

  return {
    allUnionPockets,
    applicableTheoryCount: applicableTheoryIds.length,
    applicableTheoryIds,
    unavailableTheoryIds,
    historyCutoff: firstSnap?.historyCutoff ?? 0,
    timestamp: Date.now(),
  };
}

// ─── Filter helpers ───────────────────────────────────────────────────────────

export type FilterLevel = 'all' | 'min2' | 'min4' | 'all_applicable';

export function applyUnionFilter(
  pockets: UnionPocketEntry[],
  filter: FilterLevel,
  applicableTheoryCount: number
): UnionPocketEntry[] {
  switch (filter) {
    case 'all':
      return pockets;
    case 'min2':
      return pockets.filter((p) => p.agreementCount >= 2);
    case 'min4':
      return pockets.filter((p) => p.agreementCount >= 4);
    case 'all_applicable':
      return applicableTheoryCount > 0
        ? pockets.filter((p) => p.agreementCount >= applicableTheoryCount)
        : [];
    default:
      return pockets;
  }
}

/**
 * Returns the Top-N pockets by family-adjusted score & agreement count.
 */
export function getTopNByAgreement(
  pockets: UnionPocketEntry[],
  n: number = 18
): UnionPocketEntry[] {
  return pockets.slice(0, n);
}

/**
 * Extracts target number arrays for all candidate filter options from union result.
 */
export function extractFilterNumbers(
  allUnionPockets: UnionPocketEntry[],
  applicableTheoryCount: number,
  wheelType: WheelType = 'European'
) {
  const top18 = getTopNByAgreement(allUnionPockets, 18).map((p) => p.number);
  const likelyMiss18 = getLikelyMissPockets(allUnionPockets, top18, wheelType, 18).map((p) => p.number);
  return {
    all: allUnionPockets.map((p) => p.number),
    min2: applyUnionFilter(allUnionPockets, 'min2', applicableTheoryCount).map((p) => p.number),
    min4: applyUnionFilter(allUnionPockets, 'min4', applicableTheoryCount).map((p) => p.number),
    all_applicable: applyUnionFilter(allUnionPockets, 'all_applicable', applicableTheoryCount).map((p) => p.number),
    top18,
    likelyMiss18,
  };
}

/**
 * Computes the N likely miss / excluded pockets that do not overlap with the top predicted set.
 * Selects pockets with lowest theory agreement from the wheel.
 */
export function getLikelyMissPockets(
  allUnionPockets: UnionPocketEntry[],
  predictedTopNumbers: string[],
  wheelType: WheelType = 'European',
  count: number = 18
): { number: string; agreementCount: number; theories: { methodId: CandidateMethodId; rankInMethod: number }[] }[] {
  const topSet = new Set(predictedTopNumbers.map(normalizePocket));
  const allWheelNumbers = getAllWheelNumbers(wheelType);
  const excluded = allWheelNumbers.filter((num) => !topSet.has(normalizePocket(num)));

  const mapped = excluded.map((num) => {
    const found = allUnionPockets.find((p) => normalizePocket(p.number) === normalizePocket(num));
    return {
      number: num,
      agreementCount: found ? found.agreementCount : 0,
      theories: found ? found.theories : [],
    };
  });

  // Sort by lowest agreement count first (least supported = highest miss likelihood)
  mapped.sort((a, b) => {
    if (a.agreementCount !== b.agreementCount) {
      return a.agreementCount - b.agreementCount;
    }
    return getPocketNumericValue(a.number) - getPocketNumericValue(b.number);
  });

  const chosen = mapped.slice(0, count);
  return chosen.sort((a, b) => getPocketNumericValue(a.number) - getPocketNumericValue(b.number));
}
