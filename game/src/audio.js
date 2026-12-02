// Tiny synthesized sound bank: every blip is made with WebAudio oscillators,
// so the game ships no audio files at all.
export class SoundBank {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  unlock() {
    if (!this.ctx) {
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        this.ctx = new AC();
      } catch {
        this.ctx = null;
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  tone(freq, dur, type, vol, slideTo) {
    if (this.muted || !this.ctx) return;
    const t0 = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  // Catch pitch climbs with the combo, so a hot streak sounds hot.
  catchEmber(combo) {
    const step = Math.min(combo, 24);
    this.tone(520 + step * 22, 0.12, 'sine', 0.16, 780 + step * 22);
  }

  catchFrost() {
    this.tone(880, 0.16, 'triangle', 0.16, 1320);
    this.tone(1320, 0.1, 'sine', 0.08, 1760);
  }

  nearMiss() {
    this.tone(300, 0.09, 'square', 0.05, 520);
  }

  miss() {
    this.tone(220, 0.28, 'sawtooth', 0.12, 70);
  }

  bomb() {
    this.tone(160, 0.4, 'sawtooth', 0.18, 40);
    this.tone(90, 0.35, 'square', 0.1, 30);
  }

  waveClear() {
    [523, 659, 784, 1047].forEach((f, i) => {
      setTimeout(() => this.tone(f, 0.16, 'triangle', 0.14), i * 70);
    });
  }

  gameOver() {
    [392, 330, 262, 196].forEach((f, i) => {
      setTimeout(() => this.tone(f, 0.3, 'triangle', 0.14), i * 140);
    });
  }

  click() {
    this.tone(660, 0.06, 'sine', 0.1);
  }
}
