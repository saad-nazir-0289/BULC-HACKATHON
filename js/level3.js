/* Level 3: Firewall. Sakura courtyard, top-down. Two steps that build on each other:
 * 1) SEQUENCE: a red 🔥 firewall fence surrounds the address bar. Three stone lanterns
 *    (ports) stand in the courtyard; touching them in the right order shuts the firewall.
 *    The order is written on a 📜 scroll hidden just below one of the crates.
 * 2) COMBINE: the same scroll shows which fragment goes first in the exit address.
 * Each run: crates, lanterns, scroll and fake exits move, and both orders are random.
 * Red torii gates (✕, ←, 🏠) are fake exits that loop the player back to the middle. */
'use strict';

Levels[3] = {
  name: 'Firewall',
  icon: '🌐',
  url: 'tab://firewall/',
  hint: '🔥 The firewall blocks the address bar.<br>📜 A scroll is hidden below a crate. It shows which 🏮 lanterns to touch, in order. Then walk into the address bar.',
  create() { return createLevel3(); },
};

const PORTS = [
  { sym: '▲', color: '#e0701f', name: 'orange triangle' },
  { sym: '●', color: '#2f7fd6', name: 'blue circle' },
  { sym: '■', color: '#2f9e5a', name: 'green square' },
];

function createLevel3() {
  const ROOM = { x: 20, y: 110, w: 920, h: 410 };
  const SPEED = 260;
  const START = { x: 466, y: 210 };
  const run = Game.run;
  const order = run.l1First ? [0, 1] : [1, 0]; // fragment index for URL slot 1, slot 2
  const hit = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  const grow = (r, m) => ({ x: r.x - m, y: r.y - m, w: r.w + 2 * m, h: r.h + 2 * m });

  const urlBar = { x: rand(200, 300), y: 112, w: 440, h: 40 };
  // firewall fence: a U shape around the address bar, solid until the lanterns are lit in order
  const fx0 = urlBar.x - 30, fx1 = urlBar.x + urlBar.w + 30;
  const wall = [
    { x: fx0, y: ROOM.y, w: 16, h: 76 },
    { x: fx1 - 16, y: ROOM.y, w: 16, h: 76 },
    { x: fx0, y: ROOM.y + 60, w: fx1 - fx0, h: 16 },
  ];
  const fakeExits = [
    { icon: '✕', x: rand(0, 1) ? 880 : 34, y: 124, w: 44, h: 44 },
    rand(0, 1) ? { icon: '←', x: 20, y: rand(220, 300), w: 36, h: 90 } : { icon: '←', x: 904, y: rand(220, 300), w: 36, h: 90 },
    { icon: '🏠', x: rand(0, 1) ? rand(200, 320) : rand(600, 680), y: 484, w: 80, h: 36 },
  ];

  const SLOTS = shuffle([{ x: 60, y: 380 }, { x: 740, y: 380 }, { x: 360, y: 320 }, { x: 680, y: 260 }, { x: 110, y: 240 }]);
  const FURN = shuffle([
    { label: '⬇ Downloads', w: 170, h: 46 },
    { label: '⚙ Settings', w: 140, h: 56 },
    { label: '🍪 Accept all?', w: 200, h: 44 },
    { label: '🗑 Trash', w: 110, h: 56 },
  ]);
  const obstacles = FURN.map((f, i) => ({ ...f, x: Math.min(SLOTS[i].x, ROOM.x + ROOM.w - f.w - 4), y: SLOTS[i].y }));

  // the scroll peeks out just below one crate
  let note = null;
  for (const o of shuffle(obstacles.slice())) {
    const n = { x: o.x + rand(10, o.w - 50), y: o.y + o.h + 4, w: 38, h: 38 };
    if (n.y + n.h < ROOM.y + ROOM.h && !fakeExits.some((f) => hit(n, grow(f, 6))) && !obstacles.some((q) => hit(n, q))) { note = n; break; }
  }
  if (!note) note = { x: ROOM.x + 60, y: ROOM.y + 100, w: 38, h: 38 };

  // three lantern "ports" in free spots
  const startBox = { x: START.x - 40, y: START.y - 30, w: 110, h: 100 };
  const lanterns = [];
  for (let tries = 0; lanterns.length < 3 && tries < 2000; tries++) {
    const l = { x: rand(ROOM.x + 20, ROOM.x + ROOM.w - 70), y: rand(ROOM.y + 100, ROOM.y + ROOM.h - 70), w: 44, h: 56 };
    const g = grow(l, 22);
    if (obstacles.some((o) => hit(g, o)) || fakeExits.some((f) => hit(g, f)) || hit(g, note) || hit(g, startBox) ||
        wall.some((w) => hit(g, w)) || lanterns.some((q) => hit(grow(q, 50), l))) continue;
    lanterns.push({ ...l, port: PORTS[lanterns.length], lit: false });
  }
  const seq = shuffle([0, 1, 2]); // lantern indices in the order to touch them

  const decoys = shuffle(['HOME', 'BACK', 'TAB', 'WWW', 'NEW']).slice(0, 2);
  const chips = shuffle([
    { text: Game.fragments[0], icon: '🍪', real: 0 },
    { text: Game.fragments[1], icon: '🤖', real: 1 },
    ...decoys.map((d) => ({ text: d, icon: '🔗', real: -1 })),
  ]);
  const p = { x: START.x, y: START.y, w: 28, h: 36, flip: false };
  let readNote = false, fwOpen = false, step = 0, over = new Set(), sockets = [], layer = null, lastBump = 0;

  const blocked = (r) => obstacles.some((o) => hit(r, o)) || (!fwOpen && wall.some((w) => hit(r, w)));

  function loopBack(icon) {
    Game.stats.loops++;
    FX.burst(p.x + 14, p.y + 18, PAL.red, 30);
    Object.assign(p, { x: START.x, y: START.y });
    FX.burst(p.x + 14, p.y + 18, PAL.petal, 30);
    FX.pop(p.x + 14, p.y - 10, '↻', PAL.red);
    FX.kick(8); Sound.loop();
    UI.toast(`${icon} … ↻ same page`, 'info');
  }

  const portTag = (i) => { const pt = lanterns[i].port; return `<span class="port" style="--c:${pt.color}" aria-label="${pt.name}">${pt.sym}</span>`; };
  const seqHtml = () => seq.map(portTag).join('<span class="arrow">➜</span>');
  const orderIcons = () => order.map((i) => (i === 0 ? '🍪' : '🤖'));

  /* ---------- the scroll (hidden clue) ---------- */
  function noteHtml() {
    const [a, b] = orderIcons();
    return `<div class="note-card">
      <div class="scroll-row"><span class="scroll-k">🔥 off</span><span class="scroll-v">🏮 ${seqHtml()}</span></div>
      <div class="scroll-row"><span class="scroll-k">🌐 exit</span><span class="scroll-v note-order"><span class="mono small">tab://exit/</span>${a}<b>+</b>${b}</span></div>
    </div>`;
  }
  function openNote() {
    if (!readNote) { readNote = true; Sound.clue(); FX.burst(note.x + 19, note.y + 19, PAL.petal, 30); }
    const [a, b] = orderIcons();
    Game.addNote(3, 'scroll', `📜 🏮 ${seq.map((i) => lanterns[i].port.sym).join(' → ')} · 🌐 ${a} + ${b}`);
    Game.infoPanel('📜 Scroll', noteHtml(), 'OK');
  }

  /* ---------- lanterns (shut the firewall) ---------- */
  function touchLantern(i) {
    const l = lanterns[i];
    if (fwOpen || l.lit) return;
    if (seq[step] === i) {
      l.lit = true; step++;
      Sound.beep(520 + step * 160, 0.12, 'triangle', 0.06);
      FX.burst(l.x + 22, l.y + 20, l.port.color, 26);
      if (step === 3) {
        fwOpen = true;
        Sound.good();
        FX.burst(urlBar.x + urlBar.w / 2, ROOM.y + 60, PAL.petal, 80, 380);
        FX.kick(6);
        UI.toast('🔥 Firewall down! Walk into the address bar', 'good');
      } else UI.toast(`🏮 ${step}/3`, 'info');
      return;
    }
    lanterns.forEach((q) => { q.lit = false; });
    step = 0;
    FX.burst(l.x + 22, l.y + 20, PAL.red, 30);
    Game.wrong(3);
    UI.toast(readNote ? '✖ Wrong lantern · all reset (−3s)' : '✖ Wrong lantern (−3s) · find the 📜 scroll first', 'bad');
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
    const [a, b] = orderIcons();
    body.innerHTML = `
      ${readNote ? `<p class="center note-order">${a}<b>+</b>${b}</p>` : '<p class="center muted">📜 The scroll shows the order…</p>'}
      <div class="urlrow"><span class="prefix mono">tab://exit/</span>${sock}</div>
      <div class="chips center">${chipHtml}</div>
      <div class="row center">
        <button class="btn ghost" type="button" data-clear>↺</button>
        <button class="btn primary big-go" type="button" data-go ${sockets.length === 2 ? '' : 'disabled'}>Go ➜</button>
      </div>
      <p class="feedback ${kind || ''}" role="alert">${feedback || ''}</p>`;
    body.onclick = (e) => {
      const btn = e.target.closest('button');
      if (!btn || !Game.live()) return;
      if (btn.dataset.chip !== undefined) {
        const c = chips[+btn.dataset.chip];
        if (sockets.length < 2 && !sockets.includes(c)) { sockets.push(c); Sound.click(); renderUrl(body); const n = body.querySelector(sockets.length === 2 ? '[data-go]' : '.url-chip:not(:disabled)'); if (n) n.focus(); }
      } else if (btn.dataset.sock !== undefined) { sockets.splice(+btn.dataset.sock, 1); renderUrl(body); }
      else if ('clear' in btn.dataset) { sockets = []; renderUrl(body); }
      else if ('go' in btn.dataset) submit(body);
    };
  }
  function submit(body) {
    if (!Game.live()) return; // after 00:00 nothing can win
    const typed = sockets.map((c) => c.text).join('');
    if (typed === run.answer) { Game.win(); return; }
    const msg = sockets.some((c) => c.real < 0) ? '404 · that’s not one of your fragments' : '404 · wrong order';
    sockets = [];
    Game.wrong(10);
    if (Game.live()) renderUrl(body, `${msg} (−10s)`, 'bad');
  }

  return {
    _debug: () => ({ p, note, lanterns, seq, urlBar, wall, fakeExits, chips, order, openFw: () => { fwOpen = true; } }),
    objective() {
      if (fwOpen) return '🌐 Firewall down! Walk into the <b>address bar</b> and build the exit';
      if (!readNote) return '🔥 A firewall blocks the exit &nbsp;·&nbsp; 📜 find the hidden <b>scroll</b> &nbsp;·&nbsp; <span class="muted">red gates are fake</span>';
      return `🏮 Touch the lanterns in order: <b>${seq.map((i, k) => `<span style="color:${lanterns[i].port.color}${k < step ? ';opacity:.45' : ''}">${lanterns[i].port.sym}</span>`).join(' ➜ ')}</b> &nbsp;(${step}/3)`;
    },

    update(dt) {
      const d = { x: (Input.held.right ? 1 : 0) - (Input.held.left ? 1 : 0), y: (Input.held.down ? 1 : 0) - (Input.held.up ? 1 : 0) };
      const len = Math.hypot(d.x, d.y) || 1;
      if (d.x) p.flip = d.x < 0;
      const nx = Math.max(ROOM.x, Math.min(ROOM.x + ROOM.w - p.w, p.x + (d.x / len) * SPEED * dt));
      const ny = Math.max(ROOM.y, Math.min(ROOM.y + ROOM.h - p.h, p.y + (d.y / len) * SPEED * dt));
      let bumped = false;
      if (!blocked({ ...p, x: nx })) p.x = nx; else if (!fwOpen && wall.some((w) => hit({ ...p, x: nx }, w))) bumped = true;
      if (!blocked({ ...p, y: ny })) p.y = ny; else if (!fwOpen && wall.some((w) => hit({ ...p, y: ny }, w))) bumped = true;
      if (bumped && performance.now() - lastBump > 3500) {
        lastBump = performance.now();
        Sound.bad();
        UI.toast(readNote ? '🔥 Firewall is on · touch the 🏮 lanterns in order' : '🔥 Firewall! Find the 📜 scroll to shut it down', 'bad');
      }

      for (const f of fakeExits) if (hit(p, f)) { loopBack(f.icon); return; }
      const nowOver = new Set();
      lanterns.forEach((l, i) => { if (hit(p, l)) { nowOver.add('l' + i); if (!over.has('l' + i)) touchLantern(i); } });
      if (hit(p, note)) { nowOver.add('note'); if (!over.has('note')) { over = nowOver; openNote(); return; } }
      if (fwOpen && hit(p, { ...urlBar, h: urlBar.h + 6 })) { nowOver.add('url'); if (!over.has('url')) { over = nowOver; openUrl(); return; } }
      if (Input.pressed.has('action')) { if (nowOver.has('note')) openNote(); else if (nowOver.has('url')) openUrl(); }
      over = nowOver;
    },

    draw(ctx, t) {
      if (!layer) {
        layer = Draw.layer(W, H, (g) => {
          Draw.sky(g, W, 110, { scenery: false });
          Draw.tree(g, 60, 112, 90); Draw.tree(g, 900, 112, 84);
          Draw.pagoda(g, 770, 22, 60, 86);
          Draw.label(g, 'THE LAST TAB', W / 2, 30, { size: 26, color: PAL.paper, outline: PAL.ink, outlineW: 6, pixel: true });
          // stone courtyard
          for (let y = ROOM.y; y < ROOM.y + ROOM.h; y += 40) for (let x = ROOM.x; x < ROOM.x + ROOM.w; x += 40) {
            g.fillStyle = ((x + y) / 40) % 2 ? '#e3cfa8' : '#dcc59b'; g.fillRect(x, y, 40, 40);
            g.fillStyle = 'rgba(122,90,63,.25)'; g.fillRect(x, y + 38, 40, 2); g.fillRect(x + 38, y, 2, 40);
          }
          for (let i = 0; i < 26; i++) Draw.petal(g, ROOM.x + ((i * 137) % ROOM.w), ROOM.y + ((i * 89) % ROOM.h), 4, i);
          g.strokeStyle = PAL.woodDark; g.lineWidth = 6; g.strokeRect(ROOM.x - 3, ROOM.y - 3, ROOM.w + 6, ROOM.h + 6);
          // furniture (wooden crates)
          for (const o of obstacles) {
            g.fillStyle = PAL.woodDark; Draw.rr(g, o.x, o.y + 6, o.w, o.h, 8); g.fill();
            g.fillStyle = PAL.woodLight; Draw.rr(g, o.x, o.y, o.w, o.h, 8); g.fill();
            g.fillStyle = 'rgba(91,52,38,.35)'; g.fillRect(o.x + 6, o.y + o.h / 2 - 1, o.w - 12, 2);
            Draw.label(g, o.label, o.x + o.w / 2, o.y + o.h / 2, { size: 15, color: PAL.paper, outline: PAL.woodDark, outlineW: 4 });
          }
          // fake exits: little red torii gates that lead nowhere
          for (const f of fakeExits) {
            g.fillStyle = 'rgba(217,72,59,.18)'; g.fillRect(f.x, f.y, f.w, f.h);
            Draw.torii(g, f.x + 2, f.y + 4, f.w - 4, f.h - 6);
            Draw.label(g, f.icon, f.x + f.w / 2, f.y + f.h / 2 + 4, { size: 18, color: '#fff', outline: PAL.red, outlineW: 4 });
          }
          Draw.glow(g, 'rgba(47,179,160,.55)', urlBar.x + urlBar.w / 2, urlBar.y + 22, 200);
          Draw.overlay(g);
        });
      }
      ctx.drawImage(layer, 0, 0, W, H);
      const pulse = 0.5 + 0.5 * Math.sin(t * 3);
      Draw.label(ctx, `🍪 ${Game.fragments[0] || '???'}`, W / 2 - 100, 76, { size: 20, color: PAL.ink, bg: PAL.paper, border: PAL.orange });
      Draw.label(ctx, `🤖 ${Game.fragments[1] || '???'}`, W / 2 + 100, 76, { size: 20, color: PAL.ink, bg: PAL.paper, border: PAL.purple });
      // the address bar: the only real exit
      ctx.fillStyle = PAL.ink; Draw.rr(ctx, urlBar.x, urlBar.y + 8, urlBar.w, urlBar.h - 4, 18); ctx.fill();
      ctx.fillStyle = PAL.paper; Draw.rr(ctx, urlBar.x, urlBar.y + 4, urlBar.w, urlBar.h - 4, 18); ctx.fill();
      ctx.strokeStyle = PAL.teal; ctx.lineWidth = fwOpen ? 3 + 2 * pulse : 3; ctx.stroke();
      Draw.label(ctx, `🌐 tab://exit/${Math.floor(t * 2) % 2 ? '▌' : ''}`, urlBar.x + 20, urlBar.y + 23, { size: 18, color: PAL.ink, align: 'left', mono: true });
      // firewall: a red shrine fence with flickering flames
      if (!fwOpen) {
        for (const w of wall) {
          ctx.fillStyle = '#7a2a22'; ctx.fillRect(w.x, w.y + 3, w.w, w.h);
          ctx.fillStyle = PAL.red; ctx.fillRect(w.x, w.y, w.w, w.h - 3);
          ctx.fillStyle = '#2b1a14';
          if (w.w > w.h) for (let x = w.x + 14; x < w.x + w.w - 8; x += 28) ctx.fillRect(x, w.y + 2, 4, w.h - 7);
          else for (let y = w.y + 14; y < w.y + w.h - 8; y += 28) ctx.fillRect(w.x + 2, y, w.w - 7, 4);
        }
        const bottom = wall[2];
        for (let x = bottom.x + 10, k = 0; x < bottom.x + bottom.w - 6; x += 34, k++) {
          const fh = 9 + 5 * Math.sin(t * 9 + k * 1.7);
          ctx.fillStyle = '#f08a3c'; ctx.beginPath(); ctx.moveTo(x - 6, bottom.y + 1); ctx.lineTo(x, bottom.y - fh); ctx.lineTo(x + 6, bottom.y + 1); ctx.fill();
          ctx.fillStyle = '#f5c542'; ctx.beginPath(); ctx.moveTo(x - 3, bottom.y + 1); ctx.lineTo(x, bottom.y - fh * 0.55); ctx.lineTo(x + 3, bottom.y + 1); ctx.fill();
        }
        Draw.label(ctx, '🔥 FIREWALL', (fx0 + fx1) / 2, bottom.y + 8, { size: 14, color: '#fff', bg: PAL.red, border: '#2b1a14' });
      }
      // lanterns (ports)
      lanterns.forEach((l, i) => {
        const cx = l.x + l.w / 2, c = l.port.color;
        if (l.lit) Draw.glow(ctx, 'rgba(255,200,90,.8)', cx, l.y + 20, 46, 0.7 + 0.3 * pulse);
        ctx.fillStyle = 'rgba(60,35,20,.3)'; ctx.fillRect(l.x + 4, l.y + l.h - 4, l.w - 8, 6);
        ctx.fillStyle = '#9c8f84'; ctx.fillRect(l.x + 14, l.y + 34, 16, l.h - 36); ctx.fillRect(l.x + 4, l.y + l.h - 8, l.w - 8, 8);
        ctx.fillStyle = '#7d7168'; ctx.fillRect(l.x, l.y - 2, l.w, 8);
        ctx.fillStyle = '#b8ab9e'; ctx.fillRect(l.x + 6, l.y + 6, l.w - 12, 28);
        ctx.fillStyle = l.lit ? '#ffe7a3' : '#4a3a33'; ctx.fillRect(l.x + 10, l.y + 10, l.w - 20, 20);
        Draw.label(ctx, l.port.sym, cx, l.y + 20, { size: 16, color: l.lit ? c : '#fff', outline: l.lit ? '#fff' : c, outlineW: 3 });
        if (!l.lit && readNote && seq[step] === i) Draw.glow(ctx, 'rgba(255,255,255,.5)', cx, l.y + 20, 40, 0.3 + 0.4 * pulse);
      });
      // scroll peeking out from behind a crate
      if (!readNote) Draw.glow(ctx, 'rgba(255,230,90,.8)', note.x + 19, note.y + 19, 34, 0.5 + 0.5 * pulse);
      ctx.save(); ctx.translate(note.x + 19, note.y + 19); ctx.rotate(-0.14);
      ctx.fillStyle = PAL.ink; ctx.fillRect(-18, -16, 36, 36);
      ctx.fillStyle = readNote ? '#c5e478' : '#fde047'; ctx.fillRect(-18, -18, 36, 36);
      ctx.fillStyle = '#8a5a2b'; ctx.fillRect(-11, -8, 22, 3); ctx.fillRect(-11, -1, 17, 3); ctx.fillRect(-11, 6, 20, 3);
      ctx.restore();
      Draw.pointer(ctx, p.x + p.w / 2, p.y + p.h / 2, 42, { flip: p.flip });
    },
  };
}
