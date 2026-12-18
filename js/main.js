/* Escape the Internet: core (run generator, timer, state, UI, input, FX, sound, loop).
 * Every run is randomised: the exit word, which level holds which half, the maze, the cipher,
 * clue positions and room layouts. Levels register in `Levels` (level1.js .. level3.js). */
'use strict';

const W = 960, H = 540;
const params = new URLSearchParams(location.search);
// Testing aid: ?time=20 starts the clock at 20 s (10–300). The real game is always 05:00.
const TOTAL_MS = (() => {
  const n = parseInt(params.get('time'), 10);
  return Number.isFinite(n) && n >= 10 && n <= 300 ? n * 1000 : 300000;
})();
const WRONG_PENALTY = 5;

const $ = (s, root = document) => root.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (ms) => { const s = Math.ceil(ms / 1000); return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); };
const rand = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

const Levels = {};

/* ---------- Run generator: a different puzzle every time ---------- */
const PAIRS = [['LOG', 'OUT'], ['SIGN', 'OFF'], ['SHUT', 'DOWN'], ['BAIL', 'OUT'], ['ESC', 'APE'], ['LOG', 'OFF']];
let lastAnswer = null; // the previous real game's exit word, so a restart never repeats it
function makeRun(avoid = null) {
  let pair;
  do { pair = pick(PAIRS); } while (pair[0] + pair[1] === avoid);
  const l1First = Math.random() < 0.5; // does the maze hold the FIRST half of the exit word?
  return {
    pair,
    answer: pair[0] + pair[1],
    l1First,
    l1Word: l1First ? pair[0] : pair[1],
    l2Word: l1First ? pair[1] : pair[0],
    shift: rand(1, 5),
  };
}

/* ---------- Sound (tiny synth, no assets) ---------- */
const Sound = {
  on: true, ac: null,
  beep(f = 440, d = 0.1, type = 'square', vol = 0.05, slide = 0) {
    if (!this.on) return;
    try {
      this.ac = this.ac || new (window.AudioContext || window.webkitAudioContext)();
      const c = this.ac, o = c.createOscillator(), g = c.createGain(), t = c.currentTime;
      o.type = type; o.frequency.setValueAtTime(f, t);
      if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, f + slide), t + d);
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(g).connect(c.destination); o.start(t); o.stop(t + d);
    } catch (e) { /* audio unavailable */ }
  },
  seq(notes, gap, d, type, vol) { notes.forEach((f, i) => setTimeout(() => this.beep(f, d, type, vol), i * gap)); },
  pickup() { this.beep(880, 0.09, 'square', 0.04, 500); },
  clue() { this.seq([660, 990], 80, 0.12, 'triangle', 0.06); },
  bad() { this.beep(220, 0.3, 'sawtooth', 0.05, -150); },
  good() { this.seq([523, 659, 784, 1046], 90, 0.14, 'triangle', 0.07); },
  win() { this.seq([523, 659, 784, 1046, 1318], 120, 0.22, 'triangle', 0.08); },
  lose() { this.seq([392, 330, 262, 196], 160, 0.3, 'sawtooth', 0.05); },
  click() { this.beep(700, 0.03, 'square', 0.025); },
  tick() { this.beep(1200, 0.03, 'square', 0.03); },
  loop() { this.beep(300, 0.25, 'sine', 0.06, 300); },
};

/* ---------- Effects: particles, floating text, screen shake ---------- */
const FX = {
  parts: [], pops: [], shake: 0,
  clear() { this.parts = []; this.pops = []; this.shake = 0; },
  burst(x, y, color = '#5eead4', n = 18, speed = 220) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, s = speed * (0.3 + Math.random());
      if (this.parts.length > 220) break;
      this.parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.5 + Math.random() * 0.5, max: 1, color, size: 2 + Math.random() * 3 });
    }
  },
  pop(x, y, text, color = '#e8ecf8') { this.pops.push({ x, y, text, color, life: 1.2 }); },
  kick(a = 10) { this.shake = Math.max(this.shake, a); },
  update(dt) {
    this.shake = Math.max(0, this.shake - dt * 40);
    for (const p of this.parts) { p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.92; p.vy *= 0.92; p.life -= dt; }
    this.parts = this.parts.filter((p) => p.life > 0);
    for (const p of this.pops) { p.y -= 40 * dt; p.life -= dt; }
    this.pops = this.pops.filter((p) => p.life > 0);
  },
  draw(ctx) {
    for (const p of this.parts) { ctx.globalAlpha = Math.max(0, Math.min(1, p.life * 1.5)); ctx.fillStyle = p.color; ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size); }
    ctx.globalAlpha = 1;
    for (const p of this.pops) {
      ctx.globalAlpha = Math.min(1, p.life);
      Draw.label(ctx, p.text, p.x, p.y, { size: 24, color: p.color, outline: '#fff', outlineW: 5 });
    }
    ctx.globalAlpha = 1;
  },
};

/* ---------- Input: keyboard + touch share one state ---------- */
const Input = {
  held: { left: false, right: false, up: false, down: false, jump: false, action: false },
  pressed: new Set(),
  lastDir: null,
  press(k) { if (!this.held[k]) this.pressed.add(k); this.held[k] = true; if (['left', 'right', 'up', 'down'].includes(k)) this.lastDir = k; },
  release(k) { this.held[k] = false; },
  clear() {
    for (const k in this.held) this.held[k] = false;
    this.pressed.clear();
    document.querySelectorAll('.pad.active').forEach((b) => b.classList.remove('active'));
  },
  dir() {
    const V = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] };
    if (this.lastDir && this.held[this.lastDir]) return V[this.lastDir];
    for (const k of ['up', 'down', 'left', 'right']) if (this.held[k]) return V[k];
    return null;
  },
};
const KEYMAP = {
  ArrowLeft: 'left', a: 'left', A: 'left', ArrowRight: 'right', d: 'right', D: 'right',
  ArrowUp: 'up', w: 'up', W: 'up', ArrowDown: 'down', s: 'down', S: 'down',
  ' ': 'jump', e: 'action', E: 'action', Enter: 'action',
};

