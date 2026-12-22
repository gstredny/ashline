// The ground: blended photo-scanned materials, plus a live damage layer for craters, scorch marks and tracks.
import * as THREE from '../../vendor/three.module.js';
import { W, H } from '../sim/missions.js';
import { fbm } from '../sim/terrain.js';

const X0 = -56, X1 = 196, Z0 = -64, Z1 = 128;

export const THEMES = {
  fields:   { sat: 0.62, scale: [.11, .12, .1, .09], tint: ['#d9dcc0', '#cfc2a4', '#c9b598', '#a5987f'], sun: '#fff0d6', sunI: 3.3, sky: '#b9cbe0', earth: '#6a6248', hemi: 1.15, fog: '#b7bfb8', far: 1, env: 'day', trees: [['leaf', 1], ['fir', .5], ['leaf', .45]], expo: 1.0 },
  desert:   { sat: 0.74, scale: [.08, .1, .09, .06], tint: ['#e2cfa4', '#d8bd94', '#d6bfa0', '#c0a184'], sun: '#ffedcb', sunI: 3.7, sky: '#c3d2e4', earth: '#8a7350', hemi: 1.1, fog: '#d2c19c', far: 1, env: 'day', trees: [['quiver', 1], ['shrubb', .8], ['shrub', .8]], expo: .95 },
  snow:     { sat: 0.3, scale: [.07, .06, .1, .08], tint: ['#dfe6f0', '#d3dae6', '#8f8a86', '#8b8c90'], sun: '#ffe9d0', sunI: 2.7, sky: '#c4d4ea', earth: '#a5adb8', hemi: 1.25, fog: '#c9d3df', far: 1, env: 'grey', trees: [['firsnow', 1], ['firsnow', .7], ['firsnow', 1.2]], expo: .82, snow: 1 },
  river:    { sat: 0.6, scale: [.1, .1, .09, .08], tint: ['#e6e2b4', '#d8d6bc', '#c6b9a4', '#a39a86'], sun: '#fff1da', sunI: 3.1, sky: '#b4c8dc', earth: '#5f6347', hemi: 1.15, fog: '#aebab4', far: 1, env: 'day', trees: [['leaf', 1], ['fir', .9], ['leaf', .5]], expo: 1.05 },
  highland: { sat: 0.55, scale: [.08, .07, .1, .07], tint: ['#c6c49a', '#c2c2ae', '#b9ab98', '#a09788'], sun: '#ffe8c6', sunI: 2.9, sky: '#b6c6d8', earth: '#625f48', hemi: 1.15, fog: '#b3bcbc', far: 1, env: 'grey', trees: [['fir', 1], ['fir', .7], ['fir', 1.25]], expo: 1.0 },
  night:    { sat: 0.6, scale: [.1, .09, .08, .1], tint: ['#a9adb5', '#9ea0a6', '#9da6b0', '#8a8682'], sun: '#a9c2ee', sunI: 2.3, sky: '#7d95c4', earth: '#3d4250', hemi: 1.7, fog: '#222b3b', far: 1, env: 'night', trees: [['dead', .8], ['shrub', .7]], expo: 1.3, night: 1 },
  ash:      { sat: 0.6, scale: [.1, .1, .08, .08], tint: ['#bdb5a8', '#aba397', '#c4bcb2', '#c9beb2'], sun: '#ffc48e', sunI: 2.5, sky: '#a3978c', earth: '#4a4038', hemi: 1.0, fog: '#8d7a69', far: 1, env: 'grey', trees: [['dead', 1], ['dead', .75], ['shrub', .7]], expo: 1.0, embers: 1 },
  dusk:     { sat: .62, scale: [.1, .1, .09, .06], tint: ['#c4b48a', '#a8a08e', '#c2b492', '#b3a07c'], sun: '#ffc083', sunI: 3.0, sky: '#9aa6c8', earth: '#5a4a38', hemi: 1.0, fog: '#a8937c', far: 1, env: 'dusk', trees: [['dead', .9], ['shrubb', .8], ['quiver', .9]], expo: 1.0, embers: .5 },
};

