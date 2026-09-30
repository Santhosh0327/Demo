import React, { useEffect, useState } from 'react';
import { useRouletteStore } from '../../store/useRouletteStore';
import {
  formatCurrency,
  formatCurrencyNeutral,
  isPnlConfigured,
  CURRENCY_SYMBOLS,
  resolveCanonicalPnlCandidates,
  checkPnlSourceConsistency,
} from '../../utils/pnlCalculator';
import {
  BetPlanMode,
  ColumnLegSelection,
  DozenLegSelection,
  EvaluationTargetFilter,
  NumberLegSource,
  PayoutFormat,
  PnlConfig,
  RulePreset,
} from '../../types/roulette';
import { getPocketColor, sortRouletteNumbersAscending } from '../../utils/rouletteRules';
import {
  TrendingUp,
  TrendingDown,
  DollarSign,
  ShieldAlert,
  SlidersHorizontal,
  X,
  Sparkles,
  Layers,
  CheckCircle2,
  AlertCircle,
  Check,
  Settings,
  PieChart,
  Grid,
} from 'lucide-react';

export const SOURCE_LABELS: Record<NumberLegSource, string> = {
  follow_current: 'Follow Current Filter View',
  top18: 'Fixed Top 18 Shortlist (18 Pockets)',
  min2: '≥ 2 Theories Agreement',
  ge2: '≥ 2 Theories Agreement',
  min4: '≥ 4 Theories Agreement',
  ge4: '≥ 4 Theories Agreement',
  all_applicable: 'All Applicable Theories',
  allApplicable: 'All Applicable Theories',
  all: 'All Union Pockets',
  allUnion: 'All Union Pockets',
  ge2_families: '≥ 2 Families Agreement',
  ge3_families: '≥ 3 Families Agreement',
  setA: 'Set A (Consensus)',
  setB: 'Set B (Trend)',
  setC: 'Set C (Wheel)',
  consensus2of3: '2/3 Consensus',
  consensus3of3: '3/3 Consensus',
};

