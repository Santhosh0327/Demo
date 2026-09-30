import {
  BetPlanMode,
  BetPlanSnapshot,
  CandidateSnapshotRecord,
  ColorLegSnapshot,
  ColumnLegSnapshot,
  ComponentPnlBreakdown,
  DozenLegSnapshot,
  EvaluationTargetFilter,
  LedgerEntry,
  NumberLegSnapshot,
  PayoutFormat,
  PnlConfig,
  PnlEvaluationRecord,
  PnlSnapshotData,
  PnlSummaryStats,
  SpinItem,
  WheelType,
} from '../types/roulette';
import { CategorySnapshotData, ColumnId, DozenId } from './combinedCategoryEngine';
import { getColumn, getDozen, getPocketColor } from './rouletteRules';
import { getNumbersForFilter } from './candidateTracker';

export const CURRENCY_SYMBOLS: Record<string, string> = {
  INR: '₹',
  USD: '$',
  EUR: '€',
  GBP: '£',
  CAD: 'C$',
  AUD: 'A$',
};

export const DEFAULT_PNL_CONFIG: PnlConfig = {
  pnlMode: 'NUMBERS_ONLY',
  gameName: 'European Roulette',
  currency: 'INR',
  startingBankroll: 10000,
  rulePreset: 'STANDARD_ROULETTE',
  pnlTrackingEnabled: true,
  isConfigured: true,

  numberLeg: {
    enabled: true,
    source: 'follow_current',
    stakePerNumber: 10,
    payoutValue: 35,
    payoutFormat: 'net_winnings',
  },
  dozenLeg: {
    enabled: true,
    selection: 'both',
    stakePerDozen: 50,
    payoutValue: 2,
    payoutFormat: 'net_winnings',
  },
  columnLeg: {
    enabled: true,
    selection: 'both',
    stakePerColumn: 50,
    payoutValue: 2,
    payoutFormat: 'net_winnings',
  },
  colorLeg: {
    enabled: true,
    colorStake: 100,
    payoutValue: 1,
    payoutFormat: 'net_winnings',
  },

  // Legacy fields
  payoutFormat: 'net_winnings',
  payoutValue: 35,
  stakePerNumber: 10,
  selectedCoverage: 'top18',
};

export const UNCONFIGURED_PNL_CONFIG: PnlConfig = {
  ...DEFAULT_PNL_CONFIG,
  pnlTrackingEnabled: false,
  isConfigured: false,
};

/**
 * Checks if a P&L configuration has been explicitly filled out and saved with valid numbers.
 */
export function isPnlConfigured(config?: PnlConfig | null): boolean {
  if (!config) return false;
  if (config.isConfigured === false) return false;
  if (config.pnlTrackingEnabled === false) return false;
  if (typeof config.startingBankroll !== 'number' || config.startingBankroll <= 0) return false;

  const mode = config.pnlMode || 'NUMBERS_ONLY';

  if (mode === 'NUMBERS_ONLY') {
    return !!(config.numberLeg?.enabled && (config.numberLeg?.stakePerNumber || 0) > 0);
  }

  if (mode === 'SETS_ONLY') {
    const dozOk = !!(config.dozenLeg?.enabled && (config.dozenLeg?.stakePerDozen || 0) > 0);
    const colOk = !!(config.columnLeg?.enabled && (config.columnLeg?.stakePerColumn || 0) > 0);
    return dozOk || colOk;
  }

  if (mode === 'COLOR_ONLY') {
    return !!(config.colorLeg?.enabled && (config.colorLeg?.colorStake || 0) > 0);
  }

  if (mode === 'COMBINED') {
    const numOk = !!(config.numberLeg?.enabled && (config.numberLeg?.stakePerNumber || 0) > 0);
    const dozOk = !!(config.dozenLeg?.enabled && (config.dozenLeg?.stakePerDozen || 0) > 0);
    const colOk = !!(config.columnLeg?.enabled && (config.columnLeg?.stakePerColumn || 0) > 0);
    const colrOk = !!(config.colorLeg?.enabled && (config.colorLeg?.colorStake || 0) > 0);
    return numOk || dozOk || colOk || colrOk;
  }

  return false;
}

/**
 * Returns formatted currency string (e.g. "+₹1,200" or "-$500").
 */
