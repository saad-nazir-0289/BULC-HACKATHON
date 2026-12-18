# Escape the Internet: The Last Tab

BULCATHON 2026 · Vibe Coding / Web Development

> **The last tab will not close.** You are **Pointer**, the last cursor trapped in a browser where every exit leads back to the same page. You have **5 minutes** to recover two fragments from two broken tabs and use **both** in the address bar to escape.

A 2D, character-driven web escape room with three linked levels, set in a cozy **sakura pixel-art** world: a pink sunset, torii gates, a pagoda, lanterns and falling petals. Each level is a different mini-game built from familiar web elements, with minimal text: icons, wood-and-parchment UI, particles and sound.

**🔀 Every run is different.** Each Start randomly picks:
- the exit word (LOGOUT, SIGNOFF, SHUTDOWN, BAILOUT, ESCAPE, LOGOFF; never the same twice in a row)
- which level holds which half of the word
- a freshly generated maze, with new cookie positions, symbols, visit times and decoys
- a new cipher shift (1–5), new broken-image positions, and possibly a mirrored website layout
- a new lantern order to shut the firewall, a new courtyard layout, a new hiding place for the scroll, and new positions for the fake exits

Knowing the answer from a previous run doesn't help.

| Level | World | Mechanic | Web elements used as puzzle objects |
|---|---|---|---|
| 🍪 Cache Maze | Top-down maze chase | **Arrange**: put cookies in visit order | Cache, cookies, browsing history, pop-up ads, session restore |
| 🤖 Broken Website | Platformer | **Decode**: turn letter wheels back by the cipher shift | Broken images, `robots.txt`, DevTools console, 404 pit, scrollbar lift |
| 🔥 Firewall | Top-down sakura courtyard | **Sequence**: touch 3 lantern "ports" in the right order to shut the firewall, then **Combine** both fragments in the right order | Firewall, ports, address bar, fake ✕ / ← / 🏠 exits, cookie banner, downloads, trash |

## Playing

- **Start**: a short 3D story plays first, then the single 05:00 clock starts and runs across all three levels.
- **🎬 Story**: four 3D cutscenes tell Pointer's story: the tab locks him in, he loses hope, gets back up, smashes out of each tab, and finally runs free. They play at the start, between levels and after the win. **The clock is paused while a scene plays**, and every scene can be skipped (**Skip ⏭**, Enter or Esc). Each between-level scene plays only once per run.
- **Keyboard**: Arrows / WASD to move · Space to jump · E to use · H for a hint · N for notes · F for full screen · Esc to close a window.
- **Touch**: a floating joystick (touch anywhere on the left side and drag, 8 directions) plus **E** and **⇧** buttons. On a sideways phone they float see-through over the game so the game can use the whole screen.
- **⛶ Full screen**: on phones, tapping Start goes full screen so the browser's address bar stops taking space (Android). On iPhone, web pages can't go full screen: use Share → Add to Home Screen and open it from there.
- **💡 Hints**: one per level, optional, and never give the answer.
- **📝 Notes**: every clue found, plus both fragments. The fragments are always shown in the HUD too.
- **Time costs**: an ad hit is −5s, a fall into the 404 pit is −3s, a wrong answer is −5s (−10s at the final exit). Progress is never lost.
- **Endings**: escape and the clock stops. The rank and line reflect your run (hints, mistakes, hits, fake exits). At 00:00 a timeout screen appears and every action is disabled. **Restart** resets everything and generates a new puzzle.
- **🎵 Music** follows the mood, with real recorded tracks: a driving **breakbeat / trance** track while you play, **epic orchestra** when the tab locks, at the firewall and in the **last 60 seconds**, **emotional piano** in the despair scene and on timeout, and a **heroic** theme when Pointer breaks out and runs free. Tracks crossfade, loop seamlessly, and the gameplay track picks up where it left off after a cutscene.
- 🔊 / 🔇 toggles sound effects and music.

### Game rules (implementation notes)
- Levels 2 and 3 are locked (🔒) until the previous level is solved.
- Every answer goes through `Game.live()`, which checks the real clock, so an answer submitted after 00:00 can never win.
- `?time=20` starts the clock at 20 seconds (for demoing the timeout).
- `?judge` shows the current run's answers in a corner, for judges marking a randomised run.

## Setup / running locally

No build step: it's plain HTML, CSS and JavaScript. The only library is [Three.js](https://threejs.org) for the 3D cutscenes, bundled in `js/vendor/` (no CDN needed).

```bash
# any static server works, e.g.
python3 -m http.server 8000
# then open http://localhost:8000
```

Opening `index.html` directly from disk also plays the game, but browsers block JavaScript modules on `file://`, so the 3D story and the music are skipped there. Use a local server to get them. If a device can't run WebGL, the story is skipped the same way and the game starts straight away.

**Testing aid:** add `?time=20` to the URL to start the clock at 20 seconds (allowed range 10–300). This makes it quick to demonstrate the timeout ending. The normal game is always 05:00.

