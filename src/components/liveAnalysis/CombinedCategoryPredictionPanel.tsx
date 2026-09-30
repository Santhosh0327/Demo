import React, { useState } from 'react';
import { useRouletteStore } from '../../store/useRouletteStore';
import { CandidateMethodId, CandidateSnapshotRecord as LabCandidateSnapshotRecord } from '../../utils/candidateEngineLab';
import { METHOD_LABELS, METHOD_ORDER } from '../../utils/theoryUnion';
import {
  CategorySnapshotData,
  ColumnId,
  DozenId,
  computeCombinedCategoryPrediction,
} from '../../utils/combinedCategoryEngine';
import { ChevronDown, ChevronUp, Info, Layers, ShieldAlert, Sparkles, Award } from 'lucide-react';

interface CombinedCategoryPredictionPanelProps {
  allMethods?: Record<CandidateMethodId, LabCandidateSnapshotRecord>;
}

function formatDozenName(dozen: DozenId): string {
  switch (dozen) {
    case '1st':
      return '1st Dozen (1–12)';
    case '2nd':
      return '2nd Dozen (13–24)';
    case '3rd':
      return '3rd Dozen (25–36)';
  }
}

function formatColumnName(col: ColumnId): string {
  switch (col) {
    case '1st':
      return 'Column 1 (1, 4, 7... 34)';
    case '2nd':
      return 'Column 2 (2, 5, 8... 35)';
    case '3rd':
      return 'Column 3 (3, 6, 9... 36)';
  }
}

