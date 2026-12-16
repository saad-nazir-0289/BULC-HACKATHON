/* Escape the Internet — core: timer, game state, UI, input, render loop.
 * Levels register themselves in `Levels` (see level1.js .. level3.js). */
'use strict';

const W = 960, H = 540;
const params = new URLSearchParams(location.search);
// Optional testing aid: ?time=20 starts the clock at 20 s (10–300 allowed). Default is the required 05:00.
const TOTAL_MS = (() => {
  const n = parseInt(params.get('time'), 10);
  return Number.isFinite(n) && n >= 10 && n <= 300 ? n * 1000 : 300000;
})();

const $ = (s, root = document) => root.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (ms) => {
  const s = Math.ceil(ms / 1000);
  return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
};

const Levels = {};

/* ------------------------------------------------------------------ */
/* Input: keyboard + touch pad share one state                         */
/* ------------------------------------------------------------------ */
const Input = {
  held: { left: false, right: false, up: false, down: false, jump: false, action: false },
  pressed: new Set(),
  lastDir: null,
  press(k) {
    if (!this.held[k]) this.pressed.add(k);
    this.held[k] = true;
    if (['left', 'right', 'up', 'down'].includes(k)) this.lastDir = k;
  },
  release(k) { this.held[k] = false; },
  clear() {
    for (const k in this.held) this.held[k] = false;
    this.pressed.clear();
    document.querySelectorAll('.pad.active').forEach((b) => b.classList.remove('active'));
  },
  /** Grid direction for top-down levels, preferring the most recent key. */
  dir() {
    const V = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] };
    if (this.lastDir && this.held[this.lastDir]) return V[this.lastDir];
    for (const k of ['up', 'down', 'left', 'right']) if (this.held[k]) return V[k];
    return null;
  },
};

const KEYMAP = {
  ArrowLeft: 'left', a: 'left', A: 'left',
  ArrowRight: 'right', d: 'right', D: 'right',
  ArrowUp: 'up', w: 'up', W: 'up',
  ArrowDown: 'down', s: 'down', S: 'down',
  ' ': 'jump',
  e: 'action', E: 'action', Enter: 'action',
};

