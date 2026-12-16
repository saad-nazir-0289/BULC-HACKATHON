/* Level 3: Firewall. Top-down server room with two puzzles that build on each other.
 * 1) LOGIC: a firewall circuit (4 input bits → 3 gates → output) blocks the address bar.
 *    Each run builds a new random circuit with exactly ONE input pattern that outputs 1,
 *    so it can be solved by reasoning backwards from the output. A wrong RUN costs time.
 * 2) COMBINE: an access.log hidden behind a server rack gives each fragment's packet
 *    sequence number, which sets the order of the two fragments in the exit URL.
 * Red error ports (✕, ←, 🏠) are fake exits that loop the player back. */
'use strict';

Levels[3] = {
  name: 'Firewall',
  icon: '🌐',
  url: 'tab://firewall/',
  hint: '🛡 Work backwards from OUT: <b>AND</b> needs both inputs = 1, <b>NOR</b> needs both = 0.<br>📄 A log behind a server rack gives the packet order.',
  create() { return createLevel3(); },
};

const GATES = {
  AND: { f: (a, b) => a & b, tip: 'both 1' },
  OR: { f: (a, b) => a | b, tip: 'any 1' },
  XOR: { f: (a, b) => a ^ b, tip: 'different' },
  NAND: { f: (a, b) => 1 - (a & b), tip: 'not both 1' },
  NOR: { f: (a, b) => 1 - (a | b), tip: 'both 0' },
};

/** Random circuit OUT = op3( op1(A,B), op2(C,D) ) with optional NOT on inputs and exactly one solution. */
function makeCircuit() {
  const names = Object.keys(GATES);
  for (;;) {
    const c = { neg: [0, 1, 2, 3].map(() => Math.random() < 0.35), ops: [pick(names), pick(names), pick(names)] };
    const sols = [];
    for (let m = 0; m < 16; m++) {
      const bits = [3, 2, 1, 0].map((s) => (m >> s) & 1);
      if (evalCircuit(c, bits)) sols.push(bits);
    }
    const nNeg = c.neg.filter(Boolean).length;
    if (sols.length === 1 && nNeg >= 1 && nNeg <= 2 && c.ops[0] !== c.ops[1]) return { ...c, sol: sols[0] };
  }
}
function evalCircuit(c, bits) {
  const v = bits.map((b, i) => (c.neg[i] ? 1 - b : b));
  return GATES[c.ops[2]].f(GATES[c.ops[0]].f(v[0], v[1]), GATES[c.ops[1]].f(v[2], v[3]));
}

