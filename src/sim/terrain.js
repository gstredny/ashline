// The ground: heights, what blocks movement and shots, and path finding. No graphics here.
import { W, H } from './missions.js';

export const CELL = 2, GW = W / CELL, GH = H / CELL;

export const segDist = (px, pz, ax, az, bx, bz) => {
  const dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz;
  const t = l ? Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / l)) : 0;
  return Math.hypot(px - ax - dx * t, pz - az - dz * t);
};
export const lineDist = (p, x, z) => {
  let d = 1e9;
  for (let i = 1; i < p.length; i++) d = Math.min(d, segDist(x, z, p[i - 1][0], p[i - 1][1], p[i][0], p[i][1]));
  return d;
};
const smooth = (t) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };

const hash = (x, z) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); };
export function noise(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z), u = smooth(x - xi), v = smooth(z - zi);
  return (hash(xi, zi) * (1 - u) + hash(xi + 1, zi) * u) * (1 - v) + (hash(xi, zi + 1) * (1 - u) + hash(xi + 1, zi + 1) * u) * v;
}
export const fbm = (x, z, o = 4) => { let a = .5, s = 0; for (let i = 0; i < o; i++) { s += a * noise(x, z); x = x * 2.03 + 17.1; z = z * 2.03 + 9.2; a *= .5; } return s; };

export class Terrain {
  constructor(m) {
    this.m = m;
    this.block = new Uint8Array(GW * GH);      // 1: nothing on the ground gets through
    this.high = new Uint8Array(GW * GH);       // 1: stops direct fire
    for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) {
      const x = (i + .5) * CELL, z = (j + .5) * CELL, k = j * GW + i;
      if (this.ridge(x, z) > .34) this.block[k] = this.high[k] = 1;
      if (m.river && this.water(x, z) > .35 && !this.onBridge(x, z)) this.block[k] = 1;
      for (const [wx, wz, r] of m.woods) if (Math.hypot(x - wx, z - wz) < r * .85) this.block[k] = 1;
      for (const b of m.ruins) if (this.inBox(x, z, b, .4)) this.block[k] = this.high[k] = 1;
    }
  }
  inBox(x, z, [bx, bz, w, d, a = 0], pad = 0) {
    const c = Math.cos(a), s = Math.sin(a), dx = x - bx, dz = z - bz;
    return Math.abs(dx * c + dz * s) < w / 2 + pad && Math.abs(-dx * s + dz * c) < d / 2 + pad;
  }
  /** 0 on open ground, 1 on top of a ridge. */
  ridge(x, z) {
    let v = 0;
    for (const r of this.m.ridges) {
      const d = lineDist(r.p, x, z) + (fbm(x * .13 + 5, z * .13, 3) - .45) * 7;
      v = Math.max(v, smooth(1.12 - d / r.r));
    }
    return v;
  }
  /** 0 on dry land, 1 mid-river. */
  water(x, z) {
    const r = this.m.river;
    return r ? smooth(1.5 - lineDist(r.p, x, z) / (r.w * .5)) : 0;
  }
  onBridge(x, z) { return !!this.m.bridges?.some((b) => this.inBox(x, z, b, .3)); }
  road(x, z) { let d = 1e9; for (const r of this.m.roads) d = Math.min(d, lineDist(r, x, z)); return d; }

  /** Height in metres for drawing. The rules never read it. */
  height(x, z) {
    let hgt = (fbm(x * .035, z * .035, 4) - .47) * 3.2;
    const flat = smooth((this.road(x, z) - 3) / 7);
    hgt = hgt * (.3 + .7 * flat) + (fbm(x * .3, z * .3, 2) - .4) * .3 * flat;
    for (const r of this.m.ridges) {
      const d = lineDist(r.p, x, z) + (fbm(x * .13 + 5, z * .13, 3) - .45) * 7;
      const v = Math.max(0, smooth(1.12 - d / r.r) - .24) / .76; // rock starts where the rules stop you
      if (v > 0) { // rock shelves: flat ledges with steep faces between them
        const raw = r.h * v * (.72 + .7 * (fbm(x * .09 + 31, z * .09 + 7, 3) - .25)), step = 1.9, t = raw / step + (fbm(x * .21 + 9, z * .21, 2) - .4) * .9, f = t - Math.floor(t);
        hgt += raw * .35 + Math.max(0, (Math.floor(t) + smooth((f - .5) / .42)) * step) * .65 * Math.min(1, v * 3) + v * (fbm(x * .6, z * .6, 2) - .37) * 1.1;
      }
    }
    if (this.m.river) hgt -= this.water(x, z) * 3.6;
    const out = Math.max(0, -x, x - W, -z, z - H);
    if (out > 0) hgt += smooth(out / 40) * (4 + 14 * fbm(x * .04 + 3, z * .04, 3));
    const hq = Math.hypot(x - this.m.hq[0], z - this.m.hq[1]);
    if (hq < 13) hgt *= smooth((hq - 8) / 5);
    return hgt;
  }

  blocked(x, z) {
    const i = Math.floor(x / CELL), j = Math.floor(z / CELL);
    return i < 0 || j < 0 || i >= GW || j >= GH || this.block[j * GW + i] === 1;
  }
  /** Can a direct shot get from a to b? */
  clear(ax, az, bx, bz) {
    const d = Math.hypot(bx - ax, bz - az), n = Math.ceil(d / 1.6);
    for (let i = 1; i < n; i++) {
      const t = i / n, gi = Math.floor((ax + (bx - ax) * t) / CELL), gj = Math.floor((az + (bz - az) * t) / CELL);
      if (gi >= 0 && gj >= 0 && gi < GW && gj < GH && this.high[gj * GW + gi]) return false;
    }
    return true;
  }
}

