// node tests/sweep.js "<scales>" seeds bots difficulty   How hard must each mission push?
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { play } from './bots.js';
const UP = [{}, { supply: 1, charges: 1 }, { supply: 1, charges: 1, rounds: 1, walls: 1 }, { supply: 2, charges: 1, rounds: 1, walls: 1 }, { supply: 2, charges: 2, rounds: 1, walls: 1 }, { supply: 2, charges: 2, rounds: 1, walls: 1, optics: 1, crews: 1 }, { supply: 2, charges: 2, rounds: 2, walls: 1, optics: 1, crews: 1 }, { supply: 2, charges: 2, rounds: 2, walls: 2, optics: 1, crews: 1, chest: 1 }];
if (!isMainThread) { for (const [i, k, b, s] of workerData.jobs) { const r = play(i, b, { difficulty: workerData.diff, seed: s, scale: k, upgrades: UP[i] }); parentPort.postMessage([i, k, b, r.win ? 1 : 0, r.stars, r.wave, r.time]); } } else {
  const S = process.argv[2].split(',').map(Number), n = +process.argv[3], B = process.argv[4].split(','), diff = process.argv[5] || 'normal', M = (process.argv[6] || '0,1,2,3,4,5,6,7').split(',').map(Number), jobs = [], R = {};
  for (let s = 1; s <= n; s++) for (const i of M) for (const k of S) for (const b of B) jobs.push([i, k, b, s]);
  const c = +(process.env.J || 3); let live = c;
  for (let q = 0; q < c; q++) new Worker(new URL(import.meta.url), { workerData: { diff, jobs: jobs.filter((_, i) => i % c === q) } }).on('message', ([i, k, b, w, st, wv, t]) => { (R[[i, k, b]] ||= []).push([w, st, wv, t]); }).on('exit', () => { if (--live) return;
    for (const i of M) for (const b of B) console.log('m' + (i + 1), b.padEnd(9), S.map((k) => { const r = R[[i, k, b]], w = r.filter((x) => x[0]).length; return `x${k}: ${String(Math.round(100 * w / r.length)).padStart(3)}% ★${(r.reduce((a, x) => a + x[1], 0) / Math.max(1, w)).toFixed(1)} w${(r.reduce((a, x) => a + x[2], 0) / r.length).toFixed(1)} ${(r.reduce((a, x) => a + x[3], 0) / r.length / 60).toFixed(1)}m`; }).join(' | ')); });
}
