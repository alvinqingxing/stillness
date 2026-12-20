/**
 * Self-contained Web Audio API synthesizer for meditation chimes and bells.
 * Zero external audio files — works offline immediately with smooth volume control.
 */
(() => {
  const AudioCtx = window.AudioContext || window.webkitAudioContext;

  let ctx = null;
  let masterGain = null;
  let compressor = null;
  let activeVoice = null;
  let currentVolume = 0.75;

  function ensureContext() {
    if (!AudioCtx) return null;
    if (!ctx) {
      ctx = new AudioCtx();
      masterGain = ctx.createGain();
      compressor = ctx.createDynamicsCompressor();
      compressor.threshold.setValueAtTime(-10, ctx.currentTime);
      compressor.knee.setValueAtTime(18, ctx.currentTime);
      compressor.ratio.setValueAtTime(6, ctx.currentTime);
      compressor.attack.setValueAtTime(0.005, ctx.currentTime);
      compressor.release.setValueAtTime(0.2, ctx.currentTime);

      masterGain.gain.setValueAtTime(toPerceptualGain(currentVolume), ctx.currentTime);
      masterGain.connect(compressor);
      compressor.connect(ctx.destination);
    }
    return ctx;
  }

  function toPerceptualGain(vol) {
    const clamped = Math.max(0, Math.min(1, Number(vol) || 0));
    if (clamped === 0) return 0;
    return Math.pow(clamped, 1.45);
  }

  /**
   * Synchronously unlock AudioContext inside a user gesture (required by iOS Safari / mobile Chrome).
   */
  function unlock() {
    const audioCtx = ensureContext();
    if (!audioCtx) return;

    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }

    try {
      const buffer = audioCtx.createBuffer(1, 1, audioCtx.sampleRate);
      const source = audioCtx.createBufferSource();
      source.buffer = buffer;
      source.connect(audioCtx.destination);
      source.start(0);
    } catch {
      // Ignore if audio hardware is temporarily unavailable
    }
  }

  function setVolume(volume) {
    currentVolume = Math.max(0, Math.min(1, Number(volume) || 0));
    if (ctx && masterGain) {
      const now = ctx.currentTime;
      masterGain.gain.cancelScheduledValues(now);
      masterGain.gain.setTargetAtTime(toPerceptualGain(currentVolume), now, 0.02);
    }
  }

  function stop() {
    if (!activeVoice || !ctx) return;
    const voice = activeVoice;
    activeVoice = null;

    const now = ctx.currentTime;
    try {
      voice.gain.gain.cancelScheduledValues(now);
      voice.gain.gain.setValueAtTime(Math.max(0.0001, voice.gain.gain.value), now);
      voice.gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
      voice.nodes.forEach((node) => {
        try {
          node.stop(now + 0.16);
        } catch {
          // Already stopped
        }
      });
    } catch {
      // Ignore cleanup errors
    }
  }

  function createVoice(scale = 1) {
    const voiceGain = ctx.createGain();
    voiceGain.gain.setValueAtTime(scale, ctx.currentTime);
    voiceGain.connect(masterGain);
    return { gain: voiceGain, nodes: [] };
  }

  function addPartial(voice, target, { freq, amp, start, attack, decay, type = 'sine' }) {
    const osc = ctx.createOscillator();
    const env = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);

    env.gain.setValueAtTime(0.0001, start);
    env.gain.linearRampToValueAtTime(amp, start + attack);
    env.gain.exponentialRampToValueAtTime(0.0001, start + attack + decay);

    osc.connect(env);
    env.connect(target);

    osc.start(start);
    osc.stop(start + attack + decay + 0.08);
    voice.nodes.push(osc);
  }

  /**
   * 1. Tibetan Singing Bowl — warm fundamental, slow harmonic beating, lingering metallic overtones.
   */
  function synthSingingBowl(voice, now, gentle) {
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(gentle ? 2200 : 3200, now);
    filter.frequency.exponentialRampToValueAtTime(1100, now + (gentle ? 4.5 : 7.0));
    filter.connect(voice.gain);

    const dur = gentle ? 5.2 : 7.6;
    const partials = [
      { freq: 220.0, amp: 0.42, attack: 0.025, decay: dur },
      { freq: 221.35, amp: 0.32, attack: 0.04, decay: dur * 0.94 }, // Warm acoustic beating
      { freq: 606.3, amp: 0.16, attack: 0.015, decay: dur * 0.65 },
      { freq: 608.8, amp: 0.11, attack: 0.02, decay: dur * 0.58 },
      { freq: 1188.9, amp: 0.065, attack: 0.01, decay: dur * 0.36 },
      { freq: 1964.5, amp: 0.028, attack: 0.008, decay: dur * 0.2 }
    ];

    partials.forEach((p) => addPartial(voice, filter, { ...p, start: now }));
    return dur * 1000;
  }

  /**
   * 2. Temple Bell (Bonsho) — deep grounded fundamental with resonant bronze harmonics.
   */
  function synthTempleBell(voice, now, gentle) {
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(gentle ? 2000 : 2900, now);
    filter.frequency.exponentialRampToValueAtTime(750, now + (gentle ? 4.5 : 6.5));
    filter.connect(voice.gain);

    const dur = gentle ? 4.8 : 6.8;
    const base = 146.83; // D3
    const partials = [
      { freq: base, amp: 0.46, attack: 0.018, decay: dur },
      { freq: base * 1.004, amp: 0.22, attack: 0.03, decay: dur * 0.9 },
      { freq: base * 2.0, amp: 0.24, attack: 0.012, decay: dur * 0.72 },
      { freq: base * 2.41, amp: 0.14, attack: 0.01, decay: dur * 0.48 },
      { freq: base * 3.01, amp: 0.095, attack: 0.008, decay: dur * 0.34 },
      { freq: base * 4.22, amp: 0.045, attack: 0.006, decay: dur * 0.19 }
    ];

    partials.forEach((p) => addPartial(voice, filter, { ...p, start: now }));

    // Subtle soft wooden mallet transient
    const clickOsc = ctx.createOscillator();
    const clickGain = ctx.createGain();
    clickOsc.type = 'triangle';
    clickOsc.frequency.setValueAtTime(520, now);
    clickOsc.frequency.exponentialRampToValueAtTime(160, now + 0.045);
    clickGain.gain.setValueAtTime(0.0001, now);
    clickGain.gain.linearRampToValueAtTime(gentle ? 0.08 : 0.14, now + 0.004);
    clickGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);
    clickOsc.connect(clickGain);
    clickGain.connect(filter);
    clickOsc.start(now);
    clickOsc.stop(now + 0.07);
    voice.nodes.push(clickOsc);

    return dur * 1000;
  }

  /**
   * 3. Soft Wind Chime — delicate pentatonic harmonic cascade with airy decay.
   */
  function synthWindChime(voice, now, gentle) {
    const notes = gentle
      ? [
          { freq: 587.33, delay: 0.0, amp: 0.24, decay: 3.1 },  // D5
          { freq: 880.0, delay: 0.2, amp: 0.2, decay: 3.4 },    // A5
          { freq: 1174.66, delay: 0.42, amp: 0.16, decay: 3.6 } // D6
        ]
      : [
          { freq: 587.33, delay: 0.0, amp: 0.25, decay: 3.6 },  // D5
          { freq: 739.99, delay: 0.14, amp: 0.22, decay: 3.7 }, // F#5
          { freq: 880.0, delay: 0.29, amp: 0.21, decay: 3.9 },  // A5
          { freq: 987.77, delay: 0.45, amp: 0.18, decay: 4.0 }, // B5
          { freq: 1174.66, delay: 0.62, amp: 0.17, decay: 4.3 } // D6
        ];

    notes.forEach(({ freq, delay, amp, decay }) => {
      const start = now + delay;
      addPartial(voice, voice.gain, { freq, amp, start, attack: 0.012, decay });
      addPartial(voice, voice.gain, {
        freq: freq * 2.756,
        amp: amp * 0.18,
        start,
        attack: 0.006,
        decay: decay * 0.35
      });
    });

    return (gentle ? 4.1 : 5.0) * 1000;
  }

  /**
   * 4. Crystal Bowl — luminous pure quartz shimmer with gentle swell and lingering sustain.
   */
  function synthCrystalBowl(voice, now, gentle) {
    const dur = gentle ? 4.6 : 6.8;
    const base = 396.0; // Warm quartz tone
    const partials = [
      { freq: base, amp: 0.36, attack: 0.12, decay: dur },
      { freq: base + 1.05, amp: 0.26, attack: 0.16, decay: dur * 0.94 }, // Luminous slow shimmer
      { freq: base * 1.5, amp: 0.09, attack: 0.18, decay: dur * 0.72 },  // Soft fifth
      { freq: base * 2.0, amp: 0.075, attack: 0.1, decay: dur * 0.58 }   // Pure octave
    ];

    partials.forEach((p) => addPartial(voice, voice.gain, { ...p, start: now }));
    return dur * 1000;
  }

  /**
   * Play a meditation sound.
   * @param {string} soundId - 'singing-bowl' | 'temple-bell' | 'wind-chime' | 'crystal-bowl'
   * @param {{ volume?: number, gentle?: boolean }} [options]
   * @returns {number} Approximate duration in ms (0 if muted or unsupported)
   */
  function play(soundId, options = {}) {
    const audioCtx = ensureContext();
    if (!audioCtx) return 0;

    if (typeof options.volume === 'number') {
      setVolume(options.volume);
    }

    if (currentVolume <= 0) return 0;

    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }

    stop();

    const gentle = Boolean(options.gentle);
    const voice = createVoice(gentle ? 0.72 : 1.0);
    activeVoice = voice;

    const now = audioCtx.currentTime + 0.015;
    let durationMs = 5000;

    switch (soundId) {
      case 'temple-bell':
        durationMs = synthTempleBell(voice, now, gentle);
        break;
      case 'wind-chime':
        durationMs = synthWindChime(voice, now, gentle);
        break;
      case 'crystal-bowl':
        durationMs = synthCrystalBowl(voice, now, gentle);
        break;
      case 'singing-bowl':
      default:
        durationMs = synthSingingBowl(voice, now, gentle);
        break;
    }

    return durationMs;
  }

  window.MeditationAudio = {
    unlock,
    setVolume,
    play,
    stop
  };
})();
