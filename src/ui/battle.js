// One battle: the clock, the player's fingers, the on-screen controls.
import { Sim } from '../sim/sim.js';
import { UNITS, POWERS, TPS, TROOPS, TWIN, BEATS, beatenBy, typeOf } from '../sim/data.js';
import { W, H, unlocked } from '../sim/missions.js';
import { View } from '../render/view.js';
import { icon } from './icons.js';

const $ = (s, r = document) => r.querySelector(s), clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const pic = (k) => `assets/icons/${k}.webp`, img = (k, n = UNITS[k].name) => `<img src="${pic(k)}" alt="${n}" draggable="false">`;
/** "a tank", "tanks", "tanks and helicopters": plain words for a type. */
const MANY = { rifle: 'soldiers', warden: 'tanks', rocket: 'rocket teams', heli: 'helicopters', lynx: 'anti-air', truck: 'rocket trucks', heavy: 'heavy tanks' };
const words = (l) => l.map((k) => MANY[k]).join(', ').replace(/, ([^,]*)$/, ' and $1'), cap = (t) => t[0].toUpperCase() + t.slice(1);

export class Battle {
  constructor(app, mission, index) { this.app = app; this.m = mission; this.index = index; this.speed = 1; this.paused = false; this.acc = 0; this.ptr = new Map(); this.armed = null; this.vel = [0, 0]; this.t = {}; this.dead = false; this.hudAt = 0; this.voiceAt = {}; this.pingsM = []; }

  async start(groundPack) {
    const { app, m } = this, s = app.store.d, u = unlocked(this.index), powers = u.powers ? [app.generalPower()] : []; this.kinds = u.kinds;
    this.sim = new Sim(m, { difficulty: s.difficulty, upgrades: s.up, general: s.general, powers, kinds: u.kinds, seed: (Math.random() * 1e9) | 0 });
    this.view = await View.create(app.renderer, app.lib, groundPack, this.sim, m.theme, (n, v, p, r) => app.sound.play(n, v, p, r), { high: app.quality.high });
    this.build(u.kinds, powers); this.resize(); this.sim.events.length = 0; this.view.update(0, 1); this.bind();
    app.sound.music('battle'); app.sound.say('v_start', { gap: 1 });
    this.tell('Defend your base', 'wave', 3.5); this.hint();
  }

