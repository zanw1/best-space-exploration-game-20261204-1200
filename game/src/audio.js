// Original synthesized sound: every blip is generated with WebAudio, no
// audio files, nothing borrowed. Everything routes through one master gain
// so mute is a single fader, and an ambient pad breathes under the action
// once the expedition launches.

export function createAudio() {
  const audio = {
    ctx: null,
    master: null,
    muted: false,
    thrustNodes: null,
    padNodes: null,
    ensure() {
      if (typeof window === 'undefined') return false;
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return false;
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.muted ? 0 : 0.9;
        this.master.connect(this.ctx.destination);
      }
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return true;
    },
    toggleMute() {
      this.muted = !this.muted;
      if (this.master && this.ctx) {
        this.master.gain.linearRampToValueAtTime(this.muted ? 0 : 0.9, this.ctx.currentTime + 0.08);
      }
      if (this.muted && this.thrustNodes) stopThrustHum(this);
      return this.muted;
    },
    tone(freq, duration, type, gainValue, slideTo, jitter = 0) {
      if (this.muted || !this.ensure()) return;
      const t0 = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type || 'sine';
      const f = jitter ? freq * (1 + (Math.random() * 2 - 1) * jitter) : freq;
      osc.frequency.setValueAtTime(f, t0);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + duration);
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(gainValue || 0.12, t0 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
      osc.connect(gain).connect(this.master);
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
    fanfare() {
      // The upgrade fanfare: the discovery arpeggio, finished an octave up.
      const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
      notes.forEach((freq, i) => {
        window.setTimeout(() => this.tone(freq, 0.5, 'triangle', 0.12), i * 85);
      });
    },
    chime() {
      // Guidance complete: two notes, a nod from the training officer.
      this.tone(783.99, 0.3, 'sine', 0.09);
      window.setTimeout(() => this.tone(1174.66, 0.45, 'sine', 0.09), 110);
    },
    uiMove() {
      this.tone(620, 0.06, 'sine', 0.045);
    },
    uiSelect() {
      this.tone(880, 0.14, 'triangle', 0.09, 1318);
    },
    harvest() {
      this.tone(220, 0.12, 'square', 0.05, 330, 0.05);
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
    flareWarn() {
      this.tone(392, 0.22, 'square', 0.055, 392);
      window.setTimeout(() => this.tone(392, 0.22, 'square', 0.055, 392), 260);
    },
    flareHit() {
      // The flare washing over the hull: a bright sweep that falls away.
      this.tone(1560, 0.7, 'sawtooth', 0.05, 180);
    },
    thud() {
      // A hull bump: low sine thump with a fast pitch drop.
      this.tone(110, 0.16, 'sine', 0.14, 55);
    },
    eventSting() {
      // An incoming transmission: two soft pips, then a held note.
      this.tone(1046.5, 0.1, 'sine', 0.06);
      window.setTimeout(() => this.tone(1046.5, 0.1, 'sine', 0.06), 150);
      window.setTimeout(() => this.tone(698.46, 0.5, 'triangle', 0.07), 320);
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
  source.connect(filter).connect(gain).connect(audio.master);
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

// Ambient pad: two detuned sines and a fifth, breathing through a slow LFO
// into a lowpass — the sound of a big quiet room. Starts on first launch,
// never louder than a whisper, and rides the master gain like everything.
export function startAmbientPad(audio) {
  if (!audio.ensure() || audio.padNodes) return;
  const ctx = audio.ctx;
  const gain = ctx.createGain();
  gain.gain.value = 0.0;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 420;
  const oscs = [110, 164.81, 220.5].map((freq, i) => {
    const osc = ctx.createOscillator();
    osc.type = i === 2 ? 'triangle' : 'sine';
    osc.frequency.value = freq;
    osc.detune.value = i * 4 - 4;
    osc.connect(filter);
    osc.start();
    return osc;
  });
  const lfo = ctx.createOscillator();
  lfo.frequency.value = 0.07;
  const lfoGain = ctx.createGain();
  lfoGain.gain.value = 0.008;
  lfo.connect(lfoGain).connect(gain.gain);
  lfo.start();
  filter.connect(gain).connect(audio.master);
  gain.gain.linearRampToValueAtTime(0.022, ctx.currentTime + 2.5);
  audio.padNodes = { oscs, lfo, gain };
}

export function stopAmbientPad(audio) {
  if (!audio.padNodes) return;
  const { oscs, lfo, gain } = audio.padNodes;
  try {
    gain.gain.linearRampToValueAtTime(0.0, audio.ctx.currentTime + 0.4);
    window.setTimeout(() => {
      for (const osc of oscs) { try { osc.stop(); } catch { /* stopped */ } }
      try { lfo.stop(); } catch { /* stopped */ }
    }, 500);
  } catch { /* audio torn down */ }
  audio.padNodes = null;
}
