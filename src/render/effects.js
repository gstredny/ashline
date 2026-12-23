// Fire, smoke, tracers, sparks and flying dirt. One instanced draw call for all of it.
import * as THREE from '../../vendor/three.module.js';

const MAX = 1100;
const SHEET = { boom: [0, 0, 170, 6, 36], dirt: [1024, 0, 128, 6, 24], flame: [1024, 512, 128, 6, 24], puff: [1792, 0, 128, 2, 16] };
const R = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));

export class Effects {
  constructor(scene, rgb, alpha, theme) {
    this.p = []; this.scene = scene; this.wind = [.9, -.25]; this.smokeTint = theme.night ? [.34, .4, .55] : theme.embers ? [.95, .82, .72] : [1, 1, 1];
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-.5, -.5, 0, .5, -.5, 0, .5, .5, 0, -.5, .5, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.at = ['iA', 'iB', 'iC', 'iD'].map((n) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; });
    this.g = g;
    const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation,
      uniforms: { T: { value: rgb }, A: { value: alpha }, smoke: { value: new THREE.Color(...this.smokeTint) } },
      vertexShader: `attribute vec4 iA, iB, iC, iD; varying vec2 u, v; varying vec4 vC; varying float vK;
void main() { vK = iB.w; vC = iC; u = position.xy; vec4 c = viewMatrix * vec4(iA.xyz, 1.); vec2 q = position.xy * iA.w;
  if (iB.w > 1.5 && iB.w < 2.5) { vec3 d = (viewMatrix * vec4(iD.xyz, 0.)).xyz; vec2 a = normalize(d.xy + 1e-5), b = vec2(-a.y, a.x); q = a * position.x * iD.w + b * position.y * iA.w; c.z += d.z / max(length(d), 1e-4) * position.x * iD.w; }
  else { float s = sin(iB.z), k = cos(iB.z); q = vec2(q.x * k - q.y * s, q.x * s + q.y * k); q.y += iD.w * iA.w; }
  v = vec2(iB.x + (position.x + .5) * iD.x, iB.y + (.5 - position.y) * iD.y);
  vec4 near = c; near.z += iA.w * .45 + .3; c.xy += q; gl_Position = projectionMatrix * c; vec4 n = projectionMatrix * near; gl_Position.z = n.z / n.w * gl_Position.w; }`,
      fragmentShader: `uniform sampler2D T, A; uniform vec3 smoke; varying vec2 u, v; varying vec4 vC; varying float vK;
void main() { float d = length(u) * 2.;
  if (vK < .5) { vec3 c = texture2D(T, v).rgb; float a = texture2D(A, v).r; float hot = smoothstep(.16, .5, c.r - c.b), l = dot(c, vec3(.35, .5, .15)); vec3 lit = min(mix(vec3(l), c, .25), vec3(a * .66)); gl_FragColor = vec4(mix(lit * vC.rgb * smoke, c * 1.15, hot), a * .96) * vC.a; }
  else if (vK < 1.5) { float g = exp(-d * d * 4.5) - .011; if (g <= 0.) discard; gl_FragColor = vec4(vC.rgb * g * vC.a, 0.); }
  else if (vK < 2.5) { float g = smoothstep(1., 0., abs(u.y) * 2.) * smoothstep(-.5, .45, u.x) * smoothstep(.5, .42, u.x); gl_FragColor = vec4((vC.rgb + g * g * .8) * g * vC.a, 0.); }
  else if (vK < 3.5) { float g = smoothstep(.72, .95, d) * smoothstep(1., .95, d); gl_FragColor = vec4(vC.rgb * g * vC.a, g * vC.a * .2); }
  else { if (abs(u.x) + abs(u.y) * 1.4 > .5) discard; gl_FragColor = vec4(vC.rgb * vC.a, vC.a); } }` });
    const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.renderOrder = 10; scene.add(m);
    this.lights = [0, 1].map(() => { const l = new THREE.PointLight('#ffb066', 0, 34, 1.7); l.position.y = 4; scene.add(l); return { l, t: 1, d: 1, i: 0 }; });
  }
  add(o) { if (this.p.length >= MAX) { if (o.k !== 0) return; this.p.shift(); } this.p.push({ t: 0, vx: 0, vy: 0, vz: 0, g: 0, drag: 0, rot: 0, vr: 0, s1: o.s, a: 1, r: 1, gr: 1, b: 1, lift: 0, k: 0, ...o }); }
  flash(x, y, z, i, d = .22, c = '#ffb066') { const l = this.lights.reduce((a, b) => (a.i * (1 - a.t / a.d) < b.i * (1 - b.t / b.d) ? a : b)); l.l.position.set(x, y + 2, z); l.l.color.set(c); l.t = 0; l.d = d; l.i = i; }
  sheet(n, x, y, z, s, life, o = {}) { this.add({ k: 0, sh: SHEET[n], x, y, z, s, s1: o.s1 ?? s, life, lift: n === 'puff' ? 0 : n === 'flame' ? .29 : .237, ...o }); }
  glow(x, y, z, s, life, r, gr, b, a = 1) { this.add({ k: 1, x, y, z, s, s1: s * .4, life, r, gr, b, a, fade: 1 }); }
  puff(x, y, z, s, s1, life, c, a, o = {}) { this.sheet('puff', x, y, z, s, life, { s1, r: c[0], gr: c[1], b: c[2], a, rot: R(6.3), vr: R(-.3, .3), vx: this.wind[0] * R(.5, 1.2), vz: this.wind[1], vy: R(.6, 1.4), hold: 1, ...o }); }
  sparks(x, y, z, n, v, c = [1, .72, .35]) { for (let i = 0; i < n; i++) { const a = R(6.3), u = R(.25, 1); this.add({ k: 2, x, y, z, vx: Math.cos(a) * v * R(.3, 1), vz: Math.sin(a) * v * R(.3, 1), vy: v * u, g: 22, s: R(.07, .13), len: .045, life: R(.25, .7), r: c[0], gr: c[1], b: c[2], fade: 1 }); } }
  chunks(x, y, z, n, v, c, s = .3) { for (let i = 0; i < n; i++) { const a = R(6.3), w = v * R(.25, 1); this.add({ k: 4, x, y: y + .3, z, vx: Math.cos(a) * w * .7, vz: Math.sin(a) * w * .7, vy: v * R(.5, 1.1), g: 20, s: R(.4, 1) * s, life: R(.7, 1.5), rot: R(6), vr: R(-9, 9), r: c[0], gr: c[1], b: c[2], floor: y }); } }

  explosion(x, y, z, size, o = {}) {
    const s = 3.6 * size;
    if (o.dirt) { this.sheet('dirt', x, y, z, s * 2.3, .95 + size * .16, { rot: R(-.15, .15), s1: s * 2.7 }); this.chunks(x, y, z, 7 + size * 5 | 0, 9 + size * 2.4, [.17, .13, .09], .34); this.sheet('boom', x, y, z, s * 1.35, .62, { rot: R(-.4, .4) }); }
    else this.sheet('boom', x, y, z, s * 2.1, 1.15 + size * .2, { rot: R(-.35, .35), s1: s * 2.4 });
    this.glow(x, y + size, z, s * 3.2, .2, 1, .56, .24, .7); this.glow(x, y + .5, z, s * 5.5, .4, .5, .2, .06, .4);
    this.sparks(x, y + .5, z, Math.min(26, 6 + size * 7 | 0), 9 + size * 3.2);
    if (size > 1.4) { this.add({ k: 3, x, y: y + .4, z, s: s * .6, s1: s * 5, life: .32, r: .8, gr: .75, b: .65, a: .32, fade: 1 }); this.chunks(x, y, z, 6, 11 + size * 2, [.07, .065, .06], .42); for (let i = 0; i < 3; i++) this.puff(x + R(-1, 1) * size, y + 1, z + R(-1, 1) * size, s * .8, s * 1.9, R(1.8, 3), [.2, .19, .18], .55); }
    this.flash(x, y, z, 260 * size, .2 + size * .08);
  }
  muzzle(p, dx, dz, s) {
    this.glow(p.x + dx * s * .5, p.y, p.z + dz * s * .5, 2.6 * s, .09, 1, .78, .42, 1);
    this.add({ k: 2, x: p.x + dx * s, y: p.y, z: p.z + dz * s, vx: dx * 30 * s, vz: dz * 30 * s, vy: .5, s: .95 * s, len: .07, life: .07, r: 1, gr: .8, b: .45 });
    if (s > .9) { this.puff(p.x + dx * s, p.y, p.z + dz * s, 1.1 * s, 3.4 * s, .9, [.8, .77, .72], .42, { vx: dx * 5 * s, vz: dz * 5 * s, drag: 3 }); this.flash(p.x, p.y, p.z, 90 * s, .1); }
  }
  tracer(p, x, y, z, heavy, red) {
    const dx = x - p.x, dy = y - p.y, dz = z - p.z, d = Math.hypot(dx, dy, dz) || 1, v = heavy ? 150 : 190;
    this.add({ k: 2, x: p.x, y: p.y, z: p.z, vx: dx / d * v, vy: dy / d * v, vz: dz / d * v, s: heavy ? .17 : .1, len: heavy ? .03 : .024, life: d / v, r: 1, gr: red ? .42 : .8, b: red ? .2 : .42, a: 1 });
  }
  hitDust(x, y, z, n = 1) { this.puff(x + R(-.8, .8), y + .2, z + R(-.8, .8), .35 * n, 1.3 * n, .45, [.62, .54, .42], .5, { vy: 2.2 }); }

  update(dt) {
    const [A, B, C, D] = this.at, P = this.p; let n = 0, w = 0;
    for (let i = 0; i < P.length; i++) {
      const p = P[i]; p.t += dt; if (p.t >= p.life) continue; P[w++] = p;
      p.vy -= p.g * dt; if (p.drag) { const f = Math.max(0, 1 - p.drag * dt); p.vx *= f; p.vz *= f; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rot += p.vr * dt;
      if (p.floor !== undefined && p.y < p.floor && p.vy < 0) { p.y = p.floor; p.vy *= -.25; p.vx *= .4; p.vz *= .4; p.vr *= .3; }
      const q = p.t / p.life; let a = p.a, fr = 0;
      if (p.fade) a *= (1 - q) * (1 - q); if (p.hold) a *= Math.min(1, q * 7) * Math.min(1, (1 - q) * 1.7);
      A.setXYZW(n, p.x, p.y, p.z, p.s + (p.s1 - p.s) * (p.k === 3 ? Math.sqrt(q) : q));
      if (p.k === 0) { const [ox, oy, c, cols, N] = p.sh; fr = p.loop ? ((p.t * 16 + p.seed) | 0) % N : p.hold ? Math.min(N - 4, (q * 12) | 0) : Math.min(N - 1, (q * N) | 0); if (p.loop) a *= Math.min(1, q * 5, (1 - q) * 5); B.setXYZW(n, (ox + (fr % cols) * c + .5) / 2048, (oy + ((fr / cols) | 0) * c + .5) / 1024, p.rot, 0); D.setXYZW(n, (c - 1) / 2048, (c - 1) / 1024, 0, p.lift); }
      else if (p.k === 2) { const v = Math.hypot(p.vx, p.vy, p.vz); B.setXYZW(n, 0, 0, 0, 2); D.setXYZW(n, p.vx, p.vy, p.vz, Math.max(.3, v * p.len)); }
      else { B.setXYZW(n, 0, 0, p.rot, p.k); D.setXYZW(n, 0, 0, 0, 0); }
      C.setXYZW(n, p.r, p.gr, p.b, a); n++;
    }
    P.length = w; this.g.instanceCount = n; if (n) for (const a of this.at) a.needsUpdate = true;
    for (const l of this.lights) { l.t += dt; l.l.intensity = l.t < l.d ? l.i * (1 - l.t / l.d) ** 1.5 : 0; }
  }
}

