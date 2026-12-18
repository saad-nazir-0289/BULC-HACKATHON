/* Mood music: real recorded tracks (CC0, credited in the README), played with Web Audio.
 * Music.set('cool' | 'dramatic' | 'sad' | 'hopeful' | 'joy') crossfades to that mood's track.
 * Story scenes pick the mood for each moment; in play it is 'cool', and 'dramatic' in the last minute.
 * Tracks loop seamlessly (AudioBufferSourceNode.loop), and a track picks up where it left off. */

const TRACKS = {
  gameplay: 'assets/music/gameplay-awake.mp3',            // Awake! (Megawall-10), cynicmusic: breakbeat / trance
  dramatic: 'assets/music/dramatic-determined-pursuit.mp3', // Determined Pursuit, emma_ma: epic orchestra
  sad: 'assets/music/sad-emotional-piano.mp3',            // Emotional piano loop, extenz
  hero: 'assets/music/hero-superhero.mp3',                // Adventure Theme (Superhero), Cleyton Kauffman
};
const MOOD_TRACK = { cool: 'gameplay', dramatic: 'dramatic', sad: 'sad', hopeful: 'hero', joy: 'hero' };
const MUSIC_VOL = { gameplay: 0.5, dramatic: 0.55, sad: 0.6, hero: 0.55 };

const Music = {
  mood: null, track: null, master: null, buffers: {}, loading: null, playing: null, offsets: {}, stopTimer: null,

  ac() {
    try { Sound.ac = Sound.ac || new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; }
    if (Sound.ac.state === 'suspended' && !document.hidden) Sound.ac.resume().catch(() => {});
    return Sound.ac;
  },

  init() {
    const c = this.ac();
    if (!c || this.master) return c;
    this.master = c.createGain(); this.master.gain.value = 1;
    this.master.connect(c.destination);
    document.addEventListener('visibilitychange', () => {
      if (!Sound.ac) return;
      if (document.hidden) Sound.ac.suspend().catch(() => {}); else if (Sound.on) Sound.ac.resume().catch(() => {});
    });
    return c;
  },

  /** Fetch and decode every track in the background (called once, soon after the page loads). */
  preload() {
    if (this.loading) return this.loading;
    const c = this.init();
    if (!c) return Promise.resolve();
    this.loading = Promise.all(Object.entries(TRACKS).map(([id, url]) => fetch(url)
      .then((r) => { if (!r.ok) throw new Error(url); return r.arrayBuffer(); })
      .then((ab) => new Promise((res, rej) => c.decodeAudioData(ab, res, rej)))
      .then((buf) => { this.buffers[id] = trimSilence(c, buf); if (this.track === id && !this.playing) this.start(id); })
      .catch(() => { /* no music for this track (offline / file://) */ })));
    return this.loading;
  },

  /** Crossfade to a mood. `stopAfter` (seconds) fades it out later (end screens). */
  set(mood, stopAfter = 0) {
    clearTimeout(this.stopTimer);
    if (stopAfter) this.stopTimer = setTimeout(() => this.stop(), stopAfter * 1000);
    if (mood === this.mood) return;
    this.mood = mood;
    const id = MOOD_TRACK[mood] || null;
    if (id === this.track && this.playing) return;           // hopeful → joy: same track keeps playing
    this.fadeOut();
    this.track = id;
    if (id && Sound.on) { this.preload(); this.start(id); }
  },

  start(id) {
    const c = this.init(), buf = this.buffers[id];
    if (!c || !buf || !Sound.on || this.track !== id) return;   // not loaded yet: starts when it is
    const src = c.createBufferSource(), g = c.createGain();
    src.buffer = buf; src.loop = true;
    const vol = MUSIC_VOL[id] || 0.5, t = c.currentTime;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.6);
    src.connect(g).connect(this.master);
    const off = (this.offsets[id] || 0) % buf.duration;
    src.start(t, off);
    this.playing = { id, src, g, startedAt: t - off };
  },

  fadeOut() {
    const c = Sound.ac, p = this.playing;
    this.playing = null;
    if (!c || !p) return;
    // remember where the track was, so it picks up from there next time
    this.offsets[p.id] = (c.currentTime - p.startedAt) % p.src.buffer.duration;
    const t = c.currentTime;
    p.g.gain.cancelScheduledValues(t);
    p.g.gain.setValueAtTime(Math.max(0.0001, p.g.gain.value), t);
    p.g.gain.exponentialRampToValueAtTime(0.0001, t + 0.7);
    try { p.src.stop(t + 0.75); } catch (e) { /* already stopped */ }
  },

  stop() { clearTimeout(this.stopTimer); this.mood = null; this.track = null; this.fadeOut(); },

  /** Restart (new run): stop, and start every track from the top next time. */
  reset() { this.stop(); this.offsets = {}; },

  /** Sound button: mute stops the music, unmute brings the current mood back. */
  toggle(on) {
    if (!on) { this.fadeOut(); return; }
    if (this.track) this.start(this.track);
  },
};

/** Cut encoder padding / silence from both ends so the loop has no gap. */
function trimSilence(c, buf) {
  const d0 = buf.getChannelData(0), n = d0.length, th = 0.0008;
  let a = 0, b = n - 1;
  while (a < n && Math.abs(d0[a]) < th) a++;
  while (b > a && Math.abs(d0[b]) < th) b--;
  if (a === 0 && b === n - 1) return buf;
  const out = c.createBuffer(buf.numberOfChannels, b - a + 1, buf.sampleRate);
  for (let ch = 0; ch < buf.numberOfChannels; ch++) out.copyToChannel(buf.getChannelData(ch).subarray(a, b + 1), ch);
  return out;
}