export function formatCurrency(amount: number, currencyCode: string = 'INR'): string {
  const symbol = CURRENCY_SYMBOLS[currencyCode.toUpperCase()] || `${currencyCode} `;
  const isNegative = amount < 0;
  const absFormatted = Math.abs(amount).toLocaleString(undefined, {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });

  return isNegative ? `-${symbol}${absFormatted}` : `+${symbol}${absFormatted}`;
}

/**
 * Formats amount without leading '+' symbol for neutral display.
 */
export function formatCurrencyNeutral(amount: number, currencyCode: string = 'INR'): string {
  const symbol = CURRENCY_SYMBOLS[currencyCode.toUpperCase()] || `${currencyCode} `;
  const isNegative = amount < 0;
  const absFormatted = Math.abs(amount).toLocaleString(undefined, {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });

  return isNegative ? `-${symbol}${absFormatted}` : `${symbol}${absFormatted}`;
}

/**
 * Calculates covered result return per winning leg unit.
 * - 'net_winnings': (X + 1) * stake (net winnings X * stake + winning stake returned)
 * - 'total_return': X * stake (stake included in multiplier)
 */
export function calculateLegReturn(
  stake: number,
  payoutValue: number,
  format: PayoutFormat = 'net_winnings'
): number {
  if (stake <= 0 || payoutValue <= 0) return 0;
  if (format === 'net_winnings') {
    return stake * (payoutValue + 1);
  }
  return stake * payoutValue;
}

/**
 * Legacy alias for calculateLegReturn
 */
export function calculateCoveredReturn(
  stakePerNumber: number,
  payoutValue: number,
  format: PayoutFormat = 'net_winnings'
): number {
  return calculateLegReturn(stakePerNumber, payoutValue, format);
}

import { NumberLegSource } from '../types/roulette';
import { normalizePocket } from './candidateDiff';

/**
 * Resolves the EXACT canonical candidate numbers array from a candidate snapshot
 * corresponding to the P&L number leg source selection.
 */
export function resolveCanonicalPnlCandidates(
  candidateSnapshot: CandidateSnapshotRecord | null,
  source: NumberLegSource = 'follow_current',
  activeFilter: EvaluationTargetFilter = 'top18',
  overrideCandidatePockets?: string[]
): string[] {
  if (!candidateSnapshot) {
    if (overrideCandidatePockets && overrideCandidatePockets.length > 0) {
      return overrideCandidatePockets.map(normalizePocket);
    }
    return [];
  }

  const rawSource = source === 'follow_current' ? activeFilter : source;
  const targetFilter = rawSource as EvaluationTargetFilter;
  const rawList = getNumbersForFilter(candidateSnapshot, targetFilter);
  return rawList.map(normalizePocket);
}

/**
 * Diagnostic helper to assert set equality between Prediction Engine candidates and P&L candidates.
 */
export function checkPnlSourceConsistency(
  predictionCandidates: string[],
  pnlCandidates: string[],
  sourceId: string,
  calculationVersion: number = 1
): { pass: boolean; missingInPnl: string[]; extraInPnl: string[] } {
  const normPrediction = predictionCandidates.map(normalizePocket).sort();
  const normPnl = pnlCandidates.map(normalizePocket).sort();

  const sameCount = normPrediction.length === normPnl.length;
  const sameNumbers = sameCount && normPrediction.every((val, idx) => val === normPnl[idx]);

  if (!sameNumbers) {
    const missingInPnl = normPrediction.filter((x) => !normPnl.includes(x));
    const extraInPnl = normPnl.filter((x) => !normPrediction.includes(x));
    console.error(
      `[P&L_SOURCE_MISMATCH] Source: ${sourceId} | Version: ${calculationVersion} | Prediction Count: ${normPrediction.length} | P&L Count: ${normPnl.length}`,
      { missingInPnl, extraInPnl, predictionNumbers: normPrediction, pnlNumbers: normPnl }
    );
    return { pass: false, missingInPnl, extraInPnl };
  }

  return { pass: true, missingInPnl: [], extraInPnl: [] };
}

/**
 * Builds immutable pre-spin BetPlanSnapshot from candidateSnapshot, categorySnapshot, and config.
 */
