// Sound in two layers. The top layer is real recorded audio — CC0
// samples from Kenney and OpenGameArt (credited in
// assets/audio/LICENSES.md) — fetched and decoded once, then played from
// memory. Underneath sits the original synthesized layer: every cue
// tries its sample first and falls back to synthesis, so the game sounds
// right before the samples arrive, and still sounds right if they never
// do. Everything routes through one master gain, so mute is a single
// fader, and an ambient bed — the recorded music loop over a whisper of
// synth pad — breathes under the action once the expedition launches.

const SAMPLE_FILES = {
  music: 'music-loop.ogg',
  scan: 'scan.ogg',
  discovery: 'discovery.ogg',
  chime: 'chime.ogg',
  sting: 'sting.ogg',
  fanfare: 'fanfare.ogg',
  uiMove: 'ui-move.ogg',
  uiSelect: 'ui-select.ogg',
  harvest: 'harvest.ogg',
  dock: 'dock.ogg',
  undock: 'undock.ogg',
  denied: 'denied.ogg',
  flareWarn: 'flare-warn.ogg',
  flareHit: 'flare-hit.ogg',
  thud: 'thud.ogg',
};

function sampleUrl(name) {
  return new URL(`../assets/audio/${SAMPLE_FILES[name]}`, import.meta.url).href;
}

