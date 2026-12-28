# Pocket Deck

(Called Parlor before. `parlor.html`, the `parlor-v1` key and the bridge message tag `p:'parlor'` keep the old name so saves and deploys don't break.)

One mobile-first web app holding several games (Nona = sudoku, Radix = mental math, Riffle = blackjack, Kicker = poker) behind a card-deck home screen. Live at https://riffle.voicu.fun.

## Layout
- `src/shell.html`: home deck, shared profile, avatars picker, leaderboards, account, sync, game host.
- `src/avatars.js`: avatar catalogs (`RiffleAv`, `NonaAv`, `RadixAv`), injected into the shell. Riffle, Nona and Radix also hold their own copy for their in-game shop: change both.
- `src/games/<id>.html`: each game is a complete page, run in its own iframe (`srcdoc`).
- `src/games/kicker.engine.js`: Kicker rules, pots and bots as pure functions. `build.js` puts it into `kicker.html`, `test/poker.js` tests it. Any `<id>.engine.js` works the same way through `/*__ENGINE__*/`.
- `build.js`: bundles all of it into `parlor.html`. **Never edit `parlor.html` by hand.**
- `tools/render-icons.js` + `tools/icon-models.js`: Three.js models rendered to `src/icons/*.webp`, embedded by `build.js` (under 700 KB in total). Use `ic(name,size)` in the shell and `PB.ic(name,size)` in games.
- `server.js`: no dependencies. Serves `parlor.html`, stores one JSON per profile in `data/`, accounts, per-game leaderboards, month-end prizes. Port 3301.

## Commands
- `npm install && npx playwright install chromium` once, then `npm test` (build, then `test/all.js` runs in parallel: poker rules and 10,000 simulated hands; every game and the home screen with ten games at 360x640, 412x892, 768x1024, 1024x768 and 1440x810; camera inset; unloading; Kicker and Riffle reloads).
- `node tools/render-icons.js [name ...] [--sheet file.png]` after changing a model.
- `node build.js` after any change in `src/`.

## Game <-> shell bridge (`window.PB`, top of every game file)
Game to shell: `PB.hello()` (once ready), `PB.stats({xp,streak,best,season,level,coins})`, `PB.unlock(id)`, `PB.equip(id)`, `PB.openProfile()`, `PB.home()`, `PB.fullscreen()`, `PB.lb(cb)`, `PB.prizeDone(d)`.
The shell also sends `{t:'safe',top,full}`: it measures the camera inset (env() is 0 inside iframes) and the bridge sets `--safe-top` on the game. Use `var(--safe-top,env(safe-area-inset-top,0px))` for anything near the top edge.
Shell to game: `window.__suspend()`, `window.__resume()`, `window.__prize({month,place,coins})`, `PB.on(profile => ...)`, `window.__save()`.
Only three games stay loaded. Before the shell unloads the least recently used one it sends `save`; `window.__save()` must write the exact state (a hand or paused run included) and return false if it could not, which keeps the game loaded.

## Adding a game
1. `src/games/<id>.html`, starting with a copy of the bridge script with `GAME` set to `<id>`.
2. In `src/shell.html` add it to `SK` (localStorage key), `META` (deck order: puzzles first, card games last), `PRIZES` and `art`. Names, tabs and the grid follow from `META`; a game without avatars gets no avatar tab.
3. In `server.js` add it to `PRIZES`. Client and server prizes must match.

## Rules
- Real players have saves. Never rename the localStorage keys `parlor-v1`, `riffle-1`, `kicker-1`, `nona_v2`, `radix_quiet_dark_v1`, or change saved shapes without a migration.
- Coins, XP, points and leaderboards are per game and never mix. Only the profile is shared.
- Leaving a game must keep its state exactly; nothing may pay out twice after a reload.
- Offline first: no CDN, web fonts or network requests at runtime other than `/api`.
- Plain JS, no framework. Fake coins only, no purchases.

## Style
Every screen works on phone, tablet and desktop. The home screen and sheets switch at 700px wide and 600px high (`WIDE` in the shell, a media query at the end of each game's styles); phones keep the mobile layout. On wide screens games use the full width, and sheets are centred windows with a close button.
Black background, near-black curved bottom panel, big light type, system font, one gold accent and mint for selected. Motion eases out (`cubic-bezier(.2,1,.3,1)`), layout never jumps, cards flip in 3D and are swept off to the left, never faded. Short copy.

## Deploy (only when asked)
From this folder: `scp parlor.html server.js user@your-server:/var/www/riffle/` then `ssh user@your-server "pm2 restart riffle --update-env"`. Never touch `/var/www/riffle/data`.
