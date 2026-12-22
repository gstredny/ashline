// node tests/balance.js [seeds]   Win-rate table for every bot, mission and difficulty.
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { campaign } from './bots.js';
if (!isMainThread) { const { jobs } = workerData; for (const [s, d, seed] of jobs) parentPort.postMessage([s, d, campaign(s, d, seed).map((r) => [r.win ? 1 : 0, r.stars, r.time, r.wave, r.hq])]); } else {
  const n = +(process.argv[2] || 4), only = process.argv[3], res = {}, jobs = [];
  for (let k = 0; k < n; k++) for (const j of [['idle', 'easy'], ['careless', 'easy'], ['careless', 'normal'], ['good', 'easy'], ['good', 'normal'], ['good', 'hard'], ['expert', 'normal'], ['expert', 'hard']]) if ((!only || j.join('/').includes(only)) && !(j[0] === 'idle' && k)) jobs.push([...j, k + 1]);
  const cpus = 3; let live = cpus;
  for (let c = 0; c < cpus; c++) new Worker(new URL(import.meta.url), { workerData: { jobs: jobs.filter((_, i) => i % cpus === c) } }).on('message', ([s, d, r]) => { (res[s + '/' + d] ||= []).push(r); }).on('exit', () => { if (--live) return;
    for (const k of Object.keys(res).sort()) { const R = res[k]; console.log(k.padEnd(16), Array.from({ length: 8 }, (_, i) => { const q = R.map((r) => r[i]), w = q.filter((x) => x[0]).length; return `${Math.round(w / q.length * 100)}%`.padStart(4) + ` ★${(q.reduce((a, x) => a + x[1], 0) / Math.max(1, w)).toFixed(1)} ${(q.reduce((a, x) => a + x[2], 0) / q.length / 60).toFixed(1)}m w${(q.reduce((a, x) => a + x[3], 0) / q.length).toFixed(1)}`; }).join(' | ')); } });
}
