// Draws every vehicle and emplacement with instancing: one draw call per moving part per type.
import * as THREE from '../../vendor/three.module.js';

const M = new THREE.Matrix4(), L = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1), E = new THREE.Euler(), C = new THREE.Color();

export function modelMaterial(tex, extra = {}) {
  return new THREE.MeshStandardMaterial({ map: tex.c, normalMap: tex.n || null, roughnessMap: tex.o || null, metalnessMap: tex.o || null, roughness: 1, metalness: tex.o ? 1 : 0, envMapIntensity: .9, ...extra });
}
/** The enemy's base is the same building with everything blue turned red. */
export function enemyColors(mat) {
  mat.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
  { vec3 c = diffuseColor.rgb; float blue = smoothstep(.0, .12, c.b - c.r), g = dot(c, vec3(.3, .59, .11)); diffuseColor.rgb = mix(c * vec3(.92, .72, .66), vec3(g * 1.9 + .12, g * .32, g * .22), blue); }`); };
  return mat;
}
/** Lets each instance roll its own tracks. */
function scrolling(mat) {
  mat.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float iRoll;').replace('#include <uv_vertex>', '#include <uv_vertex>\n#ifdef USE_MAP\nvMapUv.x += iRoll;\n#endif\n#ifdef USE_NORMALMAP\nvNormalMapUv.x += iRoll;\n#endif');
  };
  return mat;
}

export class Kind {
  constructor(scene, model, mat, trackMat, max, shadows = true) {
    this.scene = scene; this.max = max; this.n = 0; this.points = model.points; this.parts = {};
    for (const [name, p] of Object.entries(model.parts)) {
      const track = name === 'track', geo = p.geo, im = new THREE.InstancedMesh(geo, track ? trackMat : mat, max);
      if (track) { this.roll = new THREE.InstancedBufferAttribute(new Float32Array(max), 1); this.roll.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('iRoll', this.roll); }
      im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3).fill(1), 3);
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.instanceColor.setUsage(THREE.DynamicDrawUsage);
      im.frustumCulled = false; im.castShadow = shadows; im.receiveShadow = true; im.count = 0;
      scene.add(im); this.parts[name] = { im, pivot: new THREE.Vector3(...p.pivot) };
    }
  }
  begin() { this.n = 0; }
  /** base: Matrix4 for the hull. o: { turret, pitch, recoil, rotor, tint, roll, pop } */
  put(base, o) {
    if (this.n >= this.max) this.grow(); const i = this.n++;
    for (const name in this.parts) {
      const { im, pivot } = this.parts[name];
      if (name === 'hull' || name === 'track') { L.makeTranslation(pivot.x, pivot.y, pivot.z); M.multiplyMatrices(base, L); }
      else if (name === 'rotor') { L.makeRotationY(o.rotor || 0).setPosition(pivot); M.multiplyMatrices(base, L); }
      else {
        const T = this.parts[name === 'turret2' || name === 'gun2' ? 'turret2' : 'turret'], ty = name === 'turret2' || name === 'gun2' ? o.turret2 ?? o.turret : o.turret;
        L.makeRotationY(-(ty || 0)).setPosition(T ? T.pivot : pivot);
        if (o.pop && name !== 'hull') { E.set(o.pop.rx, 0, o.pop.rz); L.multiply(M.makeRotationFromEuler(E)); L.elements[13] += o.pop.y; L.elements[12] += o.pop.x; }
        M.multiplyMatrices(base, L);
        if (name.startsWith('gun')) {                                              // gun swings with its turret
          V.copy(pivot); if (T) V.sub(T.pivot);
          E.set(0, 0, o.pitch || 0); L.makeRotationFromEuler(E); L.setPosition(V.x - (o.recoil || 0) * Math.cos(o.pitch || 0), V.y - (o.recoil || 0) * Math.sin(o.pitch || 0), V.z); M.multiply(L);
        }
      }
      M.toArray(im.instanceMatrix.array, i * 16);
      const t = o.tint; im.instanceColor.setXYZ(i, t ? t[0] : 1, t ? t[1] : 1, t ? t[2] : 1);
    }
    if (this.roll) this.roll.array[i] = o.roll || 0;
  }
  end() {
    for (const k in this.parts) { const { im } = this.parts[k]; im.count = this.n; im.visible = this.n > 0; if (this.n) { im.instanceMatrix.needsUpdate = true; im.instanceColor.needsUpdate = true; } }
    if (this.roll && this.n) this.roll.needsUpdate = true;
  }
  /** More of them than expected: make room, so nothing on the field is ever invisible. */
  grow() {
    const max = this.max * 2, more = (a, n) => { const b = new THREE.InstancedBufferAttribute(new Float32Array(max * n), n); b.array.set(a.array); b.setUsage(THREE.DynamicDrawUsage); return b; };
    for (const k in this.parts) { const p = this.parts[k], old = p.im, im = new THREE.InstancedMesh(old.geometry, old.material, 0); im.instanceMatrix = more(old.instanceMatrix, 16); im.instanceColor = more(old.instanceColor, 3); im.frustumCulled = false; im.castShadow = old.castShadow; im.receiveShadow = true; this.scene.remove(old); old.dispose(); this.scene.add(im); p.im = im; if (k === 'track') { this.roll = more(this.roll, 1); im.geometry.dispose(); im.geometry.setAttribute('iRoll', this.roll); } }
    this.max = max;
  }
  /** World position of a muzzle. */
  muzzle(base, o, second, out) {
    const p = second && this.points.muzzle2 ? this.points.muzzle2 : this.points.muzzle, T = this.parts.turret || this.parts.hull;
    if (!p) return out.setFromMatrixPosition(base);
    out.set(p[0], p[1], p[2]).sub(T.pivot); const c = Math.cos(-(o.turret || 0)), s = Math.sin(-(o.turret || 0)), x = out.x * c + out.z * s, z = -out.x * s + out.z * c;
    if (o.pitch) out.y += Math.sin(o.pitch) * p[0];
    out.x = x + T.pivot.x; out.z = z + T.pivot.z; out.y += T.pivot.y;
    return out.applyMatrix4(base);
  }
}
export const makeTrackMaterial = (c, n) => scrolling(new THREE.MeshStandardMaterial({ map: c, normalMap: n, roughness: .78, metalness: .35, envMapIntensity: .7 }));

// ------------------------------------------------------------------ soldiers
// Eleven rigid parts posed from a small texture of matrices, one row per animation frame.
const PART = ['hips', 'chest', 'head', 'thighL', 'shinL', 'thighR', 'shinR', 'armL', 'foreL', 'armR', 'foreR', 'gun'];
const PARENT = { chest: 'hips', head: 'chest', thighL: 'hips', shinL: 'thighL', thighR: 'hips', shinR: 'thighR', armL: 'chest', foreL: 'armL', armR: 'chest', foreR: 'armR', gun: 'chest' };
export const POSE = { run: 0, stand: 8, fire: 9, kneel: 10, kfire: 11, idle: 12, fall: 13, lie: 16, count: 17 };

function poses(heavy) {
  const out = [], P = (o) => out.push(o), D = Math.PI / 180;
  const hold = (up, kick = 0) => heavy
    ? { armR: [0, 0, 30 * D], foreR: [0, 0, 118 * D], armL: [28 * D, 0, 48 * D], foreL: [0, 0, 82 * D], gun: { r: [0, 0, 0], p: [.02 - kick * .06, .12, .17] } }
    : { armR: [-18 * D, 0, (up ? 52 : 18) * D], foreR: [0, -30 * D, (up ? 62 : 74) * D], armL: [34 * D, 0, (up ? 74 : 44) * D], foreL: [0, 46 * D, (up ? 22 : 46) * D], gun: up ? { r: [0, 0, 0], p: [.24 - kick * .05, .06, .1] } : { r: [0, 34 * D, -22 * D], p: [.26, -.14, .06] } };
  for (let i = 0; i < 8; i++) {
    const t = i / 8 * Math.PI * 2, s = Math.sin(t), c = Math.cos(t);
    P({ hips: { r: [0, s * .12, -.2], p: [0, Math.abs(c) * .06 - .07, 0] }, chest: [0, -s * .2, -.12], head: [0, s * .08, .22], thighL: [0, 0, .18 + s * .85], shinL: [0, 0, -.35 - Math.max(0, -c) * 1.25 * (s < .6 ? 1 : .5)], thighR: [0, 0, .18 - s * .85], shinR: [0, 0, -.35 - Math.max(0, c) * 1.25 * (s > -.6 ? 1 : .5)], ...hold(false) });
  }
  const stand = (k) => ({ hips: { r: [0, .35, -.05], p: [0, -.07, 0] }, chest: [0, -.35, -.1 + k * .05], head: [0, 0, .05], thighL: [-.12, 0, .42], shinL: [0, 0, -.5], thighR: [.14, 0, -.25], shinR: [0, 0, -.32], ...hold(true, k) });
  const kneel = (k) => ({ hips: { r: [0, .3, -.08], p: [0, -.44, 0] }, chest: [0, -.3, -.06 + k * .05], head: [0, 0, .06], thighL: [-.1, 0, 1.45], shinL: [0, 0, -1.5], thighR: [.12, 0, -.12], shinR: [0, 0, -1.5], ...hold(true, k) });
  P(stand(0)); P(stand(1)); P(kneel(0)); P(kneel(1));
  P({ hips: { r: [0, 0, 0], p: [0, -.02, 0] }, chest: [0, 0, -.05], head: [0, .3, .02], thighL: [-.08, 0, .08], shinL: [0, 0, -.12], thighR: [.1, 0, -.05], shinR: [0, 0, -.08], ...hold(false) });
  const fall = (k, y) => ({ hips: { r: [0, .2 * k, 1.5 * k], p: [-.35 * k, y, 0] }, chest: [.1 * k, .2 * k, .1 * k], head: [0, .3 * k, .3 * k], thighL: [-.2 * k, 0, .5 * k], shinL: [0, 0, -.7 * k], thighR: [.25 * k, 0, -.1 * k], shinR: [0, 0, -.3 * k], armL: [-1.1 * k, 0, 1.2 * k], foreL: [0, 0, .5], armR: [1.2 * k, 0, .6 * k], foreR: [0, 0, .6], gun: { r: [0, .8 * k, -.4 * k], p: [.34, -.1 - k * .02, .12 + .3 * k] } });
  P(fall(.3, -.14)); P(fall(.65, -.42)); P(fall(.9, -.72)); P(fall(1, -.8));
  return out;
}

const BONE_GLSL = `
attribute float aPart; attribute vec3 iAnim;
uniform sampler2D uBones;
mat4 boneAt(float f) { int x = int(aPart + .5) * 3, y = int(f + .5); vec4 a = texelFetch(uBones, ivec2(x, y), 0), b = texelFetch(uBones, ivec2(x + 1, y), 0), c = texelFetch(uBones, ivec2(x + 2, y), 0);
  return mat4(a.x, b.x, c.x, 0., a.y, b.y, c.y, 0., a.z, b.z, c.z, 0., a.w, b.w, c.w, 1.); }`;

export class Soldiers {
  constructor(scene, model, tex, heavy, max = 160) {
    this.max = max; this.n = 0;
    let nv = 0, ni = 0; for (const p of PART) { const g = model.parts[p].geo; nv += g.attributes.position.count; ni += g.index.count; }
    const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), part = new Float32Array(nv), idx = new Uint16Array(ni); let v = 0, i = 0;
    PART.forEach((p, k) => { const g = model.parts[p].geo, n = g.attributes.position.count; pos.set(g.attributes.position.array, v * 3); nor.set(g.attributes.normal.array, v * 3); uv.set(g.attributes.uv.array, v * 2); part.fill(k, v, v + n); for (const q of g.index.array) idx[i++] = q + v; v += n; });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setAttribute('aPart', new THREE.BufferAttribute(part, 1)); geo.setIndex(new THREE.BufferAttribute(idx, 1));
    this.anim = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3); this.anim.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('iAnim', this.anim);
    // bake the poses
    const list = poses(heavy), data = new Float32Array(PART.length * 3 * 4 * list.length), piv = {}; for (const p of PART) piv[p] = new THREE.Vector3(...model.parts[p].pivot);
    list.forEach((pose, f) => {
      const w = {};
      PART.forEach((p, k) => {
        const o = pose[p] || [0, 0, 0], r = o.r || o, off = o.p || [0, 0, 0], par = PARENT[p], m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(r[0], r[1], r[2], 'YXZ')), at = piv[p].clone(); if (par) at.sub(piv[par]);
        m.setPosition(at.x + off[0], at.y + off[1], at.z + off[2]); if (par) m.premultiply(w[par]); w[p] = m;
        const e = m.elements, a = (f * PART.length * 3 + k * 3) * 4; for (let row = 0; row < 3; row++) for (let c = 0; c < 4; c++) data[a + row * 4 + c] = e[c * 4 + row];
      });
    });
    const bones = new THREE.DataTexture(data, PART.length * 3, list.length, THREE.RGBAFormat, THREE.FloatType); bones.needsUpdate = true;
    const patch = (mat) => { mat.onBeforeCompile = (s) => { s.uniforms.uBones = { value: bones };
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + BONE_GLSL).replace('void main() {', 'void main() {\nmat4 B0 = boneAt(iAnim.x), B1 = boneAt(iAnim.y); mat4 B = B0 * (1. - iAnim.z) + B1 * iAnim.z;')
        .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal = mat3(B) * objectNormal;').replace('#include <begin_vertex>', 'vec3 transformed = (B * vec4(position, 1.)).xyz;'); }; return mat; };
    this.im = new THREE.InstancedMesh(geo, patch(new THREE.MeshStandardMaterial({ map: tex.c, roughness: .9, metalness: 0, envMapIntensity: .9 })), max);
    this.im.customDepthMaterial = patch(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }));
    this.im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3).fill(1), 3);
    this.im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.im.frustumCulled = false; this.im.castShadow = this.im.receiveShadow = true; scene.add(this.im);
  }
  begin() { this.n = 0; }
  put(x, y, z, a, f0, f1, t, scale = 1.3, shade = 1) {
    if (this.n >= this.max) return; const i = this.n++;
    Q.setFromAxisAngle(V.set(0, 1, 0), -a); M.compose(V.set(x, y, z), Q, S.setScalar(scale)); M.toArray(this.im.instanceMatrix.array, i * 16); this.anim.setXYZ(i, f0, f1, t); this.im.instanceColor.setXYZ(i, shade, shade, shade);
  }
  end() { this.im.count = this.n; this.im.visible = this.n > 0; if (this.n) { this.im.instanceMatrix.needsUpdate = this.anim.needsUpdate = this.im.instanceColor.needsUpdate = true; } }
}
