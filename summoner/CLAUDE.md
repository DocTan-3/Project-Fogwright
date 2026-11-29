# The Summoner

A landscape (PC and phones), deck-building autobattler prototype. Plain HTML, CSS and JavaScript on a canvas, no framework.
Read `game-design.md` before changing anything. It separates the owner's decisions from temporary choices.

## Working rules

- The owner asked for no guessing: ask before settling anything that `game-design.md` does not decide.
- Keep battle rules (`sim.js`) and run logic (`act.js`) free of DOM code so they stay testable.
- `index.html` and `the-summoner.html` are generated. Edit the sources, then rebuild. Only `index.html` is committed.
- Lore lives in this repository: `../docs/lore.md`.

## Files

| File | What it is |
| --- | --- |
| `story.md` | Story outline across the second age (proposal until approved) |
| `page.html` | Screens, camera, drawing, upgrade notices |
| `sim.js` | Battle rules; balance numbers at the top |
| `act.js` | Runs, acts, stages, rewards, events, packs, levels, Grace and blessings |
| `sprites.js` … `sprites4.js` | Pixel art as code (later files override and add) |
| `build.py` | Builds `index.html` (open in a browser) and `the-summoner.html` (for publishing as a Claude artifact) |
| `bot.js`, `first.js` | Computer player; `first.js` plays whole careers and reports how many runs it takes to clear Act 1 |
| `search.js` | Tries boss settings: `node search.js 1 '[{"hp":4000}]'` |
| `defend.js` | Checks that units come back for a lurker near the Summoner |
| `e2e.js` | Plays the built page in a browser: `node e2e.js phone 110000` (also `small`, `desk`; `upright` checks the turn-sideways screen) |

## Commands

```sh
python3 build.py     # rebuild
node first.js        # difficulty check, about 25 seconds
node defend.js
node e2e.js phone 110000   # needs the playwright package and a Chromium it can launch
```

To play, open `index.html`, or serve the folder with `python3 -m http.server`. Fonts load from Google Fonts, with
fallbacks when offline. Progress is saved in the browser's localStorage.
