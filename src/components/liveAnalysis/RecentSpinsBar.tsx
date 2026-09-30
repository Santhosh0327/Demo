import React, { useState } from 'react';
import { useRouletteStore } from '../../store/useRouletteStore';
import { SpinChip } from '../common/SpinChip';
import { Check, Edit2, History, Trash2, ChevronDown, ChevronUp, X } from 'lucide-react';
import { getPocketColor } from '../../utils/rouletteRules';

export const RecentSpinsBar: React.FC = () => {
  const { spins, wheelType, updateSpin, deleteSpin } = useRouletteStore();
  const [isExpanded, setIsExpanded] = useState<boolean>(false);
  const [editingSpinId, setEditingSpinId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState<string>('');

  const totalCount = spins.length;
  // All spins newest first for the expanded view
  const reversedSpins = [...spins].reverse();
  const latestSpin = spins.length > 0 ? spins[spins.length - 1] : null;

  const handleStartEdit = (spinId: string, num: string) => {
    setEditingSpinId(spinId);
    setEditValue(num);
  };

  const handleSaveEdit = (spinId: string) => {
    if (editValue.trim() !== '') {
      updateSpin(spinId, editValue.trim());
    }
    setEditingSpinId(null);
  };

  const handleCancelEdit = () => {
    setEditingSpinId(null);
  };

  return (
    <div className="rounded-2xl border border-[#232D3F] bg-[#10151F] shadow-xl overflow-hidden transition-all duration-200">
      {/* ── COMPACT HEADER ROW (ALWAYS VISIBLE) ─────────────────────────────── */}
      <div className="flex items-center justify-between gap-3 p-4 bg-[#10151F]">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#D4AF37]/10 text-[#D4AF37] border border-[#D4AF37]/30">
            <History className="h-4 w-4" />
          </div>

          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-100 whitespace-nowrap">
                Recent Entry History & Corrections
              </h3>
              <span className="rounded-full bg-[#D4AF37]/15 border border-[#D4AF37]/30 px-2.5 py-0.5 text-[11px] font-black text-[#D4AF37] whitespace-nowrap">
                {totalCount} {totalCount === 1 ? 'entry' : 'entries'}
              </span>
            </div>
            <p className="text-[11px] text-slate-400 truncate">
              {totalCount === 0
                ? 'No confirmed spins recorded yet'
                : `${totalCount} recorded ${totalCount === 1 ? 'spin' : 'spins'} in session history`}
            </p>
          </div>
        </div>

        {/* Center/Right: Optional Latest Result Preview & Expand Toggle */}
        <div className="flex items-center gap-3 shrink-0">
          {/* Latest Result Chip Preview (when collapsed or expanded and spins exist) */}
          {latestSpin && (
            <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-[#0D1219] border border-[#232D3F]">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Latest:</span>
              <SpinChip number={latestSpin.number} size="sm" />
            </div>
          )}

          {/* View / Hide History Toggle Button */}
          <button
            onClick={() => setIsExpanded(!isExpanded)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#161D29] border border-[#232D3F] hover:border-[#D4AF37]/50 text-xs font-bold text-[#D4AF37] hover:text-[#f3e5ab] transition-all shadow-sm cursor-pointer"
            aria-expanded={isExpanded}
            id="recent-history-toggle"
          >
            <span>{isExpanded ? 'Hide History' : 'View History'}</span>
            {isExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* ── EXPANDED HISTORY SECTION ────────────────────────────────────────── */}
      {isExpanded && (
        <div className="border-t border-[#232D3F] bg-[#0D1219] p-4 space-y-4">
          {totalCount === 0 ? (
            <div className="rounded-xl border border-dashed border-[#232D3F] bg-[#10151F] p-5 text-center">
              <History className="mx-auto h-6 w-6 text-slate-500 mb-1" />
              <p className="text-xs font-semibold text-slate-400">No Confirmed Spins Recorded Yet</p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Add results using the Manual Keypad above to begin recording history.
              </p>
            </div>
          ) : (
            <>
              {/* Top Quick Bar: Recent Spin Chips (Horizontal View) */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px] text-slate-400 font-semibold px-0.5">
                  <span>Quick Recent Spin Chips (Last 20)</span>
                  <span>Click edit icon below to correct entries</span>
                </div>
                <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-thin scrollbar-thumb-slate-700 scrollbar-track-transparent">
                  {reversedSpins.slice(0, 20).map((spin, idx) => (
                    <div
                      key={`chip-${spin.id}`}
                      className={`flex-shrink-0 flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border ${
                        idx === 0
                          ? 'bg-[#1a2235] border-[#D4AF37]/60 shadow-lg shadow-[#D4AF37]/5'
                          : 'bg-[#10151F] border-[#232D3F]'
                      }`}
                    >
                      <SpinChip number={spin.number} size="sm" />
                      <span className="text-[10px] font-mono text-slate-400">#{totalCount - idx}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Bounded Scrollable Detailed Spin Records Table */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs font-extrabold uppercase tracking-wider text-slate-300">
                  <span>Complete Recorded Spin Log</span>
                  <span className="text-[10px] font-normal text-slate-400 lowercase">
                    (internal scroll max height: 420px)
                  </span>
                </div>

                <div className="max-h-[420px] overflow-y-auto space-y-2 pr-1 scrollbar-thin scrollbar-thumb-slate-700 scrollbar-track-transparent">
                  {reversedSpins.map((spin, idx) => {
                    const spinIndexNumber = totalCount - idx;
                    const color = getPocketColor(spin.number);

                    return (
                      <div
                        key={spin.id}
                        className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-2.5 rounded-xl bg-[#10151F] border border-[#232D3F] hover:border-slate-700 transition-all"
                      >
                        {/* Left: Sequence number + Spin Chip + Color & Source badges */}
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="text-xs font-mono font-bold text-slate-500 w-10 shrink-0">
                            #{spinIndexNumber}
                          </span>

                          <SpinChip number={spin.number} size="md" />

                          <div className="flex flex-col min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-xs font-bold text-slate-200">
                                Spin Number {spin.number}
                              </span>
                              <span
                                className={`text-[10px] font-bold px-2 py-0.5 rounded-md border capitalize ${
                                  color === 'red'
                                    ? 'bg-rose-950/60 text-rose-300 border-rose-800/40'
                                    : color === 'black'
                                    ? 'bg-slate-900 text-slate-300 border-slate-700'
                                    : 'bg-emerald-950/60 text-emerald-300 border-emerald-800/40'
                                }`}
                              >
                                {color}
                              </span>
                              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-slate-800/80 text-slate-400 border border-slate-700/60 capitalize">
                                {spin.source ? spin.source.replace('_', ' ') : 'Manual'}
                              </span>
                            </div>
                            <span className="text-[10px] text-slate-500 font-mono mt-0.5">
                              {new Date(spin.timestamp).toLocaleString([], {
                                hour: '2-digit',
                                minute: '2-digit',
                                second: '2-digit',
                              })}
                            </span>
                          </div>
                        </div>

                        {/* Right: Inline Edit Controls or Edit/Delete Buttons */}
                        <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
                          {editingSpinId === spin.id ? (
                            <div className="flex items-center gap-1.5 bg-[#080B12] p-1 rounded-xl border border-[#D4AF37]">
                              <input
                                type="text"
                                value={editValue}
                                onChange={(e) => setEditValue(e.target.value)}
                                onKeyDown={(e) => e.key === 'Enter' && handleSaveEdit(spin.id)}
                                className="w-12 rounded bg-[#10151F] border border-slate-700 text-xs font-bold text-center text-slate-100 py-1"
                                placeholder="Num"
                                autoFocus
                              />
                              <button
                                onClick={() => handleSaveEdit(spin.id)}
                                className="p-1.5 rounded-lg bg-emerald-600 text-white hover:bg-emerald-500 transition-colors"
                                title="Save edit"
                              >
                                <Check className="h-3.5 w-3.5" />
                              </button>
                              <button
                                onClick={handleCancelEdit}
                                className="p-1.5 rounded-lg bg-slate-800 text-slate-400 hover:text-slate-200 transition-colors"
                                title="Cancel edit"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          ) : (
                            <div className="flex items-center gap-1">
                              <button
                                onClick={() => handleStartEdit(spin.id, spin.number)}
                                className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#161D29] border border-[#232D3F] hover:border-amber-500/40 text-[11px] font-bold text-slate-300 hover:text-amber-300 transition-all"
                                title="Correct this spin entry"
                              >
                                <Edit2 className="h-3 w-3 text-amber-400" />
                                <span>Edit</span>
                              </button>
                              <button
                                onClick={() => deleteSpin(spin.id)}
                                className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-950/30 border border-rose-900/40 hover:border-rose-600/60 text-[11px] font-bold text-rose-300 hover:text-rose-200 transition-all"
                                title="Delete this spin from history"
                              >
                                <Trash2 className="h-3 w-3 text-rose-400" />
                                <span>Delete</span>
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Legend & Help Footer */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-500 border-t border-[#232D3F] pt-2">
                <span>• Confirmed spin modifications automatically update all 13 analytical prediction methods</span>
                <span>• Bounded internal scroll prevents main page distortion</span>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
};

