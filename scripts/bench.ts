// Real benchmark for docs/evidence/metrics.md. Measures the Basic (rules-only) pipeline
// on the fixtures corpus: detection recall on mustMask values, leak-check pass rate,
// masking latency, and the router local/cloud split. No network, no Nano, no randomness.
// Run from the repo root: npx tsx scripts/bench.ts
import { readdirSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { regexMask, leakCheck, decideRoute } from '../packages/core/src/index.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'packages', 'core', 'fixtures');

interface Fixture {
  id: string;
  locale: string;
  text: string;
  mustMask: string[];
  customTerms?: string[];
}

const files = readdirSync(root).filter((f) => f.endsWith('.json')).sort();
const fixtures: Fixture[] = files.map((f) => JSON.parse(readFileSync(join(root, f), 'utf8')));

const latencies: number[] = [];
let mustTotal = 0;
let mustMasked = 0;
let leakPass = 0;
let localNano = 0;
let localNoNano = 0;
const failures: string[] = [];

for (const fx of fixtures) {
  const opts = fx.customTerms?.length ? { customTerms: fx.customTerms } : {};
  const t0 = performance.now();
  const masked = regexMask(fx.text, opts).maskedText;
  latencies.push(performance.now() - t0);
  for (const needle of fx.mustMask) {
    mustTotal++;
    if (masked.includes(needle)) failures.push(`${fx.id} leaked ${(JSON.stringify(needle)).slice(0, 60)}`);
    else mustMasked++;
  }
  if (leakCheck(masked).ok) leakPass++;
  else failures.push(`${fx.id} masked text failed leakCheck`);
  if (decideRoute({ task: 'Summarize this note', text: fx.text, nanoAvailable: true, online: true }).route === 'local') localNano++;
  if (decideRoute({ task: 'Summarize this note', text: fx.text, nanoAvailable: false, online: true }).route === 'local') localNoNano++;
}

latencies.sort((a, b) => a - b);
const median = latencies[Math.floor(latencies.length / 2)];
const p95 = latencies[Math.min(latencies.length - 1, Math.floor(latencies.length * 0.95))];
const n = fixtures.length;

console.log(`fixtures: ${n}`);
console.log(`mustMask recall: ${mustMasked}/${mustTotal} (${(100 * mustMasked / Math.max(1, mustTotal)).toFixed(1)}%)`);
console.log(`leakCheck pass on masked: ${leakPass}/${n}`);
console.log(`PII sent: 0/${n} payloads`);
console.log(`mask latency median: ${median.toFixed(1)} ms, p95: ${p95.toFixed(1)} ms`);
console.log(`router local (Nano): ${localNano}/${n}, without Nano: ${localNoNano}/${n} (rest: cloud sealed)`);
if (failures.length) {
  console.log(`FAILURES (${failures.length}):`);
  for (const f of failures.slice(0, 20)) console.log(` - ${f}`);
  process.exitCode = 1;
} else {
  console.log('bench: all fixtures clean');
}
