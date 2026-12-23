// node tests/purse.js "<money scales>" [battles each] [players] [missions]   How rich may the enemy be? Scales his income.
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { play, shop } from './bots.js';
if (!isMainThread) { for (const [i, k, b, s] of workerData) { const r = play(i, b.replace('fresh', 'smart'), { seed: s, purse: k, upgrades: b === 'fresh' ? {} : shop(i * 2) }); parentPort.postMessage([[i, k, b], r.win ? 1 : 0, r.stars]); } } else {
  const S = process.argv[2].split(',').map(Number), n = +(process.argv[3] || 8), B = (process.argv[4] || 'fresh,smart,random,only:rocket').split(','), M = (process.argv[5] || '1,2,3,4,5,6,7,8').split(',').map((x) => x - 1), jobs = [], R = {}; for (let s = 1; s <= n; s++) for (const i of M) for (const k of S) for (const b of B) jobs.push([i, k, b, s]);
  const c = 3; let live = c; for (let q = 0; q < c; q++) new Worker(new URL(import.meta.url), { workerData: jobs.filter((_, i) => i % c === q) }).on('message', ([k, w, st]) => { (R[k] ||= []).push([w, st]); }).on('exit', () => { if (--live) return;
    for (const i of M) for (const b of B) console.log('m' + (i + 1), b.padEnd(12), S.map((k) => { const r = R[[i, k, b]], w = r.filter((x) => x[0]); return `x${k}: ${String(Math.round(100 * w.length / r.length)).padStart(3)}% ★${(w.reduce((a, x) => a + x[1], 0) / Math.max(1, w.length)).toFixed(1)}`; }).join(' | ')); });
}
