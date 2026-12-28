// Fourfall: rules, the bots' eye for wins and threats, how the levels compare, pay and the daily limit.
const F = require('../src/games/fourfall.engine.js'), assert = require('assert'), eq = assert.deepStrictEqual;
let n = 0, bad = 0; const t = (name, f) => { n++; try { f(); } catch (e) { bad++; console.log('FAILED ' + name + ': ' + e.message.split('\n')[0]); } };
const play = (m, first) => m.reduce((g, c) => { const r = F.drop(g, c); assert(r, 'move ' + c + ' after ' + g.m); return r; }, F.create(first)), from = s => play([...s].map(Number));
const rnd = s => () => { s = Math.imul(s ^ s >>> 13, 1597334677) + 12345 | 0; return (s >>> 0) / 4294967296; };
const NODES = { nodes: 15000 }, best = (g, lv, seed, lim = NODES) => F.think(g, lv, seed, lim).c;
// a position from a picture, top row first: x player 1, o player 2, t to move
const pic = (rows, t) => { const b = F.create(1).b; rows.slice().reverse().forEach((r, y) => [...r].forEach((c, x) => { b[y * 7 + x] = '.xo'.indexOf(c); })); return { b, m: Array(b.filter(Boolean).length).fill(0), t, w: 0, l: [] }; };

t('a disc lands on the stack, turns change', () => { const a = F.create(2), g = F.drop(F.drop(a, 3), 3); eq([g.b[3], g.b[10], g.t, g.m, g.w], [2, 1, 2, [3, 3], 0]); eq(a.m, []); eq(a.b.some(Boolean), false); });
t('win upright', () => { const g = from('0101010'); eq([g.w, g.l], [1, [0, 7, 14, 21]]); });
t('win across', () => { const g = from('0011223'); eq([g.w, g.l], [1, [0, 1, 2, 3]]); });
t('win diagonal, rising', () => { const g = from('01122323363'); eq([g.w, g.l], [1, [0, 8, 16, 24]]); });
t('win diagonal, falling', () => { const g = from('65544343303'); eq([g.w, g.l], [1, [6, 12, 18, 24]]); });
t('player 2 wins too, at the far edge', () => { const g = from('06162606'); eq([g.w, g.l], [2, [6, 13, 20, 27]]); });
t('three are not enough, rows do not wrap', () => { eq(from('00112').w, 0); const g = F.create(1), b = g.b.slice(); [4, 5, 6].forEach(i => { b[i] = 1; }); [0, 1].forEach(i => { b[i] = 2; }); eq(F.drop({ ...g, b }, 0).w, 0); });
t('five in a row all count, two lines at once too', () => { eq(F.drop(pic(['xx.xx..'], 1), 2).l, [0, 1, 2, 3, 4]); eq(F.drop(pic(['......x', '.....x.', '....x..', 'xxx....'], 1), 3).l, [0, 1, 2, 3, 11, 19, 27]); });
t('nothing after the end', () => eq(F.drop(from('0101010'), 5), null));
t('full lane and bad input', () => { const g = from('000000'); eq([F.land(g, 0), F.drop(g, 0)], [-1, null]); for (const c of [-1, 7, 1.5, NaN, null, undefined, '3']) eq(F.drop(g, c), null); assert(F.drop(g, 1)); });
// columns in pairs of rows with swapped colours: 42 discs, no four anywhere
t('a full board without a line is a draw', () => { const g = from('010101101010232323323232454545545454666666'); eq([g.w, g.m.length, g.l], [3, 42, []]); eq(F.drop(g, 0), null); });
t('the slow way finds the same wins', () => { const D = [[1, 0], [0, 1], [1, 1], [1, -1]], at = (b, x, y) => x < 0 || y < 0 || x > 6 || y > 5 ? 0 : b[y * 7 + x], r = rnd(5);
  for (let k = 0; k < 400; k++) { let g = F.create(1 + k % 2); while (!g.w) { const q = F.drop(g, Math.floor(r() * 7)); if (!q) continue; g = q; const hit = new Set(); for (let y = 0; y < 6; y++) for (let x = 0; x < 7; x++) for (const [a, c] of D) { const s = [0, 1, 2, 3].map(i => at(g.b, x + i * a, y + i * c)); if (s[0] && s.every(v => v === s[0])) [0, 1, 2, 3].forEach(i => hit.add((y + i * c) * 7 + x + i * a)); }
    eq(g.l, [...hit].sort((a, b) => a - b)); eq(g.w, hit.size ? 3 - g.t : g.m.length === 42 ? 3 : 0); } } });

// player 1 has three in a line, the gap is the lane after it
const threats = { upright: [['x......', 'x......', 'x..oo..'], 0], across: [['.oo....', 'oxxx...'], 4], rising: [['..xo...', '.xox...', 'xoxo...'], 3], falling: [['..ox...', '..xox..', '..oxox.'], 2] };
for (const [k, [rows, c]] of Object.entries(threats)) t('bots take a win and block a loss: ' + k, () => {
  const mine = pic(rows, 1), his = { ...mine, t: 2 }; eq(F.drop(mine, c).w, 1); eq([0, 1, 2, 3, 4, 5, 6].filter(x => { const q = F.drop(mine, x); return q && q.w; }), [c]); eq([0, 1, 2, 3, 4, 5, 6].filter(x => { const q = F.drop(his, x); return q && q.w; }), []);
  for (const lv of [1, 2]) for (let s = 0; s < 12; s++) { eq(best(mine, lv, s), c); eq(best(his, lv, s), c); }
  let won = 0, held = 0; for (let s = 0; s < 400; s++) { if (best(mine, 0, s) === c) won++; if (best(his, 0, s) === c) held++; }
  const diag = k === 'rising' || k === 'falling'; assert(won > (diag ? 290 : 350), 'easy wins ' + won); assert(held < 392 && held > (diag ? 150 : 290), 'easy blocks ' + held); if (diag) assert(held < 260, 'easy blocks diagonals ' + held); });
