// Retro 8-bit/16-bit Web Audio Synthesizer (zero external audio files needed)
class RetroAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  ensure() {
    if (this.muted) return null;
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
    }
    if (this.ctx.state === "suspended") this.ctx.resume().catch(() => {});
    return this.ctx;
  }

  tone(freq, dur = 0.08, type = "square", gain = 0.06, slideTo = null) {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(40, slideTo), now + dur);
    g.gain.setValueAtTime(gain, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + dur);
  }

  click() { this.tone(520, 0.05, "square", 0.04, 680); }
  hit(crit = false) {
    if (crit) {
      this.tone(240, 0.12, "sawtooth", 0.08, 70);
      setTimeout(() => this.tone(720, 0.08, "square", 0.04, 380), 20);
    } else {
      this.tone(180 + Math.random() * 50, 0.06, "triangle", 0.045, 70);
    }
  }
  heal() {
    [523, 659, 784].forEach((f, i) => setTimeout(() => this.tone(f, 0.1, "sine", 0.05), i * 55));
  }
  ult() {
    [330, 440, 587, 880].forEach((f, i) => setTimeout(() => this.tone(f, 0.18, "sawtooth", 0.06, f * 1.15), i * 55));
  }
  victory() {
    [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => this.tone(f, 0.14, "square", 0.055), i * 85));
  }
  levelUp() {
    [440, 554, 659, 880].forEach((f, i) => setTimeout(() => this.tone(f, 0.1, "triangle", 0.065), i * 55));
  }
  summon(high = false) {
    const notes = high ? [392, 523, 659, 784, 1046, 1318] : [330, 440, 523];
    notes.forEach((f, i) => setTimeout(() => this.tone(f, 0.13, high ? "square" : "triangle", 0.055), i * 65));
  }
}

export const audio = new RetroAudio();