export function createAudio() {
  const audio = {
    ctx: null,
    master: null,
    muted: false,
    thrustNodes: null,
    padNodes: null,
    musicNodes: null,
    buffers: {},
    loadingSamples: false,
    wantAmbience: false,
    ensure() {
      if (typeof window === 'undefined') return false;
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return false;
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.muted ? 0 : 0.9;
        this.master.connect(this.ctx.destination);
        this.loadSamples();
      }
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return true;
    },
    // Fetch and decode every sample once. Failures are silent by design:
    // a missing sample just means its cue keeps the synthesized voice.
    loadSamples() {
      if (this.loadingSamples || !this.ctx) return;
      this.loadingSamples = true;
      for (const name of Object.keys(SAMPLE_FILES)) {
        fetch(sampleUrl(name))
          .then((res) => (res.ok ? res.arrayBuffer() : Promise.reject(new Error('fetch failed'))))
          .then((bytes) => this.ctx.decodeAudioData(bytes))
          .then((buffer) => {
            this.buffers[name] = buffer;
            if (name === 'music' && this.wantAmbience) startMusic(this);
          })
          .catch(() => { /* the synth layer covers this cue */ });
      }
    },
    // Play a decoded sample through the master fader. Returns false when
    // the sample is not in memory yet, so the caller can fall back.
    playSample(name, { gain = 0.5, rate = 1, jitter = 0 } = {}) {
      if (this.muted || !this.ensure()) return false;
      const buffer = this.buffers[name];
      if (!buffer) return false;
      const source = this.ctx.createBufferSource();
      source.buffer = buffer;
      source.playbackRate.value = jitter ? rate * (1 + (Math.random() * 2 - 1) * jitter) : rate;
      const node = this.ctx.createGain();
      node.gain.value = gain;
      source.connect(node).connect(this.master);
      source.start();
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
      if (this.playSample('scan', { gain: 0.5 })) return;
      this.tone(880, 0.5, 'sine', 0.1, 440);
      this.tone(1320, 0.35, 'sine', 0.05, 660);
    },
    discovery() {
      if (this.playSample('discovery', { gain: 0.55 })) return;
      // A small rising arpeggio: the sound of a find landing.
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((freq, i) => {
        window.setTimeout(() => this.tone(freq, 0.4, 'triangle', 0.11), i * 90);
      });
    },
    fanfare() {
      if (this.playSample('fanfare', { gain: 0.6 })) return;
      // The upgrade fanfare: the discovery arpeggio, finished an octave up.
      const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
      notes.forEach((freq, i) => {
        window.setTimeout(() => this.tone(freq, 0.5, 'triangle', 0.12), i * 85);
      });
    },
    chime() {
      if (this.playSample('chime', { gain: 0.5 })) return;
      // Guidance complete: two notes, a nod from the training officer.
      this.tone(783.99, 0.3, 'sine', 0.09);
      window.setTimeout(() => this.tone(1174.66, 0.45, 'sine', 0.09), 110);
    },
    uiMove() {
      if (this.playSample('uiMove', { gain: 0.3 })) return;
      this.tone(620, 0.06, 'sine', 0.045);
    },
    uiSelect() {
      if (this.playSample('uiSelect', { gain: 0.5 })) return;
      this.tone(880, 0.14, 'triangle', 0.09, 1318);
    },
    harvest() {
      if (this.playSample('harvest', { gain: 0.4, jitter: 0.06 })) return;
      this.tone(220, 0.12, 'square', 0.05, 330, 0.05);
    },
    dock() {
      if (this.playSample('dock', { gain: 0.6 })) return;
      this.tone(180, 0.25, 'sine', 0.12, 120);
      window.setTimeout(() => this.tone(240, 0.2, 'sine', 0.1), 120);
    },
    undock() {
      if (this.playSample('undock', { gain: 0.5 })) return;
      this.tone(300, 0.2, 'sine', 0.08, 420);
    },
    denied() {
      if (this.playSample('denied', { gain: 0.5 })) return;
      this.tone(140, 0.18, 'sawtooth', 0.07, 110);
    },
    alarm() {
      this.tone(520, 0.3, 'square', 0.06, 380);
    },
    flareWarn() {
      if (this.playSample('flareWarn', { gain: 0.5 })) return;
      this.tone(392, 0.22, 'square', 0.055, 392);
      window.setTimeout(() => this.tone(392, 0.22, 'square', 0.055, 392), 260);
    },
    flareHit() {
      if (this.playSample('flareHit', { gain: 0.7 })) return;
      // The flare washing over the hull: a bright sweep that falls away.
      this.tone(1560, 0.7, 'sawtooth', 0.05, 180);
    },
    thud() {
      if (this.playSample('thud', { gain: 0.6, jitter: 0.05 })) return;
      // A hull bump: low sine thump with a fast pitch drop.
      this.tone(110, 0.16, 'sine', 0.14, 55);
    },
    eventSting() {
      if (this.playSample('sting', { gain: 0.5 })) return;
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

// The recorded ambience: "Alien World" by Tsorthan Grove (CC0), a
// seamless 38-second loop, played from its decoded buffer under
// everything else. Starts as soon as the buffer lands if an expedition
// is already asking for ambience.
export function startMusic(audio) {
  if (!audio.ctx || audio.musicNodes || !audio.buffers.music) return;
  const ctx = audio.ctx;
  const source = ctx.createBufferSource();
  source.buffer = audio.buffers.music;
  source.loop = true;
  const gain = ctx.createGain();
  gain.gain.value = 0.0;
  source.connect(gain).connect(audio.master);
  source.start();
  audio.musicNodes = { source, gain };
  gain.gain.linearRampToValueAtTime(0.14, ctx.currentTime + 3);
  // The synth pad steps back to a whisper under the recording.
  if (audio.padNodes) {
    audio.padNodes.gain.gain.linearRampToValueAtTime(0.009, ctx.currentTime + 3);
  }
}

export function stopMusic(audio) {
  if (!audio.musicNodes) return;
  const { source, gain } = audio.musicNodes;
  try {
    gain.gain.linearRampToValueAtTime(0.0, audio.ctx.currentTime + 0.5);
    window.setTimeout(() => {
      try { source.stop(); } catch { /* already stopped */ }
    }, 600);
  } catch { /* audio torn down */ }
  audio.musicNodes = null;
}

// Ambient pad: two detuned sines and a fifth, breathing through a slow LFO
// into a lowpass — the sound of a big quiet room. Starts on first launch,
// never louder than a whisper, and rides the master gain like everything.
// It is also the ambience of last resort: if the recorded loop has not
// decoded yet (or never does), the pad carries the quiet alone.
export function startAmbientPad(audio) {
  audio.wantAmbience = true;
  if (!audio.ensure()) return;
  startMusic(audio);
  if (audio.padNodes) return;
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
  gain.gain.linearRampToValueAtTime(audio.musicNodes ? 0.009 : 0.022, ctx.currentTime + 2.5);
  audio.padNodes = { oscs, lfo, gain };
}

export function stopAmbientPad(audio) {
  audio.wantAmbience = false;
  stopMusic(audio);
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
