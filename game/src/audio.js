// Original synthesized sound: every blip is generated with WebAudio, no
// audio files, nothing borrowed. Sound starts on the first user gesture.

export function createAudio() {
  const audio = {
    ctx: null,
    muted: false,
    thrustNodes: null,
    ensure() {
      if (typeof window === 'undefined') return false;
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return false;
        this.ctx = new AC();
      }
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return true;
    },
    toggleMute() {
      this.muted = !this.muted;
      if (this.muted && this.thrustNodes) stopThrustHum(this);
      return this.muted;
    },
    tone(freq, duration, type, gainValue, slideTo) {
      if (this.muted || !this.ensure()) return;
      const t0 = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freq, t0);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + duration);
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(gainValue || 0.12, t0 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
      osc.connect(gain).connect(this.ctx.destination);
      osc.start(t0);
      osc.stop(t0 + duration + 0.05);
    },
    ping() {
      this.tone(880, 0.5, 'sine', 0.1, 440);
      this.tone(1320, 0.35, 'sine', 0.05, 660);
    },
    discovery() {
      // A small rising arpeggio: the sound of a find landing.
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((freq, i) => {
        window.setTimeout(() => this.tone(freq, 0.4, 'triangle', 0.11), i * 90);
      });
    },
    harvest() {
      this.tone(220, 0.12, 'square', 0.05, 330);
    },
    dock() {
      this.tone(180, 0.25, 'sine', 0.12, 120);
      window.setTimeout(() => this.tone(240, 0.2, 'sine', 0.1), 120);
    },
    undock() {
      this.tone(300, 0.2, 'sine', 0.08, 420);
    },
    denied() {
      this.tone(140, 0.18, 'sawtooth', 0.07, 110);
    },
    alarm() {
      this.tone(520, 0.3, 'square', 0.06, 380);
    },
  };
  return audio;
}

// Thrust hum: a looped, filtered noise bed that follows the engine.
export function startThrustHum(audio) {
  if (audio.muted || !audio.ensure() || audio.thrustNodes) return;
  const ctx = audio.ctx;
  const length = ctx.sampleRate * 1;
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 320;
  const gain = ctx.createGain();
  gain.gain.value = 0.0;
  source.connect(filter).connect(gain).connect(ctx.destination);
  source.start();
  audio.thrustNodes = { source, gain };
  gain.gain.linearRampToValueAtTime(0.05, ctx.currentTime + 0.15);
}

export function stopThrustHum(audio) {
  if (!audio.thrustNodes) return;
  const { source, gain } = audio.thrustNodes;
  try {
    gain.gain.linearRampToValueAtTime(0.0, audio.ctx.currentTime + 0.1);
    window.setTimeout(() => {
      try { source.stop(); } catch { /* already stopped */ }
    }, 150);
  } catch { /* audio torn down */ }
  audio.thrustNodes = null;
}