/* ------------------------------------------------------------------ */
/* Game state                                                          */
/* ------------------------------------------------------------------ */
const Game = {
  state: 'intro', // intro | playing | won | timeout
  endTime: 0,
  frozenMs: TOTAL_MS,
  level: 1,
  unlocked: 1,
  solved: [false, false, false],
  fragments: [null, null],
  notes: [],
  hintSeen: [false, false, false],
  stats: null,
  inst: {},
  panelOpen: false,
  panelOnClose: null,

  freshStats() {
    return { hints: 0, wrong: 0, adHits: 0, falls: 0, loops: 0, packets: 0, packetTotal: 0, penaltySec: 0 };
  },

  timeLeftMs() {
    return this.state === 'playing' ? Math.max(0, this.endTime - Date.now()) : this.frozenMs;
  },

  /** True only while a run is in progress and time remains. Every puzzle action checks this. */
  live() {
    if (this.state !== 'playing') return false;
    if (this.endTime - Date.now() <= 0) { this.timeout(); return false; }
    return true;
  },

  resetRun() {
    this.state = 'intro';
    this.endTime = 0;
    this.frozenMs = TOTAL_MS;
    this.level = 1;
    this.unlocked = 1;
    this.solved = [false, false, false];
    this.fragments = [null, null];
    this.notes = [];
    this.hintSeen = [false, false, false];
    this.stats = this.freshStats();
    this.inst = {};
    this.closePanel(true);
    Input.clear();
    UI.renderAll();
  },

  start() {
    this.resetRun();
    this.state = 'playing';
    this.endTime = Date.now() + TOTAL_MS;
    $('#intro').hidden = true;
    this.enterLevel(1);
    UI.toast('Clock started. 05:00 to escape. Good luck, Pointer.', 'info');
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
    Input.clear();
    UI.renderAll();
    $('#game').focus({ preventScroll: true });
  },

  penalize(sec, msg) {
    if (!this.live()) return;
    this.endTime -= sec * 1000;
    this.stats.penaltySec += sec;
    UI.toast(msg, 'bad');
    const t = $('#timer');
    t.classList.remove('hit'); void t.offsetWidth; t.classList.add('hit');
    this.live(); // may trigger timeout immediately
  },

  addNote(level, key, text) {
    if (this.notes.some((n) => n.key === key)) return;
    this.notes.push({ level, key, text });
  },

  /** Mark level n solved, store its fragment and unlock the next level. Refuses after time is up. */
  solve(n, fragment) {
    if (!this.live()) return false;
    this.solved[n - 1] = true;
    if (fragment) this.fragments[n - 1] = fragment;
    this.unlocked = Math.max(this.unlocked, Math.min(3, n + 1));
    UI.renderAll();
    return true;
  },

  win() {
    if (!this.live()) return false; // a late answer can never win
    if (!this.fragments[0] || !this.fragments[1]) return false;
    this.frozenMs = this.timeLeftMs();
    this.solved[2] = true;
    this.state = 'won';
    this.closePanel(true);
    Input.clear();
    UI.renderAll();
    UI.showEnd('won');
    return true;
  },

  timeout() {
    if (this.state !== 'playing') return;
    this.frozenMs = 0;
    this.state = 'timeout';
    this.closePanel(true);
    Input.clear();
    UI.renderAll();
    UI.showEnd('timeout');
  },

  /* ---------- in-game window ---------- */
  openPanel(title, html, { onOpen, onClose } = {}) {
    if (this.state !== 'playing') return null;
    const body = $('#panelBody');
    $('#panelTitle').textContent = title;
    body.innerHTML = html;
    body.onclick = null;
    body.onsubmit = null;
    $('#panel').hidden = false;
    this.panelOpen = true;
    this.panelOnClose = onClose || null;
    Input.clear();
    if (onOpen) onOpen(body);
    const first = body.querySelector('input, button:not(:disabled), [tabindex]') || $('#panelClose');
    setTimeout(() => first.focus(), 0);
    return body;
  },

  closePanel(silent) {
    const wasOpen = this.panelOpen;
    $('#panel').hidden = true;
    this.panelOpen = false;
    const cb = this.panelOnClose;
    this.panelOnClose = null;
    Input.clear();
    if (wasOpen && !silent && cb) cb();
    if (wasOpen && !silent) $('#game').focus({ preventScroll: true });
  },

  showHint() {
    if (!this.live()) return;
    const n = this.level;
    if (!this.hintSeen[n - 1]) { this.hintSeen[n - 1] = true; this.stats.hints++; }
    this.openPanel(`Hint · Level ${n}`, `
      <p class="story">${Levels[n].hint}</p>
      <p class="muted">Hints guide you; they never give the answer. Clues you find are saved in <b>Notes</b>.</p>
      <div class="row"><button class="btn primary" type="button" data-close>Got it</button></div>`,
    { onOpen: (b) => { b.onclick = (e) => { if (e.target.closest('[data-close]')) this.closePanel(); }; } });
    UI.renderAll();
  },

  showNotes() {
    if (!this.live()) return;
    const frag = this.fragments.map((f, i) => `<li><span class="lvl">FRAGMENT ${i + 1}</span>${f ? `<b class="mono">${esc(f)}</b>` : '<span class="muted">not recovered yet</span>'}</li>`).join('');
    const notes = this.notes.length
      ? this.notes.map((n) => `<li><span class="lvl">LEVEL ${n.level} · CLUE</span>${n.text}</li>`).join('')
      : '<li class="muted">No clues found yet. Explore the level.</li>';
    this.openPanel('Notes · everything you found', `
      <ul class="notes-list">${frag}</ul>
      <h3>Clues</h3><ul class="notes-list">${notes}</ul>
      <div class="row"><button class="btn primary" type="button" data-close>Back to the tab</button></div>`,
    { onOpen: (b) => { b.onclick = (e) => { if (e.target.closest('[data-close]')) this.closePanel(); }; } });
  },

  /** Short story beat after levels 1 and 2. */
  storyBeat(n) {
    const beats = {
      1: {
        title: 'Session history restored',
        frag: this.fragments[0],
        text: 'The cache shudders. Your history lines up: <b>lost → offline → gateway</b>. Three letters glow in your memory. Somewhere a page whispers: <i>"…user is still logged in…"</i>. A new tab flickers open: <b>Broken Website</b>.',
        next: 'Open Level 2: Broken Website',
      },
      2: {
        title: 'Robots outsmarted',
        frag: this.fragments[1],
        text: 'The console accepts your decoding. The robots.txt guards step aside and the broken page goes quiet. Far above, the <b>address bar</b> blinks for the first time in hours. Two words. One way out.',
        next: 'Open Level 3: Address Bar',
      },
    };
    const b = beats[n];
    this.openPanel(b.title, `
      <p class="muted">Fragment ${n} recovered and saved to your HUD:</p>
      <div class="big-frag" aria-label="Fragment ${n}: ${b.frag.split('').join(' ')}">${esc(b.frag)}</div>
      <p class="story">${b.text}</p>
      <div class="row"><button class="btn primary big" type="button" data-next>${b.next} &rarr;</button></div>`,
    {
      onOpen: (body) => {
        body.onclick = (e) => { if (e.target.closest('[data-next]')) { this.closePanel(true); this.enterLevel(n + 1); } };
      },
      onClose: () => this.enterLevel(n + 1),
    });
  },
};

