import React from 'react';
import { useRouletteStore } from '../../store/useRouletteStore';
import { ShieldCheck, ShieldAlert, CheckCircle2, XCircle, AlertTriangle } from 'lucide-react';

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
  } = useRouletteStore();

  if (!systemIntegrityPanelOpen) return null;

  const version = latestSnapshot?.version ?? 0;
  const cutoffIndex = latestSnapshot?.spinCutoffIndex ?? 0;
  const latestSpinIndex = spins.length;

  // 1. Pending Snapshot Check
  const pendingSnapshotValid = !!latestSnapshot && !!latestSnapshot.preSpinSnapshot;

  // 2. Evaluation Target Check
  const evaluationTargetValid =
    !!latestSnapshot?.preSpinSnapshot?.evaluationTarget?.exactNumbers &&
    latestSnapshot.preSpinSnapshot.evaluationTarget.exactNumbers.length > 0;

  // 3. P&L Snapshot Check
  const pnlSnapshotValid = !!latestSnapshot?.betPlanSnapshot && latestSnapshot.betPlanSnapshot.isConfigured;

  // 4. Candidate Sync Check (Added ⊆ Current Set, Removed ∩ Current Set = ∅)
  const diff = latestSnapshot?.comparisonByFilter?.[evaluationTargetFilter];
  const currSet = new Set(latestSnapshot?.targetNumbers || []);
  const addedSubsetPass = !diff || diff.added.every((x) => currSet.has(x));
  const removedDisjointPass = !diff || diff.removed.every((x) => !currSet.has(x));
  const candidateSyncPass = addedSubsetPass && removedDisjointPass;

  // 5. Added/Removed Sync
  const addedRemovedSyncPass = candidateSyncPass;

  // 6. Ledger Balance Check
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

  // 7. Duplicate Settlement Check
  const spinEvalCounts = new Map<string, number>();
  let duplicateFound = false;
  evaluations.forEach((e) => {
    const count = (spinEvalCounts.get(e.spinId) || 0) + 1;
    spinEvalCounts.set(e.spinId, count);
    if (count > 1) duplicateFound = true;
  });
  const duplicateSettlementPass = !duplicateFound;

  // 8. Look-Ahead Check (Cutoff index matches spins.length)
  const lookAheadCheckPass = cutoffIndex === latestSpinIndex;

  const allChecksPass =
    pendingSnapshotValid &&
    evaluationTargetValid &&
    pnlSnapshotValid &&
    candidateSyncPass &&
    addedRemovedSyncPass &&
    ledgerBalancePass &&
    duplicateSettlementPass &&
    lookAheadCheckPass;

  return (
    <div className="rounded-2xl border border-cyan-500/40 bg-[#0B0F19] p-4 text-xs font-mono text-slate-200 shadow-2xl space-y-3">
      <div className="flex items-center justify-between border-b border-[#232D3F] pb-2">
        <div className="flex items-center gap-2">
          <ShieldCheck className={`h-5 w-5 ${allChecksPass ? 'text-emerald-400' : 'text-rose-400'}`} />
          <h4 className="font-extrabold uppercase tracking-wider text-slate-100 text-sm">
            SYSTEM INTEGRITY DIAGNOSTIC PANEL
          </h4>
        </div>
        <button
          onClick={toggleSystemIntegrityPanel}
          className="text-slate-400 hover:text-slate-200 font-sans text-xs px-2 py-1 rounded bg-[#161D29] border border-[#232D3F]"
        >
          Close
        </button>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
        <div className="bg-[#161D29] p-2 rounded-lg border border-[#232D3F] flex justify-between items-center">
          <span className="text-slate-400 font-bold">Prediction Version:</span>
          <span className="font-extrabold text-cyan-300">#{version}</span>
        </div>

        <div className="bg-[#161D29] p-2 rounded-lg border border-[#232D3F] flex justify-between items-center">
          <span className="text-slate-400 font-bold">Pending Snapshot:</span>
          <span className={`font-extrabold ${pendingSnapshotValid ? 'text-emerald-400' : 'text-rose-400'}`}>
            {pendingSnapshotValid ? 'VALID ✓' : 'INVALID ✗'}
          </span>
        </div>

        <div className="bg-[#161D29] p-2 rounded-lg border border-[#232D3F] flex justify-between items-center">
          <span className="text-slate-400 font-bold">Evaluation Target:</span>
          <span className={`font-extrabold ${evaluationTargetValid ? 'text-emerald-400' : 'text-rose-400'}`}>
            {evaluationTargetValid ? 'VALID ✓' : 'INVALID ✗'}
          </span>
        </div>

        <div className="bg-[#161D29] p-2 rounded-lg border border-[#232D3F] flex justify-between items-center">
          <span className="text-slate-400 font-bold">P&amp;L Snapshot:</span>
          <span className={`font-extrabold ${pnlSnapshotValid ? 'text-emerald-400' : 'text-rose-400'}`}>
            {pnlSnapshotValid ? 'VALID ✓' : 'INVALID ✗'}
          </span>
        </div>

        <div className="bg-[#161D29] p-2 rounded-lg border border-[#232D3F] flex justify-between items-center">
          <span className="text-slate-400 font-bold">Candidate Sync:</span>
          <span className={`font-extrabold ${candidateSyncPass ? 'text-emerald-400' : 'text-rose-400'}`}>
            {candidateSyncPass ? 'PASS ✓' : 'FAIL ✗'}
          </span>
        </div>

        <div className="bg-[#161D29] p-2 rounded-lg border border-[#232D3F] flex justify-between items-center">
          <span className="text-slate-400 font-bold">Added/Removed Sync:</span>
          <span className={`font-extrabold ${addedRemovedSyncPass ? 'text-emerald-400' : 'text-rose-400'}`}>
            {addedRemovedSyncPass ? 'PASS ✓' : 'FAIL ✗'}
          </span>
        </div>

        <div className="bg-[#161D29] p-2 rounded-lg border border-[#232D3F] flex justify-between items-center">
          <span className="text-slate-400 font-bold">Ledger Balance:</span>
          <span className={`font-extrabold ${ledgerBalancePass ? 'text-emerald-400' : 'text-rose-400'}`}>
            {ledgerBalancePass ? 'PASS ✓' : 'FAIL ✗'}
          </span>
        </div>

        <div className="bg-[#161D29] p-2 rounded-lg border border-[#232D3F] flex justify-between items-center">
          <span className="text-slate-400 font-bold">Duplicate Settlement:</span>
          <span className={`font-extrabold ${duplicateSettlementPass ? 'text-emerald-400' : 'text-rose-400'}`}>
            {duplicateSettlementPass ? 'PASS ✓' : 'FAIL ✗'}
          </span>
        </div>

        <div className="bg-[#161D29] p-2 rounded-lg border border-[#232D3F] flex justify-between items-center">
          <span className="text-slate-400 font-bold">Look-Ahead Check:</span>
          <span className={`font-extrabold ${lookAheadCheckPass ? 'text-emerald-400' : 'text-rose-400'}`}>
            {lookAheadCheckPass ? 'PASS ✓' : 'FAIL ✗'}
          </span>
        </div>
      </div>

      <div className="flex items-center justify-between pt-2 border-t border-[#232D3F]">
        <span className="font-bold text-slate-300">Overall Integrity Status:</span>
        <span
          className={`px-3 py-1 rounded-lg text-xs font-black uppercase tracking-wider ${
            allChecksPass
              ? 'bg-emerald-950 text-emerald-300 border border-emerald-600'
              : 'bg-rose-950 text-rose-300 border border-rose-600'
          }`}
        >
          {allChecksPass ? 'ALL CHECKS PASS' : 'INTEGRITY INVARIANT FAILED'}
        </span>
      </div>
    </div>
  );
};