export function buildBetPlanSnapshot(
  candidateSnapshot: CandidateSnapshotRecord | null,
  categorySnapshot: CategorySnapshotData | null,
  config: PnlConfig,
  trackingBalanceBeforeSpin: number = 10000,
  activeFilter: EvaluationTargetFilter = 'top18',
  overrideCandidatePockets?: string[]
): BetPlanSnapshot {
  const mode: BetPlanMode = config.pnlMode || 'NUMBERS_ONLY';
  const configured = isPnlConfigured(config);

  // 1. Resolve Number Leg (Active in NUMBERS_ONLY and COMBINED)
  const numConfig = config.numberLeg || DEFAULT_PNL_CONFIG.numberLeg;
  const isNumEnabledInMode = configured && (mode === 'NUMBERS_ONLY' || mode === 'COMBINED') && numConfig.enabled;

  let candidateNumbers: string[] = [];
  if (isNumEnabledInMode) {
    candidateNumbers = resolveCanonicalPnlCandidates(
      candidateSnapshot,
      numConfig.source,
      activeFilter,
      overrideCandidatePockets
    );
  }

  const stakePerNumber = isNumEnabledInMode ? (numConfig.stakePerNumber || 0) : 0;
  const numberTotalExposure = candidateNumbers.length * stakePerNumber;
  const numberPayoutVal = numConfig.payoutValue || (numConfig.payoutFormat === 'total_return' ? 36 : 35);
  const numberPossibleReturn = calculateLegReturn(stakePerNumber, numberPayoutVal, numConfig.payoutFormat);
  const numberPossibleNet = numberPossibleReturn - numberTotalExposure;

  const numberLegSnap: NumberLegSnapshot = {
    enabled: isNumEnabledInMode,
    source: numConfig.source,
    candidateNumbers,
    candidateCount: candidateNumbers.length,
    stakePerNumber,
    totalExposure: numberTotalExposure,
    payoutValue: numberPayoutVal,
    payoutFormat: numConfig.payoutFormat,
    possibleReturn: numberPossibleReturn,
    possibleNetProfit: numberPossibleNet,
  };

  // 2. Resolve Dozen Leg (Active in SETS_ONLY and COMBINED)
  const dozConfig = config.dozenLeg || DEFAULT_PNL_CONFIG.dozenLeg;
  const isDozEnabledInMode = configured && (mode === 'SETS_ONLY' || mode === 'COMBINED') && dozConfig.enabled;

  let selectedDozens: DozenId[] = [];
  if (isDozEnabledInMode && categorySnapshot?.dozens?.top2Dozens) {
    const top2 = categorySnapshot.dozens.top2Dozens;
    if (dozConfig.selection === 'dozen1' && top2[0]) selectedDozens = [top2[0]];
    else if (dozConfig.selection === 'dozen2' && top2[1]) selectedDozens = [top2[1]];
    else if (dozConfig.selection === 'both') selectedDozens = top2.slice(0, 2);
  }

  const stakePerDozen = isDozEnabledInMode ? (dozConfig.stakePerDozen || 0) : 0;
  const dozenTotalExposure = selectedDozens.length * stakePerDozen;
  const dozenPayoutVal = dozConfig.payoutValue || (dozConfig.payoutFormat === 'total_return' ? 3 : 2);
  const dozenPossibleReturnHit = calculateLegReturn(stakePerDozen, dozenPayoutVal, dozConfig.payoutFormat);

  const dozenLegSnap: DozenLegSnapshot = {
    enabled: isDozEnabledInMode,
    selection: dozConfig.selection,
    selectedDozens,
    stakePerDozen,
    totalExposure: dozenTotalExposure,
    payoutValue: dozenPayoutVal,
    payoutFormat: dozConfig.payoutFormat,
    possibleReturnPerHit: dozenPossibleReturnHit,
  };

  // 3. Resolve Column Leg (Active in SETS_ONLY and COMBINED)
  const colConfig = config.columnLeg || DEFAULT_PNL_CONFIG.columnLeg;
  const isColEnabledInMode = configured && (mode === 'SETS_ONLY' || mode === 'COMBINED') && colConfig.enabled;

  let selectedColumns: ColumnId[] = [];
  if (isColEnabledInMode && categorySnapshot?.columns?.top2Columns) {
    const top2 = categorySnapshot.columns.top2Columns;
    if (colConfig.selection === 'col1' && top2[0]) selectedColumns = [top2[0]];
    else if (colConfig.selection === 'col2' && top2[1]) selectedColumns = [top2[1]];
    else if (colConfig.selection === 'both') selectedColumns = top2.slice(0, 2);
  }

  const stakePerColumn = isColEnabledInMode ? (colConfig.stakePerColumn || 0) : 0;
  const columnTotalExposure = selectedColumns.length * stakePerColumn;
  const columnPayoutVal = colConfig.payoutValue || (colConfig.payoutFormat === 'total_return' ? 3 : 2);
  const columnPossibleReturnHit = calculateLegReturn(stakePerColumn, columnPayoutVal, colConfig.payoutFormat);

  const columnLegSnap: ColumnLegSnapshot = {
    enabled: isColEnabledInMode,
    selection: colConfig.selection,
    selectedColumns,
    stakePerColumn,
    totalExposure: columnTotalExposure,
    payoutValue: columnPayoutVal,
    payoutFormat: colConfig.payoutFormat,
    possibleReturnPerHit: columnPossibleReturnHit,
  };

  // 4. Resolve Color Leg
  const colrConfig = config.colorLeg || DEFAULT_PNL_CONFIG.colorLeg;
  const isColorEnabledInMode = (mode === 'COLOR_ONLY' || mode === 'COMBINED') && colrConfig.enabled;

  const rawColor = categorySnapshot?.redBlack?.primary || 'TIE';
  const isTieSkipped = rawColor === 'TIE';
  const colorStake = (isColorEnabledInMode && !isTieSkipped) ? (colrConfig.colorStake || 0) : 0;
  const colorTotalExposure = (isColorEnabledInMode && !isTieSkipped) ? colorStake : 0;
  const colorPayoutVal = colrConfig.payoutValue || (colrConfig.payoutFormat === 'total_return' ? 2 : 1);
  const colorPossibleReturn = calculateLegReturn(colorStake, colorPayoutVal, colrConfig.payoutFormat);
  const colorPossibleNet = colorPossibleReturn - colorTotalExposure;

  const colorLegSnap: ColorLegSnapshot = {
    enabled: isColorEnabledInMode,
    selectedColor: rawColor,
    isTieSkipped,
    colorStake,
    totalExposure: colorTotalExposure,
    payoutValue: colorPayoutVal,
    payoutFormat: colrConfig.payoutFormat,
    possibleReturn: colorPossibleReturn,
    possibleNetProfit: colorPossibleNet,
  };

  const totalSpinExposure = numberTotalExposure + dozenTotalExposure + columnTotalExposure + colorTotalExposure;

  return {
    id: `bet_plan_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`,
    sessionId: candidateSnapshot?.sessionId || 'default',
    spinCutoffIndex: candidateSnapshot?.spinCutoffIndex ?? 0,
    predictionSnapshotId: candidateSnapshot?.id || null,
    mode,
    numberLeg: numberLegSnap,
    dozenLeg: dozenLegSnap,
    columnLeg: columnLegSnap,
    colorLeg: colorLegSnap,
    totalSpinExposure,
    trackingBalanceBeforeSpin,
    timestamp: Date.now(),
    currency: config.currency || 'INR',
    isConfigured: configured,
  };
}

