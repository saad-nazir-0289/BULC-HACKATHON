/* Mood music, synthesised live with Web Audio (no audio files).
 * Music.set('cool' | 'dramatic' | 'sad' | 'hopeful' | 'joy') crossfades to that mood.
 * Story scenes pick the mood for each moment; in play it is 'cool', and 'dramatic' in the last minute. */

const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

const Music = {
  mood: null, bus: null, master: null, step: 0, next: 0, timer: null, noiseBuf: null, stopAt: 0,

  ac() {
    try { Sound.ac = Sound.ac || new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; }
    if (Sound.ac.state === 'suspended' && !document.hidden) Sound.ac.resume().catch(() => {});
    return Sound.ac;
  },

  init() {
    const c = this.ac();
    if (!c || this.master) return c;
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -18; comp.ratio.value = 4;
    this.master = c.createGain(); this.master.gain.value = 0.6;
    this.master.connect(comp).connect(c.destination);
    const len = c.sampleRate * 0.5, buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.noiseBuf = buf;
    document.addEventListener('visibilitychange', () => {
      if (!Sound.ac) return;
      if (document.hidden) Sound.ac.suspend().catch(() => {}); else if (Sound.on) Sound.ac.resume().catch(() => {});
    });
    return c;
  },

  /** Crossfade to a mood. `stopAfter` (seconds) fades it out later (end screens). */
  set(mood, stopAfter = 0) {
    if (mood === this.mood && (this.bus || !Sound.on)) {
      if (stopAfter && Sound.ac) this.stopAt = Sound.ac.currentTime + stopAfter;
      return;
    }
    this.mood = mood;
    this.stopAt = 0;
    if (!Sound.on || !mood) { this.fadeOut(); return; }
    const c = this.init();
    if (!c) return;
    this.fadeOut();
    const bus = c.createGain();
    bus.gain.setValueAtTime(0.0001, c.currentTime);
    bus.gain.exponentialRampToValueAtTime(1, c.currentTime + 0.7);
    bus.connect(this.master);
    this.bus = bus;
    this.step = 0; this.next = c.currentTime + 0.06;
    if (stopAfter) this.stopAt = c.currentTime + stopAfter;
    if (!this.timer) this.timer = setInterval(() => this.tick(), 25);
  },

  stop() { this.mood = null; this.fadeOut(); },

  fadeOut() {
    const c = Sound.ac, b = this.bus;
    this.bus = null;
    if (c && b) {
      b.gain.cancelScheduledValues(c.currentTime);
      b.gain.setValueAtTime(Math.max(0.0001, b.gain.value), c.currentTime);
      b.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + 0.7);
      setTimeout(() => b.disconnect(), 900);
    }
    if (!this.bus && this.timer) { clearInterval(this.timer); this.timer = null; }
  },

  /** Sound button: mute stops the music, unmute brings the current mood back. */
  toggle(on) {
    const m = this.mood;
    if (!on) { this.fadeOut(); return; }
    this.mood = null; if (m) this.set(m);
  },

  tick() {
    const c = Sound.ac, M = MOODS[this.mood];
    if (!c || !this.bus || !M) return;
    if (this.stopAt && c.currentTime > this.stopAt) { this.stop(); return; }
    const spb = 60 / M.bpm / 4;                       // seconds per 16th note
    while (this.next < c.currentTime + 0.15) {
      const s = this.step % 16, bar = Math.floor(this.step / 16);
      try { M.play(this, s, bar, this.next, spb); } catch (e) { /* skip a note */ }
      this.next += spb; this.step++;
    }
  },

  /* ---------- instruments ---------- */
  tone(midi, t, dur, { type = 'triangle', vol = 0.04, attack = 0.01, release = null, cut = 0, detune = 0 } = {}) {
    const c = Sound.ac, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(mtof(midi), t); if (detune) o.detune.value = detune;
    const rel = release == null ? dur : release;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + rel);
    let node = o.connect(g);
    if (cut) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cut; node = node.connect(f); }
    node.connect(this.bus);
    o.start(t); o.stop(t + attack + rel + 0.05);
  },
  chord(notes, t, dur, o) { notes.forEach((n) => this.tone(n, t, dur, o)); },
  noise(t, dur, { vol = 0.02, type = 'highpass', freq = 7000 } = {}) {
    const c = Sound.ac, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noiseBuf; f.type = type; f.frequency.value = freq;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(this.bus); s.start(t); s.stop(t + dur + 0.02);
  },
  drum(t, f0, f1, dur, vol) {                            // kick / taiko: a falling sine
    const c = Sound.ac, o = c.createOscillator(), g = c.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.bus); o.start(t); o.stop(t + dur + 0.02);
  },
};

