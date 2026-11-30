import React, { useState, useMemo, useEffect } from 'react';
import {
  BrainCircuit,
  Lock,
  Unlock,
  Eye,
  Sliders,
  CheckCircle2,
  XCircle,
  AlertCircle,
  MinusCircle,
  RotateCcw,
  SkipForward,
  ChevronLeft,
  ChevronRight,
  Database,
  Layers,
  Sparkles,
  Info,
  ShieldAlert,
  BarChart2,
  Trash2,
  FileCheck,
} from 'lucide-react';

import {
  parseAndValidateSpinSequence,
  calculateHistoricalCutoffInference,
  evaluateRevealedCutoff,
  calculateCumulativeSimulatorMetrics,
  RevealedCutoffRecord,
  CutoffInferenceResult,
} from '../../engine/mlResearch/historicalSimulatorEngine';
import { MLModelId } from '../../engine/mlResearch/mlTypes';
import verifiedHistoricalSpins from '../../data/research/historical_spin_sequence.json';

// Pre-packaged samples
const SAMPLE_BENCHMARK_1671 = verifiedHistoricalSpins.map((s) => s.pocket).join(', ');
const SAMPLE_HOLDOUT_100 = verifiedHistoricalSpins.slice(1346, 1446).map((s) => s.pocket).join(', ');
const SAMPLE_VAL_100 = verifiedHistoricalSpins.slice(1022, 1122).map((s) => s.pocket).join(', ');

