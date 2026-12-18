/* 3D story cutscenes (Three.js). Loaded as a module; it registers window.Story3D.
 * js/story.js runs the timeline (captions, sounds, skip, clock pause) and asks this file
 * to build a scene, move it every frame and render it. */
import * as THREE from './vendor/three.min.js';

const C = {
  ink: 0x4a2c1f, wine: 0x5b2e3c, paper: 0xf8ecd6, paperEdge: 0xe2c9a0, wood: 0x8a5a3c, woodDark: 0x5b3426,
  red: 0xd9483b, orange: 0xf08a3c, gold: 0xf5c542, pink: 0xf7a8c0, petal: 0xffc6d9, blossom: 0xf6a3bd,
  blossom2: 0xffc2d4, ground: 0xf1c9a5, path: 0xe7b98f, iron: 0x3c2830, mountain: 0xe59ab0,
};

/* ---------- shared bits ---------- */
let renderer = null, canvas = null;
const toonRamp = (() => {
  const t = new THREE.DataTexture(new Uint8Array([90, 170, 255]), 3, 1, THREE.RedFormat);
  t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true;
  return t;
})();
const toon = (color, o = {}) => new THREE.MeshToonMaterial({ color, gradientMap: toonRamp, ...o });
const basic = (color, o = {}) => new THREE.MeshBasicMaterial({ color, ...o });
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const seg = (t, a, b) => clamp01((t - a) / (b - a));
const lerp = (a, b, k) => a + (b - a) * k;
const easeOut = (k) => 1 - (1 - k) * (1 - k);
const easeIn = (k) => k * k;
const easeInOut = (k) => (k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2);
const bounce = (k) => {
  const n = 7.5625, d = 2.75;
  if (k < 1 / d) return n * k * k;
  if (k < 2 / d) return n * (k -= 1.5 / d) * k + 0.75;
  if (k < 2.5 / d) return n * (k -= 2.25 / d) * k + 0.9375;
  return n * (k -= 2.625 / d) * k + 0.984375;
};
const rnd = (a, b) => a + Math.random() * (b - a);
const FONT = '"Nunito", "Segoe UI", system-ui, sans-serif';

/** A flat card with text drawn on it (for tab names, the ✕, the fragment chip, the address bar). */
function textCard(text, { h = 0.4, color = '#4a2c1f', bg = null, border = null, px = 72, mono = false, minW = 0 } = {}) {
  const cv = document.createElement('canvas'), g = cv.getContext('2d');
  const font = `900 ${px}px ${mono ? '"JetBrains Mono", monospace' : FONT}`;
  g.font = font;
  const pad = bg ? px * 0.5 : px * 0.1;
  cv.width = Math.max(minW, Math.ceil(g.measureText(text).width + pad * 2));
  cv.height = Math.ceil(px * 1.5);
  const draw = (txt) => {
    g.clearRect(0, 0, cv.width, cv.height);
    if (bg) {
      g.fillStyle = bg; g.beginPath(); g.roundRect(4, 4, cv.width - 8, cv.height - 8, px * 0.35); g.fill();
      if (border) { g.lineWidth = px * 0.08; g.strokeStyle = border; g.stroke(); }
    }
    g.font = font; g.fillStyle = color; g.textBaseline = 'middle';
    g.textAlign = mono ? 'left' : 'center';
    g.fillText(txt, mono ? pad : cv.width / 2, cv.height / 2 + px * 0.04);
  };
  draw(text);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry((h * cv.width) / cv.height, h), basic(0xffffff, { map: tex, transparent: true, depthWrite: false }));
  mesh.userData.setText = (txt) => { draw(txt); tex.needsUpdate = true; };
  return mesh;
}

function skyTexture(top, mid, bottom) {
  const cv = document.createElement('canvas'); cv.width = 4; cv.height = 256;
  const g = cv.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, top); gr.addColorStop(0.55, mid); gr.addColorStop(1, bottom);
  g.fillStyle = gr; g.fillRect(0, 0, 4, 256);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/* ---------- Pointer, the hero, in 3D ---------- */
