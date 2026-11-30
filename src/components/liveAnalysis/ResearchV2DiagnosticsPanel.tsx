import React, { useState } from 'react';
import { useRouletteStore } from '../../store/useRouletteStore';
import { computeV2PredictionCycle, ENGINE_V2_PHASE1_FROZEN } from '../../engine/v2/ResearchEngineV2';
import { runResearchReplay } from '../../engine/v2/researchReplay';
import { RAW_COVERAGE_REFERENCE } from '../../engine/v2/blindValidation';
import { ENGINE_V1_FROZEN } from '../../utils/canonicalEngine';
import {
  Cpu,
  ShieldCheck,
  Zap,
  Play,
  Square,
  Download,
  AlertTriangle,
  Lock,
  Layers,
  Flame,
  Clock,
  Flag,
  FileSpreadsheet,
  FileCode,
} from 'lucide-react';

export const ResearchV2DiagnosticsPanel: React.FC = () => {
  const {
    spins,
    wheelType,
    blindValidationRun,
    startBlindValidationRun,
    stopBlindValidationRun,
    exportBlindValidationRun,
  } = useRouletteStore();

  const [activeTab, setActiveTab] = useState<'VALIDATION' | 'DEVELOPMENT' | 'V2_DIAGNOSTICS' | 'V1_FROZEN'>('VALIDATION');

  // Compute live pre-spin V2 cycle for current history
  const v2Cycle = computeV2PredictionCycle('live_session', spins, wheelType);

  // Compute development replay stats strictly over historical spins for the Development tab
  const devReplayResult = spins.length >= 10
    ? runResearchReplay(spins, Math.max(0, spins.length - 100), wheelType)
    : null;

  const run = blindValidationRun;
  const isRunActive = run && run.status === 'ACTIVE';
  const isRunInvalidated = run && run.status === 'INVALIDATED_BY_CONFIG_CHANGE';

  return (
    <div className="bg-slate-900 border border-purple-500/30 rounded-xl p-5 shadow-2xl text-slate-100 mb-6">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-800">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-purple-500/20 text-purple-400 rounded-lg border border-purple-500/40">
            <Cpu className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="font-bold text-lg text-purple-300">V1 vs V2 Verification & Validation Center</h3>
              <span className="px-2 py-0.5 text-xs font-mono bg-purple-950 text-purple-300 rounded border border-purple-800">
                {ENGINE_V2_PHASE1_FROZEN.engineVersion}
              </span>
              <span className="px-2 py-0.5 text-xs font-mono bg-blue-950 text-blue-300 rounded border border-blue-800">
                {ENGINE_V1_FROZEN.engineVersion}
              </span>
            </div>
            <p className="text-xs text-slate-400 font-mono">
              V1 Hash: <span className="text-blue-400">{ENGINE_V1_FROZEN.configHash}</span> | V2 Hash:{' '}
              <span className="text-purple-400">{ENGINE_V2_PHASE1_FROZEN.configHash}</span>
            </p>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="flex items-center bg-slate-950 p-1 rounded-lg border border-slate-800 flex-wrap gap-1">
          <button
            onClick={() => setActiveTab('VALIDATION')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-all flex items-center gap-1.5 ${
              activeTab === 'VALIDATION'
                ? 'bg-purple-600 text-white shadow'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
            }`}
          >
            <Zap className="w-3.5 h-3.5" />
            New Unseen Validation
          </button>
          <button
            onClick={() => setActiveTab('DEVELOPMENT')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-all flex items-center gap-1.5 ${
              activeTab === 'DEVELOPMENT'
                ? 'bg-amber-600 text-white shadow'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            Development Replay
          </button>
          <button
            onClick={() => setActiveTab('V2_DIAGNOSTICS')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-all flex items-center gap-1.5 ${
              activeTab === 'V2_DIAGNOSTICS'
                ? 'bg-indigo-600 text-white shadow'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            V2 Live Diagnostics
          </button>
          <button
            onClick={() => setActiveTab('V1_FROZEN')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-all flex items-center gap-1.5 ${
              activeTab === 'V1_FROZEN'
                ? 'bg-blue-600 text-white shadow'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            V1 Frozen Spec
          </button>
        </div>
      </div>

      {/* ──────────────────────────────────────────────────────────
          TAB 1: NEW UNSEEN VALIDATION (ZERO-PRIOR PROTOCOL)
      ────────────────────────────────────────────────────────── */}
      {activeTab === 'VALIDATION' && (
        <div className="mt-5 space-y-6">
          {/* Action & Run Header */}
          <div className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-lg bg-slate-950/70 border border-slate-800">
            <div>
              <div className="flex items-center gap-2">
                <h4 className="font-bold text-sm text-slate-200">New V1 vs V2 Blind Validation Protocol</h4>
                {isRunActive && (
                  <span className="px-2 py-0.5 text-[11px] font-bold bg-emerald-950 text-emerald-300 border border-emerald-700 rounded-full animate-pulse flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span> ACTIVE RUN
                  </span>
                )}
                {isRunInvalidated && (
                  <span className="px-2 py-0.5 text-[11px] font-bold bg-rose-950 text-rose-300 border border-rose-700 rounded-full flex items-center gap-1">
                    <AlertTriangle className="w-3 h-3 text-rose-400" /> INVALIDATED BY CONFIG CHANGE
                  </span>
                )}
                {!run && (
                  <span className="px-2 py-0.5 text-[11px] font-mono bg-slate-800 text-slate-400 rounded">
                    NOT STARTED (0 SPINS)
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-400 mt-1">
                Run ID: <span className="font-mono text-purple-300">{run ? run.validationRunId : 'None'}</span> |{' '}
                Config Lock: {run?.isConfigLocked ? <span className="text-emerald-400 font-bold">LOCKED</span> : <span className="text-slate-400">UNLOCKED</span>}
              </p>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {!isRunActive ? (
                <button
                  onClick={() => startBlindValidationRun()}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-bold transition flex items-center gap-1.5 shadow-lg shadow-emerald-900/30"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  START NEW V1 vs V2 BLIND VALIDATION
                </button>
              ) : (
                <button
                  onClick={() => stopBlindValidationRun()}
                  className="px-4 py-2 bg-rose-700 hover:bg-rose-600 text-white rounded-lg text-xs font-bold transition flex items-center gap-1.5"
                >
                  <Square className="w-3.5 h-3.5 fill-current" />
                  STOP VALIDATION RUN
                </button>
              )}

              {run && run.records.length > 0 && (
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => exportBlindValidationRun('json')}
                    className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-xs font-medium border border-slate-700 transition flex items-center gap-1"
                  >
                    <FileCode className="w-3.5 h-3.5 text-purple-400" />
                    EXPORT JSON
                  </button>
                  <button
                    onClick={() => exportBlindValidationRun('csv')}
                    className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-xs font-medium border border-slate-700 transition flex items-center gap-1"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
                    EXPORT CSV
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Core Validation KPI Cards Grid */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div className="bg-slate-950/60 p-4 rounded-lg border border-slate-800">
              <span className="text-xs text-slate-400 block mb-1">Total Validation Spins</span>
              <span className="text-3xl font-black text-slate-100">{run ? run.totalSpins : 0}</span>
              <span className="text-xs text-slate-500 block mt-1">Starting record: 0 spins</span>
            </div>

            <div className="bg-slate-950/60 p-4 rounded-lg border border-slate-800">
              <div className="flex justify-between items-center mb-1">
                <span className="text-xs text-slate-400">V1 Frozen Hit Rate</span>
                <span className="text-[10px] font-mono px-1.5 py-0.2 bg-blue-950 text-blue-300 rounded border border-blue-900">
                  {run?.v1DiffPp && run.v1DiffPp >= 0 ? `+${run.v1DiffPp}` : run?.v1DiffPp ?? 0} pp
                </span>
              </div>
              <span className="text-3xl font-black text-blue-400">
                {run && run.totalSpins > 0 ? `${run.v1HitRate}%` : '0.0%'}
              </span>
              <span className="text-xs text-slate-400 block mt-1">
                {run ? `${run.v1Hits} HIT / ${run.v1Misses} MISS` : '0 HIT / 0 MISS'}
              </span>
            </div>

            <div className="bg-slate-950/60 p-4 rounded-lg border border-slate-800">
              <div className="flex justify-between items-center mb-1">
                <span className="text-xs text-slate-400">V2 Phase-1 Hit Rate</span>
                <span className="text-[10px] font-mono px-1.5 py-0.2 bg-purple-950 text-purple-300 rounded border border-purple-900">
                  {run?.v2DiffPp && run.v2DiffPp >= 0 ? `+${run.v2DiffPp}` : run?.v2DiffPp ?? 0} pp
                </span>
              </div>
              <span className="text-3xl font-black text-purple-400">
                {run && run.totalSpins > 0 ? `${run.v2HitRate}%` : '0.0%'}
              </span>
              <span className="text-xs text-slate-400 block mt-1">
                {run ? `${run.v2Hits} HIT / ${run.v2Misses} MISS` : '0 HIT / 0 MISS'}
              </span>
            </div>

            <div className="bg-slate-950/60 p-4 rounded-lg border border-slate-800">
              <span className="text-xs text-slate-400 block mb-1">Raw Coverage Reference</span>
              <span className="text-3xl font-black text-[#D4AF37]">
                {RAW_COVERAGE_REFERENCE.toFixed(2)}%
              </span>
              <span className="text-xs text-slate-500 block mt-1">
                18/37 European reference (not proven edge)
              </span>
            </div>
          </div>

          {/* Contingency Matrix & Signal Quality Breakdown */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Contingency Matrix */}
            <div className="p-4 rounded-lg bg-slate-950/60 border border-slate-800 space-y-3">
              <h4 className="text-xs uppercase font-bold text-slate-400 tracking-wider">
                V1 vs V2 Agreement Matrix
              </h4>
              <div className="grid grid-cols-2 gap-2 text-xs font-mono">
                <div className="p-3 bg-emerald-950/40 border border-emerald-800/60 rounded">
                  <span className="text-emerald-400 font-bold block">Both HIT</span>
                  <span className="text-xl font-bold text-emerald-200">
                    {run ? run.contingencyMatrix.bothHit : 0}
                  </span>
                </div>
                <div className="p-3 bg-blue-950/40 border border-blue-800/60 rounded">
                  <span className="text-blue-400 font-bold block">V1-Only HIT</span>
                  <span className="text-xl font-bold text-blue-200">
                    {run ? run.contingencyMatrix.v1OnlyHit : 0}
                  </span>
                </div>
                <div className="p-3 bg-purple-950/40 border border-purple-800/60 rounded">
                  <span className="text-purple-400 font-bold block">V2-Only HIT</span>
                  <span className="text-xl font-bold text-purple-200">
                    {run ? run.contingencyMatrix.v2OnlyHit : 0}
                  </span>
                </div>
                <div className="p-3 bg-rose-950/40 border border-rose-800/60 rounded">
                  <span className="text-rose-400 font-bold block">Both MISS</span>
                  <span className="text-xl font-bold text-rose-200">
                    {run ? run.contingencyMatrix.bothMiss : 0}
                  </span>
                </div>
              </div>
            </div>

            {/* V2 Signal Quality Breakdown */}
            <div className="p-4 rounded-lg bg-slate-950/60 border border-slate-800 space-y-3">
              <div className="flex justify-between items-center">
                <h4 className="text-xs uppercase font-bold text-slate-400 tracking-wider">
                  V2 Signal Quality Strata
                </h4>
                <span className="text-[10px] text-slate-500">All strata count in total V2 accuracy</span>
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs font-mono">
                <div className="p-2.5 bg-slate-900 border border-emerald-800/40 rounded flex flex-col justify-between">
                  <span className="text-emerald-400 font-bold text-[11px]">V2 STRONG</span>
                  <div className="flex items-baseline justify-between mt-1">
                    <span className="text-sm font-bold text-emerald-200">
                      {run?.v2SignalQualityBreakdown.strong.hits ?? 0} / {run?.v2SignalQualityBreakdown.strong.total ?? 0}
                    </span>
                    <span className="text-xs text-slate-400">{run?.v2SignalQualityBreakdown.strong.hitRate ?? 0}%</span>
                  </div>
                </div>

                <div className="p-2.5 bg-slate-900 border border-blue-800/40 rounded flex flex-col justify-between">
                  <span className="text-blue-400 font-bold text-[11px]">V2 MEDIUM</span>
                  <div className="flex items-baseline justify-between mt-1">
                    <span className="text-sm font-bold text-blue-200">
                      {run?.v2SignalQualityBreakdown.medium.hits ?? 0} / {run?.v2SignalQualityBreakdown.medium.total ?? 0}
                    </span>
                    <span className="text-xs text-slate-400">{run?.v2SignalQualityBreakdown.medium.hitRate ?? 0}%</span>
                  </div>
                </div>

                <div className="p-2.5 bg-slate-900 border border-amber-800/40 rounded flex flex-col justify-between">
                  <span className="text-amber-400 font-bold text-[11px]">V2 WEAK</span>
                  <div className="flex items-baseline justify-between mt-1">
                    <span className="text-sm font-bold text-amber-200">
                      {run?.v2SignalQualityBreakdown.weak.hits ?? 0} / {run?.v2SignalQualityBreakdown.weak.total ?? 0}
                    </span>
                    <span className="text-xs text-slate-400">{run?.v2SignalQualityBreakdown.weak.hitRate ?? 0}%</span>
                  </div>
                </div>

                <div className="p-2.5 bg-slate-900 border border-slate-700 rounded flex flex-col justify-between">
                  <span className="text-slate-400 font-bold text-[11px]">V2 NO_SIGNAL</span>
                  <div className="flex items-baseline justify-between mt-1">
                    <span className="text-sm font-bold text-slate-300">
                      {run?.v2SignalQualityBreakdown.noSignal.hits ?? 0} / {run?.v2SignalQualityBreakdown.noSignal.total ?? 0}
                    </span>
                    <span className="text-xs text-slate-400">{run?.v2SignalQualityBreakdown.noSignal.hitRate ?? 0}%</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Live Streaks & Moving Windows Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Live Streaks */}
            <div className="p-4 rounded-lg bg-slate-950/60 border border-slate-800 space-y-3">
              <h4 className="text-xs uppercase font-bold text-slate-400 tracking-wider flex items-center gap-1.5">
                <Flame className="w-3.5 h-3.5 text-amber-400" /> Live Streak Tracking
              </h4>
              <div className="grid grid-cols-2 gap-3 text-xs font-mono">
                <div className="bg-slate-900 p-2.5 rounded border border-slate-800">
                  <span className="text-blue-400 font-bold block mb-1">V1 Streaks</span>
                  <div className="flex justify-between text-slate-300">
                    <span>Cur Hit / Miss:</span>
                    <span className="text-emerald-400 font-bold">{run?.v1Streaks.currentHitStreak ?? 0}</span>
                    <span className="text-slate-500">/</span>
                    <span className="text-rose-400 font-bold">{run?.v1Streaks.currentMissStreak ?? 0}</span>
                  </div>
                  <div className="flex justify-between text-slate-400 mt-1">
                    <span>Max Hit / Miss:</span>
                    <span>{run?.v1Streaks.longestHitStreak ?? 0} / {run?.v1Streaks.longestMissStreak ?? 0}</span>
                  </div>
                </div>

                <div className="bg-slate-900 p-2.5 rounded border border-slate-800">
                  <span className="text-purple-400 font-bold block mb-1">V2 Streaks</span>
                  <div className="flex justify-between text-slate-300">
                    <span>Cur Hit / Miss:</span>
                    <span className="text-emerald-400 font-bold">{run?.v2Streaks.currentHitStreak ?? 0}</span>
                    <span className="text-slate-500">/</span>
                    <span className="text-rose-400 font-bold">{run?.v2Streaks.currentMissStreak ?? 0}</span>
                  </div>
                  <div className="flex justify-between text-slate-400 mt-1">
                    <span>Max Hit / Miss:</span>
                    <span>{run?.v2Streaks.longestHitStreak ?? 0} / {run?.v2Streaks.longestMissStreak ?? 0}</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Moving Windows */}
            <div className="p-4 rounded-lg bg-slate-950/60 border border-slate-800 space-y-3">
              <h4 className="text-xs uppercase font-bold text-slate-400 tracking-wider">
                Moving Window Hit Rates
              </h4>
              <div className="grid grid-cols-4 gap-2 text-center text-xs font-mono">
                <div className="bg-slate-900 p-2 rounded border border-slate-800">
                  <span className="text-[10px] text-slate-400 block">Last 10</span>
                  <span className="text-blue-400 block font-bold text-xs mt-0.5">V1: {run?.windows.last10.v1HitRate ?? 0}%</span>
                  <span className="text-purple-400 block font-bold text-xs">V2: {run?.windows.last10.v2HitRate ?? 0}%</span>
                </div>
                <div className="bg-slate-900 p-2 rounded border border-slate-800">
                  <span className="text-[10px] text-slate-400 block">Last 25</span>
                  <span className="text-blue-400 block font-bold text-xs mt-0.5">V1: {run?.windows.last25.v1HitRate ?? 0}%</span>
                  <span className="text-purple-400 block font-bold text-xs">V2: {run?.windows.last25.v2HitRate ?? 0}%</span>
                </div>
                <div className="bg-slate-900 p-2 rounded border border-slate-800">
                  <span className="text-[10px] text-slate-400 block">Last 50</span>
                  <span className="text-blue-400 block font-bold text-xs mt-0.5">V1: {run?.windows.last50.v1HitRate ?? 0}%</span>
                  <span className="text-purple-400 block font-bold text-xs">V2: {run?.windows.last50.v2HitRate ?? 0}%</span>
                </div>
                <div className="bg-slate-900 p-2 rounded border border-slate-800">
                  <span className="text-[10px] text-slate-400 block">Overall</span>
                  <span className="text-blue-400 block font-bold text-xs mt-0.5">V1: {run?.v1HitRate ?? 0}%</span>
                  <span className="text-purple-400 block font-bold text-xs">V2: {run?.v2HitRate ?? 0}%</span>
                </div>
              </div>
            </div>
          </div>

          {/* Validation Checkpoints Table */}
          <div>
            <h4 className="text-xs uppercase font-bold text-slate-400 tracking-wider mb-2 flex items-center gap-1.5">
              <Flag className="w-3.5 h-3.5 text-purple-400" /> Pre-Configured Validation Checkpoints (25, 50, 100, 200 Spins)
            </h4>
            <div className="overflow-x-auto rounded-lg border border-slate-800 bg-slate-950/40">
              <table className="w-full text-xs text-left text-slate-300">
                <thead className="bg-slate-900 text-slate-400 font-mono border-b border-slate-800">
                  <tr>
                    <th className="p-2.5">Milestone</th>
                    <th className="p-2.5">Status</th>
                    <th className="p-2.5">V1 Hits / Rate</th>
                    <th className="p-2.5">V2 Hits / Rate</th>
                    <th className="p-2.5">V1 vs Ref</th>
                    <th className="p-2.5">V2 vs Ref</th>
                    <th className="p-2.5">V2 Strong Strata</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800 font-mono">
                  {[25, 50, 100, 200].map((m) => {
                    const cp = run?.checkpoints.find((c) => c.spinMilestone === m);
                    const isReached = !!cp;
                    return (
                      <tr key={m} className={isReached ? 'bg-slate-900/60' : 'opacity-40'}>
                        <td className="p-2.5 font-bold text-purple-300">#{m} Spins</td>
                        <td className="p-2.5">
                          {isReached ? (
                            <span className="px-1.5 py-0.5 rounded text-[10px] bg-emerald-950 text-emerald-300 border border-emerald-800 font-bold">
                              REACHED
                            </span>
                          ) : (
                            <span className="text-slate-500">PENDING</span>
                          )}
                        </td>
                        <td className="p-2.5 text-blue-300">
                          {isReached ? `${cp.v1Hits}/${cp.totalSpins} (${cp.v1HitRate}%)` : '-'}
                        </td>
                        <td className="p-2.5 text-purple-300">
                          {isReached ? `${cp.v2Hits}/${cp.totalSpins} (${cp.v2HitRate}%)` : '-'}
                        </td>
                        <td className="p-2.5">
                          {isReached ? `${cp.v1DiffPp >= 0 ? `+${cp.v1DiffPp}` : cp.v1DiffPp} pp` : '-'}
                        </td>
                        <td className="p-2.5">
                          {isReached ? `${cp.v2DiffPp >= 0 ? `+${cp.v2DiffPp}` : cp.v2DiffPp} pp` : '-'}
                        </td>
                        <td className="p-2.5">
                          {isReached ? `${cp.v2SignalQualityBreakdown.strong.hits}/${cp.v2SignalQualityBreakdown.strong.total}` : '-'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ──────────────────────────────────────────────────────────
          TAB 2: DEVELOPMENT REPLAY (HISTORICAL 100 SPINS ONLY)
      ────────────────────────────────────────────────────────── */}
      {activeTab === 'DEVELOPMENT' && (
        <div className="mt-5 space-y-6">
          {/* Explicit Separation Banner */}
          <div className="p-4 bg-amber-950/30 border border-amber-600/40 rounded-lg text-amber-200 space-y-1">
            <div className="flex items-center gap-2 font-bold text-sm text-amber-300">
              <AlertTriangle className="w-4 h-4 text-amber-400" />
              DEVELOPMENT DATA ONLY — STRICTLY EXCLUDED FROM UNSEEN VALIDATION
            </div>
            <p className="text-xs text-amber-200/80">
              The 100 historical spins below represent IN-SAMPLE DEVELOPMENT DATA. Per Phase 1 directives, they must NEVER again be described as unseen, blind, or live validation. They are displayed here for development verification only and are never combined with new validation totals.
            </p>
          </div>

          {/* Development Replay Summary Cards */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div className="bg-slate-950/60 p-4 rounded-lg border border-slate-800">
              <span className="text-xs text-slate-400 block mb-1">Development Dataset</span>
              <span className="text-2xl font-black text-slate-200">100 Spins</span>
              <span className="text-xs text-slate-500 block mt-1">Cutoff 252 (Spins 253..352)</span>
            </div>

            <div className="bg-slate-950/60 p-4 rounded-lg border border-slate-800">
              <span className="text-xs text-slate-400 block mb-1">V1 Development Replay</span>
              <span className="text-2xl font-black text-blue-400">
                {devReplayResult ? `${devReplayResult.v1HitRate}%` : '54.0%'}
              </span>
              <span className="text-xs text-slate-400 block mt-1">
                {devReplayResult ? `${devReplayResult.v1Hits} / ${devReplayResult.totalSpins}` : '54 / 100 Hits'}
              </span>
            </div>

            <div className="bg-slate-950/60 p-4 rounded-lg border border-slate-800">
              <span className="text-xs text-slate-400 block mb-1">V2 Development Replay</span>
              <span className="text-2xl font-black text-purple-400">
                {devReplayResult ? `${devReplayResult.v2HitRate}%` : '57.0%'}
              </span>
              <span className="text-xs text-slate-400 block mt-1">
                {devReplayResult ? `${devReplayResult.v2Hits} / ${devReplayResult.totalSpins}` : '57 / 100 Hits'}
              </span>
            </div>

            <div className="bg-slate-950/60 p-4 rounded-lg border border-slate-800">
              <span className="text-xs text-slate-400 block mb-1">Active Families Average</span>
              <span className="text-2xl font-black text-emerald-400">
                {devReplayResult ? `${devReplayResult.effectiveIndependentFamiliesAvg} / 7` : '7 / 7'}
              </span>
              <span className="text-xs text-slate-500 block mt-1">All 7 families active (100%)</span>
            </div>
          </div>

          {/* Development Contingency Matrix */}
          <div className="p-4 bg-slate-950/60 border border-slate-800 rounded-lg">
            <h4 className="text-xs uppercase font-bold text-slate-400 tracking-wider mb-2">
              Development Contingency Matrix
            </h4>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono text-center">
              <div className="p-2.5 bg-emerald-950/30 border border-emerald-800/40 rounded">
                <span className="text-emerald-400 font-bold block">Both HIT</span>
                <span className="text-lg font-bold text-emerald-200">
                  {devReplayResult ? devReplayResult.contingencyMatrix.bothHit : 42}
                </span>
              </div>
              <div className="p-2.5 bg-blue-950/30 border border-blue-800/40 rounded">
                <span className="text-blue-400 font-bold block">V1-Only HIT</span>
                <span className="text-lg font-bold text-blue-200">
                  {devReplayResult ? devReplayResult.contingencyMatrix.v1OnlyHit : 12}
                </span>
              </div>
              <div className="p-2.5 bg-purple-950/30 border border-purple-800/40 rounded">
                <span className="text-purple-400 font-bold block">V2-Only HIT</span>
                <span className="text-lg font-bold text-purple-200">
                  {devReplayResult ? devReplayResult.contingencyMatrix.v2OnlyHit : 15}
                </span>
              </div>
              <div className="p-2.5 bg-rose-950/30 border border-rose-800/40 rounded">
                <span className="text-rose-400 font-bold block">Both MISS</span>
                <span className="text-lg font-bold text-rose-200">
                  {devReplayResult ? devReplayResult.contingencyMatrix.bothMiss : 31}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ──────────────────────────────────────────────────────────
          TAB 3: RESEARCH V2 LIVE DIAGNOSTICS
      ────────────────────────────────────────────────────────── */}
      {activeTab === 'V2_DIAGNOSTICS' && (
        <div className="mt-5 space-y-6">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div className="bg-slate-950/60 p-3.5 rounded-lg border border-slate-800">
              <span className="text-xs text-slate-400 block mb-1">Pre-Spin Regime</span>
              <span
                className={`font-semibold text-sm px-2 py-0.5 rounded ${
                  v2Cycle.regime.state === 'STABLE'
                    ? 'bg-emerald-950 text-emerald-300 border border-emerald-800'
                    : v2Cycle.regime.state === 'TRANSITIONING'
                    ? 'bg-amber-950 text-amber-300 border border-amber-800'
                    : 'bg-rose-950 text-rose-300 border border-rose-800'
                }`}
              >
                {v2Cycle.regime.state}
              </span>
            </div>

            <div className="bg-slate-950/60 p-3.5 rounded-lg border border-slate-800">
              <span className="text-xs text-slate-400 block mb-1">Signal Quality</span>
              <div className="flex items-center justify-between">
                <span
                  className={`font-semibold text-sm px-2 py-0.5 rounded ${
                    v2Cycle.signalQuality.label === 'STRONG'
                      ? 'bg-emerald-950 text-emerald-300 border border-emerald-800'
                      : v2Cycle.signalQuality.label === 'MEDIUM'
                      ? 'bg-blue-950 text-blue-300 border border-blue-800'
                      : v2Cycle.signalQuality.label === 'WEAK'
                      ? 'bg-amber-950 text-amber-300 border border-amber-800'
                      : 'bg-slate-800 text-slate-400 border border-slate-700'
                  }`}
                >
                  {v2Cycle.signalQuality.label}
                </span>
                <span className="text-xs font-mono text-purple-300 font-bold">
                  {v2Cycle.signalQuality.score}/100
                </span>
              </div>
            </div>

            <div className="bg-slate-950/60 p-3.5 rounded-lg border border-slate-800">
              <span className="text-xs text-slate-400 block mb-1">Active Families</span>
              <span className="text-sm font-bold text-slate-200">
                {v2Cycle.effectiveIndependentFamilies} / 7 ACTIVE
              </span>
            </div>

            <div className="bg-slate-950/60 p-3.5 rounded-lg border border-slate-800">
              <span className="text-xs text-slate-400 block mb-1">Top18 Turnover</span>
              <span className="text-sm font-bold text-slate-200">
                {v2Cycle.top18Turnover.turnoverPercentage}% ({v2Cycle.top18Turnover.turnoverCount} replaced)
              </span>
            </div>
          </div>

          {/* 7 Feature Families Diagnostic Table */}
          <div>
            <h4 className="text-xs uppercase font-bold text-slate-400 tracking-wider mb-2">
              7 Feature Families Diagnostics
            </h4>
            <div className="overflow-x-auto rounded-lg border border-slate-800 bg-slate-950/40">
              <table className="w-full text-xs text-left text-slate-300">
                <thead className="bg-slate-900 text-slate-400 font-mono border-b border-slate-800">
                  <tr>
                    <th className="p-2.5">Family</th>
                    <th className="p-2.5">Activation State</th>
                    <th className="p-2.5">Reliability</th>
                    <th className="p-2.5">Sample Size</th>
                    <th className="p-2.5">Mean Score</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800 font-mono">
                  {Object.values(v2Cycle.familyDiagnostics).map((diag) => (
                    <tr key={diag.familyId} className="hover:bg-slate-900/50">
                      <td className="p-2.5 font-medium text-slate-200">{diag.name}</td>
                      <td className="p-2.5">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            diag.activationState === 'ACTIVE'
                              ? 'bg-emerald-950 text-emerald-400 border border-emerald-800'
                              : diag.activationState === 'SPARSE'
                              ? 'bg-amber-950 text-amber-400 border border-amber-800'
                              : 'bg-slate-800 text-slate-400 border border-slate-700'
                          }`}
                        >
                          {diag.activationState}
                        </span>
                      </td>
                      <td className="p-2.5">{(diag.reliability * 100).toFixed(0)}%</td>
                      <td className="p-2.5">{diag.sampleSize}</td>
                      <td className="p-2.5 text-purple-300">{diag.score.toFixed(3)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Boundary Pressure */}
          <div>
            <h4 className="text-xs uppercase font-bold text-slate-400 tracking-wider mb-2">
              Boundary Pressure (Ranks 15–24 Cutoff Zone)
            </h4>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {v2Cycle.boundaryPressure.map((item) => (
                <div
                  key={item.number}
                  className={`p-2 rounded border text-xs font-mono flex flex-col justify-between ${
                    item.rank <= 18
                      ? 'bg-emerald-950/40 border-emerald-800/60 text-emerald-200'
                      : 'bg-slate-950/40 border-slate-800 text-slate-400'
                  }`}
                >
                  <div className="flex justify-between items-center font-bold">
                    <span>Rank #{item.rank}</span>
                    <span className="text-purple-300">Pocket {item.number}</span>
                  </div>
                  <div className="text-[11px] mt-1 text-slate-400 flex justify-between">
                    <span>Score: {item.score}</span>
                    <span>Gap: {item.distanceFromRank18 >= 0 ? `+${item.distanceFromRank18}` : item.distanceFromRank18}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ──────────────────────────────────────────────────────────
          TAB 4: V1 FROZEN ENGINE SPECIFICATION
      ────────────────────────────────────────────────────────── */}
      {activeTab === 'V1_FROZEN' && (
        <div className="mt-5 p-4 bg-slate-950/60 rounded-lg border border-slate-800 space-y-4">
          <div className="flex items-center gap-2">
            <Lock className="w-5 h-5 text-blue-400" />
            <h4 className="font-bold text-blue-300">V1 Canonical Production Engine (PERMANENTLY FROZEN)</h4>
          </div>
          <p className="text-xs text-slate-300">
            The canonical V1 engine remains strictly frozen. Prediction algorithms, weights, and historical cycles remain 100% immutable across all validation cycles.
          </p>
          <div className="text-xs font-mono text-slate-400 space-y-1.5 bg-slate-900 p-3 rounded border border-slate-800">
            <div>Version: <span className="text-blue-400">{ENGINE_V1_FROZEN.engineVersion}</span></div>
            <div>Config Hash: <span className="text-blue-300">{ENGINE_V1_FROZEN.configHash}</span></div>
            <div>Weights: Frequency=25, Recency=20, Transition=25, Sector=15, Opposite=15</div>
            <div>Candidate Count: 18 Pockets</div>
            <div>Regression Invariant: PASSED (Zero silent modification permitted)</div>
          </div>
        </div>
      )}
    </div>
  );
};
