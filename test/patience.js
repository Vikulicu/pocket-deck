// Patience rules: the deal, every legal and illegal kind of move, undo, winning, hints, paying, the solver.
const P = require('../src/games/patience.engine.js'), assert = require('assert'), eq = assert.deepStrictEqual;
let n = 0, bad = 0; const t = (name, f) => { n++; try { f(); } catch (e) { bad++; console.log('FAILED ' + name + ': ' + e.message.split('\n')[0]); } };
// cards by name: 'Kh' is the king of hearts, 'Tc' the ten of clubs
const c = x => 'shdc'.indexOf(x[1]) * 13 + 'A23456789TJQK'.indexOf(x[0]), cs = x => x ? x.split(' ').map(c) : [];
// a table written down: columns as 'face down | face up'
const tab = o => ({ draw: o.draw || 1, stock: cs(o.stock), waste: cs(o.waste), f: o.f || [0, 0, 0, 0], t: Array.from({ length: 7 }, (_, i) => { const [d, u] = (o.t && o.t[i] || '|').split('|').map(x => x.trim()); return { d: cs(d), u: cs(u) }; }) });
const all = s => s.stock.concat(s.waste, ...s.t.map(x => x.d.concat(x.u)), ...s.f.map((k, i) => Array.from({ length: k }, (_, r) => i * 13 + r))).sort((a, b) => a - b), FULL = Array.from({ length: 52 }, (_, i) => i), M = P.M;
const yes = (s, m) => { const k = JSON.stringify(s), r = P.play(s, m); assert(r, 'should be legal'); eq(JSON.stringify(s), k); return r; }, no = (s, m) => { const k = P.copy(s); eq(P.play(s, m), null); eq(P.step(k, m), false); eq(k, s); };

