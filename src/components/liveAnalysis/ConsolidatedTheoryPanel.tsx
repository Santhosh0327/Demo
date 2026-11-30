/**
 * ConsolidatedTheoryPanel.tsx
 *
 * Single consolidated view of all 8 theory outputs with:
 *  - Candidate Set Comparison Diff (Added/Removed/Unchanged counts & badges)
 *  - GREEN Added Number Highlights inside updated grid with "+" badge
 *  - RED Removed Numbers compact row immediately below grid with "−" badge
 *  - Update Confirmation ("SET UPDATED ✓", "RECALCULATED — NO NUMBER CHANGES", or "Initial candidate set")
 *  - Live Performance & Consecutive Hit Streak Strip
 *  - Deduplicated union grid with per-pocket agreement badges & HIT highlights
 *  - Agreement filter tabs & optional Top-18 shortlist
 *  - Collapsible detailed theory-contributions table
 */

import React, { useMemo, useState, useEffect, useRef } from 'react';
import { CandidateMethodId, CandidateSnapshotRecord as LabCandidateSnapshotRecord } from '../../utils/candidateEngineLab';
import { WheelType, CandidateSnapshotRecord, EvaluationTargetFilter } from '../../types/roulette';
import {
  buildTheoryUnion,
  applyUnionFilter,
  getTopNByAgreement,
  getLikelyMissPockets,
  METHOD_LABELS,
  METHOD_ORDER,
  FilterLevel,
  UnionPocketEntry,
} from '../../utils/theoryUnion';
import { getPocketColor, getPocketNumericValue, sortRouletteNumbersAscending, getAllWheelNumbers } from '../../utils/rouletteRules';
import { useRouletteStore } from '../../store/useRouletteStore';
import { LivePerformanceStrip } from './LivePerformanceStrip';
import { RecalculationProofStrip } from './RecalculationProofStrip';
import { compareCandidateSets, CandidateSetDiff, normalizePocket } from '../../utils/candidateDiff';
import { getNumbersForFilter } from '../../utils/candidateTracker';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Filter,
  Info,
  Layers,
  ListFilter,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Star,
  Volume2,
  VolumeX,
  Square,
  X,
} from 'lucide-react';
import { useVoiceAnnouncer } from '../../hooks/useVoiceAnnouncer';

// ─── Types ────────────────────────────────────────────────────────────────────

interface ConsolidatedTheoryPanelProps {
  allMethods: Record<CandidateMethodId, LabCandidateSnapshotRecord>;
  wheelType: WheelType;
  totalSpins: number;
  calculationDurationMs?: number;
}

// ─── Colour helpers ───────────────────────────────────────────────────────────

function pocketBg(num: string): string {
  const c = getPocketColor(num);
  if (c === 'red') return 'bg-red-700 border-red-500';
  if (c === 'black') return 'bg-slate-900 border-slate-600';
  return 'bg-emerald-700 border-emerald-500';
}

function agreementColour(count: number, total: number): string {
  if (total === 0) return 'bg-slate-700 text-slate-300';
  const ratio = count / total;
  if (ratio === 1) return 'bg-[#D4AF37] text-slate-950';
  if (ratio >= 0.75) return 'bg-amber-500 text-slate-950';
  if (ratio >= 0.5) return 'bg-amber-700 text-white';
  if (ratio >= 0.25) return 'bg-slate-600 text-slate-200';
  return 'bg-slate-700 text-slate-400';
}

// ─── Filter tab config ────────────────────────────────────────────────────────

// ─── Filter tab config ────────────────────────────────────────────────────────

const FILTER_OPTS: { id: EvaluationTargetFilter; label: string }[] = [
  { id: 'top18', label: 'Top 18 Shortlist' },
  { id: 'min2', label: '≥ 2 Methods' },
  { id: 'min4', label: '≥ 4 Methods' },
  { id: 'ge2_families', label: '≥ 2 Families' },
  { id: 'ge3_families', label: '≥ 3 Families' },
  { id: 'setA', label: 'Set A (Consensus)' },
  { id: 'setB', label: 'Set B (Trend)' },
  { id: 'setC', label: 'Set C (Wheel)' },
  { id: 'consensus2of3', label: '2/3 Consensus' },
  { id: 'all', label: 'All Union Pockets' },
];

// ─── Pocket chip with agreement badge, HIT glow & ADDED badge ──────────────────

