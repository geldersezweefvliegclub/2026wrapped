// "Thermiek" - een vrolijk, zelfgemaakt deuntje, live gegenereerd met de Web Audio API.
// Geen audiobestanden en geen auteursrechten: C majeur, I-V-vi-IV, 116 BPM, met een zomerse pluk-arpeggio,
// zachte beat, warme pad en een meezing-melodie die na de intro invalt.

const BPM = 116;
const STAP = 60 / BPM / 4;          // een zestiende noot in seconden
const LOOKAHEAD = 0.12;             // zoveel seconden vooruit inplannen

const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
const N = {C3: 48, D3: 50, E3: 52, F3: 53, G3: 55, A3: 57, B3: 59, C4: 60, D4: 62, E4: 64, F4: 65, G4: 67, A4: 69,
   B4: 71, C5: 72, D5: 74, E5: 76, F5: 77, G5: 79, A5: 81, B5: 83, C6: 84};

// C - G - Am - F, elk akkoord een maat
const AKKOORDEN = [
   {bas: N.C3, tonen: [N.C4, N.E4, N.G4, N.C5]},
   {bas: N.G3 - 12, tonen: [N.B3, N.D4, N.G4, N.B4]},
   {bas: N.A3 - 12, tonen: [N.C4, N.E4, N.A4, N.C5]},
   {bas: N.F3 - 12, tonen: [N.C4, N.F4, N.A4, N.C5]},
];

// melodie in achtsten per akkoord (null = rust), twee varianten: vraag en antwoord
const MELODIE = [
   [[N.E5, null, N.G5, null, N.A5, N.G5, N.E5, null], [N.D5, null, N.G5, null, N.B5, N.A5, N.G5, null],
    [N.C5, null, N.E5, null, N.A5, N.G5, N.E5, N.D5], [N.C5, null, N.F5, null, N.A5, N.G5, N.F5, N.E5]],
   [[N.G5, N.E5, N.G5, N.A5, N.G5, null, N.E5, null], [N.D5, N.G5, N.B5, null, N.A5, N.G5, N.D5, null],
    [N.E5, null, N.A5, N.C6, N.B5, N.A5, N.E5, null], [N.F5, N.A5, N.G5, N.F5, N.E5, null, N.C5, null]],
];

export class Muziek {
   constructor() {
      this.ctx = null;
      this.speelt = false;
      this.gedempt = false;
      this.stap = 0;
   }

   start() {
      if (this.speelt) return;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = this.ctx ?? new AC();
      this.ctx.resume();
      this.bouwMixer();
      this.speelt = true;
      this.stap = 0;
      this.volgende = this.ctx.currentTime + 0.1;
      this.master.gain.setValueAtTime(0, this.ctx.currentTime);
      this.master.gain.linearRampToValueAtTime(this.gedempt ? 0 : 0.55, this.ctx.currentTime + 2.5);
      this.timer = setInterval(() => this.planIn(), 25);
   }

   stop(fade = 1.5) {
      if (!this.speelt) return;
      const t = this.ctx.currentTime;
      this.master.gain.cancelScheduledValues(t);
      this.master.gain.setValueAtTime(this.master.gain.value, t);
      this.master.gain.linearRampToValueAtTime(0, t + fade);
      setTimeout(() => clearInterval(this.timer), fade * 1000);
      this.speelt = false;
   }

   dempen(aan) {
      this.gedempt = aan;
      if (!this.ctx || !this.master) return;
      const t = this.ctx.currentTime;
      this.master.gain.cancelScheduledValues(t);
      this.master.gain.setValueAtTime(this.master.gain.value, t);
      this.master.gain.linearRampToValueAtTime(aan ? 0 : 0.55, t + 0.4);
   }

   bouwMixer() {
      if (this.master) return;
      const c = this.ctx;
      this.master = c.createGain();
      const comp = c.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.ratio.value = 3;
      this.master.connect(comp).connect(c.destination);

      // zachte galm met een zelfgemaakte impulsrespons
      this.galm = c.createConvolver();
      const len = c.sampleRate * 2.2;
      const ir = c.createBuffer(2, len, c.sampleRate);
      for (let ch = 0; ch < 2; ch++) {
         const d = ir.getChannelData(ch);
         for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
      }
      this.galm.buffer = ir;
      const galmGain = c.createGain();
      galmGain.gain.value = 0.25;
      this.galm.connect(galmGain).connect(this.master);

      // ruis voor hihat en clap
      this.ruis = c.createBuffer(1, c.sampleRate, c.sampleRate);
      const r = this.ruis.getChannelData(0);
      for (let i = 0; i < r.length; i++) r[i] = Math.random() * 2 - 1;
   }

   planIn() {
      while (this.volgende < this.ctx.currentTime + LOOKAHEAD) {
         this.speelStap(this.stap, this.volgende);
         this.volgende += STAP;
         this.stap++;
      }
   }