function makePointer() {
  const root = new THREE.Group();        // feet at y = 0
  const body = new THREE.Group();        // rotates / squashes
  body.position.y = 0.5;
  root.add(body);
  const sh = new THREE.Shape();
  const P = [[0, 0], [0, 34], [9, 26], [15, 40], [21, 37], [15, 24], [27, 24]];
  sh.moveTo(P[0][0], -P[0][1]); for (let i = 1; i < P.length; i++) sh.lineTo(P[i][0], -P[i][1]); sh.closePath();
  const geo = new THREE.ExtrudeGeometry(sh, { depth: 7, bevelEnabled: true, bevelThickness: 2.2, bevelSize: 1.6, bevelSegments: 3, curveSegments: 4 });
  geo.translate(-13.5, 20, -3.5); geo.scale(1 / 40, 1 / 40, 1 / 40); geo.computeVertexNormals();
  const skin = toon(0xffffff);
  const mesh = new THREE.Mesh(geo, skin);
  const outline = new THREE.Mesh(geo, basic(C.ink, { side: THREE.BackSide }));
  outline.scale.set(1.09, 1.07, 1.25);
  body.add(outline, mesh);

  const Z = 0.145;
  const at = (u, v) => [(u - 13.5) / 40, (20 - v) / 40];
  const inkM = basic(C.ink), blushM = basic(0xf48fb1), tearM = basic(0x6fb7ff);
  const box = (u, v, w, h, m = inkM, rot = 0) => {
    const b = new THREE.Mesh(new THREE.PlaneGeometry(w / 40, h / 40), m);
    const [x, y] = at(u, v); b.position.set(x, y, Z); b.rotation.z = rot; return b;
  };
  const faces = {};
  const face = (name, parts) => { const g = new THREE.Group(); parts.forEach((p) => g.add(p)); g.visible = false; body.add(g); faces[name] = g; return g; };
  face('happy', [box(6, 15, 3, 4), box(12, 17, 3, 4), box(4.5, 20, 3, 2, blushM), box(14.5, 22, 3, 2, blushM)]);
  const circ = (u, v, r, m = inkM) => { const c = new THREE.Mesh(new THREE.CircleGeometry(r / 40, 16), m); const [x, y] = at(u, v); c.position.set(x, y, Z); return c; };
  const ring = (u, v, r0, r1, s = 0, l = Math.PI * 2) => { const c = new THREE.Mesh(new THREE.RingGeometry(r0 / 40, r1 / 40, 18, 1, s, l), inkM); const [x, y] = at(u, v); c.position.set(x, y, Z); return c; };
  face('shock', [circ(6, 14.5, 2.7), circ(12, 16.5, 2.7), ring(9.5, 22.8, 1.1, 2.1)]);
  const tear = circ(5, 19, 1.4, tearM);
  face('sad', [box(5.75, 15, 4.2, 1.5, inkM, -0.52), box(12.25, 17, 4, 1.5, inkM, 0.28), ring(9.5, 25.5, 2, 3.1, Math.PI * 0.18, Math.PI * 0.64), tear]);
  face('determined', [box(6, 15.3, 3, 3.5), box(12, 17.3, 3, 3.5), box(6, 11.6, 5.5, 1.6, inkM, -0.43), box(12, 13.2, 5.5, 1.6, inkM, 0.31), box(9.5, 22.5, 4, 1.4)]);
  face('joy', [box(5, 14.5, 3.6, 1.5, inkM, 0.98), box(7, 14.5, 3.6, 1.5, inkM, -0.98), box(11, 16.5, 3.6, 1.5, inkM, 0.98), box(13, 16.5, 3.6, 1.5, inkM, -0.98),
    (() => { const m = new THREE.Mesh(new THREE.CircleGeometry(3 / 40, 16, Math.PI, Math.PI), inkM); const [x, y] = at(9.5, 21); m.position.set(x, y, Z); return m; })(),
    box(3.5, 20, 3, 2, blushM), box(15.5, 22, 3, 2, blushM)]);
  let mood = '';
  const api = {
    root, body, skin,
    setMood(m) {
      if (m === mood) return; mood = m;
      for (const k in faces) faces[k].visible = k === m;
      skin.color.set(m === 'sad' ? 0xc9cde3 : 0xffffff);
    },
    tick(t) {
      if (mood === 'sad') tear.position.y = at(5, 19)[1] - ((t * 1.3) % 1) * 0.2;
      // blink every few seconds (happy / determined)
      const blink = (t % 3.1) < 0.1;
      for (const k of ['happy', 'determined']) faces[k].children.slice(0, 2).forEach((e) => { e.scale.y = blink ? 0.2 : 1; });
    },
  };
  api.setMood('happy');
  return api;
}

