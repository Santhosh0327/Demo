import React, { useState } from 'react';
import { useRouletteStore } from '../../store/useRouletteStore';
import {
  COLOR_P2_CONFIG_HASH,
  COLOR_P2_VERSION,
  ColorP2IntegrityReport,
  RAW_EUROPEAN_COLOR_PROBABILITY,
} from '../../engine/colorPhase2/colorPhase2Types';
import {
  computeColorPhase2Candidate,
} from '../../engine/colorPhase2/colorPhase2CandidateEngine';
import {
  computeMajority50Baseline,
} from '../../engine/colorPhase2/colorPhase2Baseline50';
import {
  computeColorPredictionCycle,
} from '../../engine/colorPrediction/colorPredictionEngine';
import {
  Play,
  Square,
  Download,
  Lock,
  Layers,
  FileSpreadsheet,
  FileCode,
  ShieldCheck,
  Scale,
  Activity,
  Info,
  Archive,
  CheckCircle,
  X,
  AlertTriangle,
} from 'lucide-react';

export const ColorPhase2ValidationPanel: React.FC = () => {
  const {
    spins,
    colorP2ValidationRun,
    diagnosticColorP2Run,
    startColorP2ValidationRun,
    stopColorP2ValidationRun,
    exportColorP2Validation,
    verifyColorP2Integrity,
  } = useRouletteStore();

  const [activeTab, setActiveTab] = useState<
    'VALIDATION' | 'SIGNALS' | 'CHECKPOINTS' | 'RESEARCH_CONTEXT' | 'PREVIOUS_RUNS'
  >('VALIDATION');
  const [showIntegrityModal, setShowIntegrityModal] = useState<boolean>(false);
  const [integrityReport, setIntegrityReport] = useState<ColorP2IntegrityReport | null>(null);

  const run = colorP2ValidationRun;
  const isRunActive = run && run.status === 'ACTIVE';
  const targetSpinNumber = (run?.evaluations.length || 0) + 1;

  // Compute live next-spin predictions across all three competitors for preview
  const liveP1 = computeColorPredictionCycle(spins, run?.id || 'live_p1', (run?.evaluations.length || 0) + 1, []);
  const liveB50 = computeMajority50Baseline(spins, 'live_b50');
  const liveP2 = computeColorPhase2Candidate(spins, 'live_p2');

  const rawRefPct = (RAW_EUROPEAN_COLOR_PROBABILITY * 100).toFixed(4);

  const handleVerifyIntegrity = () => {
    const rep = verifyColorP2Integrity();
    setIntegrityReport(rep);
    setShowIntegrityModal(true);
  };

  return (
    <div className="bg-slate-900 border border-emerald-500/30 rounded-xl p-5 shadow-2xl text-slate-100 mb-6">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-800">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-emerald-500/20 text-emerald-400 rounded-lg border border-emerald-500/40">
            <Scale className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-bold text-slate-100">Color Phase-2 Blind Validation</h2>
              <span className="px-2 py-0.5 text-xs font-semibold rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                v{COLOR_P2_VERSION}
              </span>
              <span className="px-2 py-0.5 text-xs font-mono font-bold rounded bg-emerald-950 text-emerald-300 border border-emerald-500/50">
                CLEAN VALIDATION RUN
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1">
              <span>Run ID: <strong className="font-mono text-slate-300">{run?.id || 'None active'}</strong></span>
              <span>•</span>
              <span>Config Hash: <strong className="font-mono text-slate-300">{COLOR_P2_CONFIG_HASH}</strong></span>
              <span>•</span>
              <span>Config Locked: <strong className="text-emerald-400">YES</strong></span>
              <span>•</span>
              <span>Ref Prob: {rawRefPct}%</span>
            </p>
          </div>
        </div>

        {/* Validation Run Controls */}
        <div className="flex items-center gap-2">
          {run && (
            <button
              onClick={handleVerifyIntegrity}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-sky-600/80 hover:bg-sky-600 text-white text-xs font-semibold rounded-lg transition border border-sky-400/30 shadow"
              title="Run read-only forensic verification audit"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              Verify Integrity
            </button>
          )}

          {isRunActive ? (
            <>
              <div className="flex items-center gap-1.5 px-3 py-1 bg-emerald-500/10 border border-emerald-500/30 rounded-lg text-emerald-400 text-xs font-semibold animate-pulse">
                <Lock className="w-3.5 h-3.5" />
                <span>VALIDATION RUNNING ({run.evaluations.length} fresh spins evaluated)</span>
              </div>
              <button
                onClick={stopColorP2ValidationRun}
                className="flex items-center gap-1 px-3 py-1.5 bg-rose-600/80 hover:bg-rose-600 text-white text-xs font-semibold rounded-lg transition"
              >
                <Square className="w-3.5 h-3.5" />
                Stop Validation
              </button>
            </>
          ) : (
            <button
              onClick={startColorP2ValidationRun}
              className="flex items-center gap-1.5 px-4 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-lg shadow-lg transition"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              Start Clean Validation Run
            </button>
          )}

          {run && (
            <div className="flex items-center gap-1">
              <button
                onClick={() => exportColorP2Validation('json')}
                className="p-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded border border-slate-700 transition"
                title="Export JSON"
              >
                <FileCode className="w-4 h-4" />
              </button>
              <button
                onClick={() => exportColorP2Validation('csv')}
                className="p-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded border border-slate-700 transition"
                title="Export CSV"
              >
                <FileSpreadsheet className="w-4 h-4" />
              </button>
              <button
                onClick={() => exportColorP2Validation('summary_md')}
                className="p-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded border border-slate-700 transition"
                title="Export Markdown Summary"
              >
                <Download className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Top Status & Integrity Bar with Context / Fresh separation */}
      <div className="mt-3 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 text-xs">
        <div className="bg-slate-800/60 p-2.5 rounded-lg border border-slate-700/50">
          <span className="text-slate-400 block text-[10px] uppercase font-bold">Validation Status</span>
          <span className={`font-mono font-bold ${isRunActive ? 'text-emerald-400' : 'text-slate-300'}`}>
            {isRunActive ? 'CLEAN RUN ACTIVE' : 'STOPPED'}
          </span>
        </div>
        <div className="bg-slate-800/60 p-2.5 rounded-lg border border-slate-700/50">
          <span className="text-slate-400 block text-[10px] uppercase font-bold">Historical Context Spins</span>
          <span className="font-mono text-slate-200 text-sm font-bold block">
            {run ? run.startingHistoryLength : spins.length} spins
          </span>
        </div>
        <div className="bg-slate-800/60 p-2.5 rounded-lg border border-slate-700/50">
          <span className="text-slate-400 block text-[10px] uppercase font-bold">Fresh Validation Spins</span>
          <span className="font-mono text-emerald-400 text-sm font-bold block">
            {run ? run.evaluations.length : 0} spins
          </span>
        </div>
        <div className="bg-slate-800/60 p-2.5 rounded-lg border border-slate-700/50">
          <span className="text-slate-400 block text-[10px] uppercase font-bold">Current Target</span>
          <span className="font-mono text-amber-300 text-sm font-bold block">
            Validation Spin #{targetSpinNumber}
          </span>
        </div>
        <div className="bg-slate-800/60 p-2.5 rounded-lg border border-slate-700/50">
          <span className="text-slate-400 block text-[10px] uppercase font-bold">Pre-Spin Snapshot</span>
          <span className="font-semibold text-emerald-400 flex items-center gap-1 font-mono text-xs">
            <Lock className="w-3 h-3" /> {run?.pendingCycle ? 'FROZEN' : 'PENDING'}
          </span>
        </div>
        <div className="bg-slate-800/60 p-2.5 rounded-lg border border-slate-700/50">
          <span className="text-slate-400 block text-[10px] uppercase font-bold">Config Locked</span>
          <span className="font-semibold text-emerald-400 flex items-center gap-1">
            <ShieldCheck className="w-3 h-3" /> YES
          </span>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap border-b border-slate-800 mt-4 gap-2 text-xs">
        <button
          onClick={() => setActiveTab('VALIDATION')}
          className={`pb-2 px-3 font-semibold transition border-b-2 flex items-center gap-1.5 ${
            activeTab === 'VALIDATION'
              ? 'border-emerald-500 text-emerald-400'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          <Scale className="w-3.5 h-3.5" />
          Competitor Performance Comparison
        </button>
        <button
          onClick={() => setActiveTab('SIGNALS')}
          className={`pb-2 px-3 font-semibold transition border-b-2 flex items-center gap-1.5 ${
            activeTab === 'SIGNALS'
              ? 'border-emerald-500 text-emerald-400'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          <Activity className="w-3.5 h-3.5" />
          Phase-2 Signal Calibration Breakdown
        </button>
        <button
          onClick={() => setActiveTab('CHECKPOINTS')}
          className={`pb-2 px-3 font-semibold transition border-b-2 flex items-center gap-1.5 ${
            activeTab === 'CHECKPOINTS'
              ? 'border-emerald-500 text-emerald-400'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          <Layers className="w-3.5 h-3.5" />
          Checkpoints ({run?.checkpoints.length || 0}/4)
        </button>
        <button
          onClick={() => setActiveTab('RESEARCH_CONTEXT')}
          className={`pb-2 px-3 font-semibold transition border-b-2 flex items-center gap-1.5 ${
            activeTab === 'RESEARCH_CONTEXT'
              ? 'border-emerald-500 text-emerald-400'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          <Info className="w-3.5 h-3.5" />
          Retrospective Context
        </button>
        <button
          onClick={() => setActiveTab('PREVIOUS_RUNS')}
          className={`pb-2 px-3 font-semibold transition border-b-2 flex items-center gap-1.5 ${
            activeTab === 'PREVIOUS_RUNS'
              ? 'border-rose-500 text-rose-400'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          <Archive className="w-3.5 h-3.5" />
          Previous / Diagnostic Runs
          {diagnosticColorP2Run && (
            <span className="px-1.5 py-0.2 bg-rose-500/20 text-rose-300 text-[10px] rounded border border-rose-500/30">
              Archived
            </span>
          )}
        </button>
      </div>


      {/* Active Tab Content */}
      <div className="mt-4">
        {activeTab === 'VALIDATION' && (
          <div className="space-y-4">
            {/* Live Next-Spin Pre-Spin Predictions Bar */}
            <div className="bg-slate-800/40 border border-slate-700/60 rounded-xl p-3 flex flex-wrap items-center justify-between gap-3 text-xs">
              <span className="font-semibold text-slate-300 flex items-center gap-1.5">
                <Activity className="w-4 h-4 text-emerald-400" />
                Live Pre-Spin Signals (Spin #{spins.length + 1}):
              </span>
              <div className="flex items-center gap-4">
                <div className="flex items-center gap-1.5">
                  <span className="text-slate-400">Phase-1:</span>
                  <span
                    className={`font-mono font-bold px-2 py-0.5 rounded text-[11px] ${
                      liveP1.predictedColor === 'RED'
                        ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                        : liveP1.predictedColor === 'BLACK'
                        ? 'bg-slate-700 text-slate-200 border border-slate-600'
                        : 'bg-slate-800 text-slate-400 border border-slate-700'
                    }`}
                  >
                    {liveP1.predictedColor} ({liveP1.signalQuality.label})
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="text-slate-400">50-Spin Baseline:</span>
                  <span
                    className={`font-mono font-bold px-2 py-0.5 rounded text-[11px] ${
                      liveB50.prediction === 'RED'
                        ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                        : liveB50.prediction === 'BLACK'
                        ? 'bg-slate-700 text-slate-200 border border-slate-600'
                        : 'bg-slate-800 text-slate-400 border border-slate-700'
                    }`}
                  >
                    {liveB50.prediction} (R:{liveB50.redCount} B:{liveB50.blackCount})
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="text-slate-400">Phase-2 Candidate:</span>
                  <span
                    className={`font-mono font-bold px-2 py-0.5 rounded text-[11px] ${
                      liveP2.prediction === 'RED'
                        ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                        : liveP2.prediction === 'BLACK'
                        ? 'bg-slate-700 text-slate-200 border border-slate-600'
                        : 'bg-slate-800 text-slate-400 border border-slate-700'
                    }`}
                  >
                    {liveP2.prediction} ({liveP2.signal} • Margin: {liveP2.diagnostics.scoreMargin} • Regime: {liveP2.diagnostics.activeRegime})
                  </span>
                </div>
              </div>
            </div>

            {/* Three Competitor Comparison Cards */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {/* COMPETITOR A — PHASE-1 */}
              <div className="bg-slate-800/50 border border-slate-700/80 rounded-xl p-4 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between mb-3 border-b border-slate-700/60 pb-2">
                    <span className="font-bold text-sm text-slate-200">Competitor A — Phase-1</span>
                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-700 text-slate-300">
                      v1.0.0-research
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs mb-3">
                    <div className="bg-slate-900/60 p-2 rounded border border-slate-800">
                      <span className="text-slate-400 text-[10px] uppercase block">Predictions</span>
                      <span className="font-mono text-base font-bold text-slate-100">
                        {run?.phase1Stats.predictions ?? 0}
                      </span>
                    </div>
                    <div className="bg-slate-900/60 p-2 rounded border border-slate-800">
                      <span className="text-slate-400 text-[10px] uppercase block">Observed Accuracy</span>
                      <span className="font-mono text-base font-bold text-emerald-400">
                        {run?.phase1Stats.accuracy ?? 0}%
                      </span>
                    </div>
                    <div className="bg-slate-900/60 p-2 rounded border border-slate-800">
                      <span className="text-slate-400 text-[10px] uppercase block">HIT / MISS</span>
                      <span className="font-mono text-slate-200">
                        <span className="text-emerald-400 font-bold">{run?.phase1Stats.hits ?? 0}</span> /{' '}
                        <span className="text-rose-400 font-bold">{run?.phase1Stats.misses ?? 0}</span>
                      </span>
                    </div>
                    <div className="bg-slate-900/60 p-2 rounded border border-slate-800">
                      <span className="text-slate-400 text-[10px] uppercase block">Coverage</span>
                      <span className="font-mono text-slate-200">{run?.phase1Stats.coverage ?? 0}%</span>
                    </div>
                  </div>

                  <div className="space-y-1 text-[11px] text-slate-400 border-t border-slate-800 pt-2">
                    <div className="flex justify-between">
                      <span>NO_SIGNAL (Abstentions):</span>
                      <span className="font-mono text-slate-300">{run?.phase1Stats.noSignalCount ?? 0}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Diff vs 48.65% Ref:</span>
                      <span
                        className={`font-mono font-bold ${
                          (run?.phase1Stats.diffVsReferencePp ?? 0) >= 0 ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {(run?.phase1Stats.diffVsReferencePp ?? 0) > 0 ? '+' : ''}
                        {run?.phase1Stats.diffVsReferencePp ?? 0} pp
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>95% Wilson CI:</span>
                      <span className="font-mono text-slate-300">
                        [{run?.phase1Stats.wilsonCi95[0] ?? 0}%, {run?.phase1Stats.wilsonCi95[1] ?? 0}%]
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* COMPETITOR B — 50-SPIN BASELINE */}
              <div className="bg-slate-800/50 border border-slate-700/80 rounded-xl p-4 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between mb-3 border-b border-slate-700/60 pb-2">
                    <span className="font-bold text-sm text-slate-200">Competitor B — 50-Spin Baseline</span>
                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-700 text-slate-300">
                      Majority Rule
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs mb-3">
                    <div className="bg-slate-900/60 p-2 rounded border border-slate-800">
                      <span className="text-slate-400 text-[10px] uppercase block">Predictions</span>
                      <span className="font-mono text-base font-bold text-slate-100">
                        {run?.baseline50Stats.predictions ?? 0}
                      </span>
                    </div>
                    <div className="bg-slate-900/60 p-2 rounded border border-slate-800">
                      <span className="text-slate-400 text-[10px] uppercase block">Observed Accuracy</span>
                      <span className="font-mono text-base font-bold text-sky-400">
                        {run?.baseline50Stats.accuracy ?? 0}%
                      </span>
                    </div>
                    <div className="bg-slate-900/60 p-2 rounded border border-slate-800">
                      <span className="text-slate-400 text-[10px] uppercase block">HIT / MISS</span>
                      <span className="font-mono text-slate-200">
                        <span className="text-emerald-400 font-bold">{run?.baseline50Stats.hits ?? 0}</span> /{' '}
                        <span className="text-rose-400 font-bold">{run?.baseline50Stats.misses ?? 0}</span>
                      </span>
                    </div>
                    <div className="bg-slate-900/60 p-2 rounded border border-slate-800">
                      <span className="text-slate-400 text-[10px] uppercase block">Coverage</span>
                      <span className="font-mono text-slate-200">{run?.baseline50Stats.coverage ?? 0}%</span>
                    </div>
                  </div>

                  <div className="space-y-1 text-[11px] text-slate-400 border-t border-slate-800 pt-2">
                    <div className="flex justify-between">
                      <span>NO_SIGNAL (Ties):</span>
                      <span className="font-mono text-slate-300">{run?.baseline50Stats.noSignalCount ?? 0}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Diff vs 48.65% Ref:</span>
                      <span
                        className={`font-mono font-bold ${
                          (run?.baseline50Stats.diffVsReferencePp ?? 0) >= 0 ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {(run?.baseline50Stats.diffVsReferencePp ?? 0) > 0 ? '+' : ''}
                        {run?.baseline50Stats.diffVsReferencePp ?? 0} pp
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>95% Wilson CI:</span>
                      <span className="font-mono text-slate-300">
                        [{run?.baseline50Stats.wilsonCi95[0] ?? 0}%, {run?.baseline50Stats.wilsonCi95[1] ?? 0}%]
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* COMPETITOR C — PHASE-2 CANDIDATE */}
              <div className="bg-slate-800/50 border border-emerald-500/40 rounded-xl p-4 flex flex-col justify-between shadow-lg ring-1 ring-emerald-500/20">
                <div>
                  <div className="flex items-center justify-between mb-3 border-b border-emerald-500/30 pb-2">
                    <span className="font-bold text-sm text-emerald-300 flex items-center gap-1.5">
                      <Scale className="w-4 h-4 text-emerald-400" /> Competitor C — Phase-2 Candidate
                    </span>
                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                      v2.0.0-candidate
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs mb-3">
                    <div className="bg-slate-900/60 p-2 rounded border border-slate-800">
                      <span className="text-slate-400 text-[10px] uppercase block">Predictions</span>
                      <span className="font-mono text-base font-bold text-slate-100">
                        {run?.phase2Stats.predictions ?? 0}
                      </span>
                    </div>
                    <div className="bg-slate-900/60 p-2 rounded border border-slate-800">
                      <span className="text-slate-400 text-[10px] uppercase block">Observed Accuracy</span>
                      <span className="font-mono text-base font-bold text-emerald-300">
                        {run?.phase2Stats.accuracy ?? 0}%
                      </span>
                    </div>
                    <div className="bg-slate-900/60 p-2 rounded border border-slate-800">
                      <span className="text-slate-400 text-[10px] uppercase block">HIT / MISS</span>
                      <span className="font-mono text-slate-200">
                        <span className="text-emerald-400 font-bold">{run?.phase2Stats.hits ?? 0}</span> /{' '}
                        <span className="text-rose-400 font-bold">{run?.phase2Stats.misses ?? 0}</span>
                      </span>
                    </div>
                    <div className="bg-slate-900/60 p-2 rounded border border-slate-800">
                      <span className="text-slate-400 text-[10px] uppercase block">Coverage</span>
                      <span className="font-mono text-slate-200">{run?.phase2Stats.coverage ?? 0}%</span>
                    </div>
                  </div>

                  <div className="space-y-1 text-[11px] text-slate-400 border-t border-slate-800 pt-2">
                    <div className="flex justify-between">
                      <span>NO_SIGNAL (Abstentions):</span>
                      <span className="font-mono text-slate-300">{run?.phase2Stats.noSignalCount ?? 0}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Diff vs 48.65% Ref:</span>
                      <span
                        className={`font-mono font-bold ${
                          (run?.phase2Stats.diffVsReferencePp ?? 0) >= 0 ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {(run?.phase2Stats.diffVsReferencePp ?? 0) > 0 ? '+' : ''}
                        {run?.phase2Stats.diffVsReferencePp ?? 0} pp
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>95% Wilson CI:</span>
                      <span className="font-mono text-slate-300">
                        [{run?.phase2Stats.wilsonCi95[0] ?? 0}%, {run?.phase2Stats.wilsonCi95[1] ?? 0}%]
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Informational statistical context note */}
            <div className="p-3 bg-slate-800/40 border border-slate-700/60 rounded-xl text-xs text-slate-400 flex items-start gap-2">
              <Info className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <div>
                <span className="font-semibold text-slate-200">Statistical Context & Integrity Standard: </span>
                European roulette single-color theoretical probability is 18/37 = 48.6486%.
                This dashboard tracks experimental historical/forward validation.
                Zero outcomes are settled strictly as MISS for issued RED/BLACK predictions, and NOT_EVALUATED for NO_SIGNAL.
                Accuracy denominator strictly equals (HIT + MISS), while coverage equals (HIT + MISS) / total opportunities.
              </div>
            </div>
          </div>
        )}

        {activeTab === 'SIGNALS' && (
          <div className="space-y-4">
            <div className="bg-slate-800/40 p-3 rounded-lg border border-slate-700/60 text-xs text-slate-400">
              <span className="font-semibold text-slate-200">Calibration Verification: </span>
              In a properly calibrated system, higher signal levels (STRONG) must exhibit higher empirical accuracy than lower signal levels (MEDIUM, WEAK).
              Weak-performing signals are explicitly visible to detect overfitting.
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
              {/* STRONG */}
              <div className="bg-slate-800/60 border border-emerald-500/40 rounded-xl p-3">
                <div className="flex items-center justify-between mb-2">
                  <span className="font-bold text-emerald-300">STRONG Signal</span>
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-mono">
                    Margin ≥ 18
                  </span>
                </div>
                <div className="space-y-1.5">
                  <div className="flex justify-between">
                    <span className="text-slate-400">Predictions:</span>
                    <span className="font-mono font-bold text-slate-100">
                      {run?.phase2SignalBreakdown.strong.predictions ?? 0}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">HIT / MISS:</span>
                    <span className="font-mono text-slate-200">
                      <span className="text-emerald-400 font-bold">{run?.phase2SignalBreakdown.strong.hits ?? 0}</span> /{' '}
                      <span className="text-rose-400 font-bold">{run?.phase2SignalBreakdown.strong.misses ?? 0}</span>
                    </span>
                  </div>
                  <div className="flex justify-between pt-1 border-t border-slate-700">
                    <span className="text-slate-300 font-semibold">Accuracy:</span>
                    <span className="font-mono font-bold text-emerald-400">
                      {run?.phase2SignalBreakdown.strong.accuracy ?? 0}%
                    </span>
                  </div>
                </div>
              </div>

              {/* MEDIUM */}
              <div className="bg-slate-800/60 border border-sky-500/40 rounded-xl p-3">
                <div className="flex items-center justify-between mb-2">
                  <span className="font-bold text-sky-300">MEDIUM Signal</span>
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-300 font-mono">
                    Margin ≥ 12
                  </span>
                </div>
                <div className="space-y-1.5">
                  <div className="flex justify-between">
                    <span className="text-slate-400">Predictions:</span>
                    <span className="font-mono font-bold text-slate-100">
                      {run?.phase2SignalBreakdown.medium.predictions ?? 0}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">HIT / MISS:</span>
                    <span className="font-mono text-slate-200">
                      <span className="text-emerald-400 font-bold">{run?.phase2SignalBreakdown.medium.hits ?? 0}</span> /{' '}
                      <span className="text-rose-400 font-bold">{run?.phase2SignalBreakdown.medium.misses ?? 0}</span>
                    </span>
                  </div>
                  <div className="flex justify-between pt-1 border-t border-slate-700">
                    <span className="text-slate-300 font-semibold">Accuracy:</span>
                    <span className="font-mono font-bold text-sky-400">
                      {run?.phase2SignalBreakdown.medium.accuracy ?? 0}%
                    </span>
                  </div>
                </div>
              </div>

              {/* WEAK */}
              <div className="bg-slate-800/60 border border-amber-500/40 rounded-xl p-3">
                <div className="flex items-center justify-between mb-2">
                  <span className="font-bold text-amber-300">WEAK Signal</span>
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 font-mono">
                    Margin ≥ 8
                  </span>
                </div>
                <div className="space-y-1.5">
                  <div className="flex justify-between">
                    <span className="text-slate-400">Predictions:</span>
                    <span className="font-mono font-bold text-slate-100">
                      {run?.phase2SignalBreakdown.weak.predictions ?? 0}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">HIT / MISS:</span>
                    <span className="font-mono text-slate-200">
                      <span className="text-emerald-400 font-bold">{run?.phase2SignalBreakdown.weak.hits ?? 0}</span> /{' '}
                      <span className="text-rose-400 font-bold">{run?.phase2SignalBreakdown.weak.misses ?? 0}</span>
                    </span>
                  </div>
                  <div className="flex justify-between pt-1 border-t border-slate-700">
                    <span className="text-slate-300 font-semibold">Accuracy:</span>
                    <span className="font-mono font-bold text-amber-400">
                      {run?.phase2SignalBreakdown.weak.accuracy ?? 0}%
                    </span>
                  </div>
                </div>
              </div>

              {/* NO_SIGNAL */}
              <div className="bg-slate-800/60 border border-slate-700 rounded-xl p-3">
                <div className="flex items-center justify-between mb-2">
                  <span className="font-bold text-slate-300">NO_SIGNAL</span>
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-700 text-slate-300 font-mono">
                    Abstain
                  </span>
                </div>
                <div className="space-y-1.5">
                  <div className="flex justify-between">
                    <span className="text-slate-400">Count:</span>
                    <span className="font-mono font-bold text-slate-100">
                      {run?.phase2SignalBreakdown.noSignal.count ?? 0}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Result:</span>
                    <span className="font-mono text-slate-300 text-[11px]">NOT_EVALUATED</span>
                  </div>
                  <div className="flex justify-between pt-1 border-t border-slate-700 text-[10px] text-slate-400">
                    <span>Accuracy Denom:</span>
                    <span className="text-slate-300 font-semibold">Excluded</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'CHECKPOINTS' && (
          <div className="space-y-4">
            <div className="bg-slate-800/40 p-3 rounded-lg border border-slate-700/60 text-xs text-slate-400">
              <span className="font-semibold text-slate-200">Milestone Checkpoints (25, 50, 100, 200): </span>
              Milestone summaries are immutable. Reaching a checkpoint does NOT tune weights or modify parameters; engine configuration remains strictly frozen.
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400">
                    <th className="py-2 px-3">Milestone</th>
                    <th className="py-2 px-3">Spin #</th>
                    <th className="py-2 px-3">Phase-1 Accuracy</th>
                    <th className="py-2 px-3">50-Spin Baseline Accuracy</th>
                    <th className="py-2 px-3">Phase-2 Candidate Accuracy</th>
                    <th className="py-2 px-3">Recorded At</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/50">
                  {run && run.checkpoints.length > 0 ? (
                    run.checkpoints.map((cp) => (
                      <tr key={cp.milestone} className="hover:bg-slate-800/30">
                        <td className="py-2.5 px-3 font-bold text-emerald-400">{cp.milestone} Spins</td>
                        <td className="py-2.5 px-3 font-mono text-slate-300">{cp.spinNumber}</td>
                        <td className="py-2.5 px-3 font-mono text-slate-200">
                          {cp.phase1.accuracy}% ({cp.phase1.hits}/{cp.phase1.predictions})
                        </td>
                        <td className="py-2.5 px-3 font-mono text-slate-200">
                          {cp.baseline50.accuracy}% ({cp.baseline50.hits}/{cp.baseline50.predictions})
                        </td>
                        <td className="py-2.5 px-3 font-mono text-emerald-300 font-bold">
                          {cp.phase2.accuracy}% ({cp.phase2.hits}/{cp.phase2.predictions})
                        </td>
                        <td className="py-2.5 px-3 text-slate-400 font-mono text-[11px]">
                          {new Date(cp.timestamp).toLocaleTimeString()}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={6} className="py-4 text-center text-slate-500 italic">
                        No checkpoints reached yet. First diagnostic milestone is at 25 spins.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeTab === 'RESEARCH_CONTEXT' && (
          <div className="space-y-3 text-xs text-slate-300 bg-slate-800/30 p-4 rounded-xl border border-slate-700/60">
            <h4 className="font-bold text-slate-100 flex items-center gap-1.5 text-sm">
              <Info className="w-4 h-4 text-emerald-400" /> Retrospective Five-Table Research Findings
            </h4>
            <p className="text-slate-400 leading-relaxed">
              Prior retrospective research was completed across 1,212 historical spins on 5 independent tables:
              Hindi Roulette, Goa Roulette, Elite Roulette, Mega Fire Blaze Roulette, and Prestige Roulette.
              These historical spins are <strong>RESEARCH / CONTEXT ONLY</strong> and strictly excluded from fresh validation counters.
            </p>
            <ul className="list-disc pl-5 space-y-1 text-slate-300">
              <li>Broad Phase-2 style models remained near 49–50% across tables.</li>
              <li>Selective regime research produced ~51–52% at best overall, but was unstable across tables.</li>
              <li>Cross-table stable motif subsets also hovered near 51%.</li>
              <li>Individual tables occasionally appeared stronger in isolation due to sample variance.</li>
              <li>Stronger model agreement did NOT consistently improve future accuracy.</li>
              <li>Longer motifs did NOT consistently improve accuracy and were prone to overfitting.</li>
            </ul>
            <div className="p-2.5 bg-slate-900/60 rounded border border-slate-700 text-slate-400 text-[11px]">
              <strong>Experiment Motivation:</strong> These findings motivate conservative Bayesian shrinkage and frequent NO_SIGNAL abstentions. They do not constitute proof of a predictive edge.
            </div>
          </div>
        )}

        {activeTab === 'PREVIOUS_RUNS' && (
          <div className="space-y-4">
            <div className="bg-rose-950/20 border border-rose-500/40 rounded-xl p-4 text-xs">
              <div className="flex items-center gap-2 mb-2">
                <AlertTriangle className="w-5 h-5 text-rose-400" />
                <h4 className="font-bold text-rose-300 text-sm tracking-wide">
                  PRE-FIX DIAGNOSTIC — NOT CLEAN BLIND EVIDENCE
                </h4>
              </div>
              <p className="text-slate-300 leading-relaxed mb-3">
                The run below produced 47 fresh rounds prior to the persistence and lifecycle bug fix.
                It is strictly archived as <strong>PRE_FIX_DIAGNOSTIC</strong> and retained for forensic reference only.
                Its records are <strong>NEVER</strong> merged into the new clean blind-validation experiment.
              </p>

              {diagnosticColorP2Run ? (
                <div className="bg-slate-900/80 rounded-lg p-3 border border-slate-700/80 space-y-3">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <div>
                      <span className="text-slate-400 text-[10px] uppercase block font-semibold">Archived Run ID</span>
                      <span className="font-mono text-slate-200 text-xs truncate block" title={diagnosticColorP2Run.id}>
                        {diagnosticColorP2Run.id}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 text-[10px] uppercase block font-semibold">Classification</span>
                      <span className="font-mono text-rose-400 font-bold block">
                        PRE_FIX_DIAGNOSTIC
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 text-[10px] uppercase block font-semibold">Starting History</span>
                      <span className="font-mono text-slate-200 block">
                        {diagnosticColorP2Run.startingHistoryLength} spins
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 text-[10px] uppercase block font-semibold">Fresh Rounds Logged</span>
                      <span className="font-mono text-amber-300 font-bold block">
                        {diagnosticColorP2Run.evaluations?.length || 47} rounds
                      </span>
                    </div>
                  </div>
                  <div className="pt-2 border-t border-slate-800 text-[11px] text-slate-400">
                    <span className="font-semibold text-slate-300">Archival Notice: </span>
                    {diagnosticColorP2Run.notes || 'Archived prior to clean validation reset. Forensic reference only; not clean blind evidence.'}
                  </div>
                </div>
              ) : (
                <div className="bg-slate-900/80 rounded-lg p-3 border border-slate-700/80 space-y-2">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <div>
                      <span className="text-slate-400 text-[10px] uppercase block font-semibold">Archived Run ID</span>
                      <span className="font-mono text-slate-200 text-xs block">
                        val_color_p2_1792244716501_po16ek
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 text-[10px] uppercase block font-semibold">Classification</span>
                      <span className="font-mono text-rose-400 font-bold block">
                        PRE_FIX_DIAGNOSTIC
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 text-[10px] uppercase block font-semibold">Starting History</span>
                      <span className="font-mono text-slate-200 block">255 spins</span>
                    </div>
                    <div>
                      <span className="text-slate-400 text-[10px] uppercase block font-semibold">Fresh Rounds Logged</span>
                      <span className="font-mono text-amber-300 font-bold block">47 rounds</span>
                    </div>
                  </div>
                  <div className="pt-2 border-t border-slate-800 text-[11px] text-slate-400">
                    <span>Forensic audit preserved in <code>color-phase2-45spin-forensic-audit.json</code>.</span>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Validation Integrity Verification Modal */}
      {showIntegrityModal && integrityReport && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-xl max-w-2xl w-full p-5 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-emerald-400" />
                <h3 className="font-bold text-slate-100 text-base">Validation Integrity Audit</h3>
                <span className={`px-2 py-0.5 text-xs font-bold rounded ${
                  integrityReport.isCleanAndValid ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30' : 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                }`}>
                  {integrityReport.isCleanAndValid ? 'PASS — ALL CHECKS CLEAN' : 'FAIL — INTEGRITY ISSUES DETECTED'}
                </span>
              </div>
              <button
                onClick={() => setShowIntegrityModal(false)}
                className="p-1 hover:bg-slate-800 rounded text-slate-400 hover:text-slate-200 transition"
                title="Close Audit"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              <div className="bg-slate-800/60 p-2.5 rounded border border-slate-700/60">
                <span className="text-slate-400 text-[10px] uppercase block font-semibold">Run ID</span>
                <span className="font-mono text-slate-200 truncate block text-[11px]" title={integrityReport.runId}>
                  {integrityReport.runId}
                </span>
              </div>
              <div className="bg-slate-800/60 p-2.5 rounded border border-slate-700/60">
                <span className="text-slate-400 text-[10px] uppercase block font-semibold">Fresh Spins</span>
                <span className="font-mono text-emerald-400 text-sm font-bold">
                  {integrityReport.freshSpinsCount}
                </span>
              </div>
              <div className="bg-slate-800/60 p-2.5 rounded border border-slate-700/60">
                <span className="text-slate-400 text-[10px] uppercase block font-semibold">Total Cycles</span>
                <span className="font-mono text-slate-200 text-sm font-bold">
                  {integrityReport.cyclesCount}
                </span>
              </div>
              <div className="bg-slate-800/60 p-2.5 rounded border border-slate-700/60">
                <span className="text-slate-400 text-[10px] uppercase block font-semibold">Pending Target</span>
                <span className="font-mono text-amber-300 text-sm font-bold">
                  Spin #{integrityReport.pendingTargetSpin}
                </span>
              </div>
            </div>

            <div className="space-y-2 text-xs">
              <div className="p-3 bg-slate-800/40 rounded-lg border border-slate-700/60 space-y-2">
                <h4 className="font-semibold text-slate-200 flex items-center gap-1.5">
                  <CheckCircle className="w-4 h-4 text-emerald-400" />
                  Forensic Integrity Checklist
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                  <div className="flex justify-between p-1.5 bg-slate-900/60 rounded border border-slate-800">
                    <span className="text-slate-400">Missing Cycles:</span>
                    <span className={`font-mono font-bold ${integrityReport.missingCycles.length === 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                      {integrityReport.missingCycles.length}
                    </span>
                  </div>
                  <div className="flex justify-between p-1.5 bg-slate-900/60 rounded border border-slate-800">
                    <span className="text-slate-400">Missing Evaluations:</span>
                    <span className={`font-mono font-bold ${integrityReport.missingEvaluations.length === 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                      {integrityReport.missingEvaluations.length}
                    </span>
                  </div>
                  <div className="flex justify-between p-1.5 bg-slate-900/60 rounded border border-slate-800">
                    <span className="text-slate-400">Duplicate Spin Numbers:</span>
                    <span className={`font-mono font-bold ${integrityReport.duplicateSpinNumbers.length === 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                      {integrityReport.duplicateSpinNumbers.length}
                    </span>
                  </div>
                  <div className="flex justify-between p-1.5 bg-slate-900/60 rounded border border-slate-800">
                    <span className="text-slate-400">Duplicate Settlements:</span>
                    <span className={`font-mono font-bold ${integrityReport.duplicateSettlements.length === 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                      {integrityReport.duplicateSettlements.length}
                    </span>
                  </div>
                  <div className="flex justify-between p-1.5 bg-slate-900/60 rounded border border-slate-800">
                    <span className="text-slate-400">History Cutoff Mismatches:</span>
                    <span className={`font-mono font-bold ${integrityReport.historyCutoffMismatches.length === 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                      {integrityReport.historyCutoffMismatches.length}
                    </span>
                  </div>
                  <div className="flex justify-between p-1.5 bg-slate-900/60 rounded border border-slate-800">
                    <span className="text-slate-400">Config Hash Mismatches:</span>
                    <span className={`font-mono font-bold ${integrityReport.configMismatches.length === 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                      {integrityReport.configMismatches.length}
                    </span>
                  </div>
                  <div className="flex justify-between p-1.5 bg-slate-900/60 rounded border border-slate-800">
                    <span className="text-slate-400">Future Leakage Detected:</span>
                    <span className={`font-mono font-bold ${!integrityReport.futureLeakageDetected ? 'text-emerald-400' : 'text-rose-400'}`}>
                      {integrityReport.futureLeakageDetected ? 'YES (LEAKAGE DETECTED)' : 'NO'}
                    </span>
                  </div>
                  <div className="flex justify-between p-1.5 bg-slate-900/60 rounded border border-slate-800">
                    <span className="text-slate-400">Pending Cycle Frozen:</span>
                    <span className={`font-mono font-bold ${integrityReport.pendingCycleFrozen ? 'text-emerald-400' : 'text-amber-400'}`}>
                      {integrityReport.pendingCycleFrozen ? 'YES (READY)' : 'NO'}
                    </span>
                  </div>
                </div>
              </div>

              <div className="p-3 bg-slate-800/40 rounded-lg border border-slate-700/60 text-[11px] text-slate-300">
                <span className="font-semibold text-slate-200 block mb-1">Audit Summary:</span>
                <p className="font-mono text-emerald-400">{integrityReport.summary}</p>
              </div>
            </div>

            <div className="flex justify-end pt-2 border-t border-slate-800">
              <button
                onClick={() => setShowIntegrityModal(false)}
                className="px-4 py-1.5 bg-slate-700 hover:bg-slate-600 text-slate-200 text-xs font-semibold rounded-lg transition"
              >
                Close Audit
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