/**
 * Computes P&L snapshot calculations for candidate/category snapshot and config.
 */
export function computePnlSnapshotData(
  candidatePockets: string[],
  config: PnlConfig,
  wheelType: WheelType = 'European',
  candidateSnapshot: CandidateSnapshotRecord | null = null,
  categorySnapshot: CategorySnapshotData | null = null,
  activeFilter: EvaluationTargetFilter = 'top18'
): PnlSnapshotData {
  const betPlanSnapshot = buildBetPlanSnapshot(
    candidateSnapshot,
    categorySnapshot,
    config,
    config.startingBankroll || 10000,
    activeFilter,
    candidatePockets
  );

  const coveredNumbers = betPlanSnapshot.numberLeg.candidateNumbers;
  const coveredCount = coveredNumbers.length;
  const stakePerNumber = betPlanSnapshot.numberLeg.stakePerNumber;
  const totalStake = betPlanSnapshot.totalSpinExposure;
  const possibleCoveredReturn = betPlanSnapshot.numberLeg.possibleReturn;
  const possibleNetProfit = betPlanSnapshot.numberLeg.possibleNetProfit;
  const possibleNetLoss = -totalStake;

  return {
    config: { ...config, isConfigured: isPnlConfigured(config) },
    coveredNumbers,
    coveredCount,
    stakePerNumber,
    totalStake,
    possibleCoveredReturn,
    possibleNetProfit,
    possibleNetLoss,
    isCoverageAvailable: betPlanSnapshot.totalSpinExposure > 0 || coveredCount > 0,
    statusMessage: `Exposure ${formatCurrencyNeutral(totalStake, config.currency)}`,
    betPlanSnapshot,
  };
}