/* ---------- the world: a 3D version of the game's sakura sunset ---------- */
function makeWorld(scene, { petals = 160 } = {}) {
  scene.background = skyTexture('#f59bb4', '#f8c2a2', '#fbe0bd');
  scene.fog = new THREE.Fog(0xf8c8aa, 18, 60);
  const hemi = new THREE.HemisphereLight(0xfff1e6, 0xd98aa0, 1.6);
  const sun = new THREE.DirectionalLight(0xffffff, 2.2); sun.position.set(-6, 12, 9);
  const rim = new THREE.DirectionalLight(0xffc0d0, 1.0); rim.position.set(8, 5, -8);
  scene.add(hemi, sun, rim);

  const ground = new THREE.Mesh(new THREE.CircleGeometry(80, 48), toon(C.ground));
  ground.rotation.x = -Math.PI / 2; scene.add(ground);
  // stone path tiles
  for (let i = -9; i <= 9; i++) {
    const s = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.08, 1.1), toon(i % 2 ? C.path : 0xecc39b));
    s.position.set(i * 1.45, 0.04, 3.2); scene.add(s);
  }
  // distant mountains and a sun glow
  const glow = new THREE.Mesh(new THREE.CircleGeometry(7, 32), basic(0xfff3d6, { transparent: true, opacity: 0.8, fog: false }));
  glow.position.set(0, 7, -45); scene.add(glow);
  [[-26, -40, 11, 0xe59ab0], [-10, -46, 14, 0xd987a2], [8, -42, 12, 0xe59ab0], [26, -44, 15, 0xd987a2], [40, -38, 9, 0xe8a6b9], [-40, -36, 10, 0xe8a6b9]].forEach(([x, z, h, c]) => {
    const m = new THREE.Mesh(new THREE.ConeGeometry(h * 0.9, h, 5), toon(c, { flatShading: true }));
    m.position.set(x, h / 2 - 0.5, z); scene.add(m);
  });
  const tree = (x, z, s = 1) => {
    const g = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18 * s, 0.28 * s, 2.4 * s, 7), toon(0x6b3b2a));
    trunk.position.y = 1.2 * s; g.add(trunk);
    [[0, 2.9, 0, 1.4], [-0.9, 2.5, 0.3, 1.0], [0.9, 2.6, -0.2, 1.05], [0.2, 3.5, 0.2, 0.95]].forEach(([dx, dy, dz, r], i) => {
      const b = new THREE.Mesh(new THREE.IcosahedronGeometry(r * s, 1), toon(i % 2 ? C.blossom : C.blossom2, { flatShading: true }));
      b.position.set(dx * s, dy * s, dz * s); g.add(b);
    });
    g.position.set(x, 0, z); g.rotation.y = rnd(0, 6); scene.add(g); return g;
  };
  [[-9, -3, 1.3], [-12.5, -7, 1.6], [9.5, -3.5, 1.4], [13, -8, 1.7], [-16, 2, 1.2], [17, 1, 1.2], [-5.5, -10, 1.5], [5, -12, 1.6], [0, -16, 1.8]].forEach(([x, z, s]) => tree(x, z, s));
  const torii = (x, z, s = 1) => {
    const g = new THREE.Group(), red = toon(C.red), dark = toon(0x3d2420);
    [-1, 1].forEach((sd) => { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.16 * s, 0.2 * s, 3.4 * s, 8), red); p.position.set(sd * 1.4 * s, 1.7 * s, 0); g.add(p); });
    const top = new THREE.Mesh(new THREE.BoxGeometry(4.2 * s, 0.3 * s, 0.4 * s), dark); top.position.y = 3.55 * s; g.add(top);
    const beam = new THREE.Mesh(new THREE.BoxGeometry(3.4 * s, 0.22 * s, 0.3 * s), red); beam.position.y = 2.9 * s; g.add(beam);
    g.position.set(x, 0, z); scene.add(g); return g;
  };
  torii(-13, -1, 1.1); torii(14, -2, 1.0);
  const pagoda = new THREE.Group();
  for (let i = 0; i < 4; i++) {
    const w = 2.6 - i * 0.45;
    const b = new THREE.Mesh(new THREE.BoxGeometry(w * 0.7, 0.9, w * 0.7), toon(0xf3e6cc)); b.position.y = 0.45 + i * 1.25; pagoda.add(b);
    const r = new THREE.Mesh(new THREE.ConeGeometry(w * 0.85, 0.5, 4), toon(0x7a3b3b, { flatShading: true })); r.rotation.y = Math.PI / 4; r.position.y = 1.1 + i * 1.25; pagoda.add(r);
  }
  pagoda.position.set(19, 0, -14); scene.add(pagoda);

  // falling petals (one instanced mesh, cheap)
  const pg = new THREE.PlaneGeometry(0.14, 0.09);
  const inst = new THREE.InstancedMesh(pg, basic(C.petal, { side: THREE.DoubleSide }), petals);
  const P = Array.from({ length: petals }, () => ({ x: rnd(-18, 18), y: rnd(0, 12), z: rnd(-10, 8), s: rnd(0.6, 1.6), r: rnd(0, 6), v: rnd(0.4, 1.0) }));
  const dummy = new THREE.Object3D();
  scene.add(inst);
  return {
    hemi, sun, scene,
    update(t, dt, wind = 1) {
      for (let i = 0; i < P.length; i++) {
        const p = P[i];
        p.y -= p.v * dt * wind; p.x += Math.sin(t + i) * dt * 0.6 * wind + dt * 0.4 * wind; p.r += dt * 2;
        if (p.y < 0) { p.y = rnd(8, 12); p.x = rnd(-18, 18); }
        dummy.position.set(p.x, p.y, p.z); dummy.rotation.set(p.r, p.r * 0.7, 0); dummy.scale.setScalar(p.s);
        dummy.updateMatrix(); inst.setMatrixAt(i, dummy.matrix);
      }
      inst.instanceMatrix.needsUpdate = true;
    },
  };
}

/* ---------- props ---------- */
/** The browser tab as a 3D "cell": frame, page, tab, ✕ button and a shelf to stand on. */
function makeWindow(title) {
  const g = new THREE.Group();
  const frame = new THREE.Mesh(new THREE.BoxGeometry(6, 4.2, 0.4), toon(C.wine)); g.add(frame);
  const page = new THREE.Mesh(new THREE.BoxGeometry(5.6, 3.25, 0.1), toon(C.paper)); page.position.set(0, -0.33, 0.22); g.add(page);
  const tab = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.52, 0.12), toon(C.paper)); tab.position.set(-1.6, 1.68, 0.22); g.add(tab);
  const label = textCard(title, { h: 0.36 }); label.position.set(-1.6, 1.68, 0.29); g.add(label);
  const xBtn = new THREE.Group();
  const xDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.14, 24), toon(0xf2d9c4)); xDisc.rotation.x = Math.PI / 2; xBtn.add(xDisc);
  const xTxt = textCard('✕', { h: 0.4 }); xTxt.position.z = 0.08; xBtn.add(xTxt);
  xBtn.position.set(2.5, 1.68, 0.3); g.add(xBtn);
  const shelf = new THREE.Mesh(new THREE.BoxGeometry(5.7, 0.2, 1.7), toon(C.paperEdge)); shelf.position.set(0, -1.86, 0.95); g.add(shelf);
  [-2.4, 2.4].forEach((x) => { const l = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.6, 0.3), toon(C.woodDark)); l.position.set(x, -2.4, 0); g.add(l); });
  g.position.y = 2.7;                                          // bottom of legs on the ground
  return { g, xBtn, xDisc, page, floorY: 2.7 - 1.86 + 0.1, floorZ: 1.0, xWorld: new THREE.Vector3(2.5, 2.7 + 1.68, 0.3) };
}

function makeBars(w = 6.2, h = 4.6, n = 11) {
  const g = new THREE.Group(), m = toon(C.iron), list = [];
  for (let i = 0; i < n; i++) {
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, h, 8), m);
    b.position.set(-w / 2 + (w / (n - 1)) * i, h / 2, 0); g.add(b); list.push(b);
  }
  [0.1, h - 0.1].forEach((y) => { const r = new THREE.Mesh(new THREE.BoxGeometry(w + 0.2, 0.14, 0.14), m); r.position.y = y; g.add(r); list.push(r); });
  g.userData.parts = list;
  return g;
}

