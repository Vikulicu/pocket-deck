// Builds Glyph's guess lists: node tools/make-words.js <folder with the downloaded sources, see src/words/README.md>
// The answer lists (src/words/*.answers.txt) are picked by hand. This script only checks them: five letters, no doubles, and every answer can be guessed.
const fs = require('fs'), path = require('path'), src = process.argv[2], out = path.join(__dirname, '../src/words/');
if (!src) { console.error('usage: node tools/make-words.js <sources>'); process.exit(1); }
const lines = f => fs.readFileSync(path.join(src, f), 'utf8').split(/\r?\n/);
const norm = s => s.normalize('NFC').replace(/ş/g, 'ș').replace(/ţ/g, 'ț'), plain = s => s.replace(/[ăâ]/g, 'a').replace(/î/g, 'i').replace(/ș/g, 's').replace(/ț/g, 't');
// every form a Hunspell dictionary knows: each word with its endings and prefixes
function forms(name) {
  const rules = {}, cross = {}, all = new Set();
  for (const l of lines(name + '.aff')) { const p = norm(l).trim().split(/\s+/); if (p[0] !== 'SFX' && p[0] !== 'PFX') continue; if (p.length === 4 && /^[YN]$/.test(p[2]) && /^\d+$/.test(p[3])) { cross[p[0] + p[1]] = p[2] === 'Y'; continue; }
    const cut = p[2] === '0' ? '' : p[2], add = p[3].split('/')[0], cond = p[4] || '.'; (rules[p[1]] = rules[p[1]] || []).push({ pre: p[0] === 'PFX', cut, add: add === '0' ? '' : add, re: new RegExp(p[0] === 'PFX' ? '^' + cond : cond + '$'), x: cross[p[0] + p[1]] }); }
  const fits = (w, r) => r.re.test(w) && (r.pre ? w.startsWith(r.cut) : w.endsWith(r.cut)), use = (w, r) => r.pre ? r.add + w.slice(r.cut.length) : w.slice(0, w.length - r.cut.length) + r.add;
  for (const l of lines(name + '.dic').slice(1)) { const [w, f = ''] = norm(l.trim()).split('/'); if (!w || w !== w.toLowerCase()) continue; all.add(w);
    const rs = [...new Set(f.split(/\s/)[0])].flatMap(c => rules[c] || []); for (const r of rs) if (fits(w, r)) { const v = use(w, r); all.add(v); if (!r.pre && r.x) for (const q of rs) if (q.pre && q.x && fits(v, q)) all.add(use(v, q)); } }
  return all;
}
// slurs are not accepted as guesses either
const NO = { en: 'chink chinks coon coons dago dagos darky dyke dykes fagot fags faggy gook gooks gyppo honky kafir kikes kraut negro nigga nigra paddy pakis pikey sheeny spics spick squaw tranny wogs abos lezzy lesbo dikey goyim retard spazz wops yids jewed'.split(' '), ro: 'tigan jidan jidov bozgo'.split(' ') };
const enable = new Set(lines('enable1.txt')), sets = { en: new Set([...enable, ...forms('en_US')]), ro: new Set([...forms('ro_RO')].map(plain)) };
for (const g of ['en', 'ro']) {
  const list = [...sets[g]].filter(w => /^[a-z]{5}$/.test(w) && !NO[g].includes(w)).sort(), has = new Set(list), ans = fs.readFileSync(out + g + '.answers.txt', 'utf8').trim().split(/\s+/);
  const bad = ans.filter((w, i) => [...w].length !== 5 || !/^[a-zăâîșț]+$/.test(w) || !has.has(plain(w)) || ans.indexOf(w) !== i); if (bad.length) { console.error(g, 'answers to fix:', bad.join(' ')); process.exitCode = 1; }
  fs.writeFileSync(out + g + '.guesses.txt', list.join('\n') + '\n'); console.log(g, ans.length, 'answers,', list.length, 'guesses');
}
