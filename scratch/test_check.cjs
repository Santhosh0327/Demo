const fs = require('fs');
const d = JSON.parse(fs.readFileSync('audit_p3_live_extracted.json', 'utf8')).origin5175;

const { verifyColorPhase3Integrity } = require('./src/engine/colorPhase3/colorPhase3Validation.ts'); // Wait, this is TypeScript, let's write a JS version or compile it
