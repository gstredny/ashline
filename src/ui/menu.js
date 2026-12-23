// Title, campaign map, armory, generals, settings.
import { MISSIONS, unlocked } from '../sim/missions.js';
import { UNITS, POWERS, GENERALS, UPGRADES, UPGRADE_MAX, DIFFICULTY, TROOPS, TWIN, BEATS, beatenBy } from '../sim/data.js';
import { fbm } from '../sim/terrain.js';
import { icon } from './icons.js';

const PLACE = [[13, 66], [24, 42], [36, 22], [45, 52], [57, 30], [66, 62], [78, 38], [89, 56]];
const DIFF = { easy: 'They are slower and weaker. Good for kids.', normal: 'A fair fight. Pick what beats theirs.', hard: 'They are faster and stronger. Bring upgrades.' };
const stars = (n, of = 3) => Array.from({ length: of }, (_, i) => icon('star', i < n ? 'full' : 'none')).join('');

export class Menu {
  constructor(app) { this.app = app; this.el = document.getElementById('menu'); this.el.addEventListener('click', (e) => this.click(e)); this.page = 'title'; }
  hide() { this.el.hidden = true; }
  show(p, i) { this.el.hidden = false; this.page = p; const S = this.app.store; if (i !== undefined) this.sel = i; else if (this.sel === undefined) { this.sel = MISSIONS.findIndex((_, k) => S.open(k) && !S.won(k)); if (this.sel < 0) this.sel = 7; } if (i !== undefined && S.won(i) && i < 7 && !S.won(i + 1)) this.sel = i + 1; this.draw(); }
  note(t) { const n = document.createElement('p'); n.className = 'note'; n.textContent = t; this.el.append(n); setTimeout(() => n.remove(), 5000); }
  draw() {
    const S = this.app.store, p = this.page; if (p === 'title') return this.title();
    const tabs = [['map', 'Missions'], ...(S.wins ? [['armory', 'Upgrades']] : []), ...(S.wins > 2 ? [['generals', 'Generals']] : []), ['settings', 'Settings']];
    const body = { map: () => this.map(), armory: () => this.armory(), generals: () => this.generals(), settings: () => this.settings() }[p]();
    this.el.className = 'menu desk ' + p; this.el.innerHTML = `<nav><button class="home" data-go="title" aria-label="Title screen">Ashline</button>${tabs.map(([k, n]) => `<button data-go="${k}" ${k === p ? 'class="on" aria-current="page"' : ''}>${n}${k === 'armory' && S.free > 0 ? `<em>${S.free}</em>` : ''}</button>`).join('')}</nav><main>${body}</main>`;
    if (p === 'map') this.chart();
  }
  title() {
    const S = this.app.store, w = S.wins; this.el.className = 'menu title';
    this.el.innerHTML = `<div class="hero"></div><div class="lead"><h1>Ashline</h1><p>${w >= 8 ? 'The Legion is broken. Hard is still there if you want it.' : w ? `Mission ${w + 1}: ${MISSIONS[w].name}, ${MISSIONS[w].place}.` : 'Two bases. Tap to add troops, and destroy theirs before they destroy yours.'}</p><div class="row"><button class="go" data-go="map">${w ? 'Continue' : 'Start'}</button></div>
<div class="diffs" role="radiogroup" aria-label="Difficulty">${Object.entries(DIFFICULTY).map(([k, d]) => `<button role="radio" aria-checked="${k === S.d.difficulty}" data-diff="${k}" class="${k === S.d.difficulty ? 'on' : ''}">${d.name}</button>`).join('')}</div><small class="dn">${DIFF[S.d.difficulty]}</small><small class="net" id="net"></small></div>`; this.offline();
  }
  /** Tells the player when the game no longer needs a signal. */
  offline() { const n = document.getElementById('net'), o = this.app.offline; if (n) n.textContent = o === 'ready' ? 'Ready to play with no signal.' : o === 'saving' ? 'Saving the game to this phone, so it plays with no signal.' : ''; }
  map() {
    const S = this.app.store, i = this.sel, m = MISSIONS[i], open = S.open(i), b = S.d.best[m.id], kinds = unlocked(i).kinds, pics = (l, foe) => l.map((k) => `<img src="assets/icons/${foe ? TWIN[k] : k}.webp" alt="${UNITS[k].name}" title="${UNITS[k].name}">`).join(''), rule = (t, l, foe) => { l = l.filter((k) => kinds.includes(k)); return l.length ? `<p class="rule">${t} ${pics(l, foe)}</p>` : ''; };
    return `<div class="chart"><canvas id="chart" width="1200" height="760"></canvas><svg viewBox="0 0 100 100" preserveAspectRatio="none"><polyline points="${PLACE.map((p) => p.join(',')).join(' ')}"/></svg>${MISSIONS.map((q, k) => `<button class="pin ${k === i ? 'on' : ''} ${S.open(k) ? '' : 'shut'} ${S.won(k) ? 'won' : ''}" style="left:${PLACE[k][0]}%;top:${PLACE[k][1]}%" data-m="${k}" aria-label="Mission ${k + 1}, ${q.name}"><b>${S.open(k) ? k + 1 : icon('lock')}</b><span>${q.name}</span><i>${S.won(k) ? stars(S.stars(q.id)) : ''}</i></button>`).join('')}</div>
<aside><div class="scroll"><h2>${m.name}</h2><p class="where">${m.place}${b ? ` · won on ${DIFFICULTY[b.diff || 'normal'].name}` : ''}</p><p class="goal">Destroy their base.</p>
${m.adds.map((k) => `<h3>${i ? 'New for both sides' : 'You have'}</h3><div class="chips"><span><img src="assets/icons/${k}.webp" alt=""><b>${UNITS[k].name}</b><small>${UNITS[k].blurb}</small></span></div><div class="rules">${rule('Beats', BEATS[k], true)}${rule('Loses to', beatenBy(k), true)}</div>`).join('')}
${m.adds.length ? '' : `<h3>Both sides have</h3><div class="foes">${pics(TROOPS.filter((k) => kinds.includes(k)))}</div>`}${i === 3 ? '<h3>Also new</h3><p>Your general joins you, with a power you can use again and again.</p>' : ''}<p>${m.brief}</p></div>
<div class="foot"><div class="diffs small">${Object.entries(DIFFICULTY).map(([k, d]) => `<button data-diff="${k}" class="${k === S.d.difficulty ? 'on' : ''}">${d.name}</button>`).join('')}</div><button class="go" data-play="${i}" ${open ? '' : 'disabled'}>${open ? 'Play' : `Win ${MISSIONS[i - 1].name} first`}</button></div></aside>`;
  }
  /** Staff map: contour lines from the same noise the battlefields use. */
  chart() {
    const c = document.getElementById('chart'); if (this.paper) { c.getContext('2d').drawImage(this.paper, 0, 0); return; }
    const g = c.getContext('2d'), w = 1200, h = 760, s = 4, gw = w / s, gh = h / s, d = g.createImageData(gw, gh), f = new Float32Array((gw + 1) * (gh + 1)); for (let y = 0; y <= gh; y++) for (let x = 0; x <= gw; x++) f[y * (gw + 1) + x] = fbm(x * .019 + 3, y * .019 + 8, 5) + x / gw * .12;
    const L = 26, tone = [[196, 193, 168], [186, 187, 158], [174, 175, 143], [178, 166, 133], [168, 148, 116]]; for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) { const v = f[y * (gw + 1) + x], r = f[y * (gw + 1) + x + 1], b = f[(y + 1) * (gw + 1) + x], q = Math.max(0, Math.min(3.99, (v - .28) * 9)), a = tone[q | 0], e = tone[(q | 0) + 1], k = q % 1, sh = 1 + (v - b + v - r) * 3.2, i = (y * gw + x) * 4; for (let j = 0; j < 3; j++) d.data[i + j] = (a[j] + (e[j] - a[j]) * k) * sh; if (v < .335) { d.data[i] = 134; d.data[i + 1] = 158; d.data[i + 2] = 162; } d.data[i + 3] = 255; }
    const t = document.createElement('canvas'); t.width = gw; t.height = gh; t.getContext('2d').putImageData(d, 0, 0); g.imageSmoothingQuality = 'high'; g.drawImage(t, 0, 0, w, h);
    for (let l = 9; l < L; l++) { const lv = l / L; g.beginPath(); g.strokeStyle = l % 4 ? 'rgba(104,82,54,.28)' : 'rgba(104,82,54,.55)'; g.lineWidth = l % 4 ? 1 : 1.6; for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) { const A = f[y * (gw + 1) + x], B = f[y * (gw + 1) + x + 1], C = f[(y + 1) * (gw + 1) + x + 1], D = f[(y + 1) * (gw + 1) + x], P = [], it = (a, b, x0, y0, x1, y1) => { if ((a < lv) !== (b < lv)) { const k = (lv - a) / (b - a); P.push([(x + x0 + (x1 - x0) * k) * s, (y + y0 + (y1 - y0) * k) * s]); } }; it(A, B, 0, 0, 1, 0); it(B, C, 1, 0, 1, 1); it(C, D, 1, 1, 0, 1); it(D, A, 0, 1, 0, 0); for (let i = 0; i + 1 < P.length; i += 2) { g.moveTo(...P[i]); g.lineTo(...P[i + 1]); } } g.stroke(); }
    g.strokeStyle = 'rgba(60,66,52,.2)'; g.lineWidth = 1; for (let x = 0; x < w; x += 100) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); } for (let y = 0; y < h; y += 95) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    this.paper = document.createElement('canvas'); this.paper.width = w; this.paper.height = h; this.paper.getContext('2d').drawImage(c, 0, 0);
  }
  /** Four pictures. A star fills one dot, and that is all there is to know. */
  armory() {
    const S = this.app.store, pic = { hit: 'warden', troop: 'rifle', base: 'command' };
    return `<header><h2>Upgrades</h2><p class="have">${icon('star', 'full')}<b>${S.free}</b></p><button data-act="respec" ${S.spent ? '' : 'disabled'}>Start over</button></header><div class="ups">${Object.entries(UPGRADES).map(([k, n]) => { const l = S.d.up[k] || 0, can = l < UPGRADE_MAX && S.free > 0; return `<button class="up ${can ? 'can' : ''} ${this.bought === k ? 'new' : ''}" data-buy="${k}" ${can ? '' : 'disabled'} aria-label="${n}, ${l} of ${UPGRADE_MAX}"><span class="art">${pic[k] ? `<img src="assets/icons/${pic[k]}.webp" alt="">` : icon('coins')}${k === 'money' ? '' : `<i class="${k}">${icon({ hit: 'burst', troop: 'heart', base: 'shield' }[k])}</i>`}</span><b>${n}</b><span class="dots">${Array.from({ length: UPGRADE_MAX }, (_, i) => `<i class="${i < l ? 'on' : ''}"></i>`).join('')}</span></button>`; }).join('')}</div>${S.free || S.earned >= 24 ? '' : '<p class="earn">Win missions to earn stars.</p>'}`;
  }
  generals() {
    const S = this.app.store; return `<header><h2>Generals</h2><p>One leads each battle. Each brings a perk, and from mission 4 a power of their own.</p></header><div class="gens">${Object.entries(GENERALS).map(([k, q]) => { const open = S.wins >= q.unlock, on = S.d.general === k; return `<button class="gen ${on ? 'on' : ''}" data-gen="${k}" ${open ? '' : 'disabled'}>${this.badge(k)}<b>${q.name}</b><small class="r">${q.role}</small><span>${q.perk}</span><span class="p">${icon(q.power)}<em>${POWERS[q.power].name}.</em> ${POWERS[q.power].blurb}</span><u>${on ? 'In command' : open ? 'Put in command' : `Win ${q.unlock} missions to unlock`}</u></button>`; }).join('')}</div>`;
  }
  badge(k) { const m = { ortega: '<path d="M10 42h28v-6H10zM14 36V22h20v14M20 22v-6h8v6"/>', voss: '<path d="M6 36h36l-5 8H11zM13 36v-8h18v8M31 30h13M18 28v-7h9v7"/>', kane: '<path d="M12 44l8-14M36 44l-8-14M24 32L36 10M18 32h14"/><circle cx="24" cy="34" r="4"/>' }[k]; return `<svg class="badge" viewBox="0 0 48 52" fill="none" stroke="currentColor" stroke-width="2.400" stroke-linejoin="round"><path class="s" d="M24 2l21 7v18c0 12-9 19-21 23C12 46 3 39 3 27V9z"/>${m}</svg>`; }
  settings() {
    const S = this.app.store, d = S.d, t = (k, n, s) => `<button class="opt" data-set="${k}" role="switch" aria-checked="${!!d[k]}"><span><b>${n}</b><small>${s}</small></span><i class="${d[k] ? 'on' : ''}"></i></button>`;
    return `<header><h2>Settings</h2></header><div class="opts scroll">${t('music', 'Music', 'Menu and battle themes')}${t('sfx', 'Effects', 'Guns, engines, explosions')}${t('voice', 'Radio voice', 'Warnings and unit replies')}<div class="opt"><span><b>Picture</b><small>Automatic lowers sharpness only if the phone struggles</small></span><div class="diffs small">${[['auto', 'Automatic'], ['high', 'Sharpest'], ['low', 'Save battery']].map(([k, n]) => `<button data-sharp="${k}" class="${d.sharp === k ? 'on' : ''}">${n}</button>`).join('')}</div></div>
<button class="opt" data-act="wipe"><span><b>${this.sure ? 'Tap again to erase everything' : 'Erase progress'}</b><small>${S.kept ? 'Stars, upgrades and settings on this phone' : 'This browser is not letting the game save'}</small></span></button><p class="cred">Ground, rocks and trees: Poly Haven scans (CC0). Sound effects and music: OpenGameArt (CC0). Radio voice: computer-generated. 3D engine: three.js. Vehicles, soldiers, buildings and explosions were made for this game.</p></div>`;
  }
  click(e) {
    const b = e.target.closest('button'); if (!b || b.disabled) return; const d = b.dataset, S = this.app.store, A = this.app; A.sound.wake(); A.sound.play(d.buy ? 'rank' : 'click', .6); if (d.act !== 'wipe') this.sure = false; const sc = this.el.querySelector('.scroll')?.scrollTop;
    if (d.go) this.page = d.go; else if (d.diff) { S.d.difficulty = d.diff; S.save(); } else if (d.m) this.sel = +d.m; else if (d.play) { A.play(+d.play); return; } else if (d.buy) this.bought = S.buy(d.buy) && d.buy; else if (d.gen) S.general(d.gen); else if (d.set) A.toggle(d.set);
    else if (d.sharp) { S.d.sharp = d.sharp; S.save(); A.quality.high = d.sharp !== 'low'; A.quality.set = A.quality.done = false; A.quality.was = 0; A.fit(); } else if (d.act === 'respec') S.respec(); else if (d.act === 'wipe') { if (!this.sure) this.sure = true; else { const k = { music: S.d.music, sfx: S.d.sfx, voice: S.d.voice, sharp: S.d.sharp, difficulty: S.d.difficulty }; Object.assign(S.d, { best: {}, up: {}, general: 'ortega' }, k); S.save(); this.sure = false; this.sel = 0; } }
    this.draw(); this.bought = null; if (!d.go && !d.m && sc) { const s = this.el.querySelector('.scroll'); if (s) s.scrollTop = sc; }
  }
}
