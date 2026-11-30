const { spawn } = require('child_process');
const http = require('http');

async function check() {
  const edgeProc = spawn('C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe', [
    '--headless=new',
    '--remote-debugging-port=9248',
    '--disable-gpu',
    '--no-sandbox',
    '--user-data-dir=' + require('path').join(process.env.TEMP, 'audit_edge_check2'),
    '--window-size=1400,1050',
  ]);

  for (let i = 0; i < 40; i++) {
    await new Promise(r => setTimeout(r, 200));
    try {
      const v = await new Promise((resolve, reject) => {
        http.get('http://127.0.0.1:9248/json/version', res => {
          let data = '';
          res.on('data', chunk => data += chunk);
          res.on('end', () => resolve(JSON.parse(data)));
        }).on('error', reject);
      });
      if (v) break;
    } catch (e) {}
  }

  const pages = await new Promise((resolve, reject) => {
    http.get('http://127.0.0.1:9248/json/list', res => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => resolve(JSON.parse(data)));
    }).on('error', reject);
  });

  const page = pages.find(p => p.type === 'page') || pages[0];
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  let id = 1;
  const send = (m, p = {}) => new Promise(r => {
    const cur = id++;
    const h = (e) => {
      const msg = JSON.parse(e.data);
      if (msg.id === cur) { ws.removeEventListener('message', h); r(msg.result); }
    };
    ws.addEventListener('message', h);
    ws.send(JSON.stringify({ id: cur, method: m, params: p }));
  });

  await new Promise(r => ws.onopen = r);
  await send('Page.navigate', { url: 'http://localhost:5175/ml-synthetic-demo' });
  await new Promise(r => setTimeout(r, 1500));

  // Select tab
  await send('Runtime.evaluate', {
    expression: `(() => {
      const buttons = Array.from(document.querySelectorAll('button'));
      const metaBtn = buttons.find(b => b.textContent && b.textContent.includes('Meta Pattern Intelligence'));
      if (metaBtn) metaBtn.click();
    })()`
  });
  await new Promise(r => setTimeout(r, 500));

  // Click Generate
  await send('Runtime.evaluate', {
    expression: `(() => {
      const btn = document.getElementById('btn-generate-prediction');
      if (btn) btn.click();
    })()`
  });
  await new Promise(r => setTimeout(r, 1200));

  const textRes = await send('Runtime.evaluate', {
    expression: 'document.body.innerText',
    returnByValue: true,
  });

  const bodyText = textRes?.result?.value || '';
  console.log('--- VERIFICATION CHECKS ---');
  console.log('1. Includes "Live Forward Hits" (case-insensitive):', bodyText.toUpperCase().includes('LIVE FORWARD HITS'));
  console.log('2. Includes "Live Brier Score" (case-insensitive):', bodyText.toUpperCase().includes('LIVE BRIER SCORE'));
  console.log('3. Includes "UNVALIDATED (Certification Rejected)":', bodyText.includes('UNVALIDATED (Certification Rejected)'));
  console.log('4. Includes "Neutral Prior: 0.2500":', bodyText.includes('Neutral Prior: 0.2500'));
  console.log('5. Includes hardcoded "50.38% decisive (66/131)":', bodyText.includes('50.38% decisive (66/131)'));
  console.log('6. Includes Partition Filter buttons:', bodyText.includes('Live Forward Tests') && bodyText.includes('Legacy Contaminated'));

  edgeProc.kill('SIGINT');
}

check().catch(console.error);