t('deal: 52 cards, columns of 1 to 7, the same for the same seed', () => {
  for (let i = 0; i < 200; i++) { const s = P.deal(i, i % 2 ? 3 : 1); eq(all(s), FULL); s.t.forEach((x, k) => { eq(x.d.length, k); eq(x.u.length, 1); }); eq(s.stock.length, 24); eq(s, P.deal(i, i % 2 ? 3 : 1)); }
  assert.notDeepStrictEqual(P.deal(1, 1), P.deal(2, 1)); eq(P.deal(5, 1).t, P.deal(5, 3).t);
});
t('move numbers read back and fit one character each', () => {
  const seen = new Set(); const want = [[M.draw, 's', undefined, 'w', undefined], [M.wf, 'w', undefined, 'f', undefined]];
  for (let a = 0; a < 7; a++) { want.push([M.wt(a), 'w', undefined, 't', a], [M.tf(a), 't', a, 'f', undefined]); for (let q = 0; q < 4; q++) want.push([M.ft(q, a), 'f', q, 't', a]); for (let b = 0; b < 7; b++) if (a !== b) want.push([M.tt(a, b), 't', a, 't', b]); }
  for (const [m, from, a, to, b] of want) { const r = P.read(m); eq([r.from, r.a, r.to, r.b], [from, a, to, b]); eq(P.chr(m).length, 1); eq(P.num(P.chr(m), 0), m); seen.add(m); } eq(seen.size, 86);
});
t('drawing: one, three, the last few, turning the waste over, nothing left', () => {
  let s = yes(tab({ stock: 'As 2s 3s' }), 0); eq([s.stock, s.waste], [cs('As 2s'), cs('3s')]);
  s = tab({ draw: 3, stock: 'As 2s 3s 4s 5s' }); s = yes(s, 0); eq([s.stock, s.waste], [cs('As 2s'), cs('5s 4s 3s')]); s = yes(s, 0); eq([s.stock, s.waste], [[], cs('5s 4s 3s 2s As')]);
  s = yes(s, 0); eq([s.stock, s.waste], [cs('As 2s 3s 4s 5s'), []]); no(tab({}), 0);
});
t('waste to foundation', () => { let s = yes(tab({ waste: '9d Ah' }), 1); eq([s.waste, s.f], [cs('9d'), [0, 1, 0, 0]]); s = yes(tab({ waste: '3h', f: [0, 2, 0, 0] }), 1); eq(s.f, [0, 3, 0, 0]); no(tab({ waste: '4h', f: [0, 2, 0, 0] }), 1); no(tab({ waste: '3d', f: [0, 2, 0, 0] }), 1); no(tab({}), 1); });
t('waste to column', () => {
  const s = yes(tab({ waste: 'As 6h', t: ['|7s'] }), M.wt(0)); eq([s.waste, s.t[0].u], [cs('As'), cs('7s 6h')]); eq(yes(tab({ waste: 'Kd' }), M.wt(4)).t[4].u, cs('Kd'));
  no(tab({ waste: '6c', t: ['|7s'] }), M.wt(0)); no(tab({ waste: '6h', t: ['|7d'] }), M.wt(0)); no(tab({ waste: '8h', t: ['|7s'] }), M.wt(0)); no(tab({ waste: '5h', t: ['|7s'] }), M.wt(0)); no(tab({ waste: 'Qd' }), M.wt(4)); no(tab({ t: ['|7s'] }), M.wt(0));
});
t('column to foundation turns the next card up', () => { const s = yes(tab({ t: ['', '9c 4d | Ac'] }), M.tf(1)); eq([s.f, s.t[1]], [[0, 0, 0, 1], { d: cs('9c'), u: cs('4d') }]); no(tab({ t: ['|2c'] }), M.tf(0)); no(tab({}), M.tf(0)); no(tab({ t: ['|3s'], f: [1, 2, 2, 2] }), M.tf(0)); });
t('foundation to column', () => { const s = yes(tab({ f: [0, 5, 0, 0], t: ['|6c'] }), M.ft(1, 0)); eq([s.f, s.t[0].u], [[0, 4, 0, 0], cs('6c 5h')]); no(tab({ f: [0, 5, 0, 0], t: ['|6d'] }), M.ft(1, 0)); no(tab({ f: [0, 5, 0, 0] }), M.ft(1, 3)); no(tab({ t: ['|6c'] }), M.ft(1, 0)); eq(yes(tab({ f: [13, 0, 0, 0] }), M.ft(0, 3)).t[3].u, cs('Ks')); });
t('column to column: single cards, whole runs, parts of runs, kings', () => {
  let s = yes(tab({ t: ['2c | 6h', '|7s'] }), M.tt(0, 1)); eq([s.t[0], s.t[1].u], [{ d: [], u: cs('2c') }, cs('7s 6h')]);
  s = yes(tab({ t: ['2c | 9h 8s 7d', '|Tc'] }), M.tt(0, 1)); eq([s.t[0].u, s.t[1].u], [cs('2c'), cs('Tc 9h 8s 7d')]);
  s = yes(tab({ t: ['2c | 9h 8s 7d', '|9d'] }), M.tt(0, 1)); eq([s.t[0], s.t[1].u], [{ d: cs('2c'), u: cs('9h') }, cs('9d 8s 7d')]);
  s = yes(tab({ t: ['2c | Kh Qs', ''] }), M.tt(0, 1)); eq([s.t[0].u, s.t[1].u], [cs('2c'), cs('Kh Qs')]);
  no(tab({ t: ['2c | Qs', ''] }), M.tt(0, 1)); no(tab({ t: ['|6h', '|7d'] }), M.tt(0, 1)); no(tab({ t: ['|7s', '|7d'] }), M.tt(0, 1)); no(tab({ t: ['|6h', '6s | 8s'] }), M.tt(0, 1)); no(tab({ t: ['', '|7s'] }), M.tt(0, 1));
  no(tab({ t: ['6h | 2c', '|7s'] }), M.tt(0, 1)); // a face down card stays where it is
});
t('nonsense is refused', () => { const s = P.deal(3, 1); for (const m of [-1, 86, 999, 1.5, NaN, undefined]) no(s, m); });
t('every offered move keeps all 52 cards and every column in order', () => {
  for (let g = 0; g < 60; g++) { const r = P.rng(g); let s = P.deal(g, g % 2 ? 3 : 1); for (let i = 0; i < 120; i++) { const l = P.legal(s); if (!l.length) break; s = P.play(s, l[Math.floor(r() * l.length)]); eq(all(s), FULL); for (const x of s.t) { assert(!x.d.length || x.u.length); x.u.forEach((k, j) => { if (j) assert(P.red(k) !== P.red(x.u[j - 1]) && P.rank(k) === P.rank(x.u[j - 1]) - 1); }); } } }
});
t('undo gives back the exact table, all the way to the deal', () => {
  for (let k = 0; k < 40; k++) { const r = P.rng(k); let g = P.create(k, k % 2 ? 3 : 1, 0), s = P.table(g); const was = [s];
    for (let i = 0; i < 80; i++) { const l = P.legal(s), x = P.move(g, s, l[Math.floor(r() * l.length)]); if (!x || x.g.over) break; g = x.g; s = x.s; was.push(s); eq(P.table(g), s); }
    for (let i = was.length - 2; i >= 0; i--) { const u = P.undo(g); g = u.g; eq(u.s, was[i]); } eq(g.log, ''); eq(g.on, 1); eq(P.undo(g), null); }
  let g = P.create(4, 1, 0), s = P.table(g); for (let i = 0; i < 5; i++) ({ g, s } = P.move(g, s, 0)); eq(P.undo(g, 1e9).s, P.deal(4, 1)); eq(P.undo(g, 2).g.log.length, 3);
});
t('a broken log is noticed', () => { eq(P.table({ ...P.create(1, 1, 0), log: '~~~~' }), null); });
t('winning: only with all 52 up, then nothing moves and nothing is undone', () => {
  const s = tab({ f: [13, 13, 13, 12], t: ['|Kc'] }); eq(P.won(s), false); const x = P.move({ ...P.create(1, 1, 0), log: 'x', t: 60000 }, s, M.tf(0)); eq([x.g.over, P.won(x.s)], [1, true]); eq(P.undo(x.g), null); eq(P.move(x.g, x.s, M.ft(0, 1)), null);
  assert(P.reward(x.g).xp > 0); eq(P.move({ ...P.create(1, 1, 0) }, tab({ f: [13, 13, 12, 12], t: ['|Kc', '|Kd'] }), M.tf(0)).g.over, 0);
});
t('best place for a tapped card', () => {
  eq(P.best(tab({ t: ['|As'] }), 't', 0, 0), M.tf(0)); eq(P.best(tab({ t: ['|6h', '2c 3c | 7s', '|7c'] }), 't', 0, 0), M.tt(0, 2)); eq(P.best(tab({ t: ['3s | 9h 8s', '|Tc'] }), 't', 0, 0), M.tt(0, 1));
  eq(P.best(tab({ t: ['|Kh'] }), 't', 0, 0), null); eq(P.best(tab({ t: ['2s | Kh'] }), 't', 0, 0), M.tt(0, 1)); eq(P.best(tab({ waste: '2s', t: ['|3h'], f: [1, 0, 0, 0] }), 'w'), 1); eq(P.best(tab({ waste: '2s', t: ['|3h'] }), 'w'), M.wt(0)); eq(P.best(tab({ f: [0, 5, 0, 0], t: ['|6c'] }), 'f', 1), M.ft(1, 0)); eq(P.best(tab({}), 'w'), null); eq(P.best(tab({}), 'f', 0), null);
});
t('finish: offered once all is face up, and it wins', () => {
  eq(P.finish(tab({ f: [13, 13, 13, 11], t: ['Kc | Qc'] })), null); eq(P.finish(tab({ f: [13, 13, 13, 13] })), null);
  for (const draw of [1, 3]) { let s = tab({ draw, f: [11, 11, 11, 11], t: ['|Ks Qh', '|Kh Qs'], stock: 'Kd Qc', waste: 'Kc Qd' }); const l = P.finish(s); if (draw === 1) assert(l); if (l) { for (const m of l) s = yes(s, m); assert(P.won(s)); } }
});
t('stuck is said only when no card can go anywhere useful', () => { eq(P.stuck(tab({ t: ['|5h', '|5d'] })), true); eq(P.stuck(tab({ t: ['|5h', '|6s'], stock: '2c' })), false); eq(P.stuck(tab({ stock: '9c 4h', t: ['|5s'] })), false); eq(P.stuck(P.deal(1, 1)), false); eq(P.suggest(tab({ stock: '9c 4h', t: ['|5s'] })), 0); });
t('hints: one covers the draws up to its card, and following it is free', () => {
  let g = P.create(8, 1, 0), s = P.table(g); eq(P.hinted(g), -1); const l = [0, 0, ...P.legal(P.play(P.play(s, 0), 0)).filter(m => m), 0]; g = P.hint(g, l); eq([g.hints, P.hinted(g), g.hs.length], [1, 0, 3]);
  ({ g, s } = P.move(g, s, 0)); eq(P.hinted(g), 0); ({ g, s } = P.move(g, s, 0)); eq(P.hinted(g), l[2]); const u = P.undo(g); eq(P.hinted(u.g), 0); ({ g, s } = P.move(g, s, l[2])); eq(P.hinted(g), -1);
  let h = P.hint(P.create(8, 1, 0), [l[2] === 1 ? 2 : l[2]]); const o = P.legal(P.deal(8, 1)).find(m => m !== P.hinted(h)); eq(P.hinted(P.move(h, P.deal(8, 1), o).g), -1);
});
t('pay: only for a win, more for draw 3 and speed, a quarter less per hint', () => {
  const g = (o = {}) => P.reward({ ...P.create(1, 1, 0), over: 1, t: 600000, ...o }); eq(g({ over: 0 }), { xp: 0, coins: 0 }); eq(g(), { xp: 200, coins: 400 }); eq(g({ draw: 3 }).xp, 320); eq(g({ t: 0 }).xp, 300); eq(g({ t: 9e9 }).xp, 200); eq([1, 2, 3, 4, 9].map(h => g({ hints: h }).xp), [150, 100, 50, 50, 50]);
});
for (const draw of [1, 3]) t('solver, draw ' + draw + ': its moves are legal and win', () => {
  let won = 0; for (let i = 0; i < 150; i++) { let s = P.deal(i, draw); const r = P.solve(s, 3000); if (!r.win) continue; won++; for (const m of r.win) { s = P.play(s, m); assert(s); } assert(P.won(s)); } assert(won > 60, 'only ' + won);
  // from the middle of a game, with cards already in the waste
  for (let i = 0; i < 40; i++) { const r = P.winnable(1000 + i * 50, draw, undefined, 1, 2000); let s = P.deal(r.seed, draw); for (const m of r.win.slice(0, r.win.length / 2)) s = P.play(s, m); const q = P.route(s); if (!q.win) continue; for (const m of q.win) s = P.play(s, m); assert(P.won(s)); }
});
t('a deal called winnable is won move by move in the engine', () => { for (const draw of [1, 3]) for (let i = 0; i < 40; i++) { const r = P.winnable(i * 999, draw); let g = P.create(r.seed, draw, 1), s = P.table(g); for (const m of r.win) ({ g, s } = P.move(g, s, m)); eq(g.over, 1); eq(P.won(P.table(g)), true); } });
t('the solver knows a lost table, and stops when told', () => { eq(P.solve(tab({ t: ['Ah As Ad Ac | 5h', '|5d', '|5s', '|5c', '|7h', '|7d', '|9h'] })), { win: null, open: false, nodes: 1 }); eq(P.winnable(1, 1, () => false, 1, 0), null); });
console.log(bad ? bad + ' of ' + n + ' patience tests failed' : n + ' patience tests passed'); process.exit(bad ? 1 : 0);