/* ---------- Touch joystick: floating, 8 directions, drives the same Input state ---------- */
const FS_ICON = {
  enter: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 9V3h6M21 9V3h-6M3 15v6h6M21 15v6h-6"/></svg>',
  exit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 3v6H3M15 3v6h6M9 21v-6H3M15 21v-6h6"/></svg>',
};

/* The real visible height. Phone browsers can report a stale 100vh / 100dvh after rotating
 * or entering full screen, which pushed the bottom of the game off screen. */
function fitHeight() {
  const h = Math.round((window.visualViewport && window.visualViewport.height) || window.innerHeight);
  document.documentElement.style.setProperty('--app-h', h + 'px');
}

// Full screen: phone browsers only hide their address bar in real full screen,
// and a page may only ask for it inside a tap or key press.
const Fullscreen = {
  el: document.documentElement,
  supported() { return !!(this.el.requestFullscreen || this.el.webkitRequestFullscreen); },
  active() { return !!(document.fullscreenElement || document.webkitFullscreenElement); },
  // Opened from the Home Screen? Checked once at load: in-page full screen also matches display-mode.
  installed: matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches || navigator.standalone === true,
  enter() {
    if (this.active() || !this.supported()) return;
    const req = this.el.requestFullscreen || this.el.webkitRequestFullscreen;
    try { const r = req.call(this.el, { navigationUI: 'hide' }); if (r && r.catch) r.catch(() => {}); } catch (e) { /* refused: keep playing */ }
  },
  exit() { const f = document.exitFullscreen || document.webkitExitFullscreen; if (f && this.active()) { const r = f.call(document); if (r && r.catch) r.catch(() => {}); } },
  toggle() {
    if (this.active()) return this.exit();
    if (this.supported()) return this.enter();
    // iPhone: no full screen for web pages; installing to the Home Screen is the only way.
    UI.toast('📱 For full screen: Share → Add to Home Screen, then open it from there', 'info');
  },
  sync() {
    const b = $('#fsBtn'); if (!b) return;
    b.hidden = this.installed;
    b.innerHTML = this.active() ? FS_ICON.exit : FS_ICON.enter;
    b.setAttribute('aria-label', this.active() ? 'Exit full screen (F)' : 'Full screen (F)');
  },
};

function initJoystick() {
  const zone = $('#joy');
  if (!zone) return;
  const base = zone.querySelector('.joy-base'), knob = zone.querySelector('.joy-knob');
  const SECT = { 0: ['right'], 1: ['right', 'down'], 2: ['down'], 3: ['down', 'left'], 4: ['left'], '-4': ['left'], '-3': ['left', 'up'], '-2': ['up'], '-1': ['up', 'right'] };
  const mine = { left: false, right: false, up: false, down: false };
  let id = null, cx = 0, cy = 0;
  const radius = () => base.offsetWidth / 2;
  function apply(dx, dy) {
    const r = radius(), len = Math.hypot(dx, dy), k = len > r ? r / len : 1;
    knob.style.transform = `translate(${dx * k}px, ${dy * k}px)`;
    const want = { left: false, right: false, up: false, down: false };
    if (len > r * 0.3) for (const d of SECT[Math.round(Math.atan2(dy, dx) / (Math.PI / 4))]) want[d] = true;
    for (const d in want) {
      if (want[d] && !mine[d]) { mine[d] = true; Input.press(d); }
      else if (!want[d] && mine[d]) { mine[d] = false; Input.release(d); }
    }
  }
  function end(e) {
    if (e.pointerId !== id) return;
    id = null; apply(0, 0);
    zone.classList.remove('on'); base.style.left = base.style.top = '';
  }
  zone.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (id !== null || Game.state !== 'playing' || Game.panelOpen) return;
    id = e.pointerId; zone.setPointerCapture(id);
    const z = zone.getBoundingClientRect(), r = radius();
    // the stick appears under the thumb (kept inside the zone)
    cx = Math.max(z.left + r, Math.min(z.right - r, e.clientX));
    cy = Math.max(z.top + r, Math.min(z.bottom - r, e.clientY));
    base.style.left = `${cx - z.left - r}px`; base.style.top = `${cy - z.top - r}px`;
    zone.classList.add('on');
    apply(e.clientX - cx, e.clientY - cy);
  });
  zone.addEventListener('pointermove', (e) => { if (e.pointerId === id) { e.preventDefault(); apply(e.clientX - cx, e.clientY - cy); } });
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((ev) => zone.addEventListener(ev, end));
  zone.addEventListener('contextmenu', (e) => e.preventDefault());
}

