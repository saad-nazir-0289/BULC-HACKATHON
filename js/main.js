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
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const p of this.parts) { ctx.globalAlpha = Math.max(0, p.life); ctx.fillStyle = p.color; ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size); }
    ctx.restore();
    for (const p of this.pops) {
      ctx.save(); ctx.globalAlpha = Math.min(1, p.life);
      Draw.label(ctx, p.text, p.x, p.y, { size: 22, weight: 900, color: p.color, glow: p.color });
      ctx.restore();
    }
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

/* ---------- Game state ---------- */
const Game = {
  state: 'intro', endTime: 0, frozenMs: TOTAL_MS, level: 1, unlocked: 1,
  solved: [false, false, false], fragments: [null, null], notes: [], hintSeen: [false, false, false],
  stats: null, inst: {}, run: null, panelOpen: false, panelOnClose: null, lastSec: null,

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
      stats: this.freshStats(), inst: {}, run: null, lastSec: null,
    });
    this.closePanel(true);
    Input.clear(); FX.clear();
    UI.renderAll();
  },

  start() {
    this.resetRun();
    this.run = makeRun(lastAnswer);
    lastAnswer = this.run.answer;
    this.state = 'playing';
    this.endTime = Date.now() + TOTAL_MS;
    $('#intro').hidden = true;
    Sound.good();
    if (params.has('judge')) {
      const r = this.run, el = $('#judge') || Object.assign(document.createElement('div'), { id: 'judge' });
      el.className = 'judge';
      el.innerHTML = `JUDGE · 🍪 <b>${r.l1Word}</b> · 🤖 <b>${r.l2Word}</b> (◀${r.shift}) · 🌐 <b>${r.answer.toLowerCase()}</b>`;
      document.body.appendChild(el);
    }
    this.enterLevel(1);
  },

  restart() {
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
    FX.pop(x, y, `−${sec}s`, '#fb7185'); FX.kick(12); Sound.bad();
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
    Sound.win();
    UI.renderAll(); UI.showEnd('won');
    return true;
  },

  timeout() {
    if (this.state !== 'playing') return;
    this.frozenMs = 0;
    this.state = 'timeout';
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

  storyBeat(n) {
    const lines = {
      1: 'History restored. The cache lets go… a new tab opens.',
      2: 'Robots outsmarted. The address bar wakes up.',
    };
    FX.burst(W / 2, H / 2, '#a78bfa', 60, 400);
    this.openPanel(`Fragment ${n} found!`, `
      <div class="big-frag"><span>${Levels[n].icon}</span>${esc(this.fragments[n - 1])}</div>
      <p class="center">${lines[n]}</p>
      <div class="row center"><button class="btn primary big" type="button" data-next>${Levels[n + 1].icon} Level ${n + 1} ▶</button></div>`,
    {
      onOpen: (body) => { body.onclick = (e) => { if (e.target.closest('[data-next]')) { this.closePanel(true); this.enterLevel(n + 1); } }; },
      onClose: () => this.enterLevel(n + 1),
    });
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
    if (Game.state === 'intro') html = '▶ Press <b>Start</b>';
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

/* ---------- Drawing helpers ---------- */
const Draw = {
  rr(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  },
  glow(ctx, color, blur, fn) { ctx.save(); ctx.shadowColor = color; ctx.shadowBlur = blur; fn(); ctx.restore(); },
  /** Animated neon background. */
  bg(ctx, t, c1 = '#0a0f26', c2 = '#120a2a') {
    const g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, c1); g.addColorStop(1, c2);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(94,234,212,.05)'; ctx.lineWidth = 1;
    const off = (t * 20) % 40;
    for (let x = -40 + off; x < W; x += 40) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
    for (let y = -40 + off; y < H; y += 40) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
  },
  /** CRT scanlines + vignette on top. */
  overlay(ctx) {
    ctx.fillStyle = 'rgba(0,0,0,.08)';
    for (let y = 0; y < H; y += 3) ctx.fillRect(0, y, W, 1);
    const v = ctx.createRadialGradient(W / 2, H / 2, H * 0.4, W / 2, H / 2, H * 0.95);
    v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.55)');
    ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
  },
  /** Pointer: the player, a cursor with a face and a glow. (x, y) is the centre. */
  pointer(ctx, x, y, size, opts = {}) {
    const s = size / 40;
    ctx.save();
    ctx.translate(x, y);
    if (opts.flip) ctx.scale(-1, 1);
    ctx.scale(s, s); ctx.translate(-14, -20);
    if (opts.blink) ctx.globalAlpha = 0.35;
    ctx.shadowColor = '#5eead4'; ctx.shadowBlur = 18;
    ctx.beginPath();
    ctx.moveTo(0, 0); ctx.lineTo(0, 34); ctx.lineTo(9, 26); ctx.lineTo(15, 40); ctx.lineTo(21, 37); ctx.lineTo(15, 24); ctx.lineTo(27, 24); ctx.closePath();
    ctx.fillStyle = '#f8fafc'; ctx.fill();
    ctx.shadowBlur = 0; ctx.strokeStyle = '#0b1020'; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.fillStyle = '#0b1020';
    const blinkEye = (performance.now() / 1000) % 3.2 < 0.12;
    if (blinkEye) { ctx.fillRect(4, 15, 5, 1.6); ctx.fillRect(10, 17, 5, 1.6); }
    else { ctx.beginPath(); ctx.arc(6, 15, 2.2, 0, Math.PI * 2); ctx.arc(12, 17, 2.2, 0, Math.PI * 2); ctx.fill(); }
    ctx.restore();
  },
  label(ctx, text, x, y, opts = {}) {
    ctx.save();
    const size = opts.size || 14;
    ctx.font = `${opts.weight || 700} ${size}px ${opts.mono ? 'ui-monospace, Menlo, Consolas, monospace' : 'system-ui, sans-serif'}`;
    ctx.textAlign = opts.align || 'center'; ctx.textBaseline = 'middle';
    if (opts.bg) {
      const w = ctx.measureText(text).width + 14;
      ctx.fillStyle = opts.bg;
      const left = opts.align === 'left' ? x - 7 : x - w / 2;
      Draw.rr(ctx, left, y - size * 0.85, w, size * 1.7, 7); ctx.fill();
    }
    if (opts.glow) { ctx.shadowColor = opts.glow; ctx.shadowBlur = 12; }
    ctx.fillStyle = opts.color || '#e8ecf8';
    ctx.fillText(text, x, y);
    ctx.restore();
  },
  /** Glowing interactable pad with an icon and a tiny caption. */
  station(ctx, x, y, w, h, icon, caption, color, t, done) {
    const pulse = 0.6 + 0.4 * Math.sin(t * 4);
    Draw.glow(ctx, color, done ? 6 : 22 * pulse, () => {
      ctx.fillStyle = 'rgba(10,16,36,.92)';
      Draw.rr(ctx, x, y, w, h, 10); ctx.fill();
      ctx.strokeStyle = color; ctx.lineWidth = 2.5; ctx.stroke();
    });
    Draw.label(ctx, done ? '✓' : icon, x + w / 2, y + h / 2 - 6, { size: 24, color });
    if (caption) Draw.label(ctx, caption, x + w / 2, y + h - 10, { size: 10, color, weight: 800 });
  },
};

