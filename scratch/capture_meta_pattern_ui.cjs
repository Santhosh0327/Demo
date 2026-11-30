const { spawn } = require('child_process');
const http = require('http');
const path = require('path');
const fs = require('fs');

async function main() {
  const edgePath = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
  const profileDir = path.join(process.env.TEMP, 'audit_edge_profile');

  console.log('Spawning headless Edge on port 9245 with real profile...');
  const edgeProc = spawn(edgePath, [
    '--headless=new',
    '--remote-debugging-port=9245',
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
          .get('http://127.0.0.1:9245/json/version', (res) => {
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
      .get('http://127.0.0.1:9245/json/list', (res) => {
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

  // 1. Inspect Tabs
  console.log('Inspecting model tabs...');
  const tabInfo = await send('Runtime.evaluate', {
    expression: `(() => {
      const buttons = Array.from(document.querySelectorAll('button'));
      const tabTexts = buttons.map(b => b.textContent?.trim()).filter(t => 
        t === 'Logistic Reg (L2)' || t === 'Naive Bayes' || t === 'GBDT (Trees)' || 
        t === 'Pattern Ensemble' || t === 'Bayesian Boost Fusion' || t === 'TriCore Fusion' ||
        t === 'Meta Pattern Intelligence'
      );
      return tabTexts;
    })()`,
    returnByValue: true,
  });
  console.log('Model Tabs found in DOM:', tabInfo?.result?.value);

  // 2. Click 'Meta Pattern Intelligence' Tab
  console.log('Clicking "Meta Pattern Intelligence" tab...');
  await send('Runtime.evaluate', {
    expression: `(() => {
      const buttons = Array.from(document.querySelectorAll('button'));
      const tab = buttons.find(b => b.textContent && b.textContent.includes('Meta Pattern Intelligence'));
      if (tab) tab.click();
    })()`,
    returnByValue: true,
  });

  await new Promise((r) => setTimeout(r, 400));

  // 3. Add 22 spins via keypad to trigger full statistical pattern context and models
  console.log('Adding sequential spins via keypad...');
  const pocketsToAdd = ['24', '32', '15', '19', '4', '21', '2', '25', '17', '34', '6', '27', '13', '36', '11', '30', '8', '23', '10', '5', '24', '1'];
  for (const p of pocketsToAdd) {
    await send('Runtime.evaluate', {
      expression: `(() => {
        const buttons = Array.from(document.querySelectorAll('button'));
        const btn = buttons.find(b => b.textContent && b.textContent.trim() === '${p}');
        if (btn) btn.click();
      })()`,
      returnByValue: true,
    });
    await new Promise((r) => setTimeout(r, 50));
  }

  await new Promise((r) => setTimeout(r, 600));

  // 4. Click 'Generate Prediction'
  console.log('Clicking "Generate Prediction"...');
  await send('Runtime.evaluate', {
    expression: `(() => {
      const buttons = Array.from(document.querySelectorAll('button'));
      const genBtn = buttons.find(b => b.textContent && b.textContent.includes('Generate Prediction') || b.textContent.includes('Re-Generate Prediction'));
      if (genBtn) genBtn.click();
    })()`,
    returnByValue: true,
  });

  await new Promise((r) => setTimeout(r, 800));

  // 5. Scroll to display the Meta Pattern Intelligence panel clearly
  await send('Runtime.evaluate', {
    expression: `window.scrollTo({ top: 720, behavior: 'instant' });`,
    returnByValue: true,
  });
  await new Promise((r) => setTimeout(r, 400));

  // 4. Verify Panel Contents
  const panelContent = await send('Runtime.evaluate', {
    expression: `(() => {
      const text = document.body.innerText;
      return {
        hasMetaEngineHeader: text.includes('Meta Pattern Intelligence Engine') || text.includes('META PATTERN INTELLIGENCE'),
        hasState: text.includes('STATE: VALIDATED') || text.includes('STATE: INSUFFICIENT_EVIDENCE') || text.includes('STATE: WARMUP'),
        hasEvidenceScore: text.includes('Evidence:'),
        hasRegime: text.includes('Regime'),
        hasAlternationRate: text.includes('Alternation Rate'),
        hasBinomialZScore: text.includes('Binomial Z-Score'),
        hasRegularizedStacking: text.includes('Regularized Stacking'),
        hasHoldoutValidation: text.includes('Chronological Holdout Validation'),
        predictedColor: Array.from(document.querySelectorAll('.font-black')).map(el => el.textContent?.trim()).find(t => t === 'RED' || t === 'BLACK'),
      };
    })()`,
    returnByValue: true,
  });
  console.log('Panel Verification Details:', panelContent?.result?.value);

  // 5. Capture Screenshot
  console.log('Capturing screenshot...');
  const screenshot = await send('Page.captureScreenshot', { format: 'png' });
  const artifactDir = path.resolve(
    process.env.USERPROFILE,
    '.gemini/antigravity/brain/f5d2424e-08c7-45a0-857d-3920b21604ec'
  );
  const screenshotPath = path.join(artifactDir, 'meta_pattern_intelligence_panel_details.png');
  fs.writeFileSync(screenshotPath, Buffer.from(screenshot.data, 'base64'));
  console.log(`Saved live screenshot to: ${screenshotPath}`);

  // Cleanup
  ws.close();
  edgeProc.kill();
  console.log('Done!');
}

main().catch((err) => {
  console.error('Error in capture script:', err);
  process.exit(1);
});
