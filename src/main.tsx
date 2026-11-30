console.log("[BOOT] main.tsx loaded");
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { db } from './db'

(async () => {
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
  } catch (err) {
    console.error('EXPORT ERROR:', err);
  }
})();

console.log("[BOOT] mounting React");
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
