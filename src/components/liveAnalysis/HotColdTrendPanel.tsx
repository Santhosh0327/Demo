import React, { useState } from 'react';
import { useRouletteStore } from '../../store/useRouletteStore';
import {
  HotColdPocketStat,
  TrendClassification,
  calculateHotColdTrendStats,
} from '../../utils/candidateEngineLab';
import { SpinChip } from '../common/SpinChip';
import { Flame, Snowflake, TrendingUp, TrendingDown, Minus, Info, Sliders, ChevronDown, ChevronUp } from 'lucide-react';

type TabFilter = 'all' | TrendClassification;

function statusBadge(status: TrendClassification) {
  switch (status) {
    case 'HOT':
      return {
        label: '🔥 Hot',
        bg: 'bg-rose-500/10 text-rose-400 border-rose-500/30',
        icon: Flame,
      };
    case 'WARMING':
      return {
        label: '↗ Warming',
        bg: 'bg-amber-500/10 text-amber-400 border-amber-500/30',
        icon: TrendingUp,
      };
    case 'COOLING':
      return {
        label: '↘ Cooling',
        bg: 'bg-sky-500/10 text-sky-400 border-sky-500/30',
        icon: TrendingDown,
      };
    case 'COLD':
      return {
        label: '❄ Cold',
        bg: 'bg-indigo-500/10 text-indigo-400 border-indigo-500/30',
        icon: Snowflake,
      };
    case 'NEUTRAL':
    default:
      return {
        label: '— Neutral',
        bg: 'bg-slate-800/50 text-slate-400 border-slate-700/50',
        icon: Minus,
      };
  }
}