/* ---------- Boot ---------- */
function boot() {
  const canvas = $('#game'), ctx = canvas.getContext('2d');
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = W * dpr; canvas.height = H * dpr;

  $('#startBtn').addEventListener('click', () => Game.start());
  $('#restartBtn').addEventListener('click', () => Game.restart());
  $('#hintBtn').addEventListener('click', () => Game.showHint());
  $('#notesBtn').addEventListener('click', () => Game.showNotes());
  $('#soundBtn').addEventListener('click', () => { Sound.on = !Sound.on; UI.renderHud(); Sound.click(); });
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
    if (e.key === 'Escape') { if (Game.panelOpen) { e.preventDefault(); Game.closePanel(); } return; }
    if (tag === 'input' || tag === 'textarea' || Game.panelOpen || Game.state !== 'playing') return;
    if (e.key === 'h' || e.key === 'H') { Game.showHint(); return; }
    if (e.key === 'n' || e.key === 'N') { Game.showNotes(); return; }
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

  Game.resetRun();

  let last = performance.now(), objTimer = 0;
  function frame(t) {
    const dt = Math.min(0.05, (t - last) / 1000);
    last = t;
    Game.live();
    const inst = Game.inst[Game.level];
    if (Game.state === 'playing' && !Game.panelOpen && inst) inst.update(dt);
    Input.pressed.clear();
    FX.update(dt);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    if (FX.shake > 0) ctx.translate((Math.random() - 0.5) * FX.shake, (Math.random() - 0.5) * FX.shake);
    if (inst) inst.draw(ctx, t / 1000); else drawIdle(ctx, t / 1000);
    FX.draw(ctx);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    Draw.overlay(ctx);
    UI.renderTimer(false);
    if ((objTimer += dt) > 0.2) { objTimer = 0; UI.renderObjective(); }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  setInterval(() => { Game.live(); UI.renderTimer(false); }, 250);
}

function drawIdle(ctx, t) {
  Draw.bg(ctx, t);
  Draw.label(ctx, 'tab://new-tab', W / 2, H / 2 - 80, { size: 24, color: '#5eead4', mono: true, glow: '#5eead4' });
  Draw.pointer(ctx, W / 2, H / 2 + Math.sin(t * 2) * 10, 90);
  Draw.label(ctx, 'THIS TAB WILL NOT CLOSE', W / 2, H / 2 + 100, { size: 20, color: '#a78bfa', glow: '#a78bfa', weight: 900 });
}

window.addEventListener('load', boot);