## Deploying (GitHub Pages)

1. Push to GitHub.
2. Go to **Settings → Pages → Build and deployment → Source: Deploy from a branch**.
3. Choose the branch and the `/ (root)` folder, then save.
4. The game is live at `https://<user>.github.io/<repo>/` within about a minute. No login or payment is needed to play.

## Architecture

![Architecture diagram](docs/architecture.png)

## Project structure

```
index.html        page layout: fake browser chrome, HUD, canvas, overlays
css/style.css     styling, responsive/mobile layout, reduced-motion support
js/main.js        run generator, timer, state, level locks, UI, input, effects, sound, endings
js/level1.js      Cache Maze (generated maze + arrange puzzle)
js/level2.js      Broken Website (platformer + decode puzzle)
js/level3.js      Firewall (courtyard, lantern sequence + combine puzzle, fake exits)
js/story.js       story timeline: captions, title cards, sound cues, music moods, Skip, clock pause
js/music.js       mood music player: loads the tracks, loops and crossfades them (Web Audio)
assets/music/     the four music tracks (CC0, see Credits)
js/story3d.js     the four 3D cutscenes (Three.js): Pointer, tab cells, bars, padlock, sakura world
js/vendor/        Three.js (MIT licence)
docs/             architecture diagram (HTML source + PNG)
```

## Accessibility

- Colour is never the only cue: every cookie has a symbol (▲ ● ■ ◆ ★ ✚) as well as a colour, locked tabs show 🔒, solved tabs ✅, and errors show ✖ with text.
- Puzzles are HTML buttons (not canvas-only), so they work with keyboard, touch and screen readers. Status messages use `aria-live`.
- An always-visible goal line (e.g. `🍪 2/5 · 📜 find it · then ⟲`) shows the next action.
- Respects `prefers-reduced-motion`.

## Tools used

- Claude Code (AI coding agent) for design, implementation and automated testing
- Playwright (headless Chromium) for end-to-end tests of the full run: wrong answers, all three solves, win, restart, late-answer guard, natural timeout and mobile touch controls
- Vanilla HTML5 Canvas / CSS / JavaScript for the game, with no frameworks
- Three.js (WebGL) for the 3D story cutscenes

## Credits

All art (sakura scenery, maze, characters, UI) is drawn in code on the HTML canvas, and the 3D cutscenes are built in code from simple shapes with Three.js. All story and puzzles are original. No image files are used. Sound effects are synthesised live with the Web Audio API. The music is four real tracks, all public domain (CC0), from OpenGameArt.org:

