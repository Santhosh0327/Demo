import React, { useState } from 'react';
import { useRouletteStore } from '../../store/useRouletteStore';
import { computeAllCandidateMethods } from '../../utils/candidateEngineLab';
import { runV2PatternEngine, V2PatternEngineOutput } from '../../utils/patternEngineV2';
import { getPocketColor } from '../../utils/rouletteRules';
import { Layers, ShieldCheck, Sparkles, CheckCircle2, AlertTriangle, Compass, Award, HelpCircle } from 'lucide-react';
import { CandidateExplanationModal } from './CandidateExplanationModal';

function pocketBadgeStyle(num: string): string {
  const c = getPocketColor(num);
  if (c === 'red') return 'bg-rose-950 text-rose-200 border-rose-600/60 hover:border-rose-400';
  if (c === 'black') return 'bg-slate-900 text-slate-100 border-slate-700 hover:border-slate-400';
  return 'bg-emerald-950 text-emerald-300 border-emerald-600/60 hover:border-emerald-400';
}

export const ThreeSetConsensusPanel: React.FC = () => {
  const { spins, wheelType, latestSnapshot } = useRouletteStore();
  const [selectedPocket, setSelectedPocket] = useState<string | null>(null);

  const allMethods = computeAllCandidateMethods(spins, wheelType);
  const v2Output: V2PatternEngineOutput =
    latestSnapshot?.v2PatternOutput || runV2PatternEngine(spins, wheelType, allMethods);

  const { setA, setB, setC, consensus2of3, consensus3of3, categorySignals, regime, hasStrongSignal, signalStatusText } =
    v2Output;

  return (
    <div className="rounded-2xl border border-[#D4AF37]/30 bg-[#10151F] p-5 shadow-2xl space-y-6">
      {/* Explanation Modal */}
      {selectedPocket && (
        <CandidateExplanationModal pocket={selectedPocket} onClose={() => setSelectedPocket(null)} />
      )}

      {/* Panel Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#232D3F] pb-4">
        <div>
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-[#D4AF37]" />
            <h2 className="text-base font-black text-slate-100 uppercase tracking-wider">
              3-Set Consensus &amp; Pattern Signals V2
            </h2>
            <span className="px-2 py-0.5 rounded-md bg-[#D4AF37]/10 text-[10px] font-bold text-[#D4AF37] border border-[#D4AF37]/30">
              IMMUTABLE PRE-SPIN
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-0.5">
            Cross-Family Consensus (Set A), Trend/Sequence (Set B), Wheel Structure (Set C)
          </p>
        </div>

        {/* Signal Status Indicator */}
        <div
          className={`px-3 py-1.5 rounded-xl border text-xs font-mono font-bold flex items-center gap-2 ${
            hasStrongSignal
              ? 'bg-emerald-950/60 text-emerald-300 border-emerald-500/50 shadow-[0_0_15px_rgba(52,211,153,0.2)]'
              : 'bg-slate-800/80 text-amber-400 border-slate-700'
          }`}
        >
          {hasStrongSignal ? <CheckCircle2 className="h-4 w-4 text-emerald-400" /> : <AlertTriangle className="h-4 w-4 text-amber-400" />}
          <span>{signalStatusText}</span>
        </div>
      </div>

      {/* ── 1. THREE EXPERIMENTAL CANDIDATE SETS & CONSENSUS ─────────────────────── */}
      <div className="space-y-4">
        <h3 className="text-xs font-extrabold text-slate-300 uppercase tracking-wider flex items-center gap-2">
          <Layers className="h-4 w-4 text-cyan-400" />
          Three Final Experimental Number Sets:
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
          {/* SET A — CONSENSUS */}
          <div className="bg-[#161D29] p-3.5 rounded-xl border border-cyan-500/30 space-y-2">
            <div className="flex justify-between items-center">
              <span className="font-extrabold text-cyan-300">SET A — CONSENSUS</span>
              <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-cyan-950 text-cyan-300 border border-cyan-800">
                {setA.length} pockets
              </span>
            </div>
            <p className="text-[11px] text-slate-400">Supported across multiple independent signal families</p>
            <div className="flex flex-wrap gap-1.5 pt-1">
              {setA.length > 0 ? (
                setA.map((num) => (
                  <button
                    key={num}
                    onClick={() => setSelectedPocket(num)}
                    className={`px-2 py-1 rounded-lg text-xs font-mono font-bold border transition-all ${pocketBadgeStyle(num)}`}
                  >
                    {num}
                  </button>
                ))
              ) : (
                <span className="text-slate-500 italic text-[11px]">No pockets qualified for Set A</span>
              )}
            </div>
          </div>

          {/* SET B — TREND / SEQUENCE */}
          <div className="bg-[#161D29] p-3.5 rounded-xl border border-amber-500/30 space-y-2">
            <div className="flex justify-between items-center">
              <span className="font-extrabold text-amber-300">SET B — TREND / SEQUENCE</span>
              <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-amber-950 text-amber-300 border border-amber-800">
                {setB.length} pockets
              </span>
            </div>
            <p className="text-[11px] text-slate-400">Supported by recency, momentum, sequence &amp; regime</p>
            <div className="flex flex-wrap gap-1.5 pt-1">
              {setB.length > 0 ? (
                setB.map((num) => (
                  <button
                    key={num}
                    onClick={() => setSelectedPocket(num)}
                    className={`px-2 py-1 rounded-lg text-xs font-mono font-bold border transition-all ${pocketBadgeStyle(num)}`}
                  >
                    {num}
                  </button>
                ))
              ) : (
                <span className="text-slate-500 italic text-[11px]">No pockets qualified for Set B</span>
              )}
            </div>
          </div>

          {/* SET C — WHEEL / STRUCTURE */}
          <div className="bg-[#161D29] p-3.5 rounded-xl border border-purple-500/30 space-y-2">
            <div className="flex justify-between items-center">
              <span className="font-extrabold text-purple-300">SET C — WHEEL / STRUCTURE</span>
              <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-purple-950 text-purple-300 border border-purple-800">
                {setC.length} pockets
              </span>
            </div>
            <p className="text-[11px] text-slate-400">Supported by wheel neighbours, sector &amp; distance topology</p>
            <div className="flex flex-wrap gap-1.5 pt-1">
              {setC.length > 0 ? (
                setC.map((num) => (
                  <button
                    key={num}
                    onClick={() => setSelectedPocket(num)}
                    className={`px-2 py-1 rounded-lg text-xs font-mono font-bold border transition-all ${pocketBadgeStyle(num)}`}
                  >
                    {num}
                  </button>
                ))
              ) : (
                <span className="text-slate-500 italic text-[11px]">No pockets qualified for Set C</span>
              )}
            </div>
          </div>
        </div>

        {/* 2/3 & 3/3 CONSENSUS OVERLAY */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs pt-1">
          {/* 2/3 CONSENSUS */}
          <div className="bg-[#161D29] p-3.5 rounded-xl border border-emerald-500/40 space-y-2">
            <div className="flex justify-between items-center">
              <span className="font-black text-emerald-300 flex items-center gap-1.5">
                <Award className="h-4 w-4 text-emerald-400" /> 2/3 CONSENSUS
              </span>
              <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-emerald-950 text-emerald-300 border border-emerald-700 font-bold">
                {consensus2of3.length} pockets
              </span>
            </div>
            <p className="text-[11px] text-slate-400">Appears in at least 2 of Set A, Set B, or Set C</p>
            <div className="flex flex-wrap gap-1.5 pt-1">
              {consensus2of3.length > 0 ? (
                consensus2of3.map((num) => (
                  <button
                    key={num}
                    onClick={() => setSelectedPocket(num)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-mono font-black border shadow ${pocketBadgeStyle(num)}`}
                  >
                    {num}
                  </button>
                ))
              ) : (
                <span className="text-slate-500 italic text-[11px]">No pockets qualified for 2/3 consensus</span>
              )}
            </div>
          </div>

          {/* 3/3 CONSENSUS */}
          <div className="bg-[#161D29] p-3.5 rounded-xl border border-[#D4AF37]/50 space-y-2">
            <div className="flex justify-between items-center">
              <span className="font-black text-[#D4AF37] flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-[#D4AF37]" /> 3/3 CONSENSUS (ALL THREE)
              </span>
              <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-[#D4AF37]/10 text-[#D4AF37] border border-[#D4AF37]/40 font-bold">
                {consensus3of3.length} pockets
              </span>
            </div>
            <p className="text-[11px] text-slate-400">Appears simultaneously across Set A, Set B, AND Set C</p>
            <div className="flex flex-wrap gap-1.5 pt-1">
              {consensus3of3.length > 0 ? (
                consensus3of3.map((num) => (
                  <button
                    key={num}
                    onClick={() => setSelectedPocket(num)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-mono font-black border shadow ${pocketBadgeStyle(num)}`}
                  >
                    {num}
                  </button>
                ))
              ) : (
                <span className="text-slate-500 italic text-[11px]">No pockets qualified for 3/3 consensus</span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* ── 2. CATEGORY SIGNALS PANEL ───────────────────────────────────────────── */}
      <div className="space-y-3 pt-2 border-t border-[#232D3F]">
        <h3 className="text-xs font-extrabold text-slate-300 uppercase tracking-wider flex items-center gap-2">
          <Compass className="h-4 w-4 text-emerald-400" />
          Category Consensus Signals:
        </h3>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
          {/* Color */}
          <div className="bg-[#161D29] p-2.5 rounded-xl border border-[#232D3F]">
            <span className="text-[10px] text-slate-400 block font-bold uppercase">Color Signal</span>
            <span
              className={`text-sm font-black ${
                categorySignals.colorSignal.choice === 'RED'
                  ? 'text-rose-400'
                  : categorySignals.colorSignal.choice === 'BLACK'
                  ? 'text-slate-200'
                  : 'text-slate-400'
              }`}
            >
              {categorySignals.colorSignal.choice}
            </span>
            <span className="text-[9px] text-slate-500 block truncate">{categorySignals.colorSignal.reason}</span>
          </div>

          {/* Dozen */}
          <div className="bg-[#161D29] p-2.5 rounded-xl border border-[#232D3F]">
            <span className="text-[10px] text-slate-400 block font-bold uppercase">Dozen Signal</span>
            <span className="text-sm font-black text-amber-400">{categorySignals.dozenSignal.choice}</span>
            <span className="text-[9px] text-slate-500 block truncate">{categorySignals.dozenSignal.reason}</span>
          </div>

          {/* Column */}
          <div className="bg-[#161D29] p-2.5 rounded-xl border border-[#232D3F]">
            <span className="text-[10px] text-slate-400 block font-bold uppercase">Column Signal</span>
            <span className="text-sm font-black text-cyan-400">{categorySignals.columnSignal.choice}</span>
            <span className="text-[9px] text-slate-500 block truncate">{categorySignals.columnSignal.reason}</span>
          </div>

          {/* Odd/Even */}
          <div className="bg-[#161D29] p-2.5 rounded-xl border border-[#232D3F]">
            <span className="text-[10px] text-slate-400 block font-bold uppercase">Odd / Even</span>
            <span className="text-sm font-black text-purple-400">{categorySignals.oddEvenSignal.choice}</span>
            <span className="text-[9px] text-slate-500 block truncate">{categorySignals.oddEvenSignal.reason}</span>
          </div>

          {/* High/Low */}
          <div className="bg-[#161D29] p-2.5 rounded-xl border border-[#232D3F]">
            <span className="text-[10px] text-slate-400 block font-bold uppercase">High / Low</span>
            <span className="text-sm font-black text-emerald-400">{categorySignals.highLowSignal.choice}</span>
            <span className="text-[9px] text-slate-500 block truncate">{categorySignals.highLowSignal.reason}</span>
          </div>
        </div>
      </div>
    </div>
  );
};
