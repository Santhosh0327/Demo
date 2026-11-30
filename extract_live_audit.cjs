const { spawn } = require('child_process');
const http = require('http');
const fs = require('fs');
const path = require('path');

async function main() {
  const edgePath = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
  const profileDir = path.join(process.env.TEMP, 'audit_edge_profile');
  const srcDir = 'C:\\Users\\RamaLinga Reddy\\AppData\\Local\\Microsoft\\Edge\\User Data\\Default';
  const destDir = path.join(profileDir, 'Default');

  console.log('1. Copying fresh profile data from Edge Default to temp audit dir...');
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
        } catch (e) {
          // ignore locked files
        }
      }
    }
  }

  copyDirRecursive(path.join(srcDir, 'IndexedDB'), path.join(destDir, 'IndexedDB'));
  copyDirRecursive(path.join(srcDir, 'Local Storage'), path.join(destDir, 'Local Storage'));
  console.log('Profile files copied successfully.');

  // 2. Start HTTP proxy on 5174 forwarding to 5173
  console.log('2. Starting proxy on 5174 -> 5173...');
  const proxyServer = http.createServer((clientReq, clientRes) => {
    const options = {
      hostname: '127.0.0.1',
      port: 5173,
      path: clientReq.url,
      method: clientReq.method,
      headers: clientReq.headers
    };
    const proxyReq = http.request(options, (proxyRes) => {
      clientRes.writeHead(proxyRes.statusCode, proxyRes.headers);
      proxyRes.pipe(clientRes, { end: true });
    });
    proxyReq.on('error', (err) => {
      clientRes.writeHead(502, { 'Content-Type': 'text/plain' });
      clientRes.end('Proxy error: ' + err.message);
    });
    clientReq.pipe(proxyReq, { end: true });
  });

  await new Promise((resolve, reject) => {
    proxyServer.listen(5174, '127.0.0.1', () => {
      console.log('Proxy listening on 127.0.0.1:5174');
      resolve();
    }).on('error', (err) => {
      if (err.code === 'EADDRINUSE') {
        console.log('Port 5174 already in use, proceeding without local proxy.');
        resolve();
      } else {
        reject(err);
      }
    });
  });

  // 3. Spawn headless Edge on port 9227
  console.log('3. Spawning headless Edge on port 9227...');
  const edgeProc = spawn(edgePath, [
    '--headless=new',
    '--remote-debugging-port=9227',
    '--disable-gpu',
    '--no-sandbox',
    `--user-data-dir=${profileDir}`
  ]);

  let version = null;
  for (let i = 0; i < 40; i++) {
    await new Promise(r => setTimeout(r, 200));
    try {
      version = await new Promise((resolve, reject) => {
        http.get('http://127.0.0.1:9227/json/version', res => {
          let data = '';
          res.on('data', chunk => data += chunk);
          res.on('end', () => resolve(JSON.parse(data)));
        }).on('error', reject);
      });
      if (version) break;
    } catch (e) {}
  }

  if (!version) {
    console.error('Failed to connect to Edge remote debugging port 9227');
    edgeProc.kill();
    proxyServer.close();
    return;
  }
  console.log('Edge connected:', version.Browser);

  const pages = await new Promise((resolve, reject) => {
    http.get('http://127.0.0.1:9227/json/list', res => {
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

  async function dumpOrigin(originUrl) {
    console.log(`Navigating to ${originUrl} ...`);
    await send('Page.navigate', { url: originUrl });
    await new Promise(r => setTimeout(r, 4000));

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

    const evalRes = await send('Runtime.evaluate', {
      expression: extractCode,
      awaitPromise: true,
      returnByValue: true
    });

    if (evalRes?.exceptionDetails) {
      console.error(`Eval error on ${originUrl}:`, evalRes.exceptionDetails);
      return null;
    }
    return evalRes?.result?.value;
  }

  const data5174 = await dumpOrigin('http://localhost:5174/');
  const data5173 = await dumpOrigin('http://localhost:5173/');

  const combined = {
    origin5174: data5174,
    origin5173: data5173,
    extractedAt: new Date().toISOString()
  };

  fs.writeFileSync(path.join(__dirname, 'raw-audit-live-extracted.json'), JSON.stringify(combined, null, 2));
  console.log('Extracted live data saved to raw-audit-live-extracted.json');

  ws.close();
  edgeProc.kill();
  proxyServer.close();
}

main().catch(console.error);