class Heap {
  constructor() { this.k = []; this.v = []; }
  push(k, v) {
    let i = this.k.length; this.k.push(k); this.v.push(v);
    while (i) { const p = (i - 1) >> 1; if (this.k[p] <= k) break; this.k[i] = this.k[p]; this.v[i] = this.v[p]; i = p; }
    this.k[i] = k; this.v[i] = v;
  }
  pop() {
    const top = this.v[0], k = this.k.pop(), v = this.v.pop(), n = this.k.length;
    if (n) {
      let i = 0;
      for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && this.k[c + 1] < this.k[c]) c++; if (this.k[c] >= k) break; this.k[i] = this.k[c]; this.v[i] = this.v[c]; i = c; }
      this.k[i] = k; this.v[i] = v;
    }
    return top;
  }
  get size() { return this.k.length; }
}
const N8 = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.42], [1, -1, 1.42], [-1, 1, 1.42], [-1, -1, 1.42]];

/** Cost to reach (gx, gz) from every cell. extra[k] adds to a cell's cost. */
export function flowField(block, gx, gz, extra) {
  const cost = new Float32Array(GW * GH).fill(1e9), h = new Heap();
  const s = Math.floor(gz / CELL) * GW + Math.floor(gx / CELL);
  cost[s] = 0; h.push(0, s);
  while (h.size) {
    const c = h.pop(), ci = c % GW, cj = (c / GW) | 0, base = cost[c];
    for (const [di, dj, l] of N8) {
      const i = ci + di, j = cj + dj;
      if (i < 0 || j < 0 || i >= GW || j >= GH) continue;
      const k = j * GW + i;
      if (block[k] || (di && dj && (block[cj * GW + i] || block[j * GW + ci]))) continue;
      const nc = base + l * (1 + extra[k]);
      if (nc < cost[k] - 1e-4) { cost[k] = nc; h.push(nc, k); }
    }
  }
  return cost;
}

/** Straightened path from a to b as [[x, z], ...], or null. */
export function findPath(block, ax, az, bx, bz) {
  const inb = (i, j) => i >= 0 && j >= 0 && i < GW && j < GH;
  let ti = Math.floor(bx / CELL), tj = Math.floor(bz / CELL), snapped = false;
  if (!inb(ti, tj) || block[tj * GW + ti]) {
    let best = null, bd = 1e9;
    for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) if (!block[j * GW + i]) {
      const d = Math.hypot((i + .5) * CELL - bx, (j + .5) * CELL - bz);
      if (d < bd) { bd = d; best = [i, j]; }
    }
    if (!best) return null;
    [ti, tj] = best; snapped = true;
  }
  const goal = tj * GW + ti, start = Math.floor(az / CELL) * GW + Math.floor(ax / CELL);
  const g = new Float32Array(GW * GH).fill(1e9), from = new Int32Array(GW * GH).fill(-1), h = new Heap();
  g[start] = 0; h.push(0, start);
  while (h.size) {
    const c = h.pop();
    if (c === goal) break;
    const ci = c % GW, cj = (c / GW) | 0;
    for (const [di, dj, l] of N8) {
      const i = ci + di, j = cj + dj;
      if (!inb(i, j)) continue;
      const k = j * GW + i;
      if (block[k] || (di && dj && (block[cj * GW + i] || block[j * GW + ci]))) continue;
      const nc = g[c] + l;
      if (nc < g[k] - 1e-4) { g[k] = nc; from[k] = c; h.push(nc + Math.hypot(i - ti, j - tj), k); }
    }
  }
  if (g[goal] > 1e8) return null;
  const cells = [];
  for (let c = goal; c !== -1; c = from[c]) cells.push([(c % GW + .5) * CELL, (((c / GW) | 0) + .5) * CELL]);
  cells.reverse();
  cells[0] = [ax, az];
  if (!snapped) cells[cells.length - 1] = [bx, bz];
  const free = (a, b) => {
    const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / .8);
    for (let i = 1; i <= n; i++) {
      const x = a[0] + (b[0] - a[0]) * i / n, z = a[1] + (b[1] - a[1]) * i / n;
      const ci = Math.floor(x / CELL), cj = Math.floor(z / CELL);
      if (!inb(ci, cj) || block[cj * GW + ci]) return false;
    }
    return true;
  };
  const out = [];
  for (let i = 0; i < cells.length - 1;) {
    let j = cells.length - 1;
    while (j > i + 1 && !free(cells[i], cells[j])) j--;
    out.push(cells[j]); i = j;
  }
  return out;
}