export class Ground {
  constructor(scene, renderer, terrain, theme, tex, q) {
    this.t = terrain; this.renderer = renderer; this.scene = scene;
    // height grid, one sample a metre, used for drawing and for standing units on
    const nx = this.nx = X1 - X0 + 1, nz = this.nz = Z1 - Z0 + 1, h = this.h = new Float32Array(nx * nz);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) h[j * nx + i] = terrain.height(X0 + i, Z0 + j);
    const pos = new Float32Array(nx * nz * 3), nor = new Float32Array(nx * nz * 3), mix = new Float32Array(nx * nz * 4), idx = new Uint32Array((nx - 1) * (nz - 1) * 6);
    const at = (i, j) => h[Math.max(0, Math.min(nz - 1, j)) * nx + Math.max(0, Math.min(nx - 1, i))], m = terrain.m, v = new THREE.Vector3();
    for (let j = 0, k = 0; j < nz; j++) for (let i = 0; i < nx; i++, k++) {
      const x = X0 + i, z = Z0 + j, y = h[k];
      pos[k * 3] = x; pos[k * 3 + 1] = y; pos[k * 3 + 2] = z;
      v.set(at(i - 1, j) - at(i + 1, j), 2, at(i, j - 1) - at(i, j + 1)).normalize(); v.toArray(nor, k * 3);
      const road = 1 - Math.min(1, Math.max(0, (terrain.road(x, z) + (fbm(x * .4, z * .4, 2) - .5) * 1.6 - 2.1) / 1.7)), wet = m.river ? terrain.water(x, z) : 0;
      const hq = Math.max(0, 1 - Math.max(0, Math.hypot(x - m.hq[0], z - m.hq[1]) - 9) / 4);
      let ruin = 0; for (const b of m.ruins) if (terrain.inBox(x, z, b, 2.4)) ruin = .8;
      mix[k * 4] = Math.max(Math.min(1, Math.max(0, (fbm(x * .055 + 40, z * .055, 4) - .44) * 5)), wet > .02 ? .9 : 0, ruin * .7);
      mix[k * 4 + 1] = Math.max(road, hq * .85, ruin * .5); mix[k * 4 + 2] = Math.min(1, Math.max(0, (.86 - v.y) * 5.5)); mix[k * 4 + 3] = wet;
    }
    let o = 0; for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) { const a = j * nx + i; idx[o++] = a; idx[o++] = a + nx; idx[o++] = a + 1; idx[o++] = a + 1; idx[o++] = a + nx; idx[o++] = a + nx + 1; }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); geo.setAttribute('aMix', new THREE.BufferAttribute(mix, 4)); geo.setIndex(new THREE.BufferAttribute(idx, 1));

    // the damage layer: red scorch, green churned earth, blue tree shadow, alpha crater depth
    const k = q.high ? 14 : 9; this.rt = new THREE.WebGLRenderTarget(W * k, H * k, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); this.rt.texture.anisotropy = 4;
    this.stamps = new Stamps(W, H); this.stamps.clear(renderer, this.rt); this.shades = [];
    const c = (s) => new THREE.Color(s), U = { uDam: { value: this.rt.texture }, uScale: { value: new THREE.Vector4(...theme.scale) }, uSnow: { value: theme.snow || 0 }, uSat: { value: theme.sat }, uZone: { value: new THREE.Vector4(0, 0, 0, 0) } };
    for (let i = 0; i < 4; i++) { U['uC' + i] = { value: tex[i].c }; U['uN' + i] = { value: tex[i].n }; U['uT' + i] = { value: c(theme.tint[i]) }; }
    this.U = U;
    const mat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    mat.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, U);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aMix; varying vec4 vMix; varying vec3 vW; varying vec3 vN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvMix = aMix; vW = position; vN = normal;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec4 vMix; varying vec3 vW; varying vec3 vN;