function makePadlock() {
  const g = new THREE.Group();
  const bodyM = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.46, 0.22), toon(C.gold)); g.add(bodyM);
  const sh = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.055, 8, 18, Math.PI), toon(0x9a8a77)); sh.position.y = 0.23; g.add(sh);
  const hole = new THREE.Mesh(new THREE.CircleGeometry(0.06, 12), basic(C.ink)); hole.position.set(0, 0.02, 0.115); g.add(hole);
  const slot = new THREE.Mesh(new THREE.PlaneGeometry(0.04, 0.12), basic(C.ink)); slot.position.set(0, -0.06, 0.115); g.add(slot);
  return g;
}

function makeCloud() {
  const g = new THREE.Group(), m = toon(0x8f8aa3, { transparent: true });
  [[-0.5, 0, 0, 0.45], [0, 0.15, 0, 0.6], [0.5, 0, 0, 0.45], [-0.2, -0.15, 0.2, 0.4], [0.25, -0.15, 0.2, 0.4]].forEach(([x, y, z, r]) => {
    const s = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), m); s.position.set(x, y, z); g.add(s);
  });
  const drops = [];
  const dm = basic(0x7fb4ff, { transparent: true });
  for (let i = 0; i < 9; i++) { const d = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.22, 4), dm); d.userData.o = Math.random(); d.position.x = rnd(-0.7, 0.7); d.position.z = rnd(-0.2, 0.3); g.add(d); drops.push(d); }
  g.userData.tick = (t, a) => {
    m.opacity = a; dm.opacity = a;
    drops.forEach((d) => { d.position.y = -0.4 - ((t * 1.6 + d.userData.o) % 1) * 1.3; });
  };
  return g;
}

function makeFlames(width = 6, count = 14) {
  const g = new THREE.Group(), list = [];
  for (let i = 0; i < count; i++) {
    const outer = new THREE.Mesh(new THREE.ConeGeometry(0.28, 1, 7), basic(0xe0452b, { transparent: true, opacity: 0.95 }));
    const inner = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.6, 7), basic(0xffc34d));
    inner.position.y = -0.15; outer.add(inner);
    outer.position.set(-width / 2 + (width / (count - 1)) * i, 0.5, rnd(-0.1, 0.1));
    g.add(outer); list.push(outer);
  }
  g.userData.tick = (t, k) => list.forEach((f, i) => {
    const s = Math.max(0.001, k * (0.8 + 0.35 * Math.sin(t * 11 + i * 1.9)));
    f.scale.set(Math.max(0.001, k), s, Math.max(0.001, k)); f.position.y = 0.5 * s;
  });
  return g;
}

function makeHeart(color = 0xff6b9a) {
  const s = new THREE.Shape();
  s.moveTo(0, -0.3); s.bezierCurveTo(-1, 0.4, -0.4, 1, 0, 0.35); s.bezierCurveTo(0.4, 1, 1, 0.4, 0, -0.3);
  const geo = new THREE.ExtrudeGeometry(s, { depth: 0.25, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.06, bevelSegments: 2 });
  geo.center(); geo.scale(0.32, 0.32, 0.32);
  return new THREE.Mesh(geo, toon(color));
}

function makeSparkles(n = 6) {
  const g = new THREE.Group(), m = basic(0xfff3a8);
  for (let i = 0; i < n; i++) { const s = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), m); g.add(s); }
  g.userData.tick = (t, cx, cy, cz, r = 1.1, a = 1) => g.children.forEach((s, i) => {
    const ang = t * 2.2 + (i / n) * Math.PI * 2;
    s.position.set(cx + Math.cos(ang) * r, cy + Math.sin(ang * 1.3) * 0.4, cz + Math.sin(ang) * r * 0.6);
    s.rotation.y = t * 4 + i; s.scale.setScalar(Math.max(0.001, a * (0.7 + 0.3 * Math.sin(t * 6 + i))));
  });
  return g;
}