  // ------------------------------------------------------------ controls on screen
  build(kinds, powers) {
    const el = this.el = document.createElement('div'), late = this.index >= 3; el.className = late ? 'hud late' : 'hud';
    const card = (k) => { const l = BEATS[k].filter((t) => kinds.includes(t)); return `<button class="card" data-kind="${k}"><span class="pic">${img(k)}</span><b>${UNITS[k].name}</b><span class="beats">${l.length ? `<small>Beats</small>${l.map((t) => img(TWIN[t][0], MANY[t])).join('')}` : kinds.length > 1 ? '<small>Cheap</small>' : ''}</span><span class="cost">$${this.sim.cost(k)}</span><em>Good now</em><i class="fill"></i></button>`; };
    el.innerHTML = `
<div class="top"><button class="hq" data-do="base"><span>Your base</span><i><u id="hq"></u></i></button><div class="purse"><b id="money"></b><small id="cap"></small></div></div>
<div class="wave"><b id="wn"></b><div id="next"></div></div>
<div class="sys">${this.index ? '<button data-do="speed" id="spd" aria-label="Game speed">1×</button>' : ''}<button data-do="pause" aria-label="Pause">${icon('pause')}</button></div>
<canvas id="map" width="280" height="160" ${late ? '' : 'hidden'}></canvas>
<div class="panel"><div class="acts">${powers.map((k) => `<button class="act pow" data-power="${k}" aria-label="${POWERS[k].name}">${icon(k)}<small></small><svg class="cd" viewBox="0 0 36 36"><circle cx="18" cy="18" r="16.500"/></svg></button>`).join('')}${late ? `<button class="act" data-do="all" hidden aria-label="Select all troops">${icon('all')}<small>All</small></button>` : ''}</div><div class="cards${kinds.length > 5 ? ' many' : ''}">${TROOPS.filter((k) => kinds.includes(k)).map(card).join('')}</div></div>
<div class="pick" id="pick" hidden></div><div class="aim" id="aim" hidden></div><div class="say" id="say" role="status"></div><div class="hint" id="hint" hidden></div><div class="edge" id="edge"></div><div class="lasso" id="lasso" hidden></div><div class="over" id="over" hidden></div>`;
    this.app.root.append(el); this.els = Object.fromEntries(['money', 'cap', 'hq', 'wn', 'next', 'spd', 'map', 'pick', 'aim', 'say', 'hint', 'edge', 'lasso', 'over'].map((i) => [i, $('#' + i, el)]));
    this.allBtn = $('[data-do=all]', el); this.cards = [...el.querySelectorAll('.card')]; this.pows = [...el.querySelectorAll('.pow')]; if (late) this.drawMapBase();
  }
  drawMapBase() {
    const c = this.mapBase = document.createElement('canvas'); c.width = 140; c.height = 80; const g = c.getContext('2d'), d = g.createImageData(140, 80), t = this.sim.terrain, P = { fields: [92, 100, 70], desert: [150, 128, 92], snow: [168, 176, 186], river: [84, 94, 66], highland: [92, 98, 72], night: [66, 74, 88], ash: [88, 80, 72], dusk: [138, 104, 78] }[this.m.theme];
    for (let z = 0; z < 80; z++) for (let x = 0; x < 140; x++) { const i = (z * 140 + x) * 4, rd = t.ridge(x, z), h = 1 + (t.height(x, z) - t.height(x + 1, z + 1)) * .16; let q = P; if (t.road(x, z) < 2.4) q = P.map((v) => v * 1.28); if (this.m.river && t.water(x, z) > .4 && !t.onBridge(x, z)) q = [48, 78, 92]; if (rd > .3) q = P.map((v) => v * .5); for (const b of this.m.ruins) if (t.inBox(x, z, b)) q = [54, 50, 48]; for (const [a, b, r] of this.m.woods) if (Math.hypot(x - a, z - b) < r) q = P.map((v) => v * .62); for (let k = 0; k < 3; k++) d.data[i + k] = q[k] * h; d.data[i + 3] = 255; }
    g.putImageData(d, 0, 0);
  }
  drawMap() {
    const g = this.els.map.getContext('2d'), v = this.view, s = this.sim, t = s.t; g.setTransform(2, 0, 0, 2, 0, 0); g.imageSmoothingEnabled = true; g.drawImage(this.mapBase, 0, 0);
    for (const n of s.nodes) if (!n.by) { g.strokeStyle = '#ffd27a'; g.lineWidth = .9; g.strokeRect(n.x - 2, n.z - 2, 4, 4); }
    for (const e of s.ents) { if (e.kind === 'mine') continue; const r = e.def.boss ? 4 : e.kind === 'command' ? 3.6 : e.def.bomb ? .8 : e.still ? 1.5 : 1.35; g.fillStyle = e.side ? '#ff5038' : v.selected.has(e.id) ? '#ffffff' : '#7cc7f5'; e.still ? g.fillRect(e.x - r, e.z - r, r * 2, r * 2) : (g.beginPath(), g.arc(e.x, e.z, r, 0, 7), g.fill()); }
    this.pingsM = this.pingsM.filter((p) => t - p.t < 2); for (const p of this.pingsM) { g.strokeStyle = `rgba(255,80,56,${1 - (t - p.t) / 2})`; g.lineWidth = 1.2; g.beginPath(); g.arc(p.x, p.z, 3 + (t - p.t) * 7, 0, 7); g.stroke(); }
    const c = [[0, 0], [v.w, 0], [v.w, v.h], [0, v.h]].map(([x, y]) => v.groundAt(x, y)); g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = .8; g.beginPath(); c.forEach((p, i) => p && (i ? g.lineTo(p.x, p.z) : g.moveTo(p.x, p.z))); g.closePath(); g.stroke();
  }