uniform sampler2D uC0, uC1, uC2, uC3, uN0, uN1, uN2, uN3, uDam; uniform vec4 uScale, uZone; uniform vec3 uT0, uT1, uT2, uT3; uniform float uSnow, uSat;
vec3 gN; vec4 gDam;`)
        .replace('#include <map_fragment>', `
  vec2 p = vW.xz; vec2 pr = mat2(.8, .6, -.6, .8) * p;
  vec4 n0 = texture2D(uN0, p * uScale.x), n1 = texture2D(uN1, pr * uScale.y), n2 = texture2D(uN2, p * uScale.z);
  vec3 tn = normalize(vN), tw = pow(abs(tn), vec3(4.)); tw.y *= .55; tw /= tw.x + tw.y + tw.z;
  vec2 cx = vec2(p.y, -vW.y * 1.15) * uScale.w, cz = vec2(p.x, -vW.y * 1.15) * uScale.w, cy = p * uScale.w;
  vec4 n3 = vec4(.5, .5, .3, 1.); vec3 c3 = vec3(.2);
  vec2 g1 = dFdx(cx), g2 = dFdy(cx), g3 = dFdx(cz), g4 = dFdy(cz), g5 = dFdx(cy), g6 = dFdy(cy);
  if (vMix.z > .004) {
    n3 = textureGrad(uN3, cx, g1, g2) * tw.x + textureGrad(uN3, cz, g3, g4) * tw.z + textureGrad(uN3, cy, g5, g6) * tw.y;
    c3 = textureGrad(uC3, cx, g1, g2).rgb * tw.x + textureGrad(uC3, cz, g3, g4).rgb * tw.z + textureGrad(uC3, cy, g5, g6).rgb * tw.y;
  }
  vec2 dc = p / vec2(${W}., ${H}.); gDam = (dc.x > 0. && dc.y > 0. && dc.x < 1. && dc.y < 1.) ? texture2D(uDam, dc) : vec4(0.);
  float churn = gDam.g;
  vec4 w = vec4(1., vMix.x * 1.35, max(vMix.y * 1.5, churn * 1.15), vMix.z * 2.2);
  w.x = max(0., 1. - max(max(vMix.x, vMix.y), vMix.z) * .8);
  vec4 hh = vec4(n0.b, n1.b, n2.b, n3.b) * .75 + w; hh *= step(vec4(.02), w);
  float mx = max(max(hh.x, hh.y), max(hh.z, hh.w)) - .28; w = max(hh - mx, 0.); w /= dot(w, vec4(1.));
  vec3 c0 = texture2D(uC0, p * uScale.x).rgb, far = texture2D(uC0, pr * uScale.x * .19).rgb;
  c0 *= .55 + .9 * dot(far, vec3(.33)) / max(.12, dot(texture2D(uC0, p * uScale.x, 7.).rgb, vec3(.33))) * .5;
  vec3 alb = c0 * uT0 * w.x + texture2D(uC1, pr * uScale.y).rgb * uT1 * w.y + texture2D(uC2, p * uScale.z).rgb * uT2 * w.z + c3 * uT3 * w.w;
  vec2 nn = (n0.xy * w.x + n1.xy * w.y + n2.xy * w.z + n3.xy * w.w) * 2. - 1.;
  if (uSnow > 0.) { float cap = smoothstep(.62, .84, normalize(vN).y + (n3.b - .5) * .3) * vMix.z; alb = mix(alb, vec3(.72, .77, .85), cap); }
  alb = mix(vec3(dot(alb, vec3(.3, .55, .15))), alb, uSat);
  alb *= 1. - churn * .34; alb = mix(alb, alb * vec3(.13, .12, .115), clamp(gDam.r, 0., 1.)); alb *= 1. - gDam.b * .62;
  alb *= mix(vec3(1.), vec3(.42, .45, .42), smoothstep(.05, .5, vMix.w));
  gN = normalize(normalize(vN) + vec3(nn.x, 0., -nn.y) * .85);
  float e = 1. / 420.; vec2 cr = vec2(texture2D(uDam, dc + vec2(e, 0.)).a - texture2D(uDam, dc - vec2(e, 0.)).a, texture2D(uDam, dc + vec2(0., e * 1.75)).a - texture2D(uDam, dc - vec2(0., e * 1.75)).a);
  gN = normalize(gN + vec3(cr.x, 0., cr.y) * 2.2);
  diffuseColor.rgb = alb;
  if (uZone.w > 0.) { float a = smoothstep(uZone.x - .35, uZone.x, vW.x) * (1. - smoothstep(uZone.x, uZone.x + .35, vW.x)) * step(.45, fract(vW.z * .25)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1., .82, .5), a * uZone.w); diffuseColor.rgb *= 1. - .3 * uZone.w * step(uZone.x, vW.x); }`)
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n  normal = normalize((viewMatrix * vec4(gN, 0.)).xyz);');
    };
    this.mesh = new THREE.Mesh(geo, mat); this.mesh.receiveShadow = true; this.mesh.castShadow = q.high; scene.add(this.mesh);
    this.deck = .35;
    if (m.river) this.water(theme);
  }
  water(theme) {
    const n = 128, d = new Uint8Array(n * n * 4), f = (x, z) => { let s = 0; for (const [a, b, p] of [[3, 2, 0], [-2, 5, 1], [7, -4, 2], [5, 9, 3], [-11, 6, 4]]) s += Math.sin((x * a + z * b) / n * Math.PI * 2 + p) / Math.hypot(a, b); return s; };
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = (j * n + i) * 4, dx = f(i + 1, j) - f(i - 1, j), dz = f(i, j + 1) - f(i, j - 1); d[k] = 128 - dx * 380; d[k + 1] = 128 - dz * 380; d[k + 2] = 235; d[k + 3] = 255; }
    const t = this.wn = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(6, 14); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
    const g = new THREE.PlaneGeometry(46, 200); g.rotateX(-Math.PI / 2);
    const w = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: '#2c3a33', roughness: .16, metalness: .1, normalMap: t, normalScale: new THREE.Vector2(.5, .5), transparent: true, opacity: .9, envMapIntensity: 1.1 }));
    w.position.set(87, -1.55, 40); w.receiveShadow = true; this.scene.add(w); this.waterMesh = w;
  }
  bridges(scene, tex) {
    const conc = new THREE.MeshStandardMaterial({ map: tex.c, color: '#b5b0a4', roughness: .95 }), steel = new THREE.MeshStandardMaterial({ color: '#5a5750', roughness: .8, metalness: .3 });
    const box = (w, h, d, x, y, z, a, m, p) => { const g = new THREE.BoxGeometry(w, h, d); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * Math.max(w, d) / 6, uv.getY(i) * Math.min(Math.max(w, d), d) / 6); const b = new THREE.Mesh(g, m); b.position.set(x, y, z); b.castShadow = b.receiveShadow = true; p.add(b); };
    for (const [x, z, L, w, a] of this.t.m.bridges || []) {
      const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = -a;
      box(L + 3, .5, w, 0, this.deck - .25, 0, 0, conc, g); for (const s of [-1, 1]) { box(L + 3, .28, .5, 0, this.deck + .16, s * (w / 2 - .25), 0, conc, g); box(L + 3, .1, .1, 0, this.deck + 1.05, s * (w / 2 - .2), 0, steel, g); for (let i = 0; i <= 10; i++) box(.12, 1, .12, -L / 2 + i * L / 10, this.deck + .6, s * (w / 2 - .2), 0, steel, g); box(L, .9, .5, 0, this.deck - .9, s * w * .3, 0, steel, g); }
      for (const px of [-L * .22, L * .22]) box(1.5, 6, w * .8, px, this.deck - 3.4, 0, 0, conc, g);
      scene.add(g);
    }
  }
  /** Height to stand on. */
  y(x, z) {
    if (this.t.m.river && this.t.onBridge(x, z)) return this.deck;
    const fx = Math.max(0, Math.min(this.nx - 1.001, x - X0)), fz = Math.max(0, Math.min(this.nz - 1.001, z - Z0)), i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, h = this.h, k = j * this.nx + i;
    return (h[k] * (1 - u) + h[k + 1] * u) * (1 - v) + (h[k + this.nx] * (1 - u) + h[k + this.nx + 1] * u) * v;
  }
  scorch(x, z, r, a = .8) { this.stamps.add(x, z, r, r, Math.random() * 6.3, 0, a, 0); }
  crater(x, z, r) { this.stamps.add(x, z, r, r, Math.random() * 6.3, 1, 1, 0); }
  tread(x, z, a, w) { this.stamps.add(x, z, .55, w, a, 2, .3, 0); }
  churn(x, z, r, a = .5) { this.stamps.add(x, z, r, r, Math.random() * 6.3, 3, a, 0); }
  /** Tree shadows, printed once. */
  shade(tex, list) { this.shades.push([tex, list]); this.stamps.shadows(this.renderer, this.rt, tex, list); }
  /** Prints everything again after the graphics memory was lost. */
  repaint() { this.stamps.n = 0; this.stamps.clear(this.renderer, this.rt); for (const [t, l] of this.shades) { t.needsUpdate = true; this.stamps.shadows(this.renderer, this.rt, t, l); } this.stamps.replay(this.renderer, this.rt); }
  update(t) { this.stamps.flush(this.renderer, this.rt); if (this.wn) this.wn.offset.set(t * .012, -t * .05); }
  dispose() { for (const [t] of this.shades) t.dispose(); this.rt.dispose(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}

/** Draws marks into the damage layer. */
class Stamps {
  constructor(w, h) {
    this.max = 256; this.n = 0; this.log = []; this.cam = new THREE.OrthographicCamera(0, w, h, 0, -1, 1); this.cam.position.set(0, 0, 0); this.scene = new THREE.Scene();
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.A = new THREE.InstancedBufferAttribute(new Float32Array(this.max * 4), 4); this.B = new THREE.InstancedBufferAttribute(new Float32Array(this.max * 3), 3); g.setAttribute('iA', this.A); g.setAttribute('iB', this.B); this.g = g;
    this.mat = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcColorFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
      vertexShader: `attribute vec4 iA; attribute vec3 iB; varying vec2 u; varying vec2 vB; uniform vec2 S; void main() { u = position.xy; vB = iB.yz; float c = cos(iB.x), s = sin(iB.x); vec2 p = position.xy * iA.zw; p = vec2(p.x * c - p.y * s, p.x * s + p.y * c) + iA.xy; gl_Position = vec4(p / S * 2. - 1., 0., 1.); }`,
      fragmentShader: `varying vec2 u; varying vec2 vB; float h(vec2 p) { return fract(sin(dot(p, vec2(12.98, 78.23))) * 43758.5); } float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
