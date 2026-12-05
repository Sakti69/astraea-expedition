// Sound, synthesized only: no audio files ship with the game. A filtered-noise loop for
// the engine, short oscillator blips for the rest. Everything is guarded, so a browser
// without audio (or a screenshot run with no gesture yet) stays silent instead of throwing.

export function createAudio() {
  let context = null;
  let muted = false;
  let engine = null;

  function ensure() {
    if (context) return context;
    try {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return null;
      context = new Ctor();
    } catch {
      return null;
    }
    return context;
  }

  function blip(freq, seconds, type, gainValue, when = 0) {
    if (muted) return;
    const ctx = ensure();
    if (!ctx) return;
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0, ctx.currentTime + when);
      gain.gain.linearRampToValueAtTime(gainValue, ctx.currentTime + when + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + when + seconds);
      osc.connect(gain).connect(ctx.destination);
      osc.start(ctx.currentTime + when);
      osc.stop(ctx.currentTime + when + seconds + 0.05);
    } catch {
      // Audio is decoration; a failure never stops the game.
    }
  }

  function startEngine() {
    if (muted) return;
    const ctx = ensure();
    if (!ctx || engine) return;
    try {
      const length = ctx.sampleRate;
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 320;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      source.connect(filter).connect(gain).connect(ctx.destination);
      source.start();
      engine = { source, gain };
    } catch {
      engine = null;
    }
  }

  return {
    /** Call on the first user gesture; browsers block audio before one. */
    unlock() {
      const ctx = ensure();
      if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
    },
    setMuted(value) {
      muted = value;
      if (muted && engine) {
        try { engine.gain.gain.value = 0; } catch { /* ignore */ }
      }
    },
    isMuted() {
      return muted;
    },
    /** 0..1: how hard the engine is burning this frame. */
    engineLevel(level) {
      if (muted) return;
      if (level > 0) startEngine();
      if (!engine) return;
      try {
        engine.gain.gain.setTargetAtTime(level * 0.05, context.currentTime, 0.08);
      } catch { /* ignore */ }
    },
    scanTick() {
      blip(880, 0.08, 'sine', 0.06);
    },
    scanDone() {
      blip(660, 0.1, 'sine', 0.08);
      blip(990, 0.14, 'sine', 0.08, 0.09);
    },
    collect() {
      blip(1320, 0.09, 'triangle', 0.07);
    },
    discovery() {
      blip(523, 0.16, 'triangle', 0.09);
      blip(659, 0.16, 'triangle', 0.09, 0.1);
      blip(784, 0.24, 'triangle', 0.1, 0.2);
      blip(1046, 0.3, 'triangle', 0.09, 0.3);
    },
    alarm() {
      blip(220, 0.18, 'square', 0.05);
      blip(174, 0.22, 'square', 0.05, 0.12);
    },
    dock() {
      blip(392, 0.12, 'sine', 0.08);
      blip(523, 0.2, 'sine', 0.08, 0.1);
    },
    jump() {
      blip(220, 0.3, 'sawtooth', 0.06);
      blip(440, 0.3, 'sawtooth', 0.06, 0.12);
      blip(880, 0.4, 'sine', 0.08, 0.24);
    },
    flare() {
      blip(110, 0.5, 'sawtooth', 0.07);
      blip(98, 0.5, 'sawtooth', 0.07, 0.2);
    },
    buy() {
      blip(784, 0.1, 'triangle', 0.08);
      blip(1175, 0.18, 'triangle', 0.08, 0.09);
    },
    rescue() {
      blip(659, 0.14, 'sine', 0.09);
      blip(880, 0.14, 'sine', 0.09, 0.12);
      blip(1318, 0.26, 'sine', 0.09, 0.24);
    },
  };
}
