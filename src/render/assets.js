// Loads the packed art. A pack is one file holding many: a header of offsets, then the files.
import * as THREE from '../../vendor/three.module.js';

export async function fetchBytes(url, onBytes) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  if (!r.body?.getReader) { const b = await r.arrayBuffer(); onBytes?.(b.byteLength); return b; }
  const rd = r.body.getReader(), parts = []; let n = 0;
  for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); n += value.length; onBytes?.(value.length); }
  const out = new Uint8Array(n); let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out.buffer;
}

export class Pack {
  constructor(buf) {
    const n = new DataView(buf).getUint32(0, true);
    this.buf = buf; this.at = 4 + n; this.head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n)));
  }
  has(k) { return k in this.head; }
  bytes(k) { const [o, l] = this.head[k]; return this.buf.slice(this.at + o, this.at + o + l); }
  json(k) { return JSON.parse(new TextDecoder().decode(this.bytes(k)).replace(/\0+$/, '')); }
  async image(k) {
    const url = URL.createObjectURL(new Blob([this.bytes(k)], { type: 'image/webp' })), im = new Image();
    im.src = url;
    await new Promise((ok, no) => { im.onload = ok; im.onerror = () => no(new Error('image ' + k)); });
    URL.revokeObjectURL(url);
    return im;
  }
  async tex(k, { srgb = false, repeat = false, flip = true, aniso = 4, mip = true } = {}) {
    const t = new THREE.Texture(await this.image(k));
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.flipY = flip; t.anisotropy = aniso;
    if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    if (!mip) { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; }
    t.needsUpdate = true;
    return t;
  }
  /** Geometry per part: { part: { geo, pivot } } plus named points. */
  model(name) {
    const j = this.json(name + '.json'), b = this.bytes(name + '.geo'), parts = {};
    for (const [p, m] of Object.entries(j.parts)) {
      const n = m.n, q = new Uint16Array(b, m.at, n * 4), nn = new Int8Array(b, m.at + n * 8, n * 4), uv = new Float32Array(b.slice(m.at + n * 12, m.at + n * 20));
      const io = m.at + n * 20, idx = m.wide ? new Uint32Array(b.slice(io, io + m.i * 4)) : new Uint16Array(b.slice(io, io + m.i * 2));
      const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) { pos[i * 3 + c] = m.lo[c] + q[i * 4 + c] / 65535 * m.ext[c]; nor[i * 3 + c] = nn[i * 4 + c] / 127; }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(new THREE.BufferAttribute(idx, 1));
      parts[p] = { geo: g, pivot: m.pivot };
    }
    return { parts, points: j.points };
  }
}
