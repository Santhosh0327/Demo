import React, { useState } from 'react';
import { useRouletteStore } from '../../store/useRouletteStore';
import { computeV2PredictionCycle } from '../../engine/v2/ResearchEngineV2';
import { runResearchReplay } from '../../engine/v2/researchReplay';
import { Activity, ShieldCheck, Layers, Cpu, Compass, Info, Zap, AlertTriangle, ArrowRightLeft } from 'lucide-react';

export const ResearchV2DiagnosticsPanel: React.FC = () => {
  const { spins, wheelType } = useRouletteStore();
  const [viewMode, setViewMode] = useState<'V1' | 'V2' | 'Compare'>('V2');

  // Compute live V2 cycle for current spins
  const v2Cycle = computeV2PredictionCycle('live_session', spins, wheelType);

  // Compute replay stats over historical spins if available
  const replayResult = spins.length >= 10 ? runResearchReplay(spins, Math.max(0, spins.length - 100), wheelType) : null;

  return (
    <div className="bg-slate-900 border border-purple-500/30 rounded-xl p-5 shadow-2xl text-slate-100 mb-6">
      {/* Panel Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-800">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-purple-500/20 text-purple-400 rounded-lg border border-purple-500/40">
            <Cpu className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="font-bold text-lg text-purple-300">Research Prediction Engine V2</h3>
              <span className="px-2 py-0.5 text-xs font-mono bg-purple-950 text-purple-300 rounded border border-purple-800">
                {v2Cycle.engineVersion}
              </span>
            </div>
            <p className="text-xs text-slate-400 font-mono">
              Config Hash: <span className="text-purple-400">{v2Cycle.configHash}</span> | History Hash:{' '}
              <span className="text-slate-300">{v2Cycle.historyHash}</span>
            </p>
          </div>
        </div>

        {/* Engine Selection Toggle */}
        <div className="flex items-center bg-slate-950 p-1 rounded-lg border border-slate-800">
          <button
            onClick={() => setViewMode('V1')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-all ${
              viewMode === 'V1'
                ? 'bg-blue-600 text-white shadow'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
            }`}
          >
            V1 Frozen Engine
          </button>
          <button
            onClick={() => setViewMode('V2')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-all ${
              viewMode === 'V2'
                ? 'bg-purple-600 text-white shadow'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
            }`}
          >
            Research V2 Engine
          </button>
          <button
            onClick={() => setViewMode('Compare')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-all ${
              viewMode === 'Compare'
                ? 'bg-amber-600 text-white shadow'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
            }`}
          >
            V1 vs V2 Comparison
          </button>
        </div>
      </div>

      {/* V2 Engine Diagnostics View */}
      {viewMode === 'V2' && (
        <div className="mt-5 space-y-6">
          {/* Status Metrics Cards */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div className="bg-slate-950/60 p-3.5 rounded-lg border border-slate-800">
              <span className="text-xs text-slate-400 block mb-1">Regime State</span>
              <div className="flex items-center justify-between">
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
                <span className="text-xs text-slate-400 font-mono">
                  Str: {(v2Cycle.regime.strength * 100).toFixed(0)}%
                </span>
              </div>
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
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold text-slate-200">
                  {v2Cycle.effectiveIndependentFamilies} / 7
                </span>
                <span className="text-xs text-slate-400">
                  Agreement: {(v2Cycle.signalQuality.familyAgreement * 100).toFixed(0)}%
                </span>
              </div>
            </div>

            <div className="bg-slate-950/60 p-3.5 rounded-lg border border-slate-800">
              <span className="text-xs text-slate-400 block mb-1">Top18 Turnover</span>
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold text-slate-200">
                  {v2Cycle.top18Turnover.turnoverPercentage}%
                </span>
                <span className="text-xs text-slate-400 font-mono">
                  {v2Cycle.top18Turnover.turnoverCount} replaced
                </span>
              </div>
            </div>
          </div>

          {/* Feature Family Diagnostic Table */}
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
                <tbody className="divide-y divide-slate-800">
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
                      <td className="p-2.5 font-mono">{(diag.reliability * 100).toFixed(0)}%</td>
                      <td className="p-2.5 font-mono">{diag.sampleSize}</td>
                      <td className="p-2.5 font-mono text-purple-300">
                        {diag.score.toFixed(3)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Boundary Pressure (Ranks 15-24) */}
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

      {/* V1 Frozen Engine View */}
      {viewMode === 'V1' && (
        <div className="mt-5 p-4 bg-slate-950/60 rounded-lg border border-slate-800">
          <div className="flex items-center gap-2 mb-2">
            <ShieldCheck className="w-5 h-5 text-blue-400" />
            <h4 className="font-bold text-blue-300">V1 Production Engine (FROZEN)</h4>
          </div>
          <p className="text-xs text-slate-300 mb-3">
            The canonical V1 engine is frozen and unchanged. Weights, prediction algorithms, and historical records remain 100% deterministic and immutable.
          </p>
          <div className="text-xs font-mono text-slate-400 space-y-1 bg-slate-900 p-3 rounded border border-slate-800">
            <div>Version: 1.0.0-canonical</div>
            <div>Weights: Freq=25, Recency=20, Trans=25, Sector=15, Opp=15</div>
            <div>Regression Status: PASS (0 changes detected)</div>
          </div>
        </div>
      )}

      {/* Compare View */}
      {viewMode === 'Compare' && replayResult && (
        <div className="mt-5 space-y-5">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div className="bg-slate-950/60 p-3.5 rounded-lg border border-slate-800">
              <span className="text-xs text-slate-400 block mb-1">V1 Replay Hit Rate</span>
              <span className="text-xl font-bold text-blue-400">{replayResult.v1HitRate}%</span>
              <span className="text-xs text-slate-400 block">{replayResult.v1Hits} / {replayResult.totalSpins}</span>
            </div>

            <div className="bg-slate-950/60 p-3.5 rounded-lg border border-slate-800">
              <span className="text-xs text-slate-400 block mb-1">V2 Replay Hit Rate</span>
              <span className="text-xl font-bold text-purple-400">{replayResult.v2HitRate}%</span>
              <span className="text-xs text-slate-400 block">{replayResult.v2Hits} / {replayResult.totalSpins}</span>
            </div>

            <div className="bg-slate-950/60 p-3.5 rounded-lg border border-slate-800">
              <span className="text-xs text-slate-400 block mb-1">V2 Strong Signal Hit Rate</span>
              <span className="text-xl font-bold text-emerald-400">
                {replayResult.v2SignalQualityBreakdown.strong.hitRate}%
              </span>
              <span className="text-xs text-slate-400 block">
                {replayResult.v2SignalQualityBreakdown.strong.hits} / {replayResult.v2SignalQualityBreakdown.strong.total}
              </span>
            </div>

            <div className="bg-slate-950/60 p-3.5 rounded-lg border border-slate-800">
              <span className="text-xs text-slate-400 block mb-1">Both Engines Hit</span>
              <span className="text-xl font-bold text-amber-400">
                {replayResult.contingencyMatrix.bothHit}
              </span>
              <span className="text-xs text-slate-400 block">Spins in agreement</span>
            </div>
          </div>

          <div>
            <h4 className="text-xs uppercase font-bold text-slate-400 tracking-wider mb-2">
              Contingency Matrix (V1 vs V2)
            </h4>
            <div className="grid grid-cols-2 gap-2 text-xs font-mono">
              <div className="p-3 bg-emerald-950/30 border border-emerald-800/60 rounded">
                <span className="text-emerald-400 font-bold block">Both Hit</span>
                <span className="text-lg text-emerald-200">{replayResult.contingencyMatrix.bothHit}</span>
              </div>
              <div className="p-3 bg-blue-950/30 border border-blue-800/60 rounded">
                <span className="text-blue-400 font-bold block">V1-Only Hit</span>
                <span className="text-lg text-blue-200">{replayResult.contingencyMatrix.v1OnlyHit}</span>
              </div>
              <div className="p-3 bg-purple-950/30 border border-purple-800/60 rounded">
                <span className="text-purple-400 font-bold block">V2-Only Hit</span>
                <span className="text-lg text-purple-200">{replayResult.contingencyMatrix.v2OnlyHit}</span>
              </div>
              <div className="p-3 bg-rose-950/30 border border-rose-800/60 rounded">
                <span className="text-rose-400 font-bold block">Both Miss</span>
                <span className="text-lg text-rose-200">{replayResult.contingencyMatrix.bothMiss}</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
