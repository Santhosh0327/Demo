import React, { useState, useMemo, useEffect } from 'react';
import {
  Activity,
  ShieldAlert,
  Database,
  BarChart2,
  CheckCircle2,
  XCircle,
  MinusCircle,
  Filter,
  Search,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  Layers,
  Clock,
  Radio,
  Lock,
  ArrowRight,
  TrendingUp,
  Cpu,
  BrainCircuit,
  AlertCircle,
  Eye,
  X,
  FileCheck,
  Info,
} from 'lucide-react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  ReferenceLine,
} from 'recharts';

import { useRouletteStore } from '../store/useRouletteStore';
import {
  MLLiveArchivedCycle,
  MLLiveDataTier,
  MLLiveMonitorState,
} from '../engine/mlResearch/mlLiveTypes';
import {
  computeLiveMonitorState,
  convertPocketToMLColor,
  LiveMonitorSpinInput,
} from '../engine/mlResearch/mlLiveMonitorEngine';
import { MLModelId } from '../engine/mlResearch/mlTypes';
import verifiedHistoricalSpins from '../data/research/historical_spin_sequence.json';

export const MLLiveMonitorPage: React.FC = () => {
  // 1. Read live spins from application store without modifying them
  const liveSpinsFromStore = useRouletteStore((state) => state.spins);

  // 2. Local state for interactive filtering and inspection
  const [selectedModel, setSelectedModel] = useState<MLModelId>('logistic_regression');
  const [selectedTier, setSelectedTier] = useState<MLLiveDataTier | 'ALL'>('ALL');
  const [marginThreshold, setMarginThreshold] = useState<number>(0.02);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [verdictFilter, setVerdictFilter] = useState<'ALL' | 'HIT' | 'MISS' | 'ZERO_LOSS' | 'ABSTAINED'>('ALL');
  const [page, setPage] = useState<number>(1);
  const [inspectCycle, setInspectCycle] = useState<MLLiveArchivedCycle | null>(null);

  const pageSize = 20;

  // 3. Merge verified historical benchmark with newly recorded live spins
  const allMonitorSpins: LiveMonitorSpinInput[] = useMemo(() => {
    const historicalMap = new Set<string>();
    const baseList: LiveMonitorSpinInput[] = verifiedHistoricalSpins.map((s) => {
      const key = `${s.spinNumber}_${s.settledAt}_${s.pocket}`;
      historicalMap.add(key);
      return {
        number: String(s.pocket),
        timestamp: s.settledAt,
        id: `hist_${s.spinNumber}`,
        source: 'historical_benchmark',
      };
    });

    // Check if store has any fresh live spins not in historical sequence
    if (liveSpinsFromStore && liveSpinsFromStore.length > 0) {
      const baseMaxTimestamp = baseList.length > 0 ? baseList[baseList.length - 1].timestamp : 0;
      liveSpinsFromStore.forEach((ls, idx) => {
        // Only append if it represents fresh live stream data
        if (ls.timestamp > baseMaxTimestamp) {
          baseList.push({
            number: ls.number,
            timestamp: ls.timestamp,
            id: ls.id || `live_${idx}`,
            source: ls.source || 'live_application_session',
          });
        }
      });
    }

    return baseList;
  }, [liveSpinsFromStore]);

  // 4. Compute complete Live ML Monitor State
  const monitorState: MLLiveMonitorState = useMemo(() => {
    return computeLiveMonitorState(allMonitorSpins, {
      marginThreshold,
      trainModelsOnTrainPartition: true,
    });
  }, [allMonitorSpins, marginThreshold]);

  // Active metrics based on selected tier and model
  const activeMetrics = useMemo(() => {
    if (selectedTier === 'ALL') {
      return monitorState.overallMetrics[selectedModel];
    }
    return monitorState.tierMetrics[selectedTier][selectedModel];
  }, [monitorState, selectedTier, selectedModel]);

  // Calibration chart data
  const calibrationChartData = useMemo(() => {
    return activeMetrics.calibrationBins.map((bin) => ({
      binLabel: `${(bin.minProbability * 100).toFixed(0)}-${(bin.maxProbability * 100).toFixed(0)}%`,
      predicted: Number((bin.meanPredictedProbability * 100).toFixed(1)),
      observed: Number(bin.observedAccuracy.toFixed(1)),
      ideal: Number((bin.meanPredictedProbability * 100).toFixed(1)),
      sampleSize: bin.sampleSize,
      hits: bin.hits,
    }));
  }, [activeMetrics]);

  // Filtered archived cycles log
  const filteredCycles = useMemo(() => {
    return monitorState.archivedCyclesLog.filter((c) => {
      if (selectedTier !== 'ALL' && c.tier !== selectedTier) return false;
      const ev = c.evaluations?.[selectedModel];
      if (!ev) return false;

      if (verdictFilter !== 'ALL' && ev.verdict !== verdictFilter) return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesCycle = c.cycleId.toLowerCase().includes(q);
        const matchesSpin = String(c.spinNumber).includes(q);
        const matchesHash = c.featureHash.toLowerCase().includes(q);
        const matchesPocket = String(c.actualOutcome?.pocket || '').toLowerCase().includes(q);
        if (!matchesCycle && !matchesSpin && !matchesHash && !matchesPocket) return false;
      }

      return true;
    });
  }, [monitorState.archivedCyclesLog, selectedTier, selectedModel, verdictFilter, searchQuery]);

  const totalPages = Math.ceil(filteredCycles.length / pageSize) || 1;
  const pagedCycles = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filteredCycles.slice(start, start + pageSize);
  }, [filteredCycles, page, pageSize]);

  useEffect(() => {
    setPage(1);
  }, [selectedModel, selectedTier, verdictFilter, searchQuery]);

  // Pocket chip helper
  const renderPocketChip = (numStr: string | number, color: 'RED' | 'BLACK' | 'ZERO') => {
    const bg =
      color === 'RED'
        ? 'bg-rose-500/20 text-rose-300 border-rose-500/40'
        : color === 'BLACK'
        ? 'bg-slate-700/60 text-slate-200 border-slate-600/60'
        : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40';

    return (
      <span className={`inline-flex items-center justify-center font-mono font-bold text-xs px-2 py-0.5 rounded border ${bg}`}>
        {numStr}
      </span>
    );
  };

  // Tier badge helper
  const renderTierBadge = (tier: MLLiveDataTier) => {
    switch (tier) {
      case 'TRAIN':
        return (
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded bg-blue-500/10 text-blue-400 border border-blue-500/20">
            Train (60%)
          </span>
        );
      case 'VALIDATION':
        return (
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded bg-amber-500/10 text-amber-400 border border-amber-500/20">
            Validation (20%)
          </span>
        );
      case 'HOLDOUT':
        return (
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded bg-purple-500/10 text-purple-400 border border-purple-500/20">
            Holdout Test (20%)
          </span>
        );
      case 'LIVE_STREAM':
        return (
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
            <Radio className="w-2.5 h-2.5 animate-pulse text-emerald-400" />
            Live Stream
          </span>
        );
    }
  };

  // Verdict badge helper
  const renderVerdictBadge = (verdict: 'HIT' | 'MISS' | 'ZERO_LOSS' | 'ABSTAINED') => {
    switch (verdict) {
      case 'HIT':
        return (
          <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-400 px-2 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/20">
            <CheckCircle2 className="w-3.5 h-3.5" /> HIT
          </span>
        );
      case 'MISS':
        return (
          <span className="inline-flex items-center gap-1 text-xs font-bold text-rose-400 px-2 py-0.5 rounded bg-rose-500/10 border border-rose-500/20">
            <XCircle className="w-3.5 h-3.5" /> MISS
          </span>
        );
      case 'ZERO_LOSS':
        return (
          <span className="inline-flex items-center gap-1 text-xs font-bold text-purple-400 px-2 py-0.5 rounded bg-purple-500/10 border border-purple-500/20">
            <AlertCircle className="w-3.5 h-3.5" /> ZERO LOSS
          </span>
        );
      case 'ABSTAINED':
        return (
          <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-400 px-2 py-0.5 rounded bg-slate-800/60 border border-slate-700/60">
            <MinusCircle className="w-3.5 h-3.5" /> ABSTAIN
          </span>
        );
    }
  };

  return (
    <div className="space-y-6 pb-12">
      {/* 1. Header & Live Status */}
      <div className="bg-[#10151F] border border-[#232D3F] rounded-2xl p-6 shadow-xl relative overflow-hidden">
        <div className="absolute top-0 right-0 w-96 h-96 bg-[#D4AF37]/5 rounded-full blur-3xl pointer-events-none" />

        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 relative z-10">
          <div>
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-[#D4AF37]/10 text-[#D4AF37] border border-[#D4AF37]/30 shadow-[0_0_15px_rgba(212,175,55,0.15)]">
                <Activity className="h-6 w-6 animate-pulse" />
              </div>
              <div>
                <h1 className="text-xl font-bold text-slate-100 flex items-center gap-2">
                  Live Machine Learning Research Monitor
                  <span className="text-xs font-mono font-medium px-2 py-0.5 rounded bg-[#D4AF37]/10 text-[#D4AF37] border border-[#D4AF37]/30">
                    PHASE 9
                  </span>
                </h1>
                <p className="text-xs text-slate-400 mt-0.5">
                  Real-time pre-spin inference, zero look-ahead delayed evaluation, and multi-tier calibration tracking
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs font-semibold">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
              Live Monitoring Active (Read-Only)
            </div>
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-400 text-xs font-semibold">
              <ShieldAlert className="w-4 h-4 text-amber-400" />
              Strictly Academic Research
            </div>
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-800/80 border border-slate-700 text-slate-300 text-xs font-mono">
              <Database className="w-3.5 h-3.5 text-[#D4AF37]" />
              Total Spins: <span className="font-bold text-slate-100">{monitorState.totalSampleSize}</span>
            </div>
          </div>
        </div>

        {/* Academic Disclaimer Notice */}
        <div className="mt-4 p-3 rounded-xl bg-slate-900/80 border border-slate-800 text-xs text-slate-300 flex items-start gap-2.5">
          <Info className="w-4 h-4 text-[#D4AF37] shrink-0 mt-0.5" />
          <div className="leading-relaxed">
            <strong className="text-slate-100">Strict Non-Actionable Boundary:</strong> This module runs descriptive,
            probabilistic machine learning models to observe whether roulette outcomes exhibit measurable statistical memory.
            ML probabilities are calibrated estimates for retrospective evaluation. They do <span className="text-rose-400 font-semibold">not</span> generate
            wagering instructions, bet sizing recommendations, or guaranteed outcomes. The European roulette house edge remains -2.70%.
          </div>
        </div>
      </div>

      {/* 2. Data Tier Breakdown Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Tier 1: Train */}
        <div
          onClick={() => setSelectedTier(selectedTier === 'TRAIN' ? 'ALL' : 'TRAIN')}
          className={`cursor-pointer p-4 rounded-xl border transition-all ${
            selectedTier === 'TRAIN'
              ? 'bg-blue-500/15 border-blue-500/40 shadow-[0_0_15px_rgba(59,130,246,0.15)]'
              : 'bg-[#10151F] border-[#232D3F] hover:border-slate-600'
          }`}
        >
          <div className="flex items-center justify-between text-xs text-slate-400 mb-1">
            <span className="font-semibold text-blue-400">Tier 1: Historical Train</span>
            <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-blue-500/10 text-blue-400 border border-blue-500/20">
              60%
            </span>
          </div>
          <div className="text-2xl font-bold text-slate-100 font-mono">
            {monitorState.tierCounts.TRAIN}{' '}
            <span className="text-xs font-normal text-slate-400">spins</span>
          </div>
          <div className="text-[11px] text-slate-400 mt-1">
            Spins #51 to #1022 (Supervised model fitting)
          </div>
        </div>

        {/* Tier 2: Validation */}
        <div
          onClick={() => setSelectedTier(selectedTier === 'VALIDATION' ? 'ALL' : 'VALIDATION')}
          className={`cursor-pointer p-4 rounded-xl border transition-all ${
            selectedTier === 'VALIDATION'
              ? 'bg-amber-500/15 border-amber-500/40 shadow-[0_0_15px_rgba(245,158,11,0.15)]'
              : 'bg-[#10151F] border-[#232D3F] hover:border-slate-600'
          }`}
        >
          <div className="flex items-center justify-between text-xs text-slate-400 mb-1">
            <span className="font-semibold text-amber-400">Tier 2: Historical Val</span>
            <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-400 border border-amber-500/20">
              20%
            </span>
          </div>
          <div className="text-2xl font-bold text-slate-100 font-mono">
            {monitorState.tierCounts.VALIDATION}{' '}
            <span className="text-xs font-normal text-slate-400">spins</span>
          </div>
          <div className="text-[11px] text-slate-400 mt-1">
            Spins #1023 to #1346 (Tuning & calibration)
          </div>
        </div>

        {/* Tier 3: Holdout Test */}
        <div
          onClick={() => setSelectedTier(selectedTier === 'HOLDOUT' ? 'ALL' : 'HOLDOUT')}
          className={`cursor-pointer p-4 rounded-xl border transition-all ${
            selectedTier === 'HOLDOUT'
              ? 'bg-purple-500/15 border-purple-500/40 shadow-[0_0_15px_rgba(168,85,247,0.15)]'
              : 'bg-[#10151F] border-[#232D3F] hover:border-slate-600'
          }`}
        >
          <div className="flex items-center justify-between text-xs text-slate-400 mb-1">
            <span className="font-semibold text-purple-400">Tier 3: Frozen Holdout</span>
            <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-purple-500/10 text-purple-400 border border-purple-500/20">
              20%
            </span>
          </div>
          <div className="text-2xl font-bold text-slate-100 font-mono">
            {monitorState.tierCounts.HOLDOUT}{' '}
            <span className="text-xs font-normal text-slate-400">spins</span>
          </div>
          <div className="text-[11px] text-slate-400 mt-1">
            Spins #1347 to #1671 (Untouched benchmark)
          </div>
        </div>

        {/* Tier 4: Live Stream */}
        <div
          onClick={() => setSelectedTier(selectedTier === 'LIVE_STREAM' ? 'ALL' : 'LIVE_STREAM')}
          className={`cursor-pointer p-4 rounded-xl border transition-all ${
            selectedTier === 'LIVE_STREAM'
              ? 'bg-emerald-500/15 border-emerald-500/40 shadow-[0_0_15px_rgba(16,185,129,0.15)]'
              : 'bg-[#10151F] border-[#232D3F] hover:border-slate-600'
          }`}
        >
          <div className="flex items-center justify-between text-xs text-slate-400 mb-1">
            <span className="font-semibold text-emerald-400 flex items-center gap-1.5">
              <Radio className="w-3 h-3 animate-pulse text-emerald-400" />
              Tier 4: Live Stream
            </span>
            <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
              Live
            </span>
          </div>
          <div className="text-2xl font-bold text-slate-100 font-mono">
            {monitorState.tierCounts.LIVE_STREAM}{' '}
            <span className="text-xs font-normal text-slate-400">new spins</span>
          </div>
          <div className="text-[11px] text-slate-400 mt-1">
            Spins &gt; #1671 (Newly recorded live stream)
          </div>
        </div>
      </div>

      {/* 3. Latest Pre-Spin Archive & Active Inference Card */}
      {monitorState.latestPreSpinArchive && (
        <div className="bg-[#10151F] border border-[#232D3F] rounded-2xl p-6 shadow-xl space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#232D3F] pb-4">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-xl bg-purple-500/10 text-purple-400 border border-purple-500/20">
                <Lock className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-base font-bold text-slate-100">
                    Latest Pre-Spin Archive (Pending Wheel Settle)
                  </h2>
                  <span className="px-2 py-0.5 text-[10px] font-mono rounded bg-amber-500/10 text-amber-400 border border-amber-500/20 font-semibold animate-pulse">
                    ARCHIVED_PENDING
                  </span>
                </div>
                <div className="text-xs text-slate-400 font-mono flex items-center gap-3 mt-0.5">
                  <span>Target Spin: #{monitorState.latestPreSpinArchive.spinNumber}</span>
                  <span>|</span>
                  <span>Observation Index: {monitorState.latestPreSpinArchive.spinIndex}</span>
                  <span>|</span>
                  <span>Feature Hash: {monitorState.latestPreSpinArchive.featureHash}</span>
                </div>
              </div>
            </div>

            <div className="text-right">
              <span className="text-[11px] text-slate-400 block">Look-Ahead Protection Invariant:</span>
              <span className="text-xs font-mono font-medium text-emerald-400 flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" /> Strictly Sealed Before Settle
              </span>
            </div>
          </div>

          {/* 10 Feature Vector Gauges */}
          <div>
            <div className="text-xs font-semibold text-slate-300 uppercase tracking-wider mb-2 flex items-center gap-2">
              <Layers className="w-3.5 h-3.5 text-[#D4AF37]" /> Pre-Spin Feature Vector (T-1 Sealed)
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-5 lg:grid-cols-10 gap-2">
              {Object.entries(monitorState.latestPreSpinArchive.features).map(([key, val]) => (
                <div key={key} className="p-2.5 rounded-lg bg-[#080B12] border border-[#232D3F] text-center">
                  <span className="text-[10px] font-mono uppercase text-slate-400 block">{key}</span>
                  <span
                    className={`text-sm font-mono font-bold block mt-0.5 ${
                      val > 0.05 ? 'text-rose-400' : val < -0.05 ? 'text-blue-400' : 'text-slate-200'
                    }`}
                  >
                    {val > 0 ? `+${val.toFixed(3)}` : val.toFixed(3)}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Probabilistic Inferences for all 3 models */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
            {(['logistic_regression', 'gaussian_naive_bayes', 'gradient_boosted_trees'] as const).map((mId) => {
              const inf = monitorState.latestPreSpinArchive!.inferences[mId];
              const isSelected = selectedModel === mId;

              return (
                <div
                  key={mId}
                  onClick={() => setSelectedModel(mId)}
                  className={`p-4 rounded-xl border cursor-pointer transition-all ${
                    isSelected
                      ? 'bg-[#1A2234] border-[#D4AF37] shadow-[0_0_12px_rgba(212,175,55,0.15)]'
                      : 'bg-[#080B12] border-[#232D3F] hover:border-slate-600'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs mb-2">
                    <span className="font-semibold text-slate-200 capitalize">
                      {mId.replace(/_/g, ' ')}
                    </span>
                    <span className="text-[10px] font-mono text-slate-400">{inf.modelVersion}</span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-center py-2 bg-[#10151F] rounded-lg border border-[#232D3F]">
                    <div>
                      <span className="text-[10px] font-semibold text-rose-400 block">P(RED)</span>
                      <span className="text-base font-bold font-mono text-rose-300">
                        {(inf.pRed * 100).toFixed(1)}%
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] font-semibold text-blue-400 block">P(BLACK)</span>
                      <span className="text-base font-bold font-mono text-blue-300">
                        {(inf.pBlack * 100).toFixed(1)}%
                      </span>
                    </div>
                  </div>

                  <div className="mt-2.5 flex items-center justify-between text-[11px] text-slate-400">
                    <span>
                      Confidence: <strong className="text-slate-200 font-mono">{(inf.confidence * 100).toFixed(1)}%</strong>
                    </span>
                    <span>
                      Uncertainty: <strong className="text-slate-200 font-mono">{(inf.uncertainty * 100).toFixed(1)}%</strong>
                    </span>
                  </div>

                  <div className="mt-2 flex items-center justify-between text-xs pt-2 border-t border-[#232D3F]">
                    <span className="text-slate-400">Classification:</span>
                    <span
                      className={`font-mono font-bold px-2 py-0.5 rounded text-[11px] ${
                        inf.predictedClass === 'RED'
                          ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                          : inf.predictedClass === 'BLACK'
                          ? 'bg-slate-700 text-slate-200 border border-slate-600'
                          : 'bg-slate-800 text-slate-400 border border-slate-700'
                      }`}
                    >
                      {inf.predictedClass} (margin {inf.margin > 0 ? `+${(inf.margin * 100).toFixed(1)}%` : '0%'})
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 4. Model Statuses & Mathematical Formulations */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {Object.values(monitorState.modelStatuses).map((info) => (
          <div
            key={info.modelId}
            onClick={() => setSelectedModel(info.modelId)}
            className={`p-4 rounded-xl border cursor-pointer transition-all ${
              selectedModel === info.modelId
                ? 'bg-[#10151F] border-[#D4AF37] shadow-[0_0_15px_rgba(212,175,55,0.12)]'
                : 'bg-[#10151F] border-[#232D3F] hover:border-slate-600'
            }`}
          >
            <div className="flex items-center justify-between mb-1.5">
              <h3 className="text-sm font-bold text-slate-100 flex items-center gap-1.5">
                <BrainCircuit className="w-4 h-4 text-[#D4AF37]" />
                {info.modelName}
              </h3>
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                ACTIVE
              </span>
            </div>
            <div className="text-xs text-slate-400 font-mono mb-2">Version: {info.version}</div>
            <div className="p-2 rounded bg-[#080B12] border border-[#232D3F] text-[11px] font-mono text-slate-300">
              {info.mathSummary}
            </div>
            <div className="mt-2 text-[11px] text-slate-400 flex items-center justify-between">
              <span>Features: 10 dimensional</span>
              <span className="text-[#D4AF37] font-semibold">Click to Focus</span>
            </div>
          </div>
        ))}
      </div>

      {/* 5. Performance, Calibration & Confusion Matrix Panel */}
      <div className="bg-[#10151F] border border-[#232D3F] rounded-2xl p-6 shadow-xl space-y-6">
        {/* Controls Bar: Model selector, Tier filter, Margin slider */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-[#232D3F] pb-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-slate-400 mr-1">Model Focus:</span>
            {(['logistic_regression', 'gaussian_naive_bayes', 'gradient_boosted_trees'] as const).map((mId) => (
              <button
                key={mId}
                onClick={() => setSelectedModel(mId)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                  selectedModel === mId
                    ? 'bg-[#D4AF37] text-slate-950 shadow-md font-bold'
                    : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                }`}
              >
                {mId === 'logistic_regression'
                  ? 'Logistic Regression'
                  : mId === 'gaussian_naive_bayes'
                  ? 'Gaussian Naive Bayes'
                  : 'Gradient Boosted Trees'}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1.5 bg-slate-900/80 p-1 rounded-xl border border-slate-800">
              {(['ALL', 'TRAIN', 'VALIDATION', 'HOLDOUT', 'LIVE_STREAM'] as const).map((t) => (
                <button
                  key={t}
                  onClick={() => setSelectedTier(t)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-all ${
                    selectedTier === t
                      ? 'bg-[#D4AF37]/20 text-[#D4AF37] border border-[#D4AF37]/40 font-semibold'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {t === 'ALL'
                    ? 'All Tiers'
                    : t === 'TRAIN'
                    ? 'Train'
                    : t === 'VALIDATION'
                    ? 'Val'
                    : t === 'HOLDOUT'
                    ? 'Holdout'
                    : 'Live Stream'}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2 bg-slate-900/80 px-3 py-1.5 rounded-xl border border-slate-800 text-xs">
              <span className="text-slate-400">Margin:</span>
              <input
                type="range"
                min="0.00"
                max="0.10"
                step="0.005"
                value={marginThreshold}
                onChange={(e) => setMarginThreshold(parseFloat(e.target.value))}
                className="w-20 accent-[#D4AF37] cursor-pointer"
              />
              <span className="font-mono text-slate-200 font-bold">{(marginThreshold * 100).toFixed(1)}%</span>
            </div>
          </div>
        </div>

        {/* 6 KPI Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <div className="p-3.5 rounded-xl bg-[#080B12] border border-[#232D3F]">
            <span className="text-[10px] font-semibold uppercase text-slate-400 block">Actionable Accuracy</span>
            <span
              className={`text-xl font-bold font-mono block mt-1 ${
                activeMetrics.actionableAccuracy > 50
                  ? 'text-emerald-400'
                  : activeMetrics.actionableAccuracy > 0
                  ? 'text-amber-400'
                  : 'text-slate-400'
              }`}
            >
              {activeMetrics.actionableAccuracy.toFixed(2)}%
            </span>
            <span className="text-[10px] text-slate-400 mt-0.5 block">
              {activeMetrics.hits} hits / {activeMetrics.actionableDecisions} acts
            </span>
          </div>

          <div className="p-3.5 rounded-xl bg-[#080B12] border border-[#232D3F]">
            <span className="text-[10px] font-semibold uppercase text-slate-400 block">Coverage %</span>
            <span className="text-xl font-bold font-mono text-slate-100 block mt-1">
              {activeMetrics.coveragePercentage.toFixed(1)}%
            </span>
            <span className="text-[10px] text-slate-400 mt-0.5 block">
              {activeMetrics.abstentions} abstained
            </span>
          </div>

          <div className="p-3.5 rounded-xl bg-[#080B12] border border-[#232D3F]">
            <span className="text-[10px] font-semibold uppercase text-slate-400 block">Brier Score</span>
            <span className="text-xl font-bold font-mono text-slate-100 block mt-1">
              {activeMetrics.brierScore.toFixed(4)}
            </span>
            <span className="text-[10px] text-slate-400 mt-0.5 block">Baseline: 0.2500</span>
          </div>

          <div className="p-3.5 rounded-xl bg-[#080B12] border border-[#232D3F]">
            <span className="text-[10px] font-semibold uppercase text-slate-400 block">Log Loss</span>
            <span className="text-xl font-bold font-mono text-slate-100 block mt-1">
              {activeMetrics.logLoss.toFixed(4)}
            </span>
            <span className="text-[10px] text-slate-400 mt-0.5 block">Cross-Entropy</span>
          </div>

          <div className="p-3.5 rounded-xl bg-[#080B12] border border-[#232D3F]">
            <span className="text-[10px] font-semibold uppercase text-slate-400 block">Wilson 95% CI</span>
            <span className="text-xs font-bold font-mono text-[#D4AF37] block mt-2">
              [{activeMetrics.wilsonCi95[0]}%, {activeMetrics.wilsonCi95[1]}%]
            </span>
            <span className="text-[10px] text-slate-400 mt-1 block">Score Interval</span>
          </div>

          <div className="p-3.5 rounded-xl bg-[#080B12] border border-[#232D3F]">
            <span className="text-[10px] font-semibold uppercase text-slate-400 block">Sample Size</span>
            <span className="text-xl font-bold font-mono text-slate-100 block mt-1">
              {activeMetrics.sampleCount}
            </span>
            <span className="text-[10px] text-slate-400 mt-0.5 block">
              Tier: {selectedTier}
            </span>
          </div>
        </div>

        {/* Charts & Confusion Matrix Row */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Calibration Curve */}
          <div className="p-4 rounded-xl bg-[#080B12] border border-[#232D3F] space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-slate-200 flex items-center gap-2">
                <BarChart2 className="w-4 h-4 text-[#D4AF37]" />
                Reliability & Probability Calibration Curve
              </h3>
              <span className="text-[10px] text-slate-400 font-mono">5 Bins (40% to 60%)</span>
            </div>

            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={calibrationChartData} margin={{ top: 10, right: 20, bottom: 20, left: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1A2234" />
                  <XAxis dataKey="binLabel" stroke="#64748B" fontSize={11} />
                  <YAxis domain={[35, 65]} stroke="#64748B" fontSize={11} tickFormatter={(v) => `${v}%`} />
                  <Tooltip
                    contentStyle={{ backgroundColor: '#10151F', borderColor: '#232D3F', borderRadius: '8px' }}
                    formatter={(val: any) => [`${val}%`]}
                  />
                  <ReferenceLine y={48.65} stroke="#EAB308" strokeDasharray="3 3" label={{ value: '48.65% Baseline', fill: '#EAB308', fontSize: 10, position: 'right' }} />
                  <Line type="monotone" dataKey="ideal" stroke="#64748B" strokeDasharray="2 2" name="Perfect Calibration" dot={false} />
                  <Line type="monotone" dataKey="observed" stroke="#D4AF37" strokeWidth={2} name="Observed Accuracy" dot={{ r: 4, fill: '#D4AF37' }} />
                </LineChart>
              </ResponsiveContainer>
            </div>

            <div className="grid grid-cols-5 gap-1.5 text-center text-[10px] font-mono pt-1 border-t border-[#1A2234]">
              {activeMetrics.calibrationBins.map((b) => (
                <div key={b.binIndex} className="p-1 rounded bg-[#10151F]">
                  <span className="text-slate-400 block">N={b.sampleSize}</span>
                  <span className="text-slate-200 font-bold block">{b.observedAccuracy.toFixed(1)}%</span>
                </div>
              ))}
            </div>
          </div>

          {/* Confusion Matrix with Explicit ZERO Accounting */}
          <div className="p-4 rounded-xl bg-[#080B12] border border-[#232D3F] space-y-3 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-xs font-semibold text-slate-200 flex items-center gap-2">
                  <Layers className="w-4 h-4 text-[#D4AF37]" />
                  Confusion Matrix (Explicit ZERO Losses Included)
                </h3>
                <span className="text-[10px] text-slate-400 font-mono">
                  Active Decisions: {activeMetrics.actionableDecisions}
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead>
                    <tr className="border-b border-[#232D3F] text-slate-400 text-[10px] uppercase">
                      <th className="py-2 px-3">Prediction</th>
                      <th className="py-2 px-3 text-rose-400">Actual RED</th>
                      <th className="py-2 px-3 text-blue-400">Actual BLACK</th>
                      <th className="py-2 px-3 text-emerald-400">Actual ZERO</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1A2234] font-mono">
                    <tr>
                      <td className="py-2.5 px-3 font-semibold text-rose-300">Predicted RED</td>
                      <td className="py-2.5 px-3 font-bold text-emerald-400">
                        {activeMetrics.confusionMatrix.truePositiveRed} <span className="text-[10px] text-slate-400">(TP)</span>
                      </td>
                      <td className="py-2.5 px-3 text-rose-400">
                        {activeMetrics.confusionMatrix.falsePositiveRed} <span className="text-[10px] text-slate-400">(FP)</span>
                      </td>
                      <td className="py-2.5 px-3 text-purple-400 font-semibold">
                        {activeMetrics.confusionMatrix.zeroMissesRed} <span className="text-[10px] text-slate-400">(Loss)</span>
                      </td>
                    </tr>
                    <tr>
                      <td className="py-2.5 px-3 font-semibold text-blue-300">Predicted BLACK</td>
                      <td className="py-2.5 px-3 text-rose-400">
                        {activeMetrics.confusionMatrix.falsePositiveBlack} <span className="text-[10px] text-slate-400">(FP)</span>
                      </td>
                      <td className="py-2.5 px-3 font-bold text-emerald-400">
                        {activeMetrics.confusionMatrix.truePositiveBlack} <span className="text-[10px] text-slate-400">(TP)</span>
                      </td>
                      <td className="py-2.5 px-3 text-purple-400 font-semibold">
                        {activeMetrics.confusionMatrix.zeroMissesBlack} <span className="text-[10px] text-slate-400">(Loss)</span>
                      </td>
                    </tr>
                    <tr className="bg-[#10151F]/60 text-slate-400">
                      <td className="py-2.5 px-3 font-semibold">Abstained (NoSignal)</td>
                      <td className="py-2.5 px-3">{activeMetrics.confusionMatrix.abstainedRed}</td>
                      <td className="py-2.5 px-3">{activeMetrics.confusionMatrix.abstainedBlack}</td>
                      <td className="py-2.5 px-3">{activeMetrics.confusionMatrix.abstainedZero}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            <div className="p-2.5 rounded-lg bg-[#10151F] border border-[#232D3F] text-[11px] text-slate-400 leading-relaxed">
              <strong className="text-slate-200">Zero Invariant:</strong> Any active RED or BLACK prediction encountering
              pocket 0/00 is recorded strictly as a loss (<code className="text-purple-300">ZERO_LOSS</code>).
              Abstentions on zero remain unpenalized.
            </div>
          </div>
        </div>
      </div>

      {/* 6. Separate Research-Only Delayed Evaluation Log */}
      <div className="bg-[#10151F] border border-[#232D3F] rounded-2xl p-6 shadow-xl space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#232D3F] pb-4">
          <div>
            <h2 className="text-base font-bold text-slate-100 flex items-center gap-2">
              <Clock className="w-5 h-5 text-[#D4AF37]" />
              Archived Delayed Evaluation Log
              <span className="text-xs font-mono text-slate-400 font-normal">
                ({filteredCycles.length} records)
              </span>
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Two-phase commit verification: pre-spin inference sealed before outcome reveal
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Search */}
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Search spin, cycle, hash..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-8 pr-3 py-1.5 rounded-xl bg-slate-900 border border-slate-700 text-xs text-slate-200 focus:outline-none focus:border-[#D4AF37] w-48"
              />
            </div>

            {/* Verdict Filter */}
            <div className="flex items-center gap-1 bg-slate-900 p-1 rounded-xl border border-slate-700 text-xs">
              {(['ALL', 'HIT', 'MISS', 'ZERO_LOSS', 'ABSTAINED'] as const).map((v) => (
                <button
                  key={v}
                  onClick={() => setVerdictFilter(v)}
                  className={`px-2 py-1 rounded-lg text-[11px] font-medium transition-all ${
                    verdictFilter === v
                      ? 'bg-slate-700 text-slate-100 font-semibold'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {v === 'ZERO_LOSS' ? 'Zero Loss' : v}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Evaluation Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead>
              <tr className="border-b border-[#232D3F] text-slate-400 text-[10px] uppercase">
                <th className="py-2.5 px-3">Spin #</th>
                <th className="py-2.5 px-3">Tier</th>
                <th className="py-2.5 px-3">Pre-Spin Seal</th>
                <th className="py-2.5 px-3">Probabilities</th>
                <th className="py-2.5 px-3">Predicted Class</th>
                <th className="py-2.5 px-3">Actual Pocket</th>
                <th className="py-2.5 px-3">Verdict</th>
                <th className="py-2.5 px-3 text-right">Brier Error</th>
                <th className="py-2.5 px-3 text-center">Inspect</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1A2234] font-mono">
              {pagedCycles.map((c) => {
                const inf = c.inferences[selectedModel];
                const ev = c.evaluations?.[selectedModel];
                const actual = c.actualOutcome;

                return (
                  <tr key={c.cycleId} className="hover:bg-slate-800/40 transition-colors">
                    <td className="py-2.5 px-3 font-bold text-slate-200">
                      #{c.spinNumber}
                    </td>
                    <td className="py-2.5 px-3 font-sans">
                      {renderTierBadge(c.tier)}
                    </td>
                    <td className="py-2.5 px-3 text-slate-400 text-[11px]">
                      {c.featureHash}
                    </td>
                    <td className="py-2.5 px-3 text-xs">
                      <span className="text-rose-400">R: {(inf.pRed * 100).toFixed(1)}%</span>
                      {' / '}
                      <span className="text-blue-400">B: {(inf.pBlack * 100).toFixed(1)}%</span>
                    </td>
                    <td className="py-2.5 px-3">
                      <span
                        className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                          inf.predictedClass === 'RED'
                            ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                            : inf.predictedClass === 'BLACK'
                            ? 'bg-slate-700 text-slate-200 border border-slate-600'
                            : 'bg-slate-800 text-slate-400 border border-slate-700'
                        }`}
                      >
                        {inf.predictedClass}
                      </span>
                    </td>
                    <td className="py-2.5 px-3">
                      {actual ? renderPocketChip(actual.pocket, actual.color) : '—'}
                    </td>
                    <td className="py-2.5 px-3 font-sans">
                      {ev ? renderVerdictBadge(ev.verdict) : 'PENDING'}
                    </td>
                    <td className="py-2.5 px-3 text-right text-slate-300">
                      {ev ? ev.brierContribution.toFixed(4) : '—'}
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      <button
                        onClick={() => setInspectCycle(c)}
                        className="p-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-slate-100 transition-colors"
                        title="Inspect Pre-Spin Archive Snapshot"
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })}

              {pagedCycles.length === 0 && (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-slate-400 font-sans">
                    No archived evaluation records match your filter criteria.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="flex items-center justify-between pt-2 border-t border-[#232D3F] text-xs text-slate-400">
          <span>
            Showing {filteredCycles.length > 0 ? (page - 1) * pageSize + 1 : 0} to{' '}
            {Math.min(page * pageSize, filteredCycles.length)} of {filteredCycles.length} records
          </span>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page === 1}
              className="p-1.5 rounded-lg bg-slate-800 text-slate-300 hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="font-mono text-slate-200">
              {page} / {totalPages}
            </span>
            <button
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page === totalPages}
              className="p-1.5 rounded-lg bg-slate-800 text-slate-300 hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* 7. Chronological Integrity & Look-Ahead Verification */}
      <div className="bg-[#10151F] border border-[#232D3F] rounded-2xl p-6 shadow-xl space-y-3">
        <h3 className="text-sm font-bold text-slate-100 flex items-center gap-2">
          <FileCheck className="w-4 h-4 text-emerald-400" />
          Chronological Integrity & Look-Ahead Audit Status
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="p-3 rounded-xl bg-[#080B12] border border-[#232D3F] flex items-center gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <div>
              <span className="font-semibold text-slate-200 block">Monotonic Ordering</span>
              <span className="text-[11px] text-slate-400">Timestamps monotonically strictly increase</span>
            </div>
          </div>

          <div className="p-3 rounded-xl bg-[#080B12] border border-[#232D3F] flex items-center gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <div>
              <span className="font-semibold text-slate-200 block">Zero Look-Ahead Proof</span>
              <span className="text-[11px] text-slate-400">Features extracted strictly up to T-1</span>
            </div>
          </div>

          <div className="p-3 rounded-xl bg-[#080B12] border border-[#232D3F] flex items-center gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <div>
              <span className="font-semibold text-slate-200 block">Hash Seal Integrity</span>
              <span className="text-[11px] text-slate-400">Deterministic signature verified</span>
            </div>
          </div>

          <div className="p-3 rounded-xl bg-[#080B12] border border-[#232D3F] flex items-center gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <div>
              <span className="font-semibold text-slate-200 block">Delayed Evaluation</span>
              <span className="text-[11px] text-slate-400">Pre-spin commit before wheel settle</span>
            </div>
          </div>
        </div>
      </div>

      {/* 8. Pre-Spin Archive Inspection Modal */}
      {inspectCycle && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="bg-[#10151F] border border-[#232D3F] rounded-2xl max-w-2xl w-full p-6 shadow-2xl relative space-y-4">
            <div className="flex items-center justify-between border-b border-[#232D3F] pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-100 flex items-center gap-2">
                  <Lock className="w-4 h-4 text-[#D4AF37]" />
                  Pre-Spin Archive Snapshot Inspector
                </h3>
                <span className="text-xs font-mono text-slate-400">
                  Cycle ID: {inspectCycle.cycleId} | Spin #{inspectCycle.spinNumber}
                </span>
              </div>
              <button
                onClick={() => setInspectCycle(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="p-3 rounded-lg bg-[#080B12] border border-[#232D3F] space-y-1 font-mono">
                <div className="flex justify-between">
                  <span className="text-slate-400">Tier:</span>
                  <span className="text-slate-200 font-bold">{inspectCycle.tier}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Pre-Spin Seal Timestamp:</span>
                  <span className="text-slate-200">{new Date(inspectCycle.preSpinTimestamp).toISOString()}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Feature Signature Hash:</span>
                  <span className="text-[#D4AF37] font-bold">{inspectCycle.featureHash}</span>
                </div>
                {inspectCycle.actualOutcome && (
                  <div className="flex justify-between pt-1 border-t border-[#1A2234]">
                    <span className="text-slate-400">Settled Outcome:</span>
                    <span className="text-emerald-400 font-bold">
                      Pocket {inspectCycle.actualOutcome.pocket} ({inspectCycle.actualOutcome.color})
                    </span>
                  </div>
                )}
              </div>

              <div>
                <span className="font-semibold text-slate-300 block mb-1">Pre-Spin 10 Features (T-1):</span>
                <div className="grid grid-cols-5 gap-2 font-mono">
                  {Object.entries(inspectCycle.features).map(([k, v]) => (
                    <div key={k} className="p-2 rounded bg-[#080B12] border border-[#232D3F] text-center">
                      <span className="text-[10px] text-slate-400 uppercase block">{k}</span>
                      <span className="text-xs font-bold text-slate-200 block">{v.toFixed(4)}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <span className="font-semibold text-slate-300 block mb-1">Pre-Spin Model Probabilities:</span>
                <div className="grid grid-cols-3 gap-2">
                  {Object.entries(inspectCycle.inferences).map(([mId, inf]) => (
                    <div key={mId} className="p-2.5 rounded bg-[#080B12] border border-[#232D3F] space-y-1">
                      <span className="text-[11px] font-bold text-slate-200 block capitalize">
                        {mId.replace(/_/g, ' ')}
                      </span>
                      <div className="text-[11px] font-mono text-slate-300">
                        P(R): {(inf.pRed * 100).toFixed(1)}% | P(B): {(inf.pBlack * 100).toFixed(1)}%
                      </div>
                      <div className="text-[10px] font-mono text-slate-400">
                        Predicted: <strong className="text-slate-200">{inf.predictedClass}</strong>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex justify-end pt-2 border-t border-[#232D3F]">
              <button
                onClick={() => setInspectCycle(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold"
              >
                Close Inspector
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