  // ------------------------------------------------------------ fingers
  bind() {
    const c = this.app.canvas, on = (t, e, f, o) => { t.addEventListener(e, f, o); (this.off ||= []).push(() => t.removeEventListener(e, f, o)); };
    on(c, 'pointerdown', (e) => this.down(e)); on(window, 'pointermove', (e) => this.move(e)); on(window, 'pointerup', (e) => this.up(e)); on(window, 'pointercancel', (e) => this.up(e, true));
    on(c, 'wheel', (e) => { e.preventDefault(); const p = this.app.point(e); this.view.zoom(e.deltaY > 0 ? 1.1 : .91, p.x, p.y); }, { passive: false }); on(c, 'contextmenu', (e) => e.preventDefault());
    on(this.el, 'pointerdown', (e) => this.press(e)); on(this.el, 'click', (e) => this.click(e)); on(window, 'keydown', (e) => this.key(e));
    const map = this.els.map, go = (e) => { const r = map.getBoundingClientRect(), p = this.app.point(e), q = this.app.rect(r); this.view.tx = (p.x - q.x) / q.w * W; this.view.tz = (p.y - q.y) / q.h * H + 2; this.view.clampCam(); };
    on(map, 'pointerdown', (e) => { map.setPointerCapture(e.pointerId); this.mapDrag = e.pointerId; go(e); }); on(map, 'pointermove', (e) => { if (this.mapDrag === e.pointerId) go(e); }); on(map, 'pointerup', () => { this.mapDrag = null; });
  }
  press(e) {
    const card = e.target.closest('.card'), pow = e.target.closest('.pow'); if (!card && !pow) return; const p = this.app.point(e);
    this.drag = { id: e.pointerId, kind: card?.dataset.kind, power: pow?.dataset.power, x: p.x, y: p.y, on: false, el: card || pow }; try { (card || pow).releasePointerCapture(e.pointerId); } catch { /* not captured */ }
  }
  /** How far above the finger to aim. Nothing for a plain tap; it grows as the finger slides, so you can see what you are placing. */
  lift(e, q) { if (e.pointerType === 'mouse') return 0; if (!q) return 58; q.far = Math.max(q.far || 0, Math.hypot(q.x - q.sx, q.y - q.sy)); return Math.min(58, Math.max(0, q.far - 9) * 1.6); }
  down(e) {
    this.app.sound.wake(); if (this.sim.over || this.drag?.on) return; const p = this.app.point(e); this.ptr.set(e.pointerId, { x: p.x, y: p.y, sx: p.x, sy: p.y, moved: false, at: performance.now() }); this.vel = [0, 0];
    if (this.ptr.size === 1) { this.pinched = false; if (this.armed) this.aimAt(p.x, p.y); else this.hold = setTimeout(() => { const q = this.ptr.get(e.pointerId); if (q && !q.moved && this.ptr.size === 1 && !this.armed) { this.box = { x: q.x, y: q.y, x1: q.x, y1: q.y }; navigator.vibrate?.(12); this.drawBox(); } }, 320); }
    else { clearTimeout(this.hold); this.box = null; this.drawBox(); this.pinched = true; if (this.armed) this.view.ghost.x = undefined; const [a, b] = [...this.ptr.values()]; this.pinch = Math.hypot(a.x - b.x, a.y - b.y); a.moved = b.moved = true; }
  }
  move(e) {
    const p = this.app.point(e), d = this.drag;
    if (d && d.id === e.pointerId) {
      if (!d.on && Math.hypot(p.x - d.x, p.y - d.y) > 14 && p.y < d.y - 10) { d.on = true; this.letGo(); this.arm(d.kind ? { kind: d.kind } : { power: d.power }, true); }
      if (d.on) this.aimAt(p.x, p.y - this.lift(e)); return;
    }
    const q = this.ptr.get(e.pointerId); if (!q) { if (this.armed && e.pointerType === 'mouse' && e.target === this.app.canvas) this.aimAt(p.x, p.y); return; }
    if (this.ptr.size === 2) { const [a, b] = [...this.ptr.values()], mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2; const g0 = this.view.groundAt(mx, my); q.x = p.x; q.y = p.y; const n = Math.hypot(a.x - b.x, a.y - b.y), nx = (a.x + b.x) / 2, ny = (a.y + b.y) / 2; if (this.pinch > 20 && n > 20) this.view.zoom(this.pinch / n, nx, ny); this.pinch = n; const g1 = this.view.groundAt(nx, ny), g2 = this.view.groundAt(mx, my); if (g0 && g1 && g2) this.view.pan(g2.x - g1.x, g2.z - g1.z); return; }
    if (this.armed) { q.x = p.x; q.y = p.y; if (!this.pinched) this.aimAt(p.x, p.y - this.lift(e, q)); return; }   // after a pinch, wait until every finger is up
    if (this.box) { this.box.x1 = p.x; this.box.y1 = p.y; q.moved = true; this.drawBox(); return; }
    if (!q.moved && Math.hypot(p.x - q.sx, p.y - q.sy) < 9) return; if (!q.moved) { q.moved = true; q.x = p.x; q.y = p.y; clearTimeout(this.hold); return; }
    const a = this.view.groundAt(q.x, q.y), b = this.view.groundAt(p.x, p.y), now = performance.now(), dt = Math.max(4, now - (q.last || now - 16)) / 1000; q.last = now; if (a && b) { this.view.pan(a.x - b.x, a.z - b.z); this.vel = [this.vel[0] * .6 + (a.x - b.x) / dt * .4, this.vel[1] * .6 + (a.z - b.z) / dt * .4]; } q.x = p.x; q.y = p.y;
  }
  up(e, cancel) {
    const d = this.drag; if (d && d.id === e.pointerId) { this.drag = null; if (d.on) { this.skipClick = performance.now(); const p = this.app.point(e), over = this.overPanel(p.x, p.y); if (cancel || over) this.disarm(); else this.commit(true); } return; }
    const q = this.ptr.get(e.pointerId); if (!q) return; this.ptr.delete(e.pointerId); clearTimeout(this.hold);
    if (this.box) { const b = this.box; this.box = null; this.drawBox(); if (cancel) return; if (Math.hypot(b.x1 - b.x, b.y1 - b.y) < 12) this.tap(b.x, b.y); else this.selectBox(b); return; }   // a box nobody drew is just a slow tap
    if (cancel) return; if (this.ptr.size) { this.vel = [0, 0]; for (const o of this.ptr.values()) o.last = 0; return; }
    if (this.armed) { if (!this.pinched && this.view.ghost?.x !== undefined) this.commit(); return; }
    if (!q.moved) { this.vel = [0, 0]; this.tap(q.x, q.y); } else if (performance.now() - (q.last || 0) > 60) this.vel = [0, 0];
  }
  /** One hand is placing something: fingers resting on the field no longer count until they are lifted and put down again. */
  letGo() { this.ptr.clear(); clearTimeout(this.hold); this.box = null; this.drawBox(); this.vel = [0, 0]; this.pinched = false; }
  overPanel(x, y) { const r = this.app.rect($('.panel', this.el).getBoundingClientRect()); return x > r.x - 4 && y > r.y && y < r.y + r.h; }
  drawBox() { const l = this.els.lasso, b = this.box; l.hidden = !b; if (b) Object.assign(l.style, { left: Math.min(b.x, b.x1) + 'px', top: Math.min(b.y, b.y1) + 'px', width: Math.max(8, Math.abs(b.x - b.x1)) + 'px', height: Math.max(8, Math.abs(b.y - b.y1)) + 'px' }); }
  selectBox(b) {
    const x0 = Math.min(b.x, b.x1), x1 = Math.max(b.x, b.x1), y0 = Math.min(b.y, b.y1), y1 = Math.max(b.y, b.y1), ids = [];
    for (const e of this.sim.ents) if (e.side === 0 && !e.still) { const [x, y] = this.view.screen(e.x, this.view.y(e.x, e.z) + 1, e.z); if (x > x0 && x < x1 && y > y0 && y < y1) ids.push(e.id); }
    this.select(ids);
  }
  tap(x, y) {
    const v = this.view, s = this.sim, troops = [...v.selected].map((i) => s.get(i)).filter((e) => e && !e.still && e.side === 0), foe = v.pick(x, y, 1), mine = v.pick(x, y, 0);
    if (foe && troops.length) { const r = s.cmd({ t: 'attack', ids: troops.map((e) => e.id), target: foe.id }); if (!r.ok) { this.deny(r.why); return; } v.pings.push({ x: foe.x, z: foe.z, r: foe.def.r + 2, t: 0, d: .7, c: [1, .32, .2], shrink: 1 }); this.ack(troops[0], true); return; }
    if (foe) { this.select([foe.id]); return; }
    if (mine) {
      const now = performance.now(); if (this.lastTap?.id === mine.id && now - this.lastTap.at < 380 && !mine.still) { this.select(s.ents.filter((e) => e.kind === mine.kind && e.side === 0).map((e) => e.id)); this.lastTap = null; return; }
      this.lastTap = { id: mine.id, at: now }; if (v.selected.size === 1 && v.selected.has(mine.id)) return; this.select([mine.id]); return;
    }
    const g = v.groundAt(x, y); if (!g) return;
    if (troops.length) { s.cmd({ t: 'move', ids: troops.map((e) => e.id), x: g.x, z: g.z }); v.pings.push({ x: g.x, z: g.z, r: 3, t: 0, d: .6, c: [.45, .78, 1], shrink: 1 }); this.ack(troops[0], true); } else this.select([]);
  }
  ack(e, order) { const S = this.app.sound; S.play('click', .5); if (order && Math.random() < .5) return; S.say(order ? 'a_yes' : e.rank && Math.random() < .5 ? 'a_vet' : (e.def.veh ? 'a_tank' : 'a_inf') + (1 + (Math.random() * 3 | 0)), { gap: 1.5 }); }
  select(ids) { const v = this.view; v.selected = new Set(ids); if (ids.length) { const e = this.sim.get(ids[0]); if (e && !e.still && !e.side) this.ack(e); else this.app.sound.play('click', .6); } this.pickKey = ''; this.showPick(); }

