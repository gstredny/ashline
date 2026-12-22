// Progress, kept on this phone.
import { MISSIONS } from './sim/missions.js';
import { UPGRADES, UPGRADE_COST, GENERALS, DIFFICULTY } from './sim/data.js';
const KEY = 'ashline.1';
const fresh = () => ({ best: {}, up: {}, general: 'ortega', difficulty: 'normal', music: true, sfx: true, voice: true, sharp: 'auto', seen: {} });

/** Keeps only what makes sense, so a damaged save can never stop the game from opening. */
const clean = (s) => {
  const d = fresh(), obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {}), whole = (v, max) => (Number.isFinite(v) ? Math.max(0, Math.min(max, Math.floor(v))) : 0), has = (o, k) => typeof k === 'string' && Object.hasOwn(o, k); s = obj(s);
  for (const m of MISSIONS) { const b = obj(obj(s.best)[m.id]), n = whole(b.stars, 3); if (n) d.best[m.id] = { stars: n, diff: has(DIFFICULTY, b.diff) ? b.diff : 'normal' }; }
  for (const k in UPGRADES) { const n = whole(obj(s.up)[k], 3); if (n) d.up[k] = n; }
  if (has(GENERALS, s.general)) d.general = s.general; if (has(DIFFICULTY, s.difficulty)) d.difficulty = s.difficulty; if (['auto', 'high', 'low'].includes(s.sharp)) d.sharp = s.sharp;
  for (const k of ['music', 'sfx', 'voice']) if (typeof s[k] === 'boolean') d[k] = s[k]; for (const [k, v] of Object.entries(obj(s.seen))) if (v) d.seen[k] = 1;
  return d;
};

export const store = {
  d: fresh(), kept: true,
  load() {
    let s = null, t = null; try { t = localStorage.getItem(KEY); } catch { this.kept = false; } try { s = JSON.parse(t || 'null'); } catch { /* unreadable: start fresh */ }
    this.d = clean(s); if (this.spent > this.earned) this.d.up = {}; if (this.wins < GENERALS[this.d.general].unlock) this.d.general = 'ortega'; return this;
  },
  save() { try { localStorage.setItem(KEY, JSON.stringify(this.d)); } catch { this.kept = false; } },
  stars(id) { return this.d.best[id]?.stars || 0; },
  won(i) { return this.stars(MISSIONS[i]?.id) > 0; },
  open(i) { return i === 0 || this.won(i - 1); },
  get wins() { return MISSIONS.filter((m) => this.stars(m.id) > 0).length; },
  get earned() { return MISSIONS.reduce((n, m) => n + this.stars(m.id), 0); },
  get spent() { let n = 0; for (const k in this.d.up) for (let i = 0; i < (this.d.up[k] || 0); i++) n += UPGRADE_COST[i]; return n; },
  get free() { return this.earned - this.spent; },
  buy(k) { const l = this.d.up[k] || 0; if (!UPGRADES[k] || l >= 3 || UPGRADE_COST[l] > this.free) return false; this.d.up[k] = l + 1; this.save(); return true; },
  respec() { this.d.up = {}; this.save(); },
  general(k) { if (this.wins < GENERALS[k].unlock) return false; this.d.general = k; this.save(); return true; },
  result(id, over, difficulty) { if (!over.win) return 0; const b = this.d.best[id] || { stars: 0 }, gain = Math.max(0, over.stars - b.stars), rank = ['easy', 'normal', 'hard']; this.d.best[id] = { stars: Math.max(b.stars, over.stars), diff: rank[Math.max(rank.indexOf(b.diff), rank.indexOf(difficulty))] }; this.save(); return gain; },
};
