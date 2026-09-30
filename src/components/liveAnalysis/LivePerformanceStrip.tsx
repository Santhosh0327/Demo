import React, { useState } from 'react';
import { useRouletteStore } from '../../store/useRouletteStore';
import { EvaluationTargetFilter } from '../../types/roulette';
import { getPocketColor } from '../../utils/rouletteRules';
import { computeRollingForwardPerformance } from '../../utils/tracking';

export const LivePerformanceStrip: React.FC = () => {
  const {
    evaluations,
    performanceStats,
    evaluationTargetFilter,
    setEvaluationTargetFilter,
    wheelType,
    theoryStats,
  } = useRouletteStore();

  const [windowSizeTab, setWindowSizeTab] = useState<number | null>(20);

  const {
    latestSpinNumber,
    latestResult,
    latestEvaluatedVersion,
    latestEvaluatedSetSize,
  } = performanceStats;

  // Calculate forward performance for active window tab
  const rollingPerf = computeRollingForwardPerformance(
    evaluations,
    wheelType,
    windowSizeTab,
    latestEvaluatedSetSize || 18
  );

  const pocketColor = latestSpinNumber ? getPocketColor(latestSpinNumber) : 'green';

  const colorBgClass =
    pocketColor === 'red'
      ? 'bg-red-950/80 text-red-300 border-red-700/50'
      : pocketColor === 'black'
      ? 'bg-zinc-900 text-zinc-300 border-zinc-700'
      : 'bg-emerald-950/80 text-emerald-300 border-emerald-700/50';

  const resultBadge = () => {
    switch (latestResult) {
      case 'HIT':
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 animate-pulse">
            <svg className="w-3.5 h-3.5 mr-1 text-emerald-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M5 13l4 4L19 7" />
            </svg>
            HIT
          </span>
        );
      case 'MISS':
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-bold bg-rose-950/60 text-rose-300 border border-rose-700/50">
            <svg className="w-3.5 h-3.5 mr-1 text-rose-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M6 18L18 6M6 6l12 12" />
            </svg>
            MISS
          </span>
        );
      case 'NOT_EVALUATED':
      default:
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-slate-800 text-slate-400 border border-slate-700">
            NOT EVALUATED
          </span>
        );
    }
  };

  const sampleBadgeColor = (label: string) => {
    switch (label) {
      case 'LARGER SAMPLE':
        return 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30';
      case 'MODERATE SAMPLE':
        return 'bg-sky-500/10 text-sky-400 border-sky-500/30';
      case 'SMALL SAMPLE':
        return 'bg-amber-500/10 text-amber-400 border-amber-500/30';
      case 'VERY SMALL SAMPLE':
      default:
        return 'bg-rose-500/10 text-rose-400 border-rose-500/30';
    }
  };

  // Fair-wheel sequence miss probability reference for k-spin miss streak
  const denominator = wheelType === 'American' ? 38 : 37;
  const missProbPerSpin = 1 - (latestEvaluatedSetSize || 18) / denominator;
  const kSpinMissProb = Math.pow(missProbPerSpin, Math.max(1, rollingPerf.currentMissStreak));

  // Family status counts
  const familyHits: Record<string, { evaluated: number; hits: number }> = {
    core: { evaluated: 0, hits: 0 },
    trend: { evaluated: 0, hits: 0 },
    physical: { evaluated: 0, hits: 0 },
    conditional: { evaluated: 0, hits: 0 },
  };

  if (theoryStats) {
    Object.values(theoryStats).forEach((t) => {
      let fam = 'core';
      if (['hot_cold', 'rolling_window', 'ewma'].includes(t.methodId)) fam = 'trend';
      else if (['wheel_distance', 'sector_transition'].includes(t.methodId)) fam = 'physical';
      else if (t.methodId === 'markov') fam = 'conditional';

      familyHits[fam].evaluated += t.evaluatedSpins;
      familyHits[fam].hits += t.totalHits;
    });
  }

  return (
    <div className="bg-amber-950/15 border border-amber-500/20 rounded-xl p-4 mb-4 backdrop-blur-sm space-y-3">
      {/* Top Header & Window Selector Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs border-b border-amber-500/10 pb-2.5">
        <div className="flex items-center gap-2">
          <span className="font-extrabold text-slate-200 tracking-wide uppercase flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-amber-400 animate-pulse" />
            FORWARD PERFORMANCE
          </span>
          <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold border ${sampleBadgeColor(rollingPerf.sampleSizeLabel)}`}>
            {rollingPerf.sampleSizeLabel}
          </span>
        </div>

        {/* Rolling Window Tabs */}
        <div className="flex items-center gap-1 bg-slate-900/90 p-1 rounded-lg border border-amber-500/20">
          {[
            { label: 'Last 10', size: 10 },
            { label: 'Last 20', size: 20 },
            { label: 'Last 50', size: 50 },
            { label: 'Last 100', size: 100 },
            { label: 'All', size: null },
          ].map((tab) => (
            <button
              key={tab.label}
              onClick={() => setWindowSizeTab(tab.size)}
              className={`px-2.5 py-1 rounded text-[11px] font-bold transition-all ${
                windowSizeTab === tab.size
                  ? 'bg-[#D4AF37] text-slate-950 shadow-sm'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Main Forward Performance Metrics Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
        {/* Left Metrics */}
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Latest Result */}
          <div className="flex items-center gap-1.5 bg-slate-900/80 px-2.5 py-1.5 rounded-lg border border-amber-500/10">
            <span className="text-slate-400 font-medium">Latest:</span>
            {latestSpinNumber !== null ? (
              <span className={`px-2 py-0.5 rounded font-mono font-bold border text-xs ${colorBgClass}`}>
                {latestSpinNumber}
              </span>
            ) : (
              <span className="text-slate-500 font-mono">—</span>
            )}
            {resultBadge()}
          </div>

          {/* Evaluated Counts & Observed Rate */}
          <div className="flex items-center gap-2 bg-slate-900/80 px-3 py-1.5 rounded-lg border border-amber-500/10">
            <span className="text-slate-400 font-medium">Evaluated ({rollingPerf.windowLabel}):</span>
            <span className="font-mono text-slate-200 font-bold">{rollingPerf.evaluatedCount}</span>
            <span className="text-slate-500">|</span>
            <span className="text-emerald-400 font-mono font-medium">{rollingPerf.hits} Hits</span>
            <span className="text-slate-500">/</span>
            <span className="text-rose-400 font-mono font-medium">{rollingPerf.misses} Misses</span>
            {rollingPerf.observedHitRate !== null ? (
              <span className="text-amber-300 font-mono font-bold bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/20 ml-0.5">
                {rollingPerf.observedHitRate.toFixed(1)}%
              </span>
            ) : (
              <span className="text-slate-400 font-mono font-bold bg-slate-800 px-2 py-0.5 rounded border border-slate-700 italic ml-0.5" title="No evaluated predictions yet">
                —
              </span>
            )}
          </div>

          {/* Coverage Baseline & Difference */}
          <div className="flex items-center gap-2 bg-slate-900/80 px-3 py-1.5 rounded-lg border border-amber-500/10 font-mono">
            <span className="text-slate-400 font-medium text-[11px]">Fair-Wheel Baseline:</span>
            <span className="text-slate-300 font-bold">{rollingPerf.coverageBaseline.toFixed(2)}%</span>
            <span className="text-slate-500">|</span>
            <span className="text-slate-400 text-[11px]">Diff:</span>
            <span
              className={`font-bold ${
                rollingPerf.differenceVsBaseline >= 0 ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              {rollingPerf.differenceVsBaseline >= 0 ? '+' : ''}
              {rollingPerf.differenceVsBaseline.toFixed(2)} pp
            </span>
          </div>
        </div>

        {/* Evaluation Target Selector */}
        <div className="flex items-center gap-2 ml-auto">
          {latestEvaluatedVersion !== null && (
            <span className="text-[11px] text-slate-400 font-mono hidden xl:block">
              Snapshot v{latestEvaluatedVersion} ({latestEvaluatedSetSize} pockets)
            </span>
          )}

          <div className="flex items-center gap-1.5 bg-slate-900/90 px-2.5 py-1 rounded-lg border border-amber-500/20">
            <label htmlFor="eval-target-select" className="text-[11px] font-medium text-amber-400/90 whitespace-nowrap">
              Eval Target:
            </label>
            <select
              id="eval-target-select"
              value={evaluationTargetFilter}
              onChange={(e) => setEvaluationTargetFilter(e.target.value as EvaluationTargetFilter)}
              className="bg-slate-950 text-amber-200 text-xs font-semibold rounded px-2 py-0.5 border border-amber-500/30 focus:outline-none focus:border-amber-400 cursor-pointer"
            >
              <option value="top18">Top 18 Shortlist (18)</option>
              <option value="all">All Union Pockets</option>
              <option value="min2">≥2 Theories Agreement</option>
              <option value="min4">≥4 Theories Agreement</option>
              <option value="all_applicable">All Applicable Theories</option>
            </select>
          </div>
        </div>
      </div>

      {/* Bottom Diagnostics Strip: Streaks, Miss Streak & Family Summary */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2 pt-1.5 border-t border-amber-500/10 text-xs font-mono">
        {/* Hit Streak */}
        <div className="bg-slate-900/60 rounded-lg p-2 border border-slate-800 flex items-center justify-between">
          <span className="text-slate-400 text-[11px]">Hit Streak</span>
          <div className="flex items-center gap-1.5">
            <span className="font-bold text-emerald-400 text-sm">{rollingPerf.currentHitStreak}</span>
            <span className="text-[10px] text-slate-500">(Best: {rollingPerf.longestHitStreak})</span>
          </div>
        </div>

        {/* Miss Streak Diagnostics */}
        <div className="bg-slate-900/60 rounded-lg p-2 border border-slate-800 flex items-center justify-between">
          <span className="text-slate-400 text-[11px]">Current Miss Streak</span>
          <div className="flex items-center gap-1.5">
            <span className={`font-bold text-sm ${rollingPerf.currentMissStreak > 0 ? 'text-rose-400' : 'text-slate-300'}`}>
              {rollingPerf.currentMissStreak}
            </span>
            <span className="text-[10px] text-slate-500">(Longest: {rollingPerf.longestMissStreak})</span>
          </div>
        </div>

        {/* Optional Fair-Wheel Miss Sequence Reference */}
        <div className="bg-slate-900/60 rounded-lg p-2 border border-slate-800 flex items-center justify-between">
          <span className="text-slate-400 text-[10px]">Fair-Wheel Ref (k={Math.max(1, rollingPerf.currentMissStreak)})</span>
          <span className="text-slate-300 font-bold text-xs" title="Fair-wheel reference for a particular k-spin sequence (q^k coverage reference)">
            {(kSpinMissProb * 100).toFixed(1)}% q<sup>k</sup>
          </span>
        </div>

        {/* Family Status Overview */}
        <div className="bg-slate-900/60 rounded-lg p-2 border border-slate-800 flex items-center justify-between gap-1 text-[10px]">
          <span className="text-slate-400">Families:</span>
          {['Core', 'Trend', 'Physical', 'Conditional'].map((famName) => {
            const key = famName.toLowerCase();
            const f = familyHits[key] || { evaluated: 0, hits: 0 };
            const rate = f.evaluated > 0 ? Math.round((f.hits / f.evaluated) * 100) : 0;
            return (
              <span key={famName} className="px-1 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700">
                {famName[0]}:{rate}%
              </span>
            );
          })}
        </div>
      </div>
    </div>
  );
};

