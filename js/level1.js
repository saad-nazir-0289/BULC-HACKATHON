/* Level 1: Cache Maze. Maze chase + ARRANGE puzzle.
 * Each run: a new maze, new cookie positions, a new word, new symbols/times, and decoys.
 * Clue: the 📜 history (in a dead end) shows each page's symbol with the time it was visited, listed
 * out of order. Put the cookies in visit order (earliest first) to spell the fragment. */
'use strict';

Levels[1] = {
  name: 'Cache Maze',
  icon: '🍪',
  url: 'tab://cache/maze',
  hint: '📜 A dead end hides this tab’s history. Earliest visit first. Not every 🍪 was visited.',
  create() { return createLevel1(); },
};

const SYMBOLS = [
  { s: '▲', c: '#f59e0b' }, { s: '●', c: '#38bdf8' }, { s: '■', c: '#4ade80' },
  { s: '◆', c: '#f472b6' }, { s: '★', c: '#facc15' }, { s: '✚', c: '#a78bfa' },
];

function genMaze(cols, rows) {
  const g = Array.from({ length: rows }, () => Array(cols).fill(1));
  const cw = (cols - 1) / 2, ch = (rows - 1) / 2;
  const seen = new Set(['0,0']);
  const stack = [[0, 0]];
  g[1][1] = 0;
  while (stack.length) {
    const [cx, cy] = stack[stack.length - 1];
    const nb = shuffle([[1, 0], [-1, 0], [0, 1], [0, -1]])
      .map(([dx, dy]) => [cx + dx, cy + dy, dx, dy])
      .filter(([x, y]) => x >= 0 && y >= 0 && x < cw && y < ch && !seen.has(x + ',' + y));
    if (!nb.length) { stack.pop(); continue; }
    const [nx, ny, dx, dy] = nb[0];
    seen.add(nx + ',' + ny);
    g[cy * 2 + 1 + dy][cx * 2 + 1 + dx] = 0;
    g[ny * 2 + 1][nx * 2 + 1] = 0;
    stack.push([nx, ny]);
  }
  return g;
}