/* ---------- Game state ---------- */
const Game = {
  state: 'intro', endTime: 0, frozenMs: TOTAL_MS, level: 1, unlocked: 1,
  solved: [false, false, false], fragments: [null, null], notes: [], hintSeen: [false, false, false],
  stats: null, inst: {}, run: null, panelOpen: false, panelOnClose: null, lastSec: null, beatSeen: {},

  freshStats() { return { hints: 0, wrong: 0, adHits: 0, falls: 0, loops: 0, packets: 0, packetTotal: 0 }; },
  timeLeftMs() { return this.state === 'playing' ? Math.max(0, this.endTime - Date.now()) : this.frozenMs; },
  /** True only while a run is in progress and time remains. Every puzzle action checks this. */
  live() {
    if (this.state !== 'playing') return false;
    if (this.endTime - Date.now() <= 0) { this.timeout(); return false; }
    return true;
  },

  resetRun() {
    Object.assign(this, {
      state: 'intro', endTime: 0, frozenMs: TOTAL_MS, level: 1, unlocked: 1,
      solved: [false, false, false], fragments: [null, null], notes: [], hintSeen: [false, false, false],
      stats: this.freshStats(), inst: {}, run: null, lastSec: null, beatSeen: {},
    });
    if (typeof Story !== 'undefined') Story.stop();
    this.closePanel(true);
    Input.clear(); FX.clear();
    UI.renderAll();
  },

  start() {
    this.resetRun();
    this.run = makeRun(lastAnswer);
    lastAnswer = this.run.answer;
    $('#intro').hidden = true;
    Sound.good();
    if (params.has('judge')) {
      const r = this.run, el = $('#judge') || Object.assign(document.createElement('div'), { id: 'judge' });
      el.className = 'judge';
      el.innerHTML = `JUDGE · 🍪 <b>${r.l1Word}</b> · 🤖 <b>${r.l2Word}</b> (◀${r.shift}) · 🌐 <b>${r.answer.toLowerCase()}</b>`;
      document.body.appendChild(el);
    }
    // The opening story plays first; the 5:00 clock starts when it ends (or is skipped).
    this.state = 'story';
    this.frozenMs = TOTAL_MS;
    Story.play('intro', () => { this.enterLevel(1); this.resume(); });
  },

  /** Pause the clock and play a story scene; `after` runs when it ends, then the clock resumes. */
  playStory(id, after) {
    if (!this.live()) return;
    this.frozenMs = this.timeLeftMs();
    this.closePanel(true); Input.clear();
    this.state = 'story';
    UI.renderAll();
    Story.play(id, () => { after(); this.resume(); });
  },
  resume() {
    if (this.state !== 'story') return;
    this.state = 'playing';
    this.endTime = Date.now() + this.frozenMs;
    Music.set(this.gameMood());
    UI.renderAll();
    $('#game').focus({ preventScroll: true });
  },

  /** In play: chill music, turning dramatic for the last minute. */
  gameMood() { return this.timeLeftMs() <= 60000 ? 'dramatic' : 'cool'; },

  restart() {
    Music.reset();
    this.resetRun();
    $('#endScreen').hidden = true;
    $('#intro').hidden = false;
    $('#startBtn').focus();
  },

  enterLevel(n) {
    if (n > this.unlocked || !Levels[n]) return;
    this.level = n;
    if (!this.inst[n]) this.inst[n] = Levels[n].create();
    Input.clear(); FX.clear();
    UI.renderAll();
    $('#game').focus({ preventScroll: true });
  },

  penalize(sec, msg, x = W / 2, y = 80) {
    if (!this.live()) return;
    this.endTime -= sec * 1000;
    FX.pop(x, y, `−${sec}s`, PAL.red); FX.kick(12); Sound.bad();
    if (msg) UI.toast(msg, 'bad');
    const t = $('#timer'); t.classList.remove('hit'); void t.offsetWidth; t.classList.add('hit');
    this.live();
  },

  /** A wrong puzzle answer: counts, costs time, never loses progress. */
  wrong(sec = WRONG_PENALTY) {
    this.stats.wrong++;
    this.penalize(sec);
  },

  addNote(level, key, html) { if (!this.notes.some((n) => n.key === key)) this.notes.push({ level, key, html }); },

  solve(n, fragment) {
    if (!this.live()) return false;
    this.solved[n - 1] = true;
    this.fragments[n - 1] = fragment;
    this.unlocked = Math.max(this.unlocked, Math.min(3, n + 1));
    Sound.good();
    UI.renderAll();
    return true;
  },

  win() {
    if (!this.live()) return false; // a late answer can never win
    this.frozenMs = this.timeLeftMs();
    this.solved[2] = true;
    this.state = 'won';
    this.closePanel(true); Input.clear();
    UI.renderAll();
    Story.play('ending', () => { Sound.win(); Music.set('joy', 24); UI.showEnd('won'); });
    return true;
  },

  timeout() {
    if (this.state !== 'playing') return;
    this.frozenMs = 0;
    this.state = 'timeout';
    Story.stop();
    Music.set('sad', 30);
    this.closePanel(true); Input.clear();
    Sound.lose();
    UI.renderAll(); UI.showEnd('timeout');
  },

  openPanel(title, html, { onOpen, onClose, wide } = {}) {
    if (this.state !== 'playing') return null;
    const body = $('#panelBody');
    $('#panelTitle').textContent = title;
    body.innerHTML = html;
    body.onclick = null; body.onsubmit = null;
    $('#panel').hidden = false;
    $('#panel .window').classList.toggle('wide', !!wide);
    this.panelOpen = true;
    this.panelOnClose = onClose || null;
    Input.clear();
    if (onOpen) onOpen(body);
    const first = body.querySelector('[data-autofocus], input, button:not(:disabled)') || $('#panelClose');
    setTimeout(() => first.focus(), 0);
    return body;
  },

  closePanel(silent) {
    const wasOpen = this.panelOpen;
    $('#panel').hidden = true;
    this.panelOpen = false;
    const cb = this.panelOnClose; this.panelOnClose = null;
    Input.clear();
    if (wasOpen && !silent && cb) cb();
    if (wasOpen && !silent) $('#game').focus({ preventScroll: true });
  },

  /** Simple info window with one button. */
  infoPanel(title, html, btn = 'OK') {
    this.openPanel(title, `${html}<div class="row center"><button class="btn primary" type="button" data-close>${btn}</button></div>`,
      { onOpen: (b) => { b.onclick = (e) => { if (e.target.closest('[data-close]')) this.closePanel(); }; } });
  },

  showHint() {
    if (!this.live()) return;
    const n = this.level;
    if (!this.hintSeen[n - 1]) { this.hintSeen[n - 1] = true; this.stats.hints++; }
    Sound.click();
    this.infoPanel('💡 Hint', `<p class="hint-text">${Levels[n].hint}</p>`, 'Got it');
    UI.renderAll();
  },

  showNotes() {
    if (!this.live()) return;
    Sound.click();
    const frags = [0, 1].map((i) => `<div class="note-frag ${this.fragments[i] ? 'got' : ''}"><span>${Levels[i + 1].icon}</span><b>${this.fragments[i] ? esc(this.fragments[i]) : '???'}</b></div>`).join('');
    const notes = this.notes.length ? this.notes.map((n) => `<li>${n.html}</li>`).join('') : '<li class="muted">Nothing yet. Explore! 🔍</li>';
    this.infoPanel('📝 Notes', `<div class="note-frags">${frags}</div><ul class="notes-list">${notes}</ul>`, 'Back');
  },

  /** A level was solved: play the story scene that leads to the next level (only the first time). */
  storyBeat(n) {
    if (this.beatSeen[n]) { this.closePanel(true); this.enterLevel(n + 1); return; }
    this.beatSeen[n] = true;
    this.playStory('tab' + n, () => this.enterLevel(n + 1));
  },
};

