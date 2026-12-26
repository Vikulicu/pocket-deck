// Bundles src/ into the single file parlor.html. Run: node build.js
const fs = require('fs'), path = require('path');
const at = p => path.join(__dirname, p), read = p => fs.readFileSync(at(p), 'utf8').replace(/\r\n/g, '\n');
const games = {};
for (const f of fs.readdirSync(at('src/games')).sort()) if (f.endsWith('.html')) games[f.slice(0, -5)] = read('src/games/' + f);
// "</" must be escaped so a game's </script> can't close the shell's script tag
const json = JSON.stringify(games).replace(/<\//g, '<\\/').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
const out = read('src/shell.html').replace('/*__AVS__*/', () => read('src/avatars.js')).replace('/*__GAMES__*/', () => json);
fs.writeFileSync(at('parlor.html'), out);
console.log('built parlor.html', out.length, Object.keys(games).join(', '));