/**
 * Evaluates an actual spin result against the immutable PRE-SPIN BetPlanSnapshot.
 */
export function evaluatePnlForSpin(
  spin: SpinItem,
  spinIndex: number,
  snapshot: CandidateSnapshotRecord | null,
  prevCumulativePnl: number,
  startingBankroll: number
): PnlEvaluationRecord | null {
  if (!snapshot) return null;

  const betPlan = snapshot.betPlanSnapshot || snapshot.pnlData?.betPlanSnapshot;
  if (!betPlan || !betPlan.isConfigured) return null;

  const spinNum = spin.number;

  // 1. Evaluate Number Leg
  const numSnap = betPlan.numberLeg;
  const isNumHit = numSnap.enabled && numSnap.candidateNumbers.includes(spinNum);
  const numReturn = isNumHit ? calculateLegReturn(numSnap.stakePerNumber, numSnap.payoutValue, numSnap.payoutFormat) : 0;
  const numNetPnl = numSnap.enabled ? numReturn - numSnap.totalExposure : 0;

  // 2. Evaluate Dozen Leg
  const dozSnap = betPlan.dozenLeg;
  const actualDozen = getDozen(spinNum);
  const winningDozens = (dozSnap.enabled && actualDozen)
    ? dozSnap.selectedDozens.filter((d) => d === actualDozen)
    : [];
  const dozReturn = winningDozens.length * calculateLegReturn(dozSnap.stakePerDozen, dozSnap.payoutValue, dozSnap.payoutFormat);
  const dozNetPnl = dozSnap.enabled ? dozReturn - dozSnap.totalExposure : 0;

  // 3. Evaluate Column Leg
  const colSnap = betPlan.columnLeg;
  const actualColumn = getColumn(spinNum);
  const winningColumns = (colSnap.enabled && actualColumn)
    ? colSnap.selectedColumns.filter((c) => c === actualColumn)
    : [];
  const colReturn = winningColumns.length * calculateLegReturn(colSnap.stakePerColumn, colSnap.payoutValue, colSnap.payoutFormat);
  const colNetPnl = colSnap.enabled ? colReturn - colSnap.totalExposure : 0;

  // 4. Evaluate Color Leg
  const colrSnap = betPlan.colorLeg;
  const actualColor = getPocketColor(spinNum); // 'red' | 'black' | 'green'
  const isColorHit = (colrSnap.enabled && !colrSnap.isTieSkipped && actualColor !== 'green')
    ? actualColor === colrSnap.selectedColor.toLowerCase()
    : false;
  const colrReturn = isColorHit ? calculateLegReturn(colrSnap.colorStake, colrSnap.payoutValue, colrSnap.payoutFormat) : 0;
  const colrNetPnl = (colrSnap.enabled && !colrSnap.isTieSkipped) ? colrReturn - colrSnap.totalExposure : 0;

  // Combined Settlement
  const totalSpinExposure = betPlan.totalSpinExposure;
  const totalSpinReturn = numReturn + dozReturn + colReturn + colrReturn;
  const spinNetPnl = totalSpinReturn - totalSpinExposure;
  const cumulativePnl = prevCumulativePnl + spinNetPnl;
  const currentBankroll = startingBankroll + cumulativePnl;

  return {
    spinId: spin.id,
    spinNumber: spinNum,
    spinIndex,
    snapshotId: betPlan.id,
    mode: betPlan.mode,
    numberSettlement: {
      enabled: numSnap.enabled,
      candidateNumbers: numSnap.candidateNumbers,
      isHit: isNumHit,
      exposure: numSnap.totalExposure,
      returnAmount: numReturn,
      netPnl: numNetPnl,
    },
    dozenSettlement: {
      enabled: dozSnap.enabled,
      selectedDozens: dozSnap.selectedDozens,
      actualDozen,
      winningDozens,
      exposure: dozSnap.totalExposure,
      returnAmount: dozReturn,
      netPnl: dozNetPnl,
    },
    columnSettlement: {
      enabled: colSnap.enabled,
      selectedColumns: colSnap.selectedColumns,
      actualColumn,
      winningColumns,
      exposure: colSnap.totalExposure,
      returnAmount: colReturn,
      netPnl: colNetPnl,
    },
    colorSettlement: {
      enabled: colrSnap.enabled,
      selectedColor: colrSnap.selectedColor,
      actualColor,
      isHit: isColorHit,
      isTieSkipped: colrSnap.isTieSkipped,
      exposure: colrSnap.totalExposure,
      returnAmount: colrReturn,
      netPnl: colrNetPnl,
    },
    totalSpinExposure,
    totalSpinReturn,
    spinNetPnl,
    cumulativePnl,
    currentBankroll,
    snapshotVersion: snapshot.version,
    currency: betPlan.currency,
    timestamp: Date.now(),

    // Legacy fields
    isCovered: isNumHit || winningDozens.length > 0 || winningColumns.length > 0 || isColorHit,
    coveredReturn: totalSpinReturn,
    totalStake: totalSpinExposure,
    stakePerNumber: numSnap.stakePerNumber,
    payoutValue: numSnap.payoutValue,
    realizedPnl: spinNetPnl,
  };
}