/* ---------- UI ---------- */
const UI = {
  lastTimerText: '',
  renderAll() { this.renderTabs(); this.renderHud(); this.renderObjective(); this.renderTimer(true); },

  renderTabs() {
    document.querySelectorAll('.tab').forEach((tab) => {
      const n = +tab.dataset.level, L = Levels[n];
      const locked = n > Game.unlocked, done = Game.solved[n - 1];
      tab.innerHTML = `<span aria-hidden="true">${locked ? '🔒' : done ? '✅' : L.icon}</span><span class="tab-name">${L.name}</span>`;
      tab.setAttribute('aria-disabled', locked ? 'true' : 'false');
      tab.setAttribute('aria-label', `Level ${n}: ${L.name}${locked ? ' (locked)' : done ? ' (solved)' : ''}`);
      if (n === Game.level && Game.state !== 'intro') tab.setAttribute('aria-current', 'page'); else tab.removeAttribute('aria-current');
    });
  },

  renderHud() {
    const L = Levels[Game.level];
    $('#levelLabel').innerHTML = `<span aria-hidden="true">${L.icon}</span> ${Game.level}/3`;
    $('#levelLabel').setAttribute('aria-label', `Level ${Game.level} of 3: ${L.name}`);
    $('#addr').textContent = Game.state === 'intro' ? 'tab://new-tab' : L.url;
    [0, 1].forEach((i) => {
      const el = $('#frag' + (i + 1)), f = Game.fragments[i];
      el.classList.toggle('got', !!f);
      el.innerHTML = `<span aria-hidden="true">${Levels[i + 1].icon}</span> <b>${f ? esc(f) : '???'}</b>`;
      el.setAttribute('aria-label', `Fragment ${i + 1}: ${f || 'not found'}`);
    });
    const playing = Game.state === 'playing';
    $('#hintBtn').disabled = !playing;
    $('#hintBtn').classList.toggle('seen', Game.hintSeen[Game.level - 1]);
    $('#notesBtn').disabled = !playing;
    $('#soundBtn').textContent = Sound.on ? '🔊' : '🔇';
  },

  renderObjective() {
    const el = $('#objective');
    let html;
    if (Story.active) html = '🎬 Story · ⏸ clock paused · <b>Skip ⏭</b>';
    else if (Game.state === 'intro') html = '▶ Press <b>Start</b>';
    else if (Game.state === 'won') html = '🎉 Escaped!';
    else if (Game.state === 'timeout') html = '⌛ Time up';
    else { const inst = Game.inst[Game.level]; html = inst && inst.objective ? inst.objective() : ''; }
    if (el.innerHTML !== html) el.innerHTML = html;
  },

  renderTimer(force) {
    const ms = Game.timeLeftMs(), text = fmt(ms);
    if (!force && text === this.lastTimerText) return;
    this.lastTimerText = text;
    const t = $('#timer');
    t.textContent = text;
    t.setAttribute('aria-label', `Time remaining ${text}`);
    t.classList.toggle('low', ms <= 60000 && ms > 20000);
    t.classList.toggle('critical', ms <= 20000 && Game.state === 'playing');
    if (Game.state === 'playing' && ms <= 10000 && ms > 0) Sound.tick();
  },

  toast(text, type = 'info') {
    const box = $('#toasts'), el = document.createElement('div');
    el.className = 'toast ' + type; el.textContent = text;
    box.appendChild(el);
    while (box.children.length > 2) box.firstChild.remove();
    setTimeout(() => el.remove(), 2600);
  },

  showEnd(kind) {
    const s = Game.stats, card = $('#endCard');
    if (kind === 'won') {
      const left = Game.frozenMs;
      let rank, badge;
      if (s.hints === 0 && s.wrong === 0 && s.adHits + s.falls === 0) { rank = 'Flawless Logout'; badge = '🏆'; }
      else if (s.adHits + s.falls >= 4) { rank = 'Bruised but Free'; badge = '🩹'; }
      else if (s.hints === 0 && s.wrong <= 1) { rank = 'Clean Exit'; badge = '⭐'; }
      else if (s.hints >= 2) { rank = 'Guided Exit'; badge = '🧭'; }
      else { rank = 'Escaped'; badge = '🚪'; }
      let line = `You typed <b class="mono">tab://exit/${esc(Game.run.answer.toLowerCase())}</b> and the last tab finally closed.`;
      if (s.loops > 0) line += ` (After ${s.loops} fake exit${s.loops > 1 ? 's' : ''}.)`;
      if (s.adHits > 2) line += ' Some pop-ups followed you home…';
      $('#endEyebrow').textContent = badge;
      $('#endTitle').textContent = rank;
      $('#endBody').innerHTML = `
        <p class="center">${line}</p>
        <div class="stats">
          <div><span>⏱</span><b>${fmt(left)}</b><small>left</small></div>
          <div><span>💡</span><b>${s.hints}</b><small>hints</small></div>
          <div><span>✖</span><b>${s.wrong}</b><small>wrong</small></div>
          <div><span>💥</span><b>${s.adHits + s.falls}</b><small>hits</small></div>
          <div><span>↻</span><b>${s.loops}</b><small>fake exits</small></div>
        </div>`;
      card.className = 'card end win';
    } else {
      $('#endEyebrow').textContent = '⌛';
      $('#endTitle').textContent = 'Session expired';
      $('#endBody').innerHTML = `
        <p class="center">The tab reloads… forever. Pointer is cached.</p>
        <div class="stats">
          <div><span>🧩</span><b>${Game.fragments.filter(Boolean).length}/2</b><small>fragments</small></div>
          <div><span>${Levels[Game.level].icon}</span><b>${Game.level}/3</b><small>level</small></div>
        </div>`;
      card.className = 'card end lose';
    }
    $('#endScreen').hidden = false;
    $('#restartBtn').focus();
  },
};

