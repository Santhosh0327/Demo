import React from 'react';
import { useRouletteStore } from '../../store/useRouletteStore';
import { buildTheoryUnion, METHOD_LABELS } from '../../utils/theoryUnion';
import { computeAllCandidateMethods } from '../../utils/candidateEngineLab';
import { getPocketColor } from '../../utils/rouletteRules';
import { runV2PatternEngine } from '../../utils/patternEngineV2';
import { X, Check, Activity, BarChart2, Compass, Layers, ShieldCheck, AlertCircle } from 'lucide-react';

interface CandidateExplanationModalProps {
  pocket: string | null;
  onClose: () => void;
}

export const CandidateExplanationModal: React.FC<CandidateExplanationModalProps> = ({ pocket, onClose }) => {
  const { spins, wheelType, evaluationTargetFilter, latestSnapshot } = useRouletteStore();

  if (!pocket) return null;

  const allMethods = computeAllCandidateMethods(spins, wheelType);
  const unionResult = buildTheoryUnion(allMethods, wheelType);
  const v2Output = latestSnapshot?.v2PatternOutput || runV2PatternEngine(spins, wheelType, allMethods);

  const entry = unionResult.allUnionPockets.find((p) => p.number === pocket);
  const color = getPocketColor(pocket);
  const pocketV2 = v2Output.pockets[pocket];

  const totalApplicable = unionResult.applicableTheoryCount;
  const agreementCount = entry ? entry.agreementCount : 0;
  const contributingTheories = entry ? entry.theories : [];
  const calculationVersion = latestSnapshot?.version ?? 1;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 overflow-y-auto">
      <div className="w-full max-w-lg rounded-2xl bg-[#161D29] border border-[#D4AF37]/50 p-6 shadow-2xl space-y-4 font-sans max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#232D3F] pb-3">
          <div className="flex items-center gap-3">
            <span
              className={`flex h-11 w-11 items-center justify-center rounded-xl font-black text-lg font-mono border ${
                color === 'red'
                  ? 'bg-rose-950 text-rose-200 border-rose-600'
                  : color === 'black'
                  ? 'bg-slate-900 text-slate-100 border-slate-700'
                  : 'bg-emerald-950 text-emerald-300 border-emerald-600'
              }`}
            >
              {pocket}
            </span>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-black text-slate-100">Pocket {pocket} Signal Audit</h3>
                {pocketV2?.consensus3of3 && (
                  <span className="rounded-md bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-300 border border-emerald-500/40">
                    3/3 CONSENSUS
                  </span>
                )}
                {pocketV2?.consensus2of3 && !pocketV2?.consensus3of3 && (
                  <span className="rounded-md bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-amber-300 border border-amber-500/40">
                    2/3 CONSENSUS
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-400">Independent Family Agreement & Traceability</p>
            </div>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-200">
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Primary Agreement Badges */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono">
          <div className="bg-[#080B12] p-2.5 rounded-xl border border-[#232D3F]">
            <span className="text-[9px] text-slate-400 block font-bold uppercase">Family Agreement</span>
            <span className="text-sm font-black text-emerald-400">
              {pocketV2?.independentFamilyAgreementCount ?? 0} / 6 Families
            </span>
          </div>

          <div className="bg-[#080B12] p-2.5 rounded-xl border border-[#232D3F]">
            <span className="text-[9px] text-slate-400 block font-bold uppercase">Method Agreement</span>
            <span className="text-sm font-black text-amber-400">
              {agreementCount} / {totalApplicable} Methods
            </span>
          </div>

          <div className="bg-[#080B12] p-2.5 rounded-xl border border-[#232D3F]">
            <span className="text-[9px] text-slate-400 block font-bold uppercase">Ensemble Score</span>
            <span className="text-sm font-black text-cyan-300">
              {((pocketV2?.ensembleScore ?? 0) * 100).toFixed(1)}%
            </span>
          </div>

          <div className="bg-[#080B12] p-2.5 rounded-xl border border-[#232D3F]">
            <span className="text-[9px] text-slate-400 block font-bold uppercase">Momentum</span>
            <span
              className={`text-sm font-black ${
                pocketV2?.multiWindow.momentum === 'RISING'
                  ? 'text-emerald-400'
                  : pocketV2?.multiWindow.momentum === 'FALLING'
                  ? 'text-rose-400'
                  : 'text-slate-300'
              }`}
            >
              {pocketV2?.multiWindow.momentum ?? 'STABLE'}
            </span>
          </div>
        </div>

        {/* 6 Signal Families Breakdown */}
        {pocketV2 && (
          <div className="space-y-2 bg-[#080B12] p-3.5 rounded-xl border border-[#232D3F]">
            <span className="text-xs font-extrabold text-slate-300 uppercase tracking-wider block">
              6 Signal Family Breakdown:
            </span>

            <div className="space-y-2 text-xs">
              {/* Family A */}
              <div>
                <div className="flex justify-between text-slate-300 font-semibold mb-1">
                  <span>Frequency Family:</span>
                  <span className="font-mono text-emerald-400 font-bold">
                    {(pocketV2.familyScores.A_FREQUENCY * 100).toFixed(0)}% ({pocketV2.multiWindow.hotColdClassification})
                  </span>
                </div>
                <div className="w-full bg-slate-800 rounded-full h-1.5 overflow-hidden">
                  <div className="bg-emerald-500 h-1.5 rounded-full" style={{ width: `${pocketV2.familyScores.A_FREQUENCY * 100}%` }}></div>
                </div>
              </div>

              {/* Family B */}
              <div>
                <div className="flex justify-between text-slate-300 font-semibold mb-1">
                  <span>Recency Family:</span>
                  <span className="font-mono text-amber-400 font-bold">
                    Gap {pocketV2.gapAnalysis.currentGap} spins ({pocketV2.gapAnalysis.classification})
                  </span>
                </div>
                <div className="w-full bg-slate-800 rounded-full h-1.5 overflow-hidden">
                  <div className="bg-amber-500 h-1.5 rounded-full" style={{ width: `${pocketV2.familyScores.B_RECENCY * 100}%` }}></div>
                </div>
              </div>

              {/* Family C */}
              <div>
                <div className="flex justify-between text-slate-300 font-semibold mb-1">
                  <span>Sequence Family:</span>
                  <span className="font-mono text-purple-400 font-bold">
                    {pocketV2.sequenceMatches.length > 0 ? `${pocketV2.sequenceMatches.length} N-Gram Match(es)` : 'No N-Gram Match'}
                  </span>
                </div>
                <div className="w-full bg-slate-800 rounded-full h-1.5 overflow-hidden">
                  <div className="bg-purple-500 h-1.5 rounded-full" style={{ width: `${pocketV2.familyScores.C_SEQUENCE * 100}%` }}></div>
                </div>
              </div>

              {/* Family D */}
              <div>
                <div className="flex justify-between text-slate-300 font-semibold mb-1">
                  <span>Wheel Topology:</span>
                  <span className="font-mono text-cyan-400 font-bold">
                    {(pocketV2.familyScores.D_WHEEL_TOPOLOGY * 100).toFixed(0)}%
                  </span>
                </div>
                <div className="w-full bg-slate-800 rounded-full h-1.5 overflow-hidden">
                  <div className="bg-cyan-500 h-1.5 rounded-full" style={{ width: `${pocketV2.familyScores.D_WHEEL_TOPOLOGY * 100}%` }}></div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Contributing Methods List */}
        <div className="space-y-2">
          <span className="text-xs font-extrabold text-slate-300 uppercase tracking-wider block">
            Supporting Analytical Methods ({contributingTheories.length}):
          </span>

          {contributingTheories.length > 0 ? (
            <div className="max-h-36 overflow-y-auto space-y-1.5 pr-1">
              {contributingTheories.map((t) => {
                const label = METHOD_LABELS[t.methodId];
                return (
                  <div
                    key={t.methodId}
                    className="flex items-center justify-between p-2 rounded-lg bg-[#080B12] border border-[#232D3F] text-xs"
                  >
                    <div className="flex items-center gap-2">
                      <Check className="h-4 w-4 text-emerald-400 shrink-0" />
                      <span className="font-bold text-slate-200">{label?.fullName || t.methodId}</span>
                    </div>
                    <span className="text-[10px] font-mono font-bold text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/20">
                      Rank #{t.rankInMethod}
                    </span>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="p-3 rounded-lg bg-[#080B12] border border-[#232D3F] text-xs text-slate-400 italic">
              Pocket {pocket} was not selected by any active analytical method for the current spin.
            </div>
          )}
        </div>

        <div className="pt-2 border-t border-[#232D3F] flex justify-end">
          <button
            onClick={onClose}
            className="px-4 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
