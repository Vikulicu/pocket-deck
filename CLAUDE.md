# Pocket Deck

(Called Parlor before. `parlor.html`, the `parlor-v1` key and the bridge message tag `p:'parlor'` keep the old name so saves and deploys don't break.)

One mobile-first web app holding several games (Nona = sudoku, Radix = mental math, Twofold = 2048-style merging, Sweep = minesweeper, Tessel = block puzzle, Glyph = word guess, Fourfall = four in a row, Tali = dice duel, Patience = Klondike, Riffle = blackjack, Kicker = poker) behind a card-deck home screen. Live at https://riffle.voicu.fun.

## Layout
- `src/shell.html`: home deck, shared profile, avatars picker, leaderboards, account, sync, game host.
- `src/avatars.js`: the one avatar collection for all games (`AvCat`: list, starters, table of old ids, migration), used by the shell and, through `online.js`, by the server. Pictures are in `src/avatars/<model>.webp`. See Avatars below.
- `src/games/<id>.html`: each game is a complete page, run in its own iframe (`srcdoc`).
- `src/kit/`: what the newer games share (bridge, save, coins and XP, sheets, stats, leaderboard, toast, wide layout). `build.js` puts it in at `/*__KIT_CSS__*/`, `/*__KIT_JS__*/` and `<!--KIT_TOP-->`. Twofold and every later game use it, Riffle, Kicker, Nona and Radix have their own older copies.
- `src/kit/cards.js`, `src/kit/cards.css`: Riffle's card faces and backs, built into Riffle and Patience at `/*__CARDS_JS__*/` and `/*__CARDS_CSS__*/`. Saves hold positions in these lists: only add at the end. What a player owns stays in Riffle's save; other games read it with `parent.riffleCards()` (`{fc:{on,own},bk:{on,own}}`) and never write it.
- `src/words/`: Glyph's word lists, one word per line, with sources and licences in its README. Answers are picked by hand, guesses are made by `tools/make-words.js`. `build.js` packs them in at `/*__WORDS__*/`. The daily word follows from the answer list: changing it changes the coming days.
- `src/games/kicker.engine.js`: Kicker rules, pots and bots as pure functions. `build.js` puts it into `kicker.html`, `test/poker.js` tests it. Any `<id>.engine.js` works the same way through `/*__ENGINE__*/`. Fourfall's bot and Patience's solver run in a worker made from that same source, which also works offline and from `file://`.
- `src/online.js`: rooms for playing with friends, run by the server: seats, turns, bots, claims, reconnecting. `TABLES` holds what each game needs and uses the same `<id>.engine.js` as the browser. `test/online.js` tests it over HTTP.
- `build.js`: bundles all of it into `parlor.html`, and `src/online.js` with its engines into `online.js`. **Never edit `parlor.html` or `online.js` by hand.**
- `src/sprites.svg`: every interface icon and the home deck art, one `<symbol id="s-<name>">` each on a 48 grid. `tools/sprites.js` turns them into images, `build.js` puts those into the shell once (under 80 KB) and the games read them from there. Use `ic(name,size)` in the shell and `PB.ic(name,size)` in games. Flat solid shapes, two or three tones, rounded corners; no gradients, outlines, shadows or gloss; readable at 24px. Medals keep a dark centre at 41% height for the level number. Plain controls (back, pause, plus, Hit) are not sprites.
- `tools/render-icons.js` + `tools/avatar-models.js`: renders the Three.js avatar models to `src/avatars/` (`node tools/render-icons.js [name ...] [--sheet file.png]`). Same camera, light and matte material for all, one plain background colour each; animals and everyday objects only, original designs, readable at 38px, under 600 KB together. `tools/icon-models.js` holds the old interface models and is not used any more.
- `server.js`: no dependencies. Serves `parlor.html`, stores one JSON per profile in `data/`, accounts, per-game leaderboards, month-end prizes. Port 3301. Loads `online.js` if it is there; without it only online play is off.

## Commands
- `npm install && npx playwright install chromium` once, then `npm test` (build, then `test/all.js` runs every file in `test/` in parallel: poker rules and 10,000 simulated hands; every game and the home screen with eleven games at 360x640, 412x892, 768x1024, 1024x768 and 1440x810; camera inset; unloading; Kicker, Riffle and every newer game with reloads; after those the `online` groups, two and four browsers playing Fourfall, Tali and poker together; about two and a half minutes). `node test/smoke.js <name>` runs only the browser groups with that in their name, e.g. `twofold`; run `node build.js` first. `SMOKE_PORT` sets another port, so two worktrees can test at the same time.
- `node tools/sprite-sheet.js file.png [name ...]` shows sprites at 96, 48 and 24px on the tile colour.
- `node build.js` after any change in `src/`.

## Game <-> shell bridge (`window.PB`, top of every game file)
Game to shell: `PB.hello()` (once ready), `PB.stats({xp,streak,best,season,level,coins})` (optional: `top`, Twofold's highest tile and Tessel's longest combo; `times`, best times in ms this month, up to three: Sweep per level, Patience for draw 1 and draw 3; the server passes both to the leaderboard), `PB.unlock(id)`, `PB.equip(id)` (only if owned), `PB.openProfile()`, `PB.openAvatars()`, `PB.home()`, `PB.fullscreen()`, `PB.lb(cb)`, `PB.prizeDone(d)`.
The shell also sends `{t:'safe',top,full}`: it measures the camera inset (env() is 0 inside iframes) and the bridge sets `--safe-top` on the game. Use `var(--safe-top,env(safe-area-inset-top,0px))` for anything near the top edge.
Online: `PB.friends()` opens the lobby, `PB.net(cmd,o)` sends `act`, `claim`, `react`, `ready`, `leave` or `back`; the shell answers with `window.__net({room,up,react,no,quit})` (`room` null = left, `up` = connected, `no` = the last wish was refused, `quit` = the room of a running game that was given up).
Shell to game: `window.__suspend()`, `window.__resume()`, `window.__prize({month,place,coins})`, `PB.on(profile => ...)`, `window.__save()`, `window.__charge(id,cost)`.
Only three games stay loaded. Before the shell unloads the least recently used one it sends `save`; `window.__save()` must write the exact state (a hand or paused run included) and return false if it could not, which keeps the game loaded.
The shell gives the open game the keyboard. It also handles Escape: it closes the game's sheet through its `.xb` button, or the game.

## Avatars
- One "Avatars" page in the shell, no shops in the games: their buttons call `PB.openAvatars()`. Riffle and Nona cases draw from `PB.avs()` and unlock with `PB.unlock(id)`; what they gave is in `won` in their save.
- Ids are in saves: never rename or remove one. To retire an avatar, move its id to `OLD` with a replacement of the same or higher rarity. Price 0 means only from cases.
- `AvCat.migrate(p, saves)` swaps old ids, on the device when it opens or pulls, on the server at start and on every save. `p.was` lists the ids already swapped, so running it again changes nothing. The server keeps each file from before in `data/_before-avatars/`. Any old id still displays through `AvCat.now(id)`.
- Buying: the shell stores `P.buy {id,av,g,cost}`, sends `{t:'charge',id,cost}` to the game that pays (loaded hidden if needed), `window.__charge` takes the coins and stores the purchase id in `paid` in the same write, and its `{t:'charged',id,ok,err}` unlocks the avatar and clears `P.buy` in one write. After a reload the shell asks again with the same id; a game never charges an id twice. Only the game may change its coins.
- `test/avatars.js` covers all of this, with every old id.

## Online play
- The server decides everything, clients only say what they want. The shell owns the connection (Server-Sent Events in, POST out, `/api/online/*`), games only see the room.
- A profile id works like a password: it is sent only by its owner, in the body of `hello`, and swapped for a session key. Others see a public id. Never put a profile id into anything sent from `src/online.js`.
- Only accounts can play. Rooms and public ids are in `data/_online.json` and survive a restart.
- Online results have their own count in the game's save (`on`), a small XP reward with a daily cap, no coins, and leave the streak alone. Bots in a room pay nothing and are always marked as bots.
- The game against bots stays untouched in the save while a room is open.
- Poker: `KE.seen(t, seat)` is the only way a table leaves the server. It lists what is public; hidden cards and the deck never go out before a showdown. Shuffling uses `crypto.randomInt`. Everybody starts with 2,000 table chips that never become coins. A turn has 40 seconds, then it checks or folds; after 60 seconds away, or after leaving, a bot plays the seat (`subs`).
- A new online game: an entry in `TABLES` (`src/online.js`), one in `ONLINE` (shell), `window.__net` in the game. States are replaced, never changed in place: timers compare them.
- Times can be shortened for tests with `ONLINE_AWAY`, `ONLINE_TURN`, `ONLINE_IDLE`, `ONLINE_BEAT`, `ONLINE_CLOCK` and so on, in ms; `ONLINE_PACE` is a percentage for dealing and pauses.

## Tali
- Rules, bots and pay are in `src/games/tali.engine.js`. The engine never rolls: `place(g, column, next)` gets the next die from the page (`crypto`) or from the server (`crypto.randomInt`). Bots get only the die they have to place.
- A die is rolled and saved in the same step as the move before it, so a reload always finds the same one. `G.r` holds the first two dice of a game: choosing another opponent before starting does not roll again.
- Hard looks three placements ahead and judges positions with `FIT`, weights fitted to the results of games against itself. `test/tali.js` plays 10,000 games and prints the win rates (Medium beats Easy about 73%, Hard beats Medium about 66%, Hard beats Easy about 80%). Change a bot only if they stay in that order.
- Best score is the highest total of one board against a bot. A pair is gold, three of a kind coral, everywhere.

## Adding a game
1. `src/games/<id>.html`, built on the kit: copy the frame of `twofold.html` and set `GAME` and `KEY`. Rules go into `<id>.engine.js`, their tests into `test/<id>.js`.
2. In `src/shell.html` add it to `SK` (localStorage key), `META` (deck order: puzzles first, card games last), `PRIZES` and `art`, and `lb` in `META` if its leaderboard rows show something other than streak and best. Names, tabs and the grid follow from `META`.
3. In `server.js` add it to `PRIZES`. Client and server prizes must match.
4. In `test/smoke.js` add its main parts to `PARTS` and a group that plays, reloads and checks it pays once.

## Rules
- Real players have saves. Never rename the localStorage keys `parlor-v1`, `riffle-1`, `kicker-1`, `nona_v2`, `radix_quiet_dark_v1`, `twofold-1`, `sweep-1`, `tessel-1`, `glyph-1`, `fourfall-1`, `patience-1`, `tali-1`, or change saved shapes without a migration.
- Coins, XP, points and leaderboards are per game and never mix. Only the profile is shared.
- Leaving a game must keep its state exactly; nothing may pay out twice after a reload.
- Offline first: no CDN, web fonts or network requests at runtime other than `/api`.
- Plain JS, no framework. Fake coins only, no purchases.

## Style
Every screen works on phone, tablet and desktop. The home screen and sheets switch at 700px wide and 600px high (`WIDE` in the shell, a media query at the end of each game's styles); phones keep the mobile layout. On wide screens games use the full width, and sheets are centred windows with a close button.
Black background, near-black curved bottom panel, big light type, system font, one gold accent and mint for selected. Motion eases out (`cubic-bezier(.2,1,.3,1)`), layout never jumps, cards flip in 3D and are swept off to the left, never faded. Short copy.

## Deploy (only when asked)
From this folder: `scp parlor.html server.js online.js user@your-server:/var/www/riffle/` then `ssh user@your-server "pm2 restart riffle --update-env"`. Never touch `/var/www/riffle/data`.