  /** Something in hand, waiting for a place: a troop being dragged in, or a power. */
  arm(a, dragging) {
    const s = this.sim; if (a.kind) { const why = this.cannot(a.kind); if (why) { this.deny(why); this.disarm(); return; } }
    else { const p = s.powers.find((q) => q.key === a.power); if (s.wait(p) > 0) { this.deny(`Ready in ${Math.ceil(s.wait(p))} s`); this.disarm(); return; } }
    this.armed = a; this.view.selected.clear(); this.showPick(); this.view.ghost = { kind: a.kind, power: a.power, r: a.power && POWERS[a.power].r };
    this.els.aim.hidden = false; this.els.aim.innerHTML = `<b>${a.kind ? UNITS[a.kind].name : POWERS[a.power].name}</b><span>${dragging ? (a.kind ? 'Let go where it should stand' : 'Let go to use it here') : 'Touch the ground, slide to aim, let go'}</span><button data-do="disarm">Cancel</button>`; this.app.sound.play('click', .6); this.mark();
  }
  cannot(kind) { const s = this.sim; if (s.money < s.cost(kind)) { this.app.sound.say('v_funds', { gap: 12 }); return `Not enough money: ${UNITS[kind].name} costs $${s.cost(kind)}`; } return s.capUsed + UNITS[kind].cap > s.capMax ? 'Your army is full' : ''; }
  aimAt(x, y) {
    const g = this.view.groundAt(x, y), G = this.view.ghost; if (!g || !G) return; const a = this.armed;
    G.x = Math.max(2, Math.min(W - 2, g.x)); G.z = Math.max(2, Math.min(H - 2, g.z)); G.ok = !a.kind || !!UNITS[a.kind].fly || !this.sim.terrain.blocked(G.x, G.z); G.why = 'It cannot stand there';
  }
  commit() {
    const a = this.armed, g = this.view.ghost; if (!a || !g || g.x === undefined) { this.disarm(); return; }
    if (!g.ok) { this.deny(g.why); this.disarm(); return; }
    if (a.kind) { this.disarm(); this.add(a.kind, g.x, g.z); return; }
    const r = this.sim.cmd({ t: 'power', key: a.power, x: g.x, z: g.z }); if (r.ok) this.app.sound.say('v_' + a.power, { gap: 2, force: true }); else this.deny(r.why); this.disarm();
  }
  /** Adds one: it rolls out of the base and goes to its place. The blue ring shows where that is. */
  add(kind, x, z) {
    const why = this.cannot(kind); if (why) { this.deny(why); return; } const r = this.sim.cmd({ t: 'train', kind, x, z }); if (!r.ok) { this.deny(r.why); return; }
    this.app.sound.play('place', .8); this.view.pings.push({ x: r.x, z: r.z, r: UNITS[kind].r + 1.2, t: 0, d: 2.4, c: [.45, .78, 1] });
  }
  disarm() { this.armed = null; this.view.ghost = null; this.els.aim.hidden = true; this.mark(); }
  mark() { for (const c of this.cards) c.classList.toggle('on', this.armed?.kind === c.dataset.kind); for (const c of this.pows) c.classList.toggle('on', this.armed?.power === c.dataset.power); }
  deny(t) { this.app.sound.play('deny', .7); if (t) this.tell(t, 'bad', 1.6); }

