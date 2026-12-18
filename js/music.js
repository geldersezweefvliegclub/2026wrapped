// De muziek van de Wrapped: "Airport" van The Motors (airport-the-motors.mp3, naast index.html).
// Het nummer loopt via de Web Audio API, zodat in- en uitfaden en dempen ook op iPhone werken
// (daar negeert de browser audio.volume).

const BESTAND = 'airport-the-motors.mp3';
const VOLUME = 0.8;

export class Muziek {
   constructor() {
      this.ctx = null;
      this.audio = null;
      this.speelt = false;
      this.gedempt = false;
   }

   // moet vanuit een klik of tik worden aangeroepen, anders mag de browser geen geluid afspelen
   start() {
      if (this.speelt) return;
      if (!this.audio) {
         this.audio = new Audio(BESTAND);
         this.audio.loop = true;
         this.audio.preload = 'auto';
      }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC && !this.ctx) {
         this.ctx = new AC();
         this.gain = this.ctx.createGain();
         this.ctx.createMediaElementSource(this.audio).connect(this.gain);
         this.gain.connect(this.ctx.destination);
      }
      clearTimeout(this.pauzeTimer);
      this.ctx?.resume();
      this.audio.currentTime = 0;
      this.speelt = true;
      this.fade(this.gedempt ? 0 : VOLUME, 2.5, 0);
      this.audio.play().catch(e => console.info('Wrapped: muziek kan niet starten', e.message));
   }

   stop(fade = 1.5) {
      if (!this.speelt) return;
      this.speelt = false;
      this.fade(0, fade);
      this.pauzeTimer = setTimeout(() => this.audio.pause(), fade * 1000);
   }

   dempen(aan) {
      this.gedempt = aan;
      if (this.speelt) this.fade(aan ? 0 : VOLUME, 0.4);
   }

   // volume geleidelijk naar doel; zonder Web Audio alleen aan of uit
   fade(doel, duur, van) {
      if (!this.ctx) {
         if (this.audio) this.audio.muted = doel === 0;
         return;
      }
      const g = this.gain.gain, t = this.ctx.currentTime;
      g.cancelScheduledValues(t);
      g.setValueAtTime(van ?? g.value, t);
      g.linearRampToValueAtTime(doel, t + duur);
   }
}