/* ------------------------------------------------------------------ */
/* UI rendering                                                        */
/* ------------------------------------------------------------------ */
const UI = {
  lastTimerText: '',

  renderAll() {
    this.renderTabs();
    this.renderHud();
    this.renderObjective();
    this.renderTimer(true);
  },

  renderTabs() {
    document.querySelectorAll('.tab').forEach((tab) => {
      const n = +tab.dataset.level;
      const L = Levels[n];
      const locked = n > Game.unlocked;
      const done = Game.solved[n - 1];
      tab.innerHTML = `<span>${n}. ${L ? L.name : ''}</span>` +
        (locked ? '<span class="tag lock">&#128274; locked</span>' : done ? '<span class="tag done">&#10003; solved</span>' : '');
      tab.setAttribute('aria-disabled', locked ? 'true' : 'false');
      tab.setAttribute('aria-label', `Level ${n}: ${L ? L.name : ''}${locked ? ' (locked)' : done ? ' (solved)' : ''}`);
      if (n === Game.level && Game.state !== 'intro') tab.setAttribute('aria-current', 'page');
      else tab.removeAttribute('aria-current');
    });
  },

  renderHud() {
    const L = Levels[Game.level];
    $('#levelLabel').textContent = `Level ${Game.level} / 3 · ${L ? L.name : ''}`;
    $('#addr').textContent = Game.state === 'intro' ? 'tab://new-tab' : (L ? L.url : '');
    [0, 1].forEach((i) => {
      const el = $('#frag' + (i + 1));
      const f = Game.fragments[i];
      el.classList.toggle('got', !!f);
      el.innerHTML = `${f ? '&#10022;' : '&#9671;'} Fragment ${i + 1}: <b>${f ? esc(f) : '???'}</b>`;
    });
    const hb = $('#hintBtn');
    hb.innerHTML = Game.hintSeen[Game.level - 1] ? '&#128161; Hint (seen) <kbd>H</kbd>' : '&#128161; Hint <kbd>H</kbd>';
    const playing = Game.state === 'playing';
    hb.disabled = !playing;
    $('#notesBtn').disabled = !playing;
  },

  renderObjective() {
    const el = $('#objective');
    let text;
    if (Game.state === 'intro') text = 'Read the briefing and press Start. The 05:00 clock starts then.';
    else if (Game.state === 'won') text = 'You escaped! Press Restart to play again.';
    else if (Game.state === 'timeout') text = 'Session expired. Press Restart to try again.';
    else {
      const inst = Game.inst[Game.level];
      text = inst && inst.objective ? inst.objective() : '';
    }
    if (el.textContent !== text) el.textContent = text;
  },

  renderTimer(force) {
    const ms = Game.timeLeftMs();
    const text = fmt(ms);
    if (!force && text === this.lastTimerText) return;
    this.lastTimerText = text;
    const t = $('#timer');
    t.innerHTML = `&#9201; ${text}`;
    t.setAttribute('aria-label', `Time remaining ${text}`);
    t.classList.toggle('low', ms <= 60000 && ms > 20000);
    t.classList.toggle('critical', ms <= 20000 && Game.state === 'playing');
  },

  toast(text, type = 'info') {
    const box = $('#toasts');
    const el = document.createElement('div');
    el.className = 'toast ' + type;
    el.textContent = text;
    box.appendChild(el);
    while (box.children.length > 3) box.firstChild.remove();
    setTimeout(() => el.remove(), 3600);
  },

  showEnd(kind) {
    const s = Game.stats;
    const card = $('#endCard');
    if (kind === 'won') {
      const left = Game.frozenMs;
      const used = TOTAL_MS - left;
      let rank, eyebrow;
      if (s.hints === 0 && s.wrong === 0 && s.adHits + s.falls === 0) { rank = 'Flawless Logout'; eyebrow = '// perfect exit'; }
      else if (s.hints === 0) { rank = 'Clean Logout'; eyebrow = '// no hints needed'; }
      else if (s.adHits + s.falls >= 4) { rank = 'Bruised but Free'; eyebrow = '// escaped with scars'; }
      else if (s.hints >= 2) { rank = 'Guided Exit'; eyebrow = '// escaped with help'; }
      else { rank = 'Logged Out'; eyebrow = '// session closed'; }
      const lines = [];
      lines.push(`You restored the tab's history and remembered <b>${esc(Game.fragments[0])}</b>. You decoded what the robots hid and found <b>${esc(Game.fragments[1])}</b>. Then you typed the one address the browser could not refuse: <b class="mono">tab://exit/logout</b>.`);
      lines.push('The address bar turns green. For the first time all day, the last tab <b>closes</b>.');
      if (s.loops > 0) lines.push(`Before that, you tried the fake exits ${s.loops} time${s.loops > 1 ? 's' : ''}: every one led back to the same page. You learned the loop the hard way.`);
      else lines.push('You never fell for a fake exit. You knew the only way out was to <i>log out</i>.');
      if (s.adHits > 0) lines.push(`Pop-up ads caught you ${s.adHits} time${s.adHits > 1 ? 's' : ''}. A few of them may have followed you home.`);
      if (s.falls > 0) lines.push(`You fell through a 404 ${s.falls} time${s.falls > 1 ? 's' : ''}, but you kept getting back up.`);
      if (s.hints === 0) lines.push('You never asked for a hint. The internet will remember you… but it can no longer hold you.');
      else lines.push(`You used ${s.hints} hint${s.hints > 1 ? 's' : ''}. Asking for directions is still escaping.`);
      $('#endEyebrow').textContent = eyebrow;
      $('#endTitle').textContent = `You escaped: ${rank}`;
      $('#endBody').innerHTML = `
        <div class="stats">
          <div><b>${fmt(left)}</b><span>time left (clock stopped)</span></div>
          <div><b>${fmt(used)}</b><span>escape time</span></div>
          <div><b>${s.hints}</b><span>hints used</span></div>
          <div><b>${s.wrong}</b><span>wrong answers</span></div>
          <div><b>${s.adHits + s.falls}</b><span>ads hit + falls</span></div>
          <div><b>${s.packetTotal ? Math.round((100 * s.packets) / s.packetTotal) : 0}%</b><span>cache data recovered</span></div>
        </div>
        ${lines.map((l) => `<p class="story">${l}</p>`).join('')}`;
      card.style.borderColor = 'var(--good)';
    } else {
      const got = Game.fragments.filter(Boolean).length;
      $('#endEyebrow').textContent = '// 00:00 · session expired';
      $('#endTitle').textContent = 'Timed out: the tab reloads forever';
      $('#endBody').innerHTML = `
        <p class="story">The clock hits zero. The page flickers, reloads… and reloads again. Pointer is cached in the last tab, one more copy in an endless history.</p>
        <div class="stats">
          <div><b>${got} / 2</b><span>fragments recovered</span></div>
          <div><b>Level ${Game.level}</b><span>where the session ended</span></div>
          <div><b>${s.hints}</b><span>hints used</span></div>
        </div>
        <p class="muted">All puzzle actions are disabled. Press Restart to reset the clock, clear your fragments and try again.</p>`;
      card.style.borderColor = 'var(--bad)';
    }
    $('#endScreen').hidden = false;
    $('#restartBtn').focus();
  },
};

