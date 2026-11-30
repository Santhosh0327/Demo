import React, { useState } from 'react';
import { useRouletteStore } from '../../store/useRouletteStore';
import {
  COLOR_P3_CONFIG_HASH,
  COLOR_P3_VERSION,
  ColorP3IntegrityReport,
  RAW_EUROPEAN_COLOR_PROBABILITY,
} from '../../engine/colorPhase3/colorPhase3Types';
import { FROZEN_DECISION_THRESHOLDS } from '../../engine/colorPhase3/colorPhase3Calibration';
import {
  computeColorPredictionCycle,
} from '../../engine/colorPrediction/colorPredictionEngine';
import {
  computeMajority50Baseline,
} from '../../engine/colorPhase2/colorPhase2Baseline50';
import {
  computeColorPhase2Candidate,
} from '../../engine/colorPhase2/colorPhase2CandidateEngine';
import {
  generateColorPhase3Candidate,
} from '../../engine/colorPhase3/colorPhase3Engine';
import {
  Play,
  Square,
  Download,
  ShieldCheck,
  Scale,
  Activity,
  Layers,
  FileSpreadsheet,
  FileCode,
  X,
  AlertTriangle,
  Flame,
  Binary,
  Compass,
  Info,
  CheckCircle2,
  ShieldAlert,
} from 'lucide-react';

