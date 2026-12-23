// node tests/balance.js [battles each] [difficulty] [players]   How often each simulated player wins each mission.
// "fresh" buys no upgrades. Everyone else has spent two stars for every mission already won.
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { play, shop } from './bots.js';
import { MISSIONS } from '../src/sim/missions.js';
if (!isMainThread) { for (const [i, b, s, d] of workerData) { const bot = b.replace('fresh', 'smart'), r = play(i, bot, { difficulty: d, seed: s, upgrades: b === 'fresh' ? {} : shop(i * 2) }); parentPort.postMessage([i, b, r.win ? 1 : 0, r.stars, r.stuck ? 1 : 0, r.time, r.lost, r.hq]); } } else {
  const n = +(process.argv[2] || 12), diff = process.argv[3] || 'normal', B = (process.argv[4] || 'idle,random,wrong,only:rifle,only:warden,only:rocket,only:heli,fresh,smart,sharp').split(','), jobs = [], R = {};
  for (let s = 1; s <= n; s++) for (let i = 0; i < MISSIONS.length; i++) for (const b of B) { const k = b.startsWith('only:') && b.slice(5); if (!k || MISSIONS.slice(0, i + 1).some((m) => m.adds.includes(k))) jobs.push([i, b, s, diff]); }
  const cpus = +(process.env.J || 3); let live = cpus; for (let c = 0; c < cpus; c++) new Worker(new URL(import.meta.url), { workerData: jobs.filter((_, i) => i % cpus === c) }).on('message', ([i, b, ...r]) => { (R[b + i] ||= []).push(r); }).on('exit', () => {
    if (--live) return; console.log(diff.padEnd(12), MISSIONS.map((_, i) => `mission ${i + 1}`.padEnd(22)).join('')); const avg = (r, k) => r.reduce((a, x) => a + x[k], 0) / r.length;
    for (const b of B) console.log(b.padEnd(12), MISSIONS.map((_, i) => { const r = R[b + i]; if (!r) return '-'.padEnd(22); const w = r.filter((x) => x[0]); return `${Math.round(avg(r, 0) * 100)}% ★${w.length ? avg(w, 1).toFixed(1) : '-'} ${(avg(r, 3) / 60).toFixed(1)}m l${avg(r, 4).toFixed(0)} b${Math.round(avg(r, 5) * 100)}${avg(r, 2) ? ' STUCK' : ''}`.padEnd(22); }).join('')); });
}
