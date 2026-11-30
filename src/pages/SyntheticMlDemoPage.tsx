import React from 'react';
import { SyntheticMlPredictionDemo } from '../components/syntheticMl/SyntheticMlPredictionDemo';

export const SyntheticMlDemoPage: React.FC = () => {
  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-black text-slate-100 tracking-tight">
          ML Roulette Prediction Demo
        </h1>
        <p className="text-sm text-slate-400">
          Fair, pattern-observed next RED or BLACK prediction engine connected to historical roulette spins from Enter Results.
        </p>
      </div>

      <SyntheticMlPredictionDemo />
    </div>
  );
};

export default SyntheticMlDemoPage;