/* ---------- Drawing helpers (sakura pixel theme) ----------
 * Performance rules: no shadowBlur per frame; static scenery is drawn once into cached
 * offscreen layers; glows are pre-rendered sprites. */
const FONT = '"Nunito", "Segoe UI", system-ui, sans-serif';
const MONO = '"JetBrains Mono", ui-monospace, Menlo, Consolas, monospace';
const PAL = {
  ink: '#4a2c1f', wood: '#8a5a3c', woodDark: '#5b3426', woodLight: '#b9825a',
  paper: '#f8ecd6', paperEdge: '#e2c9a0', stoneTop: '#f3e6cc', stoneSide: '#c09468', stoneDark: '#5e3f2b',
  floor: '#b98f62', floorDark: '#b0865a', orange: '#f08a3c', red: '#d9483b', pink: '#f7a8c0', petal: '#ffc6d9',
  teal: '#2fb3a0', gold: '#f5c542', purple: '#8b5cf6',
};
const Draw = {
  dpr: 1,
  rr(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  },
  /** Render fn into an offscreen canvas of size w x h (logical px), once. */
  layer(w, h, fn) {
    const c = document.createElement('canvas');
    c.width = Math.ceil(w * this.dpr); c.height = Math.ceil(h * this.dpr);
    const x = c.getContext('2d');
    x.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    fn(x);
    return c;
  },
  blit(ctx, layer, x = 0, y = 0, w, h) { ctx.drawImage(layer, x, y, w || layer.width / this.dpr, h || layer.height / this.dpr); },
  _glows: {},
  /** Cached radial glow sprite. */
  glow(ctx, color, x, y, r, alpha = 1) {
    const key = color + r;
    let s = this._glows[key];
    if (!s) {
      s = this._glows[key] = this.layer(r * 2, r * 2, (g) => {
        const grd = g.createRadialGradient(r, r, 0, r, r, r);
        grd.addColorStop(0, color); grd.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = grd; g.fillRect(0, 0, r * 2, r * 2);
      });
    }
    ctx.globalAlpha = alpha; ctx.drawImage(s, x - r, y - r, r * 2, r * 2); ctx.globalAlpha = 1;
  },
  _vignette: null,
  overlay(ctx) {
    if (!this._vignette) {
      this._vignette = this.layer(W, H, (g) => {
        const v = g.createRadialGradient(W / 2, H / 2, H * 0.45, W / 2, H / 2, H * 0.95);
        v.addColorStop(0, 'rgba(60,20,30,0)'); v.addColorStop(1, 'rgba(60,20,30,.35)');
        g.fillStyle = v; g.fillRect(0, 0, W, H);
      });
    }
    ctx.drawImage(this._vignette, 0, 0, W, H);
  },
  /** Pixel-ish text with optional outline/background. Rendered once into a cached sprite, then blitted. */
  _txt: new Map(),
  label(ctx, text, x, y, opts = {}) {
    const key = text + '|' + (opts.size || 14) + (opts.weight || 700) + (opts.mono ? 'm' : opts.pixel ? 'p' : '') + (opts.color || '') + (opts.bg || '') + (opts.border || '') + (opts.outline || '') + (opts.outlineW || '');
    let spr = this._txt.get(key);
    if (!spr) {
      const size = opts.size || 14;
      const font = `${opts.weight || (opts.mono ? 800 : 800)} ${size}px ${opts.mono ? MONO : FONT}`;
      const m = document.createElement('canvas').getContext('2d');
      m.font = font;
      const tw = Math.ceil(m.measureText(text).width);
      const pad = Math.ceil((opts.outlineW || 0) + (opts.bg ? 9 : 2));
      const w = tw + pad * 2, h = Math.ceil(size * 1.8 + (opts.bg ? 4 : 0));
      const c = this.layer(w, h, (g) => {
        g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle';
        if (opts.bg) {
          g.fillStyle = opts.bg; Draw.rr(g, 2, h / 2 - size * 0.85, w - 4, size * 1.7, 6); g.fill();
          if (opts.border) { g.strokeStyle = opts.border; g.lineWidth = 2; g.stroke(); }
        }
        if (opts.outline) { g.lineWidth = opts.outlineW || 3; g.strokeStyle = opts.outline; g.lineJoin = 'round'; g.strokeText(text, w / 2, h / 2); }
        g.fillStyle = opts.color || PAL.ink; g.fillText(text, w / 2, h / 2);
      });
      spr = { c, w, h, pad };
      if (this._txt.size > 400) this._txt.delete(this._txt.keys().next().value);
      this._txt.set(key, spr);
    }
    const left = opts.align === 'left' ? x - spr.pad : x - spr.w / 2;
    ctx.drawImage(spr.c, Math.round(left), Math.round(y - spr.h / 2), spr.w, spr.h);
  },
  /** Wooden signboard / station with an icon. */
  station(ctx, x, y, w, h, icon, color, t, done) {
    Draw.glow(ctx, done ? 'rgba(47,179,160,.55)' : 'rgba(255,190,90,.6)', x + w / 2, y + h / 2, w, 0.6 + 0.4 * Math.sin(t * 4));
    ctx.fillStyle = PAL.woodDark; Draw.rr(ctx, x, y + 4, w, h, 9); ctx.fill();
    ctx.fillStyle = PAL.paper; Draw.rr(ctx, x, y, w, h, 9); ctx.fill();
    ctx.strokeStyle = done ? PAL.teal : color; ctx.lineWidth = 3; ctx.stroke();
    Draw.label(ctx, done ? '✓' : icon, x + w / 2, y + h / 2 + 1, { size: Math.min(26, h * 0.55), color: done ? PAL.teal : color });
  },
  /** Stone block (top + front face), used for maze walls. */
  stone(ctx, x, y, s) {
    ctx.fillStyle = 'rgba(60,35,20,.35)'; ctx.fillRect(x + 2, y + 6, s - 2, s - 4);
    ctx.fillStyle = PAL.stoneDark; ctx.fillRect(x + 1, y + 1, s - 2, s - 2);
    ctx.fillStyle = PAL.stoneSide; ctx.fillRect(x + 3, y + s - 16, s - 6, 13);
    ctx.fillStyle = PAL.stoneTop; ctx.fillRect(x + 3, y + 3, s - 6, s - 19);
    ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.fillRect(x + 3, y + 3, s - 6, 3);
    ctx.fillStyle = 'rgba(122,90,63,.35)'; ctx.fillRect(x + 8, y + 14, 10, 2); ctx.fillRect(x + s - 22, y + 24, 12, 2);
  },
  petal(ctx, x, y, r = 4, rot = 0) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
    ctx.fillStyle = PAL.petal; ctx.beginPath(); ctx.ellipse(0, 0, r, r * 0.6, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f48fb1'; ctx.fillRect(-r * 0.6, -0.5, r * 0.6, 1);
    ctx.restore();
  },
  /** Sakura tree (pixel-ish blobs). */
  tree(ctx, x, y, s) {
    ctx.fillStyle = '#5b3426';
    ctx.fillRect(x - s * 0.06, y - s * 0.55, s * 0.12, s * 0.55);
    ctx.fillRect(x - s * 0.25, y - s * 0.5, s * 0.25, s * 0.06);
    const blobs = [[0, -0.75, 0.32], [-0.3, -0.6, 0.24], [0.3, -0.62, 0.26], [-0.15, -0.95, 0.22], [0.2, -0.92, 0.2]];
    for (const [bx, by, br] of blobs) { ctx.fillStyle = '#f48fb1'; ctx.beginPath(); ctx.arc(x + bx * s, y + by * s, br * s, 0, Math.PI * 2); ctx.fill(); }
    for (const [bx, by, br] of blobs) { ctx.fillStyle = '#ffc6d9'; ctx.beginPath(); ctx.arc(x + bx * s - br * s * 0.25, y + by * s - br * s * 0.25, br * s * 0.6, 0, Math.PI * 2); ctx.fill(); }
  },
  torii(ctx, x, y, w, h, color = PAL.red) {
    ctx.fillStyle = color;
    ctx.fillRect(x + w * 0.15, y + h * 0.18, w * 0.1, h * 0.82);
    ctx.fillRect(x + w * 0.75, y + h * 0.18, w * 0.1, h * 0.82);
    ctx.fillRect(x, y, w, h * 0.12);
    ctx.fillRect(x + w * 0.08, y + h * 0.3, w * 0.84, h * 0.08);
    ctx.fillStyle = '#2b1a14'; ctx.fillRect(x - w * 0.04, y - h * 0.05, w * 1.08, h * 0.07);
  },
  pagoda(ctx, x, y, w, h, color = '#7a3b3b') {
    const tiers = 4;
    for (let i = 0; i < tiers; i++) {
      const tw = w * (1 - i * 0.18), ty = y + h - (i + 1) * (h / tiers);
      ctx.fillStyle = '#3d2420'; ctx.fillRect(x + (w - tw) / 2 - 6, ty + h / tiers - 10, tw + 12, 8);
      ctx.fillStyle = color; ctx.fillRect(x + (w - tw * 0.7) / 2, ty, tw * 0.7, h / tiers - 10);
      ctx.fillStyle = '#ffcf7a'; ctx.fillRect(x + w / 2 - 4, ty + 8, 8, 10);
    }
    ctx.fillStyle = '#3d2420'; ctx.fillRect(x + w / 2 - 2, y - 18, 4, 20);
  },
  lantern(ctx, x, y, s) {
    Draw.glow(ctx, 'rgba(255,170,70,.55)', x, y, s * 1.6);
    ctx.fillStyle = '#3d2420'; ctx.fillRect(x - s * 0.5, y - s * 0.8, s, s * 0.15); ctx.fillRect(x - s * 0.1, y + s * 0.5, s * 0.2, s * 0.9);
    ctx.fillStyle = '#ffb347'; ctx.fillRect(x - s * 0.35, y - s * 0.65, s * 0.7, s * 1.1);
    ctx.fillStyle = '#3d2420'; ctx.fillRect(x - s * 0.35, y - s * 0.2, s * 0.7, s * 0.06);
  },
  /** Sunset sky with mountains, pagoda, torii and trees (for cached backgrounds). */
  sky(ctx, w, h, opts = {}) {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#f59bb4'); g.addColorStop(0.55, '#f8c2a2'); g.addColorStop(1, '#fbe0bd');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    Draw.glow(ctx, 'rgba(255,240,200,.9)', w * 0.5, h * 0.55, h * 0.35);
    ctx.fillStyle = '#e59ab0';
    ctx.beginPath(); ctx.moveTo(0, h * 0.7);
    for (let i = 0; i <= 10; i++) ctx.lineTo((w / 10) * i, h * (0.55 + ((i * 37) % 9) / 60));
    ctx.lineTo(w, h); ctx.lineTo(0, h); ctx.fill();
    ctx.fillStyle = '#d987a2';
    ctx.beginPath(); ctx.moveTo(0, h * 0.8);
    for (let i = 0; i <= 8; i++) ctx.lineTo((w / 8) * i, h * (0.68 + ((i * 53) % 7) / 50));
    ctx.lineTo(w, h); ctx.lineTo(0, h); ctx.fill();
    if (opts.scenery !== false) {
      Draw.torii(ctx, w * 0.04, h * 0.42, w * 0.14, h * 0.4);
      Draw.pagoda(ctx, w * 0.82, h * 0.3, w * 0.13, h * 0.5);
      Draw.tree(ctx, w * 0.1, h * 0.98, h * 0.55);
      Draw.tree(ctx, w * 0.93, h * 0.98, h * 0.5);
    }
  },
  /** Pointer: the player, a white cursor with a face. (x, y) is the centre. */
  pointer(ctx, x, y, size, opts = {}) {
    Draw.glow(ctx, 'rgba(255,255,255,.65)', x, y, size * 0.75);
    const s = size / 40;
    ctx.save();
    ctx.translate(x, y);
    if (opts.flip) ctx.scale(-1, 1);
    ctx.scale(s, s); ctx.translate(-14, -20);
    if (opts.blink) ctx.globalAlpha = 0.35;
    ctx.beginPath();
    ctx.moveTo(0, 0); ctx.lineTo(0, 34); ctx.lineTo(9, 26); ctx.lineTo(15, 40); ctx.lineTo(21, 37); ctx.lineTo(15, 24); ctx.lineTo(27, 24); ctx.closePath();
    ctx.fillStyle = '#ffffff'; ctx.fill();
    ctx.strokeStyle = PAL.ink; ctx.lineWidth = 3; ctx.lineJoin = 'round'; ctx.stroke();
    ctx.fillStyle = PAL.ink;
    const blinkEye = (performance.now() / 1000) % 3.2 < 0.12;
    if (blinkEye) { ctx.fillRect(4, 15, 5, 1.6); ctx.fillRect(10, 17, 5, 1.6); }
    else { ctx.fillRect(4.5, 13, 3, 4); ctx.fillRect(10.5, 15, 3, 4); }
    ctx.fillStyle = '#f48fb1'; ctx.fillRect(3, 19, 3, 2); ctx.fillRect(13, 21, 3, 2);
    ctx.restore();
  },
};

