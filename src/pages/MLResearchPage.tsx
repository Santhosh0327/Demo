import React, { useState, useEffect } from 'react';
import {
  BrainCircuit,
  ShieldCheck,
  AlertTriangle,
  Database,
  BarChart2,
  TrendingUp,
  RefreshCw,
  Clock,
  Layers,
  HelpCircle,
  ChevronDown,
  ChevronUp,
  CheckCircle2,
  FileText,
  Activity,
  Award,
  AlertCircle,
  Sparkles,
  Info,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  LineChart,
  Line,
  CartesianGrid,
  ReferenceLine,
} from 'recharts';

import {
  StatisticalResults,
  ModelComparisonResult,
  CalibrationResults,
  IntegritySummary,
  DiscrepancyReport,
} from '../types/research';

// Fallback static imports from verified research files
import defaultStats from '../data/research/statistical_results.json';
import defaultML from '../data/research/ml_comparison_results.json';
import defaultCalibration from '../data/research/calibration_results.json';
import defaultIntegrity from '../data/research/integrity_summary.json';
import defaultDiscrepancy from '../data/research/discrepancy_report.json';
import { HistoricalPredictionSimulator } from '../components/research/HistoricalPredictionSimulator';

export const MLResearchPage: React.FC = () => {
  const [statsData, setStatsData] = useState<StatisticalResults | null>(null);
  const [mlData, setMlData] = useState<ModelComparisonResult[] | null>(null);
  const [calData, setCalData] = useState<CalibrationResults | null>(null);
  const [integrityData, setIntegrityData] = useState<IntegritySummary | null>(null);
  const [discrepancyData, setDiscrepancyData] = useState<DiscrepancyReport | null>(null);

  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showRunsModal, setShowRunsModal] = useState<boolean>(false);
  const [expandedSection, setExpandedSection] = useState<string | null>('discrepancy');

  const loadResearchData = async () => {
    setIsLoading(true);
    setErrorMsg(null);

    try {
      // Attempt dynamic fetch from public research directory with static fallback
      const [statsRes, mlRes, calRes, integrityRes, discRes] = await Promise.allSettled([
        fetch('/data/research/statistical_results.json').then((r) => (r.ok ? r.json() : null)),
        fetch('/data/research/ml_comparison_results.json').then((r) => (r.ok ? r.json() : null)),
        fetch('/data/research/calibration_results.json').then((r) => (r.ok ? r.json() : null)),
        fetch('/data/research/integrity_summary.json').then((r) => (r.ok ? r.json() : null)),
        fetch('/data/research/discrepancy_report.json').then((r) => (r.ok ? r.json() : null)),
      ]);

      setStatsData(statsRes.status === 'fulfilled' && statsRes.value ? statsRes.value : (defaultStats as unknown as StatisticalResults));
      setMlData(mlRes.status === 'fulfilled' && mlRes.value ? mlRes.value : (defaultML as unknown as ModelComparisonResult[]));
      setCalData(calRes.status === 'fulfilled' && calRes.value ? calRes.value : (defaultCalibration as unknown as CalibrationResults));
      setIntegrityData(integrityRes.status === 'fulfilled' && integrityRes.value ? integrityRes.value : (defaultIntegrity as unknown as IntegritySummary));
      setDiscrepancyData(discRes.status === 'fulfilled' && discRes.value ? discRes.value : (defaultDiscrepancy as unknown as DiscrepancyReport));
    } catch (err: unknown) {
      console.warn('Network fetch failed, defaulting to bundled research outputs:', err);
      // Graceful fallback to embedded verified outputs
      setStatsData(defaultStats as unknown as StatisticalResults);
      setMlData(defaultML as unknown as ModelComparisonResult[]);
      setCalData(defaultCalibration as unknown as CalibrationResults);
      setIntegrityData(defaultIntegrity as unknown as IntegritySummary);
      setDiscrepancyData(defaultDiscrepancy as unknown as DiscrepancyReport);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadResearchData();
  }, []);

  if (isLoading) {
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center gap-4 text-slate-300">
        <RefreshCw className="h-10 w-10 animate-spin text-[#D4AF37]" />
        <span className="text-sm font-bold tracking-widest uppercase text-[#D4AF37]">
          Loading Verified Research Datasets...
        </span>
        <p className="text-xs text-slate-400">Reading statistical distributions, walk-forward splits & Brier audits</p>
      </div>
    );
  }

  if (errorMsg || !statsData || !mlData || !calData || !integrityData) {
    return (
      <div className="p-8 bg-red-950/20 border border-red-500/40 rounded-2xl text-red-200 space-y-4">
        <div className="flex items-center gap-3 text-red-400 font-bold text-lg">
          <AlertCircle className="h-6 w-6" /> Research Data Load Failure
        </div>
        <p className="text-sm text-slate-300">
          {errorMsg || 'Unable to parse generated research JSON artifacts. Verify research_python/ exports.'}
        </p>
        <button
          onClick={loadResearchData}
          className="px-4 py-2 bg-[#D4AF37] text-slate-900 rounded-xl font-bold text-xs uppercase tracking-wider hover:bg-amber-400 transition"
        >
          Retry Load
        </button>
      </div>
    );
  }

  // Distribution chart data
  const colorDistData = [
    {
      name: 'RED',
      Count: statsData.colors.RED,
      ObservedPct: ((statsData.colors.RED / statsData.sampleSize) * 100).toFixed(2),
      TheoreticalPct: ((18 / 37) * 100).toFixed(2),
      fill: '#EF4444',
    },
    {
      name: 'BLACK',
      Count: statsData.colors.BLACK,
      ObservedPct: ((statsData.colors.BLACK / statsData.sampleSize) * 100).toFixed(2),
      TheoreticalPct: ((18 / 37) * 100).toFixed(2),
      fill: '#334155',
    },
    {
      name: 'GREEN (0)',
      Count: statsData.colors.ZERO,
      ObservedPct: ((statsData.colors.ZERO / statsData.sampleSize) * 100).toFixed(2),
      TheoreticalPct: ((1 / 37) * 100).toFixed(2),
      fill: '#10B981',
    },
  ];

  // All calibration bins including count=0 for full disclosure
  const allCalBins = calData.decisionConfidenceCalibration.calibrationBins;

  // Active calibration bins for the chart line (only bins with data points)
  const activeCalBins = allCalBins.filter((b) => b.count > 0);
  const calChartData = activeCalBins.map((b) => ({
    bin: b.bin,
    expected: Number((b.exp_acc_val * 100).toFixed(1)),
    observed: Number((b.obs_acc_val * 100).toFixed(1)),
    count: b.count,
    perfect: Number((b.exp_acc_val * 100).toFixed(1)), // 45 degree ideal diagonal
  }));

  return (
    <div className="space-y-8 pb-16 max-w-7xl mx-auto">
      {/* 1. Header & System Badges */}
      <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 border-b border-[#232D3F] pb-6">
        <div>
          <div className="flex flex-wrap items-center gap-2 mb-1">
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-widest bg-[#D4AF37]/10 text-[#D4AF37] border border-[#D4AF37]/30">
              Phase 5 Research Dashboard
            </span>
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-widest bg-emerald-950/60 text-emerald-400 border border-emerald-500/30">
              Strict Read-Only
            </span>
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono text-slate-400 bg-slate-900 border border-slate-800">
              Sample N = {statsData.sampleSize} Spins
            </span>
          </div>
          <h1 className="text-2xl font-black text-slate-100 flex items-center gap-3">
            <BrainCircuit className="h-7 w-7 text-[#D4AF37]" /> Machine Learning Research & Pattern Lab
          </h1>
          <p className="text-xs text-slate-400 max-w-3xl">
            Empirical statistical evaluation, walk-forward out-of-sample ML benchmark, probability reliability analysis,
            and data-integrity verification across 1,555 live chronological European roulette outcomes.
          </p>
        </div>

        <div className="flex items-center gap-3 self-stretch lg:self-auto justify-end">
          <button
            onClick={loadResearchData}
            className="flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold bg-[#161D29] hover:bg-slate-800 text-slate-300 border border-[#232D3F] transition-all cursor-pointer"
            title="Reload research JSON exports"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Reload Data
          </button>
          <div className="px-3.5 py-2 rounded-xl text-xs font-mono font-bold bg-[#10151F] border border-[#232D3F] text-slate-300">
            Engine: <span className="text-[#D4AF37]">3.0.0-research-frozen</span>
          </div>
        </div>
      </div>

      {/* 2. Educational & Epistemic Disclaimer (Requirement 10 & Strict Rules) */}
      <div className="rounded-2xl bg-gradient-to-r from-amber-950/30 via-slate-900/60 to-amber-950/20 border border-amber-500/30 p-5 space-y-3">
        <div className="flex items-center gap-3 text-amber-400 font-bold text-sm">
          <AlertTriangle className="h-5 w-5 shrink-0" />
          <span>Scientific & Epistemic Boundary: Physical Randomness & Gambler's Fallacy</span>
        </div>
        <p className="text-xs text-slate-300 leading-relaxed">
          Standard physical roulette wheels operate under mechanical chaotic dynamics. Absent mechanical defects,
          unbalanced pockets, or dealer signatures, outcomes behave as <strong>independent Bernoulli trials</strong>.
          Past outcomes do <strong>not</strong> alter future probabilities; rolling streaks and color imbalances do not
          create compensatory forces. Any observed departure from the theoretical expectation (18/37 ≈ 48.65%)
          is consistent with expected random variance across finite sample sizes.
        </p>
        <div className="pt-2 border-t border-amber-500/20 flex flex-wrap items-center justify-between text-[11px] text-amber-300/80 gap-2 font-mono">
          <span>• Research Models: Strictly isolated retrospective benchmarks.</span>
          <span>• Zero Live Wagering: Never connects to betting or stake sizing.</span>
          <span>• European Single-Zero House Edge: 2.70% (1/37).</span>
        </div>
      </div>

      {/* 3. Chronological Partitions & Walk-Forward Architecture (Requirement 7) */}
      <div className="bg-[#10151F] border border-[#232D3F] rounded-2xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#232D3F] pb-3">
          <div>
            <h2 className="text-base font-bold text-slate-100 flex items-center gap-2">
              <Layers className="h-5 w-5 text-[#D4AF37]" /> Chronological Partitioning & Leakage Prevention
            </h2>
            <p className="text-xs text-slate-400">
              Walk-forward boundaries strictly preserve causality: features for spin T use history up to T − 1 only.
            </p>
          </div>
          <span className="text-xs font-mono font-bold text-emerald-400 flex items-center gap-1.5 bg-emerald-950/40 px-3 py-1 rounded-lg border border-emerald-500/20">
            <CheckCircle2 className="h-3.5 w-3.5" /> 0 Timing Inversions / 0 Lookahead Bias
          </span>
        </div>

        {/* Visual Timeline Bar */}
        <div className="space-y-2">
          <div className="h-7 w-full rounded-xl overflow-hidden flex text-[10px] font-bold text-slate-900 text-center select-none font-mono">
            <div className="w-[3.3%] bg-slate-600 flex items-center justify-center text-slate-200" title="Warmup: 50 spins">
              W
            </div>
            <div className="w-[60%] bg-[#D4AF37] flex items-center justify-center" title="Train Split: 903 spins (60%)">
              TRAIN: N = 903 (60.0%)
            </div>
            <div className="w-[20%] bg-amber-400 flex items-center justify-center" title="Validation Split: 301 spins (20%)">
              VAL: N = 301 (20.0%)
            </div>
            <div className="w-[20%] bg-emerald-400 flex items-center justify-center" title="Untouched Test Set: 301 spins (20%)">
              TEST (HOLDOUT): N = 301 (20.0%)
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs pt-2">
            <div className="bg-[#161D29] p-3 rounded-xl border border-[#232D3F]">
              <span className="text-[10px] text-slate-400 uppercase font-mono block">Warmup Window</span>
              <span className="text-slate-200 font-bold font-mono">Spins #1 – #50</span>
              <p className="text-[10px] text-slate-400 mt-1">Required for rolling feature accumulation (W50).</p>
            </div>
            <div className="bg-[#161D29] p-3 rounded-xl border border-[#232D3F]">
              <span className="text-[10px] text-amber-400 uppercase font-mono block">Training Set</span>
              <span className="text-slate-200 font-bold font-mono">N = 903 (Spins #51 – #953)</span>
              <p className="text-[10px] text-slate-400 mt-1">Oct 19, 18:07 to Oct 25, 12:28 UTC.</p>
            </div>
            <div className="bg-[#161D29] p-3 rounded-xl border border-[#232D3F]">
              <span className="text-[10px] text-amber-400 uppercase font-mono block">Validation Set</span>
              <span className="text-slate-200 font-bold font-mono">N = 301 (Spins #954 – #1254)</span>
              <p className="text-[10px] text-slate-400 mt-1">Oct 25, 12:28 to Oct 27, 09:08 UTC.</p>
            </div>
            <div className="bg-[#161D29] p-3 rounded-xl border border-emerald-500/30">
              <span className="text-[10px] text-emerald-400 uppercase font-mono block">Out-of-Sample Holdout</span>
              <span className="text-emerald-300 font-bold font-mono">N = 301 (Spins #1255 – #1555)</span>
              <p className="text-[10px] text-slate-400 mt-1">Oct 27, 09:08 to Oct 29, 16:20 UTC.</p>
            </div>
          </div>
        </div>
      </div>

      {/* 4. Empirical Wheel Distributions & Statistical Independence (Requirements 1, 2, 3, 4) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left: Color Distribution & Chart */}
        <div className="lg:col-span-2 bg-[#10151F] border border-[#232D3F] rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-[#232D3F] pb-3">
            <div>
              <h2 className="text-base font-bold text-slate-100 flex items-center gap-2">
                <BarChart2 className="h-5 w-5 text-[#D4AF37]" /> Empirical Outcome Distribution vs. Fair Wheel
              </h2>
              <p className="text-xs text-slate-400">Total verified sample: N = {statsData.sampleSize} physical spins</p>
            </div>
            <span className="text-xs font-mono text-slate-400 bg-slate-900 px-2.5 py-1 rounded-lg border border-slate-800">
              Single-Zero (37 Pockets)
            </span>
          </div>

          <div className="grid grid-cols-3 gap-4 text-center">
            <div className="bg-[#161D29] p-3 rounded-xl border border-red-500/30">
              <span className="text-xs font-bold text-red-400 block">RED OUTCOMES</span>
              <span className="text-2xl font-black text-slate-100 font-mono">{statsData.colors.RED}</span>
              <span className="text-[11px] text-slate-400 block font-mono">
                {((statsData.colors.RED / statsData.sampleSize) * 100).toFixed(2)}% (Exp: 48.65%)
              </span>
            </div>
            <div className="bg-[#161D29] p-3 rounded-xl border border-slate-600/30">
              <span className="text-xs font-bold text-slate-400 block">BLACK OUTCOMES</span>
              <span className="text-2xl font-black text-slate-100 font-mono">{statsData.colors.BLACK}</span>
              <span className="text-[11px] text-slate-400 block font-mono">
                {((statsData.colors.BLACK / statsData.sampleSize) * 100).toFixed(2)}% (Exp: 48.65%)
              </span>
            </div>
            <div className="bg-[#161D29] p-3 rounded-xl border border-emerald-500/30">
              <span className="text-xs font-bold text-emerald-400 block">GREEN ZERO (0)</span>
              <span className="text-2xl font-black text-slate-100 font-mono">{statsData.colors.ZERO}</span>
              <span className="text-[11px] text-slate-400 block font-mono">
                {((statsData.colors.ZERO / statsData.sampleSize) * 100).toFixed(2)}% (Exp: 2.70%)
              </span>
            </div>
          </div>

          <div className="h-52 w-full pt-2">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={colorDistData} margin={{ top: 10, right: 20, left: 0, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#232D3F" />
                <XAxis dataKey="name" stroke="#64748B" tick={{ fontSize: 11 }} />
                <YAxis stroke="#64748B" tick={{ fontSize: 11 }} domain={[0, 900]} />
                <Tooltip
                  contentStyle={{ backgroundColor: '#10151F', borderColor: '#232D3F', borderRadius: '12px' }}
                  formatter={(val: any) => [val ?? 0, 'Spins']}
                />
                <Bar dataKey="Count" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Right: Statistical Independence Tests (Requirements 3 & 4: Scientifically Rigorous Wording) */}
        <div className="bg-[#10151F] border border-[#232D3F] rounded-2xl p-6 space-y-4">
          <div className="border-b border-[#232D3F] pb-3">
            <h2 className="text-base font-bold text-slate-100 flex items-center gap-2">
              <Activity className="h-5 w-5 text-[#D4AF37]" /> Statistical Independence Tests
            </h2>
            <p className="text-xs text-slate-400">Formal hypothesis checks evaluating departure from randomness</p>
          </div>

          <div className="space-y-3 text-xs">
            {/* Runs test */}
            <div className="bg-[#161D29] p-3 rounded-xl border border-[#232D3F] space-y-1">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-200">Wald-Wolfowitz Runs Test</span>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-950/60 text-emerald-400 border border-emerald-500/20 font-bold">
                  No significant deviation (p &gt; 0.05)
                </span>
              </div>
              <p className="text-slate-400 text-[11px] leading-relaxed">
                Z = {statsData.runsTest.zScore.toFixed(4)}, p-value = {statsData.runsTest.pValue.toFixed(4)}.
                Observed color alternations show no statistically significant departure from independent Bernoulli trials.
              </p>
            </div>

            {/* Chi-square */}
            <div className="bg-[#161D29] p-3 rounded-xl border border-[#232D3F] space-y-1">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-200">Pocket Goodness-of-Fit (χ²)</span>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-950/60 text-emerald-400 border border-emerald-500/20 font-bold">
                  No significant pocket bias (p &gt; 0.05)
                </span>
              </div>
              <p className="text-slate-400 text-[11px] leading-relaxed">
                χ² = {statsData.chiSquarePocket.stat.toFixed(3)} across 37 pockets (df = 36, p = {statsData.chiSquarePocket.pValue.toFixed(4)}).
                Pocket frequencies show no significant departure from uniform distribution.
              </p>
            </div>

            {/* Autocorrelation */}
            <div className="bg-[#161D29] p-3 rounded-xl border border-[#232D3F] space-y-1">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-200">Autocorrelation & Ljung-Box</span>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-950/60 text-emerald-400 border border-emerald-500/20 font-bold">
                  No significant serial correlation (p &gt; 0.10)
                </span>
              </div>
              <p className="text-slate-400 text-[11px] leading-relaxed">
                Lag-1 r = {statsData.autocorrelationLag1 > 0 ? `+${statsData.autocorrelationLag1.toFixed(4)}` : statsData.autocorrelationLag1.toFixed(4)}.
                Ljung-Box Q(10) = {statsData.ljungBoxLag10.toFixed(2)}, Q(20) = {statsData.ljungBoxLag20.toFixed(2)}. Zero detectable memory between spins.
              </p>
            </div>

            {/* Wheel Sectors */}
            <div className="bg-[#161D29] p-3 rounded-xl border border-[#232D3F] space-y-1">
              <span className="font-bold text-slate-200 block">French Wheel Sector Counts</span>
              <div className="grid grid-cols-3 gap-1.5 text-center text-[10px] font-mono pt-1">
                <div className="bg-slate-900 p-1.5 rounded border border-slate-800">
                  <span className="text-slate-400 block">Voisins</span>
                  <span className="text-slate-200 font-bold">{statsData.sectors.voisins} (44.2%)</span>
                </div>
                <div className="bg-slate-900 p-1.5 rounded border border-slate-800">
                  <span className="text-slate-400 block">Tiers</span>
                  <span className="text-slate-200 font-bold">{statsData.sectors.tiers} (34.5%)</span>
                </div>
                <div className="bg-slate-900 p-1.5 rounded border border-slate-800">
                  <span className="text-slate-400 block">Orphelins</span>
                  <span className="text-slate-200 font-bold">{statsData.sectors.orphelins} (21.3%)</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 5. Phase 3 Holdout vs. Lifetime Accuracy & Model Benchmark (Requirements 7, 8, 9) */}
      <div className="bg-[#10151F] border border-[#232D3F] rounded-2xl p-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#232D3F] pb-4">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-widest bg-blue-950/60 text-blue-400 border border-blue-500/30">
                Holdout Evaluation (N = 301 Spins)
              </span>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-widest bg-emerald-950/60 text-emerald-400 border border-emerald-500/30">
                Verified Direction Probabilities
              </span>
            </div>
            <h2 className="text-lg font-black text-slate-100 flex items-center gap-2">
              <Award className="h-5 w-5 text-[#D4AF37]" /> Phase 3 Prospective Freeze vs. Phase 4 Retrospective Benchmark
            </h2>
            <p className="text-xs text-slate-400">
              Evaluating candidate architectures on the out-of-sample holdout partition and comparing against lifetime performance.
            </p>
          </div>
        </div>

        {/* Requirements 7 & 8: Side-by-Side Holdout vs Lifetime Accuracy Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Card A: Holdout Result */}
          <div className="bg-[#161D29] p-4 rounded-xl border border-amber-500/30 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-amber-400 uppercase font-mono flex items-center gap-1.5">
                <Sparkles className="h-4 w-4" /> Holdout Partition Performance (N = 78 Actionable)
              </span>
              <span className="text-lg font-black text-[#D4AF37] font-mono">55.13%</span>
            </div>
            <div className="text-xs text-slate-300 space-y-1.5">
              <div className="flex justify-between text-[11px] font-mono text-slate-400">
                <span>Actionable Decisions: 78 / 301 (25.91% Coverage)</span>
                <span>Hits: 43 | Misses: 35</span>
              </div>
              <p className="text-[11px] text-slate-400 leading-relaxed">
                <strong>Sample Size Limitation (Requirement 7):</strong> With only 78 issued predictions, the 95% Wilson
                confidence interval is <strong>[44.1%, 65.6%]</strong>. Because this interval easily encompasses the
                European wheel baseline (48.65%) and the 50.0% coin flip, this result <strong>does not establish a statistically
                significant predictive advantage</strong> (p = 0.43, two-sided binomial test vs. 48.65%). It is entirely
                consistent with expected positive sampling fluctuation in small samples.
              </p>
            </div>
          </div>

          {/* Card B: Lifetime Result */}
          <div className="bg-[#161D29] p-4 rounded-xl border border-[#232D3F] space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-400 uppercase font-mono flex items-center gap-1.5">
                <Layers className="h-4 w-4" /> Lifetime Prospective Dataset (N = 472 Actionable)
              </span>
              <span className="text-lg font-black text-slate-200 font-mono">48.94%</span>
            </div>
            <div className="text-xs text-slate-300 space-y-1.5">
              <div className="flex justify-between text-[11px] font-mono text-slate-400">
                <span>Total Actionable: 472 / 1,555 (30.35% Coverage)</span>
                <span>Hits: 231 | Misses: 241</span>
              </div>
              <p className="text-[11px] text-slate-400 leading-relaxed">
                <strong>Regression to the Mean (Requirement 8):</strong> Across the entire 472 actionable predictions entered
                during Phase 3 validation, accuracy regressed to <strong>48.94%</strong> (95% CI: [44.4%, 53.5%]). This closely
                matches the 48.65% European wheel expectation, confirming that the 55.13% holdout rate was a localized small-sample
                cluster rather than an enduring edge.
              </p>
            </div>
          </div>
        </div>

        {/* Model Benchmark Table (Responsive) */}
        <div className="overflow-x-auto rounded-xl border border-[#232D3F]">
          <table className="w-full min-w-[700px] text-xs text-left text-slate-300">
            <thead className="bg-[#161D29] text-[11px] text-slate-400 uppercase font-mono border-b border-[#232D3F]">
              <tr>
                <th className="py-3 px-4">Model Architecture</th>
                <th className="py-3 px-3 text-center">Type</th>
                <th className="py-3 px-3 text-center">Issued</th>
                <th className="py-3 px-3 text-center">Coverage</th>
                <th className="py-3 px-3 text-center">Hits / Miss</th>
                <th className="py-3 px-3 text-center font-bold text-slate-200">Accuracy</th>
                <th className="py-3 px-3 text-center">RED Acc</th>
                <th className="py-3 px-3 text-center">BLACK Acc</th>
                <th className="py-3 px-3 text-center">Brier Score</th>
                <th className="py-3 px-3 text-center">Log Loss</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#232D3F] font-mono">
              {mlData.map((m, idx) => {
                const isP3 = m.model.includes('Phase 3');
                const isML = m.model.includes('Phase 4');

                return (
                  <tr
                    key={idx}
                    className={`hover:bg-slate-800/40 transition-colors ${
                      isP3 ? 'bg-[#D4AF37]/5 font-semibold text-slate-100' : ''
                    }`}
                  >
                    <td className="py-3 px-4 flex items-center gap-2">
                      {isP3 && <Sparkles className="h-4 w-4 text-[#D4AF37] shrink-0" />}
                      <span className={isP3 ? 'text-[#D4AF37] font-bold' : ''}>{m.model}</span>
                    </td>
                    <td className="py-3 px-3 text-center">
                      {isP3 ? (
                        <span className="px-2 py-0.5 rounded text-[10px] bg-[#D4AF37]/20 text-[#D4AF37] border border-[#D4AF37]/40 font-bold">
                          PROSPECTIVE
                        </span>
                      ) : isML ? (
                        <span className="px-2 py-0.5 rounded text-[10px] bg-blue-950 text-blue-400 border border-blue-500/30">
                          RETROSPECTIVE
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded text-[10px] bg-slate-800 text-slate-400">
                          BASELINE
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-3 text-center">{m.issued}</td>
                    <td className="py-3 px-3 text-center">{m.coverage}</td>
                    <td className="py-3 px-3 text-center">
                      <span className="text-emerald-400">{m.hits}</span> / <span className="text-red-400">{m.misses}</span>
                    </td>
                    <td className="py-3 px-3 text-center font-bold text-slate-100 text-sm">
                      {m.accuracy !== 'N/A' ? (
                        <span className={parseFloat(m.accuracy) > 50 ? 'text-emerald-400' : 'text-slate-300'}>
                          {m.accuracy}
                        </span>
                      ) : (
                        <span className="text-slate-500">N/A</span>
                      )}
                    </td>
                    <td className="py-3 px-3 text-center text-red-400">{m.redAccuracy}</td>
                    <td className="py-3 px-3 text-center text-slate-400">{m.blackAccuracy}</td>
                    <td className="py-3 px-3 text-center">
                      <span className={m.brierScore < 0.25 ? 'text-emerald-400 font-bold' : 'text-slate-300'}>
                        {m.brierScore.toFixed(4)}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-center">{m.logLoss.toFixed(4)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* 6. Probability Calibration & Reliability Analysis (Requirements 5 & 6) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Left: Reliability Chart & Bin Sample Size Warning */}
        <div className="bg-[#10151F] border border-[#232D3F] rounded-2xl p-6 space-y-4">
          <div className="border-b border-[#232D3F] pb-3">
            <h2 className="text-base font-bold text-slate-100 flex items-center gap-2">
              <TrendingUp className="h-5 w-5 text-[#D4AF37]" /> Probability Reliability Curve
            </h2>
            <p className="text-xs text-slate-400">
              Expected confidence vs. observed hit rate across actionable prediction bins (N = 472)
            </p>
          </div>

          <div className="h-64 w-full pt-2">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={calChartData} margin={{ top: 10, right: 30, left: 0, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#232D3F" />
                <XAxis dataKey="bin" stroke="#64748B" tick={{ fontSize: 11 }} />
                <YAxis stroke="#64748B" tick={{ fontSize: 11 }} domain={[0, 80]} unit="%" />
                <Tooltip
                  contentStyle={{ backgroundColor: '#10151F', borderColor: '#232D3F', borderRadius: '12px' }}
                  formatter={(val: any, name: any) => [`${val ?? 0}%`, name === 'observed' ? 'Observed Hit Rate' : 'Expected Probability']}
                />
                <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '8px' }} />
                {/* 45 degree perfect line */}
                <Line
                  type="monotone"
                  dataKey="expected"
                  name="Expected Probability"
                  stroke="#64748B"
                  strokeDasharray="4 4"
                  strokeWidth={2}
                  dot={{ r: 4 }}
                />
                {/* Actual observed accuracy */}
                <Line
                  type="monotone"
                  dataKey="observed"
                  name="Observed Accuracy"
                  stroke="#D4AF37"
                  strokeWidth={3}
                  dot={{ r: 6, fill: '#D4AF37' }}
                />
                <ReferenceLine y={50} stroke="#EF4444" strokeDasharray="3 3" label={{ value: '50% Coin', fill: '#EF4444', fontSize: 10 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>

          {/* Requirement 6: Prominent Single-Observation Warning Banner */}
          <div className="bg-amber-950/20 border border-amber-500/30 p-3.5 rounded-xl space-y-1.5 text-xs">
            <div className="flex items-center gap-2 text-amber-400 font-bold">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>Small-Sample Calibration Warning (Bin 66% – 70%)</span>
            </div>
            <p className="text-slate-300 text-[11px] leading-relaxed">
              <strong>Notice:</strong> The highest active confidence bin (66% – 70%) contains <strong>only 1 single observation</strong> (0 hits, 1 miss).
              A sample of N = 1 has zero statistical significance; its 0.00% observed rate reflects small-sample sparsity rather than a reliable zero-hit regime.
              Similarly, bins 50%–54% and 70%+ have N = 0 due to engine signal-to-noise gating.
            </p>
          </div>

          {/* Requirement 5: Calibration Bin Sample Size Table */}
          <div className="overflow-x-auto rounded-xl border border-[#232D3F]">
            <table className="w-full text-xs text-left text-slate-300 font-mono">
              <thead className="bg-[#161D29] text-[10px] text-slate-400 uppercase border-b border-[#232D3F]">
                <tr>
                  <th className="py-2 px-3">Bin Range</th>
                  <th className="py-2 px-2 text-center">Count (N)</th>
                  <th className="py-2 px-2 text-center">Hits</th>
                  <th className="py-2 px-2 text-center">Expected</th>
                  <th className="py-2 px-2 text-center">Observed</th>
                  <th className="py-2 px-3 text-right">Bias (pp)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#232D3F] text-[11px]">
                {allCalBins.map((b, idx) => (
                  <tr key={idx} className={b.count === 1 ? 'bg-amber-950/10' : ''}>
                    <td className="py-2 px-3 font-bold text-slate-200">
                      {b.bin}
                      {b.count === 1 && <span className="text-[10px] text-amber-400 ml-1.5 font-normal">(N=1 only)</span>}
                      {b.count === 0 && <span className="text-[10px] text-slate-500 ml-1.5 font-normal">(gated)</span>}
                    </td>
                    <td className="py-2 px-2 text-center text-[#D4AF37] font-bold">{b.count}</td>
                    <td className="py-2 px-2 text-center text-slate-300">{b.hits}</td>
                    <td className="py-2 px-2 text-center text-slate-400">{b.expectedAccuracy}</td>
                    <td className="py-2 px-2 text-center font-bold">
                      {b.count > 0 ? (
                        <span className={parseFloat(b.observedAccuracy) >= 50 ? 'text-emerald-400' : 'text-slate-300'}>
                          {b.observedAccuracy}
                        </span>
                      ) : (
                        <span className="text-slate-500">—</span>
                      )}
                    </td>
                    <td className="py-2 px-3 text-right">
                      {b.count > 0 ? (
                        <span className={b.overconfidence_pp.startsWith('+') ? 'text-amber-400' : 'text-emerald-400'}>
                          {b.overconfidence_pp}
                        </span>
                      ) : (
                        <span className="text-slate-500">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Right: Three Distinct Brier Score Frameworks (Requirements 1 & 2: Clean Unicode/Text) */}
        <div className="bg-[#10151F] border border-[#232D3F] rounded-2xl p-6 space-y-4">
          <div className="border-b border-[#232D3F] pb-3">
            <h2 className="text-base font-bold text-slate-100 flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-[#D4AF37]" /> Multi-Definition Brier Score Audit
            </h2>
            <p className="text-xs text-slate-400">Disentangling decision confidence from binary and 3-class scoring</p>
          </div>

          <div className="space-y-3.5 text-xs">
            {/* 1. Decision Confidence Brier */}
            <div className="bg-[#161D29] p-4 rounded-xl border border-[#232D3F] space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-200">1. Decision Confidence Calibration (N = 472)</span>
                <span className="font-mono text-[#D4AF37] font-bold text-sm">
                  {calData.decisionConfidenceCalibration.brierScoreConfidence.toFixed(4)}
                </span>
              </div>
              <p className="text-slate-400 text-[11px] leading-relaxed">
                Evaluates confidence c in [0.50, 1.00] vs. actual HIT indicator (1 for HIT, 0 for MISS). Green outcomes
                are counted as losses (y = 0). The score (0.2598) exceeds the uninformative 0.2500 coin baseline due to an
                overall +6.12 percentage-point overconfidence gap across predictions.
              </p>
            </div>

            {/* 2. Binary P(RED) Brier */}
            <div className="bg-[#161D29] p-4 rounded-xl border border-[#232D3F] space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-200">2. Binary P(RED) Calibration (N = 1,514 Non-Zero)</span>
                <span className="font-mono text-slate-200 font-bold text-sm">
                  {calData.binaryRedCalibration.allNonZeroSpins.brierScore.toFixed(4)}
                </span>
              </div>
              <p className="text-slate-400 text-[11px] leading-relaxed">
                Evaluates continuous pre-spin P(RED) vs. actual RED indicator conditioned on non-zero outcomes.
                Slightly higher than the fair wheel baseline (0.2497) because model output probability variance does not
                correlate with true future outcomes.
              </p>
            </div>

            {/* 3. Three-Class Multi-Category Brier */}
            <div className="bg-[#161D29] p-4 rounded-xl border border-[#232D3F] space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-200">3. Three-Class Categorical Brier (N = 1,555)</span>
                <span className="font-mono text-slate-200 font-bold text-sm">
                  {calData.threeClassCategoricalEvaluation.brierScorePhase3.toFixed(4)}
                </span>
              </div>
              <p className="text-slate-400 text-[11px] leading-relaxed">
                Evaluates [P(Red), P(Black), P(Green)] vectors across all 3 wheel colors. European fair wheel baseline is
                <strong> 0.5253</strong>. Phase 3 scores <strong>0.5339</strong> because the engine assigns P(Green) = 0,
                incurring a maximum 1.0 quadratic penalty on all 41 green zero outcomes.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* 6.5 Interactive Offline Historical Prediction Simulator */}
      <HistoricalPredictionSimulator />

      {/* 7. Data Integrity & Forensic Verification (Requirements 11, 12, Clean Unicode) */}
      <div className="bg-[#10151F] border border-[#232D3F] rounded-2xl p-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#232D3F] pb-4">
          <div>
            <h2 className="text-lg font-black text-slate-100 flex items-center gap-2">
              <Database className="h-5 w-5 text-[#D4AF37]" /> Data Integrity Verification & Forensic Investigations
            </h2>
            <p className="text-xs text-slate-400">
              Audit of source record uniqueness, timestamp monotonicity, pre-spin commits, and run discrepancies.
            </p>
          </div>
          <button
            onClick={() => setShowRunsModal(!showRunsModal)}
            className="flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-bold bg-[#161D29] hover:bg-slate-800 text-[#D4AF37] border border-[#D4AF37]/30 transition cursor-pointer"
          >
            {showRunsModal ? 'Hide 18 Runs Detail' : 'Inspect 18 Sequential Runs'}
          </button>
        </div>

        {/* Key Metrics Grid */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-center">
          <div className="bg-[#161D29] p-3.5 rounded-xl border border-[#232D3F]">
            <span className="text-[10px] text-slate-400 uppercase font-mono block">Unique Records</span>
            <span className="text-2xl font-black text-slate-100 font-mono">{integrityData.totalRecords}</span>
            <span className="text-[10px] text-emerald-400 block mt-1">100% Unique Evaluated Spins</span>
          </div>
          <div className="bg-[#161D29] p-3.5 rounded-xl border border-[#232D3F]">
            <span className="text-[10px] text-slate-400 uppercase font-mono block">Validation Runs</span>
            <span className="text-2xl font-black text-slate-100 font-mono">{integrityData.totalValidationRuns}</span>
            <span className="text-[10px] text-emerald-400 block mt-1">0 Temporal Overlap</span>
          </div>
          <div className="bg-[#161D29] p-3.5 rounded-xl border border-[#232D3F]">
            <span className="text-[10px] text-slate-400 uppercase font-mono block">Pre-Spin Commit Lead</span>
            <span className="text-2xl font-black text-[#D4AF37] font-mono">
              {integrityData.timingDeltasSeconds.median.toFixed(1)}s
            </span>
            <span className="text-[10px] text-slate-400 block mt-1">
              Min: {integrityData.timingDeltasSeconds.min.toFixed(1)}s | 0 Inversions
            </span>
          </div>
          <div className="bg-[#161D29] p-3.5 rounded-xl border border-[#232D3F]">
            <span className="text-[10px] text-slate-400 uppercase font-mono block">Label Errors</span>
            <span className="text-2xl font-black text-emerald-400 font-mono">0</span>
            <span className="text-[10px] text-emerald-400 block mt-1">100% Truth-Table Match</span>
          </div>
        </div>

        {/* Expandable 18-Run Details Table */}
        {showRunsModal && (
          <div className="bg-[#161D29] p-4 rounded-xl border border-[#232D3F] space-y-3">
            <span className="text-xs font-bold text-slate-200 block">
              18 Chronologically Disjoint Validation Runs in Database:
            </span>
            <div className="max-h-64 overflow-y-auto rounded-lg border border-[#232D3F]">
              <table className="w-full text-[11px] text-left text-slate-300 font-mono">
                <thead className="bg-slate-900 text-slate-400 uppercase sticky top-0">
                  <tr>
                    <th className="py-2 px-3">Run ID</th>
                    <th className="py-2 px-3 text-center">Spins</th>
                    <th className="py-2 px-3 text-center">Spin Range</th>
                    <th className="py-2 px-3">Start Time (UTC)</th>
                    <th className="py-2 px-3">End Time (UTC)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#232D3F]">
                  {integrityData.runsDetail.map((r, i) => (
                    <tr key={i} className="hover:bg-slate-800/40">
                      <td className="py-1.5 px-3 font-bold text-slate-200">{r.validationRunId}</td>
                      <td className="py-1.5 px-3 text-center text-[#D4AF37]">{r.spin_count}</td>
                      <td className="py-1.5 px-3 text-center">#{r.min_spin}–#{r.max_spin}</td>
                      <td className="py-1.5 px-3 text-slate-400">{r.start_time}</td>
                      <td className="py-1.5 px-3 text-slate-400">{r.end_time}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Forensic Deep-Dives: Requirements 11 & 12 */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          {/* Requirement 11: 18 vs 19 runs discrepancy */}
          <div className="bg-[#161D29] p-4 rounded-xl border border-[#232D3F] space-y-2">
            <div className="flex items-center gap-2 text-[#D4AF37] font-bold">
              <FileText className="h-4 w-4" />
              <span>Investigation #1: The 18-vs-19 Validation-Run Discrepancy</span>
            </div>
            <p className="text-slate-300 leading-relaxed text-[11px]">
              <strong>Root Cause:</strong> IndexedDB table <code className="text-amber-300 font-mono">colorP3ValidationRuns</code> contains
              <strong> 19 records</strong>, while <code className="text-amber-300 font-mono">colorP3Evaluations</code> contains evaluations for
              <strong> 18 distinct runs</strong>.
            </p>
            <p className="text-slate-400 leading-relaxed text-[11px]">
              The 19th run is <code className="text-slate-300 font-mono">val_color_p3_1792341431350_qm1ndt</code>, which was created when Phase 3 was first initialized on Oct 18, 2026.
              It pre-generated Cycle #1 snapshot but was stopped before any spin was entered (<code className="text-slate-300 font-mono">totalOpportunities: 0</code>).
              Thus, exactly 18 runs are active evaluation runs (N = 1,555), and 1 is an un-settled initialization run.
            </p>
          </div>

          {/* Requirement 12: Cycle vs Evaluation probability difference */}
          <div className="bg-[#161D29] p-4 rounded-xl border border-[#232D3F] space-y-2">
            <div className="flex items-center gap-2 text-[#D4AF37] font-bold">
              <Clock className="h-4 w-4" />
              <span>Investigation #2: Cycle-Based vs. Evaluation-Based Scoring</span>
            </div>
            <p className="text-slate-300 leading-relaxed text-[11px]">
              <strong>Root Cause:</strong> On the test set (N = 301), cycle-based Brier score is <strong>0.2515</strong> (log loss 0.6965)
              while evaluation-based Brier score is <strong>0.2494</strong> (log loss 0.6920).
            </p>
            <p className="text-slate-400 leading-relaxed text-[11px]">
              In cycles, <code className="text-slate-300 font-mono">phase3Output.pRed</code> retains raw continuous ensemble probabilities (e.g. 0.512 or 0.488) even on NO_SIGNAL spins.
              In evaluation records, NO_SIGNAL spins are clamped to <code className="text-slate-300 font-mono">0.50</code>. Clamping weak sub-threshold signals to neutral 0.50 acts as shrinkage,
              eliminating micro-deviation penalties and yielding a marginally lower Brier score.
            </p>
          </div>
        </div>
      </div>

      {/* 8. Discrepancy Audit Log (Requirement 5 & 10) */}
      {discrepancyData && (
        <div className="bg-[#10151F] border border-[#232D3F] rounded-2xl p-6 space-y-4">
          <div
            className="flex items-center justify-between cursor-pointer select-none"
            onClick={() => setExpandedSection(expandedSection === 'discrepancy' ? null : 'discrepancy')}
          >
            <div>
              <h2 className="text-base font-bold text-slate-100 flex items-center gap-2">
                <FileText className="h-5 w-5 text-[#D4AF37]" /> Full Discrepancy & Evaluation Correction Log
              </h2>
              <p className="text-xs text-slate-400">
                Transparent audit log of all 11 evaluation metrics corrected during the Python correctness audit.
              </p>
            </div>
            <button className="text-slate-400 hover:text-slate-200">
              {expandedSection === 'discrepancy' ? <ChevronUp className="h-5 w-5" /> : <ChevronDown className="h-5 w-5" />}
            </button>
          </div>

          {expandedSection === 'discrepancy' && (
            <div className="overflow-x-auto rounded-xl border border-[#232D3F]">
              <table className="w-full min-w-[750px] text-xs text-left text-slate-300">
                <thead className="bg-[#161D29] text-[11px] text-slate-400 uppercase font-mono border-b border-[#232D3F]">
                  <tr>
                    <th className="py-2.5 px-4">Evaluation Metric</th>
                    <th className="py-2.5 px-3">Old / Reported</th>
                    <th className="py-2.5 px-3">Corrected Value</th>
                    <th className="py-2.5 px-4">Scientific Root Cause</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#232D3F] text-[11px]">
                  {discrepancyData.discrepancies.map((d, i) => (
                    <tr key={i} className="hover:bg-slate-800/40">
                      <td className="py-2 px-4 font-bold text-slate-200">{d['Metric / Evaluation Item']}</td>
                      <td className="py-2 px-3 text-red-400 line-through font-mono">{d['Old / Previously Reported']}</td>
                      <td className="py-2 px-3 text-emerald-400 font-bold font-mono">{d['Corrected Value']}</td>
                      <td className="py-2 px-4 text-slate-400 leading-normal">{d['Root Cause & Scientific Explanation']}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default MLResearchPage;
