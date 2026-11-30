import React, { useEffect, useMemo, useState } from 'react';
import { useRouletteStore } from '../store/useRouletteStore';
import { ManualEntry } from '../components/entry/ManualEntry';
import { OcrUploadEntry } from '../components/entry/OcrUploadEntry';
import { CopyPasteEntry } from '../components/entry/CopyPasteEntry';
import { ScreenCaptureEntry } from '../components/entry/ScreenCaptureEntry';
import { PipelineHeader } from '../components/liveAnalysis/PipelineHeader';
import { RecentSpinsBar } from '../components/liveAnalysis/RecentSpinsBar';
import { PredictionActivationBar } from '../components/liveAnalysis/PredictionActivationBar';
import { ConsolidatedTheoryPanel } from '../components/liveAnalysis/ConsolidatedTheoryPanel';
import { CombinedCategoryPredictionPanel } from '../components/liveAnalysis/CombinedCategoryPredictionPanel';
import { HotColdTrendPanel } from '../components/liveAnalysis/HotColdTrendPanel';
import { PnlDashboardPanel } from '../components/liveAnalysis/PnlDashboardPanel';
import { NumberAnalysisGroup } from '../components/liveAnalysis/NumberAnalysisGroup';
import { PhysicalWheelGroup } from '../components/liveAnalysis/PhysicalWheelGroup';
import { CategoryAnalysisGroup } from '../components/liveAnalysis/CategoryAnalysisGroup';
import { ProbabilityStatisticsGroup } from '../components/liveAnalysis/ProbabilityStatisticsGroup';
import { AsyncHeavyAnalysisGroup } from '../components/liveAnalysis/AsyncHeavyAnalysisGroup';
import { VerifiedPerformanceGroup } from '../components/liveAnalysis/VerifiedPerformanceGroup';
import {
  HeavyAsyncAnalysisResults,
  runInstantAnalysisPipeline,
  runHeavyAsyncAnalysis,
} from '../utils/analysisPipeline';
import { PlusCircle, FileText, Clipboard, Monitor } from 'lucide-react';

import { ThreeSetConsensusPanel } from '../components/liveAnalysis/ThreeSetConsensusPanel';
import { ResearchV2DiagnosticsPanel } from '../components/liveAnalysis/ResearchV2DiagnosticsPanel';
import { Phase2ValidationPanel } from '../components/liveAnalysis/Phase2ValidationPanel';
import { TwoDozenPhase3Panel } from '../components/liveAnalysis/TwoDozenPhase3Panel';
import { ColorPredictionPanel } from '../components/liveAnalysis/ColorPredictionPanel';
import { ColorPhase2ValidationPanel } from '../components/liveAnalysis/ColorPhase2ValidationPanel';
import { ColorPhase3ValidationPanel } from '../components/liveAnalysis/ColorPhase3ValidationPanel';

