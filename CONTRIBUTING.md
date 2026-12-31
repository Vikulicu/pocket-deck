# Contributing

Bug reports, fixes and new games are welcome. For anything bigger than a fix, open an issue first so we can agree on the idea.

## Set up

```sh
npm ci
npx playwright install chromium
npm test
```

Edit files in `src/`, then run `node build.js` and open `parlor.html`, or run `node server.js` and open http://localhost:3301.

`node test/smoke.js tali` runs only the browser tests with "tali" in their name. Run `node build.js` first.

## Rules

- Never edit `parlor.html` or `online.js` by hand. They are built. Commit them together with your change; the tests on GitHub check that they match `src/`.
- Players have saves. Do not rename a localStorage key or change a saved shape without a migration.
- Leaving a game keeps its state exactly, and a reload never pays twice.
- No network requests except to `/api`, no web fonts, no CDN, no framework.
- Only add art, sounds and words that you made or that have a licence that allows it. Say where they come from.
- Check your change at 360x640 and on a desktop size.

[CLAUDE.md](CLAUDE.md) describes how each part works and has a step-by-step list for adding a game.

## Pull requests

Keep each one to a single change, say what a player will notice, and add a test for it. Contributions are published under the project's MIT licence.
