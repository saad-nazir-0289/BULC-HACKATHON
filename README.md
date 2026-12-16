# Escape the Internet: The Last Tab

BULCATHON 2026 · Vibe Coding / Web Development

> **The last tab will not close.** You are **Pointer**, the last cursor trapped in a browser where every exit leads back to the same page. You have **5 minutes** to recover two fragments from two broken tabs and use **both** in the address bar to escape.

A 2D, character-driven web escape room with three linked levels. Each level is a different mini-game built from familiar web elements.

| Level | World | Mechanic | Web elements used as puzzle objects |
|---|---|---|---|
| 1 · Cache Maze | Top-down maze chase | **Arrange**: put collected cookies in history order | Cache, cookies, browsing history, pop-up ads, session restore |
| 2 · Broken Website | Side-scrolling platformer | **Decode**: a shift cipher | Broken images & alt text, `robots.txt`, DevTools console, 404 pit, scrollbar lift |
| 3 · Address Bar | Top-down room | **Combine**: both fragments form the exit address | Address bar, fake ✕ Close / ← Back exits, cookie banner, downloads |

Level 1 gives **Fragment 1**, Level 2 gives **Fragment 2**, and Level 3 needs **both**.

## Playing

- **Start**: the start screen explains the goal and controls. The single 05:00 clock starts only when you press **Start** and keeps running across all three levels.
- **Keyboard**: Arrows / WASD to move · Space to jump · E (or Enter) to interact · H for a hint · N for notes · Esc to close a window.
- **Touch**: on-screen D-pad, **E** (use) and **⇧** (jump) buttons. These appear automatically on touch devices and narrow screens.
- **Hints**: one optional hint per level (💡 button / H). Hints guide you without giving the answer.
- **Notes**: every clue you find and both fragments are saved in 📝 Notes and in the HUD.
- **Penalties**: a pop-up ad touch costs 5 s; falling into the 404 pit costs 3 s.
- **Endings**: escape in time and the clock stops, followed by an ending that reflects how you played (hints, mistakes, fake exits, ads). At 00:00 a timeout screen appears and all puzzle actions are disabled. **Restart** resets everything.

### Game rules (implementation notes)

- Levels 2 and 3 are locked (🔒 tab) until the previous level is solved.
- Wrong answers are rejected with specific feedback. Fragments and collected items are never lost on a wrong answer.
- Every puzzle submission checks `Game.live()`, which compares against the real clock. An answer submitted after time runs out can never trigger a win, even if the screen hasn't updated yet.
- The fake browser chrome (← ⟳ ✕) and the in-room ✕ / ← exits are part of the story: they always loop you back.

## Setup / running locally

No build step and no dependencies: it's plain HTML, CSS and JavaScript.

```bash
# any static server works, e.g.
python3 -m http.server 8000
# then open http://localhost:8000
```

You can also just open `index.html` directly in a browser.

**Testing aid:** add `?time=20` to the URL to start the clock at 20 seconds (allowed range 10–300). This makes it quick to demonstrate the timeout ending. The normal game is always 05:00.

## Deploying (GitHub Pages)

1. Push to GitHub.
2. Go to **Settings → Pages → Build and deployment → Source: Deploy from a branch**.
3. Choose the branch and the `/ (root)` folder, then save.
4. The game is live at `https://<user>.github.io/<repo>/` within about a minute. No login or payment is needed to play.

## Project structure

```
index.html        page layout: fake browser chrome, HUD, canvas, overlays
css/style.css     styling, responsive/mobile layout, reduced-motion support
js/main.js        timer, game state, level locks, UI, input (keyboard + touch), render loop, endings
js/level1.js      Cache Maze (maze chase + arrange puzzle)
js/level2.js      Broken Website (platformer + decode puzzle)
js/level3.js      Address Bar (room + combine puzzle, fake exits)
```

## Accessibility

- Colour is never the only cue: locks use 🔒 + "locked", solved levels ✓ + "solved", and feedback uses ✖/✔ icons plus text.
- Puzzles are HTML forms and buttons (not canvas-only), so they're fully keyboard- and screen-reader-operable. Status messages use `aria-live`.
- An always-visible **NEXT:** line tells the player what to do next.
- Respects `prefers-reduced-motion`.

## Tools used

- Claude Code (AI coding agent) for design, implementation and automated testing
- Playwright (headless Chromium) for end-to-end tests of the full run: wrong answers, all three solves, win, restart, late-answer guard, natural timeout and mobile touch controls
- Vanilla HTML5 Canvas / CSS / JavaScript, with no frameworks

## Credits

All art is drawn in code on the HTML canvas, and all story and puzzles are original. No external images, fonts, sounds or libraries are used. Emoji are rendered by the player's system font.

## Process evidence: a change we made and tested

**Problem found in testing:** on phones (iPhone 13 / Pixel 7 viewports in Playwright), the level tabs overlapped each other and the toast messages covered the touch D-pad, so the player couldn't move while a message was showing.

**Change:** tabs no longer shrink (`flex: 0 0 auto`, the tab strip scrolls instead), toasts move to the top of the screen on touch devices and narrow screens, and the HUD and pad were made more compact. The Start/Restart buttons were also made sticky so they're always reachable.

**Re-test:** the touch pad now ends above the fold (e.g. 622 px on a 664 px-tall iPhone 13 viewport). A press-and-hold on the ▼ pad moved Pointer from tile (1,1) to (1,4), and the full end-to-end test still passes. See the git history for the commits.

## Team

| Member | Registration ID |
|---|---|
| _Member 1_ | _ID_ |
| _Member 2 (optional)_ | _ID_ |