export const ColorPhase3ValidationPanel: React.FC = () => {
  const {
    spins,
    colorP3ValidationRun,
    startColorP3ValidationRun,
    stopColorP3ValidationRun,
    exportColorP3Validation,
    verifyColorP3Integrity,
  } = useRouletteStore();

  const [activeTab, setActiveTab] = useState<
    'VALIDATION' | 'LATENT_GROUPS' | 'INERTIA' | 'CHECKPOINTS'
  >('VALIDATION');
  const [showIntegrityModal, setShowIntegrityModal] = useState<boolean>(false);
  const [integrityReport, setIntegrityReport] = useState<ColorP3IntegrityReport | null>(null);

  const run = colorP3ValidationRun;
  const isRunActive = run && run.status === 'ACTIVE';
  const targetSpinNumber = (run?.evaluations.length || 0) + 1;

  // Pre-spin preview for the upcoming spin target (strictly verified for fresh cycle alignment)
  const pendingCycle = run?.pendingCycle;
  const isPendingCycleFresh = pendingCycle && pendingCycle.spinNumber === targetSpinNumber;
  const liveP3 = isPendingCycleFresh ? pendingCycle.phase3Output : generateColorPhase3Candidate(spins);
  const liveP1 = isPendingCycleFresh ? { predictedColor: pendingCycle.phase1Prediction } : computeColorPredictionCycle(spins, 'live_p1', targetSpinNumber, []);
  const liveB50 = isPendingCycleFresh ? { prediction: pendingCycle.baseline50Prediction } : computeMajority50Baseline(spins, 'live_b50');
  const liveP2 = isPendingCycleFresh ? { prediction: pendingCycle.phase2Prediction } : computeColorPhase2Candidate(spins, 'live_p2');

  const rawRefPct = (RAW_EUROPEAN_COLOR_PROBABILITY * 100).toFixed(2);

  // Phase-3 Gating & Diagnostic Explanations (Strictly Read-Only Analysis)
  const actualMargin = Number(Math.abs(liveP3.pRed - 0.5).toFixed(4));
  const requiredMarginThreshold = FROZEN_DECISION_THRESHOLDS.noSignalMarginThreshold;
  const maxUncertaintyThreshold = FROZEN_DECISION_THRESHOLDS.noSignalMaxUncertainty;
  const minHistoryThreshold = FROZEN_DECISION_THRESHOLDS.minHistoryLength;
  const minEvidenceThreshold = FROZEN_DECISION_THRESHOLDS.minIndependentEvidenceForSignal;

  const noSignalReasons: string[] = [];
  if (liveP3.predictedColor === 'NO_SIGNAL') {
    if (spins.length < minHistoryThreshold) {
      noSignalReasons.push(
        `Warmup Incomplete: Current pre-spin history (${spins.length} spins) is below the minimum required warmup window (${minHistoryThreshold} spins).`
      );
    }
    if (actualMargin < requiredMarginThreshold) {
      noSignalReasons.push(
        `Insufficient Margin: Calculated decision margin is ${(actualMargin * 100).toFixed(2)}% (|${(liveP3.pRed * 100).toFixed(1)}% - 50%|), which is below the required ${(requiredMarginThreshold * 100).toFixed(2)}% threshold. The observed directional bias is indistinguishable from Bernoulli noise.`
      );
    }
    if (liveP3.uncertainty > maxUncertaintyThreshold) {
      noSignalReasons.push(
        `High Uncertainty: Composite model uncertainty (${(liveP3.uncertainty * 100).toFixed(1)}%) exceeds the maximum safety ceiling (${(maxUncertaintyThreshold * 100).toFixed(1)}%).`
      );
    }
    if (liveP3.effectiveIndependentEvidenceCount < minEvidenceThreshold) {
      noSignalReasons.push(
        `Weak Agreement: Effective independent agreeing evidence groups (${liveP3.effectiveIndependentEvidenceCount}) are below the minimum required agreement (${minEvidenceThreshold} groups).`
      );
    }
  }

  // Last successful evaluations
  const evaluationsList = run?.evaluations || [];
  const lastSettledEval = evaluationsList.length > 0 ? evaluationsList[evaluationsList.length - 1] : null;
  const lastHitEval = evaluationsList.slice().reverse().find((e) => e.phase3Result === 'HIT') || null;

  const handleVerifyIntegrity = () => {
    const rep = verifyColorP3Integrity();
    setIntegrityReport(rep);
    setShowIntegrityModal(true);
  };

  const getSignalBadgeClass = (signal: string) => {
    switch (signal) {
      case 'HIGH_EVIDENCE':
        return 'bg-purple-500/20 text-purple-300 border border-purple-500/40 font-bold';
      case 'MODERATE_EVIDENCE':
        return 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 font-semibold';
      case 'LOW_EVIDENCE':
        return 'bg-blue-500/20 text-blue-300 border border-blue-500/40 font-medium';
      case 'NO_SIGNAL':
      default:
        return 'bg-slate-700 text-slate-300 border border-slate-600 font-medium';
    }
  };

  const getColorBadgeClass = (color: string) => {
    switch (color) {
      case 'RED':
        return 'bg-red-500/20 text-red-400 border border-red-500/40 font-black';
      case 'BLACK':
        return 'bg-slate-800 text-slate-200 border border-slate-600 font-black';
      case 'NO_SIGNAL':
      default:
        return 'bg-slate-800/60 text-slate-400 border border-slate-700 font-medium';
    }
  };

  return (
    <div className="bg-slate-900 border-2 border-indigo-500/50 rounded-xl p-5 shadow-2xl text-slate-100 mb-6 relative">
      {/* Top Banner */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-800">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-indigo-500/20 text-indigo-400 rounded-lg border border-indigo-500/40">
            <Compass className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-bold text-slate-100">Color Phase-3 Research Engine</h2>
              <span className="px-2 py-0.5 text-xs font-semibold rounded bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                v{COLOR_P3_VERSION}
              </span>
              <span className="px-2 py-0.5 text-xs font-mono font-bold rounded bg-indigo-950 text-indigo-300 border border-indigo-500/50">
                FROZEN BLIND VALIDATION
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1">
              <span>Run ID: <strong className="font-mono text-slate-300">{run?.id || 'None active'}</strong></span>
              <span>•</span>
              <span>Config Hash: <strong className="font-mono text-slate-300">{COLOR_P3_CONFIG_HASH}</strong></span>
              <span>•</span>
              <span>Status: <strong className={isRunActive ? 'text-emerald-400' : 'text-amber-400'}>{run?.status || 'NOT_STARTED'}</strong></span>
              <span>•</span>
              <span>Ref Prob: {rawRefPct}%</span>
            </p>
          </div>
        </div>

        {/* Validation Run Controls */}
        <div className="flex flex-wrap items-center gap-2">
          {!isRunActive ? (
            <button
              onClick={() => startColorP3ValidationRun()}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded text-xs font-bold transition shadow-lg shadow-indigo-600/30"
            >
              <Play className="w-3.5 h-3.5" /> Start Phase-3 Validation (Spin #1)
            </button>
          ) : (
            <button
              onClick={() => stopColorP3ValidationRun()}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-rose-600 hover:bg-rose-500 text-white rounded text-xs font-semibold transition"
            >
              <Square className="w-3.5 h-3.5" /> Stop Validation
            </button>
          )}

          <button
            onClick={handleVerifyIntegrity}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded text-xs font-medium transition"
          >
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" /> Verify Integrity
          </button>

          <div className="flex items-center border border-slate-700 rounded overflow-hidden">
            <button
              onClick={() => exportColorP3Validation('json')}
              className="px-2 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs flex items-center gap-1 border-r border-slate-700"
              title="Export Full JSON"
            >
              <Download className="w-3 h-3 text-indigo-400" /> JSON
            </button>
            <button
              onClick={() => exportColorP3Validation('csv')}
              className="px-2 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs flex items-center gap-1 border-r border-slate-700"
              title="Export Evaluations CSV"
            >
              <FileSpreadsheet className="w-3 h-3 text-emerald-400" /> CSV
            </button>
            <button
              onClick={() => exportColorP3Validation('summary_md')}
              className="px-2 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs flex items-center gap-1"
              title="Export Markdown Summary"
            >
              <FileCode className="w-3 h-3 text-amber-400" /> MD
            </button>
          </div>
        </div>
      </div>

      {/* Primary Status Banner & Counters */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3 my-4">
        <div className="bg-slate-800/80 p-3 rounded-lg border border-slate-700/60">
          <span className="text-[11px] text-slate-400 uppercase font-semibold">Target Spin</span>
          <div className="text-xl font-mono font-black text-indigo-400">#{targetSpinNumber}</div>
        </div>
        <div className="bg-slate-800/80 p-3 rounded-lg border border-slate-700/60">
          <span className="text-[11px] text-slate-400 uppercase font-semibold">Opportunities</span>
          <div className="text-xl font-mono font-bold text-slate-200">{run?.totalOpportunities || 0}</div>
        </div>
        <div className="bg-slate-800/80 p-3 rounded-lg border border-slate-700/60">
          <span className="text-[11px] text-slate-400 uppercase font-semibold">Issued</span>
          <div className="text-xl font-mono font-bold text-slate-200">{run?.phase3Stats.predictions || 0}</div>
        </div>
        <div className="bg-slate-800/80 p-3 rounded-lg border border-emerald-500/30">
          <span className="text-[11px] text-emerald-400 uppercase font-semibold">HIT</span>
          <div className="text-xl font-mono font-black text-emerald-400">{run?.phase3Stats.hits || 0}</div>
        </div>
        <div className="bg-slate-800/80 p-3 rounded-lg border border-rose-500/30">
          <span className="text-[11px] text-rose-400 uppercase font-semibold">MISS</span>
          <div className="text-xl font-mono font-black text-rose-400">{run?.phase3Stats.misses || 0}</div>
        </div>
        <div className="bg-slate-800/80 p-3 rounded-lg border border-slate-700/60">
          <span className="text-[11px] text-slate-400 uppercase font-semibold">NO_SIGNAL</span>
          <div className="text-xl font-mono font-bold text-slate-400">{run?.phase3Stats.noSignalCount || 0}</div>
        </div>
        <div className="bg-slate-800/80 p-3 rounded-lg border border-indigo-500/30">
          <span className="text-[11px] text-indigo-400 uppercase font-semibold">Accuracy</span>
          <div className="text-xl font-mono font-black text-indigo-300">
            {run && run.phase3Stats.predictions > 0
              ? `${(run.phase3Stats.accuracy * 100).toFixed(2)}%`
              : 'N/A'}
          </div>
        </div>
        <div className="bg-slate-800/80 p-3 rounded-lg border border-slate-700/60">
          <span className="text-[11px] text-slate-400 uppercase font-semibold">Coverage</span>
          <div className="text-xl font-mono font-bold text-slate-200">
            {run && run.totalOpportunities > 0
              ? `${(run.phase3Stats.coverage * 100).toFixed(1)}%`
              : 'N/A'}
          </div>
        </div>
      </div>

      {/* Transparent Directional & Outcome Breakdown */}
      {run && run.totalOpportunities > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 my-3 text-xs font-mono">
          <div className="bg-red-950/20 border border-red-500/30 p-2.5 rounded-lg">
            <span className="text-[10px] text-red-400 uppercase font-sans font-bold block mb-1">RED Direction</span>
            <div className="text-slate-200">
              Hits: <strong className="text-emerald-400">{run.phase3Stats.redHits || 0}</strong> / {run.phase3Stats.redPredictions || 0}
            </div>
            <div className="text-slate-400 text-[11px] mt-0.5">
              Acc: <strong className="text-red-300">{run.phase3Stats.redPredictions ? `${((run.phase3Stats.redAccuracy || 0) * 100).toFixed(1)}%` : 'N/A'}</strong>
            </div>
          </div>
          <div className="bg-slate-800/40 border border-slate-600/40 p-2.5 rounded-lg">
            <span className="text-[10px] text-slate-300 uppercase font-sans font-bold block mb-1">BLACK Direction</span>
            <div className="text-slate-200">
              Hits: <strong className="text-emerald-400">{run.phase3Stats.blackHits || 0}</strong> / {run.phase3Stats.blackPredictions || 0}
            </div>
            <div className="text-slate-400 text-[11px] mt-0.5">
              Acc: <strong className="text-slate-300">{run.phase3Stats.blackPredictions ? `${((run.phase3Stats.blackAccuracy || 0) * 100).toFixed(1)}%` : 'N/A'}</strong>
            </div>
          </div>
          <div className="bg-emerald-950/20 border border-emerald-500/30 p-2.5 rounded-lg">
            <span className="text-[10px] text-emerald-400 uppercase font-sans font-bold block mb-1">GREEN Outcomes</span>
            <div className="text-slate-200">
              Count: <strong className="text-emerald-400">{run.phase3Stats.greenCount || 0}</strong>
            </div>
            <div className="text-slate-400 text-[11px] mt-0.5">
              0 / 00 (Evaluates to MISS)
            </div>
          </div>
          <div className="bg-slate-800/40 border border-slate-700/60 p-2.5 rounded-lg">
            <span className="text-[10px] text-slate-400 uppercase font-sans font-bold block mb-1">Abstained</span>
            <div className="text-slate-200">
              Count: <strong className="text-slate-300">{run.phase3Stats.noSignalCount || 0}</strong>
            </div>
            <div className="text-slate-400 text-[11px] mt-0.5">
              Gated by evidence/margin
            </div>
          </div>
        </div>
      )}

      {/* Active Frozen Pre-Spin Forecast Box (Cycle #(N+1)) */}
      <div className="bg-indigo-950/40 border border-indigo-500/40 rounded-xl p-4 mb-5 shadow-inner">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-indigo-500/20">
          <div className="flex items-center gap-2">
            <Flame className="w-4 h-4 text-amber-400" />
            <span className="text-xs font-bold text-indigo-200 uppercase tracking-wide">
              Frozen Pre-Spin Forecast for Spin #{targetSpinNumber}
            </span>
            <span className="px-1.5 py-0.5 rounded text-[10px] bg-indigo-500/20 text-indigo-300 font-mono">
              Strictly Pre-Spin T-1 Context
            </span>
          </div>
          <div className="text-xs text-indigo-300 font-mono">
            Support: <strong className="text-white">{spins.length} spins</strong>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 pt-3">
          <div className="bg-slate-900/80 p-3 rounded-lg border border-indigo-500/30">
            <span className="text-[10px] text-slate-400 uppercase font-bold">Predicted Color</span>
            <div className="mt-1">
              <span className={`px-2.5 py-1 rounded text-sm inline-block ${getColorBadgeClass(liveP3.predictedColor)}`}>
                {liveP3.predictedColor}
              </span>
            </div>
          </div>
          <div className="bg-slate-900/80 p-3 rounded-lg border border-indigo-500/30">
            <span className="text-[10px] text-slate-400 uppercase font-bold">Signal Level</span>
            <div className="mt-1">
              <span className={`px-2 py-0.5 rounded text-xs inline-block ${getSignalBadgeClass(liveP3.signalLevel)}`}>
                {liveP3.signalLevel}
              </span>
            </div>
          </div>
          <div className="bg-slate-900/80 p-3 rounded-lg border border-indigo-500/30">
            <span className="text-[10px] text-slate-400 uppercase font-bold">Estimated Probability</span>
            <div className="text-lg font-mono font-black text-amber-300 mt-0.5">
              {(liveP3.estimatedProbability * 100).toFixed(2)}%
            </div>
            <div className="text-[10px] text-slate-400 font-mono">
              P(R): {(liveP3.pRed * 100).toFixed(1)}% | P(B): {(liveP3.pBlack * 100).toFixed(1)}%
            </div>
          </div>
          <div className="bg-slate-900/80 p-3 rounded-lg border border-indigo-500/30">
            <span className="text-[10px] text-slate-400 uppercase font-bold">Uncertainty</span>
            <div className="text-lg font-mono font-bold text-slate-200 mt-0.5">
              {(liveP3.uncertainty * 100).toFixed(1)}%
            </div>
            <div className="text-[10px] text-slate-400">
              {liveP3.uncertainty <= 0.22 ? 'Low Risk' : liveP3.uncertainty <= 0.35 ? 'Moderate Risk' : 'High Risk'}
            </div>
          </div>
          <div className="bg-slate-900/80 p-3 rounded-lg border border-indigo-500/30">
            <span className="text-[10px] text-slate-400 uppercase font-bold">Independent Evidence</span>
            <div className="text-lg font-mono font-black text-indigo-300 mt-0.5">
              {liveP3.effectiveIndependentEvidenceCount} / 5
            </div>
            <div className="text-[10px] text-slate-400">Non-Redundant Latent Groups</div>
          </div>
        </div>

        {/* Phase-3 Detailed Gating & NO_SIGNAL Diagnostic Panel */}
        <div className="mt-4 pt-4 border-t border-indigo-500/20 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-amber-400" />
              <span className="text-xs font-bold text-slate-200 uppercase tracking-wider">
                Phase-3 Engine Gating Diagnostics & Safety Audit
              </span>
            </div>
            <div className="flex items-center gap-3 text-[11px] font-mono">
              <span className="text-slate-400">
                Engine Status:{' '}
                <strong className={isRunActive ? 'text-emerald-400' : 'text-amber-400'}>
                  {run?.status || 'NOT_STARTED'}
                </strong>
              </span>
              <span>•</span>
              <span className="text-slate-400">
                Version: <strong className="text-slate-200">v{COLOR_P3_VERSION}</strong>
              </span>
              <span>•</span>
              <span className="text-slate-400">
                Config: <strong className="text-slate-300">{COLOR_P3_CONFIG_HASH}</strong>
              </span>
            </div>
          </div>

          {/* Probabilities, Margin & Uncertainty Metrics Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs font-mono">
            <div className="p-2.5 rounded-lg bg-slate-900/90 border border-slate-700/60">
              <span className="text-[10px] text-slate-400 uppercase font-sans font-bold block mb-1">
                Calculated Color Probabilities
              </span>
              <div className="text-slate-200">
                P(RED): <strong className="text-red-400 font-bold">{(liveP3.pRed * 100).toFixed(2)}%</strong>
              </div>
              <div className="text-slate-200 mt-0.5">
                P(BLACK): <strong className="text-slate-300 font-bold">{(liveP3.pBlack * 100).toFixed(2)}%</strong>
              </div>
            </div>

            <div className="p-2.5 rounded-lg bg-slate-900/90 border border-slate-700/60">
              <span className="text-[10px] text-slate-400 uppercase font-sans font-bold block mb-1">
                Decision Margin (|P - 50%|)
              </span>
              <div className={`font-bold ${actualMargin >= requiredMarginThreshold ? 'text-emerald-400' : 'text-amber-400'}`}>
                {(actualMargin * 100).toFixed(2)}%
              </div>
              <div className="text-[10px] text-slate-400 mt-0.5">
                Required Margin: <strong>{(requiredMarginThreshold * 100).toFixed(2)}%</strong>
              </div>
            </div>

            <div className="p-2.5 rounded-lg bg-slate-900/90 border border-slate-700/60">
              <span className="text-[10px] text-slate-400 uppercase font-sans font-bold block mb-1">
                Composite Uncertainty
              </span>
              <div className={`font-bold ${liveP3.uncertainty <= maxUncertaintyThreshold ? 'text-emerald-400' : 'text-rose-400'}`}>
                {(liveP3.uncertainty * 100).toFixed(1)}%
              </div>
              <div className="text-[10px] text-slate-400 mt-0.5">
                Ceiling: <strong>{(maxUncertaintyThreshold * 100).toFixed(1)}%</strong>
              </div>
            </div>

            <div className="p-2.5 rounded-lg bg-slate-900/90 border border-slate-700/60">
              <span className="text-[10px] text-slate-400 uppercase font-sans font-bold block mb-1">
                Last Successful Evaluation
              </span>
              {lastHitEval ? (
                <div>
                  <div className="text-emerald-400 font-bold">
                    Spin #{lastHitEval.spinNumber}: Pocket {lastHitEval.actualPocket} (HIT)
                  </div>
                  <div className="text-[10px] text-slate-400 mt-0.5 truncate">
                    Predicted: {lastHitEval.phase3Prediction} ({lastHitEval.actualColor})
                  </div>
                </div>
              ) : lastSettledEval ? (
                <div>
                  <div className="text-slate-300 font-bold">
                    Spin #{lastSettledEval.spinNumber}: Pocket {lastSettledEval.actualPocket}
                  </div>
                  <div className="text-[10px] text-slate-400 mt-0.5">
                    Signal: {lastSettledEval.phase3Prediction}
                  </div>
                </div>
              ) : (
                <div className="text-slate-500 italic text-[11px]">No evaluations yet</div>
              )}
            </div>
          </div>

          {/* Exact NO_SIGNAL Reason Banner */}
          {liveP3.predictedColor === 'NO_SIGNAL' ? (
            <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/30 text-xs space-y-1.5">
              <div className="flex items-center gap-2 font-bold text-amber-300">
                <Info className="w-4 h-4 text-amber-400 shrink-0" />
                <span>Exact Reason for NO_SIGNAL Abstention (Defensive Safety Thresholds):</span>
              </div>
              <ul className="list-disc list-inside space-y-1 text-slate-300 text-[11px] font-sans pl-1">
                {noSignalReasons.map((reason, idx) => (
                  <li key={idx} className="leading-relaxed">
                    {reason}
                  </li>
                ))}
              </ul>
              <div className="text-[10px] text-amber-400/90 font-mono pt-1 border-t border-amber-500/20">
                Zero lookahead active. The model refuses to issue reckless predictions when the directional edge is indistinguishable from fair Bernoulli wheel fluctuations.
              </div>
            </div>
          ) : (
            <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-xs flex items-center gap-2 text-emerald-300">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>
                <strong>Actionable Prediction Approved:</strong> Calibrated decision margin ({(actualMargin * 100).toFixed(2)}%) satisfies the {(requiredMarginThreshold * 100).toFixed(2)}% requirement and uncertainty ({(liveP3.uncertainty * 100).toFixed(1)}%) is within safe tolerance.
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-slate-800 gap-1 mb-4">
        <button
          onClick={() => setActiveTab('VALIDATION')}
          className={`px-4 py-2 text-xs font-bold rounded-t-lg transition flex items-center gap-1.5 ${
            activeTab === 'VALIDATION'
              ? 'bg-indigo-600/30 text-indigo-300 border-b-2 border-indigo-500'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <Scale className="w-3.5 h-3.5" /> 4-Way Competitor Scoreboard
        </button>
        <button
          onClick={() => setActiveTab('LATENT_GROUPS')}
          className={`px-4 py-2 text-xs font-bold rounded-t-lg transition flex items-center gap-1.5 ${
            activeTab === 'LATENT_GROUPS'
              ? 'bg-indigo-600/30 text-indigo-300 border-b-2 border-indigo-500'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <Layers className="w-3.5 h-3.5" /> Latent Evidence Groups
        </button>
        <button
          onClick={() => setActiveTab('INERTIA')}
          className={`px-4 py-2 text-xs font-bold rounded-t-lg transition flex items-center gap-1.5 ${
            activeTab === 'INERTIA'
              ? 'bg-indigo-600/30 text-indigo-300 border-b-2 border-indigo-500'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <Activity className="w-3.5 h-3.5" /> Anti-Inertia & Calibration
        </button>
        <button
          onClick={() => setActiveTab('CHECKPOINTS')}
          className={`px-4 py-2 text-xs font-bold rounded-t-lg transition flex items-center gap-1.5 ${
            activeTab === 'CHECKPOINTS'
              ? 'bg-indigo-600/30 text-indigo-300 border-b-2 border-indigo-500'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <Binary className="w-3.5 h-3.5" /> Checkpoints (25-200)
        </button>
      </div>

      {/* Tab 1: 4-Way Competitor Comparison Scoreboard */}
      {activeTab === 'VALIDATION' && (
        <div className="space-y-4">
          <div className="overflow-x-auto rounded-lg border border-slate-800">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-800/80 text-slate-300 uppercase font-mono text-[11px] border-b border-slate-700">
                <tr>
                  <th className="p-3">Competitor Engine</th>
                  <th className="p-3 text-center">Next Forecast</th>
                  <th className="p-3 text-center">Issued</th>
                  <th className="p-3 text-center">HIT</th>
                  <th className="p-3 text-center">MISS</th>
                  <th className="p-3 text-center">No Signal</th>
                  <th className="p-3 text-center">Accuracy</th>
                  <th className="p-3 text-center">Coverage</th>
                  <th className="p-3 text-center">Diff vs Ref</th>
                  <th className="p-3 text-center">Wilson 95% CI</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60 font-mono">
                {/* Competitor A: Phase-1 */}
                <tr className="hover:bg-slate-800/40">
                  <td className="p-3 font-sans">
                    <div className="font-bold text-slate-200">Phase-1 Engine</div>
                    <div className="text-[10px] text-slate-500">Multi-family weighted Bayesian</div>
                  </td>
                  <td className="p-3 text-center">
                    <span className={`px-2 py-0.5 rounded text-xs ${getColorBadgeClass(liveP1.predictedColor)}`}>
                      {liveP1.predictedColor}
                    </span>
                  </td>
                  <td className="p-3 text-center text-slate-300">{run?.phase1Stats.predictions || 0}</td>
                  <td className="p-3 text-center text-emerald-400 font-bold">{run?.phase1Stats.hits || 0}</td>
                  <td className="p-3 text-center text-rose-400 font-bold">{run?.phase1Stats.misses || 0}</td>
                  <td className="p-3 text-center text-slate-400">{run?.phase1Stats.noSignalCount || 0}</td>
                  <td className="p-3 text-center font-bold text-slate-200">
                    {run && run.phase1Stats.predictions > 0 ? `${(run.phase1Stats.accuracy * 100).toFixed(2)}%` : 'N/A'}
                  </td>
                  <td className="p-3 text-center text-slate-300">
                    {run && run.totalOpportunities > 0 ? `${(run.phase1Stats.coverage * 100).toFixed(1)}%` : 'N/A'}
                  </td>
                  <td className="p-3 text-center text-slate-400">
                    {run && run.phase1Stats.predictions > 0
                      ? `${run.phase1Stats.diffVsReferencePp > 0 ? '+' : ''}${run.phase1Stats.diffVsReferencePp}%`
                      : 'N/A'}
                  </td>
                  <td className="p-3 text-center text-slate-400 text-[10px]">
                    {run && run.phase1Stats.predictions > 0
                      ? `[${(run.phase1Stats.wilsonCi95[0] * 100).toFixed(1)}%, ${(run.phase1Stats.wilsonCi95[1] * 100).toFixed(1)}%]`
                      : 'N/A'}
                  </td>
                </tr>

                {/* Competitor B: Baseline 50 */}
                <tr className="hover:bg-slate-800/40">
                  <td className="p-3 font-sans">
                    <div className="font-bold text-slate-200">Baseline 50</div>
                    <div className="text-[10px] text-slate-500">50-Spin majority vote</div>
                  </td>
                  <td className="p-3 text-center">
                    <span className={`px-2 py-0.5 rounded text-xs ${getColorBadgeClass(liveB50.prediction)}`}>
                      {liveB50.prediction}
                    </span>
                  </td>
                  <td className="p-3 text-center text-slate-300">{run?.baseline50Stats.predictions || 0}</td>
                  <td className="p-3 text-center text-emerald-400 font-bold">{run?.baseline50Stats.hits || 0}</td>
                  <td className="p-3 text-center text-rose-400 font-bold">{run?.baseline50Stats.misses || 0}</td>
                  <td className="p-3 text-center text-slate-400">{run?.baseline50Stats.noSignalCount || 0}</td>
                  <td className="p-3 text-center font-bold text-slate-200">
                    {run && run.baseline50Stats.predictions > 0 ? `${(run.baseline50Stats.accuracy * 100).toFixed(2)}%` : 'N/A'}
                  </td>
                  <td className="p-3 text-center text-slate-300">
                    {run && run.totalOpportunities > 0 ? `${(run.baseline50Stats.coverage * 100).toFixed(1)}%` : 'N/A'}
                  </td>
                  <td className="p-3 text-center text-slate-400">
                    {run && run.baseline50Stats.predictions > 0
                      ? `${run.baseline50Stats.diffVsReferencePp > 0 ? '+' : ''}${run.baseline50Stats.diffVsReferencePp}%`
                      : 'N/A'}
                  </td>
                  <td className="p-3 text-center text-slate-400 text-[10px]">
                    {run && run.baseline50Stats.predictions > 0
                      ? `[${(run.baseline50Stats.wilsonCi95[0] * 100).toFixed(1)}%, ${(run.baseline50Stats.wilsonCi95[1] * 100).toFixed(1)}%]`
                      : 'N/A'}
                  </td>
                </tr>

                {/* Competitor C: Frozen Phase-2 */}
                <tr className="hover:bg-slate-800/40">
                  <td className="p-3 font-sans">
                    <div className="font-bold text-slate-200">Frozen Phase-2</div>
                    <div className="text-[10px] text-slate-500">6-family Bayesian candidate</div>
                  </td>
                  <td className="p-3 text-center">
                    <span className={`px-2 py-0.5 rounded text-xs ${getColorBadgeClass(liveP2.prediction)}`}>
                      {liveP2.prediction}
                    </span>
                  </td>
                  <td className="p-3 text-center text-slate-300">{run?.phase2Stats.predictions || 0}</td>
                  <td className="p-3 text-center text-emerald-400 font-bold">{run?.phase2Stats.hits || 0}</td>
                  <td className="p-3 text-center text-rose-400 font-bold">{run?.phase2Stats.misses || 0}</td>
                  <td className="p-3 text-center text-slate-400">{run?.phase2Stats.noSignalCount || 0}</td>
                  <td className="p-3 text-center font-bold text-slate-200">
                    {run && run.phase2Stats.predictions > 0 ? `${(run.phase2Stats.accuracy * 100).toFixed(2)}%` : 'N/A'}
                  </td>
                  <td className="p-3 text-center text-slate-300">
                    {run && run.totalOpportunities > 0 ? `${(run.phase2Stats.coverage * 100).toFixed(1)}%` : 'N/A'}
                  </td>
                  <td className="p-3 text-center text-slate-400">
                    {run && run.phase2Stats.predictions > 0
                      ? `${run.phase2Stats.diffVsReferencePp > 0 ? '+' : ''}${run.phase2Stats.diffVsReferencePp}%`
                      : 'N/A'}
                  </td>
                  <td className="p-3 text-center text-slate-400 text-[10px]">
                    {run && run.phase2Stats.predictions > 0
                      ? `[${(run.phase2Stats.wilsonCi95[0] * 100).toFixed(1)}%, ${(run.phase2Stats.wilsonCi95[1] * 100).toFixed(1)}%]`
                      : 'N/A'}
                  </td>
                </tr>

                {/* Competitor D: Phase-3 Research Engine */}
                <tr className="bg-indigo-950/30 hover:bg-indigo-950/50 border-t-2 border-indigo-500/40">
                  <td className="p-3 font-sans">
                    <div className="font-bold text-indigo-300 flex items-center gap-1.5">
                      ★ Phase-3 Research Engine
                    </div>
                    <div className="text-[10px] text-indigo-400/80">5-Latent non-redundant calibrated logistic</div>
                  </td>
                  <td className="p-3 text-center">
                    <span className={`px-2 py-0.5 rounded text-xs ${getColorBadgeClass(liveP3.predictedColor)}`}>
                      {liveP3.predictedColor}
                    </span>
                  </td>
                  <td className="p-3 text-center text-indigo-200 font-bold">{run?.phase3Stats.predictions || 0}</td>
                  <td className="p-3 text-center text-emerald-400 font-black">{run?.phase3Stats.hits || 0}</td>
                  <td className="p-3 text-center text-rose-400 font-black">{run?.phase3Stats.misses || 0}</td>
                  <td className="p-3 text-center text-slate-400">{run?.phase3Stats.noSignalCount || 0}</td>
                  <td className="p-3 text-center font-black text-indigo-300 text-sm">
                    {run && run.phase3Stats.predictions > 0 ? `${(run.phase3Stats.accuracy * 100).toFixed(2)}%` : 'N/A'}
                  </td>
                  <td className="p-3 text-center text-indigo-200 font-bold">
                    {run && run.totalOpportunities > 0 ? `${(run.phase3Stats.coverage * 100).toFixed(1)}%` : 'N/A'}
                  </td>
                  <td className="p-3 text-center text-indigo-300">
                    {run && run.phase3Stats.predictions > 0
                      ? `${run.phase3Stats.diffVsReferencePp > 0 ? '+' : ''}${run.phase3Stats.diffVsReferencePp}%`
                      : 'N/A'}
                  </td>
                  <td className="p-3 text-center text-indigo-300 text-[10px]">
                    {run && run.phase3Stats.predictions > 0
                      ? `[${(run.phase3Stats.wilsonCi95[0] * 100).toFixed(1)}%, ${(run.phase3Stats.wilsonCi95[1] * 100).toFixed(1)}%]`
                      : 'N/A'}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Signal Level Breakdown for Phase-3 */}
          <div className="bg-slate-800/40 rounded-lg p-4 border border-slate-700/60">
            <h4 className="text-xs font-bold uppercase text-slate-300 mb-3 flex items-center gap-2">
              Phase-3 Signal-Level Calibration Breakdown
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 font-mono text-xs">
              <div className="bg-slate-900/60 p-3 rounded border border-purple-500/30">
                <span className="text-[10px] text-purple-400 uppercase font-bold">HIGH_EVIDENCE</span>
                <div className="text-base font-bold text-slate-100 mt-1">
                  {run?.phase3SignalBreakdown.highEvidence.hits || 0} / {run?.phase3SignalBreakdown.highEvidence.predictions || 0}
                </div>
                <div className="text-[11px] text-purple-300">
                  {run && run.phase3SignalBreakdown.highEvidence.predictions > 0
                    ? `${(run.phase3SignalBreakdown.highEvidence.accuracy * 100).toFixed(1)}%`
                    : 'N/A'}
                </div>
              </div>
              <div className="bg-slate-900/60 p-3 rounded border border-emerald-500/30">
                <span className="text-[10px] text-emerald-400 uppercase font-bold">MODERATE_EVIDENCE</span>
                <div className="text-base font-bold text-slate-100 mt-1">
                  {run?.phase3SignalBreakdown.moderateEvidence.hits || 0} / {run?.phase3SignalBreakdown.moderateEvidence.predictions || 0}
                </div>
                <div className="text-[11px] text-emerald-300">
                  {run && run.phase3SignalBreakdown.moderateEvidence.predictions > 0
                    ? `${(run.phase3SignalBreakdown.moderateEvidence.accuracy * 100).toFixed(1)}%`
                    : 'N/A'}
                </div>
              </div>
              <div className="bg-slate-900/60 p-3 rounded border border-blue-500/30">
                <span className="text-[10px] text-blue-400 uppercase font-bold">LOW_EVIDENCE</span>
                <div className="text-base font-bold text-slate-100 mt-1">
                  {run?.phase3SignalBreakdown.lowEvidence.hits || 0} / {run?.phase3SignalBreakdown.lowEvidence.predictions || 0}
                </div>
                <div className="text-[11px] text-blue-300">
                  {run && run.phase3SignalBreakdown.lowEvidence.predictions > 0
                    ? `${(run.phase3SignalBreakdown.lowEvidence.accuracy * 100).toFixed(1)}%`
                    : 'N/A'}
                </div>
              </div>
              <div className="bg-slate-900/60 p-3 rounded border border-slate-700">
                <span className="text-[10px] text-slate-400 uppercase font-bold">NO_SIGNAL</span>
                <div className="text-base font-bold text-slate-300 mt-1">
                  {run?.phase3SignalBreakdown.noSignal.count || 0} rounds
                </div>
                <div className="text-[11px] text-slate-500">Abstained</div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: Latent Evidence Groups Breakdown */}
      {activeTab === 'LATENT_GROUPS' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {/* Group 1: Short Momentum */}
            <div className="bg-slate-800/60 p-3.5 rounded-lg border border-slate-700">
              <span className="text-[11px] text-slate-400 uppercase font-bold block mb-1">1. Short Momentum</span>
              <div className="text-xs text-slate-300 mb-2">Windows: (w5 + w10) / 2</div>
              <div className="text-lg font-mono font-bold text-slate-100">
                {liveP3.redundancyGroups.shortMomentum.score > 0 ? '+' : ''}
                {liveP3.redundancyGroups.shortMomentum.score}
              </div>
              <div className="text-xs mt-1">
                Observed: <strong className={getColorBadgeClass(liveP3.redundancyGroups.shortMomentum.favoredColor)}>{liveP3.redundancyGroups.shortMomentum.favoredColor}</strong>
              </div>
              <div className="text-xs mt-1 text-slate-400">
                Model Vote: <strong className={getColorBadgeClass(liveP3.redundancyGroups.shortMomentum.modelDirection || liveP3.redundancyGroups.shortMomentum.favoredColor)}>{liveP3.redundancyGroups.shortMomentum.modelDirection || liveP3.redundancyGroups.shortMomentum.favoredColor}</strong>
              </div>
            </div>

            {/* Group 2: Medium Horizon */}
            <div className="bg-slate-800/60 p-3.5 rounded-lg border border-slate-700">
              <span className="text-[11px] text-slate-400 uppercase font-bold block mb-1">2. Medium Horizon</span>
              <div className="text-xs text-slate-300 mb-2">Windows: (w20 + w30) / 2</div>
              <div className="text-lg font-mono font-bold text-slate-100">
                {liveP3.redundancyGroups.mediumHorizon.score > 0 ? '+' : ''}
                {liveP3.redundancyGroups.mediumHorizon.score}
              </div>
              <div className="text-xs mt-1">
                Observed: <strong className={getColorBadgeClass(liveP3.redundancyGroups.mediumHorizon.favoredColor)}>{liveP3.redundancyGroups.mediumHorizon.favoredColor}</strong>
              </div>
              <div className="text-xs mt-1 text-slate-400">
                Model Vote: <strong className={getColorBadgeClass(liveP3.redundancyGroups.mediumHorizon.modelDirection || liveP3.redundancyGroups.mediumHorizon.favoredColor)}>{liveP3.redundancyGroups.mediumHorizon.modelDirection || liveP3.redundancyGroups.mediumHorizon.favoredColor}</strong>
              </div>
            </div>

            {/* Group 3: Long Baseline */}
            <div className="bg-slate-800/60 p-3.5 rounded-lg border border-slate-700">
              <span className="text-[11px] text-slate-400 uppercase font-bold block mb-1">3. Long Baseline</span>
              <div className="text-xs text-slate-300 mb-2">Windows: (w50 + w75 + w100) / 3</div>
              <div className="text-lg font-mono font-bold text-slate-100">
                {liveP3.redundancyGroups.longBaseline.score > 0 ? '+' : ''}
                {liveP3.redundancyGroups.longBaseline.score}
              </div>
              <div className="text-xs mt-1">
                Observed: <strong className={getColorBadgeClass(liveP3.redundancyGroups.longBaseline.favoredColor)}>{liveP3.redundancyGroups.longBaseline.favoredColor}</strong>
              </div>
              <div className="text-xs mt-1 text-slate-400">
                Model Vote: <strong className={getColorBadgeClass(liveP3.redundancyGroups.longBaseline.modelDirection || liveP3.redundancyGroups.longBaseline.favoredColor)}>{liveP3.redundancyGroups.longBaseline.modelDirection || liveP3.redundancyGroups.longBaseline.favoredColor}</strong>
              </div>
            </div>

            {/* Group 4: Divergence */}
            <div className="bg-slate-800/60 p-3.5 rounded-lg border border-slate-700">
              <span className="text-[11px] text-slate-400 uppercase font-bold block mb-1">4. Horizon Divergence</span>
              <div className="text-xs text-slate-300 mb-2">Spread: w10 - w50</div>
              <div className="text-lg font-mono font-bold text-slate-100">
                {liveP3.redundancyGroups.divergence.score > 0 ? '+' : ''}
                {liveP3.redundancyGroups.divergence.score}
              </div>
              <div className="text-xs mt-1">
                Observed: <strong className={getColorBadgeClass(liveP3.redundancyGroups.divergence.favoredColor)}>{liveP3.redundancyGroups.divergence.favoredColor}</strong>
              </div>
              <div className="text-xs mt-1 text-slate-400">
                Model Vote: <strong className={getColorBadgeClass(liveP3.redundancyGroups.divergence.modelDirection || liveP3.redundancyGroups.divergence.favoredColor)}>{liveP3.redundancyGroups.divergence.modelDirection || liveP3.redundancyGroups.divergence.favoredColor}</strong>
              </div>
            </div>

            {/* Group 5: Markov Transition */}
            <div className="bg-slate-800/60 p-3.5 rounded-lg border border-slate-700">
              <span className="text-[11px] text-slate-400 uppercase font-bold block mb-1">5. 1st-Order Transition</span>
              <div className="text-xs text-slate-300 mb-2">Laplace Smoothed Markov</div>
              <div className="text-lg font-mono font-bold text-slate-100">
                {liveP3.redundancyGroups.transition.score > 0 ? '+' : ''}
                {liveP3.redundancyGroups.transition.score}
              </div>
              <div className="text-xs mt-1">
                Observed: <strong className={getColorBadgeClass(liveP3.redundancyGroups.transition.favoredColor)}>{liveP3.redundancyGroups.transition.favoredColor}</strong>
              </div>
              <div className="text-xs mt-1 text-slate-400">
                Model Vote: <strong className={getColorBadgeClass(liveP3.redundancyGroups.transition.modelDirection || liveP3.redundancyGroups.transition.favoredColor)}>{liveP3.redundancyGroups.transition.modelDirection || liveP3.redundancyGroups.transition.favoredColor}</strong>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tab 3: Anti-Inertia & Calibration */}
      {activeTab === 'INERTIA' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="bg-slate-800/60 p-3 rounded-lg border border-slate-700 font-mono">
              <span className="text-[11px] text-slate-400 uppercase font-sans">Brier Score</span>
              <div className="text-xl font-bold text-amber-300 mt-0.5">{run?.brierScore || 0}</div>
              <span className="text-[10px] text-slate-500 font-sans">Target &le; 0.250</span>
            </div>
            <div className="bg-slate-800/60 p-3 rounded-lg border border-slate-700 font-mono">
              <span className="text-[11px] text-slate-400 uppercase font-sans">Prediction Entropy</span>
              <div className="text-xl font-bold text-indigo-300 mt-0.5">{run?.antiInertiaDiagnostics.predictionEntropy || 1.0}</div>
              <span className="text-[10px] text-slate-500 font-sans">Max = 1.000</span>
            </div>
            <div className="bg-slate-800/60 p-3 rounded-lg border border-slate-700 font-mono">
              <span className="text-[11px] text-slate-400 uppercase font-sans">Repeat / Switch Rate</span>
              <div className="text-xl font-bold text-slate-200 mt-0.5">
                {((run?.antiInertiaDiagnostics.repeatRate || 0) * 100).toFixed(0)}% / {((run?.antiInertiaDiagnostics.switchRate || 0) * 100).toFixed(0)}%
              </div>
              <span className="text-[10px] text-slate-500 font-sans">Directional Transitions</span>
            </div>
            <div className="bg-slate-800/60 p-3 rounded-lg border border-slate-700 font-mono">
              <span className="text-[11px] text-slate-400 uppercase font-sans">Max Consecutive Streaks</span>
              <div className="text-xl font-bold text-slate-200 mt-0.5">
                R: {run?.antiInertiaDiagnostics.longestRedStreak || 0} | B: {run?.antiInertiaDiagnostics.longestBlackStreak || 0}
              </div>
              <span className="text-[10px] text-slate-500 font-sans">Prediction Run Length</span>
            </div>
          </div>
        </div>
      )}

      {/* Tab 4: Checkpoints */}
      {activeTab === 'CHECKPOINTS' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
            {[25, 50, 100, 150, 200].map((m) => {
              const cp = run?.checkpoints.find((c) => c.milestone === m);
              const reached = !!cp;
              return (
                <div
                  key={m}
                  className={`p-3.5 rounded-lg border ${
                    reached
                      ? 'bg-indigo-950/40 border-indigo-500/60 text-slate-100'
                      : 'bg-slate-800/30 border-slate-700/50 text-slate-400'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs font-bold font-mono">Spin #{m}</span>
                    <span className={`text-[10px] px-1.5 py-0.2 rounded font-bold ${reached ? 'bg-emerald-500/20 text-emerald-300' : 'bg-slate-700 text-slate-400'}`}>
                      {reached ? 'REACHED' : 'PENDING'}
                    </span>
                  </div>
                  {reached && cp ? (
                    <div className="text-[11px] font-mono space-y-0.5 mt-2">
                      <div>Phase-3 Acc: <strong className="text-indigo-300">{(cp.phase3.accuracy * 100).toFixed(1)}%</strong></div>
                      <div>Coverage: {(cp.phase3.coverage * 100).toFixed(1)}%</div>
                      <div>Brier: {cp.brierScore}</div>
                    </div>
                  ) : (
                    <div className="text-[11px] italic text-slate-500 mt-2">Awaiting validation milestone</div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Integrity Audit Modal */}
      {showIntegrityModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-xl max-w-lg w-full p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-emerald-400" />
                <h3 className="font-bold text-slate-100">Color Phase-3 Integrity Audit</h3>
              </div>
              <button onClick={() => setShowIntegrityModal(false)} className="text-slate-400 hover:text-slate-200">
                <X className="w-4 h-4" />
              </button>
            </div>
            {integrityReport ? (
              <div className="space-y-3 text-xs font-mono">
                <div className={`p-3 rounded-lg border ${integrityReport.isCleanAndValid ? 'bg-emerald-950/40 border-emerald-500/50 text-emerald-300' : 'bg-rose-950/40 border-rose-500/50 text-rose-300'}`}>
                  {integrityReport.summary}
                </div>
                <div className="grid grid-cols-2 gap-2 text-slate-300 bg-slate-800/40 p-3 rounded">
                  <div>Run ID: {integrityReport.runId}</div>
                  <div>Status: {integrityReport.status}</div>
                  <div>Settled Evals: {integrityReport.evaluationsCount}</div>
                  <div>Frozen Cycles: {integrityReport.cyclesCount}</div>
                  <div>Starting History: {integrityReport.startingHistoryLength}</div>
                  <div>Fresh Spins: {integrityReport.freshSpinsCount}</div>
                  <div>Future Leakage: <strong className={integrityReport.futureLeakageDetected ? 'text-rose-400' : 'text-emerald-400'}>{integrityReport.futureLeakageDetected ? 'DETECTED' : 'NONE'}</strong></div>
                  <div>All Aligned: <strong className={integrityReport.competitorAlignment.allEvaluationsAligned ? 'text-emerald-400' : 'text-rose-400'}>{integrityReport.competitorAlignment.allEvaluationsAligned ? 'YES' : 'NO'}</strong></div>
                </div>
              </div>
            ) : (
              <div className="text-xs text-slate-400">No active run to audit.</div>
            )}
            <div className="flex justify-end pt-2">
              <button
                onClick={() => setShowIntegrityModal(false)}
                className="px-4 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded text-xs font-medium"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