function createLevel1() {
  const COLS = 15, ROWS = 9, TS = 60, OX = 30;
  const word = Game.run.l1Word;
  const g = genMaze(COLS, ROWS);
  const open = (c, r) => r >= 0 && r < ROWS && c >= 0 && c < COLS && g[r][c] === 0;
  const nbrs = (c, r) => [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dy]) => open(c + dx, r + dy));
  const bfs = (sc, sr) => {
    const d = { [sc + ',' + sr]: 0 }, q = [[sc, sr]];
    while (q.length) { const [c, r] = q.shift(); for (const [dx, dy] of nbrs(c, r)) { const k = (c + dx) + ',' + (r + dy); if (!(k in d)) { d[k] = d[c + ',' + r] + 1; q.push([c + dx, r + dy]); } } }
    return d;
  };
  const start = { c: 1, r: 1 };
  let dist = bfs(1, 1);
  const cells = [];
  for (let r = 1; r < ROWS; r += 2) for (let c = 1; c < COLS; c += 2) cells.push({ c, r });

  // history in a far dead end
  const deadEnds = cells.filter(({ c, r }) => !(c === 1 && r === 1) && nbrs(c, r).length === 1)
    .sort((a, b) => dist[b.c + ',' + b.r] - dist[a.c + ',' + a.r]);
  const hist = pick(deadEnds.slice(0, Math.max(1, Math.ceil(deadEnds.length / 2))));

  // braid: open ~35% of removable walls (not around the history dead end) so ads can be dodged
  const walls = [];
  for (let r = 1; r < ROWS - 1; r++) for (let c = 1; c < COLS - 1; c++) {
    if (g[r][c] !== 1) continue;
    const h = r % 2 === 1 && open(c - 1, r) && open(c + 1, r);
    const v = c % 2 === 1 && open(c, r - 1) && open(c, r + 1);
    const nearHist = Math.abs(c - hist.c) + Math.abs(r - hist.r) <= 1;
    if ((h || v) && !nearHist) walls.push([c, r]);
  }
  shuffle(walls).slice(0, Math.floor(walls.length * 0.35)).forEach(([c, r]) => { g[r][c] = 0; });
  dist = bfs(1, 1);

  const taken = new Set(['1,1', hist.c + ',' + hist.r]);
  const far = cells.filter(({ c, r }) => !taken.has(c + ',' + r) && dist[c + ',' + r] >= 6);
  const term = pick(far.length ? far : cells.filter(({ c, r }) => !taken.has(c + ',' + r)));
  taken.add(term.c + ',' + term.r);

  // cookies: the word's letters + 2 decoys, each with its own symbol/colour
  const decoyLetters = shuffle('BCFHJKMQVXZ'.split('').filter((ch) => !word.includes(ch))).slice(0, 2);
  const syms = shuffle(SYMBOLS.slice());
  const cookieDefs = [...word.split('').map((l, i) => ({ letter: l, order: i })), ...decoyLetters.map((l) => ({ letter: l, order: -1 }))];
  const spots = shuffle(cells.filter(({ c, r }) => !taken.has(c + ',' + r) && dist[c + ',' + r] >= 2));
  const cookies = [];
  for (const def of shuffle(cookieDefs)) {
    const spot = spots.find((s) => cookies.every((k) => Math.abs(k.c - s.c) + Math.abs(k.r - s.r) >= 3)) || spots[0];
    spots.splice(spots.indexOf(spot), 1);
    const sy = syms.pop();
    cookies.push({ ...def, c: spot.c, r: spot.r, sym: sy.s, color: sy.c, got: false });
  }

  // history entries: visit times for real cookies (ascending in visit order), shown shuffled
  const hour = rand(8, 11);
  let minute = rand(5, 40);
  const real = cookies.filter((k) => k.order >= 0).sort((a, b) => a.order - b.order);
  real.forEach((k) => { k.time = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`; minute += rand(1, 4); });
  let history;
  do { history = shuffle(real.slice()); } while (history.length > 1 && history.every((k, i) => k.order === i));

  // packets on every open tile
  const packets = new Set();
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) if (open(c, r) && !taken.has(c + ',' + r)) packets.add(c + ',' + r);
  Game.stats.packetTotal += packets.size;

  const p = { x: 1, y: 1, fx: 1, fy: 1, tx: 1, ty: 1, flip: false, trail: [] };
  const enemyCells = shuffle(cells.filter(({ c, r }) => dist[c + ',' + r] >= 8));
  const ADS = [{ color: '#fb7185', label: 'WIN $$$' }, { color: '#fbbf24', label: 'HOT DEAL' }, { color: '#22d3ee', label: 'FREE VPN' }];
  const enemies = ADS.slice(0, 3).map((a, i) => {
    const cell = enemyCells[i] || cells[cells.length - 1 - i];
    return { ...a, x: cell.c, y: cell.r, tx: cell.c, ty: cell.r, dx: 0, dy: 0 };
  });
  let inv = 1.5, seenHistory = false;
  let slots = [];
  const collected = [];
  const px = (c) => OX + c * TS + TS / 2, py = (r) => r * TS + TS / 2;

  function step(e, speed, dt) {
    const dx = e.tx - e.x, dy = e.ty - e.y, d = Math.hypot(dx, dy), s = speed * dt;
    if (d <= s) { e.x = e.tx; e.y = e.ty; return true; }
    e.x += (dx / d) * s; e.y += (dy / d) * s; return false;
  }

  function onArrive(c, r) {
    const key = c + ',' + r;
    if (packets.delete(key)) { Game.stats.packets++; if (Game.stats.packets % 4 === 0) Sound.beep(1400, 0.02, 'square', 0.015); }
    const ck = cookies.find((k) => !k.got && k.c === c && k.r === r);
    if (ck) {
      ck.got = true; collected.push(ck);
      FX.burst(px(c), py(r), ck.color, 24); FX.pop(px(c), py(r) - 20, `${ck.sym} ${ck.letter}`, ck.color);
      Sound.pickup();
      Game.addNote(1, 'ck' + ck.letter, `🍪 <b style="color:${ck.color}">${ck.sym}</b> = <b class="mono">${ck.letter}</b>`);
    }
    if (hist.c === c && hist.r === r) openHistory();
    if (term.c === c && term.r === r) openRestore();
  }

  function histHtml() {
    return `<div class="hist">${history.map((k) => `<div class="hrow"><span class="sym" style="color:${k.color}" aria-label="symbol">${k.sym}</span><span class="time">🕘 ${k.time}</span></div>`).join('')}</div>`;
  }

  function openHistory() {
    if (!seenHistory) { seenHistory = true; Sound.clue(); FX.burst(px(hist.c), py(hist.r), '#a78bfa', 30); }
    Game.addNote(1, 'hist', `📜 ${history.map((k) => `<b style="color:${k.color}">${k.sym}</b> ${k.time}`).join(' · ')}`);
    Game.infoPanel('📜 History', histHtml(), 'OK');
  }

  function openRestore() {
    if (Game.solved[0]) { Game.storyBeat(1); return; }
    Game.openPanel('⟲ Restore history', '', { onOpen: (b) => renderRestore(b, '') });
  }

  function renderRestore(body, feedback, kind) {
    const chips = collected.length
      ? collected.map((k) => `<button class="cookie-chip" type="button" data-chip="${cookies.indexOf(k)}" style="--c:${k.color}" ${slots.includes(k) ? 'disabled' : ''} aria-label="Cookie ${k.letter}, symbol ${k.sym}"><span class="sym">${k.sym}</span><b>${k.letter}</b></button>`).join('')
      : '<span class="muted">No 🍪 yet</span>';
    const slotHtml = word.split('').map((_, i) => {
      const k = slots[i];
      return `<button class="slot ${k ? 'filled' : ''}" type="button" data-slot="${i}" ${k ? `style="--c:${k.color}"` : ''} aria-label="Slot ${i + 1}: ${k ? k.letter : 'empty'}">${k ? `<span class="sym">${k.sym}</span>${k.letter}` : i + 1}</button>`;
    }).join('<span class="arrow" aria-hidden="true">➜</span>');
    body.innerHTML = `
      <div class="restore-top">
        <span class="pill">🍪 ${collected.length}/${cookies.length}</span>
        <span class="pill">${seenHistory ? '📜 ✓' : '📜 ?'}</span>
      </div>
      ${seenHistory ? histHtml() : ''}
      <div class="slots">${slotHtml}</div>
      <div class="chips">${chips}</div>
      <div class="row center">
        <button class="btn ghost" type="button" data-clear>↺</button>
        <button class="btn primary" type="button" data-submit ${slots.length === word.length ? '' : 'disabled'}>⟲ Restore</button>
      </div>
      <p class="feedback ${kind || ''}" role="alert">${feedback || ''}</p>`;
    body.onclick = (e) => {
      const b = e.target.closest('button');
      if (!b || !Game.live()) return;
      if (b.dataset.chip) {
        const k = cookies[+b.dataset.chip];
        if (k && slots.length < word.length && !slots.includes(k)) { slots.push(k); Sound.click(); renderRestore(body); focusSel(body, slots.length === word.length ? '[data-submit]' : '[data-chip]:not(:disabled)'); }
      } else if (b.dataset.slot !== undefined) { slots.splice(+b.dataset.slot, 1); Sound.click(); renderRestore(body); focusSel(body, '[data-chip]:not(:disabled)'); }
      else if ('clear' in b.dataset) { slots = []; renderRestore(body); focusSel(body, '[data-chip]'); }
      else if ('submit' in b.dataset) submit(body);
    };
  }
  const focusSel = (body, sel) => { const el = body.querySelector(sel); if (el) el.focus(); };

  function submit(body) {
    if (!Game.live()) return;
    if (slots.map((k) => k.letter).join('') === word) { if (Game.solve(1, word)) Game.storyBeat(1); return; }
    let msg;
    if (slots.some((k) => k.order < 0)) msg = 'A cookie that was never visited is in there';
    else if (collected.filter((k) => k.order >= 0).length < word.length) msg = 'Missing cookies. Keep exploring';
    else msg = 'Wrong order. Check 📜 times';
    slots = [];
    Game.wrong();
    if (Game.live()) { renderRestore(body, `${msg} (−${WRONG_PENALTY}s)`, 'bad'); focusSel(body, '[data-chip]'); }
  }

  function enemyStep(e, dt) {
    if (step(e, 3.0, dt)) {
      const dirs = nbrs(e.tx, e.ty);
      let opts = dirs.filter(([dx, dy]) => !(dx === -e.dx && dy === -e.dy));
      if (!opts.length) opts = dirs;
      // sometimes chase the player
      if (Math.random() < 0.35) opts.sort((a, b) => Math.hypot(e.tx + a[0] - p.x, e.ty + a[1] - p.y) - Math.hypot(e.tx + b[0] - p.x, e.ty + b[1] - p.y));
      else shuffle(opts);
      const [dx, dy] = opts[0];
      e.dx = dx; e.dy = dy; e.tx += dx; e.ty += dy;
    }
  }

  return {
    _debug: () => ({ p, cookies, hist, term, history, word, g }),
    objective() {
      if (Game.solved[0]) return '✅ Solved · open 🤖 tab';
      const realLeft = cookies.filter((k) => !k.got).length;
      return `🍪 <b>${collected.length}/${cookies.length}</b> &nbsp;·&nbsp; 📜 ${seenHistory ? '✓' : 'find it'} &nbsp;·&nbsp; then ⟲ ${realLeft ? '' : '<b>go!</b>'} &nbsp;·&nbsp; <span class="muted">avoid ads</span>`;
    },

    update(dt) {
      inv = Math.max(0, inv - dt);
      const d = Input.dir();
      const moving = p.x !== p.tx || p.y !== p.ty;
      if (moving && d) {
        const mdx = Math.sign(p.tx - p.fx), mdy = Math.sign(p.ty - p.fy);
        if (d[0] === -mdx && d[1] === -mdy) { [p.fx, p.tx] = [p.tx, p.fx]; [p.fy, p.ty] = [p.ty, p.fy]; }
      }
      if (p.x === p.tx && p.y === p.ty) {
        if (d && open(p.tx + d[0], p.ty + d[1])) { p.fx = p.tx; p.fy = p.ty; p.tx += d[0]; p.ty += d[1]; if (d[0]) p.flip = d[0] < 0; }
      } else if (step(p, 5.5, dt)) {
        onArrive(p.tx, p.ty);
        if (Game.panelOpen) return;
      }
      p.trail.push([p.x, p.y]); if (p.trail.length > 8) p.trail.shift();
      if (Input.pressed.has('action') && p.x === p.tx && p.y === p.ty) {
        if (p.tx === hist.c && p.ty === hist.r) openHistory();
        else if (p.tx === term.c && p.ty === term.r) openRestore();
      }
      for (const e of enemies) {
        enemyStep(e, dt);
        if (inv <= 0 && Math.hypot(p.x - e.x, p.y - e.y) < 0.6) {
          Game.stats.adHits++; inv = 2;
          FX.burst(px(p.x), py(p.y), e.color, 30);
          Game.penalize(5, null, px(p.x), py(p.y) - 30);
        }
      }
    },

    draw(ctx, t) {
      Draw.bg(ctx, t, '#070b1f', '#140a2c');
      // walls with neon edges
      ctx.save();
      ctx.shadowColor = '#6366f1'; ctx.shadowBlur = 10;
      for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
        if (g[r][c] !== 1) continue;
        const x = OX + c * TS, y = r * TS;
        ctx.fillStyle = '#151d48';
        ctx.fillRect(x + 2, y + 2, TS - 4, TS - 4);
        ctx.strokeStyle = 'rgba(129,140,248,.55)'; ctx.lineWidth = 2;
        ctx.strokeRect(x + 4, y + 4, TS - 8, TS - 8);
      }
      ctx.restore();
      // packets
      for (const key of packets) {
        const [c, r] = key.split(',').map(Number);
        const s = 4 + Math.sin(t * 5 + c + r) * 1.2;
        ctx.fillStyle = '#5eead4'; ctx.fillRect(px(c) - s / 2, py(r) - s / 2, s, s);
      }
      Draw.station(ctx, px(hist.c) - 24, py(hist.r) - 24, 48, 48, '📜', '', '#a78bfa', t, seenHistory);
      Draw.station(ctx, px(term.c) - 26, py(term.r) - 26, 52, 52, '⟲', '', '#5eead4', t, Game.solved[0]);
      // cookies
      for (const k of cookies) {
        if (k.got) continue;
        const cx = px(k.c), cy = py(k.r) + Math.sin(t * 4 + k.c) * 3;
        Draw.glow(ctx, k.color, 18, () => {
          ctx.fillStyle = '#c08443'; ctx.beginPath(); ctx.arc(cx, cy, 20, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = k.color; ctx.lineWidth = 3; ctx.stroke();
        });
        ctx.fillStyle = '#6b4220';
        [[-11, -9], [10, -11], [-7, 11], [12, 7]].forEach(([dx, dy]) => { ctx.beginPath(); ctx.arc(cx + dx, cy + dy, 2.5, 0, Math.PI * 2); ctx.fill(); });
        Draw.label(ctx, k.letter, cx, cy + 1, { size: 20, weight: 900, color: '#fff' });
        Draw.label(ctx, k.sym, cx + 17, cy - 17, { size: 15, color: k.color, bg: 'rgba(6,10,22,.9)' });
      }
      // pop-up ads
      for (const e of enemies) {
        const ex = px(e.x), ey = py(e.y) + Math.sin(t * 6 + e.x) * 2;
        Draw.glow(ctx, e.color, 16, () => { ctx.fillStyle = '#f8fafc'; Draw.rr(ctx, ex - 25, ey - 20, 50, 40, 5); ctx.fill(); });
        ctx.fillStyle = e.color; ctx.fillRect(ex - 25, ey - 20, 50, 11);
        Draw.label(ctx, '✕', ex + 18, ey - 14, { size: 9, color: '#0b1020', weight: 900 });
        Draw.label(ctx, e.label, ex, ey + 6, { size: 9, color: '#0b1020', weight: 900 });
      }
      // player + trail
      p.trail.forEach(([x, y], i) => { ctx.fillStyle = `rgba(94,234,212,${(i / p.trail.length) * 0.25})`; ctx.beginPath(); ctx.arc(px(x), py(y), 4 + i, 0, Math.PI * 2); ctx.fill(); });
      Draw.pointer(ctx, px(p.x), py(p.y), 42, { flip: p.flip, blink: inv > 0 && Math.floor(t * 10) % 2 === 0 });
      // collected strip
      if (collected.length) {
        collected.forEach((k, i) => Draw.label(ctx, `${k.sym}${k.letter}`, 50 + i * 44, 20, { size: 13, color: k.color, bg: 'rgba(6,10,22,.9)' }));
      }
    },
  };
}
