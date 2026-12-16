/* Level 3: Address Bar. Top-down room + COMBINE puzzle.
 * Clue: a sticky note hidden behind the Downloads box gives the exit address format and fragment order.
 * Fake exits (✕ and ← Back) loop the player back to the middle of the room.
 * Answer: tab://exit/ + fragment 1 + fragment 2  =  tab://exit/logout */
'use strict';

Levels[3] = {
  name: 'Address Bar',
  url: 'tab://exit/',
  hint: 'Every exit in this room is fake except one: the address bar. Something small is hiding behind the downloads. Your two fragments are not separate answers.',
  create() { return createLevel3(); },
};

function createLevel3() {
  const ROOM = { x: 20, y: 110, w: 920, h: 410 };
  const SPEED = 250;
  const START = { x: 466, y: 220 };
  const obstacles = [
    { x: 60, y: 380, w: 170, h: 44, label: '⬇ Downloads (3)', color: '#24305e' },
    { x: 330, y: 300, w: 300, h: 44, label: '🍪 We value your privacy [Accept all]', color: '#3b2f6b' },
    { x: 740, y: 380, w: 130, h: 60, label: '⚙ Settings', color: '#24305e' },
  ];
  const urlBar = { x: 250, y: 110, w: 460, h: 40 };
  const fakeClose = { x: 880, y: 124, w: 44, h: 44 };
  const fakeBack = { x: 20, y: 250, w: 36, h: 90 };
  const note = { x: 74, y: 448, w: 40, h: 40 };
  const p = { x: START.x, y: START.y, w: 28, h: 36, flip: false };
  let readNote = false;
  let over = new Set();
  let lastGuess = '';

  const hit = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  const blocked = (r) => obstacles.some((o) => hit(r, o));

  function loopBack(what) {
    Game.stats.loops++;
    Object.assign(p, { x: START.x, y: START.y });
    UI.toast(`${what}… the tab reloads. Same page. (loop #${Game.stats.loops})`, 'info');
    const b = $('.browser');
    b.classList.remove('shake'); void b.offsetWidth; b.classList.add('shake');
  }

  function openNote() {
    readNote = true;
    Game.addNote(3, 'sticky', 'Sticky note: <i>"Exit = <span class="mono">tab://exit/</span> + what you remembered + what you decoded. One word. No spaces."</i>');
    Game.openPanel('📝 Sticky note (behind the Downloads)', `
      <pre class="mono">I got out once. The only real exit is the address bar.
Every ✕ and every Back just reloads this page.

Type:   tab://exit/  +  what you REMEMBERED
                     +  what you DECODED

One word, no spaces. Order matters.
— a previous visitor</pre>
      <p>Saved to <b>Notes</b>. Your fragments are in the HUD.</p>
      <div class="row"><button class="btn primary" type="button" data-close>Close</button></div>`,
    { onOpen: (b) => { b.onclick = (e) => { if (e.target.closest('[data-close]')) Game.closePanel(); }; } });
  }

  function openUrlBar() {
    Game.openPanel('🌐 Address bar: the only real exit', '', { onOpen: (b) => renderUrl(b, '') });
  }

  function renderUrl(body, feedback, kind) {
    const [f1, f2] = Game.fragments;
    body.innerHTML = `
      <p>Type an address and press <b>Go</b>. Wrong addresses just reload the page; you can try again.</p>
      <p class="muted">Your fragments (tap to insert):</p>
      <div class="chips">
        <button class="chip" type="button" data-ins="${esc(f1)}">&#10022; Fragment 1 (remembered): <b>${esc(f1)}</b></button>
        <button class="chip" type="button" data-ins="${esc(f2)}">&#10022; Fragment 2 (decoded): <b>${esc(f2)}</b></button>
      </div>
      <form data-form>
        <label for="urlInput" style="position:absolute;left:-9999px">Address after tab://exit/</label>
        <div class="urlrow">
          <span class="prefix">tab://exit/</span>
          <input class="text-input" id="urlInput" autocomplete="off" autocapitalize="none" spellcheck="false" maxlength="40" placeholder="…" value="${esc(lastGuess)}">
        </div>
        <div class="row">
          <button class="btn ghost" type="button" data-clear>Clear</button>
          <button class="btn primary" type="submit">Go &rarr;</button>
        </div>
      </form>
      <p class="feedback ${kind || ''}" role="alert">${feedback || ''}</p>
      ${readNote ? '' : '<p class="muted">Not sure what to type? Something in this room explains the address format.</p>'}`;
    const inp = $('#urlInput', body);
    body.onclick = (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.ins) { inp.value = (inp.value + b.dataset.ins.toLowerCase()).slice(0, 40); inp.focus(); }
      else if ('clear' in b.dataset) { inp.value = ''; inp.focus(); }
    };
    body.onsubmit = (e) => { e.preventDefault(); submit(body, inp.value); };
  }

  function submit(body, raw) {
    if (!Game.live()) return; // after 00:00 nothing can win
    lastGuess = String(raw).trim();
    const word = lastGuess.toLowerCase()
      .replace(/^[a-z]+:\/\//, '')
      .replace(/^exit\//, '')
      .replace(/[^a-z]/g, '');
    const f1 = Game.fragments[0].toLowerCase(), f2 = Game.fragments[1].toLowerCase();
    if (word === f1 + f2) { Game.win(); return; }
    Game.stats.wrong++;
    let msg;
    if (!word) msg = 'Nothing typed. The address bar needs a page after tab://exit/.';
    else if (word === f2 + f1) msg = `tab://exit/${word}: 404. Both pieces are there, but in the wrong order. Which came first?`;
    else if (word === f1 || word === f2) msg = `tab://exit/${word}: 404. Only one fragment. The exit needs both.`;
    else if (word.includes(f1) && word.includes(f2)) msg = `tab://exit/${word}: 404. Use only your two fragments, nothing extra.`;
    else msg = `tab://exit/${word}: 404, page not found. The page reloads. Use your fragments.`;
    renderUrl(body, msg, 'bad');
    const inp = $('#urlInput', body); inp.focus(); inp.select();
  }

  return {
    _debug() { return { p, readNote }; },
    objective() {
      if (!readNote) return 'Find the only real exit. Fake exits loop you back. Search the room for a clue about the address.';
      return 'Walk up to the address bar at the top and type the exit address using BOTH fragments.';
    },

    update(dt) {
      const d = { x: (Input.held.right ? 1 : 0) - (Input.held.left ? 1 : 0), y: (Input.held.down ? 1 : 0) - (Input.held.up ? 1 : 0) };
      const len = Math.hypot(d.x, d.y) || 1;
      const nx = p.x + (d.x / len) * SPEED * dt;
      const ny = p.y + (d.y / len) * SPEED * dt;
      if (d.x) p.flip = d.x < 0;
      const clampX = Math.max(ROOM.x, Math.min(ROOM.x + ROOM.w - p.w, nx));
      if (!blocked({ ...p, x: clampX })) p.x = clampX;
      const clampY = Math.max(ROOM.y, Math.min(ROOM.y + ROOM.h - p.h, ny));
      if (!blocked({ ...p, y: clampY })) p.y = clampY;

      if (hit(p, fakeClose)) { loopBack('You touched ✕ Close'); return; }
      if (hit(p, fakeBack)) { loopBack('You walked through ← Back'); return; }

      const nowOver = new Set();
      const touchUrl = hit(p, { ...urlBar, h: urlBar.h + 6 });
      if (hit(p, note)) { nowOver.add('note'); if (!over.has('note')) { over = nowOver; openNote(); return; } }
      if (touchUrl) { nowOver.add('url'); if (!over.has('url')) { over = nowOver; openUrlBar(); return; } }
      if (Input.pressed.has('action')) {
        if (nowOver.has('note')) openNote();
        else if (nowOver.has('url')) openUrlBar();
        else UI.toast('Nothing to use here. Walk up to the address bar or a clue.', 'info');
      }
      over = nowOver;
    },

    draw(ctx, t) {
      ctx.fillStyle = '#0b1020'; ctx.fillRect(0, 0, W, H);
      // browser "window" header drawn inside the room
      ctx.fillStyle = '#10183a'; ctx.fillRect(0, 0, W, 100);
      Draw.label(ctx, 'THE LAST TAB: every exit leads back here… except one', W / 2, 30, { size: 16, color: '#9aa6c8' });
      // fragments on pedestals
      const [f1, f2] = Game.fragments;
      Draw.label(ctx, `✦ 1: ${f1 || '???'}`, 120, 70, { size: 16, color: '#c4b5fd', bg: '#221a44', weight: 800 });
      Draw.label(ctx, `✦ 2: ${f2 || '???'}`, 300, 70, { size: 16, color: '#c4b5fd', bg: '#221a44', weight: 800 });
      // floor grid
      ctx.fillStyle = '#0d1430'; ctx.fillRect(ROOM.x, ROOM.y, ROOM.w, ROOM.h);
      ctx.strokeStyle = 'rgba(94,234,212,.06)';
      for (let x = ROOM.x; x < ROOM.x + ROOM.w; x += 40) { ctx.beginPath(); ctx.moveTo(x, ROOM.y); ctx.lineTo(x, ROOM.y + ROOM.h); ctx.stroke(); }
      for (let y = ROOM.y; y < ROOM.y + ROOM.h; y += 40) { ctx.beginPath(); ctx.moveTo(ROOM.x, y); ctx.lineTo(ROOM.x + ROOM.w, y); ctx.stroke(); }
      ctx.strokeStyle = '#2a3560'; ctx.lineWidth = 2; ctx.strokeRect(ROOM.x, ROOM.y, ROOM.w, ROOM.h); ctx.lineWidth = 1;
      // address bar (real exit)
      const glow = 0.5 + 0.5 * Math.sin(t * 3);
      ctx.fillStyle = '#0b1124';
      Draw.rr(ctx, urlBar.x, urlBar.y + 4, urlBar.w, urlBar.h - 4, 20); ctx.fill();
      ctx.strokeStyle = `rgba(94,234,212,${0.5 + glow * 0.5})`; ctx.lineWidth = 3; ctx.stroke(); ctx.lineWidth = 1;
      Draw.label(ctx, '🌐 tab://exit/ ▌', urlBar.x + 18, urlBar.y + 24, { size: 16, color: '#5eead4', align: 'left' });
      Draw.label(ctx, '↑ walk here to type', urlBar.x + urlBar.w - 70, urlBar.y + 24, { size: 11, color: '#9aa6c8' });
      // fake exits
      ctx.fillStyle = '#3b1220'; Draw.rr(ctx, fakeClose.x, fakeClose.y, fakeClose.w, fakeClose.h, 8); ctx.fill();
      ctx.strokeStyle = '#fb7185'; ctx.stroke();
      Draw.label(ctx, '✕', fakeClose.x + 22, fakeClose.y + 20, { size: 22, color: '#fb7185', weight: 800 });
      Draw.label(ctx, 'close', fakeClose.x + 22, fakeClose.y + 54, { size: 10, color: '#fb7185' });
      ctx.fillStyle = '#3b1220'; Draw.rr(ctx, fakeBack.x, fakeBack.y, fakeBack.w, fakeBack.h, 6); ctx.fill();
      ctx.strokeStyle = '#fb7185'; ctx.stroke();
      Draw.label(ctx, '←', fakeBack.x + 18, fakeBack.y + 38, { size: 22, color: '#fb7185', weight: 800 });
      Draw.label(ctx, 'back', fakeBack.x + 18, fakeBack.y + 64, { size: 10, color: '#fb7185' });
      // sticky note (drawn before the box so it peeks out from behind)
      ctx.fillStyle = readNote ? '#a3e635' : '#fde047';
      ctx.save(); ctx.translate(note.x + 20, note.y + 20); ctx.rotate(-0.12);
      ctx.fillRect(-18, -18, 36, 36);
      ctx.fillStyle = '#713f12'; ctx.fillRect(-12, -8, 24, 2); ctx.fillRect(-12, -2, 20, 2); ctx.fillRect(-12, 4, 22, 2);
      ctx.restore();
      // obstacles
      for (const o of obstacles) {
        ctx.fillStyle = o.color; Draw.rr(ctx, o.x, o.y, o.w, o.h, 8); ctx.fill();
        ctx.strokeStyle = '#5eead4'; ctx.globalAlpha = 0.4; ctx.stroke(); ctx.globalAlpha = 1;
        Draw.label(ctx, o.label, o.x + o.w / 2, o.y + o.h / 2, { size: 12, color: '#c7d2fe' });
      }
      // player
      Draw.pointer(ctx, p.x + p.w / 2, p.y + p.h / 2, 40, { flip: p.flip });
    },
  };
}
