const { spawn } = require('child_process');
const http = require('http');
const fs = require('fs');
const path = require('path');

async function main() {
  const edgePath = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
  const profileDir = path.join(process.env.TEMP, 'audit_edge_profile');

  console.log('Spawning headless Edge on port 9224...');
  const edgeProc = spawn(edgePath, [
    '--headless=new',
    '--remote-debugging-port=9224',
    '--disable-gpu',
    '--no-sandbox',
    `--user-data-dir=${profileDir}`
  ]);

  edgeProc.stderr.on('data', d => {
    // console.log('[Edge stderr]', d.toString());
  });

  // Wait for 9224
  let version = null;
  for (let i = 0; i < 40; i++) {
    await new Promise(r => setTimeout(r, 200));
    try {
      version = await new Promise((resolve, reject) => {
        http.get('http://127.0.0.1:9224/json/version', res => {
          let data = '';
          res.on('data', chunk => data += chunk);
          res.on('end', () => resolve(JSON.parse(data)));
        }).on('error', reject);
      });
      if (version) break;
    } catch (e) {}
  }

  if (!version) {
    console.error('Failed to connect to Edge remote debugging port 9224');
    edgeProc.kill();
    return;
  }

  console.log('Edge connected:', version.Browser);

  const pages = await new Promise((resolve, reject) => {
    http.get('http://127.0.0.1:9224/json/list', res => {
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

  console.log('Navigating to http://localhost:5174/ ...');
  const navPromise = new Promise(resolve => {
    const handler = evt => {
      const msg = JSON.parse(evt.data);
      if (msg.method === 'Page.loadEventFired') {
        ws.removeEventListener('message', handler);
        resolve();
      }
    };
    ws.addEventListener('message', handler);
  });

  await send('Page.navigate', { url: 'http://localhost:5174/' });
  await Promise.race([navPromise, new Promise(r => setTimeout(r, 8000))]);

  await new Promise(r => setTimeout(r, 3000));

  console.log('Querying IndexedDB from browser context...');
  const extractCode = `
    (async () => {
      return new Promise((resolve, reject) => {
        const req = indexedDB.open('RouletteIntelligenceDB');
        req.onerror = () => reject('Open error: ' + req.error);
        req.onsuccess = () => {
          const db = req.result;
          const tableNames = Array.from(db.objectStoreNames);
          const tx = db.transaction(tableNames, 'readonly');
          const result = { tables: {}, localStorage: {} };

          // Grab relevant localStorage
          for (let i = 0; i < localStorage.length; i++) {
            const k = localStorage.key(i);
            result.localStorage[k] = localStorage.getItem(k);
          }

          let pending = tableNames.length;
          if (pending === 0) resolve(result);

          for (const name of tableNames) {
            const store = tx.objectStore(name);
            const getAllReq = store.getAll();
            getAllReq.onsuccess = () => {
              result.tables[name] = getAllReq.result;
              pending--;
              if (pending === 0) resolve(result);
            };
            getAllReq.onerror = () => {
              result.tables[name] = { error: getAllReq.error };
              pending--;
              if (pending === 0) resolve(result);
            };
          }
        };
      });
    })()
  `;

  const evalResult = await send('Runtime.evaluate', {
    expression: extractCode,
    awaitPromise: true,
    returnByValue: true
  });

  if (evalResult?.exceptionDetails) {
    console.error('Eval error:', evalResult.exceptionDetails);
  } else {
    const data = evalResult?.result?.value;
    console.log('IndexedDB Tables extracted:', Object.keys(data?.tables || {}));
    for (const [k, v] of Object.entries(data?.tables || {})) {
      console.log(`  Table ${k}: ${Array.isArray(v) ? v.length : 'N/A'} records`);
    }
    console.log('LocalStorage keys:', Object.keys(data?.localStorage || {}));

    const outPath = path.join(__dirname, 'raw-color-p2-checkpoint-170.json');
    fs.writeFileSync(outPath, JSON.stringify(data, null, 2));
    console.log('Successfully saved to:', outPath);
  }

  ws.close();
  edgeProc.kill();
}

main().catch(console.error);