export const CombinedCategoryPredictionPanel: React.FC<CombinedCategoryPredictionPanelProps> = ({
  allMethods,
}) => {
  const { wheelType, latestSnapshot, performanceStats } = useRouletteStore();

  const [showDozenDetails, setShowDozenDetails] = useState(false);
  const [showColumnDetails, setShowColumnDetails] = useState(false);
  const [showRedBlackDetails, setShowRedBlackDetails] = useState(false);

  // Use pre-spin snapshot's categorySnapshot if available, or compute live from active methods
  const categorySnapshot: CategorySnapshotData | null =
    latestSnapshot?.categorySnapshot ||
    (allMethods ? computeCombinedCategoryPrediction(allMethods, wheelType) : null);

  const stats = performanceStats.categoryPerformance;

  if (!categorySnapshot) {
    return (
      <div className="rounded-2xl border border-amber-500/20 bg-[#161D29] p-6 text-center space-y-2 shadow-xl">
        <Sparkles className="h-6 w-6 text-[#D4AF37] mx-auto opacity-70" />
        <h3 className="text-sm font-bold text-slate-200">Combined Category Predictions</h3>
        <p className="text-xs text-slate-400 max-w-md mx-auto">
          Insufficient spin history for category predictions. Minimum 10 confirmed spins required.
        </p>
      </div>
    );
  }

  const { applicableTheoryCount, dozens, columns, redBlack } = categorySnapshot;

  return (
    <div className="rounded-2xl border border-[#232D3F] bg-[#161D29] p-6 shadow-xl space-y-6">

      {/* ── HEADER ─────────────────────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#232D3F] pb-4">
        <div>
          <h2 className="text-lg font-black text-slate-100 flex items-center gap-2">
            <Layers className="h-5 w-5 text-[#D4AF37]" /> Combined Category Predictions
            <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-[#D4AF37]/10 text-[#D4AF37] border border-[#D4AF37]/30">
              For Next Spin
            </span>
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Multi-theory normalized agreement for Dozens, Columns, and Red/Black pockets
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs text-slate-400 bg-[#080B12] px-3 py-1.5 rounded-xl border border-[#232D3F]">
          <span className="font-bold text-slate-200">{applicableTheoryCount} / 8</span>
          <span>Applicable Theories</span>
        </div>
      </div>

      {/* ── TOP 3 CATEGORY PREDICTION CARDS ─────────────────────────────────── */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">

        {/* ── CARD 1: TOP 2 DOZENS ────────────────────────────────────────── */}
        <div className="flex flex-col justify-between rounded-xl border border-[#232D3F] bg-[#080B12] p-5 space-y-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black tracking-wider text-[#D4AF37] uppercase flex items-center gap-1.5">
                <Award className="h-4 w-4" /> Top 2 Dozens
              </span>
              <span className="text-[10px] text-slate-400 font-mono">2 / 3 Dozens</span>
            </div>

            {/* #1 Dozen */}
            <div className="bg-[#161D29] p-3 rounded-lg border border-amber-500/30 flex items-center justify-between">
              <div>
                <div className="text-[10px] font-bold text-amber-400 uppercase tracking-wide">#1 Primary Pick</div>
                <div className="text-sm font-black text-slate-100">{formatDozenName(dozens.top2Dozens[0])}</div>
              </div>
              <span className="text-xs font-bold text-[#D4AF37] bg-[#D4AF37]/10 px-2.5 py-1 rounded-md border border-[#D4AF37]/30 whitespace-nowrap">
                {dozens.supportCounts[dozens.top2Dozens[0]]}/{applicableTheoryCount} theories
              </span>
            </div>

            {/* #2 Dozen */}
            <div className="bg-[#161D29] p-3 rounded-lg border border-[#232D3F] flex items-center justify-between">
              <div>
                <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wide">#2 Secondary Pick</div>
                <div className="text-sm font-bold text-slate-200">{formatDozenName(dozens.top2Dozens[1])}</div>
              </div>
              <span className="text-xs font-semibold text-slate-300 bg-slate-800/60 px-2.5 py-1 rounded-md border border-slate-700/50 whitespace-nowrap">
                {dozens.supportCounts[dozens.top2Dozens[1]]}/{applicableTheoryCount} theories
              </span>
            </div>

            {/* Not Selected */}
            <div className="px-3 py-2 rounded-lg bg-slate-900/40 border border-slate-800/50 flex items-center justify-between text-xs text-slate-400">
              <span className="text-[11px]">Not Selected:</span>
              <span className="font-semibold text-slate-400">{formatDozenName(dozens.notSelected)}</span>
            </div>
          </div>

          {/* Expandable Theory Contributions */}
          <div className="pt-2 border-t border-[#232D3F]">
            <button
              onClick={() => setShowDozenDetails(!showDozenDetails)}
              className="w-full flex items-center justify-between text-xs font-bold text-[#D4AF37] hover:text-amber-300 transition-colors py-1"
            >
              <span>View Theory Contributions</span>
              {showDozenDetails ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            </button>

            {showDozenDetails && (
              <div className="mt-3 space-y-1.5 text-xs bg-[#161D29] p-3 rounded-lg border border-[#232D3F]">
                {METHOD_ORDER.map((methodId) => {
                  const vote = dozens.theoryVotes[methodId];
                  const isApp = categorySnapshot.applicableTheoryIds.includes(methodId);
                  return (
                    <div key={methodId} className="flex items-center justify-between py-1 border-b border-[#232D3F]/50 last:border-0">
                      <span className="text-slate-400 text-[11px]">{METHOD_LABELS[methodId].fullName}</span>
                      <span className={`font-mono text-[11px] font-bold ${isApp ? 'text-amber-400' : 'text-slate-600'}`}>
                        {isApp ? (vote === 'TIE' ? 'TIE' : `${vote} Dozen`) : 'N/A'}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* ── CARD 2: TOP 2 COLUMNS ───────────────────────────────────────── */}
        <div className="flex flex-col justify-between rounded-xl border border-[#232D3F] bg-[#080B12] p-5 space-y-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black tracking-wider text-[#D4AF37] uppercase flex items-center gap-1.5">
                <Award className="h-4 w-4" /> Top 2 Columns
              </span>
              <span className="text-[10px] text-slate-400 font-mono">2 / 3 Columns</span>
            </div>

            {/* #1 Column */}
            <div className="bg-[#161D29] p-3 rounded-lg border border-amber-500/30 flex items-center justify-between">
              <div>
                <div className="text-[10px] font-bold text-amber-400 uppercase tracking-wide">#1 Primary Pick</div>
                <div className="text-sm font-black text-slate-100">{formatColumnName(columns.top2Columns[0])}</div>
              </div>
              <span className="text-xs font-bold text-[#D4AF37] bg-[#D4AF37]/10 px-2.5 py-1 rounded-md border border-[#D4AF37]/30 whitespace-nowrap">
                {columns.supportCounts[columns.top2Columns[0]]}/{applicableTheoryCount} theories
              </span>
            </div>

            {/* #2 Column */}
            <div className="bg-[#161D29] p-3 rounded-lg border border-[#232D3F] flex items-center justify-between">
              <div>
                <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wide">#2 Secondary Pick</div>
                <div className="text-sm font-bold text-slate-200">{formatColumnName(columns.top2Columns[1])}</div>
              </div>
              <span className="text-xs font-semibold text-slate-300 bg-slate-800/60 px-2.5 py-1 rounded-md border border-slate-700/50 whitespace-nowrap">
                {columns.supportCounts[columns.top2Columns[1]]}/{applicableTheoryCount} theories
              </span>
            </div>

            {/* Not Selected */}
            <div className="px-3 py-2 rounded-lg bg-slate-900/40 border border-slate-800/50 flex items-center justify-between text-xs text-slate-400">
              <span className="text-[11px]">Not Selected:</span>
              <span className="font-semibold text-slate-400">{formatColumnName(columns.notSelected)}</span>
            </div>
          </div>

          {/* Expandable Theory Contributions */}
          <div className="pt-2 border-t border-[#232D3F]">
            <button
              onClick={() => setShowColumnDetails(!showColumnDetails)}
              className="w-full flex items-center justify-between text-xs font-bold text-[#D4AF37] hover:text-amber-300 transition-colors py-1"
            >
              <span>View Theory Contributions</span>
              {showColumnDetails ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            </button>

            {showColumnDetails && (
              <div className="mt-3 space-y-1.5 text-xs bg-[#161D29] p-3 rounded-lg border border-[#232D3F]">
                {METHOD_ORDER.map((methodId) => {
                  const vote = columns.theoryVotes[methodId];
                  const isApp = categorySnapshot.applicableTheoryIds.includes(methodId);
                  return (
                    <div key={methodId} className="flex items-center justify-between py-1 border-b border-[#232D3F]/50 last:border-0">
                      <span className="text-slate-400 text-[11px]">{METHOD_LABELS[methodId].fullName}</span>
                      <span className={`font-mono text-[11px] font-bold ${isApp ? 'text-amber-400' : 'text-slate-600'}`}>
                        {isApp ? (vote === 'TIE' ? 'TIE' : `Col ${vote}`) : 'N/A'}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* ── CARD 3: RED / BLACK ─────────────────────────────────────────── */}
        <div className="flex flex-col justify-between rounded-xl border border-[#232D3F] bg-[#080B12] p-5 space-y-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black tracking-wider text-[#D4AF37] uppercase flex items-center gap-1.5">
                <Award className="h-4 w-4" /> Red / Black Analysis
              </span>
              <span className="text-[10px] text-slate-400 font-mono">1:1 Even Money</span>
            </div>

            {redBlack.isTie ? (
              <div className="bg-[#161D29] p-4 rounded-lg border border-amber-500/30 text-center space-y-1">
                <div className="text-sm font-black text-amber-400">RED / BLACK: TIE — No preference</div>
                <div className="text-xs text-slate-400">
                  Red support: {redBlack.supportCounts.RED}/{applicableTheoryCount} theories | Black support: {redBlack.supportCounts.BLACK}/{applicableTheoryCount} theories
                </div>
              </div>
            ) : (
              <>
                {/* Primary Pick */}
                <div className={`p-4 rounded-lg border flex items-center justify-between ${
                  redBlack.primary === 'RED'
                    ? 'bg-rose-950/40 border-rose-600/50'
                    : 'bg-slate-900/90 border-slate-700/80'
                }`}>
                  <div>
                    <div className="text-[10px] font-bold text-amber-400 uppercase tracking-wide">Primary Prediction</div>
                    <div className={`text-xl font-black ${
                      redBlack.primary === 'RED' ? 'text-rose-400' : 'text-slate-100'
                    }`}>
                      {redBlack.primary}
                    </div>
                  </div>
                  <span className="text-xs font-bold text-[#D4AF37] bg-[#D4AF37]/10 px-3 py-1.5 rounded-md border border-[#D4AF37]/30 whitespace-nowrap">
                    {redBlack.primary === 'RED' ? redBlack.supportCounts.RED : redBlack.supportCounts.BLACK}/{applicableTheoryCount} theories
                  </span>
                </div>

                {/* Alternative Category Support */}
                <div className="px-3 py-2 rounded-lg bg-slate-900/40 border border-slate-800/50 flex items-center justify-between text-xs text-slate-400">
                  <span className="text-[11px]">Alternative ({redBlack.primary === 'RED' ? 'BLACK' : 'RED'}):</span>
                  <span className="font-bold text-slate-300">
                    {redBlack.primary === 'RED' ? redBlack.supportCounts.BLACK : redBlack.supportCounts.RED}/{applicableTheoryCount} theories support
                  </span>
                </div>
              </>
            )}
          </div>

          {/* Expandable Theory Contributions */}
          <div className="pt-2 border-t border-[#232D3F]">
            <button
              onClick={() => setShowRedBlackDetails(!showRedBlackDetails)}
              className="w-full flex items-center justify-between text-xs font-bold text-[#D4AF37] hover:text-amber-300 transition-colors py-1"
            >
              <span>View Theory Contributions</span>
              {showRedBlackDetails ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            </button>

            {showRedBlackDetails && (
              <div className="mt-3 space-y-1.5 text-xs bg-[#161D29] p-3 rounded-lg border border-[#232D3F]">
                {METHOD_ORDER.map((methodId) => {
                  const vote = redBlack.theoryVotes[methodId];
                  const isApp = categorySnapshot.applicableTheoryIds.includes(methodId);
                  return (
                    <div key={methodId} className="flex items-center justify-between py-1 border-b border-[#232D3F]/50 last:border-0">
                      <span className="text-slate-400 text-[11px]">{METHOD_LABELS[methodId].fullName}</span>
                      <span className={`font-mono text-[11px] font-bold ${
                        !isApp ? 'text-slate-600' : vote === 'RED' ? 'text-rose-400' : vote === 'BLACK' ? 'text-slate-200' : 'text-amber-400'
                      }`}>
                        {isApp ? vote : 'N/A'}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ── CATEGORY PERFORMANCE TRACKING ─────────────────────────────────── */}
      <div className="border-t border-[#232D3F] pt-5 space-y-4">
        <h3 className="text-sm font-bold text-slate-100 flex items-center justify-between">
          <span className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[#D4AF37]" /> Category Performance History
          </span>
          <span className="text-xs text-slate-400 font-normal">Tracked per confirmed spin in Auto Mode</span>
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">

          {/* Dozens Performance */}
          <div className="bg-[#080B12] p-4 rounded-xl border border-[#232D3F] space-y-2">
            <div className="font-black text-amber-400 border-b border-[#232D3F] pb-1.5 uppercase tracking-wide">
              TOP 2 DOZENS PERFORMANCE
            </div>
            <div className="grid grid-cols-2 gap-2 text-slate-300 pt-1">
              <div>Hits: <span className="font-mono font-bold text-emerald-400">{stats?.dozens.hits ?? 0}</span></div>
              <div>Misses: <span className="font-mono font-bold text-rose-400">{stats?.dozens.misses ?? 0}</span></div>
              <div>Evaluated: <span className="font-mono font-bold text-slate-200">{stats?.dozens.evaluatedSpins ?? 0}</span></div>
              <div>Current Streak: <span className="font-mono font-bold text-amber-400">{stats?.dozens.currentStreak ?? 0}</span></div>
              <div>Longest Streak: <span className="font-mono font-bold text-[#D4AF37]">{stats?.dozens.longestStreak ?? 0}</span></div>
              <div>Hit Rate: <span className="font-mono font-bold text-emerald-400">{stats?.dozens.hitRatePercentage.toFixed(1) ?? 0}%</span></div>
            </div>
          </div>

          {/* Columns Performance */}
          <div className="bg-[#080B12] p-4 rounded-xl border border-[#232D3F] space-y-2">
            <div className="font-black text-amber-400 border-b border-[#232D3F] pb-1.5 uppercase tracking-wide">
              TOP 2 COLUMNS PERFORMANCE
            </div>
            <div className="grid grid-cols-2 gap-2 text-slate-300 pt-1">
              <div>Hits: <span className="font-mono font-bold text-emerald-400">{stats?.columns.hits ?? 0}</span></div>
              <div>Misses: <span className="font-mono font-bold text-rose-400">{stats?.columns.misses ?? 0}</span></div>
              <div>Evaluated: <span className="font-mono font-bold text-slate-200">{stats?.columns.evaluatedSpins ?? 0}</span></div>
              <div>Current Streak: <span className="font-mono font-bold text-amber-400">{stats?.columns.currentStreak ?? 0}</span></div>
              <div>Longest Streak: <span className="font-mono font-bold text-[#D4AF37]">{stats?.columns.longestStreak ?? 0}</span></div>
              <div>Hit Rate: <span className="font-mono font-bold text-emerald-400">{stats?.columns.hitRatePercentage.toFixed(1) ?? 0}%</span></div>
            </div>
          </div>

          {/* Red / Black Performance */}
          <div className="bg-[#080B12] p-4 rounded-xl border border-[#232D3F] space-y-2">
            <div className="font-black text-amber-400 border-b border-[#232D3F] pb-1.5 uppercase tracking-wide">
              RED / BLACK PERFORMANCE
            </div>
            <div className="grid grid-cols-2 gap-2 text-slate-300 pt-1">
              <div>Hits: <span className="font-mono font-bold text-emerald-400">{stats?.redBlack.hits ?? 0}</span></div>
              <div>Misses: <span className="font-mono font-bold text-rose-400">{stats?.redBlack.misses ?? 0}</span></div>
              <div>Zero Outcomes: <span className="font-mono font-bold text-emerald-500">{stats?.redBlack.zeroOutcomes ?? 0}</span></div>
              <div>Non-Zero Evaluated: <span className="font-mono font-bold text-slate-200">{stats?.redBlack.evaluatedNonZeroSpins ?? 0}</span></div>
              <div>Current Streak: <span className="font-mono font-bold text-amber-400">{stats?.redBlack.currentStreak ?? 0}</span></div>
              <div>Longest Streak: <span className="font-mono font-bold text-[#D4AF37]">{stats?.redBlack.longestStreak ?? 0}</span></div>
              <div>Hit Rate: <span className="font-mono font-bold text-emerald-400">{stats?.redBlack.hitRatePercentage.toFixed(1) ?? 0}%</span></div>
            </div>
          </div>
        </div>
      </div>

      {/* ── BASELINE THEORETICAL CONTEXT FOOTER ──────────────────────────── */}
      <div className="bg-[#080B12] p-4 rounded-xl border border-[#232D3F] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-slate-400">
        <div className="flex items-center gap-2">
          <Info className="h-4 w-4 text-[#D4AF37] shrink-0" />
          <span>
            <strong className="text-slate-200">Theoretical Coverage Context ({wheelType}):</strong>{' '}
            Top 2 Dozens: {wheelType === 'European' ? '24/37 (64.86%)' : '24/38 (63.16%)'} | Top 2 Columns:{' '}
            {wheelType === 'European' ? '24/37 (64.86%)' : '24/38 (63.16%)'} | Red/Black:{' '}
            {wheelType === 'European' ? '18/37 (48.65%)' : '18/38 (47.37%)'}. Zero ({wheelType === 'American' ? '0/00' : '0'}) is outside category predictions.
          </span>
        </div>

        <div className="flex items-center gap-1.5 text-[10px] text-amber-400/80 bg-amber-500/10 px-2.5 py-1 rounded-md border border-amber-500/20 whitespace-nowrap">
          <ShieldAlert className="h-3.5 w-3.5" />
          <span>Theory support ≠ Calibrated probability</span>
        </div>
      </div>

    </div>
  );
};
