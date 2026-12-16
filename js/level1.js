/* Level 1: Cache Maze. Maze chase + ARRANGE puzzle.
 * Clue: the HISTORY record hidden in a dead end lists visited pages with timestamps (out of order).
 * Collect the lettered cookies, then put the right cookies in visit order at the Restore terminal. */
'use strict';

Levels[1] = {
  name: 'Cache Maze',
  url: 'tab://cache/maze',
  hint: 'Browsers remember where you have been. One of the cache\'s dead ends keeps a record of this tab\'s visits. Read the times carefully: the record may not be listed in order. Not every cookie belongs to this tab.',
  create() { return createLevel1(); },
};

function createLevel1() {
  // 16 x 9 tiles of 60 px = 960 x 540.  # wall · . data packet · S start · H history · T terminal · L/O/G/X cookies
  const MAP = [
    '################',
    '#S.....#.......#',
    '#.###.##.#####.#',
    '#.#L......#O...#',
    '#.#.####.##.####',
    '#...#..#.....#H#',
    '###.#X.#.###.#.#',
    '#G.......#T....#',
    '################',
  ];
  const TS = 60;
  const COOKIES = {
    L: { page: 'lost.html', color: '#f59e0b' },
    O: { page: 'offline.html', color: '#38bdf8' },
    G: { page: 'gateway.html', color: '#4ade80' },
    X: { page: 'xss.js', color: '#f472b6' },
  };
  const ANSWER = 'LOG';

  const walls = new Set();
  const packets = new Set();
  const cookies = [];
  let start, hist, term;
  MAP.forEach((row, r) => [...row].forEach((ch, c) => {
    const key = c + ',' + r;
    if (ch === '#') walls.add(key);
    else if (ch === '.') packets.add(key);
    else if (ch === 'S') start = { c, r };
    else if (ch === 'H') hist = { c, r };
    else if (ch === 'T') term = { c, r };
    else if (COOKIES[ch]) cookies.push({ c, r, letter: ch, got: false, ...COOKIES[ch] });
  }));
  Game.stats.packetTotal = packets.size;

  const open = (c, r) => !walls.has(c + ',' + r);
  const p = { x: start.c, y: start.r, fx: start.c, fy: start.r, tx: start.c, ty: start.r, flip: false };
  const enemies = [
    { x: 8, y: 1, fx: 8, fy: 1, tx: 8, ty: 1, dx: 0, dy: 0, color: '#fb7185', label: 'WIN $$$' },
    { x: 12, y: 5, fx: 12, fy: 5, tx: 12, ty: 5, dx: 0, dy: 0, color: '#fbbf24', label: 'HOT DEAL' },
  ];
  let inv = 1.5; // invulnerable at start
  let seenHistory = false;
  let slots = [];
  const collected = [];

  function step(e, speed, dt) {
    const dx = e.tx - e.x, dy = e.ty - e.y;
    const d = Math.hypot(dx, dy);
    const s = speed * dt;
    if (d <= s) { e.x = e.tx; e.y = e.ty; return true; }
    e.x += (dx / d) * s; e.y += (dy / d) * s;
    return false;
  }

  function onArrive(c, r) {
    const key = c + ',' + r;
    if (packets.delete(key)) Game.stats.packets++;
    const ck = cookies.find((k) => !k.got && k.c === c && k.r === r);
    if (ck) {
      ck.got = true;
      collected.push(ck.letter);
      UI.toast(`Cookie collected: ${ck.letter} (${ck.page}). ${collected.length}/4`, 'good');
      Game.addNote(1, 'cookie-' + ck.letter, `Cookie <b class="mono">${ck.letter}</b> labelled <span class="mono">${ck.page}</span>`);
    }
    if (hist.c === c && hist.r === r) openHistory();
    if (term.c === c && term.r === r) openRestore();
  }

  function openHistory() {
    seenHistory = true;
    Game.addNote(1, 'history', 'History record: <span class="mono">09:43 gateway.html · 09:41 lost.html · 09:42 offline.html</span>');
    Game.openPanel('📜 Browsing history (found in a dead end)', `
      <p class="muted">A dusty record, deep in the cache. It's this tab's history from today:</p>
      <pre class="mono">BROWSING HISTORY · tab #404 · today
──────────────────────────────
09:43   gateway.html
09:41   lost.html
09:42   offline.html
──────────────────────────────
(sorted by: last opened)</pre>
      <p>Saved to <b>Notes</b>. Take it to the <b>&#10227; Restore</b> terminal.</p>
      <div class="row"><button class="btn primary" type="button" data-close>Close</button></div>`,
    { onOpen: (b) => { b.onclick = (e) => { if (e.target.closest('[data-close]')) Game.closePanel(); }; } });
  }

  function openRestore() {
    if (Game.solved[0]) {
      Game.openPanel('Session restored', `<p>History already restored. Fragment 1 is <b class="mono">${esc(Game.fragments[0])}</b>.</p>
        <div class="row"><button class="btn primary" type="button" data-go>Go to Level 2 &rarr;</button></div>`,
      { onOpen: (b) => { b.onclick = (e) => { if (e.target.closest('[data-go]')) { Game.closePanel(true); Game.enterLevel(2); } }; } });
      return;
    }
    Game.openPanel('⟲ Restore session', '<div id="restore"></div>', { onOpen: (b) => renderRestore(b, '') });
  }

  function renderRestore(body, feedback, kind) {
    const chips = collected.length
      ? collected.map((l) => {
        const ck = cookies.find((k) => k.letter === l);
        return `<button class="chip" type="button" data-chip="${l}" ${slots.includes(l) ? 'disabled' : ''} aria-label="Cookie ${l}, ${ck.page}">&#127850; <b>${l}</b> <span class="muted">${ck.page}</span></button>`;
      }).join('')
      : '<span class="muted">You have no cookies yet. Collect them in the maze.</span>';
    const slotHtml = [0, 1, 2].map((i) => `<button class="slot ${slots[i] ? 'filled' : ''}" type="button" data-slot="${i}" aria-label="Slot ${i + 1}: ${slots[i] || 'empty'}">${slots[i] || '_'}<small>visit ${i + 1}</small></button>`).join('');
    body.innerHTML = `
      <p>Rebuild this tab's history: put the right cookies in the <b>order the pages were visited</b> (first visit in slot 1).</p>
      <p class="muted">Cookies collected: ${collected.length} / 4 &middot; History record: ${seenHistory ? '<b>found</b> (see Notes)' : 'not found yet'}</p>
      <h3>Your cookies</h3><div class="chips">${chips}</div>
      <h3>History slots</h3><div class="slots">${slotHtml}</div>
      <p class="muted">Tap a cookie to place it in the next empty slot. Tap a slot to take it out.</p>
      <div class="row">
        <button class="btn ghost" type="button" data-clear>Clear</button>
        <button class="btn primary" type="button" data-submit>&#10227; Restore session</button>
      </div>
      <p class="feedback ${kind || ''}" role="alert">${feedback || ''}</p>`;
    body.onclick = (e) => {
      const b = e.target.closest('button');
      if (!b || !Game.live()) return;
      if (b.dataset.chip && slots.length < 3 && !slots.includes(b.dataset.chip)) { slots.push(b.dataset.chip); renderRestore(body); focusSel(body, '[data-chip]:not(:disabled), [data-submit]'); }
      else if (b.dataset.slot !== undefined) { slots.splice(+b.dataset.slot, 1); renderRestore(body); focusSel(body, '[data-chip]:not(:disabled)'); }
      else if ('clear' in b.dataset) { slots = []; renderRestore(body); focusSel(body, '[data-chip]'); }
      else if ('submit' in b.dataset) submit(body);
    };
  }

  function focusSel(body, sel) { const el = body.querySelector(sel); if (el) el.focus(); }

  function submit(body) {
    if (!Game.live()) return;
    const guess = slots.join('');
    if (guess === ANSWER) {
      if (Game.solve(1, ANSWER)) Game.storyBeat(1);
      return;
    }
    Game.stats.wrong++;
    let msg;
    if (slots.length < 3) msg = collected.length < 4
      ? `Restore failed: 3 history slots must be filled. You have ${collected.length}/4 cookies; some are still in the maze.`
      : 'Restore failed: all 3 history slots must be filled.';
    else if (slots.includes('X')) msg = 'Restore failed: xss.js was never part of this tab\'s history. Check the record.';
    else msg = 'Restore failed: those pages weren\'t visited in that order. Check the times in the history record.';
    slots = [];
    renderRestore(body, msg + ' Your cookies are safe. Try again.', 'bad');
    focusSel(body, '[data-chip]');
  }

  function enemyStep(e, dt) {
    if (step(e, 3.1, dt)) {
      const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dy]) => open(e.tx + dx, e.ty + dy));
      let opts = dirs.filter(([dx, dy]) => !(dx === -e.dx && dy === -e.dy));
      if (!opts.length) opts = dirs;
      const [dx, dy] = opts[Math.floor(Math.random() * opts.length)];
      e.dx = dx; e.dy = dy; e.tx += dx; e.ty += dy;
    }
  }

  return {
    _debug() { return { p, collected: [...collected], seenHistory }; },
    objective() {
      const n = collected.length;
      if (Game.solved[0]) return 'Level 1 solved. Open the "Broken Website" tab to continue.';
      if (n < 4 && !seenHistory) return `Collect the lettered cookies (${n}/4) and find what this tab remembers. Avoid pop-up ads (−5s).`;
      if (n < 4) return `History found. Collect the remaining cookies (${n}/4), then reach the ⟲ Restore terminal.`;
      if (!seenHistory) return 'All cookies collected. Find the history record hidden in a dead end, then reach ⟲ Restore.';
      return 'Go to the ⟲ Restore terminal (bottom right) and rebuild the history.';
    },

    update(dt) {
      inv = Math.max(0, inv - dt);
      // Player movement on the grid, with instant reversal.
      const d = Input.dir();
      const moving = p.x !== p.tx || p.y !== p.ty;
      if (moving && d) {
        const mdx = Math.sign(p.tx - p.fx), mdy = Math.sign(p.ty - p.fy);
        if (d[0] === -mdx && d[1] === -mdy) { [p.fx, p.tx] = [p.tx, p.fx]; [p.fy, p.ty] = [p.ty, p.fy]; }
      }
      if (p.x === p.tx && p.y === p.ty) {
        if (d && open(p.tx + d[0], p.ty + d[1])) {
          p.fx = p.tx; p.fy = p.ty; p.tx += d[0]; p.ty += d[1];
          if (d[0]) p.flip = d[0] < 0;
        }
      } else if (step(p, 5.5, dt)) {
        onArrive(p.tx, p.ty);
        if (Game.panelOpen) return;
      }
      if (Input.pressed.has('action') && p.x === p.tx && p.y === p.ty) {
        if (p.tx === hist.c && p.ty === hist.r) openHistory();
        else if (p.tx === term.c && p.ty === term.r) openRestore();
        else UI.toast('Nothing to use here. Step onto 📜 or ⟲ and press E.', 'info');
      }
      for (const e of enemies) {
        enemyStep(e, dt);
        if (inv <= 0 && Math.hypot(p.x - e.x, p.y - e.y) < 0.6) {
          Game.stats.adHits++;
          inv = 2;
          Game.penalize(5, 'A pop-up ad hijacked you! −5 seconds.');
        }
      }
    },

    draw(ctx, t) {
      ctx.fillStyle = '#070c1c';
      ctx.fillRect(0, 0, W, H);
      // walls
      for (const key of walls) {
        const [c, r] = key.split(',').map(Number);
        ctx.fillStyle = '#18224a';
        ctx.fillRect(c * TS, r * TS, TS, TS);
        ctx.strokeStyle = '#2b3a7a';
        ctx.strokeRect(c * TS + 3, r * TS + 3, TS - 6, TS - 6);
        ctx.fillStyle = 'rgba(94,234,212,.10)';
        ctx.fillRect(c * TS + 8, r * TS + 10, 20, 3);
        ctx.fillRect(c * TS + 8, r * TS + 18, 34, 3);
      }
      // packets
      ctx.fillStyle = '#5eead4';
      for (const key of packets) {
        const [c, r] = key.split(',').map(Number);
        ctx.fillRect(c * TS + TS / 2 - 3, r * TS + TS / 2 - 3, 6, 6);
      }
      // history record (dead end)
      const hx = hist.c * TS + TS / 2, hy = hist.r * TS + TS / 2;
      ctx.fillStyle = seenHistory ? '#1c3b38' : '#2a2148';
      Draw.rr(ctx, hx - 22, hy - 22, 44, 44, 8); ctx.fill();
      ctx.strokeStyle = '#a78bfa'; ctx.lineWidth = 2; ctx.stroke();
      Draw.label(ctx, '📜', hx, hy - 3 + Math.sin(t * 3) * 2, { size: 22 });
      Draw.label(ctx, seenHistory ? 'read' : '?', hx, hy + 16, { size: 10, color: '#c4b5fd' });
      // terminal
      const tx = term.c * TS + TS / 2, ty = term.r * TS + TS / 2;
      ctx.fillStyle = Game.solved[0] ? '#123b2a' : '#0f2b33';
      Draw.rr(ctx, tx - 26, ty - 24, 52, 48, 8); ctx.fill();
      ctx.strokeStyle = Game.solved[0] ? '#4ade80' : '#5eead4'; ctx.lineWidth = 2; ctx.stroke();
      Draw.label(ctx, Game.solved[0] ? '✓' : '⟲', tx, ty - 6, { size: 20, color: '#5eead4' });
      Draw.label(ctx, 'RESTORE', tx, ty + 13, { size: 9, color: '#5eead4' });
      // cookies
      for (const k of cookies) {
        if (k.got) continue;
        const cx = k.c * TS + TS / 2, cy = k.r * TS + TS / 2 + Math.sin(t * 4 + k.c) * 2;
        ctx.fillStyle = '#c08443';
        ctx.beginPath(); ctx.arc(cx, cy, 19, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = k.color; ctx.lineWidth = 3; ctx.stroke();
        ctx.fillStyle = '#5b3a1a';
        [[-9, -8], [8, -10], [-4, 9], [10, 6]].forEach(([dx, dy]) => { ctx.beginPath(); ctx.arc(cx + dx, cy + dy, 2.5, 0, Math.PI * 2); ctx.fill(); });
        Draw.label(ctx, k.letter, cx, cy + 1, { size: 20, weight: 800, color: '#fff' });
        Draw.label(ctx, k.page, cx, cy + 27, { size: 10, color: '#e8ecf8', bg: 'rgba(6,10,22,.8)' });
      }
      // enemies: pop-up ads
      for (const e of enemies) {
        const ex = e.x * TS + TS / 2, ey = e.y * TS + TS / 2 + Math.sin(t * 6 + e.x) * 2;
        ctx.fillStyle = '#f8fafc';
        Draw.rr(ctx, ex - 25, ey - 20, 50, 40, 5); ctx.fill();
        ctx.fillStyle = e.color;
        ctx.fillRect(ex - 25, ey - 20, 50, 11);
        Draw.label(ctx, '✕', ex + 18, ey - 14, { size: 9, color: '#0b1020', weight: 800 });
        Draw.label(ctx, 'AD', ex - 14, ey - 14, { size: 8, color: '#0b1020', weight: 800 });
        Draw.label(ctx, e.label, ex, ey + 6, { size: 9, color: '#0b1020', weight: 800 });
      }
      // player
      const blink = inv > 0 && Math.floor(t * 10) % 2 === 0;
      Draw.pointer(ctx, p.x * TS + TS / 2, p.y * TS + TS / 2, 40, { flip: p.flip, blink });
      // inventory strip
      Draw.label(ctx, `🍪 ${collected.join(' ') || '–'}`, 10, 18, { size: 13, align: 'left', bg: 'rgba(6,10,22,.85)' });
    },
  };
}