/* ---------- Boot ---------- */
function boot() {
  const canvas = $('#game'), ctx = canvas.getContext('2d');
  // Cap resolution: the canvas is redrawn every frame, so 1.5x is plenty and much cheaper than 2-3x.
  const dpr = Math.min(1.5, window.devicePixelRatio || 1);
  Draw.dpr = dpr;
  canvas.width = W * dpr; canvas.height = H * dpr;
  drawScene();
  window.addEventListener('resize', () => { clearTimeout(drawScene.t); drawScene.t = setTimeout(drawScene, 200); Story.place(); });
  ['fullscreenchange', 'webkitfullscreenchange'].forEach((ev) => document.addEventListener(ev, () => setTimeout(() => Story.place(), 60)));
  spawnPetals();

  $('#startBtn').addEventListener('click', () => {
    // On phones, go full screen with the Start tap so the address bar stops eating the game.
    if (matchMedia('(pointer: coarse)').matches) Fullscreen.enter();
    Game.start();
  });
  $('#fsBtn').addEventListener('click', () => Fullscreen.toggle());
  // Music: download the tracks in the background, and wake the audio on the first tap / key
  // (phones keep Web Audio asleep until the player touches the page).
  setTimeout(() => Music.preload(), 1200);
  ['pointerdown', 'keydown', 'touchend'].forEach((ev) => window.addEventListener(ev, () => {
    if (Sound.ac && Sound.ac.state === 'suspended' && Sound.on) Sound.ac.resume().catch(() => {});
  }, { passive: true }));
  fitHeight();
  const refit = () => { fitHeight(); setTimeout(fitHeight, 150); setTimeout(() => { fitHeight(); Story.place(); }, 500); };
  window.addEventListener('resize', refit);
  window.addEventListener('orientationchange', refit);
  if (window.visualViewport) window.visualViewport.addEventListener('resize', refit);
  ['fullscreenchange', 'webkitfullscreenchange'].forEach((ev) => document.addEventListener(ev, refit));
  $('#skipBtn').addEventListener('click', () => Story.skip());
  ['fullscreenchange', 'webkitfullscreenchange'].forEach((ev) => document.addEventListener(ev, () => Fullscreen.sync()));
  Fullscreen.sync();
  $('#restartBtn').addEventListener('click', () => Game.restart());
  $('#hintBtn').addEventListener('click', () => Game.showHint());
  $('#notesBtn').addEventListener('click', () => Game.showNotes());
  $('#soundBtn').addEventListener('click', () => { Sound.on = !Sound.on; Music.toggle(Sound.on); UI.renderHud(); Sound.click(); });
  $('#panelClose').addEventListener('click', () => Game.closePanel());

  $('#tabs').addEventListener('click', (e) => {
    const tab = e.target.closest('.tab');
    if (!tab || Game.state !== 'playing') return;
    const n = +tab.dataset.level;
    if (n > Game.unlocked) { UI.toast(`🔒 Solve level ${Game.unlocked} first`, 'bad'); Sound.bad(); return; }
    Game.enterLevel(n);
  });

  // Fake exits in the browser chrome: every exit leads back here.
  const fakeExit = () => {
    if (Game.state !== 'playing') return;
    Game.stats.loops++;
    Sound.loop(); FX.kick(6);
    UI.toast('↻ Nope. Same page.', 'info');
    const b = $('.browser'); b.classList.remove('shake'); void b.offsetWidth; b.classList.add('shake');
  };
  ['#fakeClose', '#fakeBack', '#fakeReload'].forEach((s) => $(s).addEventListener('click', fakeExit));

  window.addEventListener('keydown', (e) => {
    const tag = (e.target.tagName || '').toLowerCase();
    if (Story.active) {
      if (e.key === 'Enter' || e.key === 'Escape' || e.key === ' ') { e.preventDefault(); Story.skip(); }
      return;
    }
    if (e.key === 'Escape') { if (Game.panelOpen) { e.preventDefault(); Game.closePanel(); } return; }
    if (tag === 'input' || tag === 'textarea' || Game.panelOpen || Game.state !== 'playing') return;
    if (e.key === 'h' || e.key === 'H') { Game.showHint(); return; }
    if (e.key === 'n' || e.key === 'N') { Game.showNotes(); return; }
    if (e.key === 'f' || e.key === 'F') { Fullscreen.toggle(); return; }
    const k = KEYMAP[e.key];
    if (!k) return;
    if ((e.key === 'Enter' || e.key === ' ') && tag === 'button') return;
    e.preventDefault();
    Input.press(k);
  });
  window.addEventListener('keyup', (e) => { const k = KEYMAP[e.key]; if (k) Input.release(k); });
  window.addEventListener('blur', () => Input.clear());

  document.querySelectorAll('.pad').forEach((btn) => {
    const k = btn.dataset.key;
    const down = (e) => { e.preventDefault(); if (Game.state !== 'playing' || Game.panelOpen) return; btn.classList.add('active'); Input.press(k); };
    const up = (e) => { e.preventDefault(); btn.classList.remove('active'); Input.release(k); };
    btn.addEventListener('pointerdown', down);
    ['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => btn.addEventListener(ev, up));
    btn.addEventListener('contextmenu', (e) => e.preventDefault());
  });
  initJoystick();

  Game.resetRun();

  let last = performance.now(), objTimer = 0;
  function frame(t) {
    const dt = Math.min(0.05, (t - last) / 1000);
    last = t;
    Game.live();
    const inst = Game.inst[Game.level];
    if (Story.active) Story.update(dt);
    else if (Game.state === 'playing' && !Game.panelOpen && inst) inst.update(dt);
    Input.pressed.clear();
    FX.update(dt);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    if (FX.shake > 0) ctx.translate((Math.random() - 0.5) * FX.shake, (Math.random() - 0.5) * FX.shake);
    if (Story.active) { /* the 3D story layer covers the canvas */ } else if (inst) inst.draw(ctx, t / 1000); else drawIdle(ctx, t / 1000);
    FX.draw(ctx);
    UI.renderTimer(false);
    if ((objTimer += dt) > 0.2) { objTimer = 0; UI.renderObjective(); }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  setInterval(() => {
    Game.live(); UI.renderTimer(false);
    if (Game.state === 'playing') Music.set(Game.gameMood());
  }, 250);
}

let idleLayer = null;
function drawIdle(ctx, t) {
  if (!idleLayer) idleLayer = Draw.layer(W, H, (g) => { Draw.sky(g, W, H); Draw.overlay(g); });
  ctx.drawImage(idleLayer, 0, 0, W, H);
  Draw.label(ctx, 'tab://new-tab', W / 2, H / 2 - 90, { size: 26, color: '#fff', outline: PAL.ink, outlineW: 5 });
  Draw.pointer(ctx, W / 2, H / 2 + Math.sin(t * 2) * 10, 90);
  Draw.label(ctx, 'THIS TAB WILL NOT CLOSE', W / 2, H / 2 + 100, { size: 26, color: PAL.paper, outline: PAL.ink, outlineW: 6 });
}

/** Page backdrop: a pixel-art sakura sunset drawn once at low resolution and upscaled. */
function drawScene() {
  const c = $('#scene');
  if (!c) return;
  const w = 320, h = Math.max(160, Math.round((320 * innerHeight) / Math.max(1, innerWidth)));
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  Draw.sky(g, w, h, { scenery: false });
  const base = h * 0.92, s = Math.min(h * 0.42, 90);
  Draw.tree(g, w * 0.02, base + 4, s * 1.1);
  Draw.torii(g, w * 0.07, base - s * 0.8, s * 0.7, s * 0.8);
  Draw.lantern(g, w * 0.2, base - 8, 6);
  Draw.pagoda(g, w * 0.8, base - s * 1.1, s * 0.45, s * 1.1);
  Draw.tree(g, w * 0.97, base + 4, s);
  Draw.lantern(g, w * 0.76, base - 8, 6);
  g.fillStyle = '#c98aa0'; g.fillRect(0, base, w, h - base);
  g.fillStyle = '#b97a8a'; for (let x = 0; x < w; x += 12) g.fillRect(x, base + 4 + ((x / 12) % 2) * 3, 8, 2);
}

/** A few CSS-animated petals (GPU transforms only, cheap). */
function spawnPetals() {
  const box = $('#petals');
  if (!box || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  for (let i = 0; i < 14; i++) {
    const p = document.createElement('i');
    p.style.left = Math.random() * 100 + 'vw';
    p.style.animationDuration = 9 + Math.random() * 9 + 's';
    p.style.animationDelay = -Math.random() * 18 + 's';
    p.style.transform = `scale(${0.6 + Math.random() * 0.8})`;
    box.appendChild(p);
  }
}

window.addEventListener('load', () => {
  // wait for the fonts so cached canvas text uses them (resolves immediately if it can't load)
  const ready = document.fonts && document.fonts.load
    ? Promise.all(['800 16px Nunito', '900 16px Nunito', '800 16px "JetBrains Mono"'].map((f) => document.fonts.load(f).catch(() => 0)))
    : Promise.resolve();
  Promise.race([ready, new Promise((r) => setTimeout(r, 1500))]).then(boot);
});
