<h1 align="center">Pocket Deck</h1>

<p align="center">Eleven small games in one HTML file. Works offline, on phones, tablets and desktops.</p>

<p align="center">
  <a href="https://riffle.voicu.fun"><b>Play it now</b></a> ·
  <a href="https://github.com/Vikulicu/pocket-deck/releases/latest">Download</a> ·
  <a href="#run-your-own-server">Run your own server</a> ·
  <a href="CONTRIBUTING.md">Contribute</a>
</p>

<p align="center">
  <a href="https://github.com/Vikulicu/pocket-deck/actions/workflows/ci.yml"><img alt="Tests" src="https://github.com/Vikulicu/pocket-deck/actions/workflows/ci.yml/badge.svg"></a>
  <a href="https://github.com/Vikulicu/pocket-deck/releases/latest"><img alt="Latest release" src="https://img.shields.io/github/v/release/Vikulicu/pocket-deck"></a>
  <a href="LICENSE"><img alt="MIT licence" src="https://img.shields.io/badge/licence-MIT-blue"></a>
</p>

![The home screen: a deck of game cards with Nona in front](docs/home.png)

- **One file.** The whole app is `parlor.html`, about 1.2 MB. Open it in a browser and play.
- **No framework and no runtime dependencies.** Plain JavaScript, in the browser and on the server.
- **Leave whenever you like.** Every game continues exactly where you left it, even after a reload.
- **Play with friends.** Fourfall, Tali and poker have online rooms, with bots for empty seats at the poker table.
- **Nothing to buy.** Coins are play money, earned by playing. No ads, no tracking.

## The games

| Game | What it is | Worth knowing |
| --- | --- | --- |
| **Nona** | Sudoku | Notes, hints and several difficulty levels |
| **Radix** | Mental math | Answer as many as you can against the clock |
| **Twofold** | 2048-style merging | With undo |
| **Sweep** | Minesweeper | Boards never need a guess |
| **Tessel** | Block puzzle | Every deal can be placed |
| **Glyph** | Word guess | A new word every day, in English and Romanian |
| **Fourfall** | Four in a row | Three bots, two players on one phone, or online |
| **Tali** | Dice duel | Three bots, two players on one phone, or online |
| **Patience** | Klondike solitaire | Deals are checked to be winnable; draw 1 or draw 3 |
| **Riffle** | Blackjack | Split, double, and card designs to collect |
| **Kicker** | No-limit Texas Hold'em | Three bots, or online with two to four players |

![Nona, Twofold, Sweep and Tessel](docs/puzzles.png)

![Glyph, Radix, Fourfall and Tali](docs/minds.png)

![Patience, Riffle and Kicker](docs/cards.png)

Each game has its own coins, levels and monthly leaderboard. The profile is shared, with 40 avatars to unlock.

![The avatar collection](docs/avatars.png)

## Get started

**Just play:** open [riffle.voicu.fun](https://riffle.voicu.fun), or download `parlor.html` from the [latest release](https://github.com/Vikulicu/pocket-deck/releases/latest) and open it. The file on its own has every game against bots. Accounts, sync, leaderboards and online rooms need the server.

**Run it from source** (Node 24 is what the tests use):

```sh
git clone https://github.com/Vikulicu/pocket-deck.git
cd pocket-deck
node server.js
```

Then open http://localhost:3301. The built files are in the repository, so there is nothing to install first.

## Run your own server

You need three files in one folder: `parlor.html`, `server.js` and `online.js`. The release zip has them.

```sh
PORT=3301 node server.js
```

- Profiles, accounts and rooms are stored as JSON files in `data/`, next to `server.js`. Back that folder up. Passwords are hashed with scrypt.
- The server listens on `127.0.0.1` only. To reach it from outside, put a reverse proxy with HTTPS in front of it.
- The proxy must set `X-Forwarded-For` to the visitor's address and drop whatever the visitor sent. Rate limits and login throttling depend on it.

An nginx example:

```nginx
location / {
    proxy_pass http://127.0.0.1:3301;
    proxy_http_version 1.1;
    proxy_set_header Connection "";
    proxy_set_header X-Forwarded-For $remote_addr;
    proxy_read_timeout 1h;
}
```

Leaderboard scores against bots are reported by the browser, so they rest on trust. That is fine among friends, less so for a public contest. In online rooms the server rolls, shuffles and checks every move.

## How it is built

```
src/shell.html      home screen, profile, avatars, leaderboards, online lobby
src/games/          one page per game; rules live in <id>.engine.js
src/kit/            what the games share: saves, coins, sheets, cards
src/online.js       online rooms, using the same rules as the browser
src/words/          word lists for Glyph
build.js            bundles src/ into parlor.html and online.js
server.js           the server, plain Node
test/               rule tests, bot matches and browser tests
```

Each game runs in its own iframe and talks to the shell over a small message bridge. Rules are pure functions in engine files, so the browser, the server and the tests all run the same code.

```sh
npm ci
npx playwright install chromium
npm test
```

`npm test` builds the app, checks the rules, plays thousands of bot games, and drives every game in a real browser at five screen sizes. It takes a few minutes. To change something or add a game, start with [CONTRIBUTING.md](CONTRIBUTING.md); [CLAUDE.md](CLAUDE.md) has the detailed notes on how each part works.

`parlor.html` and the save keys carry the app's old name, Parlor. They stay that way so existing saves keep working.

## Licence

The code and artwork are under the [MIT licence](LICENSE). The word lists come from other projects and keep their own terms: the Romanian lists are under the MPL 1.1. See [src/words/README.md](src/words/README.md) for sources and notices.

Built with [Claude Code](https://claude.com/claude-code).
