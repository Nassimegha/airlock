// V2 section 7 e2e: loads /app, runs a sample in Basic mode, records every network
// request body and asserts zero PII in all of them. Works offline: blocked requests
// are still observed (Playwright sees postData before failure). Cloud AI requests
// need real network + App Check, so the script reports how many it observed and
// fails loudly if it saw none (a vacuous pass is a bug, not a result).
// Run from repo root: node apps/web/e2e/network-leak.mjs
import { readFile } from 'node:fs/promises';
import { join, extname } from 'node:path';
import { chromium } from 'playwright-core';

const ROOT = 'C:/Users/User/Desktop/claude/airlock/apps/web/dist';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff': 'font/woff', '.woff2': 'font/woff2', '.json': 'application/json' };
// Real sensitive values from the UK HR sample; none may appear in any request body.
const NEEDLES = ['Oliver Bennett', 'Bennett', 'Hughes', 'AB 12 34 56 C', '07700 900123', '20-45-77', '41022389', 'oliver.bennett@example.net', 'Cavendish', 'LS6 2HQ', 'Kirkstall'];

const browser = await chromium.launch({
  executablePath: 'C:/Users/User/AppData/Local/ms-playwright/chromium-1194/chrome-win/chrome.exe',
});
const bodies = [];
let aiRequests = 0;
try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  await ctx.route('http://localhost:4173/**', async (route) => {
    const p = decodeURIComponent(new URL(route.request().url()).pathname);
    const q = p === '/' ? '/index.html' : p;
    for (const t of extname(q) || q === '/index.html' ? [q] : [q, '/index.html']) {
      try {
        const body = await readFile(join(ROOT, t));
        return route.fulfill({ status: 200, contentType: MIME[extname(t)] || 'application/octet-stream', body });
      } catch { /* next */ }
    }
    return route.fulfill({ status: 404, body: 'nf' });
  });
  await ctx.route('https://**', async (route) => {
    const req = route.request();
    const post = req.postData();
    if (req.url().includes('generativelanguage.googleapis.com')) aiRequests++;
    if (post) bodies.push({ url: req.url().slice(0, 100), post });
    return route.abort(); // offline harness: observe, never send
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 150)));
  await page.goto('http://localhost:4173/app', { waitUntil: 'load' });
  await page.waitForTimeout(2000);
  const before = bodies.length;
  await page.getByRole('group', { name: 'Sample cases' }).getByRole('button').nth(1).click();
  await page.getByRole('button', { name: /Seal on device|Seal again/ }).click();
  await page.waitForTimeout(3000);
  console.log(`sealing network calls: ${bodies.length - before} (want 0)`);
  await page.getByRole('button', { name: /Send sealed/ }).click();
  await page.waitForTimeout(8000);
  console.log(`AI Logic requests observed: ${aiRequests}`);
  console.log(`bodies captured: ${bodies.length}, page errors: ${errors.length}`);
  for (const e of errors.slice(0, 5)) console.log(' pageerror:', e);
  let leaks = 0;
  for (const { url, post } of bodies) {
    for (const n of NEEDLES) {
      if (post.includes(n)) { console.log(`LEAK in ${url}: ${JSON.stringify(n)}`); leaks++; }
    }
  }
  if (bodies.length > before && aiRequests === 0) console.log('note: bodies seen but no AI Logic call (offline/App Check) - cloud path inconclusive here');
  if (aiRequests === 0) { console.log('INCONCLUSIVE: no cloud AI request observed (needs network + App Check); rerun online'); if (process.exitCode !== 1) process.exitCode = 2; }
  else if (leaks > 0) { console.log(`FAIL: ${leaks} PII findings in request bodies`); process.exitCode = 1; }
  else console.log('PASS: 0 PII in all observed request bodies');
  await ctx.close();

  // Fakes mode at 375px (missing stage3 shot): toggle Fakes, seal, screenshot.
  const narrow = await browser.newContext({ viewport: { width: 375, height: 800 } });
  await narrow.route('http://localhost:4173/**', async (route) => {
    const p = decodeURIComponent(new URL(route.request().url()).pathname);
    const q = p === '/' ? '/index.html' : p;
    for (const t of extname(q) || q === '/index.html' ? [q] : [q, '/index.html']) {
      try {
        const body = await readFile(join(ROOT, t));
        return route.fulfill({ status: 200, contentType: MIME[extname(t)] || 'application/octet-stream', body });
      } catch { /* next */ }
    }
    return route.fulfill({ status: 404, body: 'nf' });
  });
  await narrow.route('https://**', (route) => route.abort());
  const m = await narrow.newPage();
  await m.goto('http://localhost:4173/app', { waitUntil: 'load' });
  await m.waitForTimeout(2000);
  await m.getByRole('group', { name: 'Sample cases' }).getByRole('button').first().click();
  await m.getByRole('radio', { name: 'Fakes' }).click();
  await m.getByRole('button', { name: /Seal on device|Seal again/ }).click();
  await m.waitForTimeout(4000);
  const overflow = await m.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  console.log(`fakes-375 horizontal overflow px: ${overflow}`);
  await m.screenshot({ path: 'C:/Users/User/Desktop/claude/airlock/.playwright-mcp/stage3-fakes-375.png', fullPage: true });
  await narrow.close();
} finally {
  await browser.close();
}
