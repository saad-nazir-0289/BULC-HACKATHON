/* Level 3: Address Bar. Top-down room + COMBINE puzzle (uses both fragments).
 * Each run: furniture shuffles, the 📝 note hides behind a different object, fake exits move,
 * and the note shows which fragment goes first (🍪 then 🤖, or 🤖 then 🍪).
 * Fake exits (✕, ←, 🏠) loop the player back to the middle. */
'use strict';

Levels[3] = {
  name: 'Address Bar',
  icon: '🌐',
  url: 'tab://exit/',
  hint: '📝 Something is hiding behind the furniture. It shows the order of your two fragments.',
  create() { return createLevel3(); },
};

function createLevel3() {
  const ROOM = { x: 20, y: 110, w: 920, h: 410 };
  const SPEED = 260;
  const START = { x: 466, y: 200 };
  const run = Game.run;
  const order = run.l1First ? [0, 1] : [1, 0]; // fragment index for socket 1, socket 2

  const SLOTS = shuffle([{ x: 60, y: 370 }, { x: 740, y: 370 }, { x: 360, y: 300 }, { x: 680, y: 250 }, { x: 120, y: 230 }]);
  const FURN = shuffle([
    { label: '⬇ Downloads', w: 170, h: 46 },
    { label: '⚙ Settings', w: 140, h: 56 },
    { label: '🍪 Accept all?', w: 220, h: 44 },
    { label: '🗑 Trash', w: 110, h: 56 },
  ]);
  const obstacles = FURN.map((f, i) => ({ ...f, x: Math.min(SLOTS[i].x, ROOM.x + ROOM.w - f.w - 4), y: SLOTS[i].y }));
  const hideBehind = pick(obstacles);
  const note = { x: hideBehind.x + rand(10, hideBehind.w - 50), y: hideBehind.y + hideBehind.h + 4, w: 38, h: 38 };

  const urlBar = { x: rand(200, 300), y: 110, w: 440, h: 40 };
  const fakeExits = [
    { icon: '✕', x: rand(0, 1) ? 880 : 34, y: 124, w: 44, h: 44 },
    rand(0, 1) ? { icon: '←', x: 20, y: rand(200, 300), w: 36, h: 90 } : { icon: '←', x: 904, y: rand(200, 300), w: 36, h: 90 },
    { icon: '🏠', x: rand(300, 600), y: 484, w: 80, h: 36 },
  ];
  const decoys = shuffle(['HOME', 'BACK', 'TAB', 'WWW', 'NEW']).slice(0, 2);
  const chips = shuffle([
    { text: Game.fragments[0], icon: '🍪', real: 0 },
    { text: Game.fragments[1], icon: '🤖', real: 1 },
    ...decoys.map((d) => ({ text: d, icon: '🔗', real: -1 })),
  ]);
  const p = { x: START.x, y: START.y, w: 28, h: 36, flip: false };
  let readNote = false, over = new Set(), sockets = [], layer = null;

  const hit = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  const blocked = (r) => obstacles.some((o) => hit(r, o));

  function loopBack(icon) {
    Game.stats.loops++;
    FX.burst(p.x + 14, p.y + 18, PAL.red, 30);
    Object.assign(p, { x: START.x, y: START.y });
    FX.burst(p.x + 14, p.y + 18, PAL.petal, 30);
    FX.pop(p.x + 14, p.y - 10, '↻', PAL.red);
    FX.kick(8); Sound.loop();
    UI.toast(`${icon} … ↻ same page`, 'info');
  }

  const orderIcons = () => order.map((i) => (i === 0 ? '🍪' : '🤖'));

  function noteHtml() {
    const [a, b] = orderIcons();
    return `<div class="note-card"><div class="mono">tab://exit/</div><div class="note-order"><span>${a}</span>+<span>${b}</span></div></div>`;
  }

  function openNote() {
    if (!readNote) { readNote = true; Sound.clue(); FX.burst(note.x + 19, note.y + 19, PAL.petal, 30); }
    const [a, b] = orderIcons();
    Game.addNote(3, 'note', `📝 tab://exit/ ${a} + ${b}`);
    Game.infoPanel('📝 Note', noteHtml(), 'OK');
  }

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
      ${readNote ? noteHtml() : ''}
      <div class="urlrow"><span class="prefix">tab://exit/</span>${sock}</div>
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
    let msg;
    if (sockets.some((c) => c.real < 0)) msg = '404 · that’s not one of your fragments';
    else msg = '404 · wrong order';
    sockets = [];
    Game.wrong(10);
    if (Game.live()) renderUrl(body, `${msg} (−10s)`, 'bad');
  }

  return {
    _debug: () => ({ p, note, urlBar, fakeExits, chips, order }),
    objective() {
      return readNote ? '🌐 Walk to the address bar · build the exit' : '📝 Find the hidden note &nbsp;·&nbsp; <span class="muted">red exits are fake</span>';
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
      if (hit(p, note)) { nowOver.add('note'); if (!over.has('note')) { over = nowOver; openNote(); return; } }
      if (hit(p, { ...urlBar, h: urlBar.h + 6 })) { nowOver.add('url'); if (!over.has('url')) { over = nowOver; openUrl(); return; } }
      if (Input.pressed.has('action')) { if (nowOver.has('note')) openNote(); else if (nowOver.has('url')) openUrl(); }
      over = nowOver;
    },

    draw(ctx, t) {
      if (!layer) {
        layer = Draw.layer(W, H, (g) => {
          Draw.sky(g, W, 110, { scenery: false });
          Draw.tree(g, 60, 112, 90); Draw.tree(g, 900, 112, 84);
          Draw.pagoda(g, 770, 22, 60, 86);
          Draw.label(g, 'THE LAST TAB', W / 2, 30, { size: 26, color: PAL.paper, outline: PAL.ink, outlineW: 6 });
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
      Draw.label(ctx, `🍪 ${Game.fragments[0] || '???'}`, W / 2 - 100, 76, { size: 20, color: PAL.ink, bg: PAL.paper, border: PAL.orange });
      Draw.label(ctx, `🤖 ${Game.fragments[1] || '???'}`, W / 2 + 100, 76, { size: 20, color: PAL.ink, bg: PAL.paper, border: PAL.purple });
      // the address bar: the only real exit
      const pulse = 0.5 + 0.5 * Math.sin(t * 3);
      ctx.fillStyle = PAL.ink; Draw.rr(ctx, urlBar.x, urlBar.y + 8, urlBar.w, urlBar.h - 4, 18); ctx.fill();
      ctx.fillStyle = PAL.paper; Draw.rr(ctx, urlBar.x, urlBar.y + 4, urlBar.w, urlBar.h - 4, 18); ctx.fill();
      ctx.strokeStyle = PAL.teal; ctx.lineWidth = 3 + 2 * pulse; ctx.stroke();
      Draw.label(ctx, `🌐 tab://exit/${Math.floor(t * 2) % 2 ? '▌' : ''}`, urlBar.x + 20, urlBar.y + 23, { size: 18, color: PAL.ink, align: 'left' });
      // note peeking out from behind furniture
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
