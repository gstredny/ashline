// One battle on screen: the cards you tap, the two bases, and messages. Everything on the field happens by itself.
import { Sim } from '../sim/sim.js';
import { UNITS, POWERS, TPS, TROOPS, BEATS, TWIN, CAP, FAST, typeOf, beatenBy } from '../sim/data.js';
import { unlocked } from '../sim/missions.js';
import { View } from '../render/view.js';
import { icon } from './icons.js';

const $ = (s, r = document) => r.querySelector(s), clock = (t) => `${t / 60 | 0}:${String(t % 60 | 0).padStart(2, '0')}`, cap = (t) => t[0].toUpperCase() + t.slice(1);
const MANY = { rifle: 'soldiers', warden: 'tanks', rocket: 'rocket teams', heli: 'helicopters', lynx: 'anti-air', truck: 'rocket trucks', heavy: 'heavy tanks' }, img = (k, alt = '') => `<img src="assets/icons/${k}.webp" alt="${alt}" draggable="false">`, words = (l) => l.map((k) => MANY[k]).join(' or ');

export class Battle {
  constructor(app, mission, index) { this.app = app; this.m = mission; this.index = index; this.speed = 1; this.paused = false; this.acc = 0; this.ptr = new Map(); this.dead = false; this.hudAt = 0; this.met = new Set(); }

  async start(groundPack) {
    const { app, m } = this, s = app.store.d, u = unlocked(this.index), powers = u.powers ? [app.generalPower()] : []; this.kinds = u.kinds;
    this.sim = new Sim(m, { difficulty: s.difficulty, upgrades: s.up, general: s.general, powers, kinds: u.kinds, seed: (Math.random() * 1e9) | 0 });
    this.view = await View.create(app.renderer, app.lib, groundPack, this.sim, m.theme, (n, v, p, r) => app.sound.play(n, v, p, r), { high: app.quality.high });
    this.build(u.kinds, powers); this.resize(); this.sim.events.length = 0; this.view.update(0, 1); this.bind(); this.hud(); app.sound.music('battle');
  }

  // ------------------------------------------------------------ controls on screen
  build(kinds, powers) {
    const el = this.el = document.createElement('div'), first = this.m.adds[0] || 'warden'; el.className = 'hud';
    const card = (k) => { const l = BEATS[k].filter((t) => kinds.includes(t)); return `<button class="card" data-kind="${k}" aria-label="${UNITS[k].name}, $${this.sim.cost(k)}${l.length ? `, beats ${words(l)}` : ''}"><span class="pic">${img(k)}</span><b>${UNITS[k].name}</b><span class="beats">${l.length ? `<small>Beats</small>${l.map((t) => img(TWIN[t])).join('')}` : ''}</span><span class="cost">$${this.sim.cost(k)}</span><em>Good now</em><i class="fill"></i></button>`; };
    el.innerHTML = `
<div class="vs"><div class="side us"><span>Your base</span><i><u></u></i></div><div class="side them"><span>Enemy base</span><i><u></u></i></div></div>
<div class="next" id="next"><small>Next</small><span></span><i class="fill"></i></div>
<div class="sys">${this.index ? '<button data-do="speed" id="spd" aria-label="Game speed">1×</button>' : ''}<button data-do="pause" aria-label="Pause">${icon('pause')}</button></div>
<div class="tag us" id="tagus">Protect this<i></i></div><div class="tag them" id="tagthem">Destroy this<i></i></div>
<div class="panel"><div class="purse"><b id="money"></b><small id="cap"></small></div><div class="cards${kinds.length > 5 ? ' many' : ''}">${TROOPS.filter((k) => kinds.includes(k)).map(card).join('')}${powers.map((k) => `<button class="card pow" data-power="${k}" aria-label="${POWERS[k].name}"><span class="pic">${icon(k)}</span><b>${POWERS[k].name}</b><span class="beats"><small></small></span><i class="fill"></i></button>`).join('')}</div></div>
<div class="say" id="say" role="status"></div><div class="over" id="over" hidden></div>`;
    this.app.root.append(el); this.els = Object.fromEntries(['money', 'cap', 'next', 'spd', 'say', 'over', 'tagus', 'tagthem'].map((i) => [i, $('#' + i, el)])); this.els.us = $('.us u', el); this.els.them = $('.them u', el);
    this.cards = [...el.querySelectorAll('[data-kind]')]; this.pows = [...el.querySelectorAll('[data-power]')]; $(`[data-kind=${first}]`, el).classList.add('tapme');
  }

