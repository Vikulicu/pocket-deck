// Sweep rules: mine counts, first tap, opening areas, flags, numbers, win and loss, boards without guessing.
const W = require('../src/games/sweep.engine.js'), assert = require('assert'), eq = assert.deepStrictEqual;
let n = 0, bad = 0; const t = (name, f) => { n++; try { f(); } catch (e) { bad++; console.log('FAILED ' + name + ': ' + e.message.split('\n')[0]); } };
// a small board from a picture, * is a mine
const pic = rows => { const h = rows.length, w = rows[0].length, m = []; rows.join('').split('').forEach((c, i) => { if (c === '*') m.push(i); }); return { ...W.create(0, 1), w, h, n: m.length, m, s: Array(w * h).fill(0) }; };
const count = (g, x) => g.s.filter(s => s === x).length;
// neighbours the slow way
const near = (g, i) => { const o = []; for (let j = 0; j < g.w * g.h; j++) if (j !== i && Math.abs(j % g.w - i % g.w) < 2 && Math.abs((j / g.w | 0) - (i / g.w | 0)) < 2) o.push(j); return o; };
for (const lv of [0, 1, 2]) t(W.LEVELS[lv].name + ': mines, numbers, first tap', () => {
  for (let s = 0; s < 150; s++) {
    const g0 = W.create(lv, s), first = [0, g0.w - 1, g0.w * g0.h - 1, (s * 37) % (g0.w * g0.h)][s % 4], g = W.lay(g0, first), v = W.numbers(g.w, g.h, g.m);
    eq(new Set(g.m).size, [10, 40, 99][lv]); assert(g.m.every(i => i >= 0 && i < g.w * g.h)); eq(v[first], 0);
    if (s < 20) v.forEach((x, i) => eq(x, g.m.includes(i) ? -1 : near(g, i).filter(j => g.m.includes(j)).length));
    const o = W.open(g, first); eq(o.g.over === 2, false); assert(count(o.g, 1) >= 4);
  } });
t('sizes', () => eq(W.LEVELS.map(l => [l.w * l.h, l.n]), [[81, 10], [256, 40], [480, 99]]));
t('same seed, same board', () => { const m = (s, f) => W.lay(W.create(1, s, f), 50).m; eq(m(5), m(5)); eq(m(5, 1), m(5, 1)); assert.notDeepStrictEqual(m(5), m(6)); });
const P = pic(['....', '....', '..*.', '....', '*...']);
t('opening spreads from zeros up to the numbers', () => { const r = W.open(P, 0); eq(r.g.s.join(''), '1111' + '1111' + '1100' + '1100' + '0000'); eq(r.g.over, 0); eq(r.cells[0], 0); eq(new Set(r.cells).size, r.cells.length); });
t('a number opens alone', () => { const r = W.open(P, 5); eq(r.cells, [5]); });
t('flags stay shut and block a tap', () => { const f = W.flag(P, 1).g; eq(W.open(f, 1), null); eq(W.open(f, 0).g.s[1], 2); eq(W.flag(f, 1).g.s[1], 0); eq(W.left(f), 1); eq(W.flag(W.open(P, 5).g, 5), null); });
t('tapping a number needs the right count of flags', () => { let g = W.open(P, 5).g; eq(W.chord(g, 5), null); g = W.flag(g, 10).g; const r = W.chord(g, 5); eq(r.g.over, 0); assert(near(g, 5).every(j => r.g.s[j] === (j === 10 ? 2 : 1))); eq(W.chord(W.flag(g, 9).g, 5), null); eq(W.chord(g, 0), null); });
t('a wrong flag loses on a number tap', () => { let g = W.open(P, 5).g; g = W.flag(g, 9).g; const r = W.chord(g, 5); eq([r.g.over, r.g.hit], [2, 10]); });
t('a mine loses and ends the game', () => { const r = W.open(P, 10); eq([r.g.over, r.g.hit], [2, 10]); eq(W.open(r.g, 0), null); eq(W.flag(r.g, 0), null); eq(W.chord(r.g, 0), null); });
t('win only when every safe cell is open', () => { let g = W.open(P, 0).g; for (let i = 0; i < 20; i++) if (!P.m.includes(i)) { eq(g.over, count(g, 1) === 18 ? 1 : 0); const r = W.open(g, i); if (r) g = r.g; } eq(g.over, 1); eq(g.s[10], 2); eq(W.left(g), 0); eq(g.hit, -1); });
t('flags alone never win', () => { let g = P; for (const i of P.m) g = W.flag(g, i).g; eq(g.over, 0); });
t('fewest taps', () => { eq(W.effort(P).all, 3); eq(W.effort(W.open(P, 0).g).done, 1); });
t('solver: 1-2-1 is solved, a corner coin flip is not', () => { const flip = pic(['.....', '.....', '..111'.replace(/1/g, '.'), '...*.', '.....']); assert(W.solve(5, 5, flip.m, 0).done);
  const c = pic(['*....', '.....', '.....']), two = pic(['.....*', '......', '....**'.replace('**', '..')]); assert(W.solve(5, 3, c.m, 4).done); assert(W.solve(6, 3, two.m, 0).done);
  const coin = pic(['....*.', '....**'.replace('**', '**'), '......']); coin.m = [4, 11]; const o = W.solve(6, 2, [4, 11], 0); eq(o.done, false); });
