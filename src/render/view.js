// The battlefield as seen by the player: turns the simulation and its events into pictures and sound.
import * as THREE from '../../vendor/three.module.js';
import { W, H } from '../sim/missions.js';
import { UNITS, POWERS } from '../sim/data.js';
import { manOffset } from '../sim/sim.js';
import { Kind, Soldiers, POSE, modelMaterial, makeTrackMaterial } from './army.js';
import { Ground, THEMES } from './ground.js';
import { Effects, Marks } from './effects.js';

const PITCH = 50 * Math.PI / 180, SUN = new THREE.Vector3(-.55, .75, -.35).normalize();
const MEN = { rifle: 0, rocket: 1, conscript: 0, breaker: 1 };
const LENGTH = { warden: 7.2, lynx: 6.4, raider: 5.2, jackal: 5.5, boar: 6.7, mammoth: 8.4, hailstorm: 6.6, heavy: 8.4, flak: 6.4, truck: 6.6, goliath: 11.5, colossus: 19 };
const TRACK = { warden: 1.47, lynx: 1.34, jackal: 1.18, boar: 1.4, mammoth: 1.8, heavy: 1.8, flak: 1.34, goliath: 2.32, colossus: 3.75 };
const SHOT = { mgnest: 'mg', rifle: 'rifle', conscript: 'rifle', raider: 'mg', lynx: 'auto', vulture: 'auto', heli: 'auto', flak: 'auto', heavy: 'tank', command: 'mg', atgun: 'at', warden: 'tank', jackal: 'at', boar: 'tank', mammoth: 'tank', howitzer: 'howitzer', goliath: 'siege', colossus: 'siege', rail: 'rail' };
const lerp = (a, b, t) => a + (b - a) * t, wrap = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
const seeded = (s) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
const M = new THREE.Matrix4(), F = new THREE.Vector3(), U = new THREE.Vector3(), R = new THREE.Vector3(), P = new THREE.Vector3();

export const createRenderer = (canvas) => {
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.toneMapping = THREE.ACESFilmicToneMapping; r.outputColorSpace = THREE.SRGBColorSpace;
  return r;
};

/** Textures and geometry shared by every mission. Uploaded once. */
export class Library {
  constructor(army, field) { this.army = army; this.field = field; this.cache = new Map(); }
  async set(pack, n) { const k = pack === this.army ? n : 'f:' + n; if (!this.cache.has(k)) this.cache.set(k, (async () => ({ c: await pack.tex(n + '.c', { srgb: true }), n: pack.has(n + '.n') ? await pack.tex(n + '.n') : null, o: pack.has(n + '.o') ? await pack.tex(n + '.o') : null }))()); return this.cache.get(k); }
  async misc() {
    return this._m ||= (async () => { const f = this.field; return { fxc: await f.tex('fx.c', { flip: false, mip: false }), fxa: await f.tex('fx.a', { flip: false, mip: false }), trc: await f.tex('track.c', { srgb: true, repeat: true, flip: false }), trn: await f.tex('track.n', { repeat: true, flip: false }) }; })();
  }
}

export class View {
  static async create(renderer, lib, groundPack, sim, theme, sound, quality) {
    const v = new View(); await v.init(renderer, lib, groundPack, sim, theme, sound, quality); return v;
  }
  async init(renderer, lib, groundPack, sim, themeName, sound, quality) {
    const T = this.theme = THEMES[themeName], scene = this.scene = new THREE.Scene();
    this.r = renderer; this.sim = sim; this.sound = sound; this.q = quality; this.time = 0; this.vis = new Map(); this.wrecks = []; this.corpses = []; this.shells = new Map(); this.selected = new Set(); this.ghost = null; this.showZone = 0; this.shake = 0; this.jets = []; this.pings = []; this.aimAt = null;
    this.cam = new THREE.PerspectiveCamera(30, 2, 5, 420); this.tx = sim.m.hq[0] + 26; this.tz = sim.m.hq[1] + 6; this.dist = 72; this.minD = 34; this.maxD = 118;
    renderer.toneMappingExposure = T.expo; scene.background = new THREE.Color(T.fog); scene.fog = new THREE.Fog(T.fog, 120, 290);
    const L = await lib.misc(), names = ['command', 'mgnest', 'atgun', 'howitzer', 'sam', 'rail', 'barricade', 'depot', 'mine', 'warden', 'lynx', 'raider', 'jackal', 'boar', 'mammoth', 'hailstorm', 'vulture', 'wasp', 'goliath', 'colossus', 'falcon', 'heli', 'truck', 'heavy', 'flak'], need = new Set(['command', ...sim.powers.flatMap((p) => ({ airstrike: ['falcon'], reserve: ['warden'] })[p.key] || []), ...sim.m.waves.flat().map((w) => w[0]), ...(sim.kinds || [...names, 'rifle', 'rocket', 'conscript', 'breaker'])]);
    // light
    this.sky = new Uint16Array(lib.field.bytes('env.' + T.env)); this.light(); scene.environmentIntensity = T.night ? 3 : .8;
    const sun = this.sun = new THREE.DirectionalLight(T.sun, T.sunI); sun.castShadow = true; const s = sun.shadow; s.mapSize.set(quality.high ? 2048 : 1024, quality.high ? 2048 : 1024); s.bias = -.0007; s.normalBias = .05; s.camera.near = 10; s.camera.far = 260; scene.add(sun, sun.target);
    scene.add(new THREE.HemisphereLight(T.sky, T.earth, T.hemi));
    if (T.night) { const l = new THREE.PointLight('#ffd9a0', 900, 42, 1.6); l.position.set(sim.m.hq[0] + 3, 9, sim.m.hq[1]); scene.add(l); }
    // ground
    const g4 = await Promise.all([0, 1, 2, 3].map(async (i) => ({ c: await groundPack.tex(i + '.c', { srgb: true, repeat: true, aniso: quality.high ? 8 : 4 }), n: await groundPack.tex(i + '.n', { repeat: true }) })));
    this.ground = new Ground(scene, renderer, sim.terrain, T, g4, quality); this.y = (x, z) => this.ground.y(x, z); if (sim.m.river) this.ground.bridges(scene, g4[2]);
    this.gtex = g4;
    // army
    this.kinds = {}; const trk = makeTrackMaterial(L.trc, L.trn), CAP = { mine: 60, barricade: 40, wasp: 60, command: 1, goliath: 2, colossus: 1, falcon: 2, rail: 12, howitzer: 16, sam: 20, depot: 6 };
    await Promise.all(names.filter((n) => need.has(n)).map(async (n) => { const t = await lib.set(lib.army, n); this.kinds[n] = new Kind(scene, lib.army.model(n), modelMaterial(t), trk, CAP[n] || 36); }));
    this.men = {}; await Promise.all(Object.keys(MEN).filter((n) => need.has(n)).map(async (n) => { const t = await lib.set(lib.army, n); this.men[n] = new Soldiers(scene, lib.army.model(n), t, MEN[n]); }));
    this.fx = new Effects(scene, L.fxc, L.fxa, T); this.marks = new Marks(scene, this.y);
    await this.dress(lib, T);
    renderer.compile(scene, this.cam);
  }

