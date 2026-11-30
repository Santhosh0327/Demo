import React, { useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { useRouletteStore } from './store/useRouletteStore';
import { Sidebar } from './components/common/Sidebar';
import { Header } from './components/common/Header';
import { Toast } from './components/common/Toast';
import { OverviewPage } from './pages/OverviewPage';
import { EnterResultsPage } from './pages/EnterResultsPage';
import { PatternAnalysisPage } from './pages/PatternAnalysisPage';
import { PredictionCenterPage } from './pages/PredictionCenterPage';
import { RouletteTablePage } from './pages/RouletteTablePage';
import { SpinHistoryPage } from './pages/SpinHistoryPage';
import { PerformanceAnalyticsPage } from './pages/PerformanceAnalyticsPage';
import { TheoryPerformancePage } from './pages/TheoryPerformancePage';
import { StrategyLabPage } from './pages/StrategyLabPage';
import { WheelMotionAnalysisPage } from './pages/WheelMotionAnalysisPage';
import { MLResearchPage } from './pages/MLResearchPage';
import { MLPredictionResearchPage } from './pages/MLPredictionResearchPage';
import { MLLiveMonitorPage } from './pages/MLLiveMonitorPage';
import { SyntheticMlDemoPage } from './pages/SyntheticMlDemoPage';
import { SettingsPage } from './pages/SettingsPage';
import { Loader2 } from 'lucide-react';

export const App: React.FC = () => {
  console.log("[BOOT] App rendering");
  const { initializeStore, isLoading, sidebarOpen } = useRouletteStore();

  useEffect(() => {
    initializeStore();
    import('./db').then(async ({ db }) => {
      try {
        const runs = await db.validationRuns.toArray();
        const cycles = await db.predictionCycles.toArray();
        const spins = await db.spins.toArray();
        const sessions = await db.sessions.toArray();
        const snapshots = await db.consolidatedSnapshots.toArray();
        await fetch('/api/save-export', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ runs, cycles, spins, sessions, snapshots })
        });
      } catch (e) {
        console.error('Export error:', e);
      }
    });
  }, [initializeStore]);

  if (isLoading) {
    return (
      <div className="h-screen w-screen bg-[#080B12] flex flex-col items-center justify-center text-slate-100 gap-3">
        <Loader2 className="h-10 w-10 animate-spin text-[#D4AF37]" />
        <span className="text-xs font-bold tracking-widest uppercase text-[#D4AF37]">
          Loading Roulette Intelligence Engine...
        </span>
      </div>
    );
  }

  return (
    <Router>
      <div className="min-h-screen bg-[#080B12] text-[#F8FAFC]">
        <Sidebar />
        <Header />

        <main
          className={`transition-all duration-300 p-6 min-h-[calc(100vh-4rem)] ${
            sidebarOpen ? 'ml-64' : 'ml-20'
          }`}
        >
          <Routes>
            <Route path="/" element={<OverviewPage />} />
            <Route path="/strategy-lab" element={<StrategyLabPage />} />
            <Route path="/motion-analysis" element={<WheelMotionAnalysisPage />} />
            <Route path="/casinoscores" element={<Navigate to="/enter" replace />} />
            <Route path="/enter" element={<EnterResultsPage />} />
            <Route path="/patterns" element={<PatternAnalysisPage />} />
            <Route path="/predictions" element={<PredictionCenterPage />} />
            <Route path="/table" element={<RouletteTablePage />} />
            <Route path="/history" element={<SpinHistoryPage />} />
            <Route path="/performance" element={<PerformanceAnalyticsPage />} />
            <Route path="/ml-research" element={<MLResearchPage />} />
            <Route path="/ml-prediction-research" element={<MLPredictionResearchPage />} />
            <Route path="/ml-live-monitor" element={<MLLiveMonitorPage />} />
            <Route path="/ml-synthetic-demo" element={<SyntheticMlDemoPage />} />
            <Route path="/research" element={<Navigate to="/ml-research" replace />} />
            <Route path="/theory-performance" element={<TheoryPerformancePage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>

        <Toast />
      </div>
    </Router>
  );
};

export default App;
