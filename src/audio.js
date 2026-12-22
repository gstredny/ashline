// Sound: short effects placed left to right, one radio voice at a time, loops that follow what is on screen, music.
import { fetchBytes } from './render/assets.js';

export class Sound {
  constructor(opt) { this.opt = opt; this.buf = {}; this.loops = {}; this.live = 0; this.last = {}; this.voiceEnd = 0; this.said = {}; this.track = null; }
  /** Browsers only allow sound after a touch. */
  wake() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      const c = this.ctx = new AC({ latencyHint: 'interactive' }), g = (v, to) => { const n = c.createGain(); n.gain.value = v; n.connect(to); return n; };
      const lim = c.createDynamicsCompressor(); lim.threshold.value = -14; lim.ratio.value = 6; lim.attack.value = .003; lim.release.value = .18; lim.connect(c.destination);
      this.master = g(1, lim); this.fx = g(.9, this.master); this.vo = g(1.15, this.master); this.mu = g(.0001, this.master); this.apply(); this.decode();
      if (this.want) this.music(this.want);
    }
    if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
  }
  apply() { if (!this.ctx) return; const t = this.ctx.currentTime; this.fx.gain.setTargetAtTime(this.opt.sfx ? .9 : 0, t, .05); this.vo.gain.setTargetAtTime(this.opt.voice ? 1.15 : 0, t, .05); this.mu.gain.setTargetAtTime(this.opt.music ? .7 : 0, t, .3); }
  sleep(on) { if (this.ctx) (on ? this.ctx.suspend() : this.ctx.resume()).catch(() => {}); }
  async decode() {
    if (this.started) return; this.started = true;
    try {
      const [raw, idx] = await Promise.all([fetchBytes('assets/audio/audio.bin'), fetch('assets/audio/audio.json').then((r) => r.json())]);
      for (const [n, [o, l]] of Object.entries(idx)) this.ctx.decodeAudioData(raw.slice(o, o + l)).then((b) => { this.buf[n] = b; }, () => {});
    } catch { this.started = false; }
  }
  play(n, vol = 1, pan = 0, rate = 1, bus = this.fx) {
    const b = this.buf[n]; if (!b || !this.ctx || this.ctx.state !== 'running' || vol < .02) return null;
    const t = this.ctx.currentTime; if (bus === this.fx && (this.live > 26 || t - (this.last[n] || -1) < .035)) return null; this.last[n] = t;
    const s = this.ctx.createBufferSource(), g = this.ctx.createGain(); s.buffer = b; s.playbackRate.value = rate; g.gain.value = Math.min(1.3, vol); s.connect(g);
    if (pan && this.ctx.createStereoPanner) { const p = this.ctx.createStereoPanner(); p.pan.value = pan; g.connect(p); p.connect(bus); } else g.connect(bus);
    this.live++; s.onended = () => { this.live--; g.disconnect(); }; s.start(); return b.duration / rate;
  }
  /** Radio voice. Skips a line if someone is already talking, unless it matters more. */
  say(n, { gap = 6, force = false } = {}) {
    if (!this.ctx || !this.buf[n]) return; const t = this.ctx.currentTime; if (t - (this.said[n] ?? -99) < gap || (!force && t < this.voiceEnd)) return;
    if (force && this.talking) try { this.talking.stop(); } catch { /* already done */ }
    const s = this.talking = this.ctx.createBufferSource(); s.buffer = this.buf[n]; s.connect(this.vo); s.start(); this.said[n] = t; this.voiceEnd = t + s.buffer.duration + .15;
  }
  loop(n, vol) {
    if (!this.ctx || !this.buf[n]) return; let l = this.loops[n]; if (!l) { if (vol < .01) return; const s = this.ctx.createBufferSource(), g = this.ctx.createGain(); s.buffer = this.buf[n]; s.loop = true; g.gain.value = 0; s.connect(g); g.connect(this.fx); s.start(); l = this.loops[n] = { s, g }; }
    l.g.gain.setTargetAtTime(vol, this.ctx.currentTime, .25);
  }
  quiet() { for (const n in this.loops) { const l = this.loops[n]; l.g.gain.setTargetAtTime(0, this.ctx.currentTime, .2); l.s.stop(this.ctx.currentTime + 1); } this.loops = {}; }
  async music(n) {
    this.want = n; if (!this.ctx || this.track?.n === n) return; const old = this.track, c = this.ctx, mine = this.track = { n };   // whoever is still this.track when the file arrives may play
    if (old?.s) { old.g.gain.setTargetAtTime(0, c.currentTime, .6); old.s.stop(c.currentTime + 3); }
    try { const b = await c.decodeAudioData((await fetchBytes(`assets/audio/${n}.mp3`)).slice(0)); if (this.track !== mine) return; const s = c.createBufferSource(), g = c.createGain(); s.buffer = b; s.loop = true; g.gain.value = 0; g.gain.setTargetAtTime(1, c.currentTime, 1); s.connect(g); g.connect(this.mu); s.start(); Object.assign(mine, { s, g }); } catch { if (this.track === mine) this.track = null; }
  }
}