export const HotColdTrendPanel: React.FC = () => {
  const { spins, wheelType } = useRouletteStore();

  const [activeTab, setActiveTab] = useState<TabFilter>('all');
  const [activeWindow, setActiveWindow] = useState<'10' | '20' | '50'>('20');
  const [expandedPocket, setExpandedPocket] = useState<string | null>(null);

  const spinNumbers = spins.map((s) => s.number);
  const totalSpins = spinNumbers.length;

  if (totalSpins < 10) {
    return (
      <div className="rounded-2xl border border-amber-500/20 bg-[#161D29] p-6 text-center space-y-2 shadow-xl">
        <Flame className="h-6 w-6 text-[#D4AF37] mx-auto opacity-70" />
        <h3 className="text-sm font-bold text-slate-200">Hot / Cold Trend Analysis</h3>
        <p className="text-xs text-slate-400 max-w-md mx-auto">
          Minimum 10 confirmed spins required for trend classification (Currently {totalSpins}/10 logged).
        </p>
      </div>
    );
  }

  const statsMap = calculateHotColdTrendStats(spinNumbers, wheelType);
  const allStats = Object.values(statsMap);

  const sortedStats = [...allStats].sort((a, b) => {
    if (activeWindow === '10') return b.count10 - a.count10 || a.currentGap - b.currentGap;
    if (activeWindow === '50') return b.count50 - a.count50 || a.currentGap - b.currentGap;
    return b.count20 - a.count20 || a.currentGap - b.currentGap;
  });

  const filteredStats = sortedStats.filter((item) => {
    if (activeTab === 'all') return true;
    return item.status === activeTab;
  });

  const counts: Record<TrendClassification, number> = {
    HOT: allStats.filter((s) => s.status === 'HOT').length,
    WARMING: allStats.filter((s) => s.status === 'WARMING').length,
    NEUTRAL: allStats.filter((s) => s.status === 'NEUTRAL').length,
    COOLING: allStats.filter((s) => s.status === 'COOLING').length,
    COLD: allStats.filter((s) => s.status === 'COLD').length,
  };

  const tabs: { id: TabFilter; label: string; count?: number }[] = [
    { id: 'all', label: 'All Pockets', count: allStats.length },
    { id: 'HOT', label: '🔥 Hot', count: counts.HOT },
    { id: 'WARMING', label: '↗ Warming', count: counts.WARMING },
    { id: 'NEUTRAL', label: '— Neutral', count: counts.NEUTRAL },
    { id: 'COOLING', label: '↘ Cooling', count: counts.COOLING },
    { id: 'COLD', label: '❄ Cold', count: counts.COLD },
  ];

  return (
    <div className="rounded-2xl border border-[#232D3F] bg-[#161D29] p-6 shadow-xl space-y-5">

      {/* ── HEADER ─────────────────────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#232D3F] pb-4">
        <div>
          <h2 className="text-lg font-black text-slate-100 flex items-center gap-2">
            <Flame className="h-5 w-5 text-rose-500" /> Hot / Cold Trend Analysis
            <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-rose-500/10 text-rose-400 border border-rose-500/30">
              Descriptive Trend
            </span>
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Multi-window rate acceleration comparing Last 10, Last 20 & Last 50 observation windows
          </p>
        </div>

        {/* Window Selector */}
        <div className="flex items-center bg-[#080B12] p-1 rounded-xl border border-[#232D3F] text-xs font-bold">
          <button
            onClick={() => setActiveWindow('10')}
            className={`px-3 py-1.5 rounded-lg transition-all ${
              activeWindow === '10' ? 'bg-[#161D29] text-[#D4AF37] border border-[#D4AF37]/30' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Last 10
          </button>
          <button
            onClick={() => setActiveWindow('20')}
            className={`px-3 py-1.5 rounded-lg transition-all ${
              activeWindow === '20' ? 'bg-[#161D29] text-[#D4AF37] border border-[#D4AF37]/30' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Last 20
          </button>
          <button
            onClick={() => setActiveWindow('50')}
            className={`px-3 py-1.5 rounded-lg transition-all ${
              activeWindow === '50' ? 'bg-[#161D29] text-[#D4AF37] border border-[#D4AF37]/30' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Last 50
          </button>
        </div>
      </div>

      {/* ── TAB FILTER BAR ─────────────────────────────────────────────────── */}
      <div className="flex flex-wrap gap-1.5 bg-[#080B12] p-1.5 rounded-xl border border-[#232D3F]">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
              activeTab === tab.id
                ? 'bg-[#161D29] text-[#D4AF37] border border-[#D4AF37]/30 shadow-md'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/40'
            }`}
          >
            <span>{tab.label}</span>
            {tab.count !== undefined && (
              <span className="text-[10px] opacity-75 font-mono">({tab.count})</span>
            )}
          </button>
        ))}
      </div>

      {/* ── GRID OF POCKET TREND CARDS ─────────────────────────────────────── */}
      {filteredStats.length === 0 ? (
        <div className="py-8 text-center text-xs text-slate-400 bg-[#080B12] rounded-xl border border-[#232D3F]">
          No pockets classified under {activeTab} in the current observation window.
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3">
          {filteredStats.map((item) => {
            const badge = statusBadge(item.status);
            const isExpanded = expandedPocket === item.number;
            const currentHits = activeWindow === '10' ? item.count10 : activeWindow === '50' ? item.count50 : item.count20;

            return (
              <div
                key={item.number}
                className="flex flex-col items-center bg-[#080B12] p-3 rounded-xl border border-[#232D3F] space-y-2 hover:border-[#D4AF37]/40 transition-all"
              >
                <SpinChip number={item.number} size="md" />

                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${badge.bg}`}>
                  {badge.label}
                </span>

                <div className="text-[11px] font-mono text-slate-300">
                  <span className="font-bold text-amber-400">{currentHits}</span> hits{' '}
                  <span className="text-slate-500">({(item.rate20 * 100).toFixed(0)}%)</span>
                </div>

                <div className="text-[10px] text-slate-400 font-mono">
                  Gap: <span className="text-slate-200 font-bold">{item.currentGap}</span> spins
                </div>

                {/* Toggle details */}
                <button
                  onClick={() => setExpandedPocket(isExpanded ? null : item.number)}
                  className="text-[10px] font-bold text-[#D4AF37] hover:underline flex items-center gap-0.5 pt-1"
                >
                  <span>{isExpanded ? 'Hide' : 'Details'}</span>
                  {isExpanded ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                </button>

                {/* Expanded Details Modal/Card */}
                {isExpanded && (
                  <div className="w-full text-[10px] space-y-1 bg-[#161D29] p-2 rounded-lg border border-[#232D3F] text-slate-300 font-mono text-left mt-1">
                    <div>L10: <span className="text-amber-400 font-bold">{item.count10}</span> ({(item.rate10 * 100).toFixed(0)}%)</div>
                    <div>L20: <span className="text-amber-400 font-bold">{item.count20}</span> ({(item.rate20 * 100).toFixed(0)}%)</div>
                    <div>L50: <span className="text-amber-400 font-bold">{item.count50}</span> ({(item.rate50 * 100).toFixed(0)}%)</div>
                    <div>Accel: <span className={item.acceleration >= 0 ? 'text-emerald-400' : 'text-rose-400'}>{(item.acceleration * 100).toFixed(1)}%</span></div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* ── FOOTER DISCLAIMER ─────────────────────────────────────────────── */}
      <div className="bg-[#080B12] p-3 rounded-xl border border-[#232D3F] flex items-center gap-2 text-xs text-slate-400">
        <Info className="h-4 w-4 text-[#D4AF37] shrink-0" />
        <span>
          <strong className="text-slate-200">Descriptive Historical Trend:</strong> Hot / Cold classifications summarize past appearance rates. Under standard fair-wheel physics, cold numbers are <strong className="text-amber-400">NOT "due"</strong> to appear on subsequent independent spins.
        </span>
      </div>

    </div>
  );
};
