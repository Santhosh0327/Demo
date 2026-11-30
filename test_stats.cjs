// Statistical helper functions

function wilsonScoreInterval(hits, total, confidence = 0.95) {
  if (total === 0) return { lower: 0, upper: 0, point: 0 };
  const z = 1.95996398454; // 95% two-sided
  const p = hits / total;
  const z2 = z * z;
  const denom = 1 + z2 / total;
  const center = (p + z2 / (2 * total)) / denom;
  const margin = (z * Math.sqrt((p * (1 - p) + z2 / (4 * total)) / total)) / denom;
  return {
    point: p,
    lower: Math.max(0, center - margin),
    upper: Math.min(1, center + margin)
  };
}

// Log factorial for combinatorics
function logFact(n) {
  let ans = 0;
  for (let i = 2; i <= n; i++) ans += Math.log(i);
  return ans;
}

function binomCoeff(n, k) {
  if (k < 0 || k > n) return 0;
  if (k === 0 || k === n) return 1;
  return Math.round(Math.exp(logFact(n) - logFact(k) - logFact(n - k)));
}

// Binomial test p-value: P(X >= hits | n, p0)
function binomialTestPValue(hits, n, p0) {
  if (n === 0) return 1.0;
  let pValue = 0;
  for (let k = hits; k <= n; k++) {
    // calculate log pmf
    const logPmf = logFact(n) - logFact(k) - logFact(n - k) + k * Math.log(p0) + (n - k) * Math.log(1 - p0);
    pValue += Math.exp(logPmf);
  }
  return Math.min(1.0, Math.max(0, pValue));
}

console.log('Test Wilson 14/27:', wilsonScoreInterval(14, 27));
console.log('Test Binomial p-value 14/27 vs 0.4865:', binomialTestPValue(14, 27, 18/37));
console.log('Test Binomial p-value 14/27 vs 0.50:', binomialTestPValue(14, 27, 0.5));