  click(e) {
    if (performance.now() - (this.skipClick || 0) < 350) return; const b = e.target.closest('button'); if (!b) return; this.app.sound.wake(); const S = this.sim, d = b.dataset;
    if (d.kind) { if (S.over) return; this.disarm(); this.add(d.kind); return; }
    if (d.type) { this.about(d.type); return; }
    if (d.power) { if (S.over) return; this.armed?.power === d.power ? this.disarm() : this.arm({ power: d.power }); return; }
    switch (d.do) {
      case 'disarm': this.disarm(); break; case 'pause': this.pause(true); break; case 'resume': this.pause(false); break;
      case 'speed': this.speed = this.speed % 3 + 1; this.els.spd.textContent = this.speed + '×'; this.els.spd.classList.toggle('on', this.speed > 1); this.app.sound.play('click', .5); break;
      case 'base': this.view.tx = S.hq.x + 24; this.view.tz = S.hq.z; this.view.clampCam(); this.select([S.hq.id]); break;
      case 'all': { const ids = S.ents.filter((q) => q.side === 0 && !q.still).map((q) => q.id); ids.length ? this.select(ids) : this.deny('No troops yet'); break; }
      case 'none': this.info = null; this.select([]); break; case 'fix': { const r = S.cmd({ t: 'repair', id: S.hq.id }); if (r.ok) this.app.sound.play('click', .8); else this.deny(r.why); this.pickKey = ''; this.showPick(); break; }
      case 'restart': this.app.play(this.index); break; case 'quit': this.app.menu(this.index); break; case 'nextm': this.app.play(this.index + 1); break; case 'armory': this.app.menu(this.index, 'armory'); break;
      default: if (d.set) { this.app.toggle(d.set); b.classList.toggle('on', this.app.store.d[d.set]); }
    }
  }
  key(e) { if (e.repeat || this.sim.over) return; const k = e.key.toLowerCase(); if (k === ' ') { e.preventDefault(); this.pause(!this.paused); } else if (k === 'escape') this.armed ? this.disarm() : this.view.selected.size ? this.select([]) : this.pause(!this.paused); else if (/^[1-8]$/.test(k)) { this.cards[k - 1]?.click(); } else if (k === 'f' && this.els.spd) this.click({ target: this.els.spd }); }