t('a win comes before a block', () => { const g = from('010101'); for (const lv of [1, 2]) eq(best(g, lv, 1), 0); });
t('bots never open the winning cell for the other side', () => { // three across for player 1 on the second row, the cell below the gap is free
  const b = F.create(1).b; [[0, 1], [1, 2], [2, 1], [7, 1], [8, 1], [9, 1]].forEach(([i, p]) => { b[i] = p; }); const g = { b, m: [0, 1, 2, 0, 1, 2], t: 2, w: 0, l: [] }; for (const lv of [1, 2]) for (let s = 0; s < 20; s++) assert(best(g, lv, s) !== 3); });
t('same position and seed, same column; a legal one every time', () => { const r = rnd(9); for (let k = 0; k < 60; k++) { let g = F.create(1); const len = r() * 36; for (let i = 0; i < len && !g.w; i++) { const q = F.drop(g, Math.floor(r() * 7)); if (q) g = q; } if (g.w) continue; const s = JSON.stringify(g); for (const lv of [0, 1, 2]) { const c = best(g, lv, k, { nodes: 3000 }); eq(best(g, lv, k, { nodes: 3000 }), c); assert(F.drop(g, c)); } eq(JSON.stringify(g), s); } });
t('Hard solves endings exactly', () => { const memo = new Map(), solve = g => { if (g.w) return g.w === 3 ? 0 : -1; const k = g.b.join(''); if (memo.has(k)) return memo.get(k); let v = -1; for (let c = 0; c < 7; c++) { const q = F.drop(g, c); if (q) v = Math.max(v, -solve(q)); } memo.set(k, v); return v; };
  const r = rnd(21); let k = 0; while (k < 60) { let g = F.create(1 + k % 2); while (!g.w && g.m.length < 30) { const q = F.drop(g, Math.floor(r() * 7)); if (q) g = q; } if (g.w) continue; k++; memo.clear(); const a = F.think(g, 2, k); eq(-solve(F.drop(g, a.c)), solve(g)); } });
t('the caller can stop a search', () => { let k = 0; const a = F.think(from('3333'), 2, 1, { go: () => ++k < 3 }); assert(k === 3 && a.nodes < 7000 && F.drop(from('3333'), a.c)); assert(F.drop(from('3333'), F.think(from('3333'), 2, 1, { go: () => false }).c)); });

const duel = (a, b, games, lim) => { const w = [0, 0, 0, 0]; for (let i = 0; i < games; i++) { let g = F.create(1 + i % 2); while (!g.w) g = F.drop(g, F.think(g, g.t === 1 ? a : b, i * 977 + g.t, lim).c); w[g.w]++; } return w.slice(1); }, said = [];
t('Medium beats Easy', () => { const w = duel(1, 0, 60, NODES); said.push('Medium-Easy ' + w); assert(w[0] >= 48, w.join(' ')); });
t('Hard beats Medium', () => { const w = duel(2, 1, 24, NODES); said.push('Hard-Medium ' + w); assert(w[0] >= 16 && w[1] <= 5, w.join(' ')); });

t('pay grows with the level, nothing for a dropped game', () => { const g = from('0101010'), lost = play([0, 1, 0, 1, 0, 1, 0], 2); eq([0, 1, 2].map(l => F.reward(g, l, 1)), F.WINS); assert(F.WINS[0] < F.WINS[1] && F.WINS[1] < F.WINS[2]); eq(F.reward(from('010101'), 2, 1), 0); eq(F.reward(lost, 2, 1), 0);
  const long = { b: Array(16).fill(1).concat(Array(16).fill(2)), w: 2 }; assert(F.reward(long, 2, 1) > 0 && F.reward(long, 2, 1) < F.WINS[0]); assert(F.reward({ ...long, w: 3 }, 1, 1) < F.WINS[1]); });
t('daily limit: pays the rest, then nothing, and starts again the next day', () => { let d = { d: '', xp: 0 }, sum = 0; for (let i = 0; i < 5; i++) { const p = F.pay(d, '2026-03-01', 180); eq(p.coins, 2 * p.xp); sum += p.xp; d = JSON.parse(JSON.stringify(p.day)); } eq([sum, d, F.left(d, '2026-03-01')], [F.CAP, { d: '2026-03-01', xp: F.CAP }, 0]); eq(F.pay(d, '2026-03-01', 60).xp, 0); eq(F.pay(d, '2026-03-02', 60), { xp: 60, coins: 120, day: { d: '2026-03-02', xp: 60 } }); });
console.log('fourfall rules: ' + (n - bad) + ' of ' + n + ' ok; won, lost, drawn: ' + said.join('; ')); process.exit(bad ? 1 : 0);
