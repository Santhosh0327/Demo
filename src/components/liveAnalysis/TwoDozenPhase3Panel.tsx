import React, { useState } from 'react';
import { useRouletteStore } from '../../store/useRouletteStore';
import { computeTwoDozenPhase3PredictionCycle } from '../../engine/twoDozenPhase3/excludedDozenEngine';
import {
  RAW_TWO_DOZEN_COVERAGE_REFERENCE,
  TWO_DOZEN_BREAK_EVEN_REFERENCE,
  TWO_DOZEN_PHASE3_CONFIG_HASH,
  TWO_DOZEN_PHASE3_VERSION,
  DozenId,
  DozenPair,
  TwoDozenPhase3Checkpoint,
} from '../../engine/twoDozenPhase3/twoDozenPhase3Types';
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
} from 'lucide-react';

export const TwoDozenPhase3Panel: React.FC = () => {
  const {
    spins,
    wheelType,
    twoDozenPhase3Run,
    startTwoDozenPhase3Run,
    stopTwoDozenPhase3Run,
    exportTwoDozenPhase3Validation,
  } = useRouletteStore();

  const [activeTab, setActiveTab] = useState<'VALIDATION' | 'EXCLUSION_INTELLIGENCE' | 'CALIBRATION'>('VALIDATION');

  // Compute live pre-spin prediction for the upcoming spin
  const nextCycle = computeTwoDozenPhase3PredictionCycle(
    spins,
    wheelType,
    twoDozenPhase3Run ? twoDozenPhase3Run.records.map((r) => ({
      excludedDozen: r.preSpinSnapshot.bestExcludedDozen,
      actualDozen: r.actualDozen,
    })) : [],
    twoDozenPhase3Run?.validationRunId || null
  );

  const run = twoDozenPhase3Run;
  const isRunActive = run && run.status === 'ACTIVE';

  return (
    <div className="bg-slate-900 border border-indigo-500/30 rounded-xl p-5 shadow-2xl text-slate-100 mb-6">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-800">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-indigo-500/20 text-indigo-400 rounded-lg border border-indigo-500/40">
            <Target className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-bold text-slate-100">Two-Dozen Phase-3 Research Engine</h2>
              <span className="px-2 py-0.5 text-xs font-semibold rounded bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                v{TWO_DOZEN_PHASE3_VERSION}
              </span>
              <span className="px-2 py-0.5 text-xs font-mono rounded bg-slate-800 text-slate-400 border border-slate-700">
                Hash: {TWO_DOZEN_PHASE3_CONFIG_HASH}
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Excluded Dozen Intelligence Engine • Empirical Bayes Shrinkage • Hierarchical Backoff • Multiplicative Uncertainty Gating
            </p>
          </div>
        </div>

        {/* Validation Run Controls */}
        <div className="flex items-center gap-2">
          {isRunActive ? (
            <>
              <div className="flex items-center gap-1.5 px-3 py-1 bg-emerald-500/10 border border-emerald-500/30 rounded-lg text-emerald-400 text-xs font-semibold animate-pulse">
                <Lock className="w-3.5 h-3.5" />
                <span>PHASE-3 VALIDATION ACTIVE ({run.totalSpins} spins)</span>
              </div>
              <button
                onClick={stopTwoDozenPhase3Run}
                className="flex items-center gap-1 px-3 py-1.5 bg-rose-600/80 hover:bg-rose-600 text-white text-xs font-semibold rounded-lg transition"
              >
                <Square className="w-3.5 h-3.5" />
                Stop Run
              </button>
            </>
          ) : (
            <button
              onClick={startTwoDozenPhase3Run}
              className="flex items-center gap-1.5 px-4 py-2 bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white text-xs font-bold rounded-lg shadow-lg transition"
            >
              <Play className="w-3.5 h-3.5" />
              START NEW PHASE-3 BLIND VALIDATION (0 SPINS)
            </button>
          )}

          {/* Export Dropdown */}
          {run && (
            <div className="flex items-center gap-1 border-l border-slate-800 pl-2">
              <button
                onClick={() => exportTwoDozenPhase3Validation('csv')}
                className="p-1.5 hover:bg-slate-800 text-slate-300 hover:text-white rounded transition title='Export CSV'"
                title="Export CSV"
              >
                <FileSpreadsheet className="w-4 h-4 text-emerald-400" />
              </button>
              <button
                onClick={() => exportTwoDozenPhase3Validation('json')}
                className="p-1.5 hover:bg-slate-800 text-slate-300 hover:text-white rounded transition title='Export JSON'"
                title="Export JSON"
              >
                <FileCode className="w-4 h-4 text-indigo-400" />
              </button>
              <button
                onClick={() => exportTwoDozenPhase3Validation('summary_md')}
                className="p-1.5 hover:bg-slate-800 text-slate-300 hover:text-white rounded transition title='Export Markdown Summary'"
                title="Export Markdown Summary"
              >
                <Download className="w-4 h-4 text-amber-400" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* ── LIVE NEXT-SPIN PRE-SPIN EXCLUSION PREDICTION ── */}
      <div className="mt-4 p-4 bg-slate-950/70 border border-indigo-500/30 rounded-xl">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-800/80">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-indigo-400 flex items-center gap-1.5">
              <Target className="w-4 h-4" />
              Next Spin Pre-Spin Intelligence (Spin #{spins.length + 1})
            </span>
            <span className="px-2 py-0.5 rounded text-[11px] font-mono bg-slate-800 text-slate-300 border border-slate-700">
              Cutoff #{nextCycle.historyLength}
            </span>
          </div>

          {/* Signal Quality Badge */}
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-400">Signal Quality:</span>
            <span
              className={`px-2.5 py-0.5 text-xs font-extrabold rounded-full border ${
                nextCycle.signalQuality.label === 'STRONG'
                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50'
                  : nextCycle.signalQuality.label === 'MEDIUM'
                  ? 'bg-indigo-500/20 text-indigo-300 border-indigo-500/50'
                  : nextCycle.signalQuality.label === 'WEAK'
                  ? 'bg-amber-500/20 text-amber-300 border-amber-500/50'
                  : 'bg-rose-500/20 text-rose-300 border-rose-500/50'
              }`}
            >
              {nextCycle.signalQuality.label} ({nextCycle.confidenceScore.toFixed(1)} / 100)
            </span>
          </div>
        </div>

        {/* Prediction Cards Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-3">
          {/* 1. Best Excluded Dozen */}
          <div className="p-3 bg-slate-900/90 border border-rose-500/30 rounded-lg">
            <span className="text-[11px] font-semibold text-rose-400 uppercase tracking-wide block">
              Direct Exclusion Target
            </span>
            <div className="flex items-baseline justify-between mt-1">
              <span className="text-xl font-black text-rose-300 font-mono">
                {nextCycle.bestExcludedDozen}
              </span>
              <span className="text-xs text-slate-400 font-mono">
                Score: {nextCycle.rankedExclusions[0].score.toFixed(1)} / 100
              </span>
            </div>
            <p className="text-[11px] text-slate-400 mt-1">
              Margin over 2nd: <span className="text-white font-mono font-bold">+{nextCycle.exclusionMargin.toFixed(1)} pts</span> ({nextCycle.secondBestExcludedDozen})
            </p>
          </div>

          {/* 2. Derived Actionable Pair */}
          <div className="p-3 bg-slate-900/90 border border-emerald-500/30 rounded-lg">
            <span className="text-[11px] font-semibold text-emerald-400 uppercase tracking-wide block">
              Derived Betting Pair (24 Pockets)
            </span>
            <div className="flex items-baseline justify-between mt-1">
              <span className="text-xl font-black text-emerald-300 font-mono">
                {nextCycle.selectedPair ? nextCycle.selectedPair : 'NO SIGNAL (ABSTAIN)'}
              </span>
              <span className="text-xs text-slate-400 font-mono">
                Coverage: {nextCycle.selectedPair ? '24/37 (64.86%)' : '0%'}
              </span>
            </div>
            <p className="text-[11px] text-slate-400 mt-1">
              {nextCycle.selectedPair ? (
                <>Selected: <span className="text-white font-bold">{nextCycle.selectedDozens.join(' + ')}</span></>
              ) : (
                <span className="text-amber-400">High uncertainty detected. Abstaining.</span>
              )}
            </p>
          </div>

          {/* 3. Uncertainty & Regime Diagnostics */}
          <div className="p-3 bg-slate-900/90 border border-slate-700 rounded-lg">
            <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wide block">
              Regime & Zero Risk
            </span>
            <div className="flex items-baseline justify-between mt-1">
              <span className="text-sm font-bold text-slate-200">
                Regime: <span className="text-indigo-400 font-mono">{nextCycle.regime}</span>
              </span>
              <span className="text-xs text-slate-400 font-mono">
                Entropy: {nextCycle.entropy.toFixed(3)}
              </span>
            </div>
            <p className="text-[11px] text-slate-400 mt-1">
              Zero P(diag): <span className="text-amber-300 font-mono font-bold">{(nextCycle.zeroDiagnostics.zeroProbabilityDiagnostic * 100).toFixed(1)}%</span> • Gap: <span className="font-mono text-white">{nextCycle.zeroDiagnostics.zeroGap}</span> spins
            </p>
          </div>
        </div>

        {/* Exclusion Score Bars */}
        <div className="mt-3 grid grid-cols-3 gap-2">
          {(['D1', 'D2', 'D3'] as DozenId[]).map((d) => {
            const score = d === 'D1' ? nextCycle.excludeScoreD1 : d === 'D2' ? nextCycle.excludeScoreD2 : nextCycle.excludeScoreD3;
            const isExcluded = d === nextCycle.bestExcludedDozen;
            return (
              <div key={d} className={`p-2 rounded border ${isExcluded ? 'bg-rose-950/40 border-rose-500/50' : 'bg-slate-900/60 border-slate-800'}`}>
                <div className="flex justify-between items-center text-xs mb-1">
                  <span className={`font-bold font-mono ${isExcluded ? 'text-rose-400' : 'text-slate-300'}`}>
                    {d} Exclusion Evidence
                  </span>
                  <span className="font-mono font-bold">{score.toFixed(1)}%</span>
                </div>
                <div className="w-full bg-slate-800 h-1.5 rounded-full overflow-hidden">
                  <div
                    className={`h-full ${isExcluded ? 'bg-rose-500' : 'bg-slate-600'}`}
                    style={{ width: `${Math.min(100, score)}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex gap-2 mt-5 border-b border-slate-800 pb-2">
        <button
          onClick={() => setActiveTab('VALIDATION')}
          className={`px-3 py-1.5 text-xs font-bold rounded-lg transition ${
            activeTab === 'VALIDATION'
              ? 'bg-indigo-600 text-white'
              : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
          }`}
        >
          Validation Dashboard
        </button>
        <button
          onClick={() => setActiveTab('EXCLUSION_INTELLIGENCE')}
          className={`px-3 py-1.5 text-xs font-bold rounded-lg transition ${
            activeTab === 'EXCLUSION_INTELLIGENCE'
              ? 'bg-indigo-600 text-white'
              : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
          }`}
        >
          9 Feature Families Breakdown
        </button>
        <button
          onClick={() => setActiveTab('CALIBRATION')}
          className={`px-3 py-1.5 text-xs font-bold rounded-lg transition ${
            activeTab === 'CALIBRATION'
              ? 'bg-indigo-600 text-white'
              : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
          }`}
        >
          Calibration & Pair Stats
        </button>
      </div>

      {/* ── TAB 1: VALIDATION DASHBOARD ── */}
      {activeTab === 'VALIDATION' && (
        <div className="mt-4 space-y-4">
          {!run || run.totalSpins === 0 ? (
            <div className="p-8 text-center bg-slate-950/40 border border-slate-800 rounded-xl">
              <ShieldCheck className="w-10 h-10 text-indigo-400/60 mx-auto mb-2" />
              <h3 className="text-sm font-bold text-slate-300">Phase-3 Validation Ready (0 Spins Logged)</h3>
              <p className="text-xs text-slate-500 max-w-md mx-auto mt-1">
                Click &quot;START NEW PHASE-3 BLIND VALIDATION&quot; to begin tracking genuinely unseen roulette spins. Pre-spin exclusion snapshots and derived betting pairs will freeze before every spin.
              </p>
            </div>
          ) : (
            <>
              {/* Primary Metric Tiles */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                {/* 1. Total Spins & Coverage */}
                <div className="p-3 bg-slate-950/60 border border-slate-800 rounded-lg">
                  <span className="text-[11px] text-slate-400 block">Total Spins Logged</span>
                  <div className="text-xl font-bold font-mono text-white mt-0.5">
                    {run.totalSpins} <span className="text-xs text-slate-500 font-normal">spins</span>
                  </div>
                  <div className="text-[11px] text-slate-400 mt-1">
                    Issued: <span className="text-indigo-300 font-mono font-bold">{run.predictionsIssued}</span> ({run.coverageRate.toFixed(1)}%)
                  </div>
                  <div className="text-[10px] text-slate-500">
                    Abstained (NO_SIGNAL): {run.abstentionsCount}
                  </div>
                </div>

                {/* 2. Conditional Hit Rate */}
                <div className="p-3 bg-slate-950/60 border border-emerald-500/30 rounded-lg">
                  <span className="text-[11px] text-emerald-400 font-semibold block">Conditional Hit Rate (Actionable)</span>
                  <div className="text-2xl font-black font-mono text-emerald-300 mt-0.5">
                    {run.conditionalHitRate.toFixed(2)}%
                  </div>
                  <div className="text-[11px] text-slate-300 mt-1">
                    Lift vs 64.86%: <span className={`font-mono font-bold ${run.liftVsRawReference >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                      {run.liftVsRawReference >= 0 ? '+' : ''}{run.liftVsRawReference.toFixed(2)} pp
                    </span>
                  </div>
                  <div className="text-[10px] text-slate-500">
                    95% CI: [{run.ci95[0].toFixed(1)}%, {run.ci95[1].toFixed(1)}%]
                  </div>
                </div>

                {/* 3. Research Targets Reference */}
                <div className="p-3 bg-slate-950/60 border border-purple-500/30 rounded-lg">
                  <span className="text-[11px] text-purple-400 font-semibold block">Research Target Benchmarks</span>
                  <div className="flex items-center gap-2 mt-1">
                    <span className="px-2 py-0.5 text-xs font-mono font-bold rounded bg-purple-950/60 text-purple-300 border border-purple-500/40">
                      TARGET 80%: {run.conditionalHitRate >= 80 ? 'MET' : `${(80 - run.conditionalHitRate).toFixed(1)} pp away`}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 mt-1.5">
                    <span className="px-2 py-0.5 text-xs font-mono font-bold rounded bg-purple-950/60 text-purple-300 border border-purple-500/40">
                      TARGET 90%: {run.conditionalHitRate >= 90 ? 'MET' : `${(90 - run.conditionalHitRate).toFixed(1)} pp away`}
                    </span>
                  </div>
                  <p className="text-[10px] text-slate-500 mt-1">
                    Break-even: 66.67% • Raw: 64.86%
                  </p>
                </div>

                {/* 4. Streaks & Zeros */}
                <div className="p-3 bg-slate-950/60 border border-slate-800 rounded-lg">
                  <span className="text-[11px] text-slate-400 block">Streaks & Outliers</span>
                  <div className="flex items-center justify-between text-xs mt-1">
                    <span className="text-slate-400">Current Streak:</span>
                    <span className={`font-mono font-bold ${run.currentHitStreak > 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                      {run.currentHitStreak > 0 ? `${run.currentHitStreak} HIT` : `${run.currentMissStreak} MISS`}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs mt-1">
                    <span className="text-slate-400">Longest Hit Streak:</span>
                    <span className="font-mono text-emerald-400 font-bold">{run.longestHitStreak}</span>
                  </div>
                  <div className="flex items-center justify-between text-xs mt-1">
                    <span className="text-slate-400">Zero Landings:</span>
                    <span className="font-mono text-amber-300 font-bold">{run.zeroCount} ({run.totalSpins > 0 ? ((run.zeroCount / run.totalSpins) * 100).toFixed(1) : 0}%)</span>
                  </div>
                </div>
              </div>

              {/* Signal Quality Performance Breakdown */}
              <div className="p-4 bg-slate-950/60 border border-slate-800 rounded-xl">
                <h3 className="text-xs font-bold text-slate-300 uppercase tracking-wider mb-2">
                  Performance by Pre-Spin Signal Quality
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                  <div className="p-2.5 bg-slate-900 border border-emerald-500/30 rounded-lg">
                    <div className="flex justify-between items-center text-xs">
                      <span className="font-bold text-emerald-400">STRONG</span>
                      <span className="font-mono text-slate-400">{run.strongCount} cycles</span>
                    </div>
                    <div className="text-lg font-bold font-mono text-white mt-1">
                      {run.strongHits} / {run.strongCount} ({run.strongHitRate.toFixed(1)}%)
                    </div>
                  </div>

                  <div className="p-2.5 bg-slate-900 border border-indigo-500/30 rounded-lg">
                    <div className="flex justify-between items-center text-xs">
                      <span className="font-bold text-indigo-400">MEDIUM</span>
                      <span className="font-mono text-slate-400">{run.mediumCount} cycles</span>
                    </div>
                    <div className="text-lg font-bold font-mono text-white mt-1">
                      {run.mediumHits} / {run.mediumCount} ({run.mediumHitRate.toFixed(1)}%)
                    </div>
                  </div>

                  <div className="p-2.5 bg-slate-900 border border-amber-500/30 rounded-lg">
                    <div className="flex justify-between items-center text-xs">
                      <span className="font-bold text-amber-400">WEAK</span>
                      <span className="font-mono text-slate-400">{run.weakCount} cycles</span>
                    </div>
                    <div className="text-lg font-bold font-mono text-white mt-1">
                      {run.weakHits} / {run.weakCount} ({run.weakHitRate.toFixed(1)}%)
                    </div>
                  </div>

                  <div className="p-2.5 bg-slate-900 border border-rose-500/30 rounded-lg">
                    <div className="flex justify-between items-center text-xs">
                      <span className="font-bold text-rose-400">NO_SIGNAL</span>
                      <span className="font-mono text-slate-400">{run.noSignalCount} cycles</span>
                    </div>
                    <div className="text-sm font-semibold text-slate-400 mt-2">
                      Abstained (No Bet)
                    </div>
                  </div>
                </div>
              </div>

              {/* Milestone Checkpoints Table */}
              {run.checkpoints.length > 0 && (
                <div className="p-4 bg-slate-950/60 border border-slate-800 rounded-xl">
                  <h3 className="text-xs font-bold text-slate-300 uppercase tracking-wider mb-2">
                    Milestone Checkpoints (Audit Records)
                  </h3>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="border-b border-slate-800 text-slate-400">
                          <th className="p-2">Milestone</th>
                          <th className="p-2">Issued / Total</th>
                          <th className="p-2">Conditional Rate</th>
                          <th className="p-2">Lift vs 64.86%</th>
                          <th className="p-2">Strong Rate</th>
                          <th className="p-2">Medium Rate</th>
                          <th className="p-2">Zeros</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/60">
                        {run.checkpoints.map((cp: TwoDozenPhase3Checkpoint) => (
                          <tr key={cp.milestone}>
                            <td className="p-2 font-bold text-indigo-400">{cp.milestone} Spins</td>
                            <td className="p-2 font-mono">{cp.predictionsIssued} / {cp.milestone} ({cp.coverageRate.toFixed(1)}%)</td>
                            <td className="p-2 font-mono text-emerald-300 font-bold">{cp.conditionalHitRate.toFixed(2)}%</td>
                            <td className="p-2 font-mono">{cp.liftVsRawReference >= 0 ? '+' : ''}{cp.liftVsRawReference.toFixed(2)} pp</td>
                            <td className="p-2 font-mono text-indigo-300">{cp.strongTotal > 0 ? `${cp.strongHitRate.toFixed(1)}% (${cp.strongHits}/${cp.strongTotal})` : '-'}</td>
                            <td className="p-2 font-mono text-indigo-300">{cp.mediumTotal > 0 ? `${cp.mediumHitRate.toFixed(1)}% (${cp.mediumHits}/${cp.mediumTotal})` : '-'}</td>
                            <td className="p-2 font-mono text-amber-300">{cp.zeroCount}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* ── TAB 2: EXCLUSION INTELLIGENCE BREAKDOWN ── */}
      {activeTab === 'EXCLUSION_INTELLIGENCE' && (
        <div className="mt-4 space-y-3">
          <p className="text-xs text-slate-400">
            Real-time diagnostics from all 9 independent feature families evaluating which dozen to exclude:
          </p>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {Object.values(nextCycle.familyOutputs).map((f) => (
              <div key={f.familyId} className="p-3 bg-slate-950/60 border border-slate-800 rounded-lg">
                <div className="flex justify-between items-center text-xs">
                  <span className="font-bold text-slate-200">{f.familyName}</span>
                  <span className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-bold ${
                    f.predictedExclusion !== 'NEUTRAL' ? 'bg-rose-950/60 text-rose-300 border border-rose-500/40' : 'bg-slate-800 text-slate-400'
                  }`}>
                    {f.predictedExclusion !== 'NEUTRAL' ? `Exclude ${f.predictedExclusion}` : 'Neutral'}
                  </span>
                </div>
                <div className="mt-2 text-[11px] text-slate-400 flex justify-between font-mono">
                  <span>D1: {f.scores.D1.toFixed(1)}</span>
                  <span>D2: {f.scores.D2.toFixed(1)}</span>
                  <span>D3: {f.scores.D3.toFixed(1)}</span>
                </div>
                <div className="mt-2 text-[10px] text-slate-500 flex justify-between">
                  <span>Reliability: {(f.reliability * 100).toFixed(0)}%</span>
                  <span>Uncertainty: {(f.uncertainty * 100).toFixed(0)}%</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── TAB 3: CALIBRATION & PAIR STATS ── */}
      {activeTab === 'CALIBRATION' && (
        <div className="mt-4 space-y-4">
          {/* Pair Performance */}
          <div className="p-4 bg-slate-950/60 border border-slate-800 rounded-xl">
            <h3 className="text-xs font-bold text-slate-300 uppercase tracking-wider mb-2">
              Performance by Betting Pair (Unseen Validation)
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {(['D1+D2', 'D1+D3', 'D2+D3'] as DozenPair[]).map((pair) => {
                const p = run?.pairStats[pair] || { total: 0, hits: 0, misses: 0, hitRate: 0, liftPp: 0, ci95: [0, 0] };
                return (
                  <div key={pair} className="p-3 bg-slate-900 border border-slate-800 rounded-lg">
                    <div className="flex justify-between items-center text-xs">
                      <span className="font-bold text-indigo-300 font-mono text-sm">{pair}</span>
                      <span className="text-slate-400 font-mono">{p.total} bets</span>
                    </div>
                    <div className="text-xl font-bold font-mono text-white mt-1">
                      {p.hits} / {p.total} ({p.hitRate.toFixed(1)}%)
                    </div>
                    <div className="text-[11px] text-slate-400 mt-1 flex justify-between">
                      <span>Lift: {p.liftPp >= 0 ? '+' : ''}{p.liftPp.toFixed(1)} pp</span>
                      <span>95% CI: [{p.ci95[0]}%, {p.ci95[1]}%]</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Confidence Calibration Table */}
          {run && (
            <div className="p-4 bg-slate-950/60 border border-slate-800 rounded-xl">
              <h3 className="text-xs font-bold text-slate-300 uppercase tracking-wider mb-2">
                Empirical Calibration Buckets
              </h3>
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400">
                    <th className="p-2">Confidence Range</th>
                    <th className="p-2">Total Predictions</th>
                    <th className="p-2">Hits</th>
                    <th className="p-2">Misses</th>
                    <th className="p-2">Empirical Hit Rate</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {run.calibrationBuckets.map((b) => (
                    <tr key={b.range}>
                      <td className="p-2 font-mono text-indigo-300">{b.range}</td>
                      <td className="p-2 font-mono">{b.total}</td>
                      <td className="p-2 font-mono text-emerald-400">{b.hits}</td>
                      <td className="p-2 font-mono text-rose-400">{b.misses}</td>
                      <td className="p-2 font-mono font-bold">
                        {b.total > 0 ? `${b.empiricalHitRate.toFixed(1)}%` : '-'}
                      </td>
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