/**
 * Computes P&L summary statistics and component-wise breakdown across evaluation records.
 */
export function computePnlSummaryStats(
  evaluations: PnlEvaluationRecord[],
  config: PnlConfig
): PnlSummaryStats {
  const configured = isPnlConfigured(config);
  const startingBankroll = configured ? (config.startingBankroll || 10000) : 0;
  const currency = config.currency || 'INR';

  const initBreakdown = (): ComponentPnlBreakdown => ({
    staked: 0,
    returned: 0,
    netPnl: 0,
    evaluatedSpins: 0,
    wins: 0,
    losses: 0,
  });

  const numberPnl = initBreakdown();
  const dozenPnl = initBreakdown();
  const columnPnl = initBreakdown();
  const colorPnl = initBreakdown();
  const combinedTotalPnl = initBreakdown();

  const ledger: LedgerEntry[] = [];
  let runningCumPnl = 0;
  let runningBankroll = startingBankroll;
  let runningPeak = startingBankroll;
  let maxDrawdown = 0;

  if (evaluations.length === 0) {
    return {
      latestRealizedPnl: null,
      cumulativePnl: 0,
      currentBankroll: startingBankroll,
      startingBankroll,
      runningPeak: startingBankroll,
      maxDrawdown: 0,
      totalPnlSpins: 0,
      totalEvaluatedSpins: 0,
      totalStakedAllSpins: 0,
      totalReturnedAllSpins: 0,
      ledger: [],
      currency,
      isConfigured: configured,
      numberPnl,
      dozenPnl,
      columnPnl,
      colorPnl,
      combinedTotalPnl,
      totalWinningSpins: 0,
      totalLosingSpins: 0,
    };
  }

  evaluations.forEach((rec) => {
    // Number Leg
    if (rec.numberSettlement?.enabled) {
      numberPnl.evaluatedSpins++;
      numberPnl.staked += rec.numberSettlement.exposure;
      numberPnl.returned += rec.numberSettlement.returnAmount;
      numberPnl.netPnl += rec.numberSettlement.netPnl;
      if (rec.numberSettlement.isHit) numberPnl.wins++;
      else if (rec.numberSettlement.exposure > 0) numberPnl.losses++;
    }

    // Dozen Leg
    if (rec.dozenSettlement?.enabled) {
      dozenPnl.evaluatedSpins++;
      dozenPnl.staked += rec.dozenSettlement.exposure;
      dozenPnl.returned += rec.dozenSettlement.returnAmount;
      dozenPnl.netPnl += rec.dozenSettlement.netPnl;
      if (rec.dozenSettlement.winningDozens.length > 0) dozenPnl.wins++;
      else if (rec.dozenSettlement.exposure > 0) dozenPnl.losses++;
    }

    // Column Leg
    if (rec.columnSettlement?.enabled) {
      columnPnl.evaluatedSpins++;
      columnPnl.staked += rec.columnSettlement.exposure;
      columnPnl.returned += rec.columnSettlement.returnAmount;
      columnPnl.netPnl += rec.columnSettlement.netPnl;
      if (rec.columnSettlement.winningColumns.length > 0) columnPnl.wins++;
      else if (rec.columnSettlement.exposure > 0) columnPnl.losses++;
    }

    // Color Leg
    if (rec.colorSettlement?.enabled && !rec.colorSettlement.isTieSkipped) {
      colorPnl.evaluatedSpins++;
      colorPnl.staked += rec.colorSettlement.exposure;
      colorPnl.returned += rec.colorSettlement.returnAmount;
      colorPnl.netPnl += rec.colorSettlement.netPnl;
      if (rec.colorSettlement.isHit) colorPnl.wins++;
      else if (rec.colorSettlement.exposure > 0) colorPnl.losses++;
    }

    // Combined Spin Total
    combinedTotalPnl.evaluatedSpins++;
    combinedTotalPnl.staked += rec.totalSpinExposure;
    combinedTotalPnl.returned += rec.totalSpinReturn;
    combinedTotalPnl.netPnl += rec.spinNetPnl;
    if (rec.spinNetPnl > 0) combinedTotalPnl.wins++;
    else if (rec.spinNetPnl < 0) combinedTotalPnl.losses++;

    // Bankroll Ledger & Peak/Drawdown calculation
    runningCumPnl += rec.spinNetPnl;
    runningBankroll = startingBankroll + runningCumPnl;
    runningPeak = Math.max(runningPeak, runningBankroll);
    const dd = runningPeak - runningBankroll;
    if (dd > maxDrawdown) {
      maxDrawdown = dd;
    }

    ledger.push({
      spinId: String(rec.spinId),
      spinIndex: rec.spinIndex,
      spinNumber: rec.spinNumber,
      totalStake: rec.totalSpinExposure,
      totalGrossReturn: rec.totalSpinReturn,
      netPnL: rec.spinNetPnl,
      numberLegNet: rec.numberSettlement?.netPnl ?? 0,
      dozenLegNet: rec.dozenSettlement?.netPnl ?? 0,
      columnLegNet: rec.columnSettlement?.netPnl ?? 0,
      colorLegNet: rec.colorSettlement?.netPnl ?? 0,
      cumulativeNetPnL: runningCumPnl,
      trackingBalance: runningBankroll,
      timestamp: rec.timestamp,
    });
  });

  const latest = evaluations[evaluations.length - 1];
  const totalPnlSpins = evaluations.length;
  const cumulativePnl = combinedTotalPnl.netPnl;
  const currentBankroll = startingBankroll + cumulativePnl;

  // Enforce Core Invariants
  const calculatedNetPnl = combinedTotalPnl.returned - combinedTotalPnl.staked;
  if (Math.abs(cumulativePnl - calculatedNetPnl) > 1e-4) {
    console.error(
      `[P&L LEDGER INVARIANT FAILED] Cumulative Net (${cumulativePnl}) != Total Returned (${combinedTotalPnl.returned}) - Total Staked (${combinedTotalPnl.staked})`
    );
  }
  if (Math.abs(currentBankroll - (startingBankroll + cumulativePnl)) > 1e-4) {
    console.error(
      `[P&L BALANCE INVARIANT FAILED] Starting: ${startingBankroll} | Cumulative P&L: ${cumulativePnl} | Bankroll: ${currentBankroll}`
    );
  }

  return {
    latestRealizedPnl: latest.spinNetPnl,
    cumulativePnl,
    currentBankroll,
    startingBankroll,
    runningPeak,
    maxDrawdown,
    totalPnlSpins,
    totalEvaluatedSpins: totalPnlSpins,
    totalStakedAllSpins: combinedTotalPnl.staked,
    totalReturnedAllSpins: combinedTotalPnl.returned,
    ledger,
    currency,
    isConfigured: configured,
    numberPnl,
    dozenPnl,
    columnPnl,
    colorPnl,
    combinedTotalPnl,
    totalWinningSpins: combinedTotalPnl.wins,
    totalLosingSpins: combinedTotalPnl.losses,
  };
}