const ms = [];
for (const lv of [0, 1, 2]) t(W.LEVELS[lv].name + ': boards without guessing', () => { const all = []; for (let s = 0; s < 40; s++) { const g0 = W.create(lv, s * 7 + 1, 1), first = (s * 101) % (g0.w * g0.h), t0 = performance.now(), g = W.lay(g0, first); all.push(performance.now() - t0);
  eq(g.fair, 1); eq(new Set(g.m).size, g.n); eq(W.numbers(g.w, g.h, g.m)[first], 0); assert(W.solve(g.w, g.h, g.m, first).done); } all.sort((a, b) => a - b); ms.push(W.LEVELS[lv].name + ' ' + all[20].toFixed(0) + '/' + all[39].toFixed(0)); });
// the solver only ever sees open numbers: whatever it opens or marks must be true
t('solver never guesses', () => { for (let s = 0; s < 200; s++) { const g = W.lay(W.create(s % 3, s), 60), r = W.solve(g.w, g.h, g.m, 60); r.k.forEach((x, i) => { if (x) eq(x === 2, g.m.includes(i)); }); } });
t('out of time: a normal board, marked as such', () => { let g, c = 0; for (let s = 0; s < 50; s++) { g = W.lay(W.create(2, s, 1), 200, () => false); if (!g.fair) c++; eq(new Set(g.m).size, 99); eq(W.numbers(30, 16, g.m)[200], 0); } assert(c > 25); });
t('rewards', () => { const end = (lv, over, sec, part = 1) => { const g = W.lay(W.create(lv, 3), 40); let k = 0; const s = g.s.map((_, i) => g.m.includes(i) ? 0 : k++ < part * (g.w * g.h - g.n) ? 1 : 0); return W.reward({ ...g, s, over, t: sec * 1000 }).xp; };
  eq(end(1, 0, 100), 0); eq(end(2, 2, 100, .2), 0); assert(end(2, 2, 100, .8) > 0); assert(end(2, 1, 900) > 3 * end(2, 2, 900, .9)); assert(end(1, 1, 60) > end(1, 1, 500)); assert(end(2, 1, 900) > end(1, 1, 900) && end(1, 1, 900) > end(0, 1, 900)); });
console.log('sweep rules: ' + (n - bad) + ' of ' + n + ' ok; no-guess boards in ms, middle/slowest of 40: ' + ms.join(', ')); process.exit(bad ? 1 : 0);
