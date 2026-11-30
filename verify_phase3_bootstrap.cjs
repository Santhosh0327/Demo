const { spawn } = require('child_process');
const http = require('http');
const fs = require('fs');
const path = require('path');

async function main() {
  const edgePath = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
  const profileDir = path.join(process.env.TEMP, 'audit_edge_profile');

  // Copy latest DB if needed
  const srcDir = 'C:\\Users\\RamaLinga Reddy\\AppData\\Local\\Microsoft\\Edge\\User Data\\Default';
  const destDir = path.join(profileDir, 'Default');

  function copyDirRecursive(src, dest) {
    if (!fs.existsSync(dest)) fs.mkdirSync(dest, { recursive: true });
    const entries = fs.readdirSync(src, { withFileTypes: true });
    for (const entry of entries) {
      const srcPath = path.join(src, entry.name);
      const destPath = path.join(dest, entry.name);
      if (entry.isDirectory()) {
        copyDirRecursive(srcPath, destPath);
      } else {
        try {
          fs.copyFileSync(srcPath, destPath);
        } catch (e) {}
      }
    }
  }

  try {
    copyDirRecursive(path.join(srcDir, 'IndexedDB'), path.join(destDir, 'IndexedDB'));
    copyDirRecursive(path.join(srcDir, 'Local Storage'), path.join(destDir, 'Local Storage'));
  } catch (e) {
    console.log('Copy warning:', e.message);
  }

  console.log('Spawning Edge headless on port 9226...');
  const edgeProc = spawn(edgePath, [
    '--headless=new',
    '--remote-debugging-port=9226',
    '--disable-gpu',
    '--no-sandbox',
    `--user-data-dir=${profileDir}`
  ]);

  let version = null;
  for (let i = 0; i < 40; i++) {
    await new Promise(r => setTimeout(r, 200));
    try {
      version = await new Promise((resolve, reject) => {
        http.get('http://127.0.0.1:9226/json/version', res => {
          let data = '';
          res.on('data', chunk => data += chunk);
          res.on('end', () => resolve(JSON.parse(data)));
        }).on('error', reject);
      });
      if (version) break;
    } catch (e) {}
  }

  if (!version) {
    console.error('Edge failed to respond on 9226');
    edgeProc.kill();
    return;
  }

  const pages = await new Promise((resolve, reject) => {
    http.get('http://127.0.0.1:9226/json/list', res => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => resolve(JSON.parse(data)));
    }).on('error', reject);
  });

  const page = pages.find(p => p.type === 'page') || pages[0];
  const ws = new WebSocket(page.webSocketDebuggerUrl);

  let msgId = 1;
  const send = (method, params = {}) => {
    return new Promise((resolve) => {
      const id = msgId++;
      const handler = (evt) => {
        const msg = JSON.parse(evt.data);
        if (msg.id === id) {
          ws.removeEventListener('message', handler);
          resolve(msg.result);
        }
      };
      ws.addEventListener('message', handler);
      ws.send(JSON.stringify({ id, method, params }));
    });
  };

  await new Promise(r => ws.onopen = r);
  await send('Page.enable');
  await send('Runtime.enable');

  console.log('Navigating to http://localhost:5173/ ...');
  await send('Page.navigate', { url: 'http://localhost:5173/' });
  await new Promise(r => setTimeout(r, 6000));

  const checkCode = `
    (async () => {
      return new Promise((resolve, reject) => {
        const req = indexedDB.open('RouletteIntelligenceDB');
        req.onerror = () => reject('Open error: ' + req.error);
        req.onsuccess = async () => {
          const db = req.result;
          const tableNames = Array.from(db.objectStoreNames);
          const tx = db.transaction(tableNames, 'readonly');
          const result = { tables: {}, localStorageP3: null, localStorageP2: null };

          result.localStorageP3 = localStorage.getItem('color_phase3_blind_validation_run');
          result.localStorageP2 = localStorage.getItem('color_phase2_blind_validation_run');

          let pending = tableNames.length;
          for (const name of tableNames) {
            const store = tx.objectStore(name);
            const getAllReq = store.getAll();
            getAllReq.onsuccess = () => {
              result.tables[name] = getAllReq.result;
              pending--;
              if (pending === 0) resolve(result);
            };
            getAllReq.onerror = () => {
              result.tables[name] = [];
              pending--;
              if (pending === 0) resolve(result);
            };
          }
        };
      });
    })()
  `;

  const evalRes = await send('Runtime.evaluate', {
    expression: checkCode,
    awaitPromise: true,
    returnByValue: true
  });

  edgeProc.kill();

  if (evalRes && evalRes.result && evalRes.result.value) {
    const val = evalRes.result.value;
    fs.writeFileSync('phase3_bootstrap_result.json', JSON.stringify(val, null, 2));
    console.log('Successfully extracted DB after Phase-3 boot!');
    console.log('Available tables:', Object.keys(val.tables));

    const p2Runs = val.tables.colorP2ValidationRuns || [];
    const p2Evals = val.tables.colorP2Evaluations || [];
    const p3Runs = val.tables.colorP3ValidationRuns || [];
    const p3Cycles = val.tables.colorP3PredictionCycles || [];
    const p3Evals = val.tables.colorP3Evaluations || [];
    const spins = val.tables.spins || [];

    console.log('\n================ DATABASE AUDIT SUMMARY ================');
    console.log('Total spins in DB:', spins.length);
    console.log('Phase-2 Validation Runs:', p2Runs.length, 'Evaluations:', p2Evals.length);
    if (p2Runs[0]) {
      console.log('Phase-2 Status:', p2Runs[0].status, 'ID:', p2Runs[0].id);
    }
    console.log('Phase-3 Validation Runs:', p3Runs.length);
    if (p3Runs[0]) {
      console.log('Phase-3 Run ID:', p3Runs[0].id);
      console.log('Phase-3 Status:', p3Runs[0].status);
      console.log('Phase-3 Engine Version:', p3Runs[0].engineVersion);
      console.log('Phase-3 Config Hash:', p3Runs[0].configHash);
      console.log('Phase-3 Config Locked:', p3Runs[0].isConfigLocked);
      console.log('Phase-3 Starting History Length:', p3Runs[0].startingHistoryLength);
      console.log('Phase-3 Total Opportunities:', p3Runs[0].totalOpportunities);
      console.log('Phase-3 Evaluations Count:', p3Evals.length);
    }
    console.log('Phase-3 Prediction Cycles in DB:', p3Cycles.length);
    if (p3Cycles[0]) {
      console.log('Phase-3 Cycle #1 spinNumber:', p3Cycles[0].spinNumber);
      console.log('Phase-3 Cycle #1 isFrozen:', p3Cycles[0].isFrozen);
      console.log('Phase-3 Cycle #1 Phase-3 Pred:', p3Cycles[0].phase3Prediction, 'Signal:', p3Cycles[0].phase3Signal, 'Prob:', p3Cycles[0].phase3Probability);
      console.log('Phase-3 Cycle #1 Phase-1 Pred:', p3Cycles[0].phase1Prediction);
      console.log('Phase-3 Cycle #1 Baseline50 Pred:', p3Cycles[0].baseline50Prediction);
      console.log('Phase-3 Cycle #1 Phase-2 Pred:', p3Cycles[0].phase2Prediction);
    }
    console.log('========================================================\n');
  } else {
    console.error('Failed to get eval result:', evalRes);
  }
}

main().catch(console.error);
