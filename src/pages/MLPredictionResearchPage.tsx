import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  BrainCircuit,
  ShieldAlert,
  Play,
  Pause,
  RotateCcw,
  SkipForward,
  Sliders,
  Database,
  BarChart2,
  TrendingUp,
  Activity,
  Layers,
  Award,
  CheckCircle2,
  XCircle,
  MinusCircle,
  Filter,
  Info,
  Calendar,
  Search,
  ChevronLeft,
  ChevronRight,
  Sparkles,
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
  BarChart,
  Bar,
} from 'recharts';

import {
  MLModelId,
  MLPartition,
  MLPredictionRecord,
  HistoricalSpinObservation,
  MLModelBenchmarkSummary,
} from '../engine/mlResearch/mlTypes';
import { runMLHistoricalReplay, RAW_EUROPEAN_CHANCE_BASELINE } from '../engine/mlResearch/mlHistoricalReplayEngine';
import verifiedSpinSequence from '../data/research/historical_spin_sequence.json';

export const MLPredictionResearchPage: React.FC = () => {
  // Model & Simulation State
  const [selectedModel, setSelectedModel] = useState<MLModelId>('logistic_regression');
  const [marginThreshold, setMarginThreshold] = useState<number>(0.02);
  const [partitionFilter, setPartitionFilter] = useState<'all' | MLPartition>('all');
  const [resultFilter, setResultFilter] = useState<'all' | 'hit' | 'miss' | 'abstain'>('all');
  const [searchIndex, setSearchIndex] = useState<string>('');

  // Replay Step-by-Step State
  const [isReplaying, setIsReplaying] = useState<boolean>(false);
  const [replaySpeedMs, setReplaySpeedMs] = useState<number>(200);
  const [currentStepIndex, setCurrentStepIndex] = useState<number | null>(null);
  const replayIntervalRef = useRef<NodeJS.Timeout | null>(null);

  // Pagination
  const [currentPage, setCurrentPage] = useState<number>(1);
  const rowsPerPage = 25;

  // Selected Observation for Feature Modal
  const [inspectRecord, setInspectRecord] = useState<MLPredictionRecord | null>(null);

  // 1. Run Complete Simulation using real mathematical ML engine
  const simulationResult = useMemo(() => {
    const obsList = verifiedSpinSequence as HistoricalSpinObservation[];
    return runMLHistoricalReplay(obsList, selectedModel, {
      marginThreshold,
      trainModels: true,
    });
  }, [selectedModel, marginThreshold]);

  const { predictions, summary } = simulationResult;

  // Replay slice
  const activePredictions = useMemo(() => {
    if (currentStepIndex === null) return predictions;
    return predictions.slice(0, Math.min(predictions.length, currentStepIndex + 1));
  }, [predictions, currentStepIndex]);

  // Handle Play/Pause
  useEffect(() => {
    if (isReplaying) {
      replayIntervalRef.current = setInterval(() => {
        setCurrentStepIndex((prev) => {
          const next = (prev ?? 0) + 1;
          if (next >= predictions.length) {
            setIsReplaying(false);
            return predictions.length - 1;
          }
          return next;
        });
      }, replaySpeedMs);
    } else {
      if (replayIntervalRef.current) clearInterval(replayIntervalRef.current);
    }
    return () => {
      if (replayIntervalRef.current) clearInterval(replayIntervalRef.current);
    };
  }, [isReplaying, replaySpeedMs, predictions.length]);

  const handleResetReplay = () => {
    setIsReplaying(false);
    setCurrentStepIndex(null);
  };

  const handleStepForward = () => {
    setIsReplaying(false);
    setCurrentStepIndex((prev) => {
      if (prev === null) return 0;
      return Math.min(predictions.length - 1, prev + 1);
    });
  };

  // Filtered predictions for table
  const displayedPredictions = useMemo(() => {
    return activePredictions.filter((p) => {
      if (partitionFilter !== 'all' && p.partition !== partitionFilter) return false;
      if (resultFilter === 'hit' && p.isHit !== true) return false;
      if (resultFilter === 'miss' && p.isHit !== false) return false;
      if (resultFilter === 'abstain' && p.predictedClass !== 'NO_SIGNAL') return false;
      if (searchIndex.trim() !== '') {
        const query = searchIndex.trim();
        const matchesIdx = p.observationIndex.toString().includes(query);
        const matchesSpin = p.spinNumber.toString().includes(query);
        const matchesPocket = p.actualPocket.toString().includes(query);
        if (!matchesIdx && !matchesSpin && !matchesPocket) return false;
      }
      return true;
    });
  }, [activePredictions, partitionFilter, resultFilter, searchIndex]);

  // Current partition metrics to display
  const activeEval = useMemo(() => {
    if (partitionFilter === 'train') return summary.trainEval;
    if (partitionFilter === 'validation') return summary.valEval;
    if (partitionFilter === 'test') return summary.testEval;
    return summary.overallEval;
  }, [partitionFilter, summary]);

  // Calibration Chart Data
  const calibrationChartData = useMemo(() => {
    return activeEval.calibrationBins.map((bin) => ({
      binName: `${(bin.minProbability * 100).toFixed(0)}-${(bin.maxProbability * 100).toFixed(0)}%`,
      predicted: Number((bin.meanPredictedProbability * 100).toFixed(1)),
      observed: Number(bin.observedAccuracy.toFixed(1)),
      samples: bin.sampleSize,
      ideal: Number((bin.meanPredictedProbability * 100).toFixed(1)),
    }));
  }, [activeEval]);

  // Pagination calculation
  const totalPages = Math.ceil(displayedPredictions.length / rowsPerPage) || 1;
  const pagedRecords = useMemo(() => {
    const start = (currentPage - 1) * rowsPerPage;
    return displayedPredictions.slice(start, start + rowsPerPage);
  }, [displayedPredictions, currentPage]);

  const baselinePct = (RAW_EUROPEAN_CHANCE_BASELINE * 100).toFixed(2);

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12">
      {/* 1. Header Banner */}
      <div className="bg-[#10151F] border border-[#232D3F] rounded-2xl p-6 shadow-xl relative overflow-hidden">
        <div className="absolute top-0 right-0 w-96 h-96 bg-purple-500/5 rounded-full blur-3xl -z-10" />
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="p-3 bg-purple-500/10 text-purple-400 rounded-xl border border-purple-500/30 shadow-[0_0_20px_rgba(168,85,247,0.15)]">
              <BrainCircuit className="w-8 h-8" />
            </div>
            <div>
              <div className="flex items-center gap-3">
                <h1 className="text-2xl font-black text-slate-100 tracking-tight">
                  ML Prediction Research Engine
                </h1>
                <span className="px-2.5 py-1 text-xs font-bold rounded-md bg-purple-500/20 text-purple-300 border border-purple-500/40">
                  PHASE 8 LIVE
                </span>
                <span className="px-2.5 py-1 text-xs font-mono font-bold rounded-md bg-slate-800 text-slate-300 border border-slate-700">
                  HISTORICAL REPLAY
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-1 flex items-center gap-2">
                <span>Genuine Walk-Forward ML Inference</span>
                <span>•</span>
                <span>Strict Pre-Spin Feature Gating</span>
                <span>•</span>
                <span>No Future Look-Ahead</span>
              </p>
            </div>
          </div>

          {/* Prominent Safety Badge */}
          <div className="flex items-center gap-2 px-3 py-2 bg-amber-500/10 border border-amber-500/30 rounded-xl text-amber-300 text-xs font-semibold">
            <ShieldAlert className="w-4 h-4 shrink-0 text-amber-400" />
            <span>Strict Offline Research: Not Connected to Live Betting Decisions</span>
          </div>
        </div>
      </div>

      {/* 2. Model Selection & Replay Controls */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Model Tabs */}
        <div className="lg:col-span-2 bg-[#10151F] border border-[#232D3F] rounded-2xl p-5 shadow-lg space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-200 flex items-center gap-2">
              <Layers className="w-4 h-4 text-purple-400" />
              Machine Learning Model Architecture
            </h2>
            <span className="text-xs text-slate-400 font-mono">
              Version: {summary.modelVersion}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {[
              { id: 'logistic_regression', label: 'Logistic Regression', desc: 'L2 Regularized Log-Odds', color: 'purple' },
              { id: 'gaussian_naive_bayes', label: 'Gaussian Naive Bayes', desc: 'Class Conditional Densities', color: 'blue' },
              { id: 'gradient_boosted_trees', label: 'Gradient Boosted Trees', desc: '10 Log-Loss Stumps', color: 'emerald' },
            ].map((m) => {
              const active = selectedModel === m.id;
              return (
                <button
                  key={m.id}
                  onClick={() => {
                    setSelectedModel(m.id as MLModelId);
                    setCurrentPage(1);
                  }}
                  className={`p-3.5 rounded-xl border text-left transition-all ${
                    active
                      ? 'bg-purple-950/40 border-purple-500/60 shadow-[0_0_15px_rgba(168,85,247,0.2)]'
                      : 'bg-slate-900/60 border-slate-800 hover:border-slate-700 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <div className="font-bold text-xs text-slate-100">{m.label}</div>
                  <div className="text-[11px] text-slate-400 mt-1">{m.desc}</div>
                </button>
              );
            })}
          </div>

          {/* Threshold & Partition Sliders */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-[#232D3F]">
            <div>
              <div className="flex justify-between text-xs text-slate-300 font-medium mb-1.5">
                <span className="flex items-center gap-1.5">
                  <Sliders className="w-3.5 h-3.5 text-purple-400" />
                  Decision Threshold Margin ($|P - 0.5|$)
                </span>
                <span className="font-mono text-purple-300 font-bold">
                  {(marginThreshold * 100).toFixed(1)}%
                </span>
              </div>
              <input
                type="range"
                min="0.00"
                max="0.10"
                step="0.005"
                value={marginThreshold}
                onChange={(e) => setMarginThreshold(parseFloat(e.target.value))}
                className="w-full accent-purple-500 h-1.5 bg-slate-800 rounded-lg cursor-pointer"
              />
              <div className="flex justify-between text-[10px] text-slate-500 mt-1">
                <span>0% (Always Issue)</span>
                <span>2% (Default)</span>
                <span>10% (High Confidence)</span>
              </div>
            </div>

            {/* Partition Filter */}
            <div>
              <div className="text-xs text-slate-300 font-medium mb-1.5 flex items-center gap-1.5">
                <Filter className="w-3.5 h-3.5 text-blue-400" />
                Historical Partition View
              </div>
              <div className="flex items-center gap-1.5 bg-slate-900/80 p-1 rounded-xl border border-slate-800">
                {(['all', 'train', 'validation', 'test'] as const).map((part) => (
                  <button
                    key={part}
                    onClick={() => {
                      setPartitionFilter(part);
                      setCurrentPage(1);
                    }}
                    className={`flex-1 py-1 px-2 text-xs font-semibold rounded-lg capitalize transition-all ${
                      partitionFilter === part
                        ? 'bg-purple-600 text-white shadow-md'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {part === 'test' ? 'Holdout' : part}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Replay Controls Box */}
        <div className="bg-[#10151F] border border-[#232D3F] rounded-2xl p-5 shadow-lg flex flex-col justify-between space-y-4">
          <div>
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-200 flex items-center gap-2">
                <Activity className="w-4 h-4 text-emerald-400" />
                Chronological Walk-Forward Replay
              </h2>
              <span className="text-xs text-slate-400">
                {currentStepIndex === null ? 'All Evaluated' : `Step ${currentStepIndex + 1} / ${predictions.length}`}
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-1">
              Simulates live step-by-step model inference without observing future outcomes.
            </p>
          </div>

          {/* Playback Buttons */}
          <div className="flex items-center justify-center gap-3 bg-slate-900/60 p-3 rounded-xl border border-slate-800">
            <button
              onClick={handleResetReplay}
              title="Reset to Full Historical Replay"
              className="p-2 text-slate-400 hover:text-slate-200 hover:bg-slate-800 rounded-lg transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
            </button>

            <button
              onClick={() => {
                if (currentStepIndex === null) setCurrentStepIndex(0);
                setIsReplaying(!isReplaying);
              }}
              className="p-3 bg-purple-600 hover:bg-purple-500 text-white rounded-xl shadow-lg transition-all"
            >
              {isReplaying ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5 ml-0.5" />}
            </button>

            <button
              onClick={handleStepForward}
              title="Step Forward 1 Observation"
              className="p-2 text-slate-400 hover:text-slate-200 hover:bg-slate-800 rounded-lg transition-colors"
            >
              <SkipForward className="w-4 h-4" />
            </button>
          </div>

          <div className="space-y-1.5">
            <div className="flex justify-between text-xs text-slate-400">
              <span>Replay Speed</span>
              <span className="font-mono text-slate-300">{replaySpeedMs} ms</span>
            </div>
            <input
              type="range"
              min="50"
              max="500"
              step="50"
              value={replaySpeedMs}
              onChange={(e) => setReplaySpeedMs(parseInt(e.target.value, 10))}
              className="w-full accent-emerald-500 h-1.5 bg-slate-800 rounded-lg cursor-pointer"
            />
          </div>
        </div>
      </div>

      {/* 3. Statistical KPI Metrics Strip */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
        {/* Actionable Accuracy */}
        <div className="bg-[#10151F] border border-[#232D3F] rounded-2xl p-4 shadow-sm">
          <div className="text-xs text-slate-400 font-medium">Actionable Accuracy</div>
          <div className="text-2xl font-black text-slate-100 mt-1">
            {activeEval.actionableAccuracy}%
          </div>
          <div className="text-[11px] text-slate-400 mt-1 flex items-center justify-between">
            <span>Baseline: {baselinePct}%</span>
            <span
              className={`font-semibold ${
                activeEval.actionableAccuracy >= Number(baselinePct) ? 'text-emerald-400' : 'text-red-400'
              }`}
            >
              {(activeEval.actionableAccuracy - Number(baselinePct)).toFixed(2)} pp
            </span>
          </div>
        </div>

        {/* 95% Wilson CI */}
        <div className="bg-[#10151F] border border-[#232D3F] rounded-2xl p-4 shadow-sm">
          <div className="text-xs text-slate-400 font-medium">95% Wilson CI</div>
          <div className="text-lg font-bold text-slate-200 mt-1 font-mono">
            [{activeEval.wilsonCi95[0]}%, {activeEval.wilsonCi95[1]}%]
          </div>
          <div className="text-[11px] text-slate-400 mt-1">
            p-val vs Chance: <span className="font-mono">{activeEval.pValueVsChance}</span>
          </div>
        </div>

        {/* Brier Score */}
        <div className="bg-[#10151F] border border-[#232D3F] rounded-2xl p-4 shadow-sm">
          <div className="text-xs text-slate-400 font-medium">Brier Score</div>
          <div className="text-2xl font-black text-purple-400 mt-1 font-mono">
            {activeEval.brierScore}
          </div>
          <div className="text-[11px] text-slate-400 mt-1">
            Ref 50/50: <span className="font-mono">0.2500</span>
          </div>
        </div>

        {/* Log Loss */}
        <div className="bg-[#10151F] border border-[#232D3F] rounded-2xl p-4 shadow-sm">
          <div className="text-xs text-slate-400 font-medium">Log Loss</div>
          <div className="text-2xl font-black text-blue-400 mt-1 font-mono">
            {activeEval.logLoss}
          </div>
          <div className="text-[11px] text-slate-400 mt-1">
            Ref -ln(0.5): <span className="font-mono">0.6931</span>
          </div>
        </div>

        {/* Decisions & Coverage */}
        <div className="bg-[#10151F] border border-[#232D3F] rounded-2xl p-4 shadow-sm">
          <div className="text-xs text-slate-400 font-medium">Decisions Issued</div>
          <div className="text-2xl font-black text-slate-100 mt-1">
            {activeEval.actionableDecisions}{' '}
            <span className="text-xs font-normal text-slate-400">/ {activeEval.totalOpportunities}</span>
          </div>
          <div className="text-[11px] text-slate-400 mt-1">
            Coverage: <span className="font-semibold text-slate-300">{activeEval.coveragePercentage}%</span>
          </div>
        </div>

        {/* Abstentions */}
        <div className="bg-[#10151F] border border-[#232D3F] rounded-2xl p-4 shadow-sm">
          <div className="text-xs text-slate-400 font-medium">Abstentions (No Signal)</div>
          <div className="text-2xl font-black text-slate-300 mt-1">
            {activeEval.abstentions}
          </div>
          <div className="text-[11px] text-slate-400 mt-1">
            Rate:{' '}
            <span className="font-semibold text-slate-300">
              {activeEval.totalOpportunities > 0
                ? ((activeEval.abstentions / activeEval.totalOpportunities) * 100).toFixed(1)
                : 0}
              %
            </span>
          </div>
        </div>
      </div>

      {/* 4. Confusion Matrix & Calibration Diagram */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Confusion Matrix Table */}
        <div className="bg-[#10151F] border border-[#232D3F] rounded-2xl p-5 shadow-lg space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-200 flex items-center gap-2">
              <BarChart2 className="w-4 h-4 text-purple-400" />
              Confusion Matrix ({partitionFilter.toUpperCase()})
            </h2>
            <span className="text-xs text-slate-400">
              Explicit Zero Accounting Included
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-center border-collapse">
              <thead>
                <tr className="border-b border-[#232D3F] text-slate-400">
                  <th className="py-2.5 px-3 text-left">Prediction \ Actual</th>
                  <th className="py-2.5 px-3 bg-red-950/20 text-red-400 font-bold">Actual RED</th>
                  <th className="py-2.5 px-3 bg-slate-900 text-slate-300 font-bold">Actual BLACK</th>
                  <th className="py-2.5 px-3 bg-emerald-950/20 text-emerald-400 font-bold">Actual ZERO</th>
                  <th className="py-2.5 px-3 text-right">Class Accuracy</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60 font-mono">
                <tr>
                  <td className="py-2.5 px-3 text-left font-bold text-red-400">Predicted RED</td>
                  <td className="py-2.5 px-3 font-black text-emerald-400 bg-emerald-950/10">
                    {activeEval.confusionMatrix.truePositiveRed} (Hit)
                  </td>
                  <td className="py-2.5 px-3 text-red-400 bg-red-950/10">
                    {activeEval.confusionMatrix.falsePositiveRed} (Miss)
                  </td>
                  <td className="py-2.5 px-3 text-amber-400 bg-amber-950/10">
                    {activeEval.confusionMatrix.zeroMissesRed} (Miss)
                  </td>
                  <td className="py-2.5 px-3 text-right font-bold text-slate-200">
                    {activeEval.redAccuracy}% ({activeEval.redHits}/{activeEval.redDecisions})
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 px-3 text-left font-bold text-slate-300">Predicted BLACK</td>
                  <td className="py-2.5 px-3 text-red-400 bg-red-950/10">
                    {activeEval.confusionMatrix.falsePositiveBlack} (Miss)
                  </td>
                  <td className="py-2.5 px-3 font-black text-emerald-400 bg-emerald-950/10">
                    {activeEval.confusionMatrix.truePositiveBlack} (Hit)
                  </td>
                  <td className="py-2.5 px-3 text-amber-400 bg-amber-950/10">
                    {activeEval.confusionMatrix.zeroMissesBlack} (Miss)
                  </td>
                  <td className="py-2.5 px-3 text-right font-bold text-slate-200">
                    {activeEval.blackAccuracy}% ({activeEval.blackHits}/{activeEval.blackDecisions})
                  </td>
                </tr>
                <tr className="bg-slate-900/30 text-slate-400">
                  <td className="py-2.5 px-3 text-left font-bold">Abstain (No Signal)</td>
                  <td className="py-2.5 px-3">{activeEval.confusionMatrix.abstainedRed}</td>
                  <td className="py-2.5 px-3">{activeEval.confusionMatrix.abstainedBlack}</td>
                  <td className="py-2.5 px-3">{activeEval.confusionMatrix.abstainedZero}</td>
                  <td className="py-2.5 px-3 text-right">—</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        {/* Calibration Reliability Diagram */}
        <div className="bg-[#10151F] border border-[#232D3F] rounded-2xl p-5 shadow-lg space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-200 flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-emerald-400" />
              Probability Calibration Curve
            </h2>
            <span className="text-xs text-slate-400 font-mono">
              Brier = {activeEval.brierScore}
            </span>
          </div>

          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={calibrationChartData} margin={{ top: 10, right: 20, left: -10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                <XAxis dataKey="binName" stroke="#64748B" tick={{ fontSize: 11 }} />
                <YAxis stroke="#64748B" domain={[40, 70]} tick={{ fontSize: 11 }} unit="%" />
                <Tooltip
                  contentStyle={{ backgroundColor: '#0F172A', borderColor: '#334155', borderRadius: '8px' }}
                  formatter={(val: any) => [`${val}%`, '']}
                />
                <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '8px' }} />
                <ReferenceLine y={Number(baselinePct)} stroke="#94A3B8" strokeDasharray="3 3" label={{ value: 'Chance 48.65%', fill: '#94A3B8', fontSize: 10 }} />
                <Line type="monotone" dataKey="ideal" name="Perfect Calibration" stroke="#64748B" strokeDasharray="4 4" dot={false} />
                <Line type="monotone" dataKey="observed" name="Observed Accuracy" stroke="#10B981" strokeWidth={2} dot={{ r: 4, fill: '#10B981' }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* 5. Chronological Observation Inspector Table */}
      <div className="bg-[#10151F] border border-[#232D3F] rounded-2xl p-6 shadow-xl space-y-4">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-[#232D3F]">
          <div>
            <h2 className="text-base font-bold text-slate-100 flex items-center gap-2">
              <Database className="w-5 h-5 text-purple-400" />
              Chronological Observation Inspector
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Inspecting {displayedPredictions.length} pre-spin predictions evaluated against historical outcomes.
            </p>
          </div>

          {/* Table Filters */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                placeholder="Search index or pocket..."
                value={searchIndex}
                onChange={(e) => {
                  setSearchIndex(e.target.value);
                  setCurrentPage(1);
                }}
                className="pl-8 pr-3 py-1.5 bg-slate-900 border border-slate-800 rounded-xl text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-purple-500 w-44"
              />
            </div>

            <div className="flex items-center gap-1 bg-slate-900 p-1 rounded-xl border border-slate-800">
              {(['all', 'hit', 'miss', 'abstain'] as const).map((rf) => (
                <button
                  key={rf}
                  onClick={() => {
                    setResultFilter(rf);
                    setCurrentPage(1);
                  }}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-lg capitalize transition-all ${
                    resultFilter === rf ? 'bg-purple-600 text-white' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {rf}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse">
            <thead>
              <tr className="border-b border-[#232D3F] text-slate-400 font-semibold">
                <th className="py-2.5 px-3"># Index</th>
                <th className="py-2.5 px-3">Partition</th>
                <th className="py-2.5 px-3">Feature Snapshot</th>
                <th className="py-2.5 px-3">Model Probabilities</th>
                <th className="py-2.5 px-3">Prediction</th>
                <th className="py-2.5 px-3">Actual Outcome</th>
                <th className="py-2.5 px-3">Verdict</th>
                <th className="py-2.5 px-3 text-right">Confidence</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/40 font-mono">
              {pagedRecords.map((r) => {
                const isRed = r.actualColor === 'RED';
                const isBlack = r.actualColor === 'BLACK';
                const isZero = r.actualColor === 'ZERO';

                return (
                  <tr key={r.id} className="hover:bg-slate-800/20 transition-colors">
                    <td className="py-2.5 px-3 text-slate-300 font-bold">
                      {r.observationIndex}
                      <span className="text-[10px] text-slate-500 ml-1">
                        (Sp #{r.spinNumber})
                      </span>
                    </td>
                    <td className="py-2.5 px-3">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                          r.partition === 'train'
                            ? 'bg-blue-500/10 text-blue-400 border border-blue-500/20'
                            : r.partition === 'validation'
                            ? 'bg-amber-500/10 text-amber-400 border border-amber-500/20'
                            : 'bg-purple-500/10 text-purple-400 border border-purple-500/20'
                        }`}
                      >
                        {r.partition === 'test' ? 'Holdout' : r.partition}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 font-sans">
                      <button
                        onClick={() => setInspectRecord(r)}
                        className="text-[11px] text-purple-400 hover:text-purple-300 underline flex items-center gap-1 font-mono"
                      >
                        w10:{r.features.w10.toFixed(2)}, trans:{r.features.trans.toFixed(2)}
                      </button>
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] font-bold text-red-400">
                          {(r.pRed * 100).toFixed(1)}%
                        </span>
                        <div className="w-16 h-2 bg-slate-800 rounded-full overflow-hidden flex">
                          <div className="bg-red-500 h-full" style={{ width: `${r.pRed * 100}%` }} />
                          <div className="bg-slate-700 h-full" style={{ width: `${r.pBlack * 100}%` }} />
                        </div>
                        <span className="text-[11px] font-bold text-slate-400">
                          {(r.pBlack * 100).toFixed(1)}%
                        </span>
                      </div>
                    </td>
                    <td className="py-2.5 px-3">
                      <span
                        className={`px-2 py-0.5 rounded text-[11px] font-black ${
                          r.predictedClass === 'RED'
                            ? 'bg-red-500/20 text-red-400 border border-red-500/30'
                            : r.predictedClass === 'BLACK'
                            ? 'bg-slate-800 text-slate-200 border border-slate-700'
                            : 'bg-slate-800/40 text-slate-500'
                        }`}
                      >
                        {r.predictedClass}
                      </span>
                    </td>
                    <td className="py-2.5 px-3">
                      <span
                        className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                          isRed
                            ? 'text-red-400'
                            : isBlack
                            ? 'text-slate-300'
                            : 'text-emerald-400 font-black'
                        }`}
                      >
                        {r.actualPocket} ({r.actualColor})
                      </span>
                    </td>
                    <td className="py-2.5 px-3">
                      {r.isHit === true ? (
                        <span className="inline-flex items-center gap-1 text-emerald-400 font-bold">
                          <CheckCircle2 className="w-3.5 h-3.5" /> HIT
                        </span>
                      ) : r.isHit === false ? (
                        <span className="inline-flex items-center gap-1 text-red-400 font-bold">
                          <XCircle className="w-3.5 h-3.5" /> MISS
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-slate-500">
                          <MinusCircle className="w-3.5 h-3.5" /> ABSTAIN
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-slate-300">
                      {(r.confidence * 100).toFixed(1)}%
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Pagination Bar */}
        <div className="flex items-center justify-between pt-4 border-t border-[#232D3F] text-xs text-slate-400">
          <div>
            Showing {(currentPage - 1) * rowsPerPage + 1} to{' '}
            {Math.min(displayedPredictions.length, currentPage * rowsPerPage)} of{' '}
            {displayedPredictions.length} records
          </div>
          <div className="flex items-center gap-2">
            <button
              disabled={currentPage <= 1}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              className="p-1.5 rounded-lg bg-slate-900 border border-slate-800 hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="font-mono text-slate-300">
              Page {currentPage} of {totalPages}
            </span>
            <button
              disabled={currentPage >= totalPages}
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              className="p-1.5 rounded-lg bg-slate-900 border border-slate-800 hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Feature Inspector Modal */}
      {inspectRecord && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#10151F] border border-[#232D3F] rounded-2xl p-6 max-w-lg w-full shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[#232D3F]">
              <h3 className="text-base font-bold text-slate-100 flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-purple-400" />
                Feature Vector: Observation #{inspectRecord.observationIndex}
              </h3>
              <button
                onClick={() => setInspectRecord(null)}
                className="text-slate-400 hover:text-slate-200 text-lg font-bold"
              >
                ✕
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs font-mono">
              <div className="p-2.5 bg-slate-900 rounded-xl border border-slate-800">
                <span className="text-slate-400 block font-sans">Window 5 (w5):</span>
                <span className="text-slate-200 font-bold">{inspectRecord.features.w5}</span>
              </div>
              <div className="p-2.5 bg-slate-900 rounded-xl border border-slate-800">
                <span className="text-slate-400 block font-sans">Window 10 (w10):</span>
                <span className="text-slate-200 font-bold">{inspectRecord.features.w10}</span>
              </div>
              <div className="p-2.5 bg-slate-900 rounded-xl border border-slate-800">
                <span className="text-slate-400 block font-sans">Window 20 (w20):</span>
                <span className="text-slate-200 font-bold">{inspectRecord.features.w20}</span>
              </div>
              <div className="p-2.5 bg-slate-900 rounded-xl border border-slate-800">
                <span className="text-slate-400 block font-sans">Window 50 (w50):</span>
                <span className="text-slate-200 font-bold">{inspectRecord.features.w50}</span>
              </div>
              <div className="p-2.5 bg-slate-900 rounded-xl border border-slate-800">
                <span className="text-slate-400 block font-sans">Divergence (w10 - w50):</span>
                <span className="text-slate-200 font-bold">{inspectRecord.features.divergence}</span>
              </div>
              <div className="p-2.5 bg-slate-900 rounded-xl border border-slate-800">
                <span className="text-slate-400 block font-sans">Transition Bias (trans):</span>
                <span className="text-slate-200 font-bold">{inspectRecord.features.trans}</span>
              </div>
              <div className="p-2.5 bg-slate-900 rounded-xl border border-slate-800">
                <span className="text-slate-400 block font-sans">Markov 2 Bias:</span>
                <span className="text-slate-200 font-bold">{inspectRecord.features.markov2}</span>
              </div>
              <div className="p-2.5 bg-slate-900 rounded-xl border border-slate-800">
                <span className="text-slate-400 block font-sans">Streak Length:</span>
                <span className="text-slate-200 font-bold">{inspectRecord.features.streak}</span>
              </div>
            </div>

            <div className="p-3 bg-purple-950/20 border border-purple-500/30 rounded-xl text-xs space-y-1">
              <div className="flex justify-between">
                <span className="text-slate-400">Model Predicted P(RED):</span>
                <span className="text-purple-300 font-bold">{(inspectRecord.pRed * 100).toFixed(2)}%</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Actual Spin Outcome:</span>
                <span className="text-slate-200 font-bold">{inspectRecord.actualPocket} ({inspectRecord.actualColor})</span>
              </div>
            </div>

            <button
              onClick={() => setInspectRecord(null)}
              className="w-full py-2 bg-purple-600 hover:bg-purple-500 text-white rounded-xl text-xs font-bold transition-all"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default MLPredictionResearchPage;