export const PnlDashboardPanel: React.FC = () => {
  const {
    pnlConfig,
    updatePnlConfig,
    latestSnapshot,
    performanceStats,
    evaluationTargetFilter,
    evaluations,
  } = useRouletteStore();

  const [showConfigModal, setShowConfigModal] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  // Active P&L Config state shortcuts
  const mode: BetPlanMode = pnlConfig.pnlMode || 'NUMBERS_ONLY';
  const currency = pnlConfig.currency || 'INR';
  const symbol = CURRENCY_SYMBOLS[currency] || '₹';
  const configured = isPnlConfigured(pnlConfig);

  const activeBetPlan = latestSnapshot?.betPlanSnapshot || latestSnapshot?.pnlData?.betPlanSnapshot;
  const pnlSummary = performanceStats.pnlSummary;

  // Latest evaluation record
  const latestEval = evaluations.length > 0 ? evaluations[evaluations.length - 1] : null;

  // Drawer / Config Modal local form state
  const [formPreset, setFormPreset] = useState<RulePreset>(pnlConfig.rulePreset || 'STANDARD_ROULETTE');
  const [formGameName, setFormGameName] = useState<string>(pnlConfig.gameName || 'European Roulette');
  const [formCurrency, setFormCurrency] = useState<string>(currency);
  const [formBankroll, setFormBankroll] = useState<string>(
    pnlConfig.startingBankroll !== undefined ? String(pnlConfig.startingBankroll) : '10000'
  );

  // Custom payout form fields
  const [formNumPayout, setFormNumPayout] = useState<string>(String(pnlConfig.numberLeg?.payoutValue ?? 35));
  const [formNumFormat, setFormNumFormat] = useState<PayoutFormat>(pnlConfig.numberLeg?.payoutFormat || 'net_winnings');
  const [formDozPayout, setFormDozPayout] = useState<string>(String(pnlConfig.dozenLeg?.payoutValue ?? 2));
  const [formDozFormat, setFormDozFormat] = useState<PayoutFormat>(pnlConfig.dozenLeg?.payoutFormat || 'net_winnings');
  const [formColPayout, setFormColPayout] = useState<string>(String(pnlConfig.columnLeg?.payoutValue ?? 2));
  const [formColFormat, setFormColFormat] = useState<PayoutFormat>(pnlConfig.columnLeg?.payoutFormat || 'net_winnings');
  const [formColrPayout, setFormColrPayout] = useState<string>(String(pnlConfig.colorLeg?.payoutValue ?? 1));
  const [formColrFormat, setFormColrFormat] = useState<PayoutFormat>(pnlConfig.colorLeg?.payoutFormat || 'net_winnings');

  // Quick mode tab switcher handler
  const handleModeChange = async (newMode: BetPlanMode) => {
    let updatedLegs = {
      numberLeg: { ...pnlConfig.numberLeg },
      dozenLeg: { ...pnlConfig.dozenLeg },
      columnLeg: { ...pnlConfig.columnLeg },
      colorLeg: { ...pnlConfig.colorLeg },
    };

    if (newMode === 'NUMBERS_ONLY') {
      updatedLegs.numberLeg.enabled = true;
      updatedLegs.dozenLeg.enabled = false;
      updatedLegs.columnLeg.enabled = false;
      updatedLegs.colorLeg.enabled = false;
    } else if (newMode === 'SETS_ONLY') {
      updatedLegs.numberLeg.enabled = false;
      updatedLegs.dozenLeg.enabled = true;
      updatedLegs.columnLeg.enabled = true;
      updatedLegs.colorLeg.enabled = false;
    } else if (newMode === 'COLOR_ONLY') {
      updatedLegs.numberLeg.enabled = false;
      updatedLegs.dozenLeg.enabled = false;
      updatedLegs.columnLeg.enabled = false;
      updatedLegs.colorLeg.enabled = true;
    } else if (newMode === 'COMBINED') {
      updatedLegs.numberLeg.enabled = true;
      updatedLegs.dozenLeg.enabled = true;
      updatedLegs.columnLeg.enabled = true;
      updatedLegs.colorLeg.enabled = true;
    }

    await updatePnlConfig({
      ...pnlConfig,
      pnlMode: newMode,
      ...updatedLegs,
      pnlTrackingEnabled: true,
      isConfigured: true,
    });
  };

  // Field update helpers for inline leg configuration
  const handleToggleLeg = async (legKey: 'numberLeg' | 'dozenLeg' | 'columnLeg' | 'colorLeg', enabled: boolean) => {
    const updated = {
      ...pnlConfig,
      [legKey]: {
        ...pnlConfig[legKey],
        enabled,
      },
    };
    await updatePnlConfig(updated);
  };

  const handleUpdateNumberLeg = async (updates: Partial<typeof pnlConfig.numberLeg>) => {
    await updatePnlConfig({
      ...pnlConfig,
      numberLeg: { ...pnlConfig.numberLeg, ...updates },
    });
  };

  const handleUpdateDozenLeg = async (updates: Partial<typeof pnlConfig.dozenLeg>) => {
    await updatePnlConfig({
      ...pnlConfig,
      dozenLeg: { ...pnlConfig.dozenLeg, ...updates },
    });
  };

  const handleUpdateColumnLeg = async (updates: Partial<typeof pnlConfig.columnLeg>) => {
    await updatePnlConfig({
      ...pnlConfig,
      columnLeg: { ...pnlConfig.columnLeg, ...updates },
    });
  };

  const handleUpdateColorLeg = async (updates: Partial<typeof pnlConfig.colorLeg>) => {
    await updatePnlConfig({
      ...pnlConfig,
      colorLeg: { ...pnlConfig.colorLeg, ...updates },
    });
  };

  const handleOpenConfigModal = () => {
    setFormPreset(pnlConfig.rulePreset || 'STANDARD_ROULETTE');
    setFormGameName(pnlConfig.gameName || 'European Roulette');
    setFormCurrency(currency);
    setFormBankroll(pnlConfig.startingBankroll !== undefined ? String(pnlConfig.startingBankroll) : '10000');

    setFormNumPayout(String(pnlConfig.numberLeg?.payoutValue ?? 35));
    setFormNumFormat(pnlConfig.numberLeg?.payoutFormat || 'net_winnings');
    setFormDozPayout(String(pnlConfig.dozenLeg?.payoutValue ?? 2));
    setFormDozFormat(pnlConfig.dozenLeg?.payoutFormat || 'net_winnings');
    setFormColPayout(String(pnlConfig.columnLeg?.payoutValue ?? 2));
    setFormColFormat(pnlConfig.columnLeg?.payoutFormat || 'net_winnings');
    setFormColrPayout(String(pnlConfig.colorLeg?.payoutValue ?? 1));
    setFormColrFormat(pnlConfig.colorLeg?.payoutFormat || 'net_winnings');

    setValidationError(null);
    setShowConfigModal(true);
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    const bankrollNum = Number(formBankroll);

    if (!formBankroll.trim() || isNaN(bankrollNum) || bankrollNum <= 0) {
      setValidationError('Please enter a valid starting tracking balance greater than 0.');
      return;
    }

    const updatedConfig: PnlConfig = {
      ...pnlConfig,
      rulePreset: formPreset,
      gameName: formGameName.trim() || 'Roulette',
      currency: formCurrency,
      startingBankroll: bankrollNum,
      pnlTrackingEnabled: true,
      isConfigured: true,

      numberLeg: {
        ...pnlConfig.numberLeg,
        payoutValue: formPreset === 'STANDARD_ROULETTE' ? 35 : Number(formNumPayout),
        payoutFormat: formPreset === 'STANDARD_ROULETTE' ? 'net_winnings' : formNumFormat,
      },
      dozenLeg: {
        ...pnlConfig.dozenLeg,
        payoutValue: formPreset === 'STANDARD_ROULETTE' ? 2 : Number(formDozPayout),
        payoutFormat: formPreset === 'STANDARD_ROULETTE' ? 'net_winnings' : formDozFormat,
      },
      columnLeg: {
        ...pnlConfig.columnLeg,
        payoutValue: formPreset === 'STANDARD_ROULETTE' ? 2 : Number(formColPayout),
        payoutFormat: formPreset === 'STANDARD_ROULETTE' ? 'net_winnings' : formColFormat,
      },
      colorLeg: {
        ...pnlConfig.colorLeg,
        payoutValue: formPreset === 'STANDARD_ROULETTE' ? 1 : Number(formColrPayout),
        payoutFormat: formPreset === 'STANDARD_ROULETTE' ? 'net_winnings' : formColrFormat,
      },
    };

    await updatePnlConfig(updatedConfig);
    setShowConfigModal(false);
  };

  // Active snapshot data
  const numSnap = activeBetPlan?.numberLeg;
  const dozSnap = activeBetPlan?.dozenLeg;
  const colSnap = activeBetPlan?.columnLeg;
  const colrSnap = activeBetPlan?.colorLeg;
  const totalExposure = activeBetPlan?.totalSpinExposure ?? 0;

  // Development & Runtime Diagnostic Invariant Check
  const sourceDiagnostic = React.useMemo(() => {
    if (!latestSnapshot) return null;
    const source = pnlConfig.numberLeg?.source || 'follow_current';
    const sourceKey = source === 'follow_current' ? evaluationTargetFilter : source;

    const predictionCandidates = resolveCanonicalPnlCandidates(
      latestSnapshot,
      sourceKey,
      evaluationTargetFilter
    );

    const pnlCandidates = numSnap?.candidateNumbers || [];

    const result = checkPnlSourceConsistency(
      predictionCandidates,
      pnlCandidates,
      sourceKey,
      latestSnapshot.version
    );

    return {
      sourceKey,
      version: latestSnapshot.version,
      predictionCount: predictionCandidates.length,
      pnlCount: pnlCandidates.length,
      pass: result.pass,
      missingInPnl: result.missingInPnl,
      extraInPnl: result.extraInPnl,
    };
  }, [latestSnapshot, pnlConfig.numberLeg?.source, evaluationTargetFilter, numSnap?.candidateNumbers]);

  const hasNoPredictionsYet = !latestSnapshot || (numSnap?.candidateCount === 0 && dozSnap?.selectedDozens.length === 0 && colSnap?.selectedColumns.length === 0);

  return (
    <div className="rounded-2xl border border-[#232D3F] bg-gradient-to-b from-[#10151F] to-[#0D1219] p-5 shadow-xl space-y-5">
      {/* ── Panel Header ── */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#232D3F] pb-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-400">
            <DollarSign className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-base font-extrabold text-slate-100 uppercase tracking-wide">
                BET COMPOSITION HYPOTHETICAL P&amp;L TRACKER
              </h3>
              <span
                className={`rounded-md px-2.5 py-0.5 text-[10px] font-black border ${
                  configured
                    ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                    : 'bg-amber-500/10 text-amber-400 border-amber-500/30'
                }`}
              >
                {configured ? `TRACKING ACTIVE (${mode.replace('_', ' ')})` : 'SETUP REQUIRED'}
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-1">
              Select tracking mode: Numbers Only, Sets Only (Dozens/Columns), Color Only, or Multi-Leg Combined.
            </p>
          </div>
        </div>

        <button
          onClick={handleOpenConfigModal}
          className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#161D29] hover:bg-slate-800 text-xs font-bold text-amber-400 border border-[#232D3F] hover:border-amber-500/40 transition-all shadow-sm"
        >
          <SlidersHorizontal className="h-4 w-4" />
          <span>{configured ? 'Edit Bet Rules' : 'Configure Rules'}</span>
        </button>
      </div>

      {/* ── DEV DIAGNOSTIC BANNER ── */}
      {import.meta.env.DEV && sourceDiagnostic && (
        <div className="bg-[#0B0F19] p-3 rounded-xl border border-[#232D3F] text-xs font-mono flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-4 flex-wrap">
            <span className="font-extrabold text-amber-400 uppercase tracking-wider">P&amp;L SOURCE CONSISTENCY</span>
            <span className="text-slate-300">Source: <strong className="text-slate-100">{sourceDiagnostic.sourceKey}</strong></span>
            <span className="text-slate-300">Calculation Version: <strong className="text-slate-100">{sourceDiagnostic.version}</strong></span>
          </div>
          <div className="flex items-center gap-4 flex-wrap">
            <span className="text-slate-300">Prediction Count: <strong className="text-cyan-400">{sourceDiagnostic.predictionCount}</strong></span>
            <span className="text-slate-300">P&amp;L Count: <strong className="text-cyan-400">{sourceDiagnostic.pnlCount}</strong></span>
            <span className={`px-2.5 py-0.5 rounded-md font-extrabold text-[11px] ${sourceDiagnostic.pass ? 'bg-emerald-950/80 text-emerald-400 border border-emerald-700' : 'bg-rose-950/80 text-rose-400 border border-rose-700'}`}>
              Set Equality: {sourceDiagnostic.pass ? 'PASS' : 'FAIL'}
            </span>
          </div>
        </div>
      )}

      {/* ── 4-MODE TRACKING NAVIGATION BAR ── */}
      <div className="space-y-1.5">
        <span className="text-xs font-extrabold text-slate-400 uppercase tracking-wider block">
          TRACKING MODE:
        </span>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 bg-[#080B12] p-1.5 rounded-xl border border-[#232D3F]">
          <button
            onClick={() => handleModeChange('NUMBERS_ONLY')}
            className={`py-2 px-3 rounded-lg text-xs font-black transition-all text-center ${
              mode === 'NUMBERS_ONLY'
                ? 'bg-[#D4AF37] text-slate-950 shadow-md'
                : 'text-slate-300 hover:bg-[#161D29]'
            }`}
          >
            1. NUMBERS ONLY
          </button>
          <button
            onClick={() => handleModeChange('SETS_ONLY')}
            className={`py-2 px-3 rounded-lg text-xs font-black transition-all text-center ${
              mode === 'SETS_ONLY'
                ? 'bg-[#D4AF37] text-slate-950 shadow-md'
                : 'text-slate-300 hover:bg-[#161D29]'
            }`}
          >
            2. SETS ONLY
          </button>
          <button
            onClick={() => handleModeChange('COLOR_ONLY')}
            className={`py-2 px-3 rounded-lg text-xs font-black transition-all text-center ${
              mode === 'COLOR_ONLY'
                ? 'bg-[#D4AF37] text-slate-950 shadow-md'
                : 'text-slate-300 hover:bg-[#161D29]'
            }`}
          >
            3. COLOR ONLY
          </button>
          <button
            onClick={() => handleModeChange('COMBINED')}
            className={`py-2 px-3 rounded-lg text-xs font-black transition-all text-center ${
              mode === 'COMBINED'
                ? 'bg-[#D4AF37] text-slate-950 shadow-md'
                : 'text-slate-300 hover:bg-[#161D29]'
            }`}
          >
            4. COMBINED
          </button>
        </div>
      </div>

      {/* ── NO PREDICTIONS YET BANNER ── */}
      {hasNoPredictionsYet && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-950/10 p-3.5 text-xs text-amber-300 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-amber-400 shrink-0" />
            <span>Generate predictions to create the next-spin bet plan.</span>
          </div>
          <span className="font-mono font-bold text-slate-400">Exposure: ₹0</span>
        </div>
      )}

      {/* ── DYNAMIC CONTROLS FOR SELECTED MODE ── */}

      {/* MODE 1 — NUMBERS ONLY */}
      {mode === 'NUMBERS_ONLY' && (
        <div className="rounded-xl bg-[#080B12] p-4 border border-[#232D3F] space-y-4">
          <div className="flex items-center justify-between border-b border-[#232D3F] pb-2">
            <h4 className="text-xs font-extrabold text-amber-400 uppercase tracking-wider flex items-center gap-2">
              <Grid className="h-4 w-4" />
              Mode 1 — Numbers Only (Straight-Up Pocket Coverage)
            </h4>
            <span className="text-xs font-bold text-amber-400 bg-amber-500/10 px-2.5 py-0.5 rounded border border-amber-500/20">
              Coverage: {numSnap?.candidateCount ?? 0} Pockets
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            {/* Source Selection & Stake Input */}
            <div className="space-y-3 bg-[#161D29] p-3.5 rounded-xl border border-[#232D3F]">
              <div>
                <label className="block text-slate-400 font-bold mb-1">Prediction Source</label>
                <select
                  value={pnlConfig.numberLeg?.source || 'follow_current'}
                  onChange={(e) =>
                    handleUpdateNumberLeg({ source: e.target.value as NumberLegSource })
                  }
                  className="w-full rounded-xl bg-[#080B12] border border-[#232D3F] px-3 py-2 text-slate-100 font-semibold cursor-pointer"
                >
                  <option value="follow_current">Follow Current Prediction Filter ({evaluationTargetFilter})</option>
                  <option value="top18">Fixed Top 18 Shortlist</option>
                  <option value="min2">≥ 2 Theories Agreement</option>
                  <option value="min4">≥ 4 Theories Agreement</option>
                  <option value="all_applicable">All Applicable Theories</option>
                </select>
              </div>

              <div>
                <label className="block text-slate-400 font-bold mb-1">
                  Stake / Number ({symbol})
                </label>
                <input
                  type="number"
                  min="1"
                  value={pnlConfig.numberLeg?.stakePerNumber ?? 10}
                  onChange={(e) =>
                    handleUpdateNumberLeg({ stakePerNumber: Math.max(1, Number(e.target.value)) })
                  }
                  className="w-full rounded-xl bg-[#080B12] border border-[#232D3F] px-3 py-2 text-slate-100 font-extrabold text-sm"
                />
              </div>
            </div>

            {/* Candidate Numbers Display */}
            <div className="space-y-2 bg-[#161D29] p-3.5 rounded-xl border border-[#232D3F] md:col-span-2">
              <span className="text-slate-400 font-bold block">
                Exact Candidate Numbers ({numSnap?.candidateCount ?? 0} Pockets):
              </span>
              {numSnap && numSnap.candidateNumbers.length > 0 ? (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {sortRouletteNumbersAscending(numSnap.candidateNumbers).map((num) => {
                    const color = getPocketColor(num);
                    return (
                      <span
                        key={num}
                        className={`inline-flex items-center justify-center h-6 w-6 rounded text-[11px] font-black font-mono border ${
                          color === 'red'
                            ? 'bg-rose-950 text-rose-200 border-rose-700'
                            : color === 'black'
                            ? 'bg-slate-900 text-slate-200 border-slate-700'
                            : 'bg-emerald-950 text-emerald-300 border-emerald-700'
                        }`}
                      >
                        {num}
                      </span>
                    );
                  })}
                </div>
              ) : (
                <span className="text-slate-500 italic">No numbers available for selected source</span>
              )}

              {/* Formula & Potential Metrics */}
              <div className="pt-2 border-t border-[#232D3F] flex flex-wrap justify-between items-center text-[11px] font-mono text-slate-300 gap-2">
                <span>
                  Total Exposure: <strong className="text-amber-400">{numSnap?.candidateCount ?? 0} × {symbol}{pnlConfig.numberLeg?.stakePerNumber ?? 10} = {formatCurrencyNeutral(numSnap?.totalExposure ?? 0, currency)}</strong>
                </span>
                <span>
                  Potential Return if Covered: <strong className="text-emerald-400">{formatCurrencyNeutral(numSnap?.possibleReturn ?? 0, currency)}</strong>
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODE 2 — SETS ONLY (Category Sets: Dozens & Columns) */}
      {mode === 'SETS_ONLY' && (
        <div className="space-y-4 rounded-xl bg-[#080B12] p-4 border border-[#232D3F]">
          <h4 className="text-xs font-extrabold text-amber-400 uppercase tracking-wider flex items-center gap-2">
            <Layers className="h-4 w-4" />
            Mode 2 — Sets Only (Category Sets: Dozens &amp; Columns)
          </h4>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Dozen Set Card */}
            <div
              className={`rounded-xl p-3.5 border transition-all ${
                pnlConfig.dozenLeg?.enabled
                  ? 'bg-[#161D29] border-amber-500/40'
                  : 'bg-[#10151F]/60 border-[#232D3F] opacity-60'
              }`}
            >
              <div className="flex items-center justify-between border-b border-[#232D3F] pb-2 mb-3">
                <label className="flex items-center gap-2 cursor-pointer text-xs font-black text-slate-100">
                  <input
                    type="checkbox"
                    checked={!!pnlConfig.dozenLeg?.enabled}
                    onChange={(e) => handleToggleLeg('dozenLeg', e.target.checked)}
                    className="rounded accent-amber-500 h-4 w-4"
                  />
                  <span>Predicted Dozens</span>
                </label>
                <span className="text-[10px] font-bold text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/20">
                  {dozSnap?.selectedDozens?.length ?? 0} Selected ({dozSnap?.selectedDozens?.join(', ') || 'None'})
                </span>
              </div>

              {pnlConfig.dozenLeg?.enabled && (
                <div className="space-y-3 text-xs">
                  <div>
                    <label className="block text-slate-400 font-semibold text-[11px] mb-1">
                      Dozen Selection
                    </label>
                    <select
                      value={pnlConfig.dozenLeg?.selection || 'both'}
                      onChange={(e) =>
                        handleUpdateDozenLeg({ selection: e.target.value as DozenLegSelection })
                      }
                      className="w-full rounded-lg bg-[#080B12] border border-[#232D3F] px-2.5 py-1.5 text-slate-200 font-medium"
                    >
                      <option value="dozen1">Predicted Top Dozen #1 Only</option>
                      <option value="dozen2">Predicted Top Dozen #2 Only</option>
                      <option value="both">Both Top 2 Predicted Dozens</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-slate-400 font-semibold text-[11px] mb-1">
                      Stake / Dozen ({symbol})
                    </label>
                    <input
                      type="number"
                      min="1"
                      value={pnlConfig.dozenLeg?.stakePerDozen ?? 50}
                      onChange={(e) =>
                        handleUpdateDozenLeg({ stakePerDozen: Math.max(1, Number(e.target.value)) })
                      }
                      className="w-full rounded-lg bg-[#080B12] border border-[#232D3F] px-2.5 py-1.5 text-slate-100 font-bold"
                    />
                  </div>

                  <div className="pt-2 border-t border-[#232D3F]/60 text-[11px] flex justify-between text-slate-400 font-mono">
                    <span>Dozen Exposure:</span>
                    <strong className="text-amber-300">
                      {formatCurrencyNeutral(dozSnap?.totalExposure ?? 0, currency)}
                    </strong>
                  </div>
                </div>
              )}
            </div>

            {/* Column Set Card */}
            <div
              className={`rounded-xl p-3.5 border transition-all ${
                pnlConfig.columnLeg?.enabled
                  ? 'bg-[#161D29] border-amber-500/40'
                  : 'bg-[#10151F]/60 border-[#232D3F] opacity-60'
              }`}
            >
              <div className="flex items-center justify-between border-b border-[#232D3F] pb-2 mb-3">
                <label className="flex items-center gap-2 cursor-pointer text-xs font-black text-slate-100">
                  <input
                    type="checkbox"
                    checked={!!pnlConfig.columnLeg?.enabled}
                    onChange={(e) => handleToggleLeg('columnLeg', e.target.checked)}
                    className="rounded accent-amber-500 h-4 w-4"
                  />
                  <span>Predicted Columns</span>
                </label>
                <span className="text-[10px] font-bold text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/20">
                  {colSnap?.selectedColumns?.length ?? 0} Selected ({colSnap?.selectedColumns?.join(', ') || 'None'})
                </span>
              </div>

              {pnlConfig.columnLeg?.enabled && (
                <div className="space-y-3 text-xs">
                  <div>
                    <label className="block text-slate-400 font-semibold text-[11px] mb-1">
                      Column Selection
                    </label>
                    <select
                      value={pnlConfig.columnLeg?.selection || 'both'}
                      onChange={(e) =>
                        handleUpdateColumnLeg({ selection: e.target.value as ColumnLegSelection })
                      }
                      className="w-full rounded-lg bg-[#080B12] border border-[#232D3F] px-2.5 py-1.5 text-slate-200 font-medium"
                    >
                      <option value="col1">Predicted Top Column #1 Only</option>
                      <option value="col2">Predicted Top Column #2 Only</option>
                      <option value="both">Both Top 2 Predicted Columns</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-slate-400 font-semibold text-[11px] mb-1">
                      Stake / Column ({symbol})
                    </label>
                    <input
                      type="number"
                      min="1"
                      value={pnlConfig.columnLeg?.stakePerColumn ?? 50}
                      onChange={(e) =>
                        handleUpdateColumnLeg({ stakePerColumn: Math.max(1, Number(e.target.value)) })
                      }
                      className="w-full rounded-lg bg-[#080B12] border border-[#232D3F] px-2.5 py-1.5 text-slate-100 font-bold"
                    />
                  </div>

                  <div className="pt-2 border-t border-[#232D3F]/60 text-[11px] flex justify-between text-slate-400 font-mono">
                    <span>Column Exposure:</span>
                    <strong className="text-amber-300">
                      {formatCurrencyNeutral(colSnap?.totalExposure ?? 0, currency)}
                    </strong>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODE 3 — COLOR ONLY */}
      {mode === 'COLOR_ONLY' && (
        <div className="rounded-xl bg-[#080B12] p-4 border border-[#232D3F] space-y-4">
          <h4 className="text-xs font-extrabold text-amber-400 uppercase tracking-wider flex items-center gap-2">
            <PieChart className="h-4 w-4" />
            Mode 3 — Color Only Bet Tracker
          </h4>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Color Status & Inputs */}
            <div className="rounded-xl bg-[#161D29] border border-[#232D3F] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-400 font-bold">PRE-SPIN Red/Black Prediction:</span>
                {colrSnap?.isTieSkipped ? (
                  <span className="rounded-md bg-amber-500/10 text-amber-400 px-2 py-0.5 text-xs font-bold border border-amber-500/30">
                    NO PREFERENCE / TIE (Skipped)
                  </span>
                ) : colrSnap?.selectedColor === 'RED' ? (
                  <span className="rounded-md bg-rose-950 text-rose-300 px-3 py-1 text-xs font-black border border-rose-600">
                    RED PREDICTED
                  </span>
                ) : (
                  <span className="rounded-md bg-slate-900 text-slate-200 px-3 py-1 text-xs font-black border border-slate-700">
                    BLACK PREDICTED
                  </span>
                )}
              </div>

              <div>
                <label className="block text-slate-400 font-bold text-xs mb-1">
                  Color Stake ({symbol})
                </label>
                <input
                  type="number"
                  min="1"
                  value={pnlConfig.colorLeg?.colorStake ?? 100}
                  onChange={(e) =>
                    handleUpdateColorLeg({ colorStake: Math.max(1, Number(e.target.value)) })
                  }
                  className="w-full rounded-xl bg-[#080B12] border border-[#232D3F] px-3 py-2 text-slate-100 font-extrabold text-sm"
                />
              </div>

              {colrSnap?.isTieSkipped && (
                <div className="p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/20 text-[11px] text-amber-300">
                  No valid color selection for this spin. Color leg exposure is ₹0.
                </div>
              )}
            </div>

            {/* Potential Return Box */}
            <div className="rounded-xl bg-[#161D29] border border-[#232D3F] p-4 flex flex-col justify-between space-y-3">
              <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                Hypothetical Exposure &amp; Potential Outcome
              </span>

              <div className="grid grid-cols-2 gap-2 text-xs font-mono">
                <div className="bg-[#080B12] p-2.5 rounded-lg border border-[#232D3F]">
                  <span className="text-[10px] text-slate-500 block">Color Exposure</span>
                  <span className="text-sm font-black text-amber-400">
                    {formatCurrencyNeutral(colrSnap?.totalExposure ?? 0, currency)}
                  </span>
                </div>
                <div className="bg-[#080B12] p-2.5 rounded-lg border border-[#232D3F]">
                  <span className="text-[10px] text-slate-500 block">Potential Return</span>
                  <span className="text-sm font-black text-emerald-400">
                    {formatCurrencyNeutral(colrSnap?.possibleReturn ?? 0, currency)}
                  </span>
                </div>
              </div>

              <div className="text-[11px] text-slate-400 flex justify-between border-t border-[#232D3F] pt-2 font-mono">
                <span>Potential Net Profit:</span>
                <strong className="text-emerald-400">
                  {formatCurrency(colrSnap?.possibleNetProfit ?? 0, currency)}
                </strong>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODE 4 — COMBINED */}
      {mode === 'COMBINED' && (
        <div className="space-y-4 rounded-xl bg-[#080B12] p-4 border border-[#232D3F]">
          <h4 className="text-xs font-extrabold text-amber-400 uppercase tracking-wider flex items-center gap-2">
            <PieChart className="h-4 w-4" />
            Mode 4 — Multi-Leg Combined Bet Configuration
          </h4>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
            {/* 1. Number Coverage Row */}
            <div
              className={`rounded-xl p-3 border space-y-2.5 transition-all ${
                pnlConfig.numberLeg?.enabled
                  ? 'bg-[#161D29] border-amber-500/40'
                  : 'bg-[#10151F]/40 border-[#232D3F] opacity-50'
              }`}
            >
              <div className="flex items-center justify-between border-b border-[#232D3F] pb-2">
                <label className="flex items-center gap-2 cursor-pointer text-xs font-extrabold text-slate-100">
                  <input
                    type="checkbox"
                    checked={!!pnlConfig.numberLeg?.enabled}
                    onChange={(e) => handleToggleLeg('numberLeg', e.target.checked)}
                    className="rounded accent-amber-500 h-4 w-4"
                  />
                  <span>NUMBERS</span>
                </label>
                <span className="text-[10px] font-bold text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded">
                  {numSnap?.candidateCount ?? 0} Pockets
                </span>
              </div>

              {pnlConfig.numberLeg?.enabled && (
                <div className="space-y-2 text-xs">
                  <div>
                    <label className="text-[10px] text-slate-400 block font-semibold">Source</label>
                    <select
                      value={pnlConfig.numberLeg?.source || 'follow_current'}
                      onChange={(e) =>
                        handleUpdateNumberLeg({ source: e.target.value as NumberLegSource })
                      }
                      className="w-full rounded-md bg-[#080B12] border border-[#232D3F] px-2 py-1 text-slate-200 text-[11px]"
                    >
                      <option value="follow_current">Current Filter ({evaluationTargetFilter})</option>
                      <option value="top18">Top 18 Shortlist</option>
                      <option value="min2">≥ 2 Theories</option>
                      <option value="min4">≥ 4 Theories</option>
                      <option value="all_applicable">All Applicable</option>
                    </select>
                  </div>

                  <div>
                    <label className="text-[10px] text-slate-400 block font-semibold">
                      Stake/Number ({symbol})
                    </label>
                    <input
                      type="number"
                      min="1"
                      value={pnlConfig.numberLeg?.stakePerNumber ?? 10}
                      onChange={(e) =>
                        handleUpdateNumberLeg({ stakePerNumber: Math.max(1, Number(e.target.value)) })
                      }
                      className="w-full rounded-md bg-[#080B12] border border-[#232D3F] px-2 py-1 text-slate-100 font-bold"
                    />
                  </div>

                  <div className="flex justify-between font-mono text-[11px] pt-1 border-t border-[#232D3F]/50">
                    <span className="text-slate-400">Exposure:</span>
                    <strong className="text-amber-400">
                      {formatCurrencyNeutral(numSnap?.totalExposure ?? 0, currency)}
                    </strong>
                  </div>
                </div>
              )}
            </div>

            {/* 2. Dozens Row */}
            <div
              className={`rounded-xl p-3 border space-y-2.5 transition-all ${
                pnlConfig.dozenLeg?.enabled
                  ? 'bg-[#161D29] border-amber-500/40'
                  : 'bg-[#10151F]/40 border-[#232D3F] opacity-50'
              }`}
            >
              <div className="flex items-center justify-between border-b border-[#232D3F] pb-2">
                <label className="flex items-center gap-2 cursor-pointer text-xs font-extrabold text-slate-100">
                  <input
                    type="checkbox"
                    checked={!!pnlConfig.dozenLeg?.enabled}
                    onChange={(e) => handleToggleLeg('dozenLeg', e.target.checked)}
                    className="rounded accent-amber-500 h-4 w-4"
                  />
                  <span>DOZENS</span>
                </label>
                <span className="text-[10px] font-bold text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded">
                  {dozSnap?.selectedDozens?.join(', ') || 'None'}
                </span>
              </div>

              {pnlConfig.dozenLeg?.enabled && (
                <div className="space-y-2 text-xs">
                  <div>
                    <label className="text-[10px] text-slate-400 block font-semibold">Selection</label>
                    <select
                      value={pnlConfig.dozenLeg?.selection || 'both'}
                      onChange={(e) =>
                        handleUpdateDozenLeg({ selection: e.target.value as DozenLegSelection })
                      }
                      className="w-full rounded-md bg-[#080B12] border border-[#232D3F] px-2 py-1 text-slate-200 text-[11px]"
                    >
                      <option value="dozen1">Top Dozen #1</option>
                      <option value="dozen2">Top Dozen #2</option>
                      <option value="both">Both Top 2 Dozens</option>
                    </select>
                  </div>

                  <div>
                    <label className="text-[10px] text-slate-400 block font-semibold">
                      Stake/Dozen ({symbol})
                    </label>
                    <input
                      type="number"
                      min="1"
                      value={pnlConfig.dozenLeg?.stakePerDozen ?? 50}
                      onChange={(e) =>
                        handleUpdateDozenLeg({ stakePerDozen: Math.max(1, Number(e.target.value)) })
                      }
                      className="w-full rounded-md bg-[#080B12] border border-[#232D3F] px-2 py-1 text-slate-100 font-bold"
                    />
                  </div>

                  <div className="flex justify-between font-mono text-[11px] pt-1 border-t border-[#232D3F]/50">
                    <span className="text-slate-400">Exposure:</span>
                    <strong className="text-amber-400">
                      {formatCurrencyNeutral(dozSnap?.totalExposure ?? 0, currency)}
                    </strong>
                  </div>
                </div>
              )}
            </div>

            {/* 3. Columns Row */}
            <div
              className={`rounded-xl p-3 border space-y-2.5 transition-all ${
                pnlConfig.columnLeg?.enabled
                  ? 'bg-[#161D29] border-amber-500/40'
                  : 'bg-[#10151F]/40 border-[#232D3F] opacity-50'
              }`}
            >
              <div className="flex items-center justify-between border-b border-[#232D3F] pb-2">
                <label className="flex items-center gap-2 cursor-pointer text-xs font-extrabold text-slate-100">
                  <input
                    type="checkbox"
                    checked={!!pnlConfig.columnLeg?.enabled}
                    onChange={(e) => handleToggleLeg('columnLeg', e.target.checked)}
                    className="rounded accent-amber-500 h-4 w-4"
                  />
                  <span>COLUMNS</span>
                </label>
                <span className="text-[10px] font-bold text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded">
                  {colSnap?.selectedColumns?.join(', ') || 'None'}
                </span>
              </div>

              {pnlConfig.columnLeg?.enabled && (
                <div className="space-y-2 text-xs">
                  <div>
                    <label className="text-[10px] text-slate-400 block font-semibold">Selection</label>
                    <select
                      value={pnlConfig.columnLeg?.selection || 'both'}
                      onChange={(e) =>
                        handleUpdateColumnLeg({ selection: e.target.value as ColumnLegSelection })
                      }
                      className="w-full rounded-md bg-[#080B12] border border-[#232D3F] px-2 py-1 text-slate-200 text-[11px]"
                    >
                      <option value="col1">Top Column #1</option>
                      <option value="col2">Top Column #2</option>
                      <option value="both">Both Top 2 Columns</option>
                    </select>
                  </div>

                  <div>
                    <label className="text-[10px] text-slate-400 block font-semibold">
                      Stake/Column ({symbol})
                    </label>
                    <input
                      type="number"
                      min="1"
                      value={pnlConfig.columnLeg?.stakePerColumn ?? 50}
                      onChange={(e) =>
                        handleUpdateColumnLeg({ stakePerColumn: Math.max(1, Number(e.target.value)) })
                      }
                      className="w-full rounded-md bg-[#080B12] border border-[#232D3F] px-2 py-1 text-slate-100 font-bold"
                    />
                  </div>

                  <div className="flex justify-between font-mono text-[11px] pt-1 border-t border-[#232D3F]/50">
                    <span className="text-slate-400">Exposure:</span>
                    <strong className="text-amber-400">
                      {formatCurrencyNeutral(colSnap?.totalExposure ?? 0, currency)}
                    </strong>
                  </div>
                </div>
              )}
            </div>

            {/* 4. Color Row */}
            <div
              className={`rounded-xl p-3 border space-y-2.5 transition-all ${
                pnlConfig.colorLeg?.enabled
                  ? 'bg-[#161D29] border-amber-500/40'
                  : 'bg-[#10151F]/40 border-[#232D3F] opacity-50'
              }`}
            >
              <div className="flex items-center justify-between border-b border-[#232D3F] pb-2">
                <label className="flex items-center gap-2 cursor-pointer text-xs font-extrabold text-slate-100">
                  <input
                    type="checkbox"
                    checked={!!pnlConfig.colorLeg?.enabled}
                    onChange={(e) => handleToggleLeg('colorLeg', e.target.checked)}
                    className="rounded accent-amber-500 h-4 w-4"
                  />
                  <span>COLOR</span>
                </label>
                <span className="text-[10px] font-bold text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded">
                  {colrSnap?.selectedColor || 'TIE'}
                </span>
              </div>

              {pnlConfig.colorLeg?.enabled && (
                <div className="space-y-2 text-xs">
                  <div>
                    <label className="text-[10px] text-slate-400 block font-semibold">
                      Predicted Color
                    </label>
                    <div className="py-1 px-2.5 rounded bg-[#080B12] border border-[#232D3F] text-[11px] font-bold text-slate-200">
                      {colrSnap?.isTieSkipped ? 'TIE (Skipped)' : colrSnap?.selectedColor}
                    </div>
                  </div>

                  <div>
                    <label className="text-[10px] text-slate-400 block font-semibold">
                      Color Stake ({symbol})
                    </label>
                    <input
                      type="number"
                      min="1"
                      value={pnlConfig.colorLeg?.colorStake ?? 100}
                      onChange={(e) =>
                        handleUpdateColorLeg({ colorStake: Math.max(1, Number(e.target.value)) })
                      }
                      className="w-full rounded-md bg-[#080B12] border border-[#232D3F] px-2 py-1 text-slate-100 font-bold"
                    />
                  </div>

                  <div className="flex justify-between font-mono text-[11px] pt-1 border-t border-[#232D3F]/50">
                    <span className="text-slate-400">Exposure:</span>
                    <strong className="text-amber-400">
                      {formatCurrencyNeutral(colrSnap?.totalExposure ?? 0, currency)}
                    </strong>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── TOTAL SPIN EXPOSURE BANNER ── */}
      <div className="flex flex-wrap items-center justify-between bg-gradient-to-r from-[#161D29] via-[#1A2332] to-[#161D29] p-4 rounded-xl border border-[#D4AF37]/40 shadow-lg">
        <div className="space-y-0.5">
          <span className="text-xs font-bold text-slate-400 uppercase tracking-wider block">
            Combined Total Exposure (Next Spin)
          </span>
          <div className="text-xs text-slate-300 font-mono flex flex-wrap gap-x-3 gap-y-0.5">
            {numSnap?.enabled && <span>NUMBER EXPOSURE: <strong className="text-amber-400">{formatCurrencyNeutral(numSnap.totalExposure, currency)}</strong></span>}
            {dozSnap?.enabled && <span>DOZEN EXPOSURE: <strong className="text-amber-400">{formatCurrencyNeutral(dozSnap.totalExposure, currency)}</strong></span>}
            {colSnap?.enabled && <span>COLUMN EXPOSURE: <strong className="text-amber-400">{formatCurrencyNeutral(colSnap.totalExposure, currency)}</strong></span>}
            {colrSnap?.enabled && <span>COLOR EXPOSURE: <strong className="text-amber-400">{formatCurrencyNeutral(colrSnap.totalExposure, currency)}</strong></span>}
          </div>
        </div>

        <div className="text-right font-mono">
          <span className="text-xs text-slate-400 block">TOTAL SPIN STAKE</span>
          <span className="text-xl font-black text-amber-400">
            {formatCurrencyNeutral(totalExposure, currency)}
          </span>
        </div>
      </div>

      {/* ── LATEST SPIN OUTCOME SETTLEMENT BREAKDOWN ── */}
      {latestEval && latestEval.spinNumber && latestEval.pnlRecord && (() => {
        const pnlRec = latestEval.pnlRecord;
        return (
          <div className="rounded-xl bg-[#080B12] p-4 border border-[#232D3F] space-y-3">
            <div className="flex items-center justify-between border-b border-[#232D3F] pb-2">
              <span className="text-xs font-extrabold text-slate-200 uppercase tracking-wide flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                Latest Spin Settlement Breakdown: Spin #{latestEval.spinIndex} (Result: {latestEval.spinNumber})
              </span>
              <span
                className={`px-2.5 py-0.5 rounded text-xs font-black font-mono border ${
                  pnlRec.spinNetPnl > 0
                    ? 'bg-emerald-950 text-emerald-300 border-emerald-500'
                    : pnlRec.spinNetPnl < 0
                    ? 'bg-rose-950 text-rose-300 border-rose-500'
                    : 'bg-slate-800 text-slate-300 border-slate-700'
                }`}
              >
                Net P&amp;L: {formatCurrency(pnlRec.spinNetPnl, currency)}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-xs font-mono">
              {/* Number Leg Result */}
              {pnlRec.numberSettlement?.enabled && (
                <div className="p-2.5 rounded-lg bg-[#161D29] border border-[#232D3F]">
                  <div className="flex justify-between text-[11px] mb-1">
                    <span className="text-slate-400 font-bold">Number Leg</span>
                    <span className={pnlRec.numberSettlement.isHit ? 'text-emerald-400 font-bold' : 'text-rose-400'}>
                      {pnlRec.numberSettlement.isHit ? 'WIN ✓' : 'LOSS ✗'}
                    </span>
                  </div>
                  <div className="text-[10px] text-slate-400 flex justify-between">
                    <span>Stake: {formatCurrencyNeutral(pnlRec.numberSettlement.exposure, currency)}</span>
                    <span>Return: {formatCurrencyNeutral(pnlRec.numberSettlement.returnAmount, currency)}</span>
                  </div>
                </div>
              )}

              {/* Dozen Leg Result */}
              {pnlRec.dozenSettlement?.enabled && (
                <div className="p-2.5 rounded-lg bg-[#161D29] border border-[#232D3F]">
                  <div className="flex justify-between text-[11px] mb-1">
                    <span className="text-slate-400 font-bold">Dozen Leg</span>
                    <span className={pnlRec.dozenSettlement.winningDozens.length > 0 ? 'text-emerald-400 font-bold' : 'text-rose-400'}>
                      {pnlRec.dozenSettlement.winningDozens.length > 0 ? 'WIN ✓' : 'LOSS ✗'}
                    </span>
                  </div>
                  <div className="text-[10px] text-slate-400 flex justify-between">
                    <span>Stake: {formatCurrencyNeutral(pnlRec.dozenSettlement.exposure, currency)}</span>
                    <span>Return: {formatCurrencyNeutral(pnlRec.dozenSettlement.returnAmount, currency)}</span>
                  </div>
                </div>
              )}

              {/* Column Leg Result */}
              {pnlRec.columnSettlement?.enabled && (
                <div className="p-2.5 rounded-lg bg-[#161D29] border border-[#232D3F]">
                  <div className="flex justify-between text-[11px] mb-1">
                    <span className="text-slate-400 font-bold">Column Leg</span>
                    <span className={pnlRec.columnSettlement.winningColumns.length > 0 ? 'text-emerald-400 font-bold' : 'text-rose-400'}>
                      {pnlRec.columnSettlement.winningColumns.length > 0 ? 'WIN ✓' : 'LOSS ✗'}
                    </span>
                  </div>
                  <div className="text-[10px] text-slate-400 flex justify-between">
                    <span>Stake: {formatCurrencyNeutral(pnlRec.columnSettlement.exposure, currency)}</span>
                    <span>Return: {formatCurrencyNeutral(pnlRec.columnSettlement.returnAmount, currency)}</span>
                  </div>
                </div>
              )}

              {/* Color Leg Result */}
              {pnlRec.colorSettlement?.enabled && (
                <div className="p-2.5 rounded-lg bg-[#161D29] border border-[#232D3F]">
                  <div className="flex justify-between text-[11px] mb-1">
                    <span className="text-slate-400 font-bold">Color Leg ({pnlRec.colorSettlement.selectedColor})</span>
                    <span className={pnlRec.colorSettlement.isHit ? 'text-emerald-400 font-bold' : 'text-rose-400'}>
                      {pnlRec.colorSettlement.isTieSkipped ? 'SKIPPED' : pnlRec.colorSettlement.isHit ? 'WIN ✓' : 'LOSS ✗'}
                    </span>
                  </div>
                  <div className="text-[10px] text-slate-400 flex justify-between">
                    <span>Stake: {formatCurrencyNeutral(pnlRec.colorSettlement.exposure, currency)}</span>
                    <span>Return: {formatCurrencyNeutral(pnlRec.colorSettlement.returnAmount, currency)}</span>
                  </div>
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {/* ── 4 AUTHORITATIVE FINANCIAL ACCOUNTING CARDS ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {/* Card 1: TOTAL STAKED */}
        <div className="rounded-xl bg-[#161D29] p-4 border border-[#232D3F] space-y-1">
          <span className="text-[10px] text-slate-400 font-extrabold uppercase tracking-wider block">
            TOTAL STAKED
          </span>
          <span className="text-xl font-black text-amber-400 font-mono">
            {formatCurrencyNeutral(pnlSummary?.totalStakedAllSpins ?? 0, currency)}
          </span>
          <span className="text-[10px] text-slate-500 block">
            Sum of all historical spin stakes
          </span>
        </div>

        {/* Card 2: TOTAL RETURNED */}
        <div className="rounded-xl bg-[#161D29] p-4 border border-[#232D3F] space-y-1">
          <span className="text-[10px] text-slate-400 font-extrabold uppercase tracking-wider block">
            TOTAL RETURNED
          </span>
          <span className="text-xl font-black text-cyan-400 font-mono">
            {formatCurrencyNeutral(pnlSummary?.totalReturnedAllSpins ?? 0, currency)}
          </span>
          <span className="text-[10px] text-slate-500 block">
            Sum of gross payout returns
          </span>
        </div>

        {/* Card 3: CUMULATIVE NET P&L */}
        <div
          className={`rounded-xl p-4 border space-y-1 ${
            (pnlSummary?.cumulativePnl ?? 0) > 0
              ? 'bg-emerald-950/30 border-emerald-500/50'
              : (pnlSummary?.cumulativePnl ?? 0) < 0
              ? 'bg-rose-950/30 border-rose-500/50'
              : 'bg-[#161D29] border-[#232D3F]'
          }`}
        >
          <span className="text-[10px] text-slate-400 font-extrabold uppercase tracking-wider block">
            CUMULATIVE NET
          </span>
          <span
            className={`text-xl font-black font-mono ${
              (pnlSummary?.cumulativePnl ?? 0) > 0
                ? 'text-emerald-400'
                : (pnlSummary?.cumulativePnl ?? 0) < 0
                ? 'text-rose-400'
                : 'text-slate-300'
            }`}
          >
            {formatCurrency(pnlSummary?.cumulativePnl ?? 0, currency)}
          </span>
          <span className="text-[10px] text-slate-400 block font-mono">
            Returned - Staked = {formatCurrency(pnlSummary?.cumulativePnl ?? 0, currency)}
          </span>
        </div>

        {/* Card 4: TRACKING BALANCE & MAX DRAWDOWN */}
        <div className="rounded-xl bg-[#161D29] p-4 border border-[#D4AF37]/40 space-y-1">
          <span className="text-[10px] text-slate-400 font-extrabold uppercase tracking-wider block">
            TRACKING BALANCE
          </span>
          <span className="text-xl font-black text-slate-100 font-mono">
            {formatCurrencyNeutral(pnlSummary?.currentBankroll ?? pnlConfig.startingBankroll ?? 10000, currency)}
          </span>
          <div className="flex justify-between items-center text-[10px] text-slate-400 pt-0.5 border-t border-[#232D3F] font-mono">
            <span>Start: {formatCurrencyNeutral(pnlConfig.startingBankroll || 10000, currency)}</span>
            <span className="text-rose-400">Max DD: {formatCurrencyNeutral(pnlSummary?.maxDrawdown ?? 0, currency)}</span>
          </div>
        </div>
      </div>

      {/* ── SESSION COMPONENT PERFORMANCE SUMMARY GRID ── */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {/* Retention & Coverage Info Card */}
        <div className="rounded-xl bg-[#161D29] p-3 border border-[#232D3F]">
          <span className="text-[10px] text-slate-400 block font-bold uppercase tracking-wider">
            Candidate Coverage
          </span>
          <span className="text-sm font-black text-cyan-300 font-mono">
            {((performanceStats.candidateCoverage ?? (18 / 37)) * 100).toFixed(1)}%
          </span>
          <span className="text-[10px] text-slate-500 block font-mono">
            Retention: {((performanceStats.setRetentionRate ?? 1.0) * 100).toFixed(1)}%
          </span>
        </div>

        {/* Number Leg P&L */}
        <div className="rounded-xl bg-[#161D29] p-3 border border-[#232D3F]">
          <span className="text-[10px] text-slate-400 block font-bold uppercase tracking-wider">
            Number Leg P&amp;L
          </span>
          <span className={`text-sm font-black ${(pnlSummary?.numberPnl?.netPnl ?? 0) >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
            {formatCurrency(pnlSummary?.numberPnl?.netPnl ?? 0, currency)}
          </span>
          <span className="text-[10px] text-slate-500 block font-mono">
            {pnlSummary?.numberPnl?.wins ?? 0} Wins / {pnlSummary?.numberPnl?.losses ?? 0} Losses
          </span>
        </div>

        {/* Dozen Leg P&L */}
        <div className="rounded-xl bg-[#161D29] p-3 border border-[#232D3F]">
          <span className="text-[10px] text-slate-400 block font-bold uppercase tracking-wider">
            Dozen Leg P&amp;L
          </span>
          <span className={`text-sm font-black ${(pnlSummary?.dozenPnl?.netPnl ?? 0) >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
            {formatCurrency(pnlSummary?.dozenPnl?.netPnl ?? 0, currency)}
          </span>
          <span className="text-[10px] text-slate-500 block font-mono">
            {pnlSummary?.dozenPnl?.wins ?? 0} Wins / {pnlSummary?.dozenPnl?.losses ?? 0} Losses
          </span>
        </div>

        {/* Column Leg P&L */}
        <div className="rounded-xl bg-[#161D29] p-3 border border-[#232D3F]">
          <span className="text-[10px] text-slate-400 block font-bold uppercase tracking-wider">
            Column Leg P&amp;L
          </span>
          <span className={`text-sm font-black ${(pnlSummary?.columnPnl?.netPnl ?? 0) >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
            {formatCurrency(pnlSummary?.columnPnl?.netPnl ?? 0, currency)}
          </span>
          <span className="text-[10px] text-slate-500 block font-mono">
            {pnlSummary?.columnPnl?.wins ?? 0} Wins / {pnlSummary?.columnPnl?.losses ?? 0} Losses
          </span>
        </div>

        {/* Color Leg P&L */}
        <div className="rounded-xl bg-[#161D29] p-3 border border-[#232D3F]">
          <span className="text-[10px] text-slate-400 block font-bold uppercase tracking-wider">
            Color Leg P&amp;L
          </span>
          <span className={`text-sm font-black ${(pnlSummary?.colorPnl?.netPnl ?? 0) >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
            {formatCurrency(pnlSummary?.colorPnl?.netPnl ?? 0, currency)}
          </span>
          <span className="text-[10px] text-slate-500 block font-mono">
            {pnlSummary?.colorPnl?.wins ?? 0} Wins / {pnlSummary?.colorPnl?.losses ?? 0} Losses
          </span>
        </div>
      </div>

      {/* ── Financial Configuration Drawer / Modal ── */}
      {showConfigModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="w-full max-w-xl rounded-2xl bg-[#161D29] border border-[#D4AF37]/40 p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#232D3F] pb-3">
              <h3 className="text-base font-black text-slate-100 flex items-center gap-2">
                <SlidersHorizontal className="h-5 w-5 text-[#D4AF37]" />
                Configure P&amp;L &amp; Bet Settlement Rules
              </h3>
              <button
                onClick={() => setShowConfigModal(false)}
                className="text-slate-400 hover:text-slate-200"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {validationError && (
              <div className="rounded-xl border border-rose-500/40 bg-rose-950/30 p-3 text-xs font-bold text-rose-300 flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
                <span>{validationError}</span>
              </div>
            )}

            <form onSubmit={handleSaveConfig} className="space-y-4 text-xs">
              {/* Preset Switcher */}
              <div>
                <label className="block text-slate-400 font-bold mb-1">Rule Preset</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setFormPreset('STANDARD_ROULETTE')}
                    className={`py-2 px-3 rounded-xl border text-xs font-bold transition-all ${
                      formPreset === 'STANDARD_ROULETTE'
                        ? 'bg-amber-500/20 text-amber-300 border-amber-500'
                        : 'bg-[#080B12] text-slate-400 border-[#232D3F]'
                    }`}
                  >
                    Standard Roulette Preset (35:1 Straight, 2:1 Dozen/Col, 1:1 Color)
                  </button>
                  <button
                    type="button"
                    onClick={() => setFormPreset('CUSTOM')}
                    className={`py-2 px-3 rounded-xl border text-xs font-bold transition-all ${
                      formPreset === 'CUSTOM'
                        ? 'bg-amber-500/20 text-amber-300 border-amber-500'
                        : 'bg-[#080B12] text-slate-400 border-[#232D3F]'
                    }`}
                  >
                    Custom Payout Rules
                  </button>
                </div>
              </div>

              {/* Game Name & Currency & Balance */}
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-slate-400 font-bold mb-1">Game Name</label>
                  <input
                    type="text"
                    value={formGameName}
                    onChange={(e) => setFormGameName(e.target.value)}
                    className="w-full rounded-xl bg-[#080B12] border border-[#232D3F] px-3 py-2 text-slate-100 font-semibold"
                  />
                </div>

                <div>
                  <label className="block text-slate-400 font-bold mb-1">Currency</label>
                  <select
                    value={formCurrency}
                    onChange={(e) => setFormCurrency(e.target.value)}
                    className="w-full rounded-xl bg-[#080B12] border border-[#232D3F] px-3 py-2 text-slate-100 font-semibold cursor-pointer"
                  >
                    <option value="INR">INR (₹)</option>
                    <option value="USD">USD ($)</option>
                    <option value="EUR">EUR (€)</option>
                    <option value="GBP">GBP (£)</option>
                    <option value="CAD">CAD (C$)</option>
                    <option value="AUD">AUD (A$)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-slate-400 font-bold mb-1">Starting Balance</label>
                  <input
                    type="number"
                    min="1"
                    value={formBankroll}
                    onChange={(e) => setFormBankroll(e.target.value)}
                    className="w-full rounded-xl bg-[#080B12] border border-[#232D3F] px-3 py-2 text-slate-100 font-bold"
                  />
                </div>
              </div>

              {/* Custom Multipliers (if CUSTOM preset selected) */}
              {formPreset === 'CUSTOM' && (
                <div className="space-y-3 border-t border-[#232D3F] pt-3">
                  <h4 className="font-extrabold text-amber-400 text-xs">Custom Multiplier Rules</h4>
                  
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-slate-400 text-[11px] font-semibold mb-1">Number Payout Multiplier &amp; Format</label>
                      <div className="flex gap-2">
                        <input
                          type="number"
                          value={formNumPayout}
                          onChange={(e) => setFormNumPayout(e.target.value)}
                          className="w-1/2 rounded-lg bg-[#080B12] border border-[#232D3F] px-2 py-1.5 text-slate-100 font-bold"
                        />
                        <select
                          value={formNumFormat}
                          onChange={(e) => setFormNumFormat(e.target.value as PayoutFormat)}
                          className="w-1/2 rounded-lg bg-[#080B12] border border-[#232D3F] px-2 py-1.5 text-slate-200 text-[11px]"
                        >
                          <option value="net_winnings">X:1 Net Winnings</option>
                          <option value="total_return">X× Total Return</option>
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="block text-slate-400 text-[11px] font-semibold mb-1">Dozen Payout Multiplier &amp; Format</label>
                      <div className="flex gap-2">
                        <input
                          type="number"
                          value={formDozPayout}
                          onChange={(e) => setFormDozPayout(e.target.value)}
                          className="w-1/2 rounded-lg bg-[#080B12] border border-[#232D3F] px-2 py-1.5 text-slate-100 font-bold"
                        />
                        <select
                          value={formDozFormat}
                          onChange={(e) => setFormDozFormat(e.target.value as PayoutFormat)}
                          className="w-1/2 rounded-lg bg-[#080B12] border border-[#232D3F] px-2 py-1.5 text-slate-200 text-[11px]"
                        >
                          <option value="net_winnings">X:1 Net Winnings</option>
                          <option value="total_return">X× Total Return</option>
                        </select>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Actions */}
              <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#232D3F]">
                <button
                  type="button"
                  onClick={() => setShowConfigModal(false)}
                  className="px-4 py-2 rounded-xl font-semibold text-slate-300 bg-slate-800 hover:bg-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl font-bold text-slate-950 bg-[#D4AF37] hover:bg-amber-400 shadow-md"
                >
                  Save Rules
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