export const EnterResultsPage: React.FC = () => {
  const { spins, wheelType, predictions } = useRouletteStore();

  const [activeTab, setActiveTab] = useState<'manual' | 'ocr' | 'copypaste' | 'screenshare'>('manual');

  const [heavyResults, setHeavyResults] = useState<HeavyAsyncAnalysisResults>({
    timestamp: Date.now(),
    calculationId: 0,
    status: 'idle',
  });

  const tabs = [
    { id: 'manual', label: 'Manual Keypad', icon: PlusCircle },
    { id: 'ocr', label: 'Screenshot OCR', icon: FileText },
    { id: 'copypaste', label: 'Copy-Paste Import', icon: Clipboard },
    { id: 'screenshare', label: 'Screen Share OCR', icon: Monitor },
  ];

  // Instant automatic recalculation whenever spins, wheelType, predictions change.
  // activeMethod is no longer used for the main panel — the consolidated panel uses all methods.
  const instantAnalysis = useMemo(() => {
    return runInstantAnalysisPipeline(spins, wheelType, predictions, 'weighted_ensemble', 100);
  }, [spins, wheelType, predictions]);

  // Run heavy calculations (Monte Carlo & Bootstrap) asynchronously
  useEffect(() => {
    if (spins.length === 0) return;

    const cleanup = runHeavyAsyncAnalysis(spins, wheelType, predictions, (res) => {
      setHeavyResults(res);
    });

    return () => {
      cleanup();
    };
  }, [spins, wheelType, predictions]);

  const spinNumbers = useMemo(() => spins.map((s) => s.number), [spins]);

  return (
    <div className="space-y-5 max-w-7xl mx-auto pb-12">

      {/* ── 1. INPUT CONTROLS / MANUAL QUICK KEYPAD ───────────────────────────── */}
      <div className="rounded-2xl border border-[#232D3F] bg-[#10151F] shadow-xl overflow-hidden">
        {/* Tab Bar */}
        <div className="flex border-b border-[#232D3F] bg-[#0D1219] p-1.5 gap-1">
          {tabs.map((t) => {
            const Icon = t.icon;
            const isActive = activeTab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => setActiveTab(t.id as any)}
                className={`flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl text-xs font-bold transition-all ${
                  isActive
                    ? 'bg-[#161D29] text-[#D4AF37] border border-[#D4AF37]/30 shadow-lg'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/40'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span className="hidden sm:inline">{t.label}</span>
              </button>
            );
          })}
        </div>

        {/* Active Tab Content */}
        <div className="p-5">
          {activeTab === 'manual' && <ManualEntry />}
          {activeTab === 'ocr' && <OcrUploadEntry />}
          {activeTab === 'copypaste' && <CopyPasteEntry />}
          {activeTab === 'screenshare' && <ScreenCaptureEntry />}
        </div>
      </div>

      {/* ── 2. MAIN PREDICTION SECTION (Consolidated Theory Panel - 18 Numbers Section) ── */}
      <ConsolidatedTheoryPanel
        allMethods={instantAnalysis.allCandidateMethods}
        wheelType={wheelType}
        totalSpins={spins.length}
        calculationDurationMs={instantAnalysis.calculationDurationMs}
      />

      {/* ── 3. RECENT ENTRY HISTORY & CORRECTIONS ──────────────────────────────── */}
      <div className="space-y-3">
        {/* Calculation status + wheel selector + session controls */}
        <PipelineHeader
          calculationDurationMs={instantAnalysis.calculationDurationMs}
          historyCutoff={instantAnalysis.historyCutoff}
          heavyStatus={heavyResults.status}
        />

        {/* Recent confirmed spins + total count */}
        <RecentSpinsBar />

        {/* Prediction engine activation bar & lifecycle status */}
        <PredictionActivationBar />
      </div>

      {/* ── 4. NEXT-SPIN ANALYTICS: 3-SET CONSENSUS & CATEGORY SIGNALS V2 ─────── */}
      <ThreeSetConsensusPanel />

      {/* ── 5. CATEGORY PREDICTIONS (Top 2 Dozens, Top 2 Columns, Red/Black) ───── */}
      <CombinedCategoryPredictionPanel allMethods={instantAnalysis.allCandidateMethods} />

      {/* ── 6. HOT / COLD TREND ANALYSIS ───────────────────────────────────────── */}
      <HotColdTrendPanel />

      {/* ── 7. HYPOTHETICAL P&L CALCULATOR & TRACKER ─────────────────────────────── */}
      <PnlDashboardPanel />

      {/* ── 8. BLIND VALIDATION & RESEARCH DIAGNOSTICS ─────────────────────────── */}
      <ColorPhase3ValidationPanel />
      <ColorPhase2ValidationPanel />
      <ColorPredictionPanel />
      <TwoDozenPhase3Panel />
      <Phase2ValidationPanel />
      <ResearchV2DiagnosticsPanel />

      {/* ── 9. OTHER SECONDARY ANALYSIS GROUPS ─────────────────────────────────── */}
      <div className="space-y-4">
        {/* Frequency + Bayesian smoothed number analysis */}
        <NumberAnalysisGroup
          spins={spinNumbers}
          wheelType={wheelType}
          bayesianSmoothed={instantAnalysis.bayesianSmoothed}
        />

        {/* Physical wheel analysis: circular stats, KDE, sector */}
        <PhysicalWheelGroup
          spins={spinNumbers}
          wheelType={wheelType}
          circularStats={instantAnalysis.circularStats}
          wheelDistances={instantAnalysis.wheelDistances}
          circularKDE={instantAnalysis.circularKDE}
          sectorAnalysis={instantAnalysis.sectorAnalysis}
        />

        {/* Category analysis: Red/Black, Dozens, Columns, Odd/Even, High/Low */}
        <CategoryAnalysisGroup categoryMath={instantAnalysis.categoryAnalysis} />

        {/* Statistical diagnostics: Chi-Square, Entropy, Runs Test, Autocorrelation */}
        <ProbabilityStatisticsGroup
          totalSpins={spins.length}
          chiSquare={instantAnalysis.chiSquare}
          entropy={instantAnalysis.entropy}
          runsTest={instantAnalysis.runsTest}
          autocorrelation={instantAnalysis.autocorrelation}
        />

        {/* Heavy async calculations: Monte Carlo + Bootstrap CI */}
        <AsyncHeavyAnalysisGroup heavyResults={heavyResults} />

        {/* Verified strategy performance history */}
        <VerifiedPerformanceGroup metrics={instantAnalysis.trackingMetrics} wheelType={wheelType} />
      </div>
    </div>
  );
};