export const HistoricalPredictionSimulator: React.FC = () => {
  // Input sequence text
  const [inputText, setInputText] = useState<string>(SAMPLE_HOLDOUT_100);
  const [marginThreshold, setMarginThreshold] = useState<number>(0.02);

  // Parse state
  const parseResult = useMemo(() => {
    return parseAndValidateSpinSequence(inputText);
  }, [inputText]);

  // Selected cutoff index (0-based)
  const maxValidCutoff = Math.max(50, parseResult.validSpins.length - 1);
  const [cutoffIndex, setCutoffIndex] = useState<number>(50);

  // Keep cutoff within valid range whenever input spins change
  useEffect(() => {
    if (parseResult.validSpins.length >= 51) {
      if (cutoffIndex < 50) setCutoffIndex(50);
      else if (cutoffIndex >= parseResult.validSpins.length) {
        setCutoffIndex(parseResult.validSpins.length - 1);
      }
    }
  }, [parseResult.validSpins.length, cutoffIndex]);

  // Pre-spin inference calculation
  const cutoffInference: CutoffInferenceResult | null = useMemo(() => {
    if (!parseResult.isValid || cutoffIndex < 50 || cutoffIndex >= parseResult.validSpins.length) {
      return null;
    }
    try {
      return calculateHistoricalCutoffInference(
        parseResult.validSpins,
        cutoffIndex,
        marginThreshold
      );
    } catch (e) {
      console.error('Inference error:', e);
      return null;
    }
  }, [parseResult, cutoffIndex, marginThreshold]);

  // Reveal state
  const [isRevealed, setIsRevealed] = useState<boolean>(false);
  const [activeRevealRecord, setActiveRevealRecord] = useState<RevealedCutoffRecord | null>(null);

  // Reset reveal state whenever cutoff index or input text changes
  useEffect(() => {
    setIsRevealed(false);
    setActiveRevealRecord(null);
  }, [cutoffIndex, inputText, marginThreshold]);

  // Cumulative history of evaluated cutoffs
  const [evaluationHistory, setEvaluationHistory] = useState<RevealedCutoffRecord[]>([]);

  // Handle Reveal Button click
  const handleReveal = () => {
    if (!cutoffInference) return;
    const record = evaluateRevealedCutoff(cutoffInference);
    setIsRevealed(true);
    setActiveRevealRecord(record);

    // Append to cumulative history if not already evaluated for this cutoff & hash
    setEvaluationHistory((prev) => {
      const exists = prev.some(
        (r) => r.cutoffIndex === record.cutoffIndex && r.featureHash === record.featureHash
      );
      if (exists) return prev;
      return [record, ...prev];
    });
  };

  // Cumulative metrics calculation
  const cumulativeMetrics = useMemo(() => {
    return calculateCumulativeSimulatorMetrics(evaluationHistory);
  }, [evaluationHistory]);

  // Advance to next cutoff
  const handleAdvanceCutoff = () => {
    if (cutoffIndex < parseResult.validSpins.length - 1) {
      setCutoffIndex((prev) => prev + 1);
    }
  };

  // Helper pocket chip
  const renderPocketBadge = (pocket: number, color: 'RED' | 'BLACK' | 'ZERO') => {
    const bg =
      color === 'RED'
        ? 'bg-rose-500/20 text-rose-300 border-rose-500/40'
        : color === 'BLACK'
        ? 'bg-slate-700 text-slate-200 border-slate-600'
        : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40';

    return (
      <span className={`inline-flex items-center justify-center font-mono font-bold text-sm px-2.5 py-0.5 rounded border ${bg}`}>
        {pocket}
      </span>
    );
  };

  // Helper verdict badge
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
          <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-400 px-2 py-0.5 rounded bg-slate-800 border border-slate-700">
            <MinusCircle className="w-3.5 h-3.5" /> ABSTAIN
          </span>
        );
    }
  };

  return (
    <div className="bg-[#10151F] border border-[#232D3F] rounded-2xl p-6 shadow-xl space-y-6">
      {/* 1. Header & Academic Scope */}
      <div className="border-b border-[#232D3F] pb-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-[#D4AF37]/10 text-[#D4AF37] border border-[#D4AF37]/30 shadow-[0_0_15px_rgba(212,175,55,0.15)]">
              <BrainCircuit className="h-6 w-6" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-100 flex items-center gap-2">
                Interactive Historical Prediction Simulator
                <span className="text-xs font-mono font-medium px-2 py-0.5 rounded bg-[#D4AF37]/10 text-[#D4AF37] border border-[#D4AF37]/30">
                  OFFLINE RESEARCH
                </span>
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Calculate genuine ML outcome probabilities for a hidden historical cutoff and reveal actual results
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-400 text-xs font-semibold">
            <ShieldAlert className="w-4 h-4 text-amber-400" />
            Historical Simulation Only — Not Future Forecast
          </div>
        </div>

        {/* Academic Warning Banner */}
        <div className="mt-3 p-3 rounded-xl bg-slate-900/80 border border-slate-800 text-xs text-slate-300 flex items-start gap-2.5">
          <Info className="w-4 h-4 text-[#D4AF37] shrink-0 mt-0.5" />
          <div className="leading-relaxed">
            <strong>Look-Ahead & Independence Guarantee:</strong> The 10 pre-spin features are strictly computed from observations
            prior to the selected cutoff ($T-1$). The model has never seen the target observation ($T$) during inference.
            In an independent European wheel ($p = 18/37 \approx 48.65\%$), past sequences do not constrain future physical spins.
          </div>
        </div>
      </div>

      {/* 2. Sequence Input & Dataset Presets */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <label className="text-xs font-semibold text-slate-300 uppercase tracking-wider flex items-center gap-2">
            <Database className="w-3.5 h-3.5 text-[#D4AF37]" />
            Historical Spin Sequence (Comma-Separated 0-36)
          </label>

          {/* Preset Buttons */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] text-slate-400 mr-1">Presets:</span>
            <button
              onClick={() => setInputText(SAMPLE_HOLDOUT_100)}
              className="px-2.5 py-1 text-xs rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 transition-colors"
            >
              Holdout Sample (100)
            </button>
            <button
              onClick={() => setInputText(SAMPLE_VAL_100)}
              className="px-2.5 py-1 text-xs rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 transition-colors"
            >
              Validation Sample (100)
            </button>
            <button
              onClick={() => setInputText(SAMPLE_BENCHMARK_1671)}
              className="px-2.5 py-1 text-xs rounded-lg bg-[#D4AF37]/15 hover:bg-[#D4AF37]/25 text-[#D4AF37] border border-[#D4AF37]/30 transition-colors font-medium"
            >
              Full Benchmark (1,671)
            </button>
            <button
              onClick={() => setInputText('')}
              className="p-1 text-xs rounded-lg bg-slate-800 hover:bg-rose-900/40 text-slate-400 hover:text-rose-300 transition-colors"
              title="Clear input"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <textarea
          rows={3}
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          placeholder="Enter numbers separated by commas: 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26, 0..."
          className="w-full p-3 rounded-xl bg-[#080B12] border border-[#232D3F] text-xs font-mono text-slate-200 focus:outline-none focus:border-[#D4AF37] leading-relaxed resize-y"
        />

        {/* Input Validation Feedback Strip */}
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-4">
            <span className="text-slate-400 font-mono">
              Total Valid Spins: <strong className="text-slate-100">{parseResult.validSpins.length}</strong>
            </span>
            <span className="text-rose-400 font-mono">RED: {parseResult.redCount}</span>
            <span className="text-blue-400 font-mono">BLACK: {parseResult.blackCount}</span>
            <span className="text-emerald-400 font-mono">ZERO: {parseResult.zeroCount}</span>
          </div>

          <div>
            {parseResult.validSpins.length < 51 ? (
              <span className="inline-flex items-center gap-1.5 text-rose-400 font-medium">
                <AlertCircle className="w-3.5 h-3.5" />
                Minimum 51 spins required (50 warmup + 1 target observation). Currently: {parseResult.validSpins.length}
              </span>
            ) : parseResult.errors.length > 0 ? (
              <span className="inline-flex items-center gap-1.5 text-amber-400 font-medium">
                <AlertCircle className="w-3.5 h-3.5" />
                {parseResult.errors.length} invalid tokens detected and ignored
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-emerald-400 font-medium">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Valid Sequence Ready ({parseResult.validSpins.length - 50} selectable cutoffs)
              </span>
            )}
          </div>
        </div>
      </div>

      {/* 3. Cutoff Selector & Margin Controls */}
      {parseResult.isValid && cutoffInference && (
        <div className="p-4 rounded-xl bg-[#080B12] border border-[#232D3F] space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-slate-200 uppercase tracking-wider flex items-center gap-1.5">
                  <Sliders className="w-3.5 h-3.5 text-[#D4AF37]" />
                  Historical Cutoff Selection
                </span>
                <span className="text-xs font-mono px-2 py-0.5 rounded bg-[#D4AF37]/15 text-[#D4AF37] font-bold border border-[#D4AF37]/30">
                  Target Spin #{cutoffInference.targetSpinNumber} (Index {cutoffInference.cutoffIndex})
                </span>
              </div>
              <p className="text-[11px] text-slate-400 mt-1 font-mono">
                Preceding History: <strong>{cutoffInference.precedingHistoryCount} spins</strong> (strictly used for features)
                {' | '}
                Remaining Future: <strong>{cutoffInference.subsequentRemainingCount} spins</strong>
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => setCutoffIndex((prev) => Math.max(50, prev - 1))}
                disabled={cutoffIndex <= 50}
                className="px-2.5 py-1.5 text-xs font-medium rounded-lg bg-slate-800 text-slate-300 hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1"
              >
                <ChevronLeft className="w-4 h-4" /> Previous Cutoff
              </button>
              <button
                onClick={() => setCutoffIndex((prev) => Math.min(parseResult.validSpins.length - 1, prev + 1))}
                disabled={cutoffIndex >= parseResult.validSpins.length - 1}
                className="px-2.5 py-1.5 text-xs font-medium rounded-lg bg-slate-800 text-slate-300 hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1"
              >
                Next Cutoff <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Sliders Row */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1 border-t border-[#1A2234]">
            {/* Cutoff Slider */}
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs text-slate-400">
                <span>Cutoff Position:</span>
                <span className="font-mono text-slate-200">
                  Spin #{cutoffInference.targetSpinNumber} of {parseResult.validSpins.length}
                </span>
              </div>
              <input
                type="range"
                min={50}
                max={parseResult.validSpins.length - 1}
                value={cutoffIndex}
                onChange={(e) => setCutoffIndex(parseInt(e.target.value, 10))}
                className="w-full accent-[#D4AF37] cursor-pointer"
              />
            </div>

            {/* Margin Slider */}
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs text-slate-400">
                <span>Decision Margin Threshold:</span>
                <span className="font-mono text-slate-200 font-bold">
                  {(marginThreshold * 100).toFixed(1)}%
                </span>
              </div>
              <input
                type="range"
                min={0.0}
                max={0.1}
                step={0.005}
                value={marginThreshold}
                onChange={(e) => setMarginThreshold(parseFloat(e.target.value))}
                className="w-full accent-[#D4AF37] cursor-pointer"
              />
            </div>
          </div>
        </div>
      )}

      {/* 4. 10 Features Pre-Spin Display */}
      {cutoffInference && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-300 uppercase tracking-wider flex items-center gap-2">
              <Layers className="w-3.5 h-3.5 text-[#D4AF37]" />
              Pre-Spin Feature Vector (Generated Strictly Prior to Cutoff #{cutoffInference.targetSpinNumber})
            </span>
            <span className="text-[11px] font-mono text-slate-400">
              Signature Hash: <code className="text-[#D4AF37]">{cutoffInference.featureHash}</code>
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 lg:grid-cols-10 gap-2">
            {Object.entries(cutoffInference.features).map(([key, val]) => (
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
      )}

      {/* 5. Model Inferences & Target Hidden Observation Card */}
      {cutoffInference && (
        <div className="space-y-4">
          <div className="text-xs font-semibold text-slate-300 uppercase tracking-wider flex items-center gap-2">
            <Sparkles className="w-3.5 h-3.5 text-[#D4AF37]" />
            Trained Model Inferences for Hidden Historical Observation
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {(['logistic_regression', 'gaussian_naive_bayes', 'gradient_boosted_trees'] as const).map((mId) => {
              const inf = cutoffInference.inferences[mId];
              const evalRecord = activeRevealRecord?.evaluations[mId];

              return (
                <div key={mId} className="p-4 rounded-xl bg-[#080B12] border border-[#232D3F] space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="text-xs font-bold text-slate-200 capitalize">
                        {inf.modelName}
                      </h4>
                      <span className="text-[10px] font-mono text-slate-400 block">
                        Ver: {inf.modelVersion}
                      </span>
                    </div>
                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-blue-500/10 text-blue-400 border border-blue-500/20">
                      Trained: N=972
                    </span>
                  </div>

                  {/* Probabilities Box */}
                  <div className="grid grid-cols-2 gap-2 text-center p-2.5 rounded-lg bg-[#10151F] border border-[#232D3F]">
                    <div>
                      <span className="text-[10px] font-semibold text-rose-400 block">P(RED)</span>
                      <span className="text-lg font-bold font-mono text-rose-300">
                        {(inf.pRed * 100).toFixed(1)}%
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] font-semibold text-blue-400 block">P(BLACK)</span>
                      <span className="text-lg font-bold font-mono text-blue-300">
                        {(inf.pBlack * 100).toFixed(1)}%
                      </span>
                    </div>
                  </div>

                  {/* Confidence / Uncertainty */}
                  <div className="flex items-center justify-between text-[11px] text-slate-400 font-mono">
                    <span>
                      Confidence: <strong className="text-slate-200">{(inf.confidence * 100).toFixed(1)}%</strong>
                    </span>
                    <span>
                      Uncertainty: <strong className="text-slate-200">{(inf.uncertainty * 100).toFixed(1)}%</strong>
                    </span>
                  </div>

                  {/* Prediction Tendency */}
                  <div className="flex items-center justify-between pt-2 border-t border-[#1A2234] text-xs">
                    <span className="text-slate-400">Model Decision:</span>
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

                  {/* Post-Reveal Verdict */}
                  {evalRecord && (
                    <div className="p-2 rounded bg-[#10151F] border border-[#232D3F] flex items-center justify-between pt-2 text-xs">
                      <span className="text-slate-400">Verdict:</span>
                      {renderVerdictBadge(evalRecord.verdict)}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* 6. Hidden Observation Seal & Reveal Banner */}
          <div className="p-5 rounded-xl bg-gradient-to-r from-amber-500/10 via-slate-900 to-slate-900 border border-[#D4AF37]/30 shadow-lg flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div
                className={`p-3 rounded-xl border ${
                  isRevealed
                    ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40'
                    : 'bg-purple-500/20 text-purple-400 border-purple-500/40'
                }`}
              >
                {isRevealed ? <Unlock className="w-6 h-6" /> : <Lock className="w-6 h-6" />}
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-bold text-slate-100">
                    Historical Target: Spin #{cutoffInference.targetSpinNumber} (Index {cutoffInference.cutoffIndex})
                  </h3>
                  <span
                    className={`text-[10px] font-mono px-2 py-0.5 rounded font-bold border ${
                      isRevealed
                        ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                        : 'bg-purple-500/15 text-purple-400 border-purple-500/30 animate-pulse'
                    }`}
                  >
                    {isRevealed ? 'UNSEALED & EVALUATED' : 'SEALED TARGET'}
                  </span>
                </div>

                <div className="text-xs text-slate-400 mt-0.5">
                  {isRevealed ? (
                    <span className="text-slate-200 flex items-center gap-2 font-mono">
                      Actual Historical Outcome: Pocket{' '}
                      {renderPocketBadge(cutoffInference.targetHiddenPocket, cutoffInference.targetHiddenColor)}
                      ({cutoffInference.targetHiddenColor})
                    </span>
                  ) : (
                    'Pre-spin predictions generated with zero look-ahead. Click to unseal archived outcome.'
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {!isRevealed ? (
                <button
                  onClick={handleReveal}
                  className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#D4AF37] to-amber-500 text-slate-950 font-bold text-xs shadow-[0_0_15px_rgba(212,175,55,0.25)] hover:brightness-110 transition-all flex items-center gap-2"
                >
                  <Eye className="w-4 h-4" /> Reveal Actual Result
                </button>
              ) : (
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setIsRevealed(false)}
                    className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold transition-colors flex items-center gap-1.5"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Re-Seal
                  </button>
                  <button
                    onClick={handleAdvanceCutoff}
                    disabled={cutoffIndex >= parseResult.validSpins.length - 1}
                    className="px-4 py-2 rounded-xl bg-[#D4AF37] hover:bg-amber-400 text-slate-950 text-xs font-bold transition-colors flex items-center gap-1.5 disabled:opacity-40"
                  >
                    Next Cutoff <SkipForward className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 7. Cumulative Cutoff Evaluation History Ledger & KPIs */}
      {evaluationHistory.length > 0 && (
        <div className="space-y-4 pt-4 border-t border-[#232D3F]">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-xs font-bold text-slate-200 uppercase tracking-wider flex items-center gap-2">
                <FileCheck className="w-4 h-4 text-[#D4AF37]" />
                Cumulative Cutoff Evaluation History ({evaluationHistory.length} Cutoffs Evaluated)
              </h3>
              <p className="text-[11px] text-slate-400">
                Performance recorded across historical reveal operations in this simulation session
              </p>
            </div>

            <button
              onClick={() => setEvaluationHistory([])}
              className="px-2.5 py-1 text-xs text-rose-400 hover:text-rose-300 hover:bg-rose-950/40 rounded-lg border border-rose-900/40 transition-colors flex items-center gap-1"
            >
              <Trash2 className="w-3.5 h-3.5" /> Clear History
            </button>
          </div>

          {/* Cumulative KPI Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {(['logistic_regression', 'gaussian_naive_bayes', 'gradient_boosted_trees'] as const).map((mId) => {
              const mStats = cumulativeMetrics.models[mId];
              return (
                <div key={mId} className="p-3.5 rounded-xl bg-[#080B12] border border-[#232D3F] space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-200 capitalize">
                      {mId.replace(/_/g, ' ')}
                    </span>
                    <span className="text-[10px] font-mono text-slate-400">
                      Decisions: {mStats.actionableDecisions} / {cumulativeMetrics.cutoffsEvaluated}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="p-1.5 rounded bg-[#10151F]">
                      <span className="text-[10px] text-slate-400 block">Accuracy</span>
                      <span className="text-sm font-bold font-mono text-emerald-400">
                        {mStats.accuracy.toFixed(1)}%
                      </span>
                    </div>
                    <div className="p-1.5 rounded bg-[#10151F]">
                      <span className="text-[10px] text-slate-400 block">Mean Brier</span>
                      <span className="text-sm font-bold font-mono text-slate-200">
                        {mStats.meanBrier.toFixed(4)}
                      </span>
                    </div>
                    <div className="p-1.5 rounded bg-[#10151F]">
                      <span className="text-[10px] text-slate-400 block">Log Loss</span>
                      <span className="text-sm font-bold font-mono text-slate-200">
                        {mStats.meanLogLoss.toFixed(4)}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-[10px] text-slate-400 font-mono">
                    <span>
                      Hits: <strong className="text-emerald-400">{mStats.hits}</strong> | Miss: <strong className="text-rose-400">{mStats.misses}</strong> (Zeros: {mStats.zeroLosses})
                    </span>
                    <span>
                      95% CI: [{mStats.wilsonCi95[0]}%, {mStats.wilsonCi95[1]}%]
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Ledger Table */}
          <div className="overflow-x-auto rounded-xl border border-[#232D3F]">
            <table className="w-full text-xs text-left">
              <thead className="bg-[#161D29] text-[10px] text-slate-400 uppercase font-mono border-b border-[#232D3F]">
                <tr>
                  <th className="py-2.5 px-3">Cutoff Target</th>
                  <th className="py-2.5 px-3">Actual Pocket</th>
                  <th className="py-2.5 px-3">Logistic Reg</th>
                  <th className="py-2.5 px-3">Naive Bayes</th>
                  <th className="py-2.5 px-3">GBDT (10 Stumps)</th>
                  <th className="py-2.5 px-3 text-right">Feature Seal Hash</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1A2234] font-mono">
                {evaluationHistory.map((rec) => (
                  <tr key={rec.id} className="hover:bg-slate-800/40 transition-colors">
                    <td className="py-2.5 px-3 font-bold text-slate-200">
                      Spin #{rec.spinNumber}
                    </td>
                    <td className="py-2.5 px-3">
                      {renderPocketBadge(rec.actualPocket, rec.actualColor)} ({rec.actualColor})
                    </td>
                    <td className="py-2.5 px-3">
                      {renderVerdictBadge(rec.evaluations.logistic_regression.verdict)}
                    </td>
                    <td className="py-2.5 px-3">
                      {renderVerdictBadge(rec.evaluations.gaussian_naive_bayes.verdict)}
                    </td>
                    <td className="py-2.5 px-3">
                      {renderVerdictBadge(rec.evaluations.gradient_boosted_trees.verdict)}
                    </td>
                    <td className="py-2.5 px-3 text-right text-slate-400 text-[11px]">
                      {rec.featureHash}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