function createLevel3() {
  const ROOM = { x: 20, y: 110, w: 920, h: 410 };
  const SPEED = 260;
  const START = { x: 466, y: 200 };
  const run = Game.run;
  const order = run.l1First ? [0, 1] : [1, 0]; // fragment index for URL slot 1, slot 2
  const circuit = makeCircuit();
  const hit = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

  const SLOTS = shuffle([{ x: 60, y: 370 }, { x: 740, y: 370 }, { x: 360, y: 300 }, { x: 680, y: 250 }, { x: 120, y: 240 }, { x: 430, y: 410 }]);
  const RACKS = shuffle([
    { label: '🖥 web-01', w: 160, h: 54 },
    { label: '🗄 db-02', w: 140, h: 58 },
    { label: '📦 cache-03', w: 180, h: 50 },
    { label: '🗑 /tmp', w: 120, h: 56 },
  ]);
  const obstacles = RACKS.map((f, i) => ({ ...f, x: Math.min(SLOTS[i].x, ROOM.x + ROOM.w - f.w - 4), y: SLOTS[i].y }));
  const term = { x: SLOTS[4].x + 30, y: SLOTS[4].y, w: 70, h: 56 };

  const urlBar = { x: rand(200, 300), y: 112, w: 440, h: 40 };
  // the firewall: a U-shaped wall around the address bar, solid until the circuit outputs 1
  const fx0 = urlBar.x - 30, fx1 = urlBar.x + urlBar.w + 30;
  const wall = [
    { x: fx0, y: ROOM.y, w: 16, h: 74 },
    { x: fx1 - 16, y: ROOM.y, w: 16, h: 74 },
    { x: fx0, y: ROOM.y + 58, w: fx1 - fx0, h: 16 },
  ];
  const fakeExits = [
    { icon: '✕', x: rand(0, 1) ? 880 : 34, y: 124, w: 44, h: 44 },
    rand(0, 1) ? { icon: '←', x: 20, y: rand(200, 300), w: 36, h: 90 } : { icon: '←', x: 904, y: rand(200, 300), w: 36, h: 90 },
    { icon: '🏠', x: rand(0, 1) ? rand(220, 330) : rand(600, 660), y: 484, w: 80, h: 36 },
  ];

  // the log hides just below one of the racks, never on a fake exit or the terminal
  let note = null;
  for (const o of shuffle(obstacles.slice())) {
    const n = { x: o.x + rand(10, o.w - 50), y: o.y + o.h + 4, w: 38, h: 38 };
    if (n.y + n.h < ROOM.y + ROOM.h && !fakeExits.some((f) => hit(n, f)) && !hit(n, { x: term.x - 10, y: term.y - 10, w: term.w + 20, h: term.h + 30 }) && !obstacles.some((q) => hit(n, q))) { note = n; break; }
  }
  if (!note) note = { x: ROOM.x + 60, y: ROOM.y + 90, w: 38, h: 38 };

  const decoys = shuffle(['HOME', 'BACK', 'TAB', 'WWW', 'NEW']).slice(0, 2);
  const chips = shuffle([
    { text: Game.fragments[0], icon: '🍪', real: 0 },
    { text: Game.fragments[1], icon: '🤖', real: 1 },
    ...decoys.map((d) => ({ text: d, icon: '🔗', real: -1 })),
  ]);
  const logLines = shuffle([0, 1, 2]);
  const p = { x: START.x, y: START.y, w: 28, h: 36, flip: false };
  let readNote = false, fwOpen = false, over = new Set(), sockets = [], layer = null;
  const bits = [0, 0, 0, 0];

  const blocked = (r) => obstacles.some((o) => hit(r, o)) || hit(r, term) || (!fwOpen && wall.some((w) => hit(r, w)));

  function loopBack(icon) {
    Game.stats.loops++;
    FX.burst(p.x + 14, p.y + 18, PAL.red, 30);
    Object.assign(p, { x: START.x, y: START.y });
    FX.burst(p.x + 14, p.y + 18, PAL.teal, 30);
    FX.pop(p.x + 14, p.y - 10, '↻', PAL.red);
    FX.kick(8); Sound.loop();
    UI.toast(`${icon} … ↻ same page`, 'info');
  }

  /* ---------- access.log (hidden clue) ---------- */
  function logHtml() {
    const fr = (i) => `${i === 0 ? '🍪' : '🤖'} <b>${esc(Game.fragments[i] || '???')}</b>`;
    const all = [
      `<span class="ok">RECV</span> seq=${order.indexOf(0) + 1} ${fr(0)}`,
      `<span class="ok">RECV</span> seq=${order.indexOf(1) + 1} ${fr(1)}`,
      `<span class="bad">DROP</span> seq=0 🔗 ${esc(decoys[0])}`,
    ];
    return `<div class="term-log mono"><div class="muted">$ cat access.log</div>${logLines.map((i) => `<div>${all[i]}</div>`).join('')}<div class="muted"># exit = tab://exit/ + seq1 + seq2</div></div>`;
  }
  function openNote() {
    if (!readNote) { readNote = true; Sound.clue(); FX.burst(note.x + 19, note.y + 19, PAL.teal, 30); }
    const [a, b] = order.map((i) => (i === 0 ? '🍪' : '🤖'));
    Game.addNote(3, 'log', `📄 access.log: ${a} first, then ${b}`);
    Game.infoPanel('📄 access.log', logHtml(), 'OK');
  }

  /* ---------- firewall circuit (logic puzzle) ---------- */
  function circuitSvg() {
    const IY = [34, 80, 140, 186], ink = '#4a2c1f';
    const nm = (i) => `${circuit.neg[i] ? 'NOT ' : ''}${'ABCD'[i]}`;
    let s = `<svg class="circuit" viewBox="0 0 420 220" role="img" aria-label="OUT = ${circuit.ops[2]} of ( ${circuit.ops[0]} of ${nm(0)}, ${nm(1)} ) and ( ${circuit.ops[1]} of ${nm(2)}, ${nm(3)} )">`;
    const wire = (d, on) => `<path d="${d}" fill="none" stroke="${on ? '#2fb3a0' : ink}" stroke-width="${on ? 5 : 3}" stroke-linecap="round" stroke-linejoin="round"/>`;
    const gate = (x, y, w, h, t) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="12" fill="#fff7ea" stroke="${ink}" stroke-width="3"/><text x="${x + w / 2}" y="${y + h / 2 + 7}" text-anchor="middle" class="g">${t}</text>`;
    IY.forEach((y, i) => {
      const ty = i % 2 === 0 ? y + 12 : y - 12;
      s += wire(`M40 ${y} H128 V${ty} H150`, bits[i]);
    });
    s += wire('M232 57 H252 V96 H272', 0) + wire('M232 163 H252 V124 H272', 0) + wire('M354 110 H376', fwOpen);
    IY.forEach((y, i) => {
      if (circuit.neg[i]) s += `<rect x="62" y="${y - 13}" width="52" height="26" rx="7" fill="#ffe2e0" stroke="#d9483b" stroke-width="2.5"/><text x="88" y="${y + 6}" text-anchor="middle" class="n">NOT</text>`;
      s += `<circle cx="24" cy="${y}" r="18" fill="${bits[i] ? '#2fb3a0' : '#fff'}" stroke="${ink}" stroke-width="3"/><text x="24" y="${y + 7}" text-anchor="middle" class="i" fill="${bits[i] ? '#fff' : ink}">${'ABCD'[i]}</text>`;
    });
    s += gate(150, 26, 82, 62, circuit.ops[0]) + gate(150, 132, 82, 62, circuit.ops[1]) + gate(272, 80, 82, 60, circuit.ops[2]);
    s += `<text x="398" y="119" text-anchor="middle" font-size="26">${fwOpen ? '🔓' : '🔒'}</text></svg>`;
    return s;
  }
  function renderFw(body, feedback, kind) {
    const used = [...new Set(circuit.ops)];
    const legend = used.map((o) => `<span class="pill"><b class="mono">${o}</b> ${GATES[o].tip}</span>`).join('') +
      (circuit.neg.some(Boolean) ? '<span class="pill"><b class="mono">NOT</b> flips</span>' : '');
    body.innerHTML = `
      <p class="center fw-goal">Set the inputs so <b class="mono">OUT = 1</b></p>
      <div class="fw-grid">${circuitSvg()}<div class="fw-side">
      <div class="bits">${bits.map((b, i) => `<button type="button" class="bit ${b ? 'on' : ''}" data-bit="${i}" aria-pressed="${!!b}" aria-label="Input ${'ABCD'[i]} is ${b}" ${fwOpen ? 'disabled' : ''}><small>${'ABCD'[i]}</small>${b}</button>`).join('')}</div>
      <div class="legend">${legend}</div>
      <div class="row center"><button class="btn primary big-go" type="button" data-run ${fwOpen ? 'disabled' : ''}>▶ RUN</button></div>
      <p class="feedback ${kind || ''}" role="alert">${feedback || ''}</p></div></div>`;
    body.onclick = (e) => {
      const b = e.target.closest('button');
      if (!b || !Game.live() || fwOpen) return;
      if (b.dataset.bit !== undefined) { bits[+b.dataset.bit] ^= 1; Sound.click(); renderFw(body); body.querySelector(`[data-bit="${b.dataset.bit}"]`).focus(); }
      else if ('run' in b.dataset) runFw(body);
    };
  }
  function runFw(body) {
    if (!Game.live()) return;
    if (evalCircuit(circuit, bits)) {
      fwOpen = true;
      Sound.clue();
      Game.addNote(3, 'fw', `🛡 firewall: A B C D = <span class="mono">${bits.join(' ')}</span>`);
      renderFw(body, '✓ OUT = 1 · firewall down', 'good');
      FX.burst(urlBar.x + urlBar.w / 2, urlBar.y + 60, PAL.teal, 70, 360);
      UI.toast('🛡 Firewall down · address bar open', 'good');
      setTimeout(() => { if (Game.live() && Game.panelOpen) Game.closePanel(); }, 900);
      return;
    }
    Game.wrong(5);
    if (Game.live()) renderFw(body, 'OUT = 0 · access denied (−5s)', 'bad');
  }
  function openFw() {
    Game.openPanel('🛡 Firewall', '', { onOpen: (b) => renderFw(b, fwOpen ? '✓ already open' : '', fwOpen ? 'good' : '') });
  }

  /* ---------- address bar (combine both fragments) ---------- */
  function openUrl() {
    Game.openPanel('🌐 Address bar', '', { onOpen: (b) => renderUrl(b, '') });
  }
  function renderUrl(body, feedback, kind) {
    const sock = [0, 1].map((i) => {
      const c = sockets[i];
      return `<button type="button" class="socket ${c ? 'filled' : ''}" data-sock="${i}" aria-label="Slot ${i + 1}: ${c ? c.text : 'empty'}">${c ? `${c.icon} ${esc(c.text)}` : '＿＿'}</button>`;
    }).join('');
    const chipHtml = chips.map((c, i) => `<button type="button" class="url-chip" data-chip="${i}" ${sockets.includes(c) ? 'disabled' : ''}>${c.icon} <b>${esc(c.text)}</b></button>`).join('');
    body.innerHTML = `
      ${readNote ? logHtml() : '<p class="center muted">📄 No packet log found yet…</p>'}
      <div class="urlrow"><span class="prefix mono">tab://exit/</span>${sock}</div>
      <div class="chips center">${chipHtml}</div>
      <div class="row center">
        <button class="btn ghost" type="button" data-clear>↺</button>
        <button class="btn primary big-go" type="button" data-go ${sockets.length === 2 ? '' : 'disabled'}>Go ➜</button>
      </div>
      <p class="feedback ${kind || ''}" role="alert">${feedback || ''}</p>`;
    body.onclick = (e) => {
      const b = e.target.closest('button');
      if (!b || !Game.live()) return;
      if (b.dataset.chip !== undefined) {
        const c = chips[+b.dataset.chip];
        if (sockets.length < 2 && !sockets.includes(c)) { sockets.push(c); Sound.click(); renderUrl(body); const n = body.querySelector(sockets.length === 2 ? '[data-go]' : '.url-chip:not(:disabled)'); if (n) n.focus(); }
      } else if (b.dataset.sock !== undefined) { sockets.splice(+b.dataset.sock, 1); renderUrl(body); }
      else if ('clear' in b.dataset) { sockets = []; renderUrl(body); }
      else if ('go' in b.dataset) submit(body);
    };
  }
  function submit(body) {
    if (!Game.live()) return; // after 00:00 nothing can win
    const typed = sockets.map((c) => c.text).join('');
    if (typed === run.answer) { Game.win(); return; }
    const msg = sockets.some((c) => c.real < 0) ? '404 · that packet was dropped' : '404 · wrong packet order';
    sockets = [];
    Game.wrong(10);
    if (Game.live()) renderUrl(body, `${msg} (−10s)`, 'bad');
  }

  return {
    _debug: () => ({ p, note, term, urlBar, fakeExits, chips, order, circuit, openFw: () => { fwOpen = true; } }),
    objective() {
      if (!fwOpen) return `🛡 Hack the firewall: <b>OUT = 1</b>${readNote ? '' : ' &nbsp;·&nbsp; 📄 find the log'} &nbsp;·&nbsp; <span class="muted">red ports are fake</span>`;
      return readNote ? '🌐 Address bar open · build the exit URL' : '🌐 Address bar open &nbsp;·&nbsp; 📄 find the packet log';
    },

    update(dt) {
      const d = { x: (Input.held.right ? 1 : 0) - (Input.held.left ? 1 : 0), y: (Input.held.down ? 1 : 0) - (Input.held.up ? 1 : 0) };
      const len = Math.hypot(d.x, d.y) || 1;
      if (d.x) p.flip = d.x < 0;
      const nx = Math.max(ROOM.x, Math.min(ROOM.x + ROOM.w - p.w, p.x + (d.x / len) * SPEED * dt));
      if (!blocked({ ...p, x: nx })) p.x = nx;
      const ny = Math.max(ROOM.y, Math.min(ROOM.y + ROOM.h - p.h, p.y + (d.y / len) * SPEED * dt));
      if (!blocked({ ...p, y: ny })) p.y = ny;

      for (const f of fakeExits) if (hit(p, f)) { loopBack(f.icon); return; }
      const nowOver = new Set();
      const zones = [
        ['note', note, openNote],
        ['term', { x: term.x - 8, y: term.y - 8, w: term.w + 16, h: term.h + 16 }, openFw],
        ['url', { ...urlBar, h: urlBar.h + 6 }, openUrl],
      ];
      for (const [k, r, fn] of zones) {
        if (k === 'url' && !fwOpen) continue;
        if (hit(p, r)) { nowOver.add(k); if (!over.has(k)) { over = nowOver; fn(); return; } }
      }
      if (Input.pressed.has('action')) for (const [k, , fn] of zones) if (nowOver.has(k)) { fn(); break; }
      over = nowOver;
    },

    draw(ctx, t) {
      if (!layer) {
        layer = Draw.layer(W, H, (g) => {
          // ceiling: a row of server racks
          g.fillStyle = '#231b33'; g.fillRect(0, 0, W, ROOM.y);
          for (let x = 0; x < W; x += 48) { g.fillStyle = '#2e2444'; g.fillRect(x + 4, 8, 40, 92); g.fillStyle = '#3b3058'; for (let y = 16; y < 92; y += 12) g.fillRect(x + 8, y, 32, 6); }
          g.fillStyle = 'rgba(35,27,51,.75)'; g.fillRect(0, 0, W, ROOM.y);
          Draw.label(g, 'FIREWALL', W / 2, 30, { size: 28, color: '#7ff0dc', outline: '#120c1c', outlineW: 6, pixel: true });
          // floor: raised-floor tiles with a teal grid
          g.fillStyle = '#2c2440'; g.fillRect(ROOM.x, ROOM.y, ROOM.w, ROOM.h);
          for (let y = ROOM.y; y < ROOM.y + ROOM.h; y += 40) for (let x = ROOM.x; x < ROOM.x + ROOM.w; x += 40) {
            g.fillStyle = ((x + y) / 40) % 2 ? '#352b4e' : '#30274a'; g.fillRect(x + 1, y + 1, 38, 38);
            g.fillStyle = 'rgba(47,179,160,.18)'; g.fillRect(x, y, 40, 1); g.fillRect(x, y, 1, 40);
          }
          // circuit traces on the floor
          g.strokeStyle = 'rgba(47,179,160,.25)'; g.lineWidth = 3;
          for (let i = 0; i < 9; i++) {
            const y = ROOM.y + 90 + ((i * 97) % (ROOM.h - 120)), x = ROOM.x + ((i * 211) % (ROOM.w - 200));
            g.beginPath(); g.moveTo(x, y); g.lineTo(x + 80, y); g.lineTo(x + 110, y + 30); g.lineTo(x + 190, y + 30); g.stroke();
            g.fillStyle = 'rgba(47,179,160,.4)'; g.fillRect(x + 186, y + 26, 8, 8);
          }
          g.strokeStyle = '#120c1c'; g.lineWidth = 6; g.strokeRect(ROOM.x - 3, ROOM.y - 3, ROOM.w + 6, ROOM.h + 6);
          // server racks
          for (const o of obstacles) {
            g.fillStyle = '#120c1c'; Draw.rr(g, o.x, o.y + 6, o.w, o.h, 8); g.fill();
            g.fillStyle = '#4a3f63'; Draw.rr(g, o.x, o.y, o.w, o.h, 8); g.fill();
            g.fillStyle = '#5c5078'; g.fillRect(o.x + 6, o.y + 5, o.w - 12, 4);
            for (let x = o.x + 10; x < o.x + o.w - 10; x += 12) { g.fillStyle = '#2a2238'; g.fillRect(x, o.y + o.h - 12, 8, 5); }
            Draw.label(g, o.label, o.x + o.w / 2 - 12, o.y + o.h / 2 + 1, { size: 16, color: '#fff', outline: '#120c1c', outlineW: 4 });
          }
          // fake exits: red error ports
          for (const f of fakeExits) {
            g.fillStyle = 'rgba(217,72,59,.28)'; Draw.rr(g, f.x, f.y, f.w, f.h, 8); g.fill();
            g.strokeStyle = PAL.red; g.lineWidth = 3; g.setLineDash([6, 4]); g.stroke(); g.setLineDash([]);
            Draw.label(g, f.icon, f.x + f.w / 2, f.y + f.h / 2, { size: 20, color: '#fff', outline: PAL.red, outlineW: 4 });
          }
          Draw.glow(g, 'rgba(47,179,160,.5)', urlBar.x + urlBar.w / 2, urlBar.y + 22, 220);
          Draw.overlay(g);
        });
      }
      ctx.drawImage(layer, 0, 0, W, H);
      const pulse = 0.5 + 0.5 * Math.sin(t * 3);
      Draw.label(ctx, `🍪 ${Game.fragments[0] || '???'}`, W / 2 - 110, 78, { size: 19, color: PAL.ink, bg: PAL.paper, border: PAL.orange });
      Draw.label(ctx, `🤖 ${Game.fragments[1] || '???'}`, W / 2 + 110, 78, { size: 19, color: PAL.ink, bg: PAL.paper, border: PAL.purple });
      // blinking rack LEDs (a few rects per rack)
      obstacles.forEach((o, i) => {
        for (let k = 0; k < 3; k++) { const on = Math.sin(t * (3 + k) + i * 2 + k) > 0; ctx.fillStyle = on ? (k === 2 ? '#ff6b5e' : '#57f2c9') : '#2a2238'; ctx.fillRect(o.x + o.w - 14 - k * 9, o.y + o.h / 2 - 3, 5, 6); }
      });
      // the address bar: the only real exit
      ctx.fillStyle = '#120c1c'; Draw.rr(ctx, urlBar.x, urlBar.y + 8, urlBar.w, urlBar.h - 4, 18); ctx.fill();
      ctx.fillStyle = PAL.paper; Draw.rr(ctx, urlBar.x, urlBar.y + 4, urlBar.w, urlBar.h - 4, 18); ctx.fill();
      ctx.strokeStyle = fwOpen ? PAL.teal : '#9a8cb5'; ctx.lineWidth = fwOpen ? 3 + 2 * pulse : 3; ctx.stroke();
      Draw.label(ctx, `🌐 tab://exit/${Math.floor(t * 2) % 2 ? '▌' : ''}`, urlBar.x + 20, urlBar.y + 23, { size: 17, color: PAL.ink, align: 'left', mono: true });
      // firewall wall
      if (!fwOpen) {
        const flick = Math.floor(t * 3) % 2;
        for (const w of wall) {
          ctx.fillStyle = '#5e1713'; ctx.fillRect(w.x, w.y, w.w, w.h);
          ctx.fillStyle = flick ? '#e0523f' : '#c8402f';
          for (let y = w.y + 2, r = 0; y < w.y + w.h - 3; y += 8, r++) for (let x = w.x + 2 + (r % 2 ? 7 : 0); x < w.x + w.w - 3; x += 16) ctx.fillRect(x, y, Math.min(13, w.x + w.w - 2 - x), 5);
        }
        Draw.label(ctx, '🛡 FIREWALL · OUT = 0', (fx0 + fx1) / 2, ROOM.y + 66, { size: 14, color: '#fff', bg: '#7a1f1a', border: '#ff8a7a', mono: true });
      } else {
        ctx.strokeStyle = 'rgba(87,242,201,.75)'; ctx.lineWidth = 2; ctx.setLineDash([8, 6]);
        ctx.strokeRect(fx0, ROOM.y, fx1 - fx0, 74); ctx.setLineDash([]);
      }
      // firewall terminal
      Draw.station(ctx, term.x, term.y, term.w, term.h, '🛡', PAL.red, t, fwOpen);
      Draw.label(ctx, fwOpen ? 'OUT=1' : 'OUT=0', term.x + term.w / 2, term.y + term.h + 18, { size: 14, color: fwOpen ? '#57f2c9' : '#ff8a7a', outline: '#120c1c', outlineW: 4, mono: true });
      // packet log peeking out from behind a rack
      if (!readNote) Draw.glow(ctx, 'rgba(87,242,201,.8)', note.x + 19, note.y + 19, 34, 0.5 + 0.5 * pulse);
      ctx.save(); ctx.translate(note.x + 19, note.y + 19); ctx.rotate(-0.14);
      ctx.fillStyle = '#120c1c'; ctx.fillRect(-15, -16, 34, 38);
      ctx.fillStyle = readNote ? '#c5e478' : '#f8ecd6'; ctx.fillRect(-17, -19, 34, 38);
      ctx.fillStyle = '#2fb3a0'; ctx.fillRect(-11, -11, 22, 3);
      ctx.fillStyle = '#4a2c1f'; ctx.fillRect(-11, -4, 17, 3); ctx.fillRect(-11, 3, 20, 3); ctx.fillRect(-11, 10, 12, 3);
      ctx.restore();
      Draw.pointer(ctx, p.x + p.w / 2, p.y + p.h / 2, 42, { flip: p.flip });
    },
  };
}
