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
    { label: '⬇ Downloads', w: 170, h: 46, color: '#1f2a5c' },
    { label: '⚙ Settings', w: 140, h: 56, color: '#1f2a5c' },
    { label: '🍪 Accept all?', w: 220, h: 44, color: '#3b2f6b' },
    { label: '🗑 Trash', w: 110, h: 56, color: '#1f2a5c' },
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
  let readNote = false, over = new Set(), sockets = [];

  const hit = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  const blocked = (r) => obstacles.some((o) => hit(r, o));

  function loopBack(icon) {
    Game.stats.loops++;
    FX.burst(p.x + 14, p.y + 18, '#fb7185', 30);
    Object.assign(p, { x: START.x, y: START.y });
    FX.burst(p.x + 14, p.y + 18, '#5eead4', 30);
    FX.pop(p.x + 14, p.y - 10, '↻', '#5eead4');
    FX.kick(8); Sound.loop();
    UI.toast(`${icon} … ↻ same page`, 'info');
  }

  const orderIcons = () => order.map((i) => (i === 0 ? '🍪' : '🤖'));

  function noteHtml() {
    const [a, b] = orderIcons();
    return `<div class="note-card"><div class="mono">tab://exit/</div><div class="note-order"><span>${a}</span>+<span>${b}</span></div></div>`;
  }

  function openNote() {
    if (!readNote) { readNote = true; Sound.clue(); FX.burst(note.x + 19, note.y + 19, '#fde047', 30); }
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
      Draw.bg(ctx, t, '#08102a', '#0d1a2e');
      ctx.fillStyle = 'rgba(16,24,58,.9)'; ctx.fillRect(0, 0, W, 100);
      Draw.label(ctx, 'THE LAST TAB', W / 2, 34, { size: 22, color: '#5eead4', weight: 900, glow: '#5eead4' });
      Draw.label(ctx, `🍪 ${Game.fragments[0] || '???'}`, W / 2 - 90, 74, { size: 17, color: '#c4b5fd', bg: '#221a44', mono: true });
      Draw.label(ctx, `🤖 ${Game.fragments[1] || '???'}`, W / 2 + 90, 74, { size: 17, color: '#c4b5fd', bg: '#221a44', mono: true });
      // address bar: the real exit
      const glow = 0.5 + 0.5 * Math.sin(t * 3);
      Draw.glow(ctx, '#5eead4', 10 + 20 * glow, () => {
        ctx.fillStyle = '#0b1124'; Draw.rr(ctx, urlBar.x, urlBar.y + 4, urlBar.w, urlBar.h - 4, 20); ctx.fill();
        ctx.strokeStyle = '#5eead4'; ctx.lineWidth = 3; ctx.stroke();
      });
      Draw.label(ctx, `🌐 tab://exit/${Math.floor(t * 2) % 2 ? '▌' : ' '}`, urlBar.x + 20, urlBar.y + 24, { size: 17, color: '#5eead4', align: 'left', mono: true });
      // fake exits
      for (const f of fakeExits) {
        Draw.glow(ctx, '#fb7185', 14, () => {
          ctx.fillStyle = '#3b1220'; Draw.rr(ctx, f.x, f.y, f.w, f.h, 8); ctx.fill();
          ctx.strokeStyle = '#fb7185'; ctx.lineWidth = 2; ctx.stroke();
        });
        Draw.label(ctx, f.icon, f.x + f.w / 2, f.y + f.h / 2, { size: 20, color: '#fb7185', weight: 900 });
      }
      // note (peeks out from behind the furniture)
      Draw.glow(ctx, '#fde047', readNote ? 0 : 10 + 8 * glow, () => {
        ctx.save(); ctx.translate(note.x + 19, note.y + 19); ctx.rotate(-0.14);
        ctx.fillStyle = readNote ? '#a3e635' : '#fde047'; ctx.fillRect(-17, -17, 34, 34);
        ctx.fillStyle = '#713f12'; ctx.fillRect(-11, -7, 22, 2); ctx.fillRect(-11, -1, 18, 2); ctx.fillRect(-11, 5, 20, 2);
        ctx.restore();
      });
      for (const o of obstacles) {
        Draw.glow(ctx, '#6366f1', 10, () => { ctx.fillStyle = o.color; Draw.rr(ctx, o.x, o.y, o.w, o.h, 9); ctx.fill(); });
        ctx.strokeStyle = 'rgba(129,140,248,.6)'; ctx.lineWidth = 1.5; Draw.rr(ctx, o.x, o.y, o.w, o.h, 9); ctx.stroke();
        Draw.label(ctx, o.label, o.x + o.w / 2, o.y + o.h / 2, { size: 13, color: '#c7d2fe' });
      }
      Draw.pointer(ctx, p.x + p.w / 2, p.y + p.h / 2, 42, { flip: p.flip });
    },
  };
}