   speelStap(stap, t) {
      const maat = Math.floor(stap / 16);
      const inMaat = stap % 16;
      const akkoord = AKKOORDEN[maat % 4];
      const deel = maat % 32;                  // 32 maten: intro, vol, melodie, break, vol + melodie
      const intro = deel < 4;
      const breakdown = deel >= 20 && deel < 24;
      const melodie = (deel >= 8 && deel < 20) || deel >= 24;

      // pad op de eerste tel van elke maat
      if (inMaat === 0) akkoord.tonen.forEach(n => this.pad(mtof(n), t, STAP * 16));

      // pluk-arpeggio in zestienden
      const arp = [0, 1, 2, 3, 2, 1, 2, 3];
      if (!breakdown || inMaat % 2 === 0) this.pluk(mtof(akkoord.tonen[arp[inMaat % 8]] + 12), t, intro ? 0.06 : 0.08);

      if (!intro && !breakdown) {
         // four-on-the-floor light: kick op 1 en 3, plus een extra kick vlak voor de 3
         if (inMaat === 0 || inMaat === 8 || inMaat === 10) this.kick(t);
         if (inMaat === 4 || inMaat === 12) this.clap(t);
         if (inMaat % 4 === 2) this.hihat(t, 0.12);
         else if (inMaat % 2 === 1) this.hihat(t, 0.04);
         // huppelende bas
         if ([0, 3, 6, 8, 11, 14].includes(inMaat)) this.bas(mtof(akkoord.bas + (inMaat === 14 ? 12 : 0)), t);
      }
      if (breakdown && inMaat === 0) this.bas(mtof(akkoord.bas), t, STAP * 14);

      if (melodie && inMaat % 2 === 0) {
         const variant = Math.floor(maat / 4) % 2;
         const noot = MELODIE[variant][maat % 4][inMaat / 2];
         if (noot) this.bel(mtof(noot), t);
      }
   }

   // ---------- instrumenten ----------
   env(g, t, a, peak, dur) {
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(peak, t + a);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
   }

   pad(f, t, dur) {
      const c = this.ctx;
      const g = c.createGain();
      const lp = c.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1400;
      [-6, 6].forEach(detune => {
         const o = c.createOscillator();
         o.type = 'sawtooth';
         o.frequency.value = f;
         o.detune.value = detune;
         o.connect(lp);
         o.start(t);
         o.stop(t + dur + 0.1);
      });
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.022, t + 0.35);
      g.gain.setValueAtTime(0.022, t + dur - 0.3);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      lp.connect(g);
      g.connect(this.master);
      g.connect(this.galm);
   }

   pluk(f, t, vol) {
      const c = this.ctx;
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = 'triangle';
      o.frequency.value = f;
      this.env(g, t, 0.005, vol, 0.25);
      o.connect(g);
      g.connect(this.master);
      g.connect(this.galm);
      o.start(t);
      o.stop(t + 0.3);
   }

   bel(f, t) {
      const c = this.ctx;
      const g = c.createGain();
      [1, 2.01].forEach((mul, i) => {
         const o = c.createOscillator();
         o.type = 'sine';
         o.frequency.value = f * mul;
         const og = c.createGain();
         og.gain.value = i ? 0.25 : 1;
         o.connect(og).connect(g);
         o.start(t);
         o.stop(t + 0.6);
      });
      this.env(g, t, 0.01, 0.13, 0.5);
      g.connect(this.master);
      g.connect(this.galm);
   }

   bas(f, t, dur = STAP * 2.5) {
      const c = this.ctx;
      const o = c.createOscillator();
      const lp = c.createBiquadFilter();
      const g = c.createGain();
      o.type = 'sawtooth';
      o.frequency.value = f;
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(900, t);
      lp.frequency.exponentialRampToValueAtTime(220, t + dur);
      this.env(g, t, 0.01, 0.16, dur);
      o.connect(lp).connect(g).connect(this.master);
      o.start(t);
      o.stop(t + dur + 0.05);
   }

   kick(t) {
      const c = this.ctx;
      const o = c.createOscillator();
      const g = c.createGain();
      o.frequency.setValueAtTime(140, t);
      o.frequency.exponentialRampToValueAtTime(45, t + 0.12);
      this.env(g, t, 0.003, 0.5, 0.28);
      o.connect(g).connect(this.master);
      o.start(t);
      o.stop(t + 0.3);
   }

   ruisSlag(t, type, freq, vol, dur) {
      const c = this.ctx;
      const s = c.createBufferSource();
      s.buffer = this.ruis;
      const f = c.createBiquadFilter();
      f.type = type;
      f.frequency.value = freq;
      const g = c.createGain();
      this.env(g, t, 0.002, vol, dur);
      s.connect(f).connect(g);
      g.connect(this.master);
      return {s, g};
   }

   hihat(t, vol) {
      const {s} = this.ruisSlag(t, 'highpass', 8000, vol * 0.6, 0.05);
      s.start(t);
      s.stop(t + 0.06);
   }

   clap(t) {
      const {s, g} = this.ruisSlag(t, 'bandpass', 1800, 0.18, 0.18);
      g.connect(this.galm);
      s.start(t);
      s.stop(t + 0.2);
   }
}
