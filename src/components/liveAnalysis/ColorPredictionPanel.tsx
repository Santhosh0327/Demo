import React, { useState } from 'react';
import { useRouletteStore } from '../../store/useRouletteStore';
import { computeColorPredictionCycle } from '../../engine/colorPrediction/colorPredictionEngine';
import {
  COLOR_PHASE1_CONFIG_HASH,
  COLOR_PHASE1_VERSION,
  RAW_COLOR_REFERENCE,
  EVEN_MONEY_BREAK_EVEN,
  SignalQualityLabel,
} from '../../engine/colorPrediction/colorTypes';
import {
  ShieldAlert,
  Play,
  Square,
  Download,
  AlertTriangle,
  Lock,
  Layers,
  Flame,
  Clock,
  Target,
  FileSpreadsheet,
  FileCode,
  ShieldCheck,
  CheckCircle2,
  XCircle,
  TrendingUp,
  BarChart3,
  Percent,
  Palette,
  CircleDollarSign,
} from 'lucide-react';

export const ColorPredictionPanel: React.FC = () => {
  const {
    spins,
    colorValidationRun,
    startColorValidationRun,
    stopColorValidationRun,
    exportColorValidation,
  } = useRouletteStore();

  const [activeTab, setActiveTab] = useState<'VALIDATION' | 'CALIBRATION' | 'BANKROLL' | 'DIAGNOSTICS'>(
    'VALIDATION'
  );

  // Compute live pre-spin prediction for the upcoming spin
  const nextSnapshot = computeColorPredictionCycle(
    spins,
    colorValidationRun?.validationRunId || 'val_color_live',
    (colorValidationRun?.records.length || 0) + 1,
    colorValidationRun?.records || []
  );

  const run = colorValidationRun;
  const isRunActive = run && run.status === 'ACTIVE';

  const rawRefPct = (RAW_COLOR_REFERENCE * 100).toFixed(2);
  const breakEvenPct = (EVEN_MONEY_BREAK_EVEN * 100).toFixed(2);

  // Check monotonicity in calibration buckets
  let isMonotonic = true;
  if (run && run.calibrationBuckets.length > 0) {
    const activeBuckets = run.calibrationBuckets.filter((b) => b.total >= 3);
    for (let i = 0; i < activeBuckets.length - 1; i++) {
      if (activeBuckets[i].empiricalHitRate > activeBuckets[i + 1].empiricalHitRate) {
        isMonotonic = false;
        break;
      }
    }
  }

  return (
    <div className="bg-slate-900 border border-rose-500/30 rounded-xl p-5 shadow-2xl text-slate-100 mb-6">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-800">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-rose-500/20 text-rose-400 rounded-lg border border-rose-500/40">
            <Palette className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-bold text-slate-100">Color Prediction Phase-1 Research Engine</h2>
              <span className="px-2 py-0.5 text-xs font-semibold rounded bg-rose-500/20 text-rose-300 border border-rose-500/30">
                v{COLOR_PHASE1_VERSION}
              </span>
              <span className="px-2 py-0.5 text-xs font-mono rounded bg-slate-800 text-slate-400 border border-slate-700">
                Hash: {COLOR_PHASE1_CONFIG_HASH}
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              RED / BLACK / ZERO Pre-Spin Research • Bayesian Transition Shrinkage • Hierarchical Markov Backoff • Entropy Gating
            </p>
          </div>
        </div>

        {/* Validation Run Controls */}
        <div className="flex items-center gap-2">
          {isRunActive ? (
            <>
              <div className="flex items-center gap-1.5 px-3 py-1 bg-emerald-500/10 border border-emerald-500/30 rounded-lg text-emerald-400 text-xs font-semibold animate-pulse">
                <Lock className="w-3.5 h-3.5" />
                <span>COLOR VALIDATION ACTIVE ({run.totalSpins} spins)</span>
              </div>
              <button
                onClick={stopColorValidationRun}
                className="flex items-center gap-1 px-3 py-1.5 bg-rose-600/80 hover:bg-rose-600 text-white text-xs font-semibold rounded-lg transition"
              >
                <Square className="w-3.5 h-3.5" />
                Stop Run
              </button>
            </>
          ) : (
            <button
              onClick={startColorValidationRun}
              className="flex items-center gap-1.5 px-4 py-1.5 bg-gradient-to-r from-rose-600 to-indigo-600 hover:from-rose-500 hover:to-indigo-500 text-white text-xs font-bold rounded-lg shadow-md transition"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              Start New Color Validation Run
            </button>
          )}

          {/* Export Dropdown */}
          <div className="flex items-center gap-1 ml-2">
            <button
              onClick={() => exportColorValidation('json')}
              disabled={!run || run.records.length === 0}
              className="p-1.5 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded text-slate-300 text-xs disabled:opacity-40"
              title="Export JSON"
            >
              <FileCode className="w-4 h-4" />
            </button>
            <button
              onClick={() => exportColorValidation('csv')}
              disabled={!run || run.records.length === 0}
              className="p-1.5 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded text-slate-300 text-xs disabled:opacity-40"
              title="Export CSV"
            >
              <FileSpreadsheet className="w-4 h-4" />
            </button>
            <button
              onClick={() => exportColorValidation('summary_md')}
              disabled={!run || run.records.length === 0}
              className="p-1.5 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded text-slate-300 text-xs disabled:opacity-40"
              title="Export Summary MD"
            >
              <Download className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Prominent Next Spin Prediction Display */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 my-5">
        {/* Next Color Prediction Hero Card */}
        <div className="lg:col-span-5 bg-gradient-to-br from-slate-900 to-slate-950 border border-slate-800 rounded-xl p-4 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between text-xs text-slate-400 font-semibold mb-2">
              <span className="flex items-center gap-1.5">
                <Target className="w-4 h-4 text-rose-400" />
                PRE-SPIN PREDICTION (SPIN #{spins.length + 1})
              </span>
              <span className="font-mono text-[11px] text-slate-500">
                Len: {spins.length} | Hash: {nextSnapshot.historyHash.substring(0, 8)}...
              </span>
            </div>

            <div className="flex items-center gap-4 my-3">
              {nextSnapshot.predictedColor === 'RED' ? (
                <div className="flex-1 py-4 px-6 bg-red-600/20 border-2 border-red-500 rounded-xl flex items-center justify-between">
                  <div>
                    <span className="text-xs uppercase tracking-wider text-red-300 font-bold">Predicted Color</span>
                    <div className="text-3xl font-black text-red-400 tracking-tight">RED</div>
                  </div>
                  <div className="w-12 h-12 rounded-full bg-red-500 border-2 border-red-300 shadow-lg shadow-red-500/50 flex items-center justify-center font-bold text-white text-lg">
                    R
                  </div>
                </div>
              ) : nextSnapshot.predictedColor === 'BLACK' ? (
                <div className="flex-1 py-4 px-6 bg-slate-800/80 border-2 border-slate-400 rounded-xl flex items-center justify-between">
                  <div>
                    <span className="text-xs uppercase tracking-wider text-slate-300 font-bold">Predicted Color</span>
                    <div className="text-3xl font-black text-slate-100 tracking-tight">BLACK</div>
                  </div>
                  <div className="w-12 h-12 rounded-full bg-slate-950 border-2 border-slate-400 shadow-lg shadow-slate-900 flex items-center justify-center font-bold text-white text-lg">
                    B
                  </div>
                </div>
              ) : (
                <div className="flex-1 py-4 px-6 bg-amber-500/10 border-2 border-amber-500/40 rounded-xl flex items-center justify-between">
                  <div>
                    <span className="text-xs uppercase tracking-wider text-amber-300 font-bold">Predicted Color</span>
                    <div className="text-2xl font-black text-amber-400 tracking-tight">NO SIGNAL</div>
                  </div>
                  <div className="px-2.5 py-1 rounded bg-amber-500/20 border border-amber-500/40 text-amber-300 text-xs font-semibold">
                    ABSTAIN
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 pt-3 border-t border-slate-800/80 text-center">
            <div className="bg-slate-850/60 p-2 rounded-lg">
              <span className="text-[10px] text-slate-400 uppercase block">Red Score</span>
              <span className="text-sm font-bold text-red-400">{nextSnapshot.redScore}</span>
            </div>
            <div className="bg-slate-850/60 p-2 rounded-lg">
              <span className="text-[10px] text-slate-400 uppercase block">Black Score</span>
              <span className="text-sm font-bold text-slate-200">{nextSnapshot.blackScore}</span>
            </div>
            <div className="bg-slate-850/60 p-2 rounded-lg">
              <span className="text-[10px] text-slate-400 uppercase block">Margin</span>
              <span className="text-sm font-bold text-indigo-400">{nextSnapshot.scoreMargin}</span>
            </div>
          </div>
        </div>

        {/* Signal Quality & Diagnostics Summary */}
        <div className="lg:col-span-7 bg-slate-950 border border-slate-800 rounded-xl p-4 flex flex-col justify-between">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-800">
            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-400 font-semibold uppercase">Signal Quality:</span>
              <span
                className={`px-2.5 py-0.5 text-xs font-bold rounded border ${
                  nextSnapshot.signalQuality.label === 'STRONG'
                    ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40'
                    : nextSnapshot.signalQuality.label === 'MEDIUM'
                    ? 'bg-blue-500/20 text-blue-400 border-blue-500/40'
                    : nextSnapshot.signalQuality.label === 'WEAK'
                    ? 'bg-amber-500/20 text-amber-400 border-amber-500/40'
                    : 'bg-slate-800 text-slate-400 border-slate-700'
                }`}
              >
                {nextSnapshot.signalQuality.label}
              </span>
            </div>

            <div className="flex items-center gap-3 text-xs">
              <span className="text-slate-400">
                Confidence: <strong className="text-slate-200">{nextSnapshot.confidenceScore}%</strong>
              </span>
              <span className="text-slate-400">
                Regime: <strong className="text-slate-200">{nextSnapshot.regime}</strong>
              </span>
              <span className="text-slate-400">
                Entropy: <strong className="text-slate-200">{(nextSnapshot.entropy * 100).toFixed(0)}%</strong>
              </span>
            </div>
          </div>

          {/* Multi-Family Voting Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 my-3 text-xs">
            {Object.entries(nextSnapshot.familyOutputs).map(([id, fam]) => (
              <div
                key={id}
                className="bg-slate-900 border border-slate-800/80 rounded p-1.5 flex flex-col justify-between"
              >
                <div className="text-[10px] text-slate-400 truncate" title={fam.familyName}>
                  {fam.familyName.split(' ')[0]}
                </div>
                <div className="flex items-center justify-between mt-1">
                  <span
                    className={`text-[11px] font-bold ${
                      fam.preference === 'RED'
                        ? 'text-red-400'
                        : fam.preference === 'BLACK'
                        ? 'text-slate-200'
                        : 'text-slate-500'
                    }`}
                  >
                    {fam.preference}
                  </span>
                  <span className="text-[10px] text-slate-500 font-mono">
                    {Math.round(fam.reliability * 100)}%
                  </span>
                </div>
              </div>
            ))}
          </div>

          {/* Reference Benchmarks Bar */}
          <div className="pt-2 border-t border-slate-800/80 flex flex-wrap items-center justify-between text-xs text-slate-400">
            <div>
              Raw Color Ref: <strong className="text-indigo-300">{rawRefPct}%</strong> (18/37)
            </div>
            <div>
              Break-Even: <strong className="text-amber-300">{breakEvenPct}%</strong> (1:1 even money)
            </div>
            <div>
              Effective Families: <strong className="text-slate-200">{nextSnapshot.effectiveIndependentFamilies}</strong>
            </div>
            <div>
              Zero Recency: <strong className="text-emerald-400">{nextSnapshot.zeroDiagnostic.zeroRecency}</strong> spins
            </div>
          </div>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-800 pb-2 mb-4">
        <button
          onClick={() => setActiveTab('VALIDATION')}
          className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition ${
            activeTab === 'VALIDATION'
              ? 'bg-rose-500/20 text-rose-400 border border-rose-500/40'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          Validation Performance
        </button>
        <button
          onClick={() => setActiveTab('CALIBRATION')}
          className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition ${
            activeTab === 'CALIBRATION'
              ? 'bg-rose-500/20 text-rose-400 border border-rose-500/40'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          Calibration & Signals
        </button>
        <button
          onClick={() => setActiveTab('BANKROLL')}
          className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition ${
            activeTab === 'BANKROLL'
              ? 'bg-rose-500/20 text-rose-400 border border-rose-500/40'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          Bankroll Simulation (₹4,000)
        </button>
        <button
          onClick={() => setActiveTab('DIAGNOSTICS')}
          className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition ${
            activeTab === 'DIAGNOSTICS'
              ? 'bg-rose-500/20 text-rose-400 border border-rose-500/40'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          Streaks & Miss Diagnostics
        </button>
      </div>

      {/* TAB 1: VALIDATION PERFORMANCE */}
      {activeTab === 'VALIDATION' && (
        <div>
          {run && run.totalSpins > 0 ? (
            <div className="space-y-4">
              {/* Primary KPI Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                <div className="bg-slate-950 p-3 rounded-lg border border-slate-800">
                  <span className="text-[10px] text-slate-400 uppercase block font-semibold">Total Spins</span>
                  <span className="text-xl font-bold text-slate-100">{run.totalSpins}</span>
                  <span className="text-[10px] text-slate-500 block">Context excluded</span>
                </div>
                <div className="bg-slate-950 p-3 rounded-lg border border-slate-800">
                  <span className="text-[10px] text-slate-400 uppercase block font-semibold">Predictions Issued</span>
                  <span className="text-xl font-bold text-indigo-400">{run.predictionsIssued}</span>
                  <span className="text-[10px] text-slate-500 block">{run.coverageRate.toFixed(1)}% coverage</span>
                </div>
                <div className="bg-slate-950 p-3 rounded-lg border border-slate-800">
                  <span className="text-[10px] text-slate-400 uppercase block font-semibold">NO_SIGNAL (Abstain)</span>
                  <span className="text-xl font-bold text-amber-400">{run.noSignalCount}</span>
                  <span className="text-[10px] text-slate-500 block">Not bet / evaluated</span>
                </div>
                <div className="bg-slate-950 p-3 rounded-lg border border-slate-800">
                  <span className="text-[10px] text-slate-400 uppercase block font-semibold">HIT / MISS</span>
                  <span className="text-xl font-bold text-emerald-400">
                    {run.hits} <span className="text-slate-500 font-normal">/</span>{' '}
                    <span className="text-rose-400">{run.misses}</span>
                  </span>
                  <span className="text-[10px] text-slate-500 block">Settled calls</span>
                </div>
                <div className="bg-slate-950 p-3 rounded-lg border border-slate-800">
                  <span className="text-[10px] text-slate-400 uppercase block font-semibold">Hit Rate</span>
                  <span className="text-xl font-bold text-slate-100">{run.hitRate.toFixed(1)}%</span>
                  <span className="text-[10px] text-slate-500 block">
                    95% CI: [{run.wilsonCi95[0]}%, {run.wilsonCi95[1]}%]
                  </span>
                </div>
                <div className="bg-slate-950 p-3 rounded-lg border border-slate-800">
                  <span className="text-[10px] text-slate-400 uppercase block font-semibold">Lift vs Reference</span>
                  <span
                    className={`text-xl font-bold ${
                      run.liftPp >= 0 ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {run.liftPp >= 0 ? '+' : ''}
                    {run.liftPp.toFixed(2)} pp
                  </span>
                  <span className="text-[10px] text-slate-500 block">vs {rawRefPct}% baseline</span>
                </div>
              </div>

              {/* Color Specific Breakdown */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="bg-slate-950 p-3.5 rounded-lg border border-slate-800 flex items-center justify-between">
                  <div>
                    <span className="text-xs text-red-400 font-bold block">RED Predictions</span>
                    <span className="text-lg font-bold text-slate-100">
                      {run.redPredictions.hits} / {run.redPredictions.total}
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="text-sm font-bold text-red-400">
                      {run.redPredictions.hitRate.toFixed(1)}%
                    </span>
                    <span className="text-[10px] text-slate-500 block">{run.redPredictions.misses} misses</span>
                  </div>
                </div>

                <div className="bg-slate-950 p-3.5 rounded-lg border border-slate-800 flex items-center justify-between">
                  <div>
                    <span className="text-xs text-slate-300 font-bold block">BLACK Predictions</span>
                    <span className="text-lg font-bold text-slate-100">
                      {run.blackPredictions.hits} / {run.blackPredictions.total}
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="text-sm font-bold text-slate-300">
                      {run.blackPredictions.hitRate.toFixed(1)}%
                    </span>
                    <span className="text-[10px] text-slate-500 block">{run.blackPredictions.misses} misses</span>
                  </div>
                </div>

                <div className="bg-slate-950 p-3.5 rounded-lg border border-slate-800 flex items-center justify-between">
                  <div>
                    <span className="text-xs text-emerald-400 font-bold block">ZERO Actuals</span>
                    <span className="text-lg font-bold text-slate-100">{run.zeroCount}</span>
                  </div>
                  <div className="text-right">
                    <span className="text-sm font-bold text-rose-400">{run.zeroLossesCount}</span>
                    <span className="text-[10px] text-slate-500 block">losses caused by zero</span>
                  </div>
                </div>
              </div>

              {/* Research Reference Targets Visualizer */}
              <div className="bg-slate-950 p-4 rounded-lg border border-slate-800">
                <span className="text-xs text-slate-400 font-semibold uppercase block mb-2">
                  Research Target Benchmarks (Reference Only)
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-6 gap-2 text-center text-xs">
                  {[60, 65, 70, 75, 80, 90].map((tgt) => {
                    const diff = run.hitRate - tgt;
                    return (
                      <div key={tgt} className="bg-slate-900 p-2 rounded border border-slate-800">
                        <span className="text-slate-400 text-[11px] block">{tgt}% Target</span>
                        <span
                          className={`font-bold ${
                            diff >= 0 ? 'text-emerald-400' : 'text-slate-500'
                          }`}
                        >
                          {diff >= 0 ? '+' : ''}
                          {diff.toFixed(1)} pp
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : (
            <div className="py-10 text-center text-slate-400 bg-slate-950 rounded-lg border border-slate-800">
              <ShieldCheck className="w-8 h-8 text-rose-500/50 mx-auto mb-2" />
              <p className="text-sm font-semibold text-slate-300">No Color Validation Run Active</p>
              <p className="text-xs text-slate-500 mt-1">
                Click &quot;Start New Color Validation Run&quot; to begin strict pre-spin blind validation.
              </p>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: CALIBRATION & SIGNALS */}
      {activeTab === 'CALIBRATION' && run && (
        <div className="space-y-4">
          {/* Signal Level Table */}
          <div className="bg-slate-950 p-4 rounded-lg border border-slate-800">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300 mb-3">
              Signal Quality Tier Performance
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="text-[11px] text-slate-400 border-b border-slate-800">
                  <tr>
                    <th className="py-2">Signal Tier</th>
                    <th className="py-2">Spins (N)</th>
                    <th className="py-2">Coverage %</th>
                    <th className="py-2">HIT</th>
                    <th className="py-2">MISS</th>
                    <th className="py-2">Hit Rate</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60 font-mono">
                  {(['STRONG', 'MEDIUM', 'WEAK', 'NO_SIGNAL'] as SignalQualityLabel[]).map((lbl) => {
                    const st = run.signalQualityStats[lbl];
                    return (
                      <tr key={lbl}>
                        <td className="py-2 font-sans font-bold">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] ${
                              lbl === 'STRONG'
                                ? 'bg-emerald-500/20 text-emerald-400'
                                : lbl === 'MEDIUM'
                                ? 'bg-blue-500/20 text-blue-400'
                                : lbl === 'WEAK'
                                ? 'bg-amber-500/20 text-amber-400'
                                : 'bg-slate-800 text-slate-400'
                            }`}
                          >
                            {lbl}
                          </span>
                        </td>
                        <td className="py-2">{st.total}</td>
                        <td className="py-2">{st.coverage.toFixed(1)}%</td>
                        <td className="py-2 text-emerald-400">{st.hits}</td>
                        <td className="py-2 text-rose-400">{st.misses}</td>
                        <td className="py-2 font-bold">{st.total > 0 ? `${st.hitRate.toFixed(1)}%` : '-'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Confidence Buckets */}
          <div className="bg-slate-950 p-4 rounded-lg border border-slate-800">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                Confidence Calibration Buckets
              </h3>
              <span
                className={`text-xs px-2 py-0.5 rounded font-semibold ${
                  isMonotonic ? 'bg-emerald-500/10 text-emerald-400' : 'bg-rose-500/10 text-rose-400'
                }`}
              >
                {isMonotonic ? 'CALIBRATION MONOTONIC' : 'CONFIDENCE NOT CALIBRATED'}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
              {run.calibrationBuckets.map((b) => (
                <div key={b.range} className="bg-slate-900 p-2.5 rounded border border-slate-800 text-center">
                  <span className="text-[11px] text-slate-400 block">{b.range}</span>
                  <div className="text-base font-bold text-slate-100 my-1">
                    {b.total > 0 ? `${b.empiricalHitRate.toFixed(1)}%` : '-'}
                  </div>
                  <span className="text-[10px] text-slate-500 block">
                    {b.hits}H / {b.misses}M (N={b.total})
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: BANKROLL SIMULATION */}
      {activeTab === 'BANKROLL' && run && (
        <div className="bg-slate-950 p-4 rounded-lg border border-slate-800 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <div className="flex items-center gap-2">
              <CircleDollarSign className="w-4 h-4 text-emerald-400" />
              <span className="text-xs font-bold uppercase tracking-wider text-slate-200">
                Informational Bankroll Simulation (₹4,000 Starting Bankroll)
              </span>
            </div>
            <span className="text-xs text-slate-400">Fixed ₹100 flat stake per issued prediction (1:1 payout)</span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
            <div className="bg-slate-900 p-3 rounded border border-slate-800">
              <span className="text-[10px] text-slate-400 uppercase block font-semibold">Starting</span>
              <span className="text-lg font-bold text-slate-200">₹{run.bankrollSimulation.startingBankroll}</span>
            </div>
            <div className="bg-slate-900 p-3 rounded border border-slate-800">
              <span className="text-[10px] text-slate-400 uppercase block font-semibold">Total Staked</span>
              <span className="text-lg font-bold text-indigo-400">₹{run.bankrollSimulation.totalAmountStaked}</span>
            </div>
            <div className="bg-slate-900 p-3 rounded border border-slate-800">
              <span className="text-[10px] text-slate-400 uppercase block font-semibold">Net P/L</span>
              <span
                className={`text-lg font-bold ${
                  run.bankrollSimulation.netPnl >= 0 ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                ₹{run.bankrollSimulation.netPnl >= 0 ? '+' : ''}
                {run.bankrollSimulation.netPnl}
              </span>
            </div>
            <div className="bg-slate-900 p-3 rounded border border-slate-800">
              <span className="text-[10px] text-slate-400 uppercase block font-semibold">Ending Bankroll</span>
              <span className="text-lg font-bold text-slate-100">₹{run.bankrollSimulation.endingBankroll}</span>
            </div>
            <div className="bg-slate-900 p-3 rounded border border-slate-800">
              <span className="text-[10px] text-slate-400 uppercase block font-semibold">Lowest Bankroll</span>
              <span className="text-lg font-bold text-amber-400">₹{run.bankrollSimulation.lowestBankroll}</span>
            </div>
            <div className="bg-slate-900 p-3 rounded border border-slate-800">
              <span className="text-[10px] text-slate-400 uppercase block font-semibold">Max Drawdown</span>
              <span className="text-lg font-bold text-rose-400">₹{run.bankrollSimulation.maxDrawdown}</span>
            </div>
          </div>
          <p className="text-[11px] text-slate-500 italic">
            * Informational simulation only. Does not alter engine weights, signals, or predictions. No Martingale.
          </p>
        </div>
      )}

      {/* TAB 4: DIAGNOSTICS & STREAKS */}
      {activeTab === 'DIAGNOSTICS' && run && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="bg-slate-950 p-3 rounded border border-slate-800 text-center">
              <span className="text-[10px] text-slate-400 uppercase block">Current Hit Streak</span>
              <span className="text-xl font-bold text-emerald-400">{run.hitStreak}</span>
            </div>
            <div className="bg-slate-950 p-3 rounded border border-slate-800 text-center">
              <span className="text-[10px] text-slate-400 uppercase block">Current Miss Streak</span>
              <span className="text-xl font-bold text-rose-400">{run.missStreak}</span>
            </div>
            <div className="bg-slate-950 p-3 rounded border border-slate-800 text-center">
              <span className="text-[10px] text-slate-400 uppercase block">Longest Hit Streak</span>
              <span className="text-xl font-bold text-emerald-300">{run.longestHitStreak}</span>
            </div>
            <div className="bg-slate-950 p-3 rounded border border-slate-800 text-center">
              <span className="text-[10px] text-slate-400 uppercase block">Longest Miss Streak</span>
              <span className="text-xl font-bold text-rose-300">{run.longestMissStreak}</span>
            </div>
          </div>

          {/* Miss Streaks >= 3 Table */}
          <div className="bg-slate-950 p-4 rounded-lg border border-slate-800">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300 mb-2">
              Miss Streaks $\ge$ 3 Audit Details
            </h3>
            {run.missStreaksGte3.length > 0 ? (
              <div className="space-y-3">
                {run.missStreaksGte3.map((streak, idx) => (
                  <div key={idx} className="bg-slate-900 p-2.5 rounded border border-slate-800 text-xs">
                    <span className="font-bold text-rose-400 mb-1 block">
                      Streak #{idx + 1} ({streak.streakLength} consecutive misses):
                    </span>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left font-mono text-[11px]">
                        <thead>
                          <tr className="text-slate-500">
                            <th>Spin #</th>
                            <th>Predicted</th>
                            <th>Actual Color</th>
                            <th>Pocket</th>
                            <th>Signal</th>
                            <th>Regime</th>
                          </tr>
                        </thead>
                        <tbody>
                          {streak.spins.map((s) => (
                            <tr key={s.spinNumber}>
                              <td>#{s.spinNumber}</td>
                              <td className="text-slate-300">{s.predictedColor}</td>
                              <td className="text-rose-400">{s.actualColor}</td>
                              <td>{s.actualNumber}</td>
                              <td>{s.signalQuality}</td>
                              <td>{s.regime}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-500">No miss streaks $\ge 3$ recorded.</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
