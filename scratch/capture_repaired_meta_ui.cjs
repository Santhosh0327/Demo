const { spawn } = require('child_process');
const http = require('http');
const path = require('path');
const fs = require('fs');

async function main() {
  const edgePath = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
  const profileDir = path.join(process.env.TEMP, 'audit_edge_profile_repaired');

  console.log('Spawning headless Edge on port 9246...');
  const edgeProc = spawn(edgePath, [
    '--headless=new',
    '--remote-debugging-port=9246',
    '--disable-gpu',
    '--no-sandbox',
    `--user-data-dir=${profileDir}`,
    '--window-size=1400,1050',
  ]);

  for (let i = 0; i < 40; i++) {
    await new Promise((r) => setTimeout(r, 200));
    try {
      const v = await new Promise((resolve, reject) => {
        http
          .get('http://127.0.0.1:9246/json/version', (res) => {
            let data = '';
            res.on('data', (chunk) => (data += chunk));
            res.on('end', () => resolve(JSON.parse(data)));
          })
          .on('error', reject);
      });
      if (v) break;
    } catch (e) {}
  }

  const pages = await new Promise((resolve, reject) => {
    http
      .get('http://127.0.0.1:9246/json/list', (res) => {
        let data = '';
        res.on('data', (chunk) => (data += chunk));
        res.on('end', () => resolve(JSON.parse(data)));
      })
      .on('error', reject);
  });

  const page = pages.find((p) => p.type === 'page') || pages[0];
  const ws = new WebSocket(page.webSocketDebuggerUrl);

  let msgId = 1;
  const send = (method, params = {}) =>
    new Promise((resolve) => {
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

  await new Promise((r) => (ws.onopen = r));
  await send('Page.enable');
  await send('Runtime.enable');

  console.log('Navigating to http://localhost:5175/ml-synthetic-demo...');
  await send('Page.navigate', { url: 'http://localhost:5175/ml-synthetic-demo' });

  for (let i = 0; i < 40; i++) {
    await new Promise((r) => setTimeout(r, 300));
    const chk = await send('Runtime.evaluate', {
      expression: 'document.body.innerText.length',
      returnByValue: true,
    });
    if (chk?.result?.value > 1500) break;
  }

  // 1. Click 'Meta Pattern Intelligence' Tab
  console.log('Selecting "Meta Pattern Intelligence" tab...');
  await send('Runtime.evaluate', {
    expression: `(() => {
      const buttons = Array.from(document.querySelectorAll('button'));
      const metaBtn = buttons.find(b => b.textContent && b.textContent.includes('Meta Pattern Intelligence'));
      if (metaBtn) metaBtn.click();
    })()`,
    returnByValue: true,
  });
  await new Promise((r) => setTimeout(r, 400));

  // 2. Click 'Generate Prediction'
  console.log('Clicking "Generate Prediction"...');
  await send('Runtime.evaluate', {
    expression: `(() => {
      const btn = document.getElementById('btn-generate-prediction');
      if (btn) btn.click();
    })()`,
    returnByValue: true,
  });
  await new Promise((r) => setTimeout(r, 800));

  // Scroll to show the prediction card and Meta Pattern Intelligence panel clearly
  await send('Runtime.evaluate', {
    expression: `window.scrollTo({ top: 520, behavior: 'instant' });`,
    returnByValue: true,
  });
  await new Promise((r) => setTimeout(r, 400));

  // 3. Inspect UI Panel text
  const panelDetails = await send('Runtime.evaluate', {
    expression: `(() => {
      const text = document.body.innerText;
      return {
        hasUnvalidatedStatus: text.includes('UNVALIDATED (Certification Rejected)') || text.includes('UNVALIDATED'),
        hasNeutralPrior: text.includes('0.2500') || text.includes('Neutral Prior'),
        hasDynamicTelemetry: text.includes('Live Forward Hits') && text.includes('Live Brier Score'),
        hasPartitionFilter: text.includes('Live Forward Tests') && text.includes('Replays'),
        hasHardcodedHoldoutText: text.includes('50.38% decisive (66/131)'),
      };
    })()`,
    returnByValue: true,
  });
  console.log('UI Telemetry Integrity Checks:', panelDetails?.result?.value);

  const artifactDir = path.resolve(
    process.env.USERPROFILE,
    '.gemini/antigravity/brain/f5d2424e-08c7-45a0-857d-3920b21604ec'
  );

  // Capture screenshot 1: sealed prediction with unvalidated dynamic badge
  console.log('Capturing screenshot 1 (Sealed Prediction)...');
  const sc1 = await send('Page.captureScreenshot', { format: 'png' });
  const p1 = path.join(artifactDir, 'meta_repaired_sealed_prediction.png');
  fs.writeFileSync(p1, Buffer.from(sc1.data, 'base64'));
  console.log('Saved screenshot 1 to:', p1);

  // 4. Click Actual Result Keypad: pocket '24' (Black) to trigger live evaluation
  console.log('Clicking actual outcome pocket "24" (Black)...');
  await send('Runtime.evaluate', {
    expression: `(() => {
      const buttons = Array.from(document.querySelectorAll('button'));
      const btn24 = buttons.find(b => b.textContent && b.textContent.trim() === '24');
      if (btn24) btn24.click();
    })()`,
    returnByValue: true,
  });
  await new Promise((r) => setTimeout(r, 600));

  // Capture screenshot 2: live evaluated outcome
  console.log('Capturing screenshot 2 (Live Evaluated)...');
  const sc2 = await send('Page.captureScreenshot', { format: 'png' });
  const p2 = path.join(artifactDir, 'meta_repaired_evaluated_live.png');
  fs.writeFileSync(p2, Buffer.from(sc2.data, 'base64'));
  console.log('Saved screenshot 2 to:', p2);

  edgeProc.kill('SIGINT');
  console.log('Test completed successfully.');
}

main().catch((err) => {
  console.error('Script failed:', err);
  process.exit(1);
});