const PocketChip: React.FC<{
  entry: UnionPocketEntry;
  applicableCount: number;
  analyticalRank?: number;
  isSelected: boolean;
  isHit: boolean;
  isAdded: boolean;
  onClick: () => void;
}> = ({ entry, applicableCount, analyticalRank, isSelected, isHit, isAdded, onClick }) => (
  <button
    onClick={onClick}
    title={`${entry.number}${analyticalRank ? ` (Analytical Rank #${analyticalRank})` : ''} — included by ${entry.agreementCount}/${applicableCount} theories${isHit ? ' (LATEST HIT!)' : ''}${isAdded ? ' (NEWLY ADDED TO SET!)' : ''}`}
    className={`relative flex flex-col items-center justify-center rounded-xl border-2 transition-all hover:scale-105 active:scale-95 select-none
      ${pocketBg(entry.number)}
      ${isSelected ? 'ring-2 ring-white ring-offset-1 ring-offset-[#080B12] scale-105' : ''}
      ${isHit ? 'ring-4 ring-emerald-400 border-emerald-400 bg-emerald-950/80 shadow-[0_0_20px_#22c55e] scale-105 motion-safe:animate-pulse' : ''}
      ${isAdded && !isHit ? 'ring-2 ring-emerald-400 border-emerald-400 bg-emerald-950/90 shadow-[0_0_15px_rgba(52,211,153,0.4)]' : ''}
    `}
    style={{ width: '54px', minHeight: '60px', padding: '4px' }}
  >
    {/* Newly Added '+' Badge */}
    {isAdded && (
      <span className="absolute -top-2 -left-2 flex h-5 px-1.5 min-w-[20px] items-center justify-center rounded-full text-[10px] font-black shadow-md bg-emerald-500 text-slate-950 border border-emerald-300 z-10">
        +
      </span>
    )}

    {/* Hit Indicator Ribbon */}
    {isHit && (
      <span className="absolute -bottom-2.5 left-1/2 -translate-x-1/2 flex items-center justify-center bg-emerald-500 text-slate-950 text-[8px] font-extrabold px-1.5 py-0.5 rounded-full shadow-lg border border-emerald-300 z-10 whitespace-nowrap">
        HIT ✓
      </span>
    )}

    {/* Agreement badge */}
    <span
      className={`absolute -top-2 -right-2 flex h-5 px-1.5 min-w-[20px] items-center justify-center rounded-full text-[9px] font-black shadow-md ${agreementColour(entry.agreementCount, applicableCount)}`}
    >
      {entry.agreementCount}/{applicableCount}
    </span>

    {/* Number */}
    <span className="text-base font-black text-white leading-tight">{entry.number}</span>

    {/* Theory abbreviations row */}
    <div className="flex flex-wrap justify-center gap-0.5 mt-0.5 max-w-[44px]">
      {entry.theories.map((t) => (
        <span key={t.methodId} className="text-[7px] font-bold text-white/60 leading-tight">
          {METHOD_LABELS[t.methodId].shortName}
        </span>
      ))}
    </div>
  </button>
);

// ─── Theory status row for the compact summary table ─────────────────────────

const TheoryStatusRow: React.FC<{
  methodId: CandidateMethodId;
  snapshot: LabCandidateSnapshotRecord;
  selectedPocket: string | null;
}> = ({ methodId, snapshot, selectedPocket }) => {
  const info = METHOD_LABELS[methodId];
  const available = snapshot.isSufficientData && snapshot.selectedNumbers.length > 0;
  const containsSelected =
    selectedPocket !== null && snapshot.selectedNumbers.includes(selectedPocket);
  const rankOfSelected = containsSelected
    ? snapshot.selectedNumbers.indexOf(selectedPocket!) + 1
    : null;

  return (
    <tr className={`border-t border-[#232D3F] text-[11px] ${containsSelected ? 'bg-[#D4AF37]/5' : ''}`}>
      <td className="py-2 pr-3 font-bold text-slate-300 whitespace-nowrap">
        <span className="mr-1.5 inline-flex items-center justify-center rounded bg-amber-500/10 border border-amber-500/20 px-1.5 py-0.5 text-[10px] font-black text-amber-400">
          {info.shortName}
        </span>
        {info.fullName}
      </td>
      <td className="py-2 pr-3">
        {available ? (
          <span className="text-emerald-400 font-bold">✓ {snapshot.historyCutoff} spins</span>
        ) : (
          <span className="text-rose-400 italic">Unavailable — insufficient history</span>
        )}
      </td>
      <td className="py-2 pr-3 text-slate-400">{available ? snapshot.selectedNumbers.length : '—'}</td>
      <td className="py-2">
        {containsSelected ? (
          <span className="font-black text-[#D4AF37]">#{rankOfSelected}</span>
        ) : selectedPocket !== null && available ? (
          <span className="text-slate-500 italic">not included</span>
        ) : (
          <span className="text-slate-600">—</span>
        )}
      </td>
    </tr>
  );
};

// ─── Main component ───────────────────────────────────────────────────────────

export const ConsolidatedTheoryPanel: React.FC<ConsolidatedTheoryPanelProps> = ({
  allMethods,
  wheelType,
  totalSpins,
  calculationDurationMs = 0,
}) => {
  const [showContributions, setShowContributions] = useState(false);
  const [selectedPocket, setSelectedPocket] = useState<string | null>(null);
  const [showTop18, setShowTop18] = useState<boolean>(false);

  const {
    candidateUpdateStatus,
    latestSnapshot,
    previousSnapshot,
    performanceStats,
    isAutoModeActive,
    evaluationTargetFilter,
    setEvaluationTargetFilter,
    evaluations,
  } = useRouletteStore();

  const activeFilter = evaluationTargetFilter;

  // ── Build union ──────────────────────────────────────────────────────────
  const union = useMemo(
    () => buildTheoryUnion(allMethods, wheelType),
    [allMethods, wheelType]
  );

  const top18 = useMemo(
    () => getTopNByAgreement(union.allUnionPockets, 18),
    [union.allUnionPockets]
  );

  // ── Canonical Current Set & Comparison Resolution ──────────────────────────────
  const currentCanonicalNumbers = useMemo(() => {
    if (latestSnapshot?.filterNumbers) {
      return getNumbersForFilter(latestSnapshot.filterNumbers, evaluationTargetFilter).map(normalizePocket);
    }
    const rawPockets = evaluationTargetFilter === 'top18'
      ? getTopNByAgreement(union.allUnionPockets, 18)
      : applyUnionFilter(union.allUnionPockets, evaluationTargetFilter as FilterLevel, union.applicableTheoryCount);
    return rawPockets.map((p) => normalizePocket(p.number));
  }, [latestSnapshot, evaluationTargetFilter, union]);

  const previousCanonicalNumbers = useMemo(() => {
    if (previousSnapshot?.filterNumbers) {
      return getNumbersForFilter(previousSnapshot.filterNumbers, evaluationTargetFilter).map(normalizePocket);
    }
    return null;
  }, [previousSnapshot, evaluationTargetFilter]);

  // ── Compute candidate set diff with mathematical subset invariant enforcement ──
  const candidateDiff = useMemo(() => {
    const rawDiff = compareCandidateSets(previousCanonicalNumbers, currentCanonicalNumbers);

    const normCurrentSet = new Set(currentCanonicalNumbers);
    const normPrevSet = new Set(previousCanonicalNumbers || []);

    // Enforce Mathematical Invariants:
    // 1. addedNumbers MUST be a subset of currentCanonicalNumbers
    // 2. removedNumbers MUST be a subset of previousCanonicalNumbers (if previous exists)
    const validAdded = rawDiff.added.filter((num) => normCurrentSet.has(num));
    const validRemoved = previousCanonicalNumbers
      ? rawDiff.removed.filter((num) => normPrevSet.has(num) && !normCurrentSet.has(num))
      : [];
    const validUnchanged = currentCanonicalNumbers.filter((num) => normPrevSet.has(num));

    const pass =
      validAdded.length === rawDiff.added.length &&
      validRemoved.length === rawDiff.removed.length &&
      validUnchanged.length === rawDiff.unchanged.length &&
      validAdded.length + validUnchanged.length === currentCanonicalNumbers.length;

    if (!pass) {
      console.warn(
        `[CANDIDATE_COMPARISON_INVARIANT_FAILED] Filter: ${evaluationTargetFilter} | Version: ${latestSnapshot?.version}`,
        {
          rawDiff,
          validAdded,
          validRemoved,
          currentCanonicalNumbers,
          previousCanonicalNumbers,
        }
      );
    }

    return {
      ...rawDiff,
      added: validAdded,
      removed: validRemoved,
      unchanged: validUnchanged,
      addedCount: validAdded.length,
      removedCount: validRemoved.length,
      unchangedCount: validUnchanged.length,
      pass,
    };
  }, [currentCanonicalNumbers, previousCanonicalNumbers, evaluationTargetFilter, latestSnapshot?.version]);

  // Canonical set of added numbers for exact main-grid chip highlighting
  const addedNumbersSet = useMemo(() => {
    return new Set((candidateDiff.added || []).map(normalizePocket));
  }, [candidateDiff.added]);

  // ── Display Copy: Ascending Numerical Order (Must match currentCanonicalNumbers exactly)
  const displayCandidates = useMemo(() => {
    const normCurrentSet = new Set(currentCanonicalNumbers);
    const activeEntries = union.allUnionPockets.filter((entry) =>
      normCurrentSet.has(normalizePocket(entry.number))
    );

    const mapped = activeEntries.map((entry) => {
      const rank = union.allUnionPockets.findIndex((p) => p.number === entry.number) + 1;
      return { entry, analyticalRank: rank > 0 ? rank : undefined };
    });
    return mapped.sort(
      (a, b) => getPocketNumericValue(a.entry.number) - getPocketNumericValue(b.entry.number)
    );
  }, [currentCanonicalNumbers, union.allUnionPockets]);

  // ── Display Copy for Added Numbers: Ascending Order ──────────────────────
  const displayAdded = useMemo(() => {
    return sortRouletteNumbersAscending(candidateDiff.added || []);
  }, [candidateDiff.added]);

  // ── Display Copy for Removed Numbers: Ascending Order ────────────────────
  const displayRemoved = useMemo(() => {
    return sortRouletteNumbersAscending(candidateDiff.removed || []);
  }, [candidateDiff.removed]);

  // ── Voice Announcers (Hit 18 in <9s & Likely Miss 18 in <5s) ───────
  const {
    isVoiceEnabled,
    isSpeaking,
    isSpeakingMiss,
    toggleVoice,
    speakNumbers: triggerVoiceAnnouncement,
    speakMissNumbers: triggerMissVoiceAnnouncement,
    stopVoice,
  } = useVoiceAnnouncer();

  // Canonical 18 numbers to announce: Top 18 Shortlist or current 18 display candidates
  const numbersToAnnounce = useMemo(() => {
    if (displayCandidates.length === 18) {
      return displayCandidates.map((d) => d.entry.number);
    }
    if (top18.length === 18) {
      return sortRouletteNumbersAscending(top18.map((p) => p.number));
    }
    return displayCandidates.map((d) => d.entry.number);
  }, [displayCandidates, top18]);

  // ── 18 Likely Miss / Excluded Numbers (Strictly Mutually Exclusive with Top 18) ──
  const likelyMiss18 = useMemo(() => {
    return getLikelyMissPockets(union.allUnionPockets, numbersToAnnounce, wheelType, 18);
  }, [union.allUnionPockets, numbersToAnnounce, wheelType]);

  const missNumbersArray = useMemo(() => likelyMiss18.map((m) => m.number), [likelyMiss18]);

  // ── Accuracy & Actual Hit Count by Number of Predictions ──
  const missStats = useMemo(() => {
    if (performanceStats.missSetPerformance && performanceStats.missSetPerformance.totalEvaluatedSpins > 0) {
      return performanceStats.missSetPerformance;
    }
    const validEvals = (evaluations || []).filter(
      (e) => e.result === 'HIT' || e.result === 'MISS'
    );
    const totalEval = validEvals.length;
    let missHits = 0;
    validEvals.forEach((e) => {
      if (e.isMissHit !== undefined) {
        if (e.isMissHit) missHits++;
      } else if (e.evaluatedMissNumbers && e.evaluatedMissNumbers.length > 0) {
        if (e.evaluatedMissNumbers.map(normalizePocket).includes(normalizePocket(e.spinNumber))) {
          missHits++;
        }
      } else if (e.evaluatedNumbers && e.evaluatedNumbers.length > 0) {
        const wasInTop = e.evaluatedNumbers.map(normalizePocket).includes(normalizePocket(e.spinNumber));
        if (!wasInTop) {
          missHits++;
        }
      }
    });
    const totalAvoided = Math.max(0, totalEval - missHits);
    const hitRatePct = totalEval > 0 ? (missHits / totalEval) * 100 : 0;
    const latestEval = validEvals[validEvals.length - 1];
    const latestIsMissHit = latestEval
      ? (latestEval.isMissHit ?? (performanceStats.latestSpinNumber ? missNumbersArray.map(normalizePocket).includes(normalizePocket(performanceStats.latestSpinNumber)) : false))
      : false;

    return {
      totalHits: missHits,
      totalAvoided,
      totalEvaluatedSpins: totalEval,
      hitRatePercentage: hitRatePct,
      latestIsMissHit,
    };
  }, [performanceStats, evaluations, missNumbersArray]);

  const lastSpokenSpinCountRef = useRef<number | null>(null);

  // Auto-announce 18 numbers whenever generated & again whenever a new number is entered
  useEffect(() => {
    if (!isVoiceEnabled || numbersToAnnounce.length === 0) return;

    const isNewSpin = lastSpokenSpinCountRef.current !== null && totalSpins !== lastSpokenSpinCountRef.current;
    const isInitial = lastSpokenSpinCountRef.current === null && numbersToAnnounce.length === 18;

    if (isInitial || isNewSpin) {
      lastSpokenSpinCountRef.current = totalSpins;
      triggerVoiceAnnouncement(numbersToAnnounce);
    }
  }, [totalSpins, numbersToAnnounce, isVoiceEnabled, triggerVoiceAnnouncement]);

  // ── Selected pocket detail ────────────────────────────────────────────────
  const selectedEntry = useMemo(
    () =>
      selectedPocket !== null
        ? union.allUnionPockets.find((p) => p.number === selectedPocket) ?? null
        : null,
    [selectedPocket, union.allUnionPockets]
  );

  // ── Insufficient history state ────────────────────────────────────────────
  if (union.applicableTheoryCount === 0) {
    return (
      <div className="rounded-2xl border-2 border-[#D4AF37]/30 bg-gradient-to-b from-[#161D29] to-[#10151F] p-6 shadow-2xl">
        <div className="flex items-center justify-between gap-3 mb-4 flex-wrap">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#D4AF37]/15 border border-[#D4AF37]/30 text-[#D4AF37]">
              <Layers className="h-6 w-6" />
            </div>
            <div>
              <h2 className="text-base font-black text-slate-100">CONSOLIDATED THEORY UNION</h2>
              <p className="text-xs text-slate-400">Deduplicated number grid from all applicable strategies</p>
            </div>
          </div>

          <CandidateStatusIndicator
            status={candidateUpdateStatus}
            snapshot={latestSnapshot}
            diff={candidateDiff}
            isAutoModeActive={isAutoModeActive}
          />
        </div>

        <div className="rounded-xl border border-amber-500/30 bg-amber-950/10 p-5 text-center space-y-2">
          <AlertTriangle className="mx-auto h-8 w-8 text-amber-400" />
          <h4 className="text-sm font-bold text-amber-300">No Applicable Theories Yet</h4>
          <p className="text-xs text-slate-400 max-w-md mx-auto">
            All 8 strategies currently report insufficient confirmed history.
            Log at least 10 confirmed spin results to activate the frequency-based and Bayesian strategies.
            Currently {totalSpins} spin{totalSpins !== 1 ? 's' : ''} logged.
          </p>
          <div className="text-[10px] text-slate-500 mt-2">
            Most strategies require a minimum of 10 spins to produce valid candidate sets.
          </div>
        </div>

        <Disclaimer />
      </div>
    );
  }

  // ── Main panel ────────────────────────────────────────────────────────────
  return (
    <div className="rounded-2xl border-2 border-[#D4AF37]/50 bg-gradient-to-b from-[#161D29] to-[#10151F] shadow-2xl space-y-0 overflow-hidden">
      {/* ── Header & Status Confirmation ── */}
      <div className="p-5 border-b border-[#232D3F] space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#D4AF37]/20 border border-[#D4AF37]/40 text-[#D4AF37] shadow-lg">
              <Layers className="h-6 w-6" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base font-black tracking-wide text-slate-100">
                  CONSOLIDATED THEORY UNION
                </h2>
                <span className="rounded-lg bg-[#D4AF37]/15 px-2.5 py-0.5 text-xs font-black text-[#D4AF37] border border-[#D4AF37]/30">
                  {union.allUnionPockets.length} UNIQUE POCKETS
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Deduplicated union from{' '}
                <span className="text-amber-300 font-bold">{union.applicableTheoryCount}</span> of 13 applicable analytical methods
                {union.unavailableTheoryIds.length > 0 && (
                  <span className="text-slate-500">
                    {' '}({union.unavailableTheoryIds.length} unavailable — insufficient history)
                  </span>
                )}
              </p>
            </div>
          </div>

          {/* Top-Right Status Confirmation Badge & Version Metadata */}
          <CandidateStatusIndicator
            status={candidateUpdateStatus}
            snapshot={latestSnapshot}
            diff={candidateDiff}
            isAutoModeActive={isAutoModeActive}
          />
        </div>

        {/* Unavailable theory badges */}
        {union.unavailableTheoryIds.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {union.unavailableTheoryIds.map((id) => (
              <span
                key={id}
                className="inline-flex items-center gap-1 rounded-md bg-rose-950/30 border border-rose-800/30 px-2 py-0.5 text-[10px] text-rose-400 font-semibold"
              >
                <X className="h-3 w-3" />
                {METHOD_LABELS[id].shortName}: unavailable
              </span>
            ))}
          </div>
        )}
      </div>

      {/* ── Proof of Recalculation & Live Performance Strip ── */}
      <div className="p-4 pb-0 space-y-3">
        <RecalculationProofStrip
          latestSnapshot={latestSnapshot}
          previousSnapshot={previousSnapshot}
          totalSpins={totalSpins}
          latestSpinNumber={performanceStats.latestSpinNumber}
          wheelType={wheelType}
          calculationDurationMs={calculationDurationMs}
          candidateDiff={candidateDiff}
          isAutoModeActive={isAutoModeActive}
        />
        <LivePerformanceStrip />

        {/* ── DEV SET COMPARISON DIAGNOSTIC BANNER ── */}
        {import.meta.env.DEV && (
          <div className="bg-[#0B0F19] p-3 rounded-xl border border-[#232D3F] text-xs font-mono flex flex-wrap items-center justify-between gap-3 my-2">
            <div className="flex items-center gap-4 flex-wrap">
              <span className="font-extrabold text-amber-400 uppercase tracking-wider">SET COMPARISON DIAGNOSTIC</span>
              <span className="text-slate-300">Filter: <strong className="text-cyan-400">{evaluationTargetFilter}</strong></span>
              <span className="text-slate-300">Version: <strong className="text-slate-100">{latestSnapshot?.version ?? 1}</strong></span>
            </div>
            <div className="flex items-center gap-4 flex-wrap">
              <span className="text-slate-300">Grid: <strong className="text-emerald-400">{displayCandidates.length}</strong></span>
              <span className="text-slate-300">Added: <strong className="text-emerald-400">{candidateDiff.addedCount}</strong></span>
              <span className="text-slate-300">Removed: <strong className="text-rose-400">{candidateDiff.removedCount}</strong></span>
              <span className="text-slate-300">Unchanged: <strong className="text-slate-200">{candidateDiff.unchangedCount}</strong></span>
              <span className={`px-2.5 py-0.5 rounded-md font-extrabold text-[11px] ${candidateDiff.pass ? 'bg-emerald-950/80 text-emerald-400 border border-emerald-700' : 'bg-rose-950/80 text-rose-400 border border-rose-700'}`}>
                Invariant: {candidateDiff.pass ? 'PASS' : 'FAIL'}
              </span>
            </div>
          </div>
        )}

        <CandidateSetDiffBar diff={candidateDiff} />
      </div>

      {/* ── Filter tabs ── */}
      <div className="flex items-center gap-1 p-3 bg-[#0D1219] border-y border-[#232D3F] mt-3 flex-wrap">
        <ListFilter className="h-4 w-4 text-slate-500 mr-1 shrink-0" />
        {FILTER_OPTS.map((f) => {
          const count =
            f.id === 'top18'
              ? getTopNByAgreement(union.allUnionPockets, 18).length
              : applyUnionFilter(union.allUnionPockets, f.id as FilterLevel, union.applicableTheoryCount).length;
          const isActive = evaluationTargetFilter === f.id;

          return (
            <button
              key={f.id}
              onClick={() => setEvaluationTargetFilter(f.id)}
              className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition-all ${
                isActive
                  ? 'bg-[#D4AF37] text-slate-950'
                  : 'text-slate-400 hover:text-slate-200 bg-[#161D29] border border-[#232D3F]'
              }`}
            >
              {f.label}
              <span className={`ml-1.5 text-[10px] ${isActive ? 'text-slate-800' : 'text-slate-500'}`}>
                ({count})
              </span>
            </button>
          );
        })}
      </div>

      {/* ── Union number grid & Removed Numbers ── */}
      <div className="p-5 space-y-4">
        {displayCandidates.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#232D3F] p-8 text-center space-y-2">
            <Filter className="mx-auto h-7 w-7 text-slate-600" />
            <p className="text-xs font-semibold text-slate-400">
              No pockets match the current filter.
            </p>
            <p className="text-[11px] text-slate-500">
              Try a less restrictive filter, or log more spin history to activate additional theories.
            </p>
          </div>
        ) : (
          <>
            {/* ── Voice Announcement Control Bar (Loud & Clear 18-Number Voice in <15s) ── */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#D4AF37]/35 bg-[#0D1219] p-3 shadow-md">
              <div className="flex items-center gap-3">
                <div
                  className={`flex h-9 w-9 items-center justify-center rounded-xl transition-all ${
                    isSpeaking
                      ? 'bg-amber-500 text-slate-950 shadow-lg shadow-amber-500/30 animate-pulse'
                      : isVoiceEnabled
                      ? 'bg-[#D4AF37]/20 text-[#D4AF37] border border-[#D4AF37]/40'
                      : 'bg-slate-800 text-slate-500 border border-slate-700'
                  }`}
                >
                  {isVoiceEnabled ? <Volume2 className="h-5 w-5" /> : <VolumeX className="h-5 w-5" />}
                </div>

                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-black uppercase tracking-wider text-slate-100">
                      18 Numbers Voice Announcement
                    </span>

                    {isSpeaking ? (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/20 border border-amber-500/40 px-2.5 py-0.5 text-[10px] font-black text-amber-300 animate-pulse">
                        <span className="h-2 w-2 rounded-full bg-amber-400 animate-ping" />
                        Speaking 18 Numbers... (&lt;9s)
                      </span>
                    ) : (
                      <span
                        className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold border ${
                          isVoiceEnabled
                            ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                            : 'bg-slate-800 text-slate-400 border-slate-700'
                        }`}
                      >
                        {isVoiceEnabled ? '● Voice Active' : '○ Voice Muted'}
                      </span>
                    )}
                  </div>

                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Loud &amp; clear English · Spelled correctly · Spoken in ~9s · Re-announces on each new spin
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {isSpeaking ? (
                  <button
                    onClick={stopVoice}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-600/20 text-rose-300 border border-rose-500/40 hover:bg-rose-600/30 text-xs font-bold transition-all shadow-sm cursor-pointer"
                  >
                    <Square className="h-3.5 w-3.5 fill-current" />
                    <span>Stop</span>
                  </button>
                ) : (
                  <button
                    onClick={() => triggerVoiceAnnouncement(numbersToAnnounce)}
                    disabled={numbersToAnnounce.length === 0}
                    className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#D4AF37] text-slate-950 hover:bg-[#e5c158] active:scale-95 text-xs font-black shadow-md transition-all disabled:opacity-40 cursor-pointer"
                    title="Speak the 18 numbers out loud"
                  >
                    <Volume2 className="h-3.5 w-3.5" />
                    <span>Speak 18 Numbers</span>
                  </button>
                )}

                <button
                  onClick={toggleVoice}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                    isVoiceEnabled
                      ? 'bg-slate-800 text-slate-200 border-slate-700 hover:bg-slate-700'
                      : 'bg-amber-500/15 text-amber-300 border-amber-500/30 hover:bg-amber-500/25'
                  }`}
                  title={isVoiceEnabled ? 'Mute automatic voice announcements' : 'Enable automatic voice announcements'}
                >
                  {isVoiceEnabled ? <VolumeX className="h-3.5 w-3.5 text-slate-400" /> : <Volume2 className="h-3.5 w-3.5 text-amber-400" />}
                  <span>{isVoiceEnabled ? 'Mute' : 'Enable Voice'}</span>
                </button>
              </div>
            </div>

            {/* Grid header */}
            <div className="flex items-center justify-between text-[11px] text-slate-400">
              <span>
                Showing <strong className="text-slate-200">{displayCandidates.length}</strong> unique pocket{displayCandidates.length !== 1 ? 's' : ''}
                {activeFilter !== 'all' && (
                  <span className="text-slate-500"> (filtered from {union.allUnionPockets.length} total)</span>
                )}
              </span>
              <span className="text-slate-500">Click a pocket to see its theory breakdown</span>
            </div>

            {/* Pocket grid with HIT highlight & GREEN ADDED badge (Ascending Multi-Row Wrap) */}
            <div className="flex flex-wrap items-center gap-2 sm:gap-2.5 pt-1">
              {displayCandidates.map(({ entry, analyticalRank }) => {
                const isHit =
                  performanceStats.latestResult === 'HIT' &&
                  performanceStats.latestSpinNumber === entry.number;

                const isAdded = !candidateDiff.isInitial && addedNumbersSet.has(normalizePocket(entry.number));

                return (
                  <PocketChip
                    key={entry.number}
                    entry={entry}
                    applicableCount={union.applicableTheoryCount}
                    analyticalRank={analyticalRank}
                    isSelected={selectedPocket === entry.number}
                    isHit={isHit}
                    isAdded={isAdded}
                    onClick={() =>
                      setSelectedPocket((prev) => (prev === entry.number ? null : entry.number))
                    }
                  />
                );
              })}
            </div>

            {/* ── Candidate Set Comparison Panels (Side-by-Side 2-Column Desktop Grid) ── */}
            {!candidateDiff.isInitial && (displayAdded.length > 0 || displayRemoved.length > 0) && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 mt-4">
                {/* Left Panel: NEWLY ADDED TO CURRENT SET (GREEN) */}
                {displayAdded.length > 0 && (
                  <div className={`rounded-xl border border-emerald-500/40 bg-emerald-950/15 p-3.5 space-y-2.5 flex flex-col justify-between ${displayRemoved.length === 0 ? 'md:col-span-2' : ''}`}>
                    <div>
                      <div className="flex items-center justify-between gap-2 border-b border-emerald-500/20 pb-2 mb-2">
                        <div className="flex items-center gap-2 text-xs font-bold text-emerald-300">
                          <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-500 text-slate-950 text-xs font-black shadow-md shrink-0">
                            +
                          </span>
                          <span>NEWLY ADDED TO CURRENT SET ({candidateDiff.addedCount})</span>
                        </div>
                        <span className="text-[10px] text-emerald-400/80 italic">Newly present</span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        {displayAdded.map((num) => (
                          <div
                            key={num}
                            className={`relative flex items-center justify-center rounded-xl border-2 font-black text-sm text-white px-3 py-2 select-none shadow-md ${pocketBg(num)} bg-emerald-950/80 border-emerald-500`}
                            style={{ minWidth: '44px', minHeight: '48px' }}
                          >
                            <span className="absolute -top-2 -left-2 flex h-4 px-1 min-w-[18px] items-center justify-center rounded-full text-[9px] font-black shadow-md bg-emerald-500 text-slate-950 border border-emerald-300">
                              +
                            </span>
                            <span className="text-sm font-black">{num}</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    <p className="text-[10px] text-emerald-400/70 italic border-t border-emerald-500/10 pt-1.5 mt-1">
                      Newly present in updated prediction set
                    </p>
                  </div>
                )}

                {/* Right Panel: REMOVED FROM PREVIOUS SET (RED) */}
                {displayRemoved.length > 0 && (
                  <div className={`rounded-xl border border-rose-500/40 bg-rose-950/15 p-3.5 space-y-2.5 flex flex-col justify-between ${displayAdded.length === 0 ? 'md:col-span-2' : ''}`}>
                    <div>
                      <div className="flex items-center justify-between gap-2 border-b border-rose-500/20 pb-2 mb-2">
                        <div className="flex items-center gap-2 text-xs font-bold text-rose-300">
                          <span className="flex h-5 w-5 items-center justify-center rounded-full bg-rose-500 text-slate-950 text-xs font-black shadow-md shrink-0">
                            −
                          </span>
                          <span>REMOVED FROM PREVIOUS SET ({candidateDiff.removedCount})</span>
                        </div>
                        <span className="text-[10px] text-rose-400/80 italic">No longer present</span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        {displayRemoved.map((num) => (
                          <div
                            key={num}
                            className={`relative flex items-center justify-center rounded-xl border-2 font-black text-sm text-white px-3 py-2 select-none shadow-md ${pocketBg(num)} bg-rose-950/80 border-rose-500`}
                            style={{ minWidth: '44px', minHeight: '48px' }}
                          >
                            <span className="absolute -top-2 -left-2 flex h-4 px-1 min-w-[18px] items-center justify-center rounded-full text-[9px] font-black shadow-md bg-rose-500 text-slate-950 border border-rose-300">
                              −
                            </span>
                            <span className="text-sm font-black">{num}</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    <p className="text-[10px] text-rose-400/70 italic border-t border-rose-500/10 pt-1.5 mt-1">
                      No longer present in updated prediction set
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* ── Compact "Recalculated — Set Unchanged" State (No Added/Removed) ── */}
            {!candidateDiff.isInitial && candidateDiff.addedCount === 0 && candidateDiff.removedCount === 0 && (
              <div className="rounded-xl border border-cyan-500/30 bg-cyan-950/15 p-3 flex items-center justify-between mt-4 text-xs font-bold text-slate-300">
                <div className="flex items-center gap-2 text-cyan-400">
                  <CheckCircle2 className="h-4 w-4" />
                  <span>✓ RECALCULATED — SET UNCHANGED</span>
                </div>
                <span className="text-[11px] text-slate-400 font-semibold">
                  {candidateDiff.unchangedCount} pocket{candidateDiff.unchangedCount !== 1 ? 's' : ''} remain unchanged
                </span>
              </div>
            )}

            {/* ── 18 LIKELY MISS / EXCLUDED NUMBERS (ANTI-PREDICTION SET — 5s VOICE) ── */}
            {likelyMiss18.length > 0 && (
              <div className="rounded-2xl border-2 border-rose-500/40 bg-gradient-to-b from-[#18111A] to-[#100D13] p-5 shadow-2xl space-y-4 mt-6">
                {/* Header Bar */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-rose-500/20 pb-3.5">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-400 shadow-md">
                      <ShieldAlert className="h-5 w-5" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-sm font-black uppercase tracking-wider text-slate-100">
                          18 Likely Miss / Excluded Pockets
                        </h3>
                        <span className="rounded-full bg-rose-500/20 border border-rose-500/40 px-2.5 py-0.5 text-[10px] font-black text-rose-300">
                          Opposite 18 Set · Cannot Repeat Top 18
                        </span>
                        {performanceStats.latestSpinNumber !== null && (
                          missNumbersArray.some((m) => normalizePocket(m) === normalizePocket(performanceStats.latestSpinNumber!)) ? (
                            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 border border-emerald-400 px-2.5 py-0.5 text-[10px] font-black text-emerald-300 animate-pulse">
                              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-ping" />
                              Latest Spin #{performanceStats.latestSpinNumber}: HIT in Miss Set!
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-800 border border-slate-700 px-2.5 py-0.5 text-[10px] font-bold text-slate-300">
                              Latest Spin #{performanceStats.latestSpinNumber}: Avoided (Missed) ✓
                            </span>
                          )
                        )}
                        {isSpeakingMiss && (
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-500/30 border border-rose-400 px-2.5 py-0.5 text-[10px] font-black text-rose-200 animate-pulse">
                            <span className="h-2 w-2 rounded-full bg-rose-400 animate-ping" />
                            Speaking 18 Miss Numbers... (&lt;5s)
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        18 mutually exclusive pockets with lowest theory agreement · High probability of miss · Spoken within 5 seconds
                      </p>
                    </div>
                  </div>

                  {/* Voice Controls for Miss Numbers */}
                  <div className="flex items-center gap-2">
                    {isSpeakingMiss ? (
                      <button
                        onClick={stopVoice}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-600/30 text-rose-200 border border-rose-500/50 hover:bg-rose-600/40 text-xs font-bold transition-all shadow-sm cursor-pointer"
                      >
                        <Square className="h-3.5 w-3.5 fill-current" />
                        <span>Stop</span>
                      </button>
                    ) : (
                      <button
                        onClick={() => triggerMissVoiceAnnouncement(missNumbersArray)}
                        disabled={missNumbersArray.length === 0}
                        className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-rose-600 to-rose-700 text-white hover:from-rose-500 hover:to-rose-600 active:scale-95 text-xs font-black shadow-lg shadow-rose-900/40 border border-rose-400/30 transition-all disabled:opacity-40 cursor-pointer"
                        title="Speak all 18 likely miss numbers within 5 seconds"
                      >
                        <Volume2 className="h-3.5 w-3.5" />
                        <span>Speak Miss Numbers (5s)</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* 18 Numbers Grid */}
                <div className="flex flex-wrap items-center gap-2 sm:gap-2.5 pt-1">
                  {likelyMiss18.map((item) => {
                    const isMissPocketHit =
                      performanceStats.latestSpinNumber !== null &&
                      normalizePocket(item.number) === normalizePocket(performanceStats.latestSpinNumber);

                    return (
                      <div
                        key={item.number}
                        className={`relative flex flex-col items-center justify-center rounded-xl border-2 font-black text-sm text-white px-3 py-2 shadow-md transition-all select-none hover:scale-105 ${pocketBg(item.number)}
                          ${isMissPocketHit
                            ? 'ring-4 ring-emerald-400 border-emerald-400 bg-emerald-950/90 shadow-[0_0_20px_#22c55e] scale-105 motion-safe:animate-pulse z-10'
                            : 'opacity-90 hover:opacity-100 border-rose-500/50'
                          }
                        `}
                        style={{ minWidth: '46px', minHeight: '52px' }}
                        title={`Pocket ${item.number}: Supported by only ${item.agreementCount}/${union.applicableTheoryCount} theories (Likely Miss)${isMissPocketHit ? ' — LATEST HIT!' : ''}`}
                      >
                        {/* Agreement badge */}
                        <span
                          className={`absolute -top-2 -right-2 flex h-4 px-1 min-w-[20px] items-center justify-center rounded-full text-[9px] font-black shadow-md ${
                            isMissPocketHit
                              ? 'bg-emerald-500 text-slate-950 border border-emerald-300 font-extrabold'
                              : 'bg-rose-950 text-rose-300 border border-rose-500/60'
                          }`}
                        >
                          {item.agreementCount}/{union.applicableTheoryCount}
                        </span>

                        {/* Pocket Number */}
                        <span className="text-base font-black leading-tight text-white">{item.number}</span>

                        {/* Status text */}
                        {isMissPocketHit ? (
                          <span className="text-[8px] font-black tracking-tight text-emerald-300 uppercase bg-emerald-950/90 px-1 py-0.2 rounded border border-emerald-400/60 leading-tight mt-0.5">
                            HIT ✓
                          </span>
                        ) : (
                          <span className="text-[8px] font-bold tracking-tight text-rose-300 uppercase leading-tight mt-0.5">
                            Miss
                          </span>
                        )}

                        {/* Floating Hit Ribbon */}
                        {isMissPocketHit && (
                          <span className="absolute -bottom-2.5 left-1/2 -translate-x-1/2 flex items-center justify-center bg-emerald-500 text-slate-950 text-[8px] font-extrabold px-1.5 py-0.5 rounded-full shadow-lg border border-emerald-300 z-20 whitespace-nowrap">
                            HIT ✓
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* ── Accuracy & Actual Hit Count by Number of Predictions ── */}
                <div className="rounded-xl border border-rose-500/25 bg-[#0D0910] p-3.5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rose-500/15 pb-2">
                    <div className="flex items-center gap-2">
                      <Sparkles className="h-4 w-4 text-[#D4AF37]" />
                      <span className="text-xs font-black uppercase tracking-wider text-slate-200">
                        Prediction Accuracy &amp; Actual Hit Counters
                      </span>
                    </div>
                    <span className="text-[11px] font-bold text-slate-400">
                      Total Evaluated:{' '}
                      <strong className="text-amber-300 font-extrabold">
                        {performanceStats.totalEvaluatedSpins}
                      </strong>{' '}
                      predictions
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {/* Card 1: 18 Likely Miss Actual Hits */}
                    <div className="rounded-xl border border-rose-500/30 bg-rose-950/20 p-3 flex flex-col justify-between">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-rose-300 flex items-center gap-1.5">
                          <ShieldAlert className="h-3.5 w-3.5 text-rose-400" />
                          18 Likely Miss Actual Hits
                        </span>
                        <span className="rounded-md bg-rose-500/20 border border-rose-500/40 px-2 py-0.5 text-[10px] font-extrabold text-rose-200">
                          Anti-Prediction Set
                        </span>
                      </div>

                      <div className="mt-2 flex items-baseline gap-2">
                        <span className="text-2xl font-black text-rose-100">
                          {missStats.totalHits} / {missStats.totalEvaluatedSpins}
                        </span>
                        <span className="text-sm font-bold text-rose-400">
                          ({missStats.hitRatePercentage.toFixed(1)}% landed in Miss Set)
                        </span>
                      </div>

                      <p className="text-[11px] text-slate-400 mt-1">
                        <span className="text-emerald-400 font-bold">{missStats.totalAvoided}</span> of {missStats.totalEvaluatedSpins} predictions successfully avoided ({((missStats.totalAvoided / (missStats.totalEvaluatedSpins || 1)) * 100).toFixed(1)}% safe)
                      </p>
                    </div>

                    {/* Card 2: Top 18 Predicted Set Actual Hits */}
                    <div className="rounded-xl border border-[#D4AF37]/30 bg-[#D4AF37]/10 p-3 flex flex-col justify-between">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                          <Star className="h-3.5 w-3.5 text-[#D4AF37]" />
                          Top 18 Predictions Actual Hits
                        </span>
                        <span className="rounded-md bg-[#D4AF37]/20 border border-[#D4AF37]/40 px-2 py-0.5 text-[10px] font-extrabold text-amber-200">
                          Primary Prediction Set
                        </span>
                      </div>

                      <div className="mt-2 flex items-baseline gap-2">
                        <span className="text-2xl font-black text-[#D4AF37]">
                          {performanceStats.totalHits} / {performanceStats.totalEvaluatedSpins}
                        </span>
                        <span className="text-sm font-bold text-amber-300">
                          ({performanceStats.hitRatePercentage.toFixed(1)}% Hit Rate)
                        </span>
                      </div>

                      <p className="text-[11px] text-slate-400 mt-1">
                        <span className="text-emerald-400 font-bold">{performanceStats.totalHits}</span> Hits · <span className="text-rose-400 font-bold">{performanceStats.totalMisses}</span> Misses across {performanceStats.totalEvaluatedSpins} predictions
                      </p>
                    </div>
                  </div>
                </div>

                {/* Mathematical Invariant Guarantee Footer */}
                <div className="flex items-center justify-between text-[11px] text-slate-400 border-t border-rose-500/15 pt-2.5 flex-wrap gap-2">
                  <span className="flex items-center gap-1.5 text-rose-300/90 font-medium">
                    <CheckCircle2 className="h-3.5 w-3.5 text-rose-400 shrink-0" />
                    <span>Strictly Non-Repeating: 0 numbers overlap with the 18 Top Predictions set</span>
                  </span>
                  <span className="text-slate-500 hidden sm:inline">
                    Theoretical Split: 18 Predicted HIT vs 18 Likely MISS
                  </span>
                </div>
              </div>
            )}

            {/* Selected pocket detail */}
            {selectedEntry && (
              <div className="rounded-xl border border-[#D4AF37]/40 bg-[#D4AF37]/5 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span
                      className={`inline-flex h-9 w-9 items-center justify-center rounded-full border-2 font-black text-base text-white ${pocketBg(selectedEntry.number)}`}
                    >
                      {selectedEntry.number}
                    </span>
                    <div>
                      <p className="text-sm font-black text-slate-100">
                        Pocket {selectedEntry.number}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        Included by{' '}
                        <strong className="text-[#D4AF37]">
                          {selectedEntry.agreementCount}/{union.applicableTheoryCount}
                        </strong>{' '}
                        applicable theories
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={() => setSelectedPocket(null)}
                    className="text-slate-500 hover:text-slate-300"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                {/* Per-theory contribution detail */}
                <div className="flex flex-wrap gap-2 text-[11px]">
                  {selectedEntry.theories.map((t) => (
                    <div
                      key={t.methodId}
                      className="flex items-center gap-1.5 bg-[#080B12] border border-[#232D3F] rounded-lg px-2.5 py-1.5"
                    >
                      <span className="rounded bg-amber-500/10 text-amber-400 px-1.5 py-0.5 text-[10px] font-black border border-amber-500/20">
                        {METHOD_LABELS[t.methodId].shortName}
                      </span>
                      <span className="text-slate-300 font-semibold">{METHOD_LABELS[t.methodId].fullName}</span>
                      <span className="text-slate-500">rank #{t.rankInMethod}</span>
                    </div>
                  ))}

                  {union.applicableTheoryIds
                    .filter((id) => !selectedEntry.theories.some((t) => t.methodId === id))
                    .map((id) => (
                      <div
                        key={id}
                        className="flex items-center gap-1.5 bg-[#080B12] border border-slate-700/30 rounded-lg px-2.5 py-1.5 opacity-50"
                      >
                        <span className="rounded bg-slate-800 text-slate-500 px-1.5 py-0.5 text-[10px] font-black border border-slate-700">
                          {METHOD_LABELS[id].shortName}
                        </span>
                        <span className="text-slate-600">{METHOD_LABELS[id].fullName}</span>
                        <span className="text-slate-600 italic">not selected</span>
                      </div>
                    ))}
                </div>
              </div>
            )}
          </>
        )}

        {/* ── Top 18 Shortlist toggle ── */}
        <div className="border-t border-[#232D3F] pt-4">
          <button
            onClick={() => setShowTop18(!showTop18)}
            className="w-full flex items-center justify-between rounded-xl bg-[#0D1219] border border-[#232D3F] px-4 py-3 hover:bg-[#161D29] transition-colors text-left"
          >
            <div className="flex items-center gap-2">
              <Star className="h-4 w-4 text-[#D4AF37]" />
              <span className="text-sm font-bold text-slate-200">
                Optional: Top {Math.min(18, union.allUnionPockets.length)} by Theory Agreement
              </span>
              <span className="text-[10px] text-slate-500 italic">(experimental shortlist)</span>
            </div>
            {showTop18 ? <ChevronUp className="h-4 w-4 text-slate-400" /> : <ChevronDown className="h-4 w-4 text-slate-400" />}
          </button>

          {showTop18 && (
            <div className="mt-3 space-y-3">
              <div className="rounded-xl bg-amber-950/10 border border-amber-500/20 p-3 text-[11px] text-amber-300 flex items-start gap-2">
                <Info className="h-4 w-4 shrink-0 mt-0.5 text-amber-400" />
                <p>
                  <strong>Experimental shortlist:</strong> The {Math.min(18, top18.length)} pockets with the highest
                  theory-agreement count. Ties broken by numeric ascending order.
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                {top18.map((entry, idx) => {
                  const isHit =
                    performanceStats.latestResult === 'HIT' &&
                    performanceStats.latestSpinNumber === entry.number;

                  const isAdded = !candidateDiff.isInitial && candidateDiff.added.includes(entry.number);

                  return (
                    <div key={entry.number} className="flex flex-col items-center gap-1">
                      <PocketChip
                        entry={entry}
                        applicableCount={union.applicableTheoryCount}
                        isSelected={selectedPocket === entry.number}
                        isHit={isHit}
                        isAdded={isAdded}
                        onClick={() =>
                          setSelectedPocket((prev) => (prev === entry.number ? null : entry.number))
                        }
                      />
                      <span className="text-[9px] font-bold text-slate-500">#{idx + 1}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* ── Theory Contributions ── */}
        <div className="border-t border-[#232D3F] pt-4">
          <button
            onClick={() => setShowContributions(!showContributions)}
            className="w-full flex items-center justify-between rounded-xl bg-[#0D1219] border border-[#232D3F] px-4 py-3 hover:bg-[#161D29] transition-colors text-left"
          >
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-amber-400" />
              <span className="text-sm font-bold text-slate-200">Theory Contributions</span>
              <span className="text-[10px] text-slate-500">
                — status &amp; sample sizes for all 8 strategies
              </span>
            </div>
            {showContributions
              ? <ChevronUp className="h-4 w-4 text-slate-400" />
              : <ChevronDown className="h-4 w-4 text-slate-400" />}
          </button>

          {showContributions && (
            <div className="mt-3 overflow-x-auto rounded-xl border border-[#232D3F] bg-[#0D1219]">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-[10px] text-slate-400 uppercase tracking-wider border-b border-[#232D3F]">
                    <th className="text-left py-2.5 px-4 font-bold">Strategy</th>
                    <th className="text-left py-2.5 px-3 font-bold">Status</th>
                    <th className="text-left py-2.5 px-3 font-bold">Set Size</th>
                    <th className="text-left py-2.5 px-3 font-bold">
                      {selectedPocket ? `Rank of ${selectedPocket}` : 'Select pocket →'}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {METHOD_ORDER.map((methodId) => (
                    <TheoryStatusRow
                      key={methodId}
                      methodId={methodId}
                      snapshot={allMethods[methodId]}
                      selectedPocket={selectedPocket}
                    />
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* ── Disclaimer ── */}
      <Disclaimer />
    </div>
  );
};

// ─── Set Comparison Diff Bar ───────────────────────────────────────────────

const CandidateSetDiffBar: React.FC<{ diff: CandidateSetDiff }> = ({ diff }) => {
  if (diff.isInitial) {
    return (
      <div className="flex items-center gap-2 text-xs py-2 px-3.5 bg-[#080B12] rounded-xl border border-[#232D3F]">
        <Info className="h-4 w-4 text-amber-400 shrink-0" />
        <span className="text-slate-400">
          Initial candidate set — no previous comparison snapshot available yet.
        </span>
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 text-xs py-2.5 px-3.5 bg-[#080B12] rounded-xl border border-[#232D3F]">
      <div className="flex items-center gap-2 flex-wrap">
        <span className="font-extrabold text-slate-300">Set Comparison:</span>
        <span className="inline-flex items-center gap-1 font-bold text-emerald-300 bg-emerald-950/70 px-2.5 py-0.5 rounded-lg border border-emerald-500/30">
          + {diff.addedCount} Added
        </span>
        <span className="inline-flex items-center gap-1 font-bold text-rose-300 bg-rose-950/70 px-2.5 py-0.5 rounded-lg border border-rose-500/30">
          − {diff.removedCount} Removed
        </span>
        <span className="inline-flex items-center gap-1 font-semibold text-slate-300 bg-slate-800/80 px-2.5 py-0.5 rounded-lg border border-slate-700">
          {diff.unchangedCount} Unchanged
        </span>
      </div>

      <span className="text-[11px] text-slate-400 font-mono">
        {diff.hasChanges ? 'Changes detected vs previous set' : 'Exact number match'}
      </span>
    </div>
  );
};

// ─── Status Indicator Component ───────────────────────────────────────────────

const CandidateStatusIndicator: React.FC<{
  status: string;
  snapshot: CandidateSnapshotRecord | null;
  diff: CandidateSetDiff;
  isAutoModeActive: boolean;
}> = ({ status, snapshot, diff, isAutoModeActive }) => {
  const version = snapshot?.version ?? 1;
  const cutoffIndex = snapshot?.spinCutoffIndex ?? 0;
  const timestampStr = snapshot ? new Date(snapshot.timestamp).toLocaleTimeString() : '';

  if (!isAutoModeActive) {
    return (
      <div className="flex flex-col items-end gap-1">
        <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-bold bg-amber-500/10 text-amber-300 border border-amber-500/30">
          <Clock className="w-3.5 h-3.5 mr-1.5 text-amber-400" />
          HISTORY COLLECTION MODE
        </span>
        <span className="text-[10px] text-slate-400 font-mono">
          Click "Generate Predictions" to start Auto Mode
        </span>
      </div>
    );
  }

  switch (status) {
    case 'CALCULATING':
      return (
        <div className="flex flex-col items-end gap-1">
          <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-extrabold bg-amber-500/20 text-amber-300 border border-amber-500/40 animate-pulse">
            <RefreshCw className="w-3.5 h-3.5 mr-1.5 animate-spin text-amber-400" />
            CALCULATING...
          </span>
          <span className="text-[10px] text-slate-400 font-mono">Recomputing 8 strategies...</span>
        </div>
      );

    case 'RESULT_CONFIRMED':
      return (
        <div className="flex flex-col items-end gap-1">
          <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-extrabold bg-blue-500/20 text-blue-300 border border-blue-500/40">
            <CheckCircle2 className="w-3.5 h-3.5 mr-1.5 text-blue-400" />
            RESULT CONFIRMED
          </span>
          <span className="text-[10px] text-slate-400 font-mono">Spin saved, preparing calculation</span>
        </div>
      );

    case 'NEXT_SPIN_READY':
      return (
        <div className="flex flex-col items-end gap-1">
          {diff.isInitial ? (
            <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-extrabold bg-slate-800 text-slate-300 border border-slate-700 shadow-md">
              <Info className="w-3.5 h-3.5 mr-1 text-amber-400" />
              Initial candidate set — no previous comparison
            </span>
          ) : !diff.hasChanges || snapshot?.isRecalculatedUnchanged ? (
            <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-extrabold bg-emerald-950/90 text-amber-300 border border-amber-500/40 shadow-md">
              <Check className="w-3.5 h-3.5 mr-1 text-emerald-400 stroke-[3]" />
              RECALCULATED — NO NUMBER CHANGES
            </span>
          ) : (
            <span
              className="inline-flex items-center px-3 py-1 rounded-full text-xs font-extrabold bg-emerald-950 text-emerald-300 border border-emerald-500/50 shadow-[0_0_12px_rgba(34,197,94,0.4)] motion-safe:animate-[goldToGreenPulse_1.5s_ease-out_1]"
            >
              <Check className="w-3.5 h-3.5 mr-1 text-emerald-400 stroke-[3]" />
              SET UPDATED ✓
            </span>
          )}
          <span className="text-[10px] text-slate-400 font-mono">
            Set #{version} • Calculated after spin #{cutoffIndex} {timestampStr && `• ${timestampStr}`}
          </span>
        </div>
      );

    case 'UPDATE_FAILED':
      return (
        <div className="flex flex-col items-end gap-1">
          <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-extrabold bg-rose-950 text-rose-300 border border-rose-600/50">
            <X className="w-3.5 h-3.5 mr-1 text-rose-400" />
            UPDATE FAILED
          </span>
          <span className="text-[10px] text-rose-400/80 font-mono">Calculation failed — old set preserved</span>
        </div>
      );

    case 'WAITING_FOR_RESULT':
    default:
      return (
        <div className="flex flex-col items-end gap-1">
          <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-bold bg-slate-900 text-slate-300 border border-slate-700">
            <Clock className="w-3.5 h-3.5 mr-1.5 text-amber-400" />
            WAITING FOR RESULT
          </span>
          <span className="text-[10px] text-slate-400 font-mono">
            Set #{version} • Calculated after spin #{cutoffIndex}
          </span>
        </div>
      );
  }
};

// ─── Disclaimer ───────────────────────────────────────────────────────────────

const Disclaimer: React.FC = () => (
  <div className="mx-5 mb-5 rounded-xl bg-[#080B12] border border-amber-500/20 p-3 flex items-start gap-3 text-[11px] text-slate-400">
    <ShieldAlert className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
    <p>
      <strong className="text-amber-300">EXPERIMENTAL DISCLAIMER:</strong> Agreement between historical
      selection strategies does not establish calibrated winning probabilities or reduce the house edge.
      Roulette spins are independent events under fair-wheel physics. These outputs are for analytical
      reference only.
    </p>
  </div>
);
