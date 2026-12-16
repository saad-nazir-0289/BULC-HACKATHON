/* Level 2: Broken Website. Platformer + DECODE puzzle.
 * Clues: three broken images reveal their alt-text pieces (R, X, W) when touched;
 * robots.txt explains the cipher (every letter shifted forward 3). Decoded: OUT. */
'use strict';

Levels[2] = {
  name: 'Broken Website',
  url: 'tab://broken.site/index.html',
  hint: 'Broken images still describe themselves: touch them and read what they say. The site\'s robots file explains how its robots write. Count along the alphabet strip in the console.',
  create() { return createLevel2(); },
};

function createLevel2() {
  const ANSWER = 'OUT';
  const GRAV = 2000, JUMP = 720, RUN = 270;
  const plats = [
    { x: 0, y: 500, w: 380, h: 40, label: '<footer>', ground: true },
    { x: 520, y: 500, w: 440, h: 40, label: '<footer>', ground: true },
    { x: 110, y: 410, w: 150, h: 18, label: '[ Submit ]' },
    { x: 300, y: 325, w: 180, h: 18, label: '🔍 Search…' },
    { x: 130, y: 235, w: 130, h: 18, label: '♥ Like' },
    { x: 540, y: 255, w: 110, h: 16, label: '═ scrollbar ═', move: { min: 540, max: 740, speed: 70, dir: 1 } },
    { x: 770, y: 170, w: 190, h: 18, label: 'nav ▸ home | about' },
  ];
  const images = [
    { x: 172, y: 191, w: 48, h: 40, part: 1, alt: 'R', found: false },
    { x: 890, y: 126, w: 48, h: 40, part: 2, alt: 'X', found: false },
    { x: 690, y: 456, w: 48, h: 40, part: 3, alt: 'W', found: false },
  ];
  const robots = { x: 24, y: 432, w: 58, h: 66 };
  const consoleBox = { x: 880, y: 432, w: 62, h: 66 };
  const START = { x: 120, y: 440 };
  const p = { x: START.x, y: START.y, w: 26, h: 36, vx: 0, vy: 0, onGround: false, carry: null, flip: false };
  let readRobots = false;
  let over = new Set();
  let lastGuess = '';

  const hit = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

  function openRobots() {
    readRobots = true;
    Game.addNote(2, 'robots', 'robots.txt: <i>every letter we write is shifted FORWARD 3. Step each one BACK 3 to read it (D → A).</i>');
    Game.openPanel('🤖 robots.txt', `
      <pre class="mono"># robots.txt — broken.site
User-agent: *
Disallow: /exit

# Note to humans:
# We hide our words in the alt text of broken images.
# Every letter we write is shifted FORWARD 3.
# To read us, step each letter BACK 3.   (D → A, E → B)</pre>
      <p>Saved to <b>Notes</b>.</p>
      <div class="row"><button class="btn primary" type="button" data-close>Close</button></div>`,
    { onOpen: (b) => { b.onclick = (e) => { if (e.target.closest('[data-close]')) Game.closePanel(); }; } });
  }

  function revealImage(img) {
    if (img.found) return;
    img.found = true;
    Game.addNote(2, 'alt' + img.part, `Broken image alt text: <span class="mono">alt="piece ${img.part} of 3: ${img.alt}"</span>`);
    UI.toast(`Broken image says: alt="piece ${img.part} of 3: ${img.alt}"`, 'good');
  }

  function openConsole() {
    if (Game.solved[1]) {
      Game.openPanel('DevTools console', `<p>Already decoded. Fragment 2 is <b class="mono">${esc(Game.fragments[1])}</b>.</p>
        <div class="row"><button class="btn primary" type="button" data-go>Go to Level 3 &rarr;</button></div>`,
      { onOpen: (b) => { b.onclick = (e) => { if (e.target.closest('[data-go]')) { Game.closePanel(true); Game.enterLevel(3); } }; } });
      return;
    }
    Game.openPanel('&gt;_ DevTools console'.replace('&gt;', '>'), '', { onOpen: (b) => renderConsole(b, '') });
  }

  function renderConsole(body, feedback, kind) {
    const pieces = images.map((i) => `<span class="piece ${i.found ? 'found' : ''}">piece ${i.part}: <b>${i.found ? i.alt : '?'}</b></span>`).join('');
    const alpha = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').map((c, i) => `<span>${c}<small>${i + 1}</small></span>`).join('');
    const found = images.filter((i) => i.found).length;
    body.innerHTML = `
      <p class="mono muted">&gt; document.querySelectorAll('img[broken]').alt</p>
      <div class="pieces">${pieces}</div>
      <p class="muted">Pieces found: ${found} / 3 &middot; robots.txt: ${readRobots ? '<b>read</b> (see Notes)' : 'not read yet'}</p>
      <p>Decode the hidden word and enter it.</p>
      <div class="alpha" aria-hidden="true">${alpha}</div>
      <form class="row" data-form>
        <label class="sr" for="decodeInput" style="position:absolute;left:-9999px">Decoded word</label>
        <input class="text-input" id="decodeInput" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="12" placeholder="decoded word" value="${esc(lastGuess)}">
        <button class="btn primary" type="submit">Run &#9654;</button>
      </form>
      <p class="feedback ${kind || ''}" role="alert">${feedback || ''}</p>`;
    body.onsubmit = (e) => {
      e.preventDefault();
      submit(body, $('#decodeInput', body).value);
    };
  }

  function submit(body, raw) {
    if (!Game.live()) return;
    const guess = String(raw).toUpperCase().replace(/[^A-Z]/g, '');
    lastGuess = guess;
    if (guess === ANSWER) {
      if (Game.solve(2, ANSWER)) Game.storyBeat(2);
      return;
    }
    Game.stats.wrong++;
    const found = images.filter((i) => i.found).length;
    let msg;
    if (!guess) msg = 'Console error: nothing to run. Type the decoded word.';
    else if (guess === 'RXW') msg = 'Console error: that is still the encoded text. Apply the robots.txt rule to each letter.';
    else if (found < 3) msg = `Console error: you've only found ${found} of 3 pieces. Explore the page; broken images hide them.`;
    else if (guess.length !== 3) msg = 'Console error: the word has one letter per piece (3 letters).';
    else if (guess === 'UAZ') msg = 'Console error: you shifted forward. The robots say to step BACK.';
    else msg = 'Console error: decode failed. Step each letter back 3 places using the alphabet strip.';
    renderConsole(body, msg + ' Try again.', 'bad');
    const inp = $('#decodeInput', body); inp.focus(); inp.select();
  }

  return {
    _debug() { return { p, images, readRobots }; },
    objective() {
      if (Game.solved[1]) return 'Level 2 solved. Open the "Address Bar" tab to continue.';
      const found = images.filter((i) => i.found).length;
      if (found < 3) return `Touch the broken images to read their alt text (${found}/3). Read 🤖 robots.txt. Don't fall in the 404 pit (−3s).`;
      if (!readRobots) return 'All pieces found. Read 🤖 robots.txt (far left) to learn the code, then use the >_ console.';
      return 'Go to the >_ console (far right) and enter the decoded word.';
    },

    update(dt) {
      // moving platform
      for (const pl of plats) {
        pl.dx = 0;
        if (pl.move) {
          const m = pl.move;
          const nx = Math.max(m.min, Math.min(m.max, pl.x + m.dir * m.speed * dt));
          pl.dx = nx - pl.x; pl.x = nx;
          if (pl.x <= m.min || pl.x >= m.max) m.dir *= -1;
        }
      }
      if (p.carry && p.onGround) p.x += p.carry.dx;

      const dir = (Input.held.right ? 1 : 0) - (Input.held.left ? 1 : 0);
      p.vx = dir * RUN;
      if (dir) p.flip = dir < 0;
      if ((Input.held.jump || Input.held.up) && p.onGround) { p.vy = -JUMP; p.onGround = false; p.carry = null; }
      p.vy = Math.min(900, p.vy + GRAV * dt);

      p.x = Math.max(0, Math.min(W - p.w, p.x + p.vx * dt));
      const prevBottom = p.y + p.h;
      p.y += p.vy * dt;
      p.onGround = false; p.carry = null;
      if (p.vy >= 0) {
        for (const pl of plats) {
          if (p.x + p.w > pl.x + 2 && p.x < pl.x + pl.w - 2 && prevBottom <= pl.y + 1 && p.y + p.h >= pl.y) {
            p.y = pl.y - p.h; p.vy = 0; p.onGround = true; p.carry = pl.move ? pl : null;
            break;
          }
        }
      }
      if (p.y < 0) { p.y = 0; p.vy = Math.max(0, p.vy); }

      // fell into the 404 pit
      if (p.y > H + 20) {
        Game.stats.falls++;
        Object.assign(p, { x: START.x, y: START.y, vx: 0, vy: 0 });
        Game.penalize(3, '404: you fell out of the page. Back to the top (−3s).');
        return;
      }

      // triggers (on entering)
      const nowOver = new Set();
      for (const img of images) if (hit(p, img)) { nowOver.add('img' + img.part); revealImage(img); }
      if (hit(p, robots)) { nowOver.add('robots'); if (!over.has('robots')) { over = nowOver; openRobots(); return; } }
      if (hit(p, consoleBox)) { nowOver.add('console'); if (!over.has('console')) { over = nowOver; openConsole(); return; } }
      if (Input.pressed.has('action')) {
        if (nowOver.has('robots')) openRobots();
        else if (nowOver.has('console')) openConsole();
        else UI.toast('Nothing to use here. Walk into 🤖 robots.txt or the >_ console.', 'info');
      }
      over = nowOver;
    },

    draw(ctx, t) {
      // page background
      ctx.fillStyle = '#0a1024'; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#10183a'; ctx.fillRect(0, 0, W, 40);
      Draw.label(ctx, 'broken.site: Welcome to my homepage!!! (under construction 🚧)', 16, 20, { size: 14, align: 'left', color: '#9aa6c8' });
      ctx.strokeStyle = 'rgba(167,139,250,.07)';
      for (let y = 60; y < 480; y += 28) { ctx.beginPath(); ctx.moveTo(30, y); ctx.lineTo(30 + ((y * 37) % 400) + 200, y); ctx.lineWidth = 8; ctx.stroke(); }
      ctx.lineWidth = 1;
      // 404 pit
      ctx.fillStyle = '#05060d'; ctx.fillRect(380, 500, 140, 40);
      Draw.label(ctx, '404 ↓', 450, 520, { size: 18, color: '#fb7185', weight: 800 });
      // platforms
      for (const pl of plats) {
        ctx.fillStyle = pl.ground ? '#1b2442' : pl.move ? '#3b2f6b' : '#24305e';
        Draw.rr(ctx, pl.x, pl.y, pl.w, pl.h, pl.ground ? 0 : 6); ctx.fill();
        ctx.strokeStyle = pl.move ? '#a78bfa' : '#5eead4'; ctx.globalAlpha = 0.6; ctx.stroke(); ctx.globalAlpha = 1;
        Draw.label(ctx, pl.label, pl.x + pl.w / 2, pl.y + Math.min(pl.h, 20) / 2 + (pl.ground ? 2 : 0), { size: 11, color: '#c7d2fe' });
      }
      // broken images
      for (const img of images) {
        ctx.fillStyle = '#e5e7eb';
        ctx.fillRect(img.x, img.y, img.w, img.h);
        ctx.strokeStyle = '#94a3b8'; ctx.strokeRect(img.x, img.y, img.w, img.h);
        // torn-picture icon
        ctx.fillStyle = '#64748b';
        ctx.beginPath(); ctx.moveTo(img.x + 6, img.y + img.h - 6); ctx.lineTo(img.x + 18, img.y + 16); ctx.lineTo(img.x + 28, img.y + 26);
        ctx.lineTo(img.x + 34, img.y + 20); ctx.lineTo(img.x + img.w - 6, img.y + img.h - 6); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = '#fb7185'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(img.x + 30, img.y); ctx.lineTo(img.x + 22, img.y + 14); ctx.lineTo(img.x + 32, img.y + 22); ctx.stroke(); ctx.lineWidth = 1;
        if (img.found) Draw.label(ctx, `alt="piece ${img.part}/3: ${img.alt}"`, img.x + img.w / 2, img.y - 12, { size: 12, color: '#c4b5fd', bg: 'rgba(6,10,22,.9)' });
        else Draw.label(ctx, '?', img.x + img.w / 2, img.y - 10 + Math.sin(t * 4 + img.part) * 2, { size: 14, color: '#c4b5fd', weight: 800 });
      }
      // robots.txt sign
      ctx.fillStyle = readRobots ? '#1c3b38' : '#2a2148';
      Draw.rr(ctx, robots.x, robots.y, robots.w, robots.h, 8); ctx.fill();
      ctx.strokeStyle = '#a78bfa'; ctx.stroke();
      Draw.label(ctx, '🤖', robots.x + robots.w / 2, robots.y + 24, { size: 24 });
      Draw.label(ctx, 'robots.txt', robots.x + robots.w / 2, robots.y + 52, { size: 10, color: '#c4b5fd' });
      // console terminal
      ctx.fillStyle = Game.solved[1] ? '#123b2a' : '#0f2b33';
      Draw.rr(ctx, consoleBox.x, consoleBox.y, consoleBox.w, consoleBox.h, 8); ctx.fill();
      ctx.strokeStyle = '#5eead4'; ctx.stroke();
      Draw.label(ctx, Game.solved[1] ? '✓' : '>_', consoleBox.x + consoleBox.w / 2, consoleBox.y + 26, { size: 22, color: '#5eead4', weight: 800 });
      Draw.label(ctx, 'console', consoleBox.x + consoleBox.w / 2, consoleBox.y + 52, { size: 10, color: '#5eead4' });
      // player
      Draw.pointer(ctx, p.x + p.w / 2, p.y + p.h / 2, 40, { flip: p.flip });
    },
  };
}