void main() { float d = length(u), a = atan(u.y, u.x), rag = n(vec2(a * 3., 1.) * 2.) * .28 + n(u * 5.) * .22; vec4 o = vec4(0.);
  if (vB.x < .5) o.r = smoothstep(1., .15, d + rag) * vB.y;
  else if (vB.x < 1.5) { float ray = pow(n(vec2(a * 7., 3.)), 2.) * .5; o.r = max(smoothstep(.62, .1, d + rag * .5) * .92, smoothstep(1., .3, d + rag * .4) * ray); o.g = smoothstep(.85, .35, d + rag) * .8; o.a = smoothstep(.55, .05, d + rag * .3); }
  else if (vB.x < 2.5) { float e = smoothstep(1., .6, abs(u.y)); o.g = e * vB.y * (.65 + .35 * step(.5, fract(u.x * 1.5))); }
  else o.g = smoothstep(1., .2, d + rag) * vB.y;
  gl_FragColor = o; }`, uniforms: { S: { value: new THREE.Vector2(w, h) } } });
    const m = new THREE.Mesh(g, this.mat); m.frustumCulled = false; this.scene.add(m);
  }
  add(x, z, rx, rz, a, type, k, keep = true) { if (this.n >= this.max) return; if (keep) { this.log.push([x, z, rx, rz, a, type, k]); if (this.log.length > 6000) this.log.splice(0, 1500); } const i = this.n++; this.A.setXYZW(i, x, z, rx, rz); this.B.setXYZ(i, a, type, k); }
  clear(r, rt) { const old = r.getRenderTarget(), c = r.getClearColor(new THREE.Color()), a = r.getClearAlpha(); r.setRenderTarget(rt); r.setClearColor(0, 0); r.clear(); r.setRenderTarget(old); r.setClearColor(c, a); }
  flush(r, rt) { if (!this.n) return; this.g.instanceCount = this.n; this.A.needsUpdate = this.B.needsUpdate = true; const old = r.getRenderTarget(), ac = r.autoClear; r.autoClear = false; r.setRenderTarget(rt); r.render(this.scene, this.cam); r.setRenderTarget(old); r.autoClear = ac; this.n = 0; }
  /** Every crater, track and scorch mark so far, oldest first. */
  replay(r, rt) { for (let i = 0; i < this.log.length; i += this.max) { for (const q of this.log.slice(i, i + this.max)) this.add(...q, false); this.flush(r, rt); } }
  /** Prints tree shadows into the blue channel, once. */
  shadows(r, rt, tex, list) {
    const g = this.g, m = new THREE.ShaderMaterial({ depthTest: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcColorFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, uniforms: { T: { value: tex }, S: this.mat.uniforms.S },
      vertexShader: `attribute vec4 iA; attribute vec3 iB; varying vec2 u; uniform vec2 S; void main() { u = vec2((position.x * .5 + .5 + iB.x) / 4., .5 - position.y * .5); vec2 p = position.xy * iA.zw + iA.xy; gl_Position = vec4(p / S * 2. - 1., 0., 1.); }`,
      fragmentShader: `uniform sampler2D T; varying vec2 u; void main() { gl_FragColor = vec4(0., 0., texture2D(T, u).r, 0.); }` });
    const mesh = this.scene.children[0], keep = mesh.material; mesh.material = m;
    for (let i = 0; i < list.length; i += this.max) { for (const [x, z, s, v] of list.slice(i, i + this.max)) this.add(x, z, s / 2, s / 2, v, 0, 0, false); this.flush(r, rt); }
    mesh.material = keep; m.dispose();
  }
}