  // ------------------------------------------------------------ fingers. The whole field fits the screen; two fingers look closer.
  bind() {
    const c = this.app.canvas, on = (t, e, f, o) => { t.addEventListener(e, f, o); (this.off ||= []).push(() => t.removeEventListener(e, f, o)); };
    on(c, 'pointerdown', (e) => { this.app.sound.wake(); this.ptr.set(e.pointerId, this.app.point(e)); this.pinch = 0; }); on(window, 'pointermove', (e) => this.move(e)); for (const n of ['pointerup', 'pointercancel']) on(window, n, (e) => { this.ptr.delete(e.pointerId); this.pinch = 0; });
    on(c, 'wheel', (e) => { e.preventDefault(); const p = this.app.point(e); this.view.zoom(e.deltaY > 0 ? 1.1 : .91, p.x, p.y); }, { passive: false }); on(c, 'contextmenu', (e) => e.preventDefault());
    on(this.el, 'click', (e) => this.click(e)); on(window, 'keydown', (e) => this.key(e));
  }
  move(e) {
    const q = this.ptr.get(e.pointerId); if (!q) return; const v = this.view, mid = () => { const l = [...this.ptr.values()]; return [l.reduce((n, p) => n + p.x, 0) / l.length, l.reduce((n, p) => n + p.y, 0) / l.length]; }, was = v.groundAt(...mid());
    Object.assign(q, this.app.point(e)); const [x, y] = mid(), now = v.groundAt(x, y); if (was && now) v.pan(was.x - now.x, was.z - now.z);
    if (this.ptr.size === 2) { const [a, b] = [...this.ptr.values()], n = Math.hypot(a.x - b.x, a.y - b.y); if (this.pinch > 20 && n > 20) v.zoom(this.pinch / n, x, y); this.pinch = n; }
  }
  /** One tap, one troop: it rolls out of the base and goes to work. */
  add(kind) {
    const S = this.app.sound, r = this.sim.cmd({ t: 'train', kind }); if (r.ok) { S.play('place', .8); this.hud(); return; }
    if (r.why === 'full') { this.fullAt = performance.now(); this.hud(); } this.refuse(r.why === 'full' ? this.els.cap : this.els.money); if (r.why === 'money') S.say('v_funds', { gap: 20 });
  }
  power(key, el) { const r = this.sim.cmd({ t: 'power', key }); if (r.ok) this.app.sound.say('v_' + key, { gap: 2, force: true }); else this.refuse(el); this.hud(); }
  /** No message: whatever is in the way shakes. */
  refuse(el) { this.app.sound.play('deny', .7); el.classList.remove('no'); void el.offsetWidth; el.classList.add('no'); }
  click(e) {
    const b = e.target.closest('button'); if (!b) return; const A = this.app, d = b.dataset; A.sound.wake(); if (d.kind || d.power) { if (!this.sim.over && !this.paused) d.kind ? this.add(d.kind) : this.power(d.power, b); return; }
    switch (d.do) {
      case 'pause': this.pause(true); break; case 'resume': this.pause(false); break;
      case 'speed': this.speed = this.speed % 3 + 1; b.textContent = this.speed + '×'; b.classList.toggle('on', this.speed > 1); A.sound.play('click', .5); break;
      case 'restart': A.play(this.index); break; case 'quit': A.menu(this.index); break; case 'nextm': A.play(this.index + 1); break; case 'armory': A.menu(this.index, 'armory'); break;
      default: if (d.set) { A.toggle(d.set); b.classList.toggle('on', A.store.d[d.set]); }
    }
  }
  key(e) { if (e.repeat || this.sim.over) return; const k = e.key.toLowerCase(); if (k === ' ' || k === 'escape') { e.preventDefault(); this.pause(!this.paused); } else if (/^[1-8]$/.test(k)) (this.cards[k - 1] || this.pows[0])?.click(); else if (k === 'f') this.els.spd?.click(); }