/** Rings, dashes and boxes laid on the ground, and health bars above units. */
export class Marks {
  constructor(scene, yAt) {
    this.y = yAt; this.max = 14000; this.pos = new Float32Array(this.max * 3); this.col = new Float32Array(this.max * 4); this.n = 0;
    const g = this.g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('color', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, fog: false, toneMapped: false })); m.frustumCulled = false; m.renderOrder = 2; scene.add(m);
    const b = this.b = new THREE.InstancedBufferGeometry(); b.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-.5, -.5, 0, .5, -.5, 0, .5, .5, 0, -.5, .5, 0]), 3)); b.setIndex([0, 1, 2, 0, 2, 3]);
    this.ba = new THREE.InstancedBufferAttribute(new Float32Array(160 * 4), 4); this.bb = new THREE.InstancedBufferAttribute(new Float32Array(160 * 4), 4); b.setAttribute('iA', this.ba); b.setAttribute('iB', this.bb); this.bn = 0;
    const bm = new THREE.Mesh(b, new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, vertexShader: `attribute vec4 iA, iB; varying vec2 u; varying vec4 vB; varying float w; void main() { u = position.xy + .5; vB = iB; w = iA.w; vec4 c = viewMatrix * vec4(iA.xyz, 1.); c.xy += position.xy * vec2(iA.w, .52); gl_Position = projectionMatrix * c; }`,
      fragmentShader: `varying vec2 u; varying vec4 vB; varying float w; void main() { vec2 e = min(u, 1. - u) * vec2(w, .52); if (min(e.x, e.y) < .09) { gl_FragColor = vec4(.03, .03, .03, .85); return; }
  vec3 good = vB.y > .5 ? vec3(.93, .27, .18) : mix(vec3(.95, .3, .15), vec3(.42, .78, .95), smoothstep(.2, .6, vB.x)); float seg = step(.06, abs(fract(u.x * floor(w * 1.4)) - .0)); gl_FragColor = u.x < vB.x ? vec4(good * (.75 + .35 * u.y) * (.82 + .18 * seg), 1.) : vec4(.1, .1, .1, .75);
  if (vB.z > .5) { float k = fract(u.x * w / .5); if (u.x * w < vB.z * .5 && u.y > .55 && abs(k - .5) < .3) gl_FragColor = vec4(1., .82, .35, 1.); } }` })); bm.frustumCulled = false; bm.renderOrder = 20; scene.add(bm);
  }
  begin() { this.n = 0; this.bn = 0; }
  quad(ax, az, bx, bz, cx, cz, dx, dz, c, a) {
    if (this.n + 6 > this.max) return; const P = [[ax, az], [bx, bz], [cx, cz], [ax, az], [cx, cz], [dx, dz]];
    for (const [x, z] of P) { const i = this.n++; this.pos[i * 3] = x; this.pos[i * 3 + 1] = (this.level ?? Math.min(this.y(x, z), this.top ?? 99)) + .16; this.pos[i * 3 + 2] = z; this.col.set(c, i * 4); this.col[i * 4 + 3] = a; }
  }
  ring(x, z, r, w, c, a, dash = 0, spin = 0) {
    const n = Math.max(20, Math.min(64, (r * 5) | 0));
    for (let i = 0; i < n; i++) { if (dash && (i / n * dash) % 1 > .55) continue; const p = i / n * 6.2832 + spin, q = (i + 1) / n * 6.2832 + spin, cp = Math.cos(p), sp = Math.sin(p), cq = Math.cos(q), sq = Math.sin(q); this.quad(x + cp * r, z + sp * r, x + cp * (r + w), z + sp * (r + w), x + cq * (r + w), z + sq * (r + w), x + cq * r, z + sq * r, c, a); }
  }
  disc(x, z, r, c, a) { const n = 22; for (let i = 0; i < n; i++) { const p = i / n * 6.2832, q = (i + 1) / n * 6.2832; for (let k = 0; k < 3; k++) { const r0 = r * k / 3, r1 = r * (k + 1) / 3; this.quad(x + Math.cos(p) * r0, z + Math.sin(p) * r0, x + Math.cos(p) * r1, z + Math.sin(p) * r1, x + Math.cos(q) * r1, z + Math.sin(q) * r1, x + Math.cos(q) * r0, z + Math.sin(q) * r0, c, a); } } }
  line(ax, az, bx, bz, w, c, a, dash) { const d = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(d / 1.5)), nx = -(bz - az) / (d || 1) * w / 2, nz = (bx - ax) / (d || 1) * w / 2; for (let i = 0; i < n; i++) { if (dash && i % 2) continue; const p = i / n, q = (i + 1) / n, x0 = ax + (bx - ax) * p, z0 = az + (bz - az) * p, x1 = ax + (bx - ax) * q, z1 = az + (bz - az) * q; this.quad(x0 - nx, z0 - nz, x0 + nx, z0 + nz, x1 + nx, z1 + nz, x1 - nx, z1 - nz, c, a); } }
  bar(x, y, z, w, f, foe, pips) { if (this.bn >= 160) return; this.ba.setXYZW(this.bn, x, y, z, w); this.bb.setXYZW(this.bn, Math.max(0, f), foe ? 1 : 0, pips, 0); this.bn++; }
  end() { this.g.setDrawRange(0, this.n); this.g.attributes.position.needsUpdate = this.g.attributes.color.needsUpdate = true; this.b.instanceCount = this.bn; this.ba.needsUpdate = this.bb.needsUpdate = true; }
}