function makeShadow() {
  const m = new THREE.Mesh(new THREE.CircleGeometry(0.42, 20), basic(0x4a2c1f, { transparent: true, opacity: 0.22, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; return m;
}

/** Bits that fly off with gravity (broken bars, window shards, dust). */
function makeDebris(scene) {
  const list = [];
  return {
    add(mesh, v, spin, life = 2.5) { scene.add(mesh); list.push({ mesh, v, spin, life, age: 0 }); },
    update(dt, floor = 0) {
      for (const d of list) {
        d.age += dt;
        d.v.y -= 9.8 * dt;
        d.mesh.position.addScaledVector(d.v, dt);
        if (d.mesh.position.y < floor + 0.05) { d.mesh.position.y = floor + 0.05; d.v.y *= -0.35; d.v.x *= 0.7; d.v.z *= 0.7; }
        d.mesh.rotation.x += d.spin.x * dt; d.mesh.rotation.y += d.spin.y * dt; d.mesh.rotation.z += d.spin.z * dt;
        const k = clamp01((d.life - d.age) / 0.6);
        d.mesh.scale.setScalar(Math.max(0.001, k));
      }
    },
  };
}

/* ---------- camera with smooth follow and shake ---------- */
function makeCam(cam) {
  const pos = new THREE.Vector3(), look = new THREE.Vector3(), tp = new THREE.Vector3(), tl = new THREE.Vector3();
  let shake = 0, first = true;
  return {
    to(p, l, k = 1) { tp.set(...p); tl.set(...l); if (first || k >= 1) { pos.copy(tp); look.copy(tl); first = false; } },
    shake(a) { shake = Math.max(shake, a); },
    update(dt, follow = 4) {
      const k = 1 - Math.exp(-follow * dt);
      pos.lerp(tp, k); look.lerp(tl, k);
      cam.position.copy(pos);
      if (shake > 0) { cam.position.x += rnd(-1, 1) * shake; cam.position.y += rnd(-1, 1) * shake; shake = Math.max(0, shake - dt * 1.5); }
      cam.lookAt(look);
    },
  };
}

/* ---------- the scenes ---------- */
const sfx = (fn) => () => { try { fn(Sound); } catch (e) { /* no sound */ } };

function sceneIntro(ctx) {
  const { scene, camera, ui } = ctx;
  const world = makeWorld(scene);
  const win = makeWindow('🌸 the last tab'); scene.add(win.g);
  const bars = makeBars(); bars.position.set(0, 0.45, 1.9); scene.add(bars);
  const lock = makePadlock(); lock.position.set(win.xWorld.x, 12, win.xWorld.z + 0.25); scene.add(lock);
  const hero = makePointer(); scene.add(hero.root);
  const shadow = makeShadow(); scene.add(shadow);
  const cloud = makeCloud(); scene.add(cloud);
  const sparks = makeSparkles(7); scene.add(sparks);
  const cam = makeCam(camera);
  const fy = win.floorY, fz = win.floorZ;
  return {
    dur: 12.5,
    captions: [
      [0, 'Pointer had one last job: close the last tab. ✨'],
      [3.1, '🔒 CLICK! The tab locked itself!'],
      [5.2, 'Trapped inside the internet… Pointer lost all hope. 💧'],
      [7.9, '…then Pointer got back up. Time to break free! 💪'],
    ],
    cues: [
      [2.85, sfx((s) => s.click())],
      [3.1, sfx((s) => s.bad())],
      [3.6, sfx((s) => s.beep(140, 0.35, 'square', 0.05, -50))],
      [5.2, sfx((s) => s.lose())],
      [8.0, sfx((s) => s.seq([392, 494, 587], 120, 0.14, 'triangle', 0.06))],
      [9.3, sfx((s) => s.good())],
      [10.4, sfx((s) => s.pickup())],
    ],
    title: [10.4, '🍪', 'LEVEL 1', 'Cache Maze · find the cookies'],
    music: [[0, 'cool'], [3.05, 'dramatic'], [5.1, 'sad'], [7.9, 'hopeful']],
    update(t, dt) {
      world.update(t, dt);
      hero.tick(t);
      // Pointer's path
      let x, y, z = fz, rz = 0, ry = 0, mood = 'happy', sq = 1;
      const walk = easeInOut(seg(t, 0.3, 2.3));
      x = lerp(-2.1, 1.7, walk); y = fy + Math.abs(Math.sin(t * 9)) * 0.12 * (walk > 0 && walk < 1 ? 1 : 0);
      ry = walk > 0 && walk < 1 ? 0.4 : 0;
      if (t > 2.3) {                                   // hop up to the ✕
        const j = seg(t, 2.3, 2.85);
        x = lerp(1.7, win.xWorld.x - 0.35, j); y = lerp(fy, win.xWorld.y - 0.75, easeOut(j)) + Math.sin(j * Math.PI) * 0.5; z = lerp(fz, 0.75, j);
      }
      if (t > 3.1) mood = 'shock';
      if (t > 3.35) {                                  // thrown back down
        const f = seg(t, 3.35, 4.4);
        x = lerp(win.xWorld.x - 0.35, 0.2, f); y = lerp(win.xWorld.y - 0.75, fy, bounce(f)); z = lerp(0.75, fz, f); rz = lerp(0, -1.62, easeOut(f));
      }
      if (t > 5.2) { mood = 'sad'; rz = -1.62 + Math.sin(t * 1.4) * 0.03; }
      if (t > 7.9) {                                   // gets back up
        const u = easeOut(seg(t, 7.9, 9.1));
        rz = lerp(-1.62, 0, u); mood = u > 0.55 ? 'determined' : 'sad'; sq = 1 - Math.sin(u * Math.PI) * 0.12;
      }
      if (t > 9.1) { mood = 'determined'; y = fy + Math.abs(Math.sin((t - 9.1) * 6)) * 0.35; sq = 1 + Math.sin((t - 9.1) * 12) * 0.05; }
      hero.setMood(mood);
      hero.root.position.set(x, y, z);
      hero.body.rotation.set(0, ry, rz);
      hero.body.position.y = rz ? 0.5 - Math.abs(Math.sin(rz)) * 0.3 : 0.5;
      hero.body.scale.set(1 / Math.sqrt(sq), sq, 1);
      shadow.position.set(x, fy + 0.01, z); shadow.scale.setScalar(1 - clamp01((y - fy) / 2) * 0.6);
      // ✕ pressed, padlock slams down, bars drop
      win.xDisc.material.color.set(t > 2.85 ? C.red : 0xf2d9c4);
      win.xBtn.position.z = t > 2.85 && t < 3.2 ? 0.22 : 0.3;
      const ld = bounce(seg(t, 3.05, 3.65));
      lock.position.y = lerp(12, win.xWorld.y + 0.02, ld); lock.rotation.z = Math.sin(t * 22) * 0.12 * (1 - seg(t, 3.6, 4.6));
      bars.position.y = lerp(9, 0.45, easeIn(seg(t, 3.45, 3.85)));
      ui.flash('217,72,59', 0.45 * (1 - seg(t, 3.1, 3.5)) * (t > 3.1 ? 1 : 0));
      if (t > 3.1 && t < 3.15) cam.shake(0.25);
      if (t > 3.85 && t < 3.9) cam.shake(0.15);
      // despair: light drains away, rain cloud
      const gloom = seg(t, 4.6, 5.6) * (1 - seg(t, 8.0, 9.2));
      world.hemi.intensity = lerp(1.6, 0.55, gloom); world.sun.intensity = lerp(2.2, 0.5, gloom);
      scene.fog.color.setRGB(lerp(0.97, 0.45, gloom), lerp(0.78, 0.42, gloom), lerp(0.67, 0.52, gloom));
      ui.tint(gloom * 0.35);
      cloud.position.set(x + 0.1, fy + 1.9 + Math.sin(t * 2) * 0.05, z); cloud.scale.setScalar(Math.max(0.001, gloom));
      cloud.userData.tick(t, gloom);
      sparks.userData.tick(t, x, fy + 0.6, z, 1.0, seg(t, 9.1, 9.5));
      // camera: wide → close on the ✕ → high and sad → low and heroic
      if (t < 2.4) cam.to([lerp(0, 1.4, seg(t, 0, 2.4)), lerp(3.4, 3.0, seg(t, 0, 2.4)), lerp(12, 8.5, easeOut(seg(t, 0, 2.4)))], [0.6, 2.6, 0], t === 0 ? 1 : 0);
      else if (t < 4.5) cam.to([1.6, 3.4, 8.2], [1.3, 3.0, 0.6]);
      // peek through a gap between the bars (bars every 0.62 m, so x = 0.31 is a gap)
      else if (t < 7.9) cam.to([0.31, lerp(2.1, 1.75, seg(t, 4.5, 7.9)), lerp(3.6, 2.9, seg(t, 4.5, 7.9))], [0.25, fy + 0.3, fz]);
      else { const o = (t - 7.9) * 0.25; cam.to([-0.9 + Math.sin(o) * 0.8, fy + 0.25, 3.5], [0.2, fy + 1.1, fz]); }
      cam.update(dt, t < 0.05 ? 50 : 3.5);
    },
  };
}

function sceneTabs(ctx, n) {
  const { scene, camera, ui } = ctx;
  const world = makeWorld(scene);
  const debris = makeDebris(scene);
  const word = (typeof Game !== 'undefined' && Game.fragments[n - 1]) || '???';
  const icons = ['🍪', '🤖', '🔥'], names = ['Cache Maze', 'Broken Website', 'Firewall'];
  const X = [-7.6, 0, 7.6], next = n + 1;
  const wins = [], barsList = [];
  for (let i = 0; i < 3; i++) {
    const w = makeWindow(`${icons[i]} ${names[i]}`); w.g.position.x = X[i]; scene.add(w.g); wins.push(w);
    if (i >= n - 1) { const b = makeBars(); b.position.set(X[i], 0.45, 1.9); scene.add(b); barsList[i] = b; }
  }
  const lock = makePadlock(); lock.position.set(X[n - 1] + 2.5, wins[0].xWorld.y, 0.55); scene.add(lock);
  const flames = makeFlames(6.6, 16); flames.position.set(X[2], 0, 2.3); scene.add(flames);
  const hero = makePointer(); scene.add(hero.root);
  const shadow = makeShadow(); scene.add(shadow);
  const sparks = makeSparkles(6); scene.add(sparks);
  const chip = textCard(`${icons[n - 1]} ${word}`, { h: 0.7, bg: '#fff3c4', border: '#f08a3c' }); scene.add(chip);
  const cam = makeCam(camera);
  const fy = wins[0].floorY, fz = wins[0].floorZ;
  let blasted = false;
  const blast = () => {
    blasted = true;
    const b = barsList[n - 1];
    b.userData.parts.slice().forEach((p) => {
      const wp = new THREE.Vector3(); p.getWorldPosition(wp);
      b.remove(p); p.position.copy(wp);
      debris.add(p, new THREE.Vector3(rnd(-4, 4), rnd(3, 8), rnd(3, 7)), new THREE.Vector3(rnd(-8, 8), rnd(-8, 8), rnd(-8, 8)), 2.2);
    });
    scene.remove(lock); lock.position.y = wins[0].xWorld.y;
    debris.add(lock, new THREE.Vector3(2, 6, 4), new THREE.Vector3(6, 4, 9), 2.5);
  };
  return {
    dur: 8.5,
    captions: [
      [0, `Fragment ${n} found: ${word}! The ${n === 1 ? 'cache' : 'robots'} let go… 🔓`],
      [2.2, `Pointer smashes out of tab ${n}!`],
      [4.6, next === 2 ? 'On to the next tab… 🤖' : 'One wall left… the 🔥 firewall.'],
    ],
    cues: [
      [0.2, sfx((s) => s.clue())],
      [1.9, sfx((s) => s.bad())],
      [2.0, sfx((s) => s.good())],
      [6.4, sfx((s) => s.pickup())],
    ],
    title: [6.4, icons[next - 1], `LEVEL ${next}`, next === 2 ? 'Broken Website · outsmart the robots' : 'Firewall · shut it down, then exit'],
    music: next === 2 ? [[0, 'hopeful'], [2.9, 'cool']] : [[0, 'hopeful'], [4.6, 'dramatic']],
    update(t, dt) {
      world.update(t, dt);
      hero.tick(t);
      debris.update(dt);
      if (!blasted && t >= 1.9) { blast(); cam.shake(0.3); ui.flash('255,243,196', 0.6); }
      if (t > 1.9) ui.flash('255,243,196', 0.6 * (1 - seg(t, 1.9, 2.3)));
      // fragment chip rises and spins above the cell
      const c = seg(t, 0.1, 1.6);
      chip.position.set(X[n - 1], lerp(fy + 1.2, 5.2, easeOut(c)), fz + 0.6);
      chip.rotation.y = (1 - easeOut(c)) * Math.PI * 4;
      chip.scale.setScalar(Math.max(0.001, t < 2.2 ? 1 : 1 - seg(t, 2.2, 2.6)));
      // Pointer: cheers in the cell, jumps out, runs to the next one
      let x = X[n - 1], y = fy, z = fz, ry = 0, rz = 0, mood = 'happy';
      if (t < 1.9) y = fy + Math.abs(Math.sin(t * 6)) * 0.25;
      if (t >= 1.9) mood = 'determined';
      const jump = seg(t, 2.3, 2.9);
      if (jump > 0) { z = lerp(fz, 3.2, jump); y = lerp(fy, 0, jump) + Math.sin(jump * Math.PI) * 1.1; }
      const run = easeInOut(seg(t, 2.9, 5.7));
      const x1 = X[next - 1] - (next === 3 ? 0.4 : 0);
      if (run > 0) {
        x = lerp(X[n - 1], x1, run); z = 3.2; y = run < 1 ? Math.abs(Math.sin(t * 13)) * 0.3 : 0; ry = run < 1 ? 0.45 : 0; rz = run < 1 ? -0.18 : 0;
        if (run < 1 && Math.random() < 0.5) {
          const d = new THREE.Mesh(new THREE.IcosahedronGeometry(0.1, 0), toon(0xe3c09a));
          d.position.set(x - 0.3, 0.1, z + rnd(-0.2, 0.2));
          debris.add(d, new THREE.Vector3(-1, 1, 0), new THREE.Vector3(1, 1, 1), 0.6);
        }
      }
      if (run >= 1) { mood = next === 3 && t < 6.2 ? 'shock' : 'determined'; y = 0; }
      hero.setMood(mood);
      hero.root.position.set(x, y, z);
      hero.body.rotation.set(0, ry, rz);
      shadow.position.set(x, (z > fz + 0.5 ? 0 : fy) + 0.01, z);
      sparks.userData.tick(t, X[n - 1], fy + 0.7, fz, 1.0, t < 1.9 ? seg(t, 0.2, 0.6) : 0);
      flames.userData.tick(t, next === 3 ? lerp(0.6, 1.4, seg(t, 5.2, 5.9)) : 0.6);
      // camera follows Pointer along the row of tabs
      if (t < 2.3) cam.to([X[n - 1] + 0.8, 3.4, 8.6], [X[n - 1], 3.0, 0], t === 0 ? 1 : 0);
      else if (run < 1) cam.to([x - 1.6, 2.1, 8.2], [x + 1.5, 1.2, 2]);
      else cam.to([x1 - 1.2, 2.8, 10.5], [X[next - 1], 2.2, 0]);
      cam.update(dt, t < 0.05 ? 50 : 3);
    },
  };
}

function sceneEnding(ctx) {
  const { scene, camera, ui } = ctx;
  const world = makeWorld(scene, { petals: 260 });
  const debris = makeDebris(scene);
  const url = `tab://exit/${((typeof Game !== 'undefined' && Game.run && Game.run.answer) || 'logout').toLowerCase()}`;
  const win = makeWindow('🔥 Firewall'); scene.add(win.g);
  const bar = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.6, 0.12), toon(0xffffff)); bar.position.set(0, 3.7, 0.3); scene.add(bar);
  const addr = textCard(url, { h: 0.42, mono: true, px: 64, minW: 900 }); addr.position.set(0, 3.7, 0.37); addr.userData.setText(''); scene.add(addr);
  const bars = makeBars(); bars.position.set(0, 0.45, 1.9); scene.add(bars);
  const lock = makePadlock(); lock.position.set(win.xWorld.x, win.xWorld.y + 0.02, win.xWorld.z + 0.25); scene.add(lock);
  const flames = makeFlames(6.6, 16); flames.position.set(0, 0, 2.3); scene.add(flames);
  const hero = makePointer(); scene.add(hero.root);
  const shadow = makeShadow(); scene.add(shadow);
  const sparks = makeSparkles(8); scene.add(sparks);
  const hearts = Array.from({ length: 8 }, (_, i) => { const h = makeHeart(i % 2 ? 0xff6b9a : 0xff9ec0); h.visible = false; scene.add(h); return { h, o: i / 8 }; });
  const cam = makeCam(camera);
  const fy = win.floorY, fz = win.floorZ;
  let shattered = false;
  const shatter = () => {
    shattered = true;
    [win.g, bar, addr, bars].forEach((o) => scene.remove(o));
    scene.userData.trash = [win.g, bar, addr, bars];
    for (let i = 0; i < 70; i++) {
      const s = rnd(0.15, 0.5);
      const m = new THREE.Mesh(new THREE.BoxGeometry(s, s * rnd(0.4, 1), 0.08), toon(i % 3 === 0 ? C.wine : i % 3 === 1 ? C.paper : C.petal));
      m.position.set(rnd(-3, 3), rnd(0.8, 4.8), rnd(0, 0.5));
      debris.add(m, new THREE.Vector3(m.position.x * rnd(1, 2.5), rnd(3, 9), rnd(1, 6)), new THREE.Vector3(rnd(-9, 9), rnd(-9, 9), rnd(-9, 9)), rnd(1.5, 3));
    }
  };
  return {
    dur: 12.5,
    captions: [
      [0, `${url} ⏎`],
      [1.8, 'The firewall falls. The lock breaks! 🔓'],
      [3.2, 'The last tab… finally… CLOSES! 🌸'],
      [5.6, 'Pointer is FREE! 🎉'],
      [8.4, '…and running wild with happiness. 💖'],
    ],
    cues: [
      [1.5, sfx((s) => s.click())],
      [1.8, sfx((s) => s.good())],
      [3.5, sfx((s) => s.beep(90, 0.5, 'sawtooth', 0.06, -40))],
      [5.6, sfx((s) => s.win())],
      [8.4, sfx((s) => s.seq([784, 988, 1175, 1568], 100, 0.12, 'triangle', 0.06))],
    ],
    title: [5.6, '🎉', 'FREE!', 'The last tab is closed'],
    music: [[0, 'dramatic'], [1.8, 'hopeful'], [3.5, 'joy']],
    titleEnd: 8.2,
    update(t, dt) {
      world.update(t, dt, t > 3.6 ? 2.2 : 1);
      hero.tick(t);
      debris.update(dt);
      addr.userData.setText(url.slice(0, Math.floor(seg(t, 0.1, 1.3) * url.length)) + (Math.floor(t * 3) % 2 && t < 1.6 ? '▏' : ''));
      flames.userData.tick(t, 1 - seg(t, 1.8, 2.6));
      bars.position.y = lerp(0.45, -5, easeIn(seg(t, 2.1, 2.9)));
      const ld = seg(t, 1.8, 3.0);
      lock.position.set(win.xWorld.x + ld * 0.8, lerp(win.xWorld.y + 0.02, 0.25, easeIn(ld)), lerp(0.55, 1.5, ld)); lock.rotation.z = ld * 5;
      win.xDisc.material.color.set(t > 2.9 ? C.red : 0xf2d9c4);
      if (!shattered) win.g.position.x = t > 2.9 ? Math.sin(t * 60) * 0.04 : 0;
      ui.flash('255,255,255', t < 3.5 ? seg(t, 3.1, 3.5) : 1 - seg(t, 3.5, 4.2));
      if (!shattered && t >= 3.5) { shatter(); cam.shake(0.35); }
      // Pointer
      let x = 0, y = fy, z = fz, ry = 0, rz = 0, mood = t > 1.8 ? 'joy' : 'determined';
      if (t < 3.5) y = fy + Math.abs(Math.sin(t * (t > 1.8 ? 7 : 3))) * (t > 1.8 ? 0.4 : 0.08);
      else {
        const k = t - 3.5;
        const drop = seg(t, 3.5, 4.1);
        const ang = Math.max(0, k - 0.6) * 1.15;
        const R = 3.2 * seg(t, 4.1, 5.0);
        x = Math.sin(ang) * R; z = fz + 1 + Math.cos(ang) * R * 0.8;
        y = drop < 1 ? lerp(fy, 0, drop) + Math.sin(drop * Math.PI) * 0.8 : Math.abs(Math.sin(k * 6.5)) * 0.9;
        ry = R > 0.1 ? (Math.cos(ang) > 0 ? 0.45 : -0.45) : 0;   // turn towards the way he runs, face still visible
        rz = R > 0.1 ? (Math.cos(ang) > 0 ? -0.2 : 0.2) : 0;
        mood = 'joy';
      }
      hero.setMood(mood);
      hero.root.position.set(x, y, z);
      hero.body.rotation.set(0, ry, rz);
      const sq = t > 4.1 ? 1 + Math.sin(t * 13) * 0.07 : 1;
      hero.body.scale.set(1 / Math.sqrt(sq), sq, 1);
      shadow.position.set(x, (t < 3.8 ? fy : 0) + 0.01, z);
      sparks.userData.tick(t, x, y + 0.6, z, 1.2, seg(t, 1.8, 2.2));
      hearts.forEach(({ h, o }, i) => {
        if (t < 5.4) { h.visible = false; return; }
        h.visible = true;
        const p = ((t - 5.4) * 0.45 + o) % 1;
        h.position.set(x + Math.cos(o * 9 + t) * 1.3, y + 0.6 + p * 3.2, z + Math.sin(o * 9 + t) * 0.6);
        h.rotation.y = t * 2 + i; h.scale.setScalar(Math.max(0.001, Math.sin(p * Math.PI)) * 1.4);
      });
      // camera: on the address bar, then cranes up and circles the free field
      if (t < 3.5) cam.to([0, 3.6, lerp(8.5, 7.2, seg(t, 0, 3.5))], [0, 3.0, 0], t === 0 ? 1 : 0);
      else { const a = (t - 3.5) * 0.22; cam.to([Math.sin(a) * 7.5, lerp(3.2, 4.6, seg(t, 3.5, 8)), Math.cos(a) * 7.5 + 1], [x * 0.6, 1.0, z * 0.6]); }
      cam.update(dt, t < 0.05 ? 50 : 2.5);
    },
  };
}

/* ---------- public API ---------- */
function ensureRenderer(cv) {
  if (renderer && canvas === cv) return renderer;
  canvas = cv;
  renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(1.5, window.devicePixelRatio || 1));
  return renderer;
}