  // ------------------------------------------------------------ telling the player things
  tell(t, c = '', d = 3) { const s = this.els.say; s.textContent = t; s.className = 'say on ' + c; clearTimeout(this.sayT); this.sayT = setTimeout(() => { s.className = 'say'; }, d * 1000); }
  onEvent(e) {
    const S = this.app.sound, A = this.sim;
    if (e.type === 'wave') { S.play('horn', .55); const kinds = this.m.waves[e.n - 1].map((g) => g[0]); this.tell(e.last ? 'Last attack' : `Attack ${e.n} of ${e.of}`, 'wave', 2.6); S.say(e.last ? 'v_last' : e.air && kinds.length < 3 ? 'v_air' : e.armor && !this.armorSaid ? 'v_armor' : e.n % 2 ? 'v_wave' : 'v_wave2', { gap: 1, force: true }); if (e.armor) this.armorSaid = true; this.nextKey = ''; }
    if (e.type === 'pay') { S.play('cash', .8); this.tell(`Attack beaten: +$${e.n}`, 'good', 3); }
    if (e.type === 'hqhit') { this.hqAt = A.t; if (!this.t.hq || A.t - this.t.hq > 18) { this.t.hq = A.t; S.say('v_hq', { gap: 15, force: true }); this.tell('Your base is under attack', 'bad', 3); } }
    if (e.type === 'death' && e.side === 0) { this.pingsM.push({ x: e.x, z: e.z, t: A.t }); S.say('v_unitlost', { gap: 14 }); }
    if (e.type === 'arrive') S.say('v_ready', { gap: 14 });
    if (e.type === 'rank') { S.play('rank', .7); const q = A.get(e.id); if (q) this.tell(`${q.def.name} promoted: ${q.rank > 1 ? 'elite' : 'veteran'}`, 'good', 2.2); }
    if (e.type === 'over') this.finish(e);
  }
  /** A few words at a time, each gone once it is done. Mission 1 teaches the game, the others their one new thing. */
  hint() {
    const S = this.sim, fresh = this.m.adds[0], had = (k) => S.ents.filter((e) => e.kind === k).length + S.queue.length > this.m.with.filter((q) => q === k).length, after = (s) => { let t; return () => S.t > (t ??= S.t) + s; }, beats = fresh && BEATS[fresh].filter((k) => this.kinds.includes(k));
    if (this.app.store.d.seen['s' + this.m.id]) return;
    this.hints = this.index === 0 ? [
      ['Enemies are coming for <b>your base</b>. Tap <b>Soldiers</b> to add some.', () => had('rifle'), 'rifle'],
      ['They walk to their place and fight by themselves. Add one more.', () => S.ents.filter((e) => e.kind === 'rifle').length + S.queue.length > 2 || S.wave > 0, 'rifle'],
      ['The top of the screen shows <b>who is coming next</b>. Beat all three attacks to win.', after(9)],
      ['Beating an attack earns money. Spend it on more soldiers.', () => S.wave > 1 && had('rifle') && S.t > this.paidAt + 6],
      ['Want them somewhere else? Tap a squad, then tap the ground.', after(10)],
    ] : fresh ? [
      [`New: <b>${UNITS[fresh].name}</b>.${beats.length ? ` It beats ${words(beats)}.` : ''} Tap it to add one.`, () => had(fresh), fresh],
      [`${this.m.tip} The enemy has the same things as you.`, after(12)],
    ] : [[this.m.tip, after(12)]];
    this.paidAt = 1e9; this.hi = -1; this.nextHint();
  }
  nextHint() {
    const h = this.hints?.[++this.hi], el = this.els.hint; for (const c of this.cards) c.classList.toggle('tapme', h?.[2] === c.dataset.kind);
    if (!h) { el.hidden = true; if (this.hints) { this.app.store.d.seen['s' + this.m.id] = 1; this.app.store.save(); this.hints = null; } return; } el.innerHTML = `<p>${h[0]}</p>`; el.hidden = false;
  }

