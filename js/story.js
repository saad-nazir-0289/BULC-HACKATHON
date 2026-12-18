/* Story cutscenes: the timeline runner.
 * The scenes themselves are 3D (js/story3d.js, Three.js). This file plays one: it shows the
 * captions and title cards, fires the sound cues, handles Skip, and tells the game when it ends.
 * The game pauses the 5:00 clock while a scene plays (see Game.playStory in main.js).
 * If 3D can't run (no WebGL, or the module failed to load), the scene is skipped: there is no 2D version. */

const Story = {
  active: null, t: 0, fired: null, done: null, caption: '', capAt: 0, waiting: 0, id: null,

  layer() { return $('#story'); },

  play(id, done) {
    this.id = id; this.done = done; this.t = 0; this.fired = new Set(); this.caption = ''; this.capAt = 0; this.waiting = 0;
    this.active = { pending: true };
    Input.clear(); FX.clear();
    const L = this.layer();
    L.hidden = false; L.classList.remove('titled');
    document.body.classList.add('in-story');
    $('#storyCap').textContent = ''; $('#storyCap').hidden = true;
    $('#storyLoad').hidden = false;
    this.place();
    UI.renderObjective();
    this.tryBegin();
  },

  tryBegin() {
    if (!this.active || !this.active.pending) return;
    if (!window.Story3D) return;                       // still loading: checked again every frame
    let def = null;
    try { def = window.Story3D.begin(this.id, $('#story3d'), this.ui); } catch (e) { def = null; }
    if (!def) { this.finish(); return; }
    this.active = def;
    $('#storyLoad').hidden = true;
    const [, icon, title, sub] = def.title;
    $('#storyTitleIcon').textContent = icon; $('#storyTitleMain').textContent = title; $('#storyTitleSub').textContent = sub;
  },

  /** Effects the 3D scenes can ask for: full-screen colour flash and a gloomy tint. */
  ui: {
    flash(rgb, a) { const f = $('#storyFlash'); f.style.background = `rgb(${rgb})`; f.style.opacity = Math.max(0, Math.min(1, a)).toFixed(3); },
    tint(a) { $('#storyTint').style.opacity = Math.max(0, Math.min(1, a)).toFixed(3); },
  },

  skip() { if (this.active) { Sound.click(); this.finish(); } },

  finish() {
    const done = this.done;
    this.stop();
    UI.renderObjective();
    if (done) done();
  },

  stop() {
    if (window.Story3D) { try { window.Story3D.end(); } catch (e) { /* ignore */ } }
    this.active = null; this.done = null; this.caption = '';
    const L = this.layer(); if (L) L.hidden = true;
    document.body.classList.remove('in-story');
    this.ui.flash('0,0,0', 0); this.ui.tint(0);
  },

  /** Keep the 3D layer exactly over the game canvas (inside its border). */
  place() {
    const g = $('#game'), L = this.layer();
    if (!g || !L) return;
    L.style.left = g.offsetLeft + g.clientLeft + 'px';
    L.style.top = g.offsetTop + g.clientTop + 'px';
    L.style.width = g.clientWidth + 'px';
    L.style.height = g.clientHeight + 'px';
    if (window.Story3D) window.Story3D.resize();
  },

  update(dt) {
    const sc = this.active;
    if (!sc) return;
    if (sc.pending) {
      this.tryBegin();
      // module never arrived (offline / blocked / no WebGL): don't hold the player up
      if (this.active && this.active.pending && (this.waiting += dt) > 6) this.finish();
      return;
    }
    this.t += dt;
    sc.cues.forEach((c, i) => { if (this.t >= c[0] && !this.fired.has(i)) { this.fired.add(i); c[1](); } });
    let cap = '';
    for (const [at, text] of sc.captions) if (this.t >= at) cap = text;
    if (sc.title && this.t >= sc.title[0] && (!sc.titleEnd || this.t < sc.titleEnd)) cap = '';
    if (sc.music) { let mood = null; for (const [at, m] of sc.music) if (this.t >= at) mood = m; if (mood) Music.set(mood); }
    if (cap !== this.caption) { this.caption = cap; this.capAt = this.t; UI.renderObjective(); $('#storyCap').hidden = !cap; }
    if (cap) $('#storyCap').textContent = cap.slice(0, Math.floor((this.t - this.capAt) * 45) + 1);
    const titled = sc.title && this.t >= sc.title[0] && (!sc.titleEnd || this.t < sc.titleEnd);
    this.layer().classList.toggle('titled', !!titled);
    $('#storyBar').style.width = Math.min(100, (this.t / sc.dur) * 100).toFixed(1) + '%';
    try { window.Story3D.frame(this.t, dt); } catch (e) { this.finish(); return; }
    if (this.t >= sc.dur) this.finish();
  },
};