/* ---------- the moods ---------- */
const MOODS = {
  // Chill lo-fi groove: jazzy 7th chords, soft drums, a pentatonic sparkle on top.
  cool: {
    bpm: 88,
    chords: [[65, 69, 72, 76], [64, 67, 71, 74], [62, 65, 69, 72], [60, 64, 67, 71]],   // Fmaj7 Em7 Dm7 Cmaj7
    bass: [41, 40, 38, 36],
    lead: [[81, 79, 76], [79, 76, 74], [77, 74, 72], [76, 72, 79]],
    play(m, s, bar, t, spb) {
      const i = bar % 4, ch = this.chords[i];
      if (s === 0 || s === 7) m.chord(ch, t, spb * 6, { type: 'triangle', vol: 0.018, attack: 0.02, cut: 1700 });
      if (s === 0 || s === 3 || s === 8 || s === 11) m.tone(this.bass[i] + (s === 11 ? 12 : 0), t, spb * 2.5, { type: 'sine', vol: 0.11 });
      if (s === 0 || s === 8) m.drum(t, 120, 45, 0.25, 0.32);
      if (s === 4 || s === 12) m.noise(t, 0.14, { vol: 0.03, type: 'bandpass', freq: 1900 });
      if (s % 2 === 0) m.noise(t, 0.04, { vol: s % 4 === 2 ? 0.012 : 0.006 });
      if (bar % 2 === 1 && (s === 2 || s === 6 || s === 10)) m.tone(this.lead[i][(s - 2) / 4], t, spb * 3, { type: 'sine', vol: 0.025 });
    },
  },
  // Tense and dramatic: low drone, taiko drums, string stabs, a ticking clock.
  dramatic: {
    bpm: 76,
    chords: [[62, 65, 69], [58, 62, 65], [55, 58, 62], [57, 61, 64]],                 // Dm Bb Gm A
    roots: [38, 34, 31, 33],
    play(m, s, bar, t, spb) {
      const i = bar % 4, ch = this.chords[i];
      if (s === 0) { m.tone(this.roots[i], t, spb * 16, { type: 'sawtooth', vol: 0.05, attack: 0.3, cut: 380 }); m.tone(this.roots[i] + 7, t, spb * 16, { type: 'sawtooth', vol: 0.03, attack: 0.3, cut: 380 }); }
      if (s === 0 || s === 10) {
        m.chord(ch, t, spb * 5, { type: 'sawtooth', vol: 0.014, attack: 0.03, cut: 2000, detune: 8 });
        m.chord(ch, t, spb * 5, { type: 'sawtooth', vol: 0.014, attack: 0.03, cut: 2000, detune: -8 });
      }
      if (s === 0 || s === 8) m.drum(t, 110, 42, 0.6, 0.38);
      if (s === 3 || s === 6 || s === 14 || s === 15) m.drum(t, 160, 80, 0.25, 0.22);
      m.noise(t, 0.03, { vol: s % 4 === 0 ? 0.014 : 0.006, freq: 9000 });
      if (i === 3 && s >= 8 && s % 2 === 0) m.tone(69 + (s - 8) / 2, t, spb * 2, { type: 'square', vol: 0.012, cut: 2500 });
    },
  },
  // Sad: slow minor piano arpeggios, a soft pad and a falling melody.
  sad: {
    bpm: 62,
    chords: [[57, 60, 64], [53, 57, 60], [52, 55, 60], [50, 55, 59]],                 // Am F C G
    roots: [45, 41, 36, 43],
    melody: [[76, 74, 72], [72, 69, 72], [67, 64, 67], [71, 67, 62]],
    play(m, s, bar, t, spb) {
      const i = bar % 4, ch = this.chords[i];
      if (s % 2 === 0) {
        const k = s / 2, n = ch[[0, 1, 2, 1, 0, 1, 2, 1][k]] + (k === 2 || k === 6 ? 12 : 0);
        m.tone(n, t, 1.4, { type: 'triangle', vol: 0.055, attack: 0.008 });
      }
      if (s === 0) {
        m.tone(this.roots[i], t, spb * 16, { type: 'sine', vol: 0.1, attack: 0.05 });
        m.chord(ch.map((n) => n + 12), t, spb * 16, { type: 'sine', vol: 0.008, attack: 0.8 });
      }
      if (bar % 2 === 1 && (s === 0 || s === 6 || s === 12)) m.tone(this.melody[i][s / 6], t, spb * 5, { type: 'sine', vol: 0.05, attack: 0.05 });
    },
  },
  // Hopeful: getting back up. Rising arpeggios and a building beat.
  hopeful: {
    bpm: 100,
    chords: [[60, 64, 67], [59, 62, 67], [57, 60, 64], [57, 60, 65]],                 // C G Am F
    roots: [36, 43, 45, 41],
    play(m, s, bar, t, spb) {
      const i = bar % 4, ch = this.chords[i];
      m.tone(ch[s % 3] + 12 * (Math.floor(s / 3) % 2) + 12, t, spb * 2, { type: 'triangle', vol: 0.022 });
      if (s % 4 === 0) m.tone(this.roots[i] + 12, t, spb * 3, { type: 'sine', vol: 0.1 });
      if (s === 0) m.chord(ch, t, spb * 16, { type: 'sawtooth', vol: 0.008, attack: 0.4, cut: 1200 });
      if (s % 4 === 0) m.drum(t, 120, 45, 0.22, bar % 2 ? 0.3 : 0.18);
      if (bar % 2 === 1 && (s === 4 || s === 12)) m.noise(t, 0.15, { vol: 0.03, type: 'bandpass', freq: 1800 });
    },
  },
  // Joyful: free at last! Bouncy and bright.
  joy: {
    bpm: 132,
    chords: [[60, 64, 67], [65, 69, 72], [67, 71, 74], [60, 64, 67]],                 // C F G C
    roots: [36, 41, 43, 36],
    tune: [72, 76, 79, 76, 74, 77, 81, 77, 74, 79, 83, 79, 84, 79, 76, 72],
    play(m, s, bar, t, spb) {
      const i = bar % 4, ch = this.chords[i];
      if (s % 2 === 0) m.tone(this.roots[i] + (s % 4 === 2 ? 24 : 12), t, spb * 1.6, { type: 'triangle', vol: 0.08 });
      if (s % 4 === 2) m.chord(ch.map((n) => n + 12), t, spb * 1.5, { type: 'square', vol: 0.008, cut: 3000 });
      if (s % 4 === 0) m.drum(t, 130, 48, 0.2, 0.35);
      if (s === 4 || s === 12) m.noise(t, 0.12, { vol: 0.035, type: 'bandpass', freq: 2200 });
      if (s % 2 === 1) m.noise(t, 0.03, { vol: 0.01 });
      if (s % 4 === 0) m.tone(this.tune[(bar % 4) * 4 + s / 4], t, spb * 3, { type: 'square', vol: 0.016, cut: 3500 });
    },
  },
};