  /** Light from the sky, worked out on the graphics chip from a small picture. */
  light() {
    const raw = this.sky, h = Math.sqrt(raw.length / 8) | 0, flip = new Uint16Array(raw.length); for (let y = 0; y < h; y++) flip.set(raw.subarray(y * h * 8, (y + 1) * h * 8), (h - 1 - y) * h * 8);
    const env = new THREE.DataTexture(flip, h * 2, h, THREE.RGBAFormat, THREE.HalfFloatType); env.mapping = THREE.EquirectangularReflectionMapping; env.flipY = false; env.minFilter = env.magFilter = THREE.LinearFilter; env.needsUpdate = true;
    const pm = new THREE.PMREMGenerator(this.r); this.env?.dispose(); this.env = pm.fromEquirectangular(env); this.scene.environment = this.env.texture; pm.dispose(); env.dispose();
  }
  /** The phone took the graphics memory away and gave it back. Pictures reload by themselves; what was painted here must be painted again. */
  restore() { this.light(); this.ground.repaint(); this.place(0); }

  // ------------------------------------------------------------ scenery
  async dress(lib, T) {
    const m = this.sim.m, ter = this.sim.terrain, rnd = seeded(m.id.charCodeAt(1) * 977 + 13), scene = this.scene, col = new THREE.Color();
    const open = (x, z, r) => !ter.blocked(x, z) && ter.road(x, z) > r && Math.hypot(x - m.hq[0], z - m.hq[1]) > 14 && !m.nodes.some((n) => Math.hypot(n[0] - x, n[1] - z) < 6) && ter.water(x, z) < .05 && !m.ruins.some((b) => ter.inBox(x, z, b, 1.5));
    const inst = async (n, list, tint) => { // [x, y, z, scale, yaw, tilt]
      if (!list.length) return; const t = await lib.set(lib.field, n), p = lib.field.model(n).parts.hull, im = new THREE.InstancedMesh(p.geo, modelMaterial(t, { color: tint || '#ffffff' }), list.length);
      list.forEach(([x, y, z, s, a, b], i) => { M.makeRotationFromEuler(new THREE.Euler(b || 0, a, (b || 0) * .6)).scale(P.set(s, s, s)).setPosition(x, y, z); im.setMatrixAt(i, M); }); im.castShadow = im.receiveShadow = true; im.frustumCulled = false; scene.add(im); if (n !== 'jersey') list.forEach((p, i) => this.loose.push([im, i, p[0], p[2]]));
    };
    this.loose = [];
    // rocks along the ridges and scattered about
    const rocks = [[], [], []], tint = { fields: '#a59c8b', desert: '#cf9f80', snow: '#8b9098', river: '#8f897c', highland: '#99937f', night: '#7a808c', ash: '#85786d', dusk: '#b58d72' }[m.theme];
    for (let i = 0; i < 900 && rocks[0].length + rocks[1].length < 150; i++) { const x = rnd() * W, z = rnd() * H, k = ter.ridge(x, z); if (k > .42 && k < .85) rocks[(rnd() * 2) | 0].push([x, this.y(x, z) - .3, z, .35 + rnd() * rnd() * 1.3, rnd() * 6.3, rnd() * .5]); }
    for (let i = 0; i < 260 && rocks[2].length < 70; i++) { const x = rnd() * W, z = rnd() * H; if (open(x, z, 3.5)) rocks[2].push([x, this.y(x, z) - .1, z, .3 + rnd() * .8, rnd() * 6.3, 0]); }
    await Promise.all([inst('rocka', rocks[0], tint), inst('rockb', rocks[1], tint), inst('rockc', rocks[2], tint)]);
    // stores near the base and the supply points
    const crates = [], barrels = [], tyres = [], jersey = [], logs = [], put = (l, x, z, s = 1, a = rnd() * 6.3) => { if (!ter.blocked(x, z)) l.push([x, this.y(x, z), z, s, a, 0]); };
    for (const [x, z] of m.nodes) { for (let i = 0; i < 4; i++) { const a = i * 1.57 + .6; put(i % 2 ? barrels : crates, x + Math.cos(a) * 4.6, z + Math.sin(a) * 4.6); } }
    for (const b of m.ruins) for (let i = 0; i < 5; i++) { const a = rnd() * 6.3, r = Math.max(b[2], b[3]) * .62; put([barrels, tyres, crates][(rnd() * 3) | 0], b[0] + Math.cos(a) * r, b[1] + Math.sin(a) * (b[3] * .5 + 1.6)); }
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) put(jersey, m.hq[0] + 9.6, m.hq[1] + s * (4.6 + i * 2.75), 1, Math.PI / 2 + (rnd() - .5) * .1);
    for (let i = 0; i < 12; i++) { const x = 30 + rnd() * 100, z = rnd() * H; if (open(x, z, 4)) put(T.env === 'night' ? tyres : logs, x, z, .7 + rnd() * .4); }
    await Promise.all([inst('crate', crates), inst('barrel', barrels, '#8b7a68'), inst('tyre', tyres), inst('jersey', jersey), inst('log', logs, T.snow ? '#cfd6e0' : T.embers ? '#5a4c44' : '#ffffff')]);
    // buildings
    const size = { house: [9, 7], housb: [8, 6], block: [24, 12], works: [16, 9], shed: [26, 6] };
    await Promise.all(m.ruins.map(async ([x, z, w, d, a], i) => {
      const n = w >= 20 ? (d > 9 ? 'block' : 'shed') : w > 12 ? 'works' : i % 2 ? 'housb' : 'house', t = await lib.set(lib.field, n), p = lib.field.model(n).parts.hull, b = new THREE.Mesh(p.geo, modelMaterial(t, { color: T.night ? '#8d929d' : T.embers ? '#b9a698' : '#ffffff' }));
      b.position.set(x, this.y(x, z) - .1, z); b.rotation.y = -(a || 0) + (i % 3 === 1 ? Math.PI : 0); b.scale.set(w / size[n][0], Math.min(1.1, (w / size[n][0] + d / size[n][1]) / 2) * (n === 'block' ? .6 : 1), d / size[n][1]); b.castShadow = b.receiveShadow = true; scene.add(b);
      this.ground.scorch(x, z, Math.max(w, d) * .72, .4);
      if (T.embers || T.night) (this.burn ||= []).push([x + (rnd() - .5) * w * .5, this.y(x, z) + 1, z + (rnd() - .5) * d * .4, 2.6 + rnd() * 2, rnd() * 9]);
    }));
    // trees: pictures of real tree scans, taken from the game camera's angle
    const spots = [];
    for (const [x, z, r] of m.woods) for (let i = 0; i < r * r * .62; i++) { const a = rnd() * 6.3, d = Math.sqrt(rnd()) * r * 1.02; spots.push([x + Math.cos(a) * d, z + Math.sin(a) * d]); }
    for (let i = 0; i < 1500; i++) { const x = -26 + rnd() * (W + 52), z = -34 + rnd() * (H + 56), out = x < -2 || z < -2 || x > W + 2 || z > H + 2, k = ter.ridge(x, z); if (out ? rnd() < .32 && ter.road(x, z) > 5 && ter.water(x, z) < .05 : k > .25 && rnd() < .3 && !m.ruins.length * 0 + (k < .95)) spots.push([x, z]); }
    const small = []; for (let i = 0; i < 420; i++) { const x = rnd() * W, z = rnd() * H; if (open(x, z, 4.2) && small.length < 90 && ter.ridge(x, z) < .05) small.push([x, z]); }
    const by = {}; for (const [l, sm] of [[spots, 0], [small, 1]]) for (const [x, z] of l) { const o = sm ? T.trees[T.trees.length - 1] : T.trees[(rnd() * T.trees.length) | 0]; if (T.night && !sm && rnd() < .5) continue; (by[o[0]] ||= []).push([x, z, o[1] * (.75 + rnd() * .5) * (sm ? .62 : 1), (rnd() * 4) | 0]); }
    const tt = T.night ? '#62709a' : T.env === 'dusk' ? '#d8a480' : T.embers ? '#b5a294' : T.snow ? '#ccd5e2' : '#ffffff';
    await Promise.all(Object.entries(by).map(async ([n, list]) => {
      const j = lib.field.json(n + '.json'), map = await lib.field.tex(n + '.t', { srgb: true, aniso: 2 }), sh = await lib.field.tex(n + '.s', {}), pg = new THREE.PlaneGeometry(1, 1), g = new THREE.InstancedBufferGeometry(); g.index = pg.index; g.setAttribute('position', pg.attributes.position); g.setAttribute('uv', pg.attributes.uv); g.setAttribute('normal', pg.attributes.normal);
      list.sort((a, b) => a[1] - b[1]); const vw = new Float32Array(list.length); g.setAttribute('iV', new THREE.InstancedBufferAttribute(vw, 1));
      (this.own ||= []).push(map); const mat = new THREE.MeshBasicMaterial({ map, color: new THREE.Color(tt).multiplyScalar(n === 'dead' ? 2.4 : 1), alphaTest: n === 'dead' ? .2 : .38, alphaToCoverage: true, side: THREE.DoubleSide }); mat.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float iV;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv.x = (vMapUv.x + iV) * .25;'); };
      const im = new THREE.InstancedMesh(g, mat, list.length), up = new THREE.Vector3(0, Math.cos(PITCH), -Math.sin(PITCH)), nrm = new THREE.Vector3(0, Math.sin(PITCH), Math.cos(PITCH)), rot = new THREE.Matrix4().makeRotationX(-PITCH), shadows = [];
      list.forEach(([x, z, s, v], i) => { const c = P.set(x, this.y(x, z) - .1, z).addScaledVector(up, (j.size / 2 - j.base) * s).addScaledVector(nrm, j.half * .55 * s); M.copy(rot).scale(R.set(j.size * s, j.size * s, 1)).setPosition(c); im.setMatrixAt(i, M); vw[i] = v; shadows.push([x, z, j.shadow * s, v]); if (s < 2 && j.size * s < 6) this.loose.push([im, i, x, z]); });
      im.frustumCulled = false; scene.add(im); if (!T.night) this.ground.shade(sh, shadows); else sh.dispose();
    }));
  }

  /** Clears shrubs, stones and litter off a building site. */
  clearSite(x, z, r) { M.makeScale(0, 0, 0); for (const [im, i, a, b] of this.loose) if (Math.hypot(a - x, b - z) < r) { im.setMatrixAt(i, M); im.instanceMatrix.needsUpdate = true; } }

  // ------------------------------------------------------------ camera
  resize(w, h, ratio) { this.w = w; this.h = h; this.r.setPixelRatio(ratio); this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); this.maxD = Math.min(128, 46 / Math.tan(15 * Math.PI / 180) / Math.max(.8, w / h) * 1.75); this.dist = Math.min(this.dist, this.maxD); }
  pan(dx, dz) { this.tx += dx; this.tz += dz; this.clampCam(); }
  clampCam() { const k = (this.dist - 34) / 90; this.tx = Math.max(8 + k * 24, Math.min(W - 6 - k * 26, this.tx)); this.tz = Math.max(6 + k * 16, Math.min(H - 2 - k * 10, this.tz)); }
  zoom(f, sx, sy) { const a = sx !== undefined && this.groundAt(sx, sy); this.dist = Math.max(this.minD, Math.min(this.maxD, this.dist * f)); this.place(0); if (a) { const b = this.groundAt(sx, sy); if (b) this.pan(a.x - b.x, a.z - b.z); } this.clampCam(); }
  place(dt) {
    const c = this.cam, k = this.shake; this.shake = Math.max(0, k - dt * 2.6);
    c.position.set(this.tx + (Math.random() - .5) * k, Math.sin(PITCH) * this.dist + (Math.random() - .5) * k, this.tz + Math.cos(PITCH) * this.dist); c.lookAt(c.position.x, 0, this.tz); c.updateMatrixWorld();
    const s = this.sun, half = Math.min(78, this.dist * Math.tan(15 * Math.PI / 180) * Math.max(1, c.aspect) * 1.25 + 9), step = half * 2 / s.shadow.mapSize.x;
    const x = Math.round(this.tx / step) * step, z = Math.round((this.tz - 4) / step) * step; s.target.position.set(x, 0, z); s.position.copy(SUN).multiplyScalar(120).add(s.target.position); const sc = s.shadow.camera; if (Math.abs(sc.right - half) > .5) { sc.left = -half; sc.right = half; sc.top = half; sc.bottom = -half; sc.updateProjectionMatrix(); }
  }
  /** Battlefield point under a screen pixel. */
  groundAt(sx, sy) {
    P.set(sx / this.w * 2 - 1, 1 - sy / this.h * 2, .5).unproject(this.cam).sub(this.cam.position).normalize(); if (P.y > -.05) return null;
    let y = 0, x = 0, z = 0; for (let i = 0; i < 4; i++) { const t = (y - this.cam.position.y) / P.y; x = this.cam.position.x + P.x * t; z = this.cam.position.z + P.z * t; y = this.y(x, z); }
    return { x, z };
  }
  screen(x, y, z) { P.set(x, y, z).project(this.cam); return [(P.x + 1) / 2 * this.w, (1 - P.y) / 2 * this.h]; }
  pick(sx, sy, side) {
    let best = null, bd = 1; const mpp = this.w / (2 * this.dist * Math.tan(15 * Math.PI / 180) * this.cam.aspect);
    for (const e of this.sim.ents) { if (e.kind === 'mine' || (side !== undefined && e.side !== side)) continue; const [x, y] = this.screen(e.x, this.y(e.x, e.z) + (e.def.fly || 1), e.z), r = Math.max(30, e.def.r * mpp * 1.05), d = Math.hypot(x - sx, y - sy) / r; if (d < bd) { bd = d; best = e; } }
    return best;
  }
  hear(n, x, z, vol = 1, rate = 1) { if (!this.sound) return; const [sx] = this.screen(x, 0, z), d = Math.hypot(x - this.tx, (z - this.tz) * 1.2), near = Math.max(0, 1 - Math.max(0, d - this.dist * .35) / 90) ** 1.6; this.sound(n, vol * near * (1.25 - this.dist / 260), Math.max(-.9, Math.min(.9, sx / this.w * 2 - 1)) * .7, rate); }

  // ------------------------------------------------------------ events from the simulation
  handle(e) {
    const fx = this.fx, G = this.ground, y = (x, z) => this.y(x, z);
    if (e.type === 'fire') return this.fireEvent(e);
    if (e.type === 'land') {
      const s = e.shot, sh = this.shells.get(s.id); this.shells.delete(s.id); const gy = y(e.x, e.z);
      if (e.air) { fx.explosion(e.x, gy + (sh?.ty || 8), e.z, .8); this.hear('boom1', e.x, e.z, .7, 1.2); return; }
      if (e.size >= 1) { fx.explosion(e.x, gy, e.z, e.size * .8, { dirt: !e.armor || s.splash }); s.splash > 3 ? G.crater(e.x, e.z, 1.6 + e.size * 1.1) : G.scorch(e.x, e.z, 2); this.hear(e.size > 2 ? 'boom2' : 'dirt', e.x, e.z, .55 + e.size * .2, .9 + Math.random() * .25); if (e.size > 2) this.shake = Math.max(this.shake, .7); }
      else if (e.hit) { fx.explosion(e.x + (s.x0 - e.x) * .05, gy + 1.2, e.z + (s.z0 - e.z) * .05, e.armor === 'inf' ? .55 : .45, { dirt: e.armor === 'inf' }); if (e.armor === 'heavy' || e.armor === 'light') { fx.sparks(e.x, gy + 1.5, e.z, 10, 12); this.hear('clang', e.x, e.z, .55, .8 + Math.random() * .4); } this.hear('boom1', e.x, e.z, .4, 1.1 + Math.random() * .3); }
      else { fx.explosion(e.x, gy, e.z, .5, { dirt: true }); G.churn(e.x, e.z, 1.3, .6); G.scorch(e.x, e.z, 1, .5); this.hear('dirt', e.x, e.z, .35, 1.3); }
    }
    if (e.type === 'boom') {
      const air = e.air ? 1.5 : 0; fx.explosion(e.x, y(e.x, e.z) + air, e.z, e.size, { dirt: e.dirt }); G.crater(e.x, e.z, 1.4 + e.size * 1.2); this.hear(e.size > 2 ? 'boom2' : 'boom1', e.x, e.z, .5 + e.size * .2, .85 + Math.random() * .3); this.shake = Math.max(this.shake, e.size * .32);
      if (e.fire) { this.fireZone = [...(this.fireZone || []), { x: e.x, z: e.z, t: 9 }]; G.scorch(e.x, e.z, POWERS.fire.r * 1.2, 1); this.hear('boom3', e.x, e.z, .9); }
    }
    if (e.type === 'death') this.die(e);
    if (e.type === 'mandown') { const v = this.vis.get(e.id)?.men?.[e.man]; if (v) { this.corpses.push({ kind: e.kind, x: v.x, z: v.z, a: v.a, t: 0 }); if (this.corpses.length > 60) this.corpses.shift(); } }
    if (e.type === 'jet') { this.jets.push({ x: e.x, z: e.z, a: e.a, at: e.at }); this.sound?.('jet', .9, 0, 1); }
    if (e.type === 'power' && e.key !== 'repair' && e.key !== 'reserve') this.pings.push({ x: e.x, z: e.z, r: POWERS[e.key].r, t: 0, d: 2.6, c: [1, .45, .2] });
    if (e.type === 'mend') { const en = this.sim.get(e.id); if (en) for (let i = 0; i < 6; i++) fx.glow(e.x + (Math.random() - .5) * en.def.r * 2, y(e.x, e.z) + .5 + Math.random() * 2, e.z + (Math.random() - .5) * en.def.r * 2, .8, .7, .4, .8, 1, .8); }
    if (e.type === 'place') { this.clearSite(e.x, e.z, UNITS[e.kind].r * 1.25 + .6); for (let i = 0; i < 8; i++) fx.puff(e.x + (Math.random() - .5) * 5, y(e.x, e.z) + .3, e.z + (Math.random() - .5) * 5, 1, 3.2, 1.1, [.62, .54, .42], .4); G.churn(e.x, e.z, UNITS[e.kind].r * 1.5, .75); }
    if (e.type === 'rank' || e.type === 'upgraded') { fx.add({ k: 3, x: e.x, y: y(e.x, e.z) + 1, z: e.z, s: 1, s1: 9, life: .5, r: 1, gr: .8, b: .35, a: .8, fade: 1 }); fx.sparks(e.x, y(e.x, e.z) + 2, e.z, 10, 6, [1, .85, .4]); }
  }
  fireEvent(e) {
    const s = this.sim.map.get(e.id), v = this.vis.get(e.id); if (!s || !v) return; const t = this.sim.map.get(e.target), fx = this.fx, foe = s.side === 1;
    const p = this.muzzle(s, v, e).clone(), tx = e.shot ? e.shot.x : t ? t.x : s.x + Math.cos(s.ta) * 10, tz = e.shot ? e.shot.z : t ? t.z : s.z + Math.sin(s.ta) * 10, ty = this.y(tx, tz) + (t?.def.fly || 1.1), dx = Math.cos(s.def.men ? v.men[e.man]?.a ?? s.ta : s.ta), dz = Math.sin(s.def.men ? v.men[e.man]?.a ?? s.ta : s.ta);
    if (e.proj === 'bullet') {
      const miss = e.hit ? .5 : 2; fx.muzzle(p, dx, dz, e.heavy ? .62 : s.def.men ? .34 : .5); fx.tracer(p, tx + (Math.random() - .5) * miss, ty, tz + (Math.random() - .5) * miss, e.heavy, foe);
      if (Math.random() < .55 && t && !t.def.fly) fx.hitDust(tx, this.y(tx, tz), tz, e.heavy ? 1.3 : 1); if (v.men?.[e.man]) v.men[e.man].fire = .12; else v.rec[e.wi] = .12;
      const n = e.wi && SHOT[s.kind] !== 'mg' ? 'mg' : SHOT[s.kind] || 'mg'; if (this.time - (v.snd || 0) > (s.def.men ? .1 : .085)) { v.snd = this.time; this.hear(n, s.x, s.z, s.def.men ? .3 : .42, .92 + Math.random() * .18); }
    } else if (e.proj === 'rail') {
      v.rec[0] = 1.1; fx.muzzle(p, dx, dz, 2); for (let i = 0; i < 26; i++) { const d = i / 26 * e.len; fx.glow(p.x + Math.cos(e.a) * d, p.y, p.z + Math.sin(e.a) * d, 1.7, .32 + i * .004, .45, .75, 1, .9); }
      fx.add({ k: 2, x: p.x + Math.cos(e.a) * e.len * .5, y: p.y, z: p.z + Math.sin(e.a) * e.len * .5, vx: Math.cos(e.a) * .01, vz: Math.sin(e.a) * .01, vy: 0, s: .6, len: e.len * 100, life: .22, r: .6, gr: .85, b: 1, fade: 1 }); fx.flash(p.x, p.y, p.z, 500, .25, '#9fd0ff'); this.hear('rail', s.x, s.z, 1); this.shake = Math.max(this.shake, .35);
    } else {
      const big = e.big || s.kind === 'howitzer', rocket = e.proj === 'rocket' || e.salvo, sh = e.shot; if (v.men?.[e.man]) v.men[e.man].fire = .5; else v.rec[e.wi] = s.def.boss ? 1.3 : rocket ? .1 : .75;
      fx.muzzle(p, dx, dz, rocket ? .8 : big ? 2.3 : 1.35); if (big || e.proj === 'shell') { this.ground.churn(p.x + dx * 1.5, p.z + dz * 1.5, 1.6, .25); for (let i = 0; i < 3; i++) fx.puff(s.x + dx * 3 + (Math.random() - .5) * 3, this.y(s.x, s.z) + .3, s.z + dz * 3 + (Math.random() - .5) * 3, .8, 3, .9, [.66, .58, .46], .3); }
      this.shells.set(sh.id, { s: sh, x: p.x, y: p.y, z: p.z, ty: t?.def.fly || 1.2, rocket, arc: e.proj === 'arc', big, foe, t: 0 }); this.hear(rocket ? 'rocket' : e.wi && s.def.boss ? 'tank' : SHOT[s.kind] || 'tank', s.x, s.z, rocket ? .5 : big ? 1 : .7, .92 + Math.random() * .16); if (e.big) this.shake = Math.max(this.shake, .5);
    }
  }
  muzzle(s, v, e) {
    if (s.def.men) { const m = v.men[e.man] || v.men[0]; return P.set(m.x + Math.cos(m.a) * 1.05, this.y(m.x, m.z) + (m.pose === POSE.kneel ? 1.25 : 1.8), m.z + Math.sin(m.a) * 1.05); }
    if (s.kind === 'command') { const a = s.wp[0].target && this.sim.map.get(s.wp[0].target); return P.set(s.x + 2.2, this.y(s.x, s.z) + 3.3, s.z + (a && a.z < s.z ? -2 : 2.4)); }
    const second = (e.n || 0) % 2 || (e.salvo && e.n % 2); const k = this.kinds[s.kind];
    if (e.wi && s.kind === 'colossus') { const o = v.o; this.kinds.colossus.muzzle(v.base, o, second, P); return P.lerp(R.set(s.x, P.y + 1, s.z), .3); }
    if (e.wi && s.def.fly) return k.muzzle(v.base, v.o, second, P);
    if (e.wi) return P.set(s.x + Math.cos(s.ta) * 1.6, this.y(s.x, s.z) + (s.def.boss ? 4.2 : 2.9), s.z + Math.sin(s.ta) * 1.6);
    return k.muzzle(v.base, v.o, second, P);
  }
  die(e) {
    const d = UNITS[e.kind], fx = this.fx, y = this.y(e.x, e.z), v = this.vis.get(e.id); if (d.men || e.kind === 'mine') return;
    if (e.kind === 'wasp') { fx.explosion(e.x, y + 4, e.z, .5); this.hear('boom1', e.x, e.z, .4, 1.5); return; }
    const size = d.boss ? 4 : d.fly ? 1.7 : e.kind === 'command' ? 4 : d.build === 'def' ? 1.6 : 1.3 + d.r * .28; fx.explosion(e.x, y + (d.fly || 0), e.z, size); if (d.boss || e.kind === 'command') for (let i = 0; i < 7; i++) this.later(.15 + i * .22, () => { const a = Math.random() * 6.3, r = Math.random() * d.r; fx.explosion(e.x + Math.cos(a) * r, y + Math.random() * 2, e.z + Math.sin(a) * r, 1.2 + Math.random()); this.hear('boom2', e.x, e.z, .8, .8 + Math.random() * .4); this.shake = 1.2; });
    this.ground.scorch(e.x, e.z, d.r * 1.7, 1); this.shake = Math.max(this.shake, d.boss ? 2.4 : .5); this.hear(d.boss || e.kind === 'command' ? 'boom3' : 'boom2', e.x, e.z, .95, .9 + Math.random() * .2);
    if (v?.base) this.wrecks.push({ kind: e.kind, base: v.base.clone(), o: { ...v.o, recoil: 0, tint: [.13, .12, .115], pop: d.build === 'def' || d.fly ? null : { y: 0, x: 0, rx: 0, rz: 0 } }, vy: 5 + Math.random() * 3, spin: (Math.random() - .5) * 2.4, x: e.x, z: e.z, r: d.r, t: 0, life: d.boss ? 60 : d.build === 'def' ? 7 : 26, fall: d.fly ? d.fly : 0, struct: d.build === 'def' || e.kind === 'command', smoke: 0 });
    if (this.wrecks.length > 18) this.wrecks.shift();
  }
  later(d, f) { (this.timers ||= []).push({ at: this.time + d, f }); }

  // ------------------------------------------------------------ one frame
  update(dt, alpha, live = true) {
    this.time += dt; const fx = this.fx, sim = this.sim, T = this.time; this.place(dt);
    if (this.timers) this.timers = this.timers.filter((t) => t.at > T || (t.f(), false));
    for (const k in this.kinds) this.kinds[k].begin(); for (const k in this.men) this.men[k].begin(); this.marks.begin();
    const seen = new Set();
    for (const e of sim.ents) { seen.add(e.id); this.unit(e, dt, alpha, live); }
    for (const id of this.vis.keys()) if (!seen.has(id)) this.vis.delete(id);
    this.drawWrecks(dt); this.drawCorpses(dt); this.drawShells(dt); this.drawJets(dt); this.drawMarks(dt);
    if (this.fireZone) for (const f of this.fireZone) { f.t -= dt; if (f.t > .4 && Math.random() < dt * 34) { const a = Math.random() * 6.3, r = Math.sqrt(Math.random()) * POWERS.fire.r, x = f.x + Math.cos(a) * r, z = f.z + Math.sin(a) * r; fx.sheet('flame', x, this.y(x, z), z, 3 + Math.random() * 3.5, 1.1, { loop: 1, seed: Math.random() * 24 | 0 }); if (Math.random() < .4) fx.puff(x, this.y(x, z) + 3, z, 2, 6, 2.4, [.14, .12, .11], .6, { vy: 3 }); } }
    if (this.burn) for (const b of this.burn) { if ((b[4] -= dt) < 0) { b[4] = .34; fx.sheet('flame', b[0] + (Math.random() - .5), b[1], b[2], b[3], 1, { loop: 1, seed: Math.random() * 24 | 0 }); fx.puff(b[0], b[1] + b[3] * .8, b[2], 1.6, 6.5, 4.2, [.2, .18, .17], .42, { vy: 2.6 }); if (this.theme.night) fx.glow(b[0], b[1], b[2], b[3] * 4.5, .5, .55, .26, .08, .5); } }
    if (this.theme.embers && Math.random() < dt * 14 * this.theme.embers) fx.add({ k: 1, x: this.tx + (Math.random() - .5) * 70, y: Math.random() * 6, z: this.tz + (Math.random() - .5) * 40, vx: 2.4, vy: 1.1, vz: -.5, s: .3, s1: .16, life: 3, r: 1, gr: .45, b: .15, a: .9, fade: 1 });
    if (this.theme.snow && Math.random() < dt * 60) fx.add({ k: 1, x: this.tx + (Math.random() - .5) * 90, y: 14 + Math.random() * 8, z: this.tz + (Math.random() - .5) * 50, vx: 2.6, vy: -4.5, vz: .8, s: .24, s1: .24, life: 3.6, r: .8, gr: .85, b: .9, a: .5 });
    for (const k in this.kinds) this.kinds[k].end(); for (const k in this.men) this.men[k].end();
    fx.update(dt); this.marks.end(); this.ground.update(T); this.r.render(this.scene, this.cam);
  }

  unit(e, dt, alpha, live) {
    let v = this.vis.get(e.id); const d = e.def, x = lerp(e.px, e.x, alpha), z = lerp(e.pz, e.z, alpha), a = e.pa + wrap(e.a - e.pa) * alpha, ta = e.pta + wrap(e.ta - e.pta) * alpha;
    if (!v) { v = { y: this.y(x, z), up: new THREE.Vector3(0, 1, 0), base: new THREE.Matrix4(), rec: [0, 0, 0], roll: 0, rotor: Math.random() * 6, o: {}, bank: 0, lx: x, lz: z, dust: 0, smoke: 0 }; this.vis.set(e.id, v); }
    const moved = Math.hypot(x - v.lx, z - v.lz); v.lx = x; v.lz = z; const g = this.y(x, z);
    if (d.men) { this.squad(e, v, x, z, a, ta, dt); this.bar(e, x, g + 3.6, z); return; }
    for (let i = 0; i < 3; i++) v.rec[i] = Math.max(0, v.rec[i] - dt * (v.rec[i] > .5 ? 3 : 1.6));
    if (d.fly) {
      const h = d.fly + Math.sin(this.time * 1.7 + e.id) * .4; v.bank = lerp(v.bank, wrap(e.a - e.pa) * 5, dt * 3); F.set(Math.cos(a), d.bomb ? -.18 : -.1 * Math.min(1, e.v / 8), Math.sin(a)).normalize(); U.set(-Math.sin(a) * v.bank, 1, Math.cos(a) * v.bank).normalize(); v.y = g + h; v.rotor += dt * 34;
      if (d.bomb && Math.random() < dt * 6) this.fx.glow(x, v.y, z, .9, .2, 1, .2, .1, .7);
      if (!d.bomb) { if ((v.wash = (v.wash || 0) - dt) < 0) { v.wash = .22; this.fx.puff(x + (Math.random() - .5) * 7, g + .3, z + (Math.random() - .5) * 7, 1.4, 4, .9, [.6, .54, .44], .2); } }
    } else if (d.veh) {
      const L = (LENGTH[e.kind] || 6) * .42, wd = d.r * .5, c = Math.cos(a), s = Math.sin(a), yf = this.y(x + c * L, z + s * L), yb = this.y(x - c * L, z - s * L), yr = this.y(x - s * wd, z + c * wd), yl = this.y(x + s * wd, z - c * wd);
      F.set(c * L * 2, yf - yb, s * L * 2).normalize(); R.set(-s * wd * 2, yr - yl, c * wd * 2).normalize(); U.crossVectors(R, F).normalize(); if (v.rec[0] > .5 && !d.boss) U.x -= Math.cos(ta) * .02, U.z -= Math.sin(ta) * .02;
      v.up.lerp(U, Math.min(1, dt * 7)).normalize(); U.copy(v.up); v.y = lerp(v.y, (yf + yb) / 2 * .5 + Math.max(g, (yr + yl) / 2) * .5, Math.min(1, dt * 9)); v.roll -= moved * 2;
      if (moved > .001 && live) { v.dust -= moved; if (v.dust < 0) { v.dust = 2.2; const w = TRACK[e.kind]; for (const q of w ? [-w, w] : [-1, 1]) { const tx = x - c * L - s * q, tz = z - s * L + c * q; this.ground.tread(tx, tz, a, w ? w * .19 : .18); if (Math.random() < .5) this.fx.puff(tx, g + .2, tz, .7, 2.6, 1, this.theme.snow ? [.85, .88, .94] : [.62, .54, .42], .26); } } this.ground.tread(x - c * L * .4 - s * (TRACK[e.kind] || 1), z - s * L * .4 + c * (TRACK[e.kind] || 1), a, .12); }
      if (this.theme.night && e.side === 1 && Math.abs(moved) >= 0) for (const q of [-1, 1]) this.marksGlow(x + c * L * 1.15 - s * q * wd * .7, v.y + 1.3, z + s * L * 1.15 + c * q * wd * .7);
    } else { F.set(1, 0, 0); U.set(0, 1, 0); v.y = this.y(x, z) - .05; if (e.kind !== 'command' && e.kind !== 'depot' && e.kind !== 'barricade') F.set(1, 0, 0); }
    R.crossVectors(F, U).normalize(); U.crossVectors(R, F); v.base.makeBasis(F, U, R).setPosition(x, v.y, z);
    if (!e.ready) { const k = .35 + .65 * (e.prog || 0); v.base.scale(P.set(1, k, 1)); if (Math.random() < dt * 9) this.fx.puff(x + (Math.random() - .5) * d.r * 2, g + .4, z + (Math.random() - .5) * d.r * 2, .8, 2.4, .8, [.62, .54, .42], .35); if (Math.random() < dt * 5) this.fx.sparks(x + (Math.random() - .5) * d.r, g + 1.2, z + (Math.random() - .5) * d.r, 3, 3.5); }
    const f = e.hp / e.max, o = v.o, tgt = e.wp[0] && this.sim.map.get(e.wp[0].target); o.turret = d.fly ? 0 : wrap(ta - (d.veh ? a : 0)); o.recoil = v.rec[0] * (d.boss ? .9 : .62); o.roll = v.roll; o.rotor = v.rotor;
    let pitch = 0; if (e.kind === 'howitzer') pitch = tgt ? .72 : .5; else if (e.def.weapons[0]?.rocketArt) pitch = tgt ? .6 : .05; else if (e.kind === 'sam') pitch = tgt?.def.fly ? .5 : .22; else if (tgt?.def.fly && !d.boss) pitch = .35; else if (tgt) pitch = Math.max(-.12, Math.min(.2, (this.y(tgt.x, tgt.z) - v.y) / Math.max(6, Math.hypot(tgt.x - x, tgt.z - z)))); v.pitch = lerp(v.pitch || 0, pitch, Math.min(1, dt * 3)); o.pitch = v.pitch;
    const flash = Math.max(0, 1 - (this.sim.t - e.hurt) * 9); o.tint = f < .5 || flash > 0 ? [(.55 + .45 * Math.min(1, f * 2)) * (1 + flash * .5), (.55 + .45 * Math.min(1, f * 2)) * (1 + flash * .3), (.55 + .45 * Math.min(1, f * 2)) * (1 + flash * .25)] : null;
    this.kinds[e.kind]?.put(v.base, o);
    if (f < .55 && e.ready && !d.bomb && e.kind !== 'mine' && e.kind !== 'barricade' && (v.smoke -= dt) < 0) { v.smoke = .1 + f * .55; this.fx.puff(x + (Math.random() - .5) * d.r * .6, v.y + (d.fly ? .5 : 2), z + (Math.random() - .5) * d.r * .6, .9, 3.4 + (1 - f) * 2, 1.8, f < .28 ? [.12, .11, .1] : [.42, .41, .4], .55, { vy: 2.4 }); if (f < .28) this.fx.sheet('flame', x + (Math.random() - .5) * d.r * .5, v.y + (d.fly ? 0 : 1.6), z, 2.2, .7, { loop: 1, seed: Math.random() * 24 | 0 }); }
    this.bar(e, x, v.y + (d.fly ? 3.6 : e.kind === 'command' ? 7 : d.boss ? 7.5 : 4.4), z);
  }
  marksGlow(x, y, z) { if (Math.random() < .5) this.fx.add({ k: 1, x, y, z, s: 1.5, s1: 1.5, life: .05, r: 1, gr: .85, b: .55, a: .75 }); }
  bar(e, x, y, z) { const f = e.hp / e.max, sel = this.selected.has(e.id); if (e.kind === 'mine' || (e.def.bomb && f > .99) || e.def.boss) return; const pips = e.side === 0 && (e.level > 1 || e.rank) ? Math.max(e.level - 1, e.rank) : 0; if (e.kind !== 'command' || f < .995 || sel) this.marks.bar(x, y, z, Math.min(6, 1.7 + e.def.r * .95), f, e.side, pips); }

  squad(e, v, x, z, a, ta, dt) {
    const n = Math.min(e.def.men, Math.max(1, Math.ceil(e.hp / e.max * e.def.men))), S = this.men[e.kind]; v.men ||= Array.from({ length: e.def.men }, (_, i) => { const [ox, oz] = manOffset(i, e.def.men); return { x: x + ox, z: z + oz, a, ph: Math.random() * 8, pose: POSE.idle, prev: POSE.idle, k: 1, fire: 0 }; });
    const c = Math.cos(a), s = Math.sin(a), busy = e.target || e.supp > 0;
    for (let i = 0; i < n; i++) {
      const m = v.men[i], [ox, oz] = manOffset(i, e.def.men), tx = x + ox * c - oz * s, tz = z + ox * s + oz * c, dx = tx - m.x, dz = tz - m.z, r = Math.hypot(dx, dz), sp = Math.min(r * 3.4, e.def.speed * 1.6 + 1); m.fire = Math.max(0, m.fire - dt); let pose;
      if (r > .35 && sp > .9) { m.x += dx / r * sp * dt; m.z += dz / r * sp * dt; m.a += wrap(Math.atan2(dz, dx) - m.a) * Math.min(1, dt * 9); m.ph += sp * dt * 1.75; const f = m.ph % 8, i0 = f | 0; S.put(m.x, this.y(m.x, m.z), m.z, m.a, i0, (i0 + 1) % 8, f - i0, 1.5, 1.3); m.pose = POSE.stand; m.prev = i0; m.k = 0; if (Math.random() < dt * 1.2) this.fx.puff(m.x, this.y(m.x, m.z) + .1, m.z, .3, 1.1, .6, this.theme.snow ? [.85, .88, .94] : [.62, .54, .42], .25); continue; }
      const face = e.target ? ta : a; m.a += wrap(face + (i % 3 - 1) * .1 - m.a) * Math.min(1, dt * 8); const low = i % 2 === 1 || (e.side === 0 && e.idle > 2.5) || e.supp > .4; pose = busy ? (low ? (m.fire > 0 ? POSE.kfire : POSE.kneel) : m.fire > 0 ? POSE.fire : POSE.stand) : e.side === 0 && e.idle > 2.5 && i % 2 ? POSE.kneel : POSE.idle;
      if (pose !== m.pose) { m.prev = m.pose; m.pose = pose; m.k = 0; } m.k = Math.min(1, m.k + dt * (m.fire > 0 ? 22 : 7)); S.put(m.x, this.y(m.x, m.z), m.z, m.a, m.prev, m.pose, m.k, 1.5, 1.3);
    }
  }
  drawCorpses(dt) { this.corpses = this.corpses.filter((c) => (c.t += dt) < 11); for (const c of this.corpses) { const f = Math.min(2.999, c.t * 6.5), i = f | 0, y = this.y(c.x, c.z) - Math.max(0, c.t - 9) * .3; this.men[c.kind].put(c.x, y, c.z, c.a, c.t > .46 ? POSE.lie : POSE.fall + i, c.t > .46 ? POSE.lie : POSE.fall + i + 1, f - i, 1.5, .9); } }
  drawWrecks(dt) {
    this.wrecks = this.wrecks.filter((w) => (w.t += dt) < w.life);
    for (const w of this.wrecks) {
      const y = this.y(w.x, w.z), sink = Math.max(0, w.t - w.life + 3) * .8; M.copy(w.base); if (w.fall > 0) { w.fall -= dt * (4 + w.t * 16); M.elements[13] = y + Math.max(.2, w.fall); if (w.fall <= .2) { w.fall = 0; this.fx.explosion(w.x, y, w.z, 1.9, { dirt: true }); this.ground.crater(w.x, w.z, 4); this.hear('boom2', w.x, w.z, .8); } } else if (UNITS[w.kind].fly) M.elements[13] = y + .2;
      M.elements[13] -= sink; if (w.struct) M.scale(P.set(1, Math.max(.3, 1 - w.t * 1.6), 1));
      const p = w.o.pop; if (p && !['raider', 'hailstorm', 'truck'].includes(w.kind)) { if (w.vy > -90) { w.vy -= dt * 17; p.y += w.vy * dt; p.rz += w.spin * dt * 1.4; p.rx += w.spin * dt; if (p.y < .25 && w.vy < 0) { p.y = .25; p.rx = .22; p.rz = .12; w.vy = -99; } } }
      this.kinds[w.kind].put(M, w.o); if (w.t < w.life - 6 && w.fall <= 0 && (w.smoke -= dt) < 0) { const hot = Math.max(.25, 1 - w.t / w.life); w.smoke = .16 + (1 - hot) * .3; const q = () => (Math.random() - .5) * w.r * .9; this.fx.puff(w.x + q(), y + 2, w.z + q(), 1.2, 6 * hot + 2, 2.8, [.1, .095, .09], .7 * hot, { vy: 3 }); if (w.t < w.life * .6) this.fx.sheet('flame', w.x + q(), y + .8, w.z + q(), 1.6 + w.r * .8 * hot, .9, { loop: 1, seed: Math.random() * 24 | 0 }); }
    }
  }
  drawShells(dt) {
    const fx = this.fx, t = this.sim.t;
    for (const [id, h] of this.shells) {
      const s = h.s, k = Math.min(1, (t - s.t0) / s.dur + dt / s.dur); if (t - s.t0 > s.dur + .3) { this.shells.delete(id); continue; }
      const gy = this.y(s.x, s.z) + h.ty, d = Math.hypot(s.x - h.x, s.z - h.z), x = lerp(h.x, s.x, k), z = lerp(h.z, s.z, k), y = lerp(h.y, gy, k) + (h.arc ? Math.sin(k * Math.PI) * d * .38 : h.rocket ? Math.sin(k * Math.PI) * d * .05 : 0), px = h.lx ?? h.x, py = h.ly ?? h.y, pz = h.lz ?? h.z, vx = x - px, vy = y - py, vz = z - pz; h.lx = x; h.ly = y; h.lz = z;
      const L = Math.hypot(vx, vy, vz); if (L < .01) continue; const inv = 1 / Math.max(dt, .004);
      if (h.rocket) { fx.add({ k: 1, x, y, z, s: 1.5, s1: 1.2, life: .05, r: 1, gr: .7, b: .35, a: 1 }); h.t += L; while (h.t > .75) { h.t -= .75; const q = Math.random(); fx.puff(px + vx * q, py + vy * q, pz + vz * q, .45, 1.9, 1.1, [.86, .84, .8], .48, { vy: .4 }); } }
      else fx.add({ k: 2, x, y, z, vx: vx * inv, vy: vy * inv, vz: vz * inv, s: h.big ? .5 : .26, len: 2.6 / Math.max(10, L * inv), life: .03, r: 1, gr: h.foe ? .5 : .82, b: h.foe ? .25 : .5 });
    }
  }
  drawJets(dt) { this.jets = this.jets.filter((j) => this.sim.t < j.at + 2.4); for (const j of this.jets) { const d = (this.sim.t - j.at) * 74, x = j.x + Math.cos(j.a) * d, z = j.z + Math.sin(j.a) * d; F.set(Math.cos(j.a), 0, Math.sin(j.a)); U.set(0, 1, 0); R.crossVectors(F, U); M.makeBasis(F, U, R).setPosition(x, 20, z); this.kinds.falcon.put(M, {}); this.fx.glow(x - Math.cos(j.a) * 6, 20, z - Math.sin(j.a) * 6, 3, .12, 1, .6, .3, 1); } }
  drawMarks(dt) {
    const K = this.marks, sim = this.sim, T = this.time, BLUE = [.45, .78, 1], RED = [1, .32, .2], GOLD = [1, .8, .4];
    for (const id of this.selected) { const e = sim.get(id); if (!e) { this.selected.delete(id); continue; } const x = this.vis.get(id)?.lx ?? e.x, z = this.vis.get(id)?.lz ?? e.z; K.ring(x, z, e.def.r * 1.12, .2, e.side ? RED : BLUE, .95, 4, T * .6); if (e.path?.length) { const l = e.path[e.path.length - 1]; K.line(x, z, e.path[0][0], e.path[0][1], .16, BLUE, .4, 1); K.ring(l[0], l[1], .8, .2, BLUE, .8); } }
    if (this.selected.size === 1) { const e = sim.get([...this.selected][0]); if (e?.wp.length) { K.ring(e.x, e.z, sim.reach(e, e.wp[0].w), .22, e.side ? RED : BLUE, .5, 40); } }
    for (const n of sim.nodes) if (!n.by) { const hot = this.ghost?.kind === 'depot'; K.ring(n.x, n.z, 3.9, hot ? .42 : .2, GOLD, hot ? .7 + .3 * Math.sin(T * 6) : .5, 10, T * .25); }
    this.ground.U.uZone.value.set(sim.m.front, 0, 0, this.showZone = lerp(this.showZone, this.ghost && this.ghost.zone ? .85 : 0, Math.min(1, dt * 8)));
    const g = this.ghost; if (g && g.x !== undefined) {
      const c = g.ok ? [.45, .95, .6] : RED, d = UNITS[g.kind]; if (g.power) { K.ring(g.x, g.z, g.r, .3, [1, .6, .25], .95, 16, T); K.disc(g.x, g.z, g.r, [1, .5, .2], .16); if (g.power === 'airstrike') { const a = Math.atan2(g.z - sim.hq.z, g.x - sim.hq.x), q = 22; K.line(g.x - Math.cos(a) * q, g.z - Math.sin(a) * q, g.x + Math.cos(a) * q, g.z + Math.sin(a) * q, .5, [1, .6, .25], .8, 1); } }
      else { K.ring(g.x, g.z, d.r, .22, c, .95); K.disc(g.x, g.z, d.r, c, .2); if (d.weapons[0]) { const r = d.weapons[0].range * sim.mod.range; K.ring(g.x, g.z, r, .25, c, .6, 44); if (d.weapons[0].min) K.ring(g.x, g.z, d.weapons[0].min, .2, RED, .5, 20); if (d.weapons[0].proj !== 'arc') this.sight(g, r, c); }
        const k = this.kinds[g.kind]; if (k && !d.men) { M.identity().setPosition(g.x, this.y(g.x, g.z), g.z); k.put(M, { turret: 0, tint: g.ok ? [.75, 1.25, .95] : [1.6, .5, .42] }); } else if (this.men[g.kind]) for (let i = 0; i < d.men; i++) { const [ox, oz] = manOffset(i, d.men); this.men[g.kind].put(g.x + ox, this.y(g.x + ox, g.z + oz), g.z + oz, 0, POSE.stand, POSE.stand, 0, 1.5, g.ok ? 1.6 : .7); } }
    }
    this.pings = this.pings.filter((p) => (p.t += dt) < p.d); for (const p of this.pings) K.ring(p.x, p.z, p.r * (p.shrink ? 1 - p.t / p.d : 1), .3, p.c, .9 * (1 - p.t / p.d), p.shrink ? 0 : 12, T * 1.5);
  }
  /** Shades ground a new gun could not hit because a ridge or building is in the way. */
  sight(g, r, c) { const K = this.marks, ter = this.sim.terrain, n = 40; for (let i = 0; i < n; i++) { const p = i / n * 6.2832, q = (i + 1) / n * 6.2832; let far = r; for (let d = 3; d < r; d += 1.8) { const x = g.x + Math.cos(p + .08) * d, z = g.z + Math.sin(p + .08) * d; if (!ter.clear(g.x, g.z, x, z)) { far = d - 1.4; break; } } if (far < r) K.quad(g.x + Math.cos(p) * far, g.z + Math.sin(p) * far, g.x + Math.cos(p) * r, g.z + Math.sin(p) * r, g.x + Math.cos(q) * r, g.z + Math.sin(q) * r, g.x + Math.cos(q) * far, g.z + Math.sin(q) * far, [.05, .05, .05], .38); } }

  dispose() {
    const tex = new Set(); this.scene.traverse((o) => { if (o.isInstancedMesh) o.dispose(); o.geometry?.dispose(); if (o.material) o.material.dispose(); }); this.ground.dispose(); this.env.dispose(); this.sun.shadow.map?.dispose(); for (const t of this.own || []) t.dispose(); for (const g of this.gtex) { g.c.dispose(); g.n.dispose(); }
  }
}
