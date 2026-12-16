/* Level 2: Broken Website. Platformer + DECODE puzzle.
 * Each run: a new word, a new cipher shift (1–5), images in new spots, and the layout may be mirrored.
 * Clues: broken images 🖼 reveal numbered encoded letters; 🤖 robots.txt shows the rule (◀ N, with an example).
 * Decode on the >_ console by turning each letter wheel back N steps. */
'use strict';

Levels[2] = {
  name: 'Broken Website',
  icon: '🤖',
  url: 'tab://broken.site',
  hint: '🖼 Touch every broken image. 🤖 robots.txt shows how far to turn each letter back.',
  create() { return createLevel2(); },
};

function createLevel2() {
  const word = Game.run.l2Word;
  const K = Game.run.shift;
  const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const shiftL = (ch, n) => A[(A.indexOf(ch) + n + 26 * 4) % 26];
  const enc = word.split('').map((ch) => shiftL(ch, K));
  const mirror = Math.random() < 0.5;
  const mx = (x, w) => (mirror ? W - x - w : x);
  const GRAV = 2000, JUMP = 720, RUN = 270;

  const P = (id, x, y, w, h, label, extra = {}) => ({ id, x: mx(x, w), y, w, h, label, ...extra });
  const plats = [
    P('groundA', 0, 500, 380, 40, '<footer>', { ground: true }),
    P('groundB', 520, 500, 440, 40, '<footer>', { ground: true }),
    P('submit', 110, 410, 150, 18, '[ Submit ]'),
    P('search', 300, 325, 180, 18, '🔍 Search'),
    P('like', 130, 235, 130, 18, '♥ Like'),
    P('cart', 600, 400, 120, 18, '🛒 Cart'),
    P('nav', 770, 170, 190, 18, 'nav ▸ home'),
  ];
  const lift = { id: 'lift', x: 540, y: 255, w: 110, h: 16, label: '═ scroll ═', move: { min: 540, max: 740, speed: 70, dir: 1 } };
  if (mirror) { lift.move.min = W - 740 - 110; lift.move.max = W - 540 - 110; lift.x = lift.move.max; lift.move.dir = -1; }
  plats.push(lift);
  const byId = Object.fromEntries(plats.map((p) => [p.id, p]));

  // image spots (platform + relative position), pick one per letter
  const SPOTS = [['like', 0.45], ['nav', 0.7], ['search', 0.5], ['cart', 0.5], ['submit', 0.4], ['groundB', 0.45], ['nav', 0.25], ['groundA', 0.62]];
  const chosen = shuffle(SPOTS.slice()).slice(0, word.length);
  // make sure at least one image is up high (like or nav)
  if (!chosen.some(([id]) => id === 'like' || id === 'nav')) chosen[0] = pick([['like', 0.45], ['nav', 0.7]]);
  const images = chosen.map(([id, off], i) => {
    const pl = byId[id];
    return { x: pl.x + pl.w * off - 24, y: pl.y - 44, w: 48, h: 40, part: i + 1, letter: enc[i], found: false };
  });
  shuffle(images); // piece numbers end up in random places

  const G = byId.groundA;
  const robots = { x: mirror ? G.x + G.w - 24 - 58 : G.x + 24, y: 432, w: 58, h: 66 };
  const GB = byId.groundB;
  const consoleBox = { x: mirror ? GB.x + 18 : GB.x + GB.w - 80, y: 432, w: 62, h: 66 };
  const START = { x: mirror ? W - 146 : 120, y: 440 };
  const pit = { x: mirror ? W - 520 : 380, w: 140 };
  const p = { x: START.x, y: START.y, w: 26, h: 36, vx: 0, vy: 0, onGround: false, carry: null, flip: mirror };
  let readRobots = false, over = new Set();
  const wheels = enc.slice();
  const ex = pick(A.split('').filter((c) => !word.includes(c)));

  const hit = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

  function ruleHtml() {
    return `<div class="rule"><span class="robot">🤖</span><div><div class="rule-big">◀ ${K}</div><div class="rule-ex"><b>${shiftL(ex, K)}</b> ➜ <b>${ex}</b></div></div></div>`;
  }

  function openRobots() {
    if (!readRobots) { readRobots = true; Sound.clue(); FX.burst(robots.x + 29, robots.y + 30, '#a78bfa', 30); }
    Game.addNote(2, 'robots', `🤖 ◀ ${K} &nbsp; (${shiftL(ex, K)} ➜ ${ex})`);
    Game.infoPanel('🤖 robots.txt', ruleHtml(), 'OK');
  }

  function revealImage(img) {
    if (img.found) return;
    img.found = true;
    Sound.pickup();
    FX.burst(img.x + 24, img.y + 20, '#c4b5fd', 24);
    FX.pop(img.x + 24, img.y - 20, `#${img.part} ${img.letter}`, '#c4b5fd');
    Game.addNote(2, 'img' + img.part, `🖼 #${img.part} = <b class="mono">${img.letter}</b>`);
  }

  function openConsole() {
    if (Game.solved[1]) { Game.storyBeat(2); return; }
    Game.openPanel('>_ Console', '', { onOpen: (b) => renderConsole(b, '') });
  }

  function renderConsole(body, feedback, kind) {
    const sorted = images.slice().sort((a, b) => a.part - b.part);
    const all = sorted.every((i) => i.found);
    const cols = sorted.map((img, i) => img.found
      ? `<div class="wheel">
          <button type="button" class="wbtn" data-w="${i}" data-d="1" aria-label="Letter ${i + 1} up">▲</button>
          <div class="wletter" aria-live="polite">${wheels[i]}</div>
          <button type="button" class="wbtn" data-w="${i}" data-d="-1" aria-label="Letter ${i + 1} down">▼</button>
          <small>#${img.part}</small></div>`
      : `<div class="wheel off"><div class="wletter">?</div><small>#${img.part}</small></div>`).join('');
    body.innerHTML = `
      ${readRobots ? ruleHtml() : '<p class="center muted">🤖 robots.txt: not read yet</p>'}
      <div class="wheels">${cols}</div>
      <div class="row center"><button class="btn primary" type="button" data-run ${all ? '' : 'disabled'}>${all ? '▶ Run' : `🖼 ${sorted.filter((i) => i.found).length}/${sorted.length}`}</button></div>
      <p class="feedback ${kind || ''}" role="alert">${feedback || ''}</p>`;
    body.onclick = (e) => {
      const b = e.target.closest('button');
      if (!b || !Game.live()) return;
      if (b.dataset.w !== undefined) {
        const i = +b.dataset.w;
        wheels[i] = shiftL(wheels[i], +b.dataset.d);
        Sound.click();
        b.parentElement.querySelector('.wletter').textContent = wheels[i];
      } else if ('run' in b.dataset) submit(body);
    };
  }

  function submit(body) {
    if (!Game.live()) return;
    if (wheels.join('') === word) { FX.burst(W / 2, H / 2, '#5eead4', 50, 380); if (Game.solve(2, word)) Game.storyBeat(2); return; }
    const msg = wheels.join('') === enc.join('') ? 'Still encoded. Turn the wheels' : 'Not readable yet';
    Game.wrong();
    if (Game.live()) renderConsole(body, `${msg} (−${WRONG_PENALTY}s)`, 'bad');
  }

  return {
    _debug: () => ({ p, images, robots, consoleBox, word, enc, K, mirror }),
    objective() {
      if (Game.solved[1]) return '✅ Solved · open 🌐 tab';
      const f = images.filter((i) => i.found).length;
      return `🖼 <b>${f}/${images.length}</b> &nbsp;·&nbsp; 🤖 ${readRobots ? '✓' : 'read it'} &nbsp;·&nbsp; then &gt;_ &nbsp;·&nbsp; <span class="muted">mind the 404 pit</span>`;
    },

    update(dt) {
      for (const pl of plats) {
        pl.dx = 0;
        if (pl.move) {
          const m = pl.move, nx = Math.max(m.min, Math.min(m.max, pl.x + m.dir * m.speed * dt));
          pl.dx = nx - pl.x; pl.x = nx;
          if (pl.x <= m.min || pl.x >= m.max) m.dir *= -1;
        }
      }
      if (p.carry && p.onGround) p.x += p.carry.dx;
      const dir = (Input.held.right ? 1 : 0) - (Input.held.left ? 1 : 0);
      p.vx = dir * RUN;
      if (dir) p.flip = dir < 0;
      if ((Input.held.jump || Input.held.up) && p.onGround) { p.vy = -JUMP; p.onGround = false; p.carry = null; Sound.beep(500, 0.08, 'square', 0.025, 300); }
      p.vy = Math.min(900, p.vy + GRAV * dt);
      p.x = Math.max(0, Math.min(W - p.w, p.x + p.vx * dt));
      const prevBottom = p.y + p.h;
      p.y += p.vy * dt;
      const wasGround = p.onGround;
      p.onGround = false; p.carry = null;
      if (p.vy >= 0) {
        for (const pl of plats) {
          if (p.x + p.w > pl.x + 2 && p.x < pl.x + pl.w - 2 && prevBottom <= pl.y + 1 && p.y + p.h >= pl.y) {
            p.y = pl.y - p.h; p.vy = 0; p.onGround = true; p.carry = pl.move ? pl : null;
            if (!wasGround) FX.burst(p.x + 13, p.y + p.h, '#5eead4', 6, 80);
            break;
          }
        }
      }
      if (p.y < 0) { p.y = 0; p.vy = Math.max(0, p.vy); }
      if (p.y > H + 20) {
        Game.stats.falls++;
        Object.assign(p, { x: START.x, y: START.y, vx: 0, vy: 0 });
        Game.penalize(3, null, pit.x + 70, 460);
        return;
      }
      const nowOver = new Set();
      for (const img of images) if (hit(p, img)) revealImage(img);
      if (hit(p, robots)) { nowOver.add('robots'); if (!over.has('robots')) { over = nowOver; openRobots(); return; } }
      if (hit(p, consoleBox)) { nowOver.add('console'); if (!over.has('console')) { over = nowOver; openConsole(); return; } }
      if (Input.pressed.has('action')) { if (nowOver.has('robots')) openRobots(); else if (nowOver.has('console')) openConsole(); }
      over = nowOver;
    },

    draw(ctx, t) {
      Draw.bg(ctx, t, '#0a0f2a', '#1a0b2e');
      // header of the "broken site"
      ctx.fillStyle = 'rgba(16,24,58,.9)'; ctx.fillRect(0, 0, W, 40);
      Draw.label(ctx, '🚧 my homepage 🚧', W / 2, 20, { size: 15, color: '#fbbf24', glow: '#fbbf24' });
      // glitch bars
      for (let i = 0; i < 3; i++) {
        const y = (t * 60 + i * 180) % H;
        ctx.fillStyle = 'rgba(167,139,250,.05)'; ctx.fillRect(0, y, W, 6);
      }
      // 404 pit
      ctx.fillStyle = '#020309'; ctx.fillRect(pit.x, 500, pit.w, 40);
      Draw.label(ctx, '404', pit.x + pit.w / 2, 518, { size: 22, color: '#fb7185', weight: 900, glow: '#fb7185' });
      for (const pl of plats) {
        const color = pl.move ? '#a78bfa' : '#5eead4';
        Draw.glow(ctx, color, pl.ground ? 0 : 10, () => {
          ctx.fillStyle = pl.ground ? '#141c40' : pl.move ? '#3b2f6b' : '#1f2a5c';
          Draw.rr(ctx, pl.x, pl.y, pl.w, pl.h, pl.ground ? 0 : 7); ctx.fill();
          ctx.strokeStyle = color; ctx.globalAlpha = 0.7; ctx.lineWidth = 1.5; ctx.stroke();
        });
        Draw.label(ctx, pl.label, pl.x + pl.w / 2, pl.y + Math.min(pl.h, 20) / 2 + (pl.ground ? 2 : 0), { size: 11, color: '#c7d2fe' });
      }
      for (const img of images) {
        const bob = img.found ? 0 : Math.sin(t * 4 + img.part) * 2;
        Draw.glow(ctx, img.found ? '#a78bfa' : '#f472b6', img.found ? 8 : 18, () => {
          ctx.fillStyle = '#e5e7eb'; ctx.fillRect(img.x, img.y + bob, img.w, img.h);
        });
        ctx.fillStyle = '#64748b';
        ctx.beginPath(); ctx.moveTo(img.x + 6, img.y + bob + img.h - 6); ctx.lineTo(img.x + 18, img.y + bob + 16); ctx.lineTo(img.x + 28, img.y + bob + 26);
        ctx.lineTo(img.x + 34, img.y + bob + 20); ctx.lineTo(img.x + img.w - 6, img.y + bob + img.h - 6); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = '#fb7185'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(img.x + 30, img.y + bob); ctx.lineTo(img.x + 22, img.y + bob + 14); ctx.lineTo(img.x + 32, img.y + bob + 22); ctx.stroke();
        if (img.found) Draw.label(ctx, `#${img.part} ${img.letter}`, img.x + 24, img.y - 14, { size: 15, color: '#c4b5fd', bg: 'rgba(6,10,22,.92)', mono: true });
        else Draw.label(ctx, '?', img.x + 24, img.y - 12 + bob, { size: 18, color: '#f472b6', weight: 900, glow: '#f472b6' });
      }
      Draw.station(ctx, robots.x, robots.y, robots.w, robots.h, '🤖', 'robots', '#a78bfa', t, false);
      Draw.station(ctx, consoleBox.x, consoleBox.y, consoleBox.w, consoleBox.h, '>_', 'console', '#5eead4', t, Game.solved[1]);
      Draw.pointer(ctx, p.x + p.w / 2, p.y + p.h / 2, 42, { flip: p.flip });
    },
  };
}
