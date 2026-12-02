// All sound is synthesised with WebAudio: no audio files, no network. The context is created on the
// first key or click (browsers allow it only after a gesture), every effect is a short envelope,
// and a quiet two-bar bass/arp loop follows the wave so the arena never feels silent.

export function createAudio() {
  let ctx = null;
  let master = null;
  let noiseBuffer = null;
  let muted = false;
  let nextBeat = 0;
  let beat = 0;
  let lastShot = -1;

  function unlock() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.2;
      master.connect(ctx.destination);
      noiseBuffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.6), ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
      nextBeat = ctx.currentTime + 0.1;
    } catch {
      ctx = null;
    }
  }

  function envelope(node, when, attack, decay, peak) {
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), when + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + attack + decay);
    node.connect(gain);
    gain.connect(master);
    return gain;
  }

  function tone({ freq, end = freq, type = 'square', dur = 0.12, vol = 0.2, when = 0, attack = 0.005 }) {
    if (!ctx || muted) return;
    const t = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (end !== freq) osc.frequency.exponentialRampToValueAtTime(Math.max(20, end), t + dur);
    envelope(osc, t, attack, dur, vol);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }

  function noise({ dur = 0.25, vol = 0.3, when = 0, freq = 900, end = 120, q = 0.8 }) {
    if (!ctx || muted) return;
    const t = ctx.currentTime + when;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = q;
    filter.frequency.setValueAtTime(freq, t);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, end), t + dur);
    src.connect(filter);
    envelope(filter, t, 0.004, dur, vol);
    src.start(t);
    src.stop(t + dur + 0.05);
  }

  const effects = {
    shoot(when = 0) {
      if (ctx && ctx.currentTime - lastShot < 0.05) return;
      lastShot = ctx ? ctx.currentTime : -1;
      tone({ freq: 1250, end: 620, type: 'square', dur: 0.045, vol: 0.045, when });
    },
    hit(when = 0) {
      noise({ dur: 0.09, vol: 0.22, freq: 2400, end: 600, when });
      tone({ freq: 320, end: 120, type: 'triangle', dur: 0.09, vol: 0.16, when });
    },
    kill(when = 0) {
      noise({ dur: 0.3, vol: 0.3, freq: 1400, end: 90, when });
      tone({ freq: 180, end: 55, type: 'sawtooth', dur: 0.26, vol: 0.12, when });
    },
    dash(when = 0) {
      tone({ freq: 240, end: 980, type: 'sine', dur: 0.14, vol: 0.14, when });
      noise({ dur: 0.12, vol: 0.12, freq: 3000, end: 700, when });
    },
    hurt(when = 0) {
      tone({ freq: 260, end: 70, type: 'sawtooth', dur: 0.4, vol: 0.28, when });
      noise({ dur: 0.34, vol: 0.3, freq: 900, end: 60, when });
    },
    nova(when = 0) {
      tone({ freq: 90, end: 620, type: 'sawtooth', dur: 0.5, vol: 0.22, when });
      tone({ freq: 420, end: 1600, type: 'square', dur: 0.4, vol: 0.1, when: when + 0.04 });
      noise({ dur: 0.55, vol: 0.34, freq: 2600, end: 80, when });
    },
    pickup(when = 0) {
      tone({ freq: 880, type: 'sine', dur: 0.09, vol: 0.14, when });
      tone({ freq: 1320, type: 'sine', dur: 0.12, vol: 0.12, when: when + 0.07 });
    },
    wave(when = 0) {
      tone({ freq: 392, type: 'triangle', dur: 0.18, vol: 0.14, when });
      tone({ freq: 523.25, type: 'triangle', dur: 0.18, vol: 0.13, when: when + 0.1 });
      tone({ freq: 659.25, type: 'triangle', dur: 0.24, vol: 0.12, when: when + 0.2 });
    },
    over(when = 0) {
      tone({ freq: 392, end: 196, type: 'sawtooth', dur: 0.7, vol: 0.2, when });
      tone({ freq: 293.66, end: 98, type: 'triangle', dur: 0.9, vol: 0.16, when: when + 0.12 });
      noise({ dur: 0.8, vol: 0.14, freq: 600, end: 50, when });
    },
    boss(when = 0) {
      tone({ freq: 55, end: 110, type: 'sawtooth', dur: 0.8, vol: 0.24, when });
      tone({ freq: 110, end: 55, type: 'square', dur: 0.7, vol: 0.1, when: when + 0.3 });
    },
  };

  /** A four-on-the-floor pulse with a sparse arp; intensity 1..4 adds notes as the waves climb. */
  function music(intensity) {
    if (!ctx || muted) return;
    if (nextBeat < ctx.currentTime) nextBeat = ctx.currentTime + 0.05;
    while (nextBeat < ctx.currentTime + 0.25) {
      const step = beat % 16;
      const when = nextBeat - ctx.currentTime;
      const root = 55;
      if (step % 4 === 0) tone({ freq: root, type: 'triangle', dur: 0.22, vol: 0.13, when });
      if (step % 4 === 2 && intensity >= 2) tone({ freq: root * 1.5, type: 'triangle', dur: 0.16, vol: 0.08, when });
      const arp = [0, 7, 12, 15, 12, 7];
      if (step % 4 === 3 && intensity >= 2) {
        const note = arp[(beat / 1) % arp.length | 0];
        tone({ freq: root * 4 * Math.pow(2, note / 12), type: 'sine', dur: 0.1, vol: 0.035, when });
      }
      if (step === 0) tone({ freq: 880, end: 440, type: 'sine', dur: 0.05, vol: 0.02, when });
      nextBeat += 0.25;
      beat += 1;
    }
  }

  return {
    unlock,
    sfx(name) {
      if (!ctx || muted) return;
      const effect = effects[name];
      if (effect) effect(0);
    },
    music,
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.2;
      return muted;
    },
    get muted() {
      return muted;
    },
  };
}