- 🔥 Gameplay: [*Awake! (Megawall-10)*](https://opengameart.org/content/awake-megawall-10) by cynicmusic (CC0)
- 😰 Dramatic: [*Determined Pursuit (epic orchestra loop)*](https://opengameart.org/content/determined-pursuit-epic-orchestra-loop) by emma_ma (CC0)
- 😢 Sad: [*Emotional piano loop*](https://opengameart.org/content/emotional-piano-loop) by extenz (CC0)
- 💪 Hero / victory: [*Adventure Theme (Superhero)*](https://opengameart.org/content/adventure-theme) by Cleyton Kauffman (CC0)

The tracks were loudness-normalised and re-encoded to MP3 for size. CC0 needs no credit, but the artists deserve it.

- Fonts: [Nunito](https://fonts.google.com/specimen/Nunito) (Vernon Adams et al.) and [JetBrains Mono](https://fonts.google.com/specimen/JetBrains+Mono) (JetBrains), both SIL Open Font License, loaded from Google Fonts. The game falls back to system fonts offline.
- Emoji are rendered by the player's system font.
- [Three.js](https://threejs.org) © three.js authors, MIT licence (`js/vendor/LICENSE-three.txt`).

## Process evidence: changes we made and tested

### Change 7: mood music (then real tracks)

**Feedback:** the story needed music that matches the moment. **First try:** music synthesised in code. **Feedback on that:** "the sounds aren't good, the music should be real and give a rush." **Change:** four real recorded CC0 tracks (breakbeat/trance, epic orchestra, emotional piano, heroic theme) chosen by analysing tempo, energy and how each one starts, then loudness-matched. They crossfade as the scenes change, loop without a gap, and the game turns dramatic in the last minute. **Tested:** a run that checks the right track plays at each moment, that gameplay music resumes after a cutscene, and that mute and Restart stop it.

### Change 6: a 3D story told in cutscenes

**Feedback:** the game needed a story people could feel, not just a text box between levels. **Change:** four 3D cutscenes built with Three.js: the tab locks Pointer in and he sinks into despair, he gets back up, he smashes out of each tab as the levels are solved, and the window shatters into sakura petals at the end while he runs free. **Fairness:** the clock pauses during every scene and every scene can be skipped, so the story never costs time. **Tested:** the Playwright suite (41 checks) now also covers the clock pausing during scenes, Skip and Enter, scenes playing once only, the ending scene before the end card, a phone held sideways, and the game starting normally when 3D can't load.

### Change 5: Level 3 made consistent and easier, with clearer guidance
**Problem:** testers said the dark server-room look didn't match the other levels, the logic-gate circuit was too hard, and it wasn't clear what to do (whether to go to the firewall, and how).
**Change:** Level 3 is back in the sakura courtyard style. The firewall is now a red flaming fence around the address bar that drops when you touch three stone lanterns ("ports") in the order shown on a hidden 📜 scroll. The objective bar walks through each step (find the scroll → lantern order with live 0/3 progress → "Firewall down, walk into the address bar"). Bumping into the firewall tells you what to do, the next lantern glows, and the hint spells out the whole plan.
**Re-test:** the end-to-end test checks that a wrong lantern resets the sequence and costs 3 s, that lanterns light in order, and that the firewall drops after three. All 30 checks pass.

### Change 4: readable fonts + a more logical final level
**Problem:** testers said the pixel font was hard to read at small sizes, and Level 3 (find a note, click two chips) didn't feel technical or logical enough.
**Change:** the pixel font was dropped completely (its digits were misread, e.g. 2 looked like S). The timer uses JetBrains Mono with fixed-width digits. Everything else uses Nunito (rounded, high-legibility), and code bits use JetBrains Mono. Level 3 became a **server-room firewall**: a random logic-gate circuit (AND / OR / XOR / NAND / NOR / NOT) with exactly one winning input pattern blocks the address bar, and the fragment order now comes from packet sequence numbers in a hidden `access.log`.
**Re-test:** an automated check generates 200 random runs and confirms every circuit has exactly one solution. The end-to-end test solves the firewall (and confirms a wrong pattern costs 5 s and the address bar stays walled off until then). Screenshots were checked on desktop, iPhone portrait and iPhone landscape.

### Change 3: fixed lag + sakura pixel-art redesign
**Problem:** the live game lagged. Profiling showed a full-screen scanline/vignette pass taking about 8 ms every frame, plus dozens of `shadowBlur` glows redrawn 60 times a second.
**Change:** static scenery (maze walls, sky, platforms, room) is drawn once into cached offscreen layers; glows are pre-rendered sprites; text labels are cached as sprites; the scanlines are gone; the render resolution is capped at 1.5×; and the overlay background blur was removed. At the same time the look was rebuilt as a sakura pixel-art world, with a pixel font and wood/parchment UI.
**Re-test (4× CPU throttling in Chromium, 2× display):**

| Level | Before | After |
|---|---|---|
| Cache Maze | 9 fps (worst frame 150 ms) | ~46 fps (worst 34 ms) |
| Broken Website | 14 fps (worst 100 ms) | ~45 fps (worst 33 ms) |
| Address Bar | 14 fps (worst 117 ms) | ~58 fps (worst 50 ms) |

The full end-to-end test still passes.

### Change 2: less text, better visuals, and a randomised puzzle every run
**Feedback from playtesting:** there was too much text, it wasn't visually exciting, and once you'd solved it you could solve it again instantly because nothing changed.
**Change:** we replaced the instructions with icons and short labels, and added neon glow, particles, screen shake, a player trail and synth sound effects. Puzzles were turned into tap-friendly widgets: cookie slots, letter wheels and URL sockets. Everything is now generated per run (maze, words, cipher shift, positions and layouts), and wrong answers cost time so guessing doesn't pay.
**Re-test:** an automated Playwright run generated 200 random runs and checked that all of them were solvable (every clue reachable, nothing overlapping). It then played a full game: wrong answers rejected with a time cost, each level solved, win, restart giving a different exit word, a late answer blocked, and a natural timeout. No JS errors.

### Change 1: mobile layout (updated: the D-pad became a floating see-through joystick: touch anywhere on the left and drag, 8 directions. On landscape phones the game fills the screen and the joystick and E / jump buttons float over it; portrait shows a "turn sideways" tip)

**Problem found in testing:** on phones (iPhone 13 / Pixel 7 viewports in Playwright), the level tabs overlapped each other and the toast messages covered the touch D-pad, so the player couldn't move while a message was showing.

**Change:** tabs no longer shrink (`flex: 0 0 auto`, the tab strip scrolls instead), toasts move to the top of the screen on touch devices and narrow screens, and the HUD and pad were made more compact. The Start/Restart buttons were also made sticky so they're always reachable.

**Re-test:** the touch pad now ends above the fold (e.g. 622 px on a 664 px-tall iPhone 13 viewport). A press-and-hold on the ▼ pad moved Pointer from tile (1,1) to (1,4), and the full end-to-end test still passes. See the git history for the commits.

## Team

| Member | Registration ID |
|---|---|
| Muhammad Saad Nazir | _ID_ |
| Muhammad Harris | _ID_ |
