# Parlor

One mobile-first web app holding several games (Riffle = blackjack, Kicker = poker, Nona = sudoku, Radix = mental math) behind a card-deck home screen. Live at https://riffle.voicu.fun.

## Layout
- `src/shell.html`: home deck, shared profile, avatars picker, leaderboards, account, sync, game host.
- `src/avatars.js`: avatar catalogs (`RiffleAv`, `NonaAv`, `RadixAv`), injected into the shell. Riffle, Nona and Radix also hold their own copy for their in-game shop: change both.
- `src/games/<id>.html`: each game is a complete page, run in its own iframe (`srcdoc`).
- `src/games/kicker.engine.js`: Kicker rules, pots and bots as pure functions. `build.js` puts it into `kicker.html`, `test/poker.js` tests it. Any `<id>.engine.js` works the same way through `/*__ENGINE__*/`.
- `build.js`: bundles all of it into `parlor.html`. **Never edit `parlor.html` by hand.**
- `tools/render-icons.js` + `tools/icon-models.js`: Three.js models rendered to `src/icons/*.webp`, embedded by `build.js` (under 700 KB in total). Use `ic(name,size)` in the shell and `PB.ic(name,size)` in games.
- `server.js`: no dependencies. Serves `parlor.html`, stores one JSON per profile in `data/`, accounts, per-game leaderboards, month-end prizes. Port 3301.

## Commands
- `npm install && npx playwright install chromium` once, then `npm test` (build, poker rules and 10,000 simulated hands, every game at three sizes, camera inset, Kicker reloads).
- `node tools/render-icons.js [name ...] [--sheet file.png]` after changing a model.
- `node build.js` after any change in `src/`.

## Game <-> shell bridge (`window.PB`, top of every game file)
Game to shell: `PB.hello()` (once ready), `PB.stats({xp,streak,best,season,level,coins})`, `PB.unlock(id)`, `PB.equip(id)`, `PB.openProfile()`, `PB.home()`, `PB.fullscreen()`, `PB.lb(cb)`, `PB.prizeDone(d)`.
The shell also sends `{t:'safe',top,full}`: it measures the camera inset (env() is 0 inside iframes) and the bridge sets `--safe-top` on the game. Use `var(--safe-top,env(safe-area-inset-top,0px))` for anything near the top edge.
Shell to game: `window.__suspend()`, `window.__resume()`, `window.__prize({month,place,coins})`, `PB.on(profile => ...)`.

## Adding a game
1. `src/games/<id>.html`, starting with a copy of the bridge script with `GAME` set to `<id>`.
2. In `src/shell.html` add it to `SK` (localStorage key), `META`, `PRIZES`, `GN` and `art`. The avatar tabs also loop over `GN`, so handle a game with no avatars.
3. In `server.js` add it to `PRIZES`. Client and server prizes must match.

## Rules
- Real players have saves. Never rename the localStorage keys `parlor-v1`, `riffle-1`, `kicker-1`, `nona_v2`, `radix_quiet_dark_v1`, or change saved shapes without a migration.
- Coins, XP, points and leaderboards are per game and never mix. Only the profile is shared.
- Leaving a game must keep its state exactly; nothing may pay out twice after a reload.
- Offline first: no CDN, web fonts or network requests at runtime other than `/api`.
- Plain JS, no framework. Fake coins only, no purchases.

## Style
Black background, near-black curved bottom panel, big light type, system font, one gold accent and mint for selected. Motion eases out (`cubic-bezier(.2,1,.3,1)`), layout never jumps, cards flip in 3D and are swept off to the left, never faded. Short copy.

## Deploy (only when asked)
From this folder: `scp parlor.html server.js user@your-server:/var/www/riffle/` then `ssh user@your-server "pm2 restart riffle --update-env"`. Never touch `/var/www/riffle/data`.
