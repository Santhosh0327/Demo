import React from 'react';
import { useRouletteStore } from '../../store/useRouletteStore';
import { ShieldCheck, Activity, Layers, Cpu, Compass, Info } from 'lucide-react';

export const SystemIntegrityPanel: React.FC = () => {
  const {
    latestSnapshot,
    evaluations,
    performanceStats,
    spins,
    pnlConfig,
    evaluationTargetFilter,
    systemIntegrityPanelOpen,
    toggleSystemIntegrityPanel,
    currentCanonicalCycle,
  } = useRouletteStore();

  if (!systemIntegrityPanelOpen) return null;

  const version = latestSnapshot?.version ?? 0;
  const cutoffIndex = latestSnapshot?.spinCutoffIndex ?? 0;
  const latestSpinIndex = spins.length;

  // Integrity Invariant Checks
  const pendingSnapshotValid = !!latestSnapshot && !!latestSnapshot.preSpinSnapshot;
  const evaluationTargetValid =
    !!latestSnapshot?.preSpinSnapshot?.evaluationTarget?.exactNumbers &&
    latestSnapshot.preSpinSnapshot.evaluationTarget.exactNumbers.length > 0;
  const pnlSnapshotValid = !!latestSnapshot?.betPlanSnapshot && latestSnapshot.betPlanSnapshot.isConfigured;

  const diff = latestSnapshot?.comparisonByFilter?.[evaluationTargetFilter];
  const currSet = new Set(latestSnapshot?.targetNumbers || []);
  const addedSubsetPass = !diff || diff.added.every((x) => currSet.has(x));
  const removedDisjointPass = !diff || diff.removed.every((x) => !currSet.has(x));
  const candidateSyncPass = addedSubsetPass && removedDisjointPass;

  const pnlSummary = performanceStats.pnlSummary;
  const startingBankroll = pnlConfig.startingBankroll || 10000;
  const netEqPass =
    !pnlSummary ||
    Math.abs(
      pnlSummary.cumulativePnl - (pnlSummary.totalReturnedAllSpins - pnlSummary.totalStakedAllSpins)
    ) < 1e-4;
  const bankrollEqPass =
    !pnlSummary ||
    Math.abs(pnlSummary.currentBankroll - (startingBankroll + pnlSummary.cumulativePnl)) < 1e-4;
  const ledgerBalancePass = netEqPass && bankrollEqPass;

  const spinEvalCounts = new Map<string, number>();
  let duplicateFound = false;
  evaluations.forEach((e) => {
    const count = (spinEvalCounts.get(e.spinId) || 0) + 1;
    spinEvalCounts.set(e.spinId, count);
    if (count > 1) duplicateFound = true;
  });
  const duplicateSettlementPass = !duplicateFound;
  const lookAheadCheckPass = cutoffIndex === latestSpinIndex;

  const allChecksPass =
    pendingSnapshotValid &&
    evaluationTargetValid &&
    pnlSnapshotValid &&
    candidateSyncPass &&
    ledgerBalancePass &&
    duplicateSettlementPass &&
    lookAheadCheckPass;

  // Diagnostics Data from Canonical Cycle
  const sigQual = currentCanonicalCycle?.signalQuality;
  const featAct = currentCanonicalCycle?.featureActivation;
  const famDiv = currentCanonicalCycle?.familyDiversity;
  const turnover = currentCanonicalCycle?.top18Turnover;
  const boundary = currentCanonicalCycle?.boundaryPressure || [];

  return (
    <div className="rounded-2xl border border-cyan-500/40 bg-[#0B0F19] p-4 text-xs font-mono text-slate-200 shadow-2xl space-y-4 mb-6">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-[#232D3F] pb-2">
        <div className="flex items-center gap-2">
          <ShieldCheck className={`h-5 w-5 ${allChecksPass ? 'text-emerald-400' : 'text-rose-400'}`} />
          <h4 className="font-extrabold uppercase tracking-wider text-slate-100 text-sm">
            ENGINE DIAGNOSTICS &amp; INTEGRITY PANEL
          </h4>
        </div>
        <button
          onClick={toggleSystemIntegrityPanel}
          className="text-slate-400 hover:text-slate-200 font-sans text-xs px-2 py-1 rounded bg-[#161D29] border border-[#232D3F]"
        >
          Close
        </button>
      </div>

      {/* Signal Quality Card */}
      {sigQual && (
        <div className="bg-[#121927] p-3 rounded-xl border border-cyan-500/30">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-cyan-400" />
              <span className="font-bold text-slate-200 uppercase">Structural Signal Quality:</span>
            </div>
            <span
              className={`px-2.5 py-0.5 rounded-full font-black text-xs ${
                sigQual.label === 'STRONG STRUCTURAL SIGNAL'
                  ? 'bg-emerald-950 text-emerald-300 border border-emerald-500/50'
                  : sigQual.label === 'MODERATE STRUCTURAL SIGNAL'
                  ? 'bg-amber-950 text-amber-300 border border-amber-500/50'
                  : 'bg-slate-800 text-slate-300 border border-slate-600'
              }`}
            >
              {sigQual.label}
            </span>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-2 mt-2 text-[11px]">
            <div>
              <span className="text-slate-400 block">Score Separation:</span>
              <span className="text-cyan-300 font-bold">{sigQual.scoreSeparation} pts</span>
            </div>
            <div>
              <span className="text-slate-400 block">Rank 18 vs 19 Gap:</span>
              <span className="text-amber-300 font-bold">{sigQual.rank18Vs19Gap} pts</span>
            </div>
            <div>
              <span className="text-slate-400 block">Active Features:</span>
              <span className="text-emerald-300 font-bold">{sigQual.featureActivationCount} / 5</span>
            </div>
            <div>
              <span className="text-slate-400 block">Score Compression:</span>
              <span className="text-slate-200 font-bold">{sigQual.scoreCompression}</span>
            </div>
          </div>
          <p className="text-[10px] text-slate-500 italic mt-2 flex items-center gap-1">
            <Info className="h-3 w-3 text-cyan-400" />
            {sigQual.disclaimer}
          </p>
        </div>
      )}

      {/* Feature Activation Diagnostics */}
      {featAct && (
        <div className="bg-[#121927] p-3 rounded-xl border border-[#232D3F]">
          <div className="flex items-center gap-2 mb-2">
            <Cpu className="h-4 w-4 text-purple-400" />
            <span className="font-bold text-slate-200 uppercase">Feature Activation Diagnostics:</span>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-5 gap-2 text-[10px]">
            {(['frequency', 'recency', 'transition', 'sector', 'opposite'] as const).map((feat) => {
              const data = featAct[feat];
              return (
                <div key={feat} className="bg-[#182232] p-2 rounded border border-[#2B384E]">
                  <span className="font-black text-slate-300 capitalize block">{feat}</span>
                  <div className="text-slate-400 mt-1">
                    Non-Zero: <span className="text-cyan-300 font-bold">{data.numberOfPocketsWithNonZeroSignal}/37</span>
                  </div>
                  <div className="text-slate-400">
                    Variance: <span className="text-amber-300 font-bold">{data.scoreVariance}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Boundary Pressure (Ranks 15 to 24) */}
      {boundary.length > 0 && (
        <div className="bg-[#121927] p-3 rounded-xl border border-[#232D3F]">
          <div className="flex items-center gap-2 mb-2">
            <Compass className="h-4 w-4 text-amber-400" />
            <span className="font-bold text-slate-200 uppercase">Boundary Pressure (Ranks 15–24):</span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-[11px]">
              <thead>
                <tr className="border-b border-[#232D3F] text-slate-400">
                  <th className="py-1">Rank</th>
                  <th className="py-1">Pocket</th>
                  <th className="py-1">Score</th>
                  <th className="py-1">Dist to R18</th>
                  <th className="py-1">Score Vel</th>
                  <th className="py-1">Rank Vel</th>
                </tr>
              </thead>
              <tbody>
                {boundary.map((b) => (
                  <tr
                    key={b.rank}
                    className={`border-b border-[#1C2638] ${
                      b.rank === 18 ? 'bg-amber-950/40 font-bold text-amber-300' : 'text-slate-300'
                    }`}
                  >
                    <td className="py-1">#{b.rank}</td>
                    <td className="py-1 font-bold">{b.number}</td>
                    <td className="py-1">{b.score}</td>
                    <td className="py-1 text-amber-400">{b.distanceFromRank18 &gt; 0 ? `+${b.distanceFromRank18}` : b.distanceFromRank18}</td>
                    <td className="py-1">{b.scoreVelocity &gt; 0 ? `+${b.scoreVelocity}` : b.scoreVelocity}</td>
                    <td className="py-1">{b.rankVelocity &gt; 0 ? `+${b.rankVelocity}` : b.rankVelocity}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Basic Invariant Check Grid */}
      <div className="grid grid-cols-2 md:grid-cols-3 gap-2 text-[11px]">
        <div className="bg-[#161D29] p-2 rounded border border-[#232D3F] flex justify-between">
          <span className="text-slate-400">Version:</span>
          <span className="font-bold text-cyan-300">#{version}</span>
        </div>
        <div className="bg-[#161D29] p-2 rounded border border-[#232D3F] flex justify-between">
          <span className="text-slate-400">Ledger Balance:</span>
          <span className={`font-bold ${ledgerBalancePass ? 'text-emerald-400' : 'text-rose-400'}`}>
            {ledgerBalancePass ? 'PASS ✓' : 'FAIL ✗'}
          </span>
        </div>
        <div className="bg-[#161D29] p-2 rounded border border-[#232D3F] flex justify-between">
          <span className="text-slate-400">Turnover Count:</span>
          <span className="font-bold text-cyan-300">{turnover?.turnoverCount ?? 0}</span>
        </div>
      </div>
    </div>
  );
};