  // ------------------------------------------------------------ telling the player things
  tell(t, c = '', d = 3) { const s = this.els.say; s.textContent = t; s.className = 'say on ' + c; clearTimeout(this.sayT); this.sayT = setTimeout(() => { s.className = 'say'; }, d * 1000); }
  onEvent(e) {
    const S = this.app.sound;
    if (e.type === 'hqhit') { this.hqAt = this.sim.t; S.say('v_hq', { gap: 15, force: true }); }
    if (e.type === 'arrive' && e.side === 0) { const d = UNITS[e.kind]; if (Math.random() < .5) S.say((d.veh || d.fly ? 'a_tank' : 'a_inf') + (1 + (Math.random() * 3 | 0)), { gap: 5 }); }
    if (e.type === 'arrive' && e.side === 1 && !this.met.has(e.kind)) { this.met.add(e.kind); const d = UNITS[e.kind]; if (d.fly) S.say('v_air', { gap: 4 }); else if (d.armor === 'heavy' && this.met.size > 1) S.say('v_armor', { gap: 4 }); }
    if (e.type === 'rank') S.play('rank', .7);
    if (e.type === 'overtime') { S.play('horn', .55); this.tell('Both bases are burning', 'bad', 3); }
    if (e.type === 'over') this.finish(e);
  }
  /** While learning, and always on Easy, the cards that beat what the enemy has light up. */
  goodNow() {
    if (this.index === 0 || (this.index > 3 && this.app.store.d.difficulty !== 'easy')) return []; const S = this.sim, n = { [S.next]: UNITS[S.next].cost * .7 }; for (const e of S.ents) if (e.side === 1 && !e.def.base) n[typeOf(e.kind)] = (n[typeOf(e.kind)] || 0) + e.def.worth * e.hp / e.max;
    const top = Object.entries(n).sort((a, b) => b[1] - a[1])[0][0], good = beatenBy(top).filter((k) => this.kinds.includes(k)); return good.length ? good : [top];
  }
  hud() {
    const S = this.sim, E = this.els, set = (el, t) => { if (el.textContent !== t) el.textContent = t; }, used = S.used(0);
    set(E.money, `$${Math.floor(S.money)}`); set(E.cap, used >= CAP || performance.now() - (this.fullAt ?? -1e9) < 2200 ? 'Army full' : '');
    for (const [el, b] of [[E.us, S.hq], [E.them, S.den]]) { const f = Math.max(0, b.hp / b.max); el.style.width = f * 100 + '%'; el.closest('.side').classList.toggle('hit', S.t - b.hurt < .35); }
    if (S.next !== this.nextWas) { this.nextWas = S.next; E.next.children[1].innerHTML = img(TWIN[S.next], UNITS[S.next].name); } E.next.lastElementChild.style.width = Math.min(1, S.foe.money / UNITS[S.next].cost) * 100 + '%';
    if (S.begun !== this.begunWas) { this.begunWas = S.begun; E.tagus.hidden = E.tagthem.hidden = S.begun; E.next.hidden = !S.begun; if (S.begun) for (const c of this.cards) c.classList.remove('tapme'); }
    if (!S.begun) for (const [el, b] of [[E.tagus, S.hq], [E.tagthem, S.den]]) { const [x, y] = this.view.screen(b.x, this.view.y(b.x, b.z) + 9, b.z); el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`; }
    const q = {}, good = this.goodNow(); S.queue.forEach((x, i) => { q[x.kind] ||= { n: 0, p: i ? 0 : 1 - x.left / x.time }; q[x.kind].n++; });
    for (const c of this.cards) { const k = c.dataset.kind, j = q[k]; c.classList.toggle('poor', S.money < S.cost(k) || used + UNITS[k].cap > CAP); c.classList.toggle('broke', S.money < S.cost(k)); c.classList.toggle('good', good.includes(k)); c.lastElementChild.style.width = j ? j.p * 100 + '%' : '0'; if (j) c.dataset.n = '+' + j.n; else delete c.dataset.n; }
    for (const c of this.pows) { const p = S.powers.find((x) => x.key === c.dataset.power), w = S.wait(p), r = w <= 0; if (r && c.classList.contains('poor')) this.app.sound.play('click', .4, 0, 1.6); c.classList.toggle('poor', !r); c.classList.toggle('good', r); set($('small', c), r ? 'Ready' : `${Math.ceil(w)} s`); c.lastElementChild.style.width = r ? '0' : (1 - Math.min(1, w / p.cool)) * 100 + '%'; }
    const live = !this.paused && !S.over, some = (f, most) => Math.min(1, S.ents.filter(f).length / most), L = (n, v) => this.app.sound.loop(n, live ? v : 0);
    L('heli', some((e) => e.def.fly, 3) * .3); L('engine', some((e) => e.def.veh && e.v > .5, 5) * .2); L('wind', .1); L('fire', Math.max(this.view.burn ? .12 : 0, this.view.fireZone?.some((x) => x.t > .5) ? .4 : 0));
  }

  pause(on, quiet) {
    if (this.sim.over) return; this.paused = on; this.acc = 0; const o = this.els.over; if (!on) { o.hidden = true; this.app.sound.play('click', .5); return; } if (quiet && !o.hidden) return; this.app.sound.play('click', .5); const d = this.app.store.d;
    o.hidden = false; o.className = 'over pausebox'; o.innerHTML = `<div class="sheet"><h2>Paused</h2><p>${this.m.tip}</p><div class="row"><button class="go" data-do="resume">${icon('play')}Resume</button><button data-do="restart">Restart mission</button><button data-do="quit">Leave battle</button></div><div class="row set">${[['music', 'Music'], ['sfx', 'Effects'], ['voice', 'Radio voice']].map(([k, n]) => `<button class="tog ${d[k] ? 'on' : ''}" data-set="${k}">${n}</button>`).join('')}</div></div>`;
  }
  finish(o) {
    const S = this.app.sound, d = this.app.store.d.difficulty, gain = this.app.store.result(this.m.id, o, d); S.say(o.win ? 'v_win' : 'v_lose', { gap: 0, force: true }); S.play('boom3', 1); const advice = this.advice();
    setTimeout(() => { if (this.dead) return; const next = this.index + 1 < this.app.missions.length, row = (ok, t) => `<li class="${ok ? 'ok' : ''}">${icon('star')}<span>${t}</span></li>`, el = this.els.over; el.hidden = false; el.className = 'over ' + (o.win ? 'won' : 'lost');
      el.innerHTML = o.win ? `<div class="sheet"><h2>${next ? 'You won' : 'The line held'}</h2><ul class="stars">${row(true, 'Their base is gone')}${row(o.hq >= .75, 'Yours is in good shape')}${row(o.time <= FAST, `Quick win: ${clock(o.time)} (under ${clock(FAST)})`)}</ul><div class="row">${next ? '<button class="go" data-do="nextm">Next mission</button>' : '<button class="go" data-do="quit">Map</button>'}<button data-do="armory">Upgrades${gain ? `<em>${icon('star', 'full')}${gain}</em>` : ''}</button><button data-do="restart">Play again</button>${next ? '<button data-do="quit">Map</button>' : ''}</div></div>`
        : `<div class="sheet"><h2>Your base fell</h2><p class="tip">${advice}</p><div class="row"><button class="go" data-do="restart">Try again</button><button data-do="armory">Upgrades</button><button data-do="quit">Map</button></div></div>`; }, 2600);
  }
  /** What beat you and what would have stopped it, in pictures and one line. */
  advice() {
    const hq = this.sim.hq; if (hq.burnt > hq.max / 2) return 'It took too long and your base burned down. Attack faster.';
    const n = {}; for (const e of this.sim.ents) if (e.side === 1 && !e.def.base) n[typeOf(e.kind)] = (n[typeOf(e.kind)] || 0) + e.def.worth * e.hp / e.max; const top = Object.entries(n).sort((a, b) => b[1] - a[1])[0]?.[0], by = top ? beatenBy(top).filter((k) => this.kinds.includes(k)) : [];
    return by.length ? `Their ${MANY[top]} got through. ${cap(words(by))} beat them.<span class="how">${by.map((k) => img(k)).join('')}<b>beat${by.length > 1 ? '' : 's'}</b>${img(TWIN[top])}</span>` : top && top !== 'rifle' ? `Their ${MANY[top]} got through. Send ${MANY[top]} of your own.` : 'Spend your money faster: more troops, sooner.';
  }

  // ------------------------------------------------------------ time
  resize() { const a = this.app; this.view.resize(a.w, a.h, a.quality.ratio); this.view.place(0); }
  frame(dt) {
    const S = this.sim, v = this.view, run = !this.paused, k = run ? this.speed : 0;
    if (run && !S.over) { this.acc += dt * k * TPS; let n = 0; while (this.acc >= 1 && n < 8 && !S.over) { this.acc--; n++; S.step(); for (const e of S.events.splice(0)) { v.handle(e); this.onEvent(e); } } if (n >= 8) this.acc = 0; }
    for (const e of S.events.splice(0)) { v.handle(e); this.onEvent(e); }
    const gdt = S.over ? dt * .5 : dt * k; v.update(gdt, S.over ? 1 : Math.min(1, this.acc), run);
    this.hudAt -= dt; if (this.hudAt <= 0) { this.hudAt = .1; this.hud(); }
  }
  stop() { this.dead = true; for (const f of this.off || []) f(); clearTimeout(this.sayT); this.app.sound.quiet(); this.el?.remove(); this.view?.dispose(); }
}