  /** What a type is good and bad against, from the same table the rules are tested on. */
  against(type, foe) {
    const row = (t, l, side) => { l = l.filter((k) => this.kinds.includes(k)); return l.length ? `<span class="vs"><small>${t}</small>${l.map((k) => img(side ? TWIN[k][0] : k, MANY[k])).join('')}</span>` : ''; };
    return foe ? row('Beaten by', beatenBy(type), 0) || '<span class="vs"><small>Beat it with more of your own</small></span>' : row('Beats', BEATS[type], 1) + row('Loses to', beatenBy(type), 1);
  }
  about(type) { this.app.sound.play('click', .5); this.view.selected.clear(); this.info = type; this.infoAt = performance.now(); this.pickKey = ''; this.showPick(); }
  showPick() {
    const v = this.view, S = this.sim, el = this.els.pick, es = [...v.selected].map((i) => S.get(i)).filter(Boolean), shut = `<button data-do="none" class="x" aria-label="Close">${icon('close')}</button>`; let h, key;
    if (es.length) this.info = null; if (this.info && performance.now() - this.infoAt > 6000) this.info = null;
    if (!es.length) { if (!this.info) { el.hidden = true; this.pickKey = ''; return; } key = 'about' + this.info; h = `<div class="who"><b>Enemy ${MANY[this.info]}</b></div>${this.against(this.info, true)}${shut}`; }
    else if (es.length === 1) {
      const e = es[0], base = e === S.hq, fix = base && e.hp < e.max * .97 && !(e.fix > 0) ? S.repairCost(e) : 0; key = [e.id, e.rank, fix && Math.ceil(fix / 10), S.money >= fix, Math.ceil(e.hp / 20)].join();
      if (key !== this.pickKey) h = `<div class="who"><b>${e.side ? 'Enemy ' + MANY[typeOf(e.kind)] : e.def.name}${e.rank ? (e.rank > 1 ? ', elite' : ', veteran') : ''}</b><small>${e.side || base ? `Health ${Math.ceil(e.hp / e.max * 100)}%` : 'Tap where it should go'}</small></div>${base ? '' : this.against(typeOf(e.kind), e.side)}${fix ? `<button data-do="fix" ${S.money < fix ? 'class="poor"' : ''}>${icon('repair')}<span>Repair</span><em>$${fix}</em></button>` : ''}${shut}`;
    } else { key = 'n' + es.length; h = `<div class="who"><b>${es.length} selected</b><small>Tap where they should go</small></div>${shut}`; }
    if (key === this.pickKey) return; this.pickKey = key; el.innerHTML = h; el.hidden = false;
  }
  /** While learning, and always on Easy, the cards that beat what is coming light up. */
  goodNow() {
    if (this.index === 0 || (this.index > 2 && this.app.store.d.difficulty !== 'easy')) return []; const S = this.sim, n = {}; for (const e of S.ents) if (e.side === 1) n[typeOf(e.kind)] = (n[typeOf(e.kind)] || 0) + e.def.worth * e.hp / e.max;
    if (S.calm) for (const [k, c] of S.coming()) n[typeOf(k)] = (n[typeOf(k)] || 0) + UNITS[k].worth * c; const top = Object.entries(n).sort((a, b) => b[1] - a[1])[0]?.[0]; if (!top) return []; const good = beatenBy(top).filter((k) => this.kinds.includes(k)); return good.length ? good : [top];
  }
  hud() {
    const S = this.sim, E = this.els, set = (el, t) => { if (el.textContent !== t) el.textContent = t; };
    set(E.money, `$${Math.floor(S.money)}`); set(E.cap, S.capUsed > S.capMax - 4 ? (S.capUsed >= S.capMax ? 'Army full' : `Army ${S.capUsed} of ${S.capMax}`) : '');
    const f = Math.max(0, S.hq.hp / S.hq.max); E.hq.style.width = f * 100 + '%'; E.hq.className = f < .35 ? 'low' : ''; E.hq.closest('.hq').classList.toggle('hit', S.t - (this.hqAt ?? -9) < 1.2);
    const of = this.m.waves.length, more = S.wave < of, left = S.ents.filter((e) => e.side === 1).length + S.spawns.length, wait = Math.max(0, Math.ceil(S.waveAt - S.t));
    set(E.wn, left ? `Attack ${S.wave} of ${of}: ${left} left` : more ? `Beat ${of - S.wave} ${S.wave ? 'more ' : ''}attack${of - S.wave > 1 ? 's' : ''}` : 'All attacks beaten');
    const nk = [S.wave, S.begun, more && !left ? wait : ''].join(); if (nk !== this.nextKey) { this.nextKey = nk; E.next.hidden = !more; if (more) E.next.innerHTML = `<small>${!S.begun ? 'First attack' : left ? 'Next attack' : `Next attack in <b>${wait}</b>`}</small>` + S.coming().map(([k, c]) => `<button data-type="${typeOf(k)}">${img(k)}<b>${c}</b><span>${c > 1 ? cap(MANY[typeOf(k)]) : UNITS[k].name}</span></button>`).join(''); }
    const q = {}, good = this.goodNow(); S.queue.forEach((x, i) => { q[x.kind] ||= { n: 0, p: i ? 0 : 1 - x.left / x.time }; q[x.kind].n++; });
    for (const c of this.cards) { const k = c.dataset.kind, j = q[k]; c.classList.toggle('poor', S.money < S.cost(k) || S.capUsed + UNITS[k].cap > S.capMax); c.classList.toggle('busy', !!j); c.classList.toggle('good', good.includes(k)); c.lastElementChild.style.width = j ? j.p * 100 + '%' : '0'; if (j) c.dataset.n = '+' + j.n; else delete c.dataset.n; }
    for (const b of this.pows) { const p = S.powers.find((x) => x.key === b.dataset.power), w = S.wait(p), r = w <= 0; if (r && b.classList.contains('wait')) { this.app.sound.play('click', .4, 0, 1.6); } b.classList.toggle('wait', !r); set(b.querySelector('small'), r ? POWERS[p.key].name : `${Math.ceil(w)} s`); b.querySelector('circle').style.strokeDashoffset = r ? 0 : 103.700 * Math.min(1, w / p.cool); }
    const tr = S.ents.some((e) => e.side === 0 && !e.still); if (this.allBtn && tr === this.allBtn.hidden) this.allBtn.hidden = !tr;
    this.showPick(); if (this.mapBase) this.drawMap(); this.edges(); if (this.paidAt === 1e9 && S.paid) this.paidAt = S.t; if (this.hints && this.hints[this.hi]?.[1]()) this.nextHint();
    const near = (k) => { let d = 1e9; for (const e of S.ents) if (k(e)) d = Math.min(d, Math.hypot(e.x - this.view.tx, e.z - this.view.tz)); return Math.max(0, 1 - Math.max(0, d - 12) / 60) ** 1.5; }, live = !this.paused && !S.over, L = (n, v) => this.app.sound.loop(n, live ? v : 0);
    L('heli', near((e) => e.def.fly && !e.def.bomb) * .5); L('engine', near((e) => e.def.veh && e.v > .5) * .24); L('wind', .1); L('fire', Math.max(this.view.burn ? .14 : 0, this.view.fireZone?.some((x) => x.t > .5) ? .5 : 0));
  }
  /** Arrows at the edge of the screen toward enemies you cannot see. */
  edges() {
    const v = this.view, out = [], R = v.w, T = this.mapBase ? 140 : 62, B = this.app.rect($('.panel', this.el).getBoundingClientRect()).y - 4;
    for (const e of this.sim.ents) if (e.side === 1 && !e.def.bomb && e.x < W - 12) { const [x, y] = v.screen(e.x, 0, e.z); if (x > 0 && x < R && y > 0 && y < B) continue; const px = Math.max(18, Math.min(R - 18, x)), py = Math.max(T + 8, Math.min(B - 8, y)), a = Math.atan2(y - py, x - px); if (!out.some((o) => Math.hypot(o[0] - px, o[1] - py) < 40)) out.push([px, py, a]); }
    const el = this.els.edge; while (el.children.length < Math.min(6, out.length)) el.append(document.createElement('i')); [...el.children].forEach((c, i) => { const o = out[i]; c.hidden = !o; if (o) c.style.transform = `translate(${o[0]}px,${o[1]}px) rotate(${o[2]}rad)`; });
  }

