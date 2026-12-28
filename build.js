// Bundles src/ into the single file parlor.html, and the rooms with their rules into online.js for the server. Run: node build.js
const fs = require('fs'), path = require('path');
const at = p => path.join(__dirname, p), read = p => fs.readFileSync(at(p), 'utf8').replace(/\r\n/g, '\n');
const games = {};
for (const f of fs.readdirSync(at('src/games')).sort()) if (f.endsWith('.html')) {
  const id = f.slice(0, -5), eng = 'src/games/' + id + '.engine.js'; // optional: rules kept apart so tests can load them
  games[id] = read('src/games/' + f).replace('/*__KIT_CSS__*/', () => read('src/kit/kit.css')).replace('/*__KIT_JS__*/', () => read('src/kit/kit.js')).replace('<!--KIT_TOP-->', () => read('src/kit/top.html'))
    .replace('/*__CARDS_CSS__*/', () => read('src/kit/cards.css')).replace('/*__CARDS_JS__*/', () => read('src/kit/cards.js'));
  if (fs.existsSync(at(eng))) games[id] = games[id].replace('/*__ENGINE__*/', () => read(eng));
}
// Glyph's word lists, packed by its own engine
const { pack } = require('./src/games/glyph.engine.js'), list = f => read('src/words/' + f + '.txt').trim().split('\n');
games.glyph = games.glyph.replace('/*__WORDS__*/', () => JSON.stringify(Object.fromEntries(['en', 'ro'].map(l => [l, pack(list(l + '.answers'), list(l + '.guesses'))]))));
const icons = {}; let kb = 0;
for (const f of fs.readdirSync(at('src/icons')).sort()) if (f.endsWith('.webp')) { icons[f.slice(0, -5)] = 'data:image/webp;base64,' + fs.readFileSync(at('src/icons/' + f)).toString('base64'); kb += icons[f.slice(0, -5)].length / 1024; }
if (kb > 700) throw Error('icons are ' + Math.round(kb) + ' KB, keep them under 700');
// "</" must be escaped so a game's </script> can't close the shell's script tag
const json = JSON.stringify(games).replace(/<\//g, '<\\/').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
const out = read('src/shell.html').replace('/*__AVS__*/', () => read('src/avatars.js')).replace('/*__GAMES__*/', () => json).replace('/*__ICONS__*/', () => JSON.stringify(icons));
fs.writeFileSync(at('parlor.html'), out);
// the server gets the same rules as the browser, each engine in a scope of its own
const online = read('src/online.js').replace(/require\('\.\/games\/(\w+)\.engine\.js'\)/g, (_, id) => '(() => { const module = { exports: {} };\n' + read('src/games/' + id + '.engine.js') + '\nreturn module.exports; })()');
fs.writeFileSync(at('online.js'), '// Built by build.js from src/online.js and src/games/*.engine.js. Do not edit.\n' + online);
console.log('built parlor.html', out.length, Object.keys(games).join(', '), Object.keys(icons).length + ' icons, ' + Math.round(kb) + ' KB');