let current = null;
window.Story3D = {
  ready: true,
  /** Build scene `id` and return its timeline for js/story.js. */
  begin(id, cv, ui) {
    ensureRenderer(cv);
    this.resize();
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.1, 200);
    const ctx = { scene, camera, ui };
    const def = id === 'intro' ? sceneIntro(ctx) : id === 'tab1' ? sceneTabs(ctx, 1) : id === 'tab2' ? sceneTabs(ctx, 2) : sceneEnding(ctx);
    current = { scene, camera, def };
    return def;
  },
  frame(t, dt) {
    if (!current) return;
    current.def.update(t, dt);
    renderer.render(current.scene, current.camera);
  },
  resize() {
    if (!renderer) return;
    const w = canvas.clientWidth || 960, h = canvas.clientHeight || 540;
    renderer.setSize(w, h, false);
  },
  end() {
    if (!current) return;
    const free = (o) => {
      if (o.geometry) o.geometry.dispose();
      const ms = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
      ms.forEach((m) => { if (m.map) m.map.dispose(); m.dispose(); });
    };
    current.scene.traverse(free);
    (current.scene.userData.trash || []).forEach((o) => o.traverse(free));
    if (current.scene.background && current.scene.background.dispose) current.scene.background.dispose();
    current = null;
  },
};
window.dispatchEvent(new Event('story3d-ready'));