  pause(on, quiet) {
    if (this.sim.over) return; this.paused = on; this.acc = 0; const o = this.els.over; if (!on) { o.hidden = true; this.app.sound.play('click', .5); return; } if (quiet && !o.hidden) return; this.app.sound.play('click', .5); const d = this.app.store.d;
    o.hidden = false; o.className = 'over pausebox'; o.innerHTML = `<div class="sheet"><h2>Paused</h2><p>Defend your base. ${this.m.tip}</p><div class="row"><button class="go" data-do="resume">${icon('play')}Resume</button><button data-do="restart">Restart mission</button><button data-do="quit">Leave battle</button></div><div class="row set">${[['music', 'Music'], ['sfx', 'Effects'], ['voice', 'Radio voice']].map(([k, n]) => `<button class="tog ${d[k] ? 'on' : ''}" data-set="${k}">${n}</button>`).join('')}</div></div>`;
  }
  finish(o) {
    const S = this.app.sound; this.disarm(); this.view.selected.clear(); this.showPick(); const was = this.app.store.stars(this.m.id), d = this.app.store.d.difficulty, gain = this.app.store.result(this.m.id, o, d); S.say(o.win ? 'v_win' : 'v_lose', { gap: 0, force: true }); if (!o.win) S.play('boom3', 1);
    setTimeout(() => { if (this.dead) return; const next = this.index + 1 < this.app.missions.length, row = (ok, t) => `<li class="${ok ? 'ok' : ''}">${icon(ok ? 'star' : 'close')}<span>${t}</span></li>`, el = this.els.over; el.hidden = false; el.className = 'over ' + (o.win ? 'won' : 'lost');
      el.innerHTML = o.win ? `<div class="sheet"><h2>${this.index === 7 ? 'The line held' : 'You won'}</h2><ul class="stars">${row(true, 'Base defended')}${row(o.hq >= .75, `Base health ${Math.round(o.hq * 100)}% (needs 75%)`)}${row(o.lost <= o.par, `${o.lost} of yours lost (limit ${o.par})`)}</ul><p class="tally">${clock(o.time)} · ${o.kills} enemies beaten${gain ? ` · <b>${gain} new ${gain > 1 ? 'stars' : 'star'} to spend</b>` : was ? ` · best so far ${Math.max(was, o.stars)} stars` : ''}</p><div class="row">${next ? `<button class="go" data-do="nextm">Next mission</button>` : `<button class="go" data-do="quit">Campaign map</button>`}<button data-do="armory">Upgrades</button><button data-do="restart">Play again</button>${next ? '<button data-do="quit">Map</button>' : ''}</div></div>`
        : `<div class="sheet"><h2>Your base fell</h2><p>You got to attack ${o.wave} of ${this.m.waves.length} and beat ${o.kills} enemies.</p><p class="tip">${this.advice()}</p><div class="row"><button class="go" data-do="restart">Try again</button><button data-do="armory">Upgrades</button><button data-do="quit">Map</button></div></div>`; }, o.win ? 2200 : 3000);
  }
  /** What beat you and what would have stopped it, in one line. */
  advice() {
    const n = {}; for (const e of this.sim.ents) if (e.side === 1) n[typeOf(e.kind)] = (n[typeOf(e.kind)] || 0) + e.def.worth * e.hp / e.max; const top = Object.entries(n).sort((a, b) => b[1] - a[1])[0]?.[0], by = top && beatenBy(top).filter((k) => this.kinds.includes(k));
    return top ? `${cap(MANY[top])} got through. ${by.length ? `${cap(words(by))} beat them.` : 'Add more before each attack.'}` : this.m.tip;
  }

  // ------------------------------------------------------------ time
  resize() { const a = this.app; this.view.resize(a.w, a.h, a.quality.ratio); this.view.place(0); }
  frame(dt) {
    const S = this.sim, v = this.view, run = !this.paused, k = run ? this.speed : 0;
    if (run && !S.over) { this.acc += dt * k * TPS; let n = 0; while (this.acc >= 1 && n < 8) { this.acc--; n++; S.step(); if (S.events.length) for (const e of S.events.splice(0)) { v.handle(e); this.onEvent(e); } if (S.over) break; } if (n >= 8) this.acc = 0; }
    else if (S.events.length) for (const e of S.events.splice(0)) { v.handle(e); this.onEvent(e); }
    if (!this.ptr.size && (Math.abs(this.vel[0]) > .5 || Math.abs(this.vel[1]) > .5)) { v.pan(this.vel[0] * dt, this.vel[1] * dt); const f = Math.exp(-dt * 6); this.vel[0] *= f; this.vel[1] *= f; }
    const gdt = S.over ? dt * .5 : dt * k; v.update(gdt, S.over ? 1 : Math.min(1, this.acc), run);
    this.hudAt -= dt; if (this.hudAt <= 0) { this.hudAt = .1; this.hud(); }
  }
  stop() { this.dead = true; for (const f of this.off || []) f(); clearTimeout(this.hold); clearTimeout(this.sayT); this.app.sound.quiet(); this.el?.remove(); this.view?.dispose(); }
}
