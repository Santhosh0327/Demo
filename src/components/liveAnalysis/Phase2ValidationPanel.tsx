import React, { useState } from 'react';
import { useRouletteStore } from '../../store/useRouletteStore';
import { computeV2Phase2PredictionCycle, ENGINE_V2_PHASE2_FROZEN } from '../../engine/v2phase2/ResearchEnginePhase2';
import { computeTwoDozenPrediction, TWO_DOZEN_FROZEN } from '../../engine/v2phase2/twoDozenPredictor';
import {
  RAW_TOP18_COVERAGE_REFERENCE,
  RAW_TWO_DOZEN_COVERAGE_REFERENCE,
  DozenId,
  DozenPair,
  Phase2ValidationCheckpoint,
} from '../../engine/v2phase2/v2Phase2Types';
import { ENGINE_V2_PHASE1_FROZEN } from '../../engine/v2/ResearchEngineV2';
import { ENGINE_V1_FROZEN } from '../../utils/canonicalEngine';
import {
  Sparkles,
  Zap,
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
} from 'lucide-react';

export const Phase2ValidationPanel: React.FC = () => {
  const {
    spins,
    wheelType,
    phase2ValidationRun,
    startPhase2ValidationRun,
    stopPhase2ValidationRun,
    exportPhase2Validation,
  } = useRouletteStore();

  const [activeTab, setActiveTab] = useState<'VALIDATION' | 'TWO_DOZEN_DIAGNOSTICS' | 'TOP18_COMPARISON'>('VALIDATION');

  // Compute live pre-spin predictions for the next spin
  const p2Cycle = computeV2Phase2PredictionCycle('live_session', spins, wheelType);
  const twoDozenCycle = computeTwoDozenPrediction(spins, wheelType);

  const run = phase2ValidationRun;
  const isRunActive = run && run.status === 'ACTIVE';

  return (
    <div className="bg-slate-900 border border-emerald-500/30 rounded-xl p-5 shadow-2xl text-slate-100 mb-6">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-800">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-emerald-500/20 text-emerald-400 rounded-lg border border-emerald-500/40">
            <Sparkles className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="font-bold text-lg text-emerald-300">Phase 2 + Two-Dozen Research Center</h3>
              <span className="px-2 py-0.5 text-xs font-mono bg-emerald-950 text-emerald-300 rounded border border-emerald-800">
                P2: {ENGINE_V2_PHASE2_FROZEN.engineVersion}
              </span>
              <span className="px-2 py-0.5 text-xs font-mono bg-indigo-950 text-indigo-300 rounded border border-indigo-800">
                2D: {TWO_DOZEN_FROZEN.engineVersion}
              </span>
              <span className="px-2 py-0.5 text-xs font-mono bg-purple-950 text-purple-300 rounded border border-purple-800">
                P1: {ENGINE_V2_PHASE1_FROZEN.engineVersion}
              </span>
            </div>
            <p className="text-xs text-slate-400 font-mono mt-0.5">
              P2 Hash: <span className="text-emerald-400">{ENGINE_V2_PHASE2_FROZEN.configHash}</span> | 2D Hash:{' '}
              <span className="text-indigo-400">{TWO_DOZEN_FROZEN.configHash}</span>
            </p>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="flex items-center bg-slate-950 p-1 rounded-lg border border-slate-800 flex-wrap gap-1">
          <button
            onClick={() => setActiveTab('VALIDATION')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-all flex items-center gap-1.5 ${
              activeTab === 'VALIDATION'
                ? 'bg-emerald-600 text-white shadow'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
            }`}
          >
            <Zap className="w-3.5 h-3.5" />
            Phase-2 Validation
          </button>
          <button
            onClick={() => setActiveTab('TWO_DOZEN_DIAGNOSTICS')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-all flex items-center gap-1.5 ${
              activeTab === 'TWO_DOZEN_DIAGNOSTICS'
                ? 'bg-indigo-600 text-white shadow'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
            }`}
          >
            <Target className="w-3.5 h-3.5" />
            Two-Dozen Engine
          </button>
          <button
            onClick={() => setActiveTab('TOP18_COMPARISON')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-all flex items-center gap-1.5 ${
              activeTab === 'TOP18_COMPARISON'
                ? 'bg-purple-600 text-white shadow'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            3-Way Top18 Matrix
          </button>
        </div>
      </div>

      {/* ── LIVE PRE-SPIN PREDICTIONS BANNER ─────────────────────────────────── */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
        {/* Next Two-Dozen Card */}
        <div className="bg-slate-950 border border-indigo-500/30 rounded-lg p-4">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-bold uppercase tracking-wider text-indigo-400 flex items-center gap-1.5">
              <Target className="w-4 h-4" /> Next Two-Dozen Prediction
            </span>
            <span
              className={`text-xs px-2 py-0.5 rounded font-mono font-bold ${
                twoDozenCycle.signalQuality.label === 'STRONG'
                  ? 'bg-emerald-900 text-emerald-300 border border-emerald-600'
                  : twoDozenCycle.signalQuality.label === 'MEDIUM'
                  ? 'bg-blue-900 text-blue-300 border border-blue-600'
                  : twoDozenCycle.signalQuality.label === 'WEAK'
                  ? 'bg-amber-900 text-amber-300 border border-amber-600'
                  : 'bg-red-900 text-red-300 border border-red-600'
              }`}
            >
              Signal: {twoDozenCycle.signalQuality.label} ({twoDozenCycle.signalQuality.score})
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2 mb-3">
            {(['D1', 'D2', 'D3'] as DozenId[]).map((d) => {
              const entry = twoDozenCycle.dozens[d];
              const isSelected = entry.isSelected;
              return (
                <div
                  key={d}
                  className={`p-2.5 rounded-lg border text-center transition-all ${
                    isSelected
                      ? 'bg-indigo-950/80 border-indigo-500 text-white shadow-md'
                      : 'bg-slate-900/60 border-slate-800 text-slate-500 opacity-60'
                  }`}
                >
                  <div className="text-xs font-bold">{d === 'D1' ? '1st Dozen' : d === 'D2' ? '2nd Dozen' : '3rd Dozen'}</div>
                  <div className="text-[10px] text-slate-400 mb-1">{d === 'D1' ? '1–12' : d === 'D2' ? '13–24' : '25–36'}</div>
                  <div className="text-base font-extrabold font-mono text-indigo-300">
                    {entry.score.toFixed(3)}
                  </div>
                  <span
                    className={`inline-block mt-1 px-1.5 py-0.5 text-[9px] font-bold rounded uppercase ${
                      isSelected ? 'bg-emerald-600 text-white' : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    {isSelected ? 'SELECTED' : 'EXCLUDED'}
                  </span>
                </div>
              );
            })}
          </div>

          <div className="flex items-center justify-between text-xs bg-slate-900 px-3 py-2 rounded border border-slate-800">
            <div>
              Prediction: <span className="font-bold text-emerald-400">{twoDozenCycle.selectedDozens.join(' + ')}</span> (24 pockets)
            </div>
            <div>
              Excluded: <span className="font-bold text-red-400">{twoDozenCycle.excludedDozen}</span>
            </div>
            <div className="text-[11px] text-slate-400">
              Raw Ref: <span className="font-mono text-slate-300">64.86%</span>
            </div>
          </div>
        </div>

        {/* Next Phase-2 Top18 Card */}
        <div className="bg-slate-950 border border-emerald-500/30 rounded-lg p-4">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold uppercase tracking-wider text-emerald-400 flex items-center gap-1.5">
              <Sparkles className="w-4 h-4" /> Next Phase-2 Top18
            </span>
            <div className="flex items-center gap-1.5">
              <span className="text-xs px-2 py-0.5 rounded font-mono bg-slate-900 text-slate-300 border border-slate-700">
                Regime: {p2Cycle.regime.state}
              </span>
              <span
                className={`text-xs px-2 py-0.5 rounded font-mono font-bold ${
                  p2Cycle.signalQuality.label === 'STRONG'
                    ? 'bg-emerald-900 text-emerald-300 border border-emerald-600'
                    : p2Cycle.signalQuality.label === 'MEDIUM'
                    ? 'bg-blue-900 text-blue-300 border border-blue-600'
                    : p2Cycle.signalQuality.label === 'WEAK'
                    ? 'bg-amber-900 text-amber-300 border border-amber-600'
                    : 'bg-red-900 text-red-300 border border-red-600'
                }`}
              >
                {p2Cycle.signalQuality.label} ({p2Cycle.signalQuality.score})
              </span>
            </div>
          </div>

          <div className="flex flex-wrap gap-1 p-2 bg-slate-900 rounded border border-slate-800 mb-2">
            {p2Cycle.exactTop18.map((num, i) => (
              <span
                key={num}
                className={`w-7 h-7 flex items-center justify-center rounded text-xs font-bold font-mono ${
                  i < 6
                    ? 'bg-emerald-600 text-white shadow'
                    : i < 12
                    ? 'bg-emerald-950 text-emerald-300 border border-emerald-800'
                    : 'bg-slate-800 text-slate-300'
                }`}
              >
                {num}
              </span>
            ))}
          </div>

          <div className="flex items-center justify-between text-[11px] text-slate-400 px-1">
            <span>Shrinkage: <strong className="text-emerald-400">ACTIVE</strong></span>
            <span>Independent Families: <strong className="text-emerald-400">{p2Cycle.correlationDiagnostic.effectiveIndependentFamilyCount}</strong></span>
            <span>Cutoff Sep: <strong className="text-emerald-400">{p2Cycle.signalQuality.rankingSeparation.toFixed(3)}</strong></span>
            <span>Raw Ref: <strong className="text-slate-300">48.65%</strong></span>
          </div>
        </div>
      </div>

      {/* ── ACTION CONTROLS BAR ────────────────────────────────────────────── */}
      <div className="flex flex-wrap items-center justify-between gap-3 my-4 p-3 bg-slate-950 rounded-lg border border-slate-800">
        <div className="flex items-center gap-2">
          {!isRunActive ? (
            <button
              onClick={() => startPhase2ValidationRun()}
              className="px-4 py-2 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-bold text-xs rounded-lg shadow-lg flex items-center gap-2 transition-all"
            >
              <Play className="w-4 h-4 fill-current" />
              START NEW PHASE 2 + TWO-DOZEN BLIND VALIDATION
            </button>
          ) : (
            <button
              onClick={() => stopPhase2ValidationRun()}
              className="px-4 py-2 bg-red-600 hover:bg-red-500 text-white font-bold text-xs rounded-lg shadow-lg flex items-center gap-2 transition-all"
            >
              <Square className="w-4 h-4 fill-current" />
              STOP VALIDATION RUN
            </button>
          )}

          {isRunActive && (
            <span className="flex items-center gap-1.5 px-3 py-1 bg-emerald-950 text-emerald-400 text-xs font-mono font-bold rounded-lg border border-emerald-700 animate-pulse">
              <span className="w-2 h-2 rounded-full bg-emerald-400"></span>
              VALIDATION ACTIVE: {run.totalSpins} SPINS
            </span>
          )}
        </div>

        {run && (
          <div className="flex items-center gap-2">
            <button
              onClick={() => exportPhase2Validation('json')}
              className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs rounded border border-slate-700 flex items-center gap-1.5"
            >
              <FileCode className="w-3.5 h-3.5" />
              Export JSON
            </button>
            <button
              onClick={() => exportPhase2Validation('csv')}
              className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs rounded border border-slate-700 flex items-center gap-1.5"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              Phase-2 CSV
            </button>
            <button
              onClick={() => exportPhase2Validation('twodozen_csv')}
              className="px-2.5 py-1.5 bg-indigo-950 hover:bg-indigo-900 text-indigo-300 text-xs rounded border border-indigo-700 flex items-center gap-1.5"
            >
              <Target className="w-3.5 h-3.5" />
              Two-Dozen CSV
            </button>
          </div>
        )}
      </div>

      {/* ── TAB 1: VALIDATION DASHBOARD ────────────────────────────────────── */}
      {activeTab === 'VALIDATION' && (
        <div className="space-y-4">
          {!run ? (
            <div className="text-center py-8 bg-slate-950/60 rounded-lg border border-slate-800">
              <ShieldCheck className="w-10 h-10 text-emerald-500 mx-auto mb-2 opacity-50" />
              <h4 className="font-bold text-slate-300">No Phase-2 Validation Run Active</h4>
              <p className="text-xs text-slate-400 max-w-md mx-auto mt-1">
                Click "Start New Phase 2 + Two-Dozen Blind Validation" above to initiate a strictly fresh unseen run starting at 0/0.
              </p>
            </div>
          ) : (
            <>
              {/* Top Summary Comparison Cards */}
              <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                {/* Two-Dozen Validation Card */}
                <div className="p-4 rounded-lg bg-indigo-950/40 border border-indigo-500/40">
                  <div className="text-xs text-indigo-400 font-bold uppercase tracking-wider mb-1 flex items-center justify-between">
                    <span>Two-Dozen Module</span>
                    <span className="text-[10px] text-slate-400">Ref: 64.86%</span>
                  </div>
                  <div className="text-2xl font-extrabold font-mono text-white">
                    {run.twoDozen.hits} / {run.totalSpins}
                  </div>
                  <div className="flex items-baseline gap-2 mt-1">
                    <span className="text-lg font-bold text-indigo-300">{run.twoDozen.hitRate.toFixed(2)}%</span>
                    <span
                      className={`text-xs font-bold font-mono ${
                        run.twoDozen.diffPp >= 0 ? 'text-emerald-400' : 'text-red-400'
                      }`}
                    >
                      {run.twoDozen.diffPp >= 0 ? '+' : ''}
                      {run.twoDozen.diffPp.toFixed(2)} pp
                    </span>
                  </div>
                  <div className="text-[10px] text-slate-400 mt-2">
                    Zeros: {run.twoDozen.zeroCount} ({run.twoDozen.zeroRate.toFixed(1)}%)
                  </div>
                </div>

                {/* V2 Phase-2 Top18 Card */}
                <div className="p-4 rounded-lg bg-emerald-950/40 border border-emerald-500/40">
                  <div className="text-xs text-emerald-400 font-bold uppercase tracking-wider mb-1 flex items-center justify-between">
                    <span>Phase-2 Top18</span>
                    <span className="text-[10px] text-slate-400">Ref: 48.65%</span>
                  </div>
                  <div className="text-2xl font-extrabold font-mono text-white">
                    {run.top18.v2p2.hits} / {run.totalSpins}
                  </div>
                  <div className="flex items-baseline gap-2 mt-1">
                    <span className="text-lg font-bold text-emerald-300">{run.top18.v2p2.hitRate.toFixed(2)}%</span>
                    <span
                      className={`text-xs font-bold font-mono ${
                        run.top18.v2p2.diffPp >= 0 ? 'text-emerald-400' : 'text-red-400'
                      }`}
                    >
                      {run.top18.v2p2.diffPp >= 0 ? '+' : ''}
                      {run.top18.v2p2.diffPp.toFixed(2)} pp
                    </span>
                  </div>
                  <div className="text-[10px] text-slate-400 mt-2">
                    Streak: {run.top18.streaks.v2p2.currentHit > 0 ? `${run.top18.streaks.v2p2.currentHit} HIT` : `${run.top18.streaks.v2p2.currentMiss} MISS`}
                  </div>
                </div>

                {/* V2 Phase-1 Frozen Card */}
                <div className="p-4 rounded-lg bg-purple-950/40 border border-purple-500/40">
                  <div className="text-xs text-purple-400 font-bold uppercase tracking-wider mb-1 flex items-center justify-between">
                    <span>V2 Phase-1 (Frozen)</span>
                    <span className="text-[10px] text-slate-400">Ref: 48.65%</span>
                  </div>
                  <div className="text-2xl font-extrabold font-mono text-white">
                    {run.top18.v2p1.hits} / {run.totalSpins}
                  </div>
                  <div className="flex items-baseline gap-2 mt-1">
                    <span className="text-lg font-bold text-purple-300">{run.top18.v2p1.hitRate.toFixed(2)}%</span>
                    <span
                      className={`text-xs font-bold font-mono ${
                        run.top18.v2p1.diffPp >= 0 ? 'text-emerald-400' : 'text-red-400'
                      }`}
                    >
                      {run.top18.v2p1.diffPp >= 0 ? '+' : ''}
                      {run.top18.v2p1.diffPp.toFixed(2)} pp
                    </span>
                  </div>
                  <div className="text-[10px] text-slate-400 mt-2">
                    Diff vs P2: {(run.top18.v2p2.hitRate - run.top18.v2p1.hitRate).toFixed(2)} pp
                  </div>
                </div>

                {/* Production V1 Card */}
                <div className="p-4 rounded-lg bg-blue-950/40 border border-blue-500/40">
                  <div className="text-xs text-blue-400 font-bold uppercase tracking-wider mb-1 flex items-center justify-between">
                    <span>V1 (Canonical)</span>
                    <span className="text-[10px] text-slate-400">Ref: 48.65%</span>
                  </div>
                  <div className="text-2xl font-extrabold font-mono text-white">
                    {run.top18.v1.hits} / {run.totalSpins}
                  </div>
                  <div className="flex items-baseline gap-2 mt-1">
                    <span className="text-lg font-bold text-blue-300">{run.top18.v1.hitRate.toFixed(2)}%</span>
                    <span
                      className={`text-xs font-bold font-mono ${
                        run.top18.v1.diffPp >= 0 ? 'text-emerald-400' : 'text-red-400'
                      }`}
                    >
                      {run.top18.v1.diffPp >= 0 ? '+' : ''}
                      {run.top18.v1.diffPp.toFixed(2)} pp
                    </span>
                  </div>
                  <div className="text-[10px] text-slate-400 mt-2">
                    Diff vs P2: {(run.top18.v2p2.hitRate - run.top18.v1.hitRate).toFixed(2)} pp
                  </div>
                </div>
              </div>

              {/* Two-Dozen Breakdown Cards */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Pair Performance */}
                <div className="p-4 bg-slate-950 rounded-lg border border-slate-800">
                  <h4 className="text-xs font-bold uppercase text-slate-400 mb-3">Pair-Specific Performance</h4>
                  <div className="grid grid-cols-3 gap-2">
                    {(['D1_D2', 'D1_D3', 'D2_D3'] as DozenPair[]).map((pair) => {
                      const stats = run.twoDozen.pairs[pair];
                      return (
                        <div key={pair} className="p-2.5 rounded bg-slate-900 border border-slate-800 text-center">
                          <div className="text-xs font-bold text-indigo-300">{pair.replace('_', ' + ')}</div>
                          <div className="text-sm font-extrabold font-mono text-white my-0.5">
                            {stats.hits} / {stats.n}
                          </div>
                          <div className="text-xs text-slate-400 font-mono">{stats.hitRate.toFixed(1)}%</div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Actual Dozen Rank Distribution */}
                <div className="p-4 bg-slate-950 rounded-lg border border-slate-800">
                  <h4 className="text-xs font-bold uppercase text-slate-400 mb-3">Actual Outcome Rank Distribution</h4>
                  <div className="grid grid-cols-4 gap-2">
                    <div className="p-2.5 rounded bg-emerald-950/40 border border-emerald-800/40 text-center">
                      <div className="text-[10px] text-emerald-400 uppercase font-bold">Rank #1</div>
                      <div className="text-base font-bold font-mono text-white">{run.twoDozen.actualDozenRankings.rank1.count}</div>
                      <div className="text-[10px] text-slate-400">{run.twoDozen.actualDozenRankings.rank1.rate}%</div>
                    </div>
                    <div className="p-2.5 rounded bg-blue-950/40 border border-blue-800/40 text-center">
                      <div className="text-[10px] text-blue-400 uppercase font-bold">Rank #2</div>
                      <div className="text-base font-bold font-mono text-white">{run.twoDozen.actualDozenRankings.rank2.count}</div>
                      <div className="text-[10px] text-slate-400">{run.twoDozen.actualDozenRankings.rank2.rate}%</div>
                    </div>
                    <div className="p-2.5 rounded bg-red-950/40 border border-red-800/40 text-center">
                      <div className="text-[10px] text-red-400 uppercase font-bold">Excluded (#3)</div>
                      <div className="text-base font-bold font-mono text-white">{run.twoDozen.actualDozenRankings.rank3.count}</div>
                      <div className="text-[10px] text-slate-400">{run.twoDozen.actualDozenRankings.rank3.rate}%</div>
                    </div>
                    <div className="p-2.5 rounded bg-slate-900 border border-slate-800 text-center">
                      <div className="text-[10px] text-amber-400 uppercase font-bold">Zero (0)</div>
                      <div className="text-base font-bold font-mono text-white">{run.twoDozen.actualDozenRankings.zero.count}</div>
                      <div className="text-[10px] text-slate-400">{run.twoDozen.actualDozenRankings.zero.rate}%</div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Milestones Checkpoints */}
              {run.checkpoints.length > 0 && (
                <div className="p-4 bg-slate-950 rounded-lg border border-slate-800">
                  <h4 className="text-xs font-bold uppercase text-slate-400 mb-2">Milestone Checkpoints</h4>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-slate-900 text-slate-400 font-mono">
                        <tr>
                          <th className="p-2">Milestone</th>
                          <th className="p-2">Two-Dozen Hits</th>
                          <th className="p-2">Two-Dozen Hit Rate</th>
                          <th className="p-2">Two-Dozen Lift</th>
                          <th className="p-2">V2P2 Hits</th>
                          <th className="p-2">V2P2 Hit Rate</th>
                          <th className="p-2">V1 Hit Rate</th>
                          <th className="p-2">V2P1 Hit Rate</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800">
                        {run.checkpoints.map((cp: Phase2ValidationCheckpoint) => (
                          <tr key={cp.milestone}>
                            <td className="p-2 font-bold text-emerald-400">{cp.milestone} Spins</td>
                            <td className="p-2 font-mono">{cp.twoDozen.hits} / {cp.milestone}</td>
                            <td className="p-2 font-mono text-indigo-300 font-bold">{cp.twoDozen.hitRate.toFixed(2)}%</td>
                            <td className="p-2 font-mono">{cp.twoDozen.diffPp >= 0 ? '+' : ''}{cp.twoDozen.diffPp.toFixed(2)} pp</td>
                            <td className="p-2 font-mono">{cp.top18.v2p2.hits} / {cp.milestone}</td>
                            <td className="p-2 font-mono text-emerald-300 font-bold">{cp.top18.v2p2.hitRate.toFixed(2)}%</td>
                            <td className="p-2 font-mono text-blue-300">{cp.top18.v1.hitRate.toFixed(2)}%</td>
                            <td className="p-2 font-mono text-purple-300">{cp.top18.v2p1.hitRate.toFixed(2)}%</td>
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

      {/* ── TAB 2: TWO-DOZEN ENGINE DIAGNOSTICS ──────────────────────────────── */}
      {activeTab === 'TWO_DOZEN_DIAGNOSTICS' && (
        <div className="space-y-4">
          <div className="p-4 bg-slate-950 rounded-lg border border-slate-800">
            <h4 className="text-xs font-bold uppercase text-indigo-400 mb-2">Category-Level Transition Matrix (3x3)</h4>
            <div className="grid grid-cols-4 gap-2 text-center text-xs font-mono max-w-md">
              <div className="p-2 text-slate-500 font-bold">From \ To</div>
              <div className="p-2 bg-slate-900 font-bold text-indigo-300">D1</div>
              <div className="p-2 bg-slate-900 font-bold text-indigo-300">D2</div>
              <div className="p-2 bg-slate-900 font-bold text-indigo-300">D3</div>

              {(['D1', 'D2', 'D3'] as DozenId[]).map((fromD) => (
                <React.Fragment key={fromD}>
                  <div className="p-2 bg-slate-900 font-bold text-indigo-300">{fromD}</div>
                  {(['D1', 'D2', 'D3'] as DozenId[]).map((toD) => (
                    <div key={toD} className="p-2 bg-slate-900/60 rounded">
                      {twoDozenCycle.diagnostics.transitionMatrix[fromD][toD]}
                    </div>
                  ))}
                </React.Fragment>
              ))}
            </div>
          </div>

          <div className="p-4 bg-slate-950 rounded-lg border border-slate-800">
            <h4 className="text-xs font-bold uppercase text-slate-400 mb-2">Multi-Window Dozen Frequencies</h4>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left font-mono">
                <thead className="bg-slate-900 text-slate-400">
                  <tr>
                    <th className="p-2">Dozen</th>
                    <th className="p-2">Window 5</th>
                    <th className="p-2">Window 15</th>
                    <th className="p-2">Window 30</th>
                    <th className="p-2">Window 60</th>
                    <th className="p-2">Recency Gap</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {(['D1', 'D2', 'D3'] as DozenId[]).map((d) => (
                    <tr key={d}>
                      <td className="p-2 font-bold text-indigo-300">{d} ({d === 'D1' ? '1–12' : d === 'D2' ? '13–24' : '25–36'})</td>
                      <td className="p-2">{(twoDozenCycle.diagnostics.multiWindowFrequencies.w5[d] * 100).toFixed(1)}%</td>
                      <td className="p-2">{(twoDozenCycle.diagnostics.multiWindowFrequencies.w15[d] * 100).toFixed(1)}%</td>
                      <td className="p-2">{(twoDozenCycle.diagnostics.multiWindowFrequencies.w30[d] * 100).toFixed(1)}%</td>
                      <td className="p-2">{(twoDozenCycle.diagnostics.multiWindowFrequencies.w60[d] * 100).toFixed(1)}%</td>
                      <td className="p-2 text-slate-400">{twoDozenCycle.dozens[d].recencyGap} spins</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ── TAB 3: 3-WAY TOP18 AGREEMENT MATRIX ─────────────────────────────── */}
      {activeTab === 'TOP18_COMPARISON' && (
        <div className="space-y-4">
          <div className="p-4 bg-slate-950 rounded-lg border border-slate-800">
            <h4 className="text-xs font-bold uppercase text-purple-400 mb-3">3-Way Top18 Consensus Agreement Matrix</h4>
            {run ? (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono">
                <div className="p-3 bg-emerald-950/40 border border-emerald-800/40 rounded text-center">
                  <div className="text-slate-400 text-[10px]">ALL 3 HIT</div>
                  <div className="text-lg font-bold text-emerald-300">{run.top18.agreementMatrix.allThreeHit}</div>
                </div>
                <div className="p-3 bg-red-950/40 border border-red-800/40 rounded text-center">
                  <div className="text-slate-400 text-[10px]">ALL 3 MISS</div>
                  <div className="text-lg font-bold text-red-300">{run.top18.agreementMatrix.allThreeMiss}</div>
                </div>
                <div className="p-3 bg-blue-950/40 border border-blue-800/40 rounded text-center">
                  <div className="text-slate-400 text-[10px]">V1 ONLY</div>
                  <div className="text-lg font-bold text-blue-300">{run.top18.agreementMatrix.v1Only}</div>
                </div>
                <div className="p-3 bg-purple-950/40 border border-purple-800/40 rounded text-center">
                  <div className="text-slate-400 text-[10px]">V2P1 ONLY</div>
                  <div className="text-lg font-bold text-purple-300">{run.top18.agreementMatrix.v2p1Only}</div>
                </div>
                <div className="p-3 bg-emerald-950/40 border border-emerald-800/40 rounded text-center">
                  <div className="text-slate-400 text-[10px]">V2P2 ONLY</div>
                  <div className="text-lg font-bold text-emerald-300">{run.top18.agreementMatrix.v2p2Only}</div>
                </div>
                <div className="p-3 bg-slate-900 border border-slate-800 rounded text-center">
                  <div className="text-slate-400 text-[10px]">V1 + V2P1 HIT</div>
                  <div className="text-lg font-bold text-white">{run.top18.agreementMatrix.v1_v2p1_hit}</div>
                </div>
                <div className="p-3 bg-slate-900 border border-slate-800 rounded text-center">
                  <div className="text-slate-400 text-[10px]">V1 + V2P2 HIT</div>
                  <div className="text-lg font-bold text-white">{run.top18.agreementMatrix.v1_v2p2_hit}</div>
                </div>
                <div className="p-3 bg-slate-900 border border-slate-800 rounded text-center">
                  <div className="text-slate-400 text-[10px]">V2P1 + V2P2 HIT</div>
                  <div className="text-lg font-bold text-white">{run.top18.agreementMatrix.v2p1_v2p2_hit}</div>
                </div>
              </div>
            ) : (
              <p className="text-xs text-slate-400">Start a validation run to view live agreement matrix.</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
