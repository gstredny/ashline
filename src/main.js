// Starts the game, owns the canvas and moves between menus and battles.
import { fetchBytes, Pack } from './render/assets.js';
import { createRenderer, Library } from './render/view.js';
import { MISSIONS } from './sim/missions.js';
import { GENERALS } from './sim/data.js';
import { Battle } from './ui/battle.js';
import { Menu } from './ui/menu.js';
import { Sound } from './audio.js';
import { store } from './save.js';

const $ = (i) => document.getElementById(i), TOTAL = 12.7e6;

class App {
  constructor() {
    this.store = store.load(); this.root = $('app'); this.canvas = $('field'); this.missions = MISSIONS; this.sound = new Sound(this.store.d); this.grounds = new Map(); this.battle = null;
    this.quality = { high: this.store.d.sharp !== 'low', ratio: 1 }; this.fit();
    for (const e of ['resize', 'orientationchange']) window.addEventListener(e, () => { this.fit(); setTimeout(() => this.fit(), 250); });
    document.addEventListener('visibilitychange', () => { const h = document.hidden; this.sound.sleep(h); if (h && this.battle?.ready) this.battle.pause(true, true); });
    window.addEventListener('pointerdown', () => this.sound.wake(), { capture: true });
    for (const e of ['gesturestart', 'dblclick']) document.addEventListener(e, (v) => v.preventDefault(), { passive: false });
    document.addEventListener('touchmove', (e) => { if (!e.target.closest?.('.scroll')) e.preventDefault(); }, { passive: false });
  }
  /** The game is always sideways. If the phone is upright, the whole page is turned a quarter. */
  fit() {
    const iw = document.documentElement.clientWidth, ih = document.documentElement.clientHeight; this.turned = ih > iw * 1.05; this.vw = iw; const w = this.w = this.turned ? ih : iw, h = this.h = this.turned ? iw : ih; if (!w || !h) return;
    Object.assign(this.root.style, { width: w + 'px', height: h + 'px', transform: this.turned ? `translate(${iw}px, 0) rotate(90deg)` : '' }); this.root.style.setProperty('--h', h + 'px'); this.root.classList.toggle('turned', this.turned); this.root.classList.toggle('tight', h < 350); this.root.classList.toggle('roomy', h > 560);
    const cap = this.store.d.sharp === 'low' ? 1 : this.store.d.sharp === 'high' ? 2.5 : 2; this.quality.max = Math.min(window.devicePixelRatio || 1, cap); if (!this.quality.set) this.quality.ratio = this.quality.max; if (this.battle?.ready) this.battle.resize();
  }
  point(e) { return this.turned ? { x: e.clientY, y: this.vw - e.clientX } : { x: e.clientX, y: e.clientY }; }
  rect(r) { return this.turned ? { x: r.top, y: this.vw - r.right, w: r.height, h: r.width } : { x: r.left, y: r.top, w: r.width, h: r.height }; }
  generalPower() { return GENERALS[this.store.d.general].power; }
  toggle(k) { this.store.d[k] = !this.store.d[k]; this.store.save(); this.sound.apply(); }

  async boot() {
    let got = 0; const tick = (n) => { got += n; $('bar').style.width = Math.min(100, got / TOTAL * 100) + '%'; };
    try {
      const [army, field] = await Promise.all(['army', 'field'].map(async (n) => new Pack(await fetchBytes(`assets/${n}.bin`, tick))));
      this.renderer = createRenderer(this.canvas); this.lib = new Library(army, field);
      this.canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.battle?.ready && this.battle.pause(true, true); });
    } catch (e) { console.error(e); $('loadt').textContent = /webgl/i.test(String(e)) ? 'This browser has 3D graphics turned off, so the game cannot start.' : 'The download stopped. Check your connection, then reload the page.'; $('load').classList.add('bad'); return; }
    this.menus = new Menu(this); $('load').hidden = true; this.menu(); let last = performance.now();
    const loop = (t) => { requestAnimationFrame(loop); const dt = Math.min(.1, (t - last) / 1000); last = t; if (this.battle?.ready) { this.pace(dt); try { this.battle.frame(dt); } catch (e) { if (!this.failed) { this.failed = true; console.error(e); } } } }; requestAnimationFrame(loop);
    if ('serviceWorker' in navigator && window.top === window && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
  }
  /** Lowers sharpness if this phone cannot keep up, and puts it back if that did not help. */
  pace(dt) {
    const q = this.quality; if (this.battle.paused || q.done) return; q.n = (q.n || 0) + 1; if (q.n < 20) return; q.sum = (q.sum || 0) + dt; if (q.n < 110) return; const avg = q.sum / 90; q.n = 0; q.sum = 0;
    if (q.was) { if (avg > q.was * .93) { q.ratio = q.from; q.done = true; this.battle.resize(); } q.was = 0; return; }
    if (avg > 1 / 42 && q.ratio > .9) { q.was = avg; q.from = q.ratio; q.ratio = Math.max(.85, q.ratio * .78); q.set = true; this.battle.resize(); }
  }
  async ground(theme) { if (!this.grounds.has(theme)) { this.grounds.clear(); this.grounds.set(theme, new Pack(await fetchBytes(`assets/ground-${theme}.bin`))); } return this.grounds.get(theme); }
  async play(i) {
    if (this.starting || !MISSIONS[i]) return; this.starting = true; const m = MISSIONS[i]; this.leave(); this.menus.hide(); const L = $('load'); L.hidden = false; L.className = 'load mission'; L.innerHTML = `<h1>${m.name}</h1><p>${m.place}</p><p class="tip">${m.tip}</p>`;
    try { const g = await this.ground(m.theme); await new Promise((r) => setTimeout(r, 30)); const b = this.battle = new Battle(this, m, i); await b.start(g); b.ready = true; this.quality.n = 0; L.hidden = true; this.canvas.classList.add('on'); }
    catch (e) { console.error(e); this.leave(); this.menu(i); this.menus.note('The mission did not load. Check your connection and try again.'); L.hidden = true; }
    this.starting = false;
  }
  leave() { if (this.battle) { this.battle.stop(); this.battle = null; } this.canvas.classList.remove('on'); }
  menu(i, page) { this.leave(); this.sound.music('menu'); this.menus.show(page || (i === undefined ? 'title' : 'map'), i); }
}
const app = window.ashline = new App(); app.boot();