/* ------------------------------------------------------------------ */
/* Shared drawing helpers                                              */
/* ------------------------------------------------------------------ */
const Draw = {
  rr(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  },
  /** Pointer: the player character, a cursor arrow with a face. (x, y) is the centre. */
  pointer(ctx, x, y, size, opts = {}) {
    const s = size / 40;
    ctx.save();
    ctx.translate(x, y);
    if (opts.flip) ctx.scale(-1, 1);
    ctx.scale(s, s);
    ctx.translate(-14, -20);
    if (opts.blink) ctx.globalAlpha = 0.4;
    ctx.beginPath();
    ctx.moveTo(0, 0); ctx.lineTo(0, 34); ctx.lineTo(9, 26); ctx.lineTo(15, 40);
    ctx.lineTo(21, 37); ctx.lineTo(15, 24); ctx.lineTo(27, 24); ctx.closePath();
    ctx.fillStyle = '#f8fafc';
    ctx.strokeStyle = '#0b1020';
    ctx.lineWidth = 2.5;
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#0b1020';
    ctx.beginPath(); ctx.arc(6, 15, 2.2, 0, Math.PI * 2); ctx.arc(12, 17, 2.2, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  },
  label(ctx, text, x, y, opts = {}) {
    ctx.save();
    ctx.font = `${opts.weight || 600} ${opts.size || 14}px system-ui, sans-serif`;
    ctx.textAlign = opts.align || 'center';
    ctx.textBaseline = 'middle';
    if (opts.bg) {
      const w = ctx.measureText(text).width + 12;
      ctx.fillStyle = opts.bg;
      const left = opts.align === 'left' ? x - 6 : x - w / 2;
      Draw.rr(ctx, left, y - (opts.size || 14) * 0.8, w, (opts.size || 14) * 1.6, 6);
      ctx.fill();
    }
    ctx.fillStyle = opts.color || '#e8ecf8';
    ctx.fillText(text, x, y);
    ctx.restore();
  },
};

/* ------------------------------------------------------------------ */
/* Boot: events + loop                                                 */
/* ------------------------------------------------------------------ */
function boot() {
  const canvas = $('#game');
  const ctx = canvas.getContext('2d');
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = W * dpr;
  canvas.height = H * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  $('#startBtn').addEventListener('click', () => Game.start());
  $('#restartBtn').addEventListener('click', () => Game.restart());
  $('#hintBtn').addEventListener('click', () => Game.showHint());
  $('#notesBtn').addEventListener('click', () => Game.showNotes());
  $('#panelClose').addEventListener('click', () => Game.closePanel());

  $('#tabs').addEventListener('click', (e) => {
    const tab = e.target.closest('.tab');
    if (!tab || Game.state !== 'playing') return;
    const n = +tab.dataset.level;
    if (n > Game.unlocked) { UI.toast(`Level ${n} is locked. Solve Level ${Game.unlocked} first.`, 'bad'); return; }
    Game.enterLevel(n);
  });

  // Fake exits in the browser chrome: every exit leads back to the same page.
  const fakeExit = (msg) => {
    if (Game.state !== 'playing') return;
    Game.stats.loops++;
    UI.toast(msg, 'info');
    const b = $('.browser');
    b.classList.remove('shake'); void b.offsetWidth; b.classList.add('shake');
  };
  $('#fakeClose').addEventListener('click', () => fakeExit('You close the tab… it reopens instantly. Same page.'));
  $('#fakeBack').addEventListener('click', () => fakeExit('Back… leads right back here.'));
  $('#fakeReload').addEventListener('click', () => fakeExit('Reloaded. Still here. Still stuck.'));

  // Keyboard
  window.addEventListener('keydown', (e) => {
    const tag = (e.target.tagName || '').toLowerCase();
    const typing = tag === 'input' || tag === 'textarea';
    if (e.key === 'Escape') { if (Game.panelOpen) { e.preventDefault(); Game.closePanel(); } return; }
    if (typing || Game.panelOpen) return;
    if (Game.state !== 'playing') return;
    if (e.key === 'h' || e.key === 'H') { Game.showHint(); return; }
    if (e.key === 'n' || e.key === 'N') { Game.showNotes(); return; }
    const k = KEYMAP[e.key];
    if (!k) return;
    // Let Enter/Space activate focused buttons normally.
    if ((e.key === 'Enter' || e.key === ' ') && tag === 'button') return;
    e.preventDefault();
    Input.press(k);
  });
  window.addEventListener('keyup', (e) => { const k = KEYMAP[e.key]; if (k) Input.release(k); });
  window.addEventListener('blur', () => Input.clear());

  // Touch / pointer pad
  document.querySelectorAll('.pad').forEach((btn) => {
    const k = btn.dataset.key;
    const down = (e) => { e.preventDefault(); if (Game.state !== 'playing' || Game.panelOpen) return; btn.classList.add('active'); Input.press(k); };
    const up = (e) => { e.preventDefault(); btn.classList.remove('active'); Input.release(k); };
    btn.addEventListener('pointerdown', down);
    btn.addEventListener('pointerup', up);
    btn.addEventListener('pointerleave', up);
    btn.addEventListener('pointercancel', up);
    btn.addEventListener('contextmenu', (e) => e.preventDefault());
  });

  Game.resetRun();

  let last = performance.now();
  let objTimer = 0;
  function frame(t) {
    const dt = Math.min(0.05, (t - last) / 1000);
    last = t;
    Game.live(); // fires the timeout as soon as the clock reaches zero
    const inst = Game.inst[Game.level];
    if (Game.state === 'playing' && !Game.panelOpen && inst) inst.update(dt);
    Input.pressed.clear();
    ctx.clearRect(0, 0, W, H);
    if (inst) inst.draw(ctx, t / 1000);
    else drawIdle(ctx, t / 1000);
    UI.renderTimer(false);
    if ((objTimer += dt) > 0.2) { objTimer = 0; UI.renderObjective(); }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  // Backup tick in case animation frames are throttled (e.g. background tab).
  setInterval(() => { Game.live(); UI.renderTimer(false); }, 250);
}

function drawIdle(ctx, t) {
  ctx.fillStyle = '#060a16';
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = 'rgba(94,234,212,.08)';
  for (let x = 0; x < W; x += 40) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
  for (let y = 0; y < H; y += 40) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
  Draw.label(ctx, 'tab://new-tab', W / 2, H / 2 - 60, { size: 22, color: '#5eead4' });
  Draw.pointer(ctx, W / 2, H / 2 + 10 + Math.sin(t * 2) * 8, 70);
  Draw.label(ctx, 'This tab will not close.', W / 2, H / 2 + 90, { size: 18, color: '#9aa6c8' });
}

window.addEventListener('load', boot);
