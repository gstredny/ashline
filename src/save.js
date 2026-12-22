// Progress, kept on this phone.
import { MISSIONS } from './sim/missions.js';
import { UPGRADES, UPGRADE_COST, GENERALS } from './sim/data.js';
const KEY = 'ashline.1';
const fresh = () => ({ best: {}, up: {}, general: 'ortega', difficulty: 'normal', music: true, sfx: true, voice: true, sharp: 'auto', seen: {} });

export const store = {
  d: fresh(), kept: true,
  load() { try { const s = JSON.parse(localStorage.getItem(KEY) || 'null'); if (s && typeof s === 'object') this.d = { ...fresh(), ...s }; } catch { this.kept = false; } return this; },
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
