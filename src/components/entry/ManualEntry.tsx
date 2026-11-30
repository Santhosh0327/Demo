import React, { useState } from 'react';
import { useRouletteStore } from '../../store/useRouletteStore';
import { getPocketColor } from '../../utils/rouletteRules';
import { RotateCcw, CheckCircle2 } from 'lucide-react';

export const ManualEntry: React.FC = () => {
  const { wheelType, addSpin, spins, undoLastSpin } = useRouletteStore();
  const [activePressed, setActivePressed] = useState<string | null>(null);

  const numbers = Array.from({ length: 36 }, (_, i) => (i + 1).toString());

  const handleKeyPress = (numStr: string) => {
    // Immediate 0ms visual feedback
    setActivePressed(numStr);
    setTimeout(() => {
      setActivePressed((curr) => (curr === numStr ? null : curr));
    }, 300);

    // Dispatch addition immediately
    addSpin(numStr, 'manual');
  };

  return (
    <div className="space-y-6">
      {/* Keypad section */}
      <div className="rounded-2xl border border-[#232D3F] bg-[#161D29] p-6 shadow-xl space-y-5">
        <div className="flex items-center justify-between border-b border-[#232D3F] pb-4 flex-wrap gap-2">
          <div>
            <div className="flex items-center gap-2.5">
              <h3 className="text-base font-bold text-slate-100">Manual Quick Keypad</h3>
              {activePressed && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 border border-emerald-500/40 px-2.5 py-0.5 text-xs font-black text-emerald-300 animate-in fade-in zoom-in-95 duration-100">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                  Recorded {activePressed}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-400">
              Tap or click to record spins chronologically ({wheelType} Roulette)
            </p>
          </div>
          <button
            onClick={undoLastSpin}
            disabled={spins.length === 0}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 text-xs font-semibold text-amber-400 border border-slate-700 hover:bg-slate-700 disabled:opacity-40 transition-all cursor-pointer"
          >
            <RotateCcw className="h-4 w-4" /> Quick Undo
          </button>
        </div>

        {/* Zero buttons */}
        <div className="flex justify-center gap-3">
          <button
            onClick={() => handleKeyPress('0')}
            className={`flex h-12 w-24 items-center justify-center rounded-xl bg-emerald-700 text-lg font-black text-white shadow-lg border border-emerald-500 hover:bg-emerald-600 active:scale-90 active:brightness-125 transition-all select-none cursor-pointer ${
              activePressed === '0' ? 'ring-4 ring-[#D4AF37] scale-90 brightness-125 shadow-amber-500/50' : ''
            }`}
          >
            0
          </button>
          {wheelType === 'American' && (
            <button
              onClick={() => handleKeyPress('00')}
              className={`flex h-12 w-24 items-center justify-center rounded-xl bg-emerald-700 text-lg font-black text-white shadow-lg border border-emerald-500 hover:bg-emerald-600 active:scale-90 active:brightness-125 transition-all select-none cursor-pointer ${
                activePressed === '00' ? 'ring-4 ring-[#D4AF37] scale-90 brightness-125 shadow-amber-500/50' : ''
              }`}
            >
              00
            </button>
          )}
        </div>

        {/* 1-36 Numbers Grid */}
        <div className="grid grid-cols-6 sm:grid-cols-9 md:grid-cols-12 gap-2.5 pt-2">
          {numbers.map((numStr) => {
            const color = getPocketColor(numStr);
            let btnClass = 'bg-red-700 border-red-500 text-white hover:bg-red-600';
            if (color === 'black') {
              btnClass = 'bg-slate-900 border-slate-700 text-slate-100 hover:bg-slate-800';
            }

            const isCurrentPressed = activePressed === numStr;

            return (
              <button
                key={numStr}
                onClick={() => handleKeyPress(numStr)}
                className={`flex h-12 flex-col items-center justify-center rounded-xl font-black text-base shadow-md border active:scale-90 active:brightness-125 transition-all select-none cursor-pointer ${btnClass} ${
                  isCurrentPressed ? 'ring-4 ring-[#D4AF37] scale-90 brightness-125 shadow-amber-500/50' : ''
                }`}
              >
                {numStr}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
