// Tessel rules: placing, clearing, combos, end of game, seeded games, and that every deal can be placed completely.
const T = require('../src/games/tessel.engine.js'), assert = require('assert');
let n = 0, bad = 0; const t = (name, f) => { n++; try { f(); } catch (e) { bad++; console.log('FAILED ' + name + ': ' + e.message.split('\n')[0]); } };
const eq = assert.deepStrictEqual, key = p => p.cells.map(c => c.join('')).join(' ');
const id = s => { const cells = s.split('/').flatMap((r, y) => [...r].flatMap((c, x) => c === '#' ? [x + '' + y] : [])).join(' '), i = T.PIECES.findIndex(p => key(p) === cells); assert(i >= 0, 'no piece ' + s); return i; };
const board = s => s.trim().split(/\s+/).flatMap(r => [...r].map(c => +(c === '#'))), E = Array(64).fill(0);
const game = o => ({ ...T.create(1), ...o }), DOT = id('#'), BAR = id('#####'), I3 = id('###'), O9 = id('###/###/###');
// random boards without full lines, `free` empty cells wanted
const rand = seed => { let r = seed; return () => { let a; [a, r] = T.rnd(r); return a; }; };
const near = (seed, free) => { const f = rand(seed), b = E.map(() => 1 + Math.floor(f() * 7)), p = [0, 1, 2, 3, 4, 5, 6, 7]; for (let i = 7; i > 0; i--) { const k = Math.floor(f() * (i + 1)); [p[i], p[k]] = [p[k], p[i]]; }
  p.forEach((x, y) => { b[y * 8 + x] = 0; }); for (let i = 8; i < free;) { const k = Math.floor(f() * 64); if (b[k]) { b[k] = 0; i++; } } return b; };
// the same question answered slowly, without the engine's bit boards
const clear = b => { const l = T.lines(b); return b.map((v, i) => l.rows.includes(i >> 3) || l.cols.includes(i % 8) ? 0 : v); };
const slow = (b, set) => !set.length || set.some((p, i) => { for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) if (T.fits(b, p, x, y)) { const o = b.slice(); T.PIECES[p].cells.forEach(c => { o[(y + c[1]) * 8 + x + c[0]] = 1; }); if (slow(clear(o), set.filter((_, k) => k !== i))) return true; } return false; });
// plays a found order through play(), so the deal is checked with the real rules
const follow = (b, set) => { const way = T.solve(b, set); if (!way) return false; let g = game({ b, t: set.slice() }); for (const [slot, x, y] of way) { const p = T.play(g, slot, x, y); if (!p) return false; g = p.g; } return true; };

t('pieces are different, tight and inside 5x5', () => { eq(new Set(T.PIECES.map(key)).size, T.PIECES.length); for (const p of T.PIECES) { assert(p.w <= 5 && p.h <= 5 && p.c >= 1 && p.c <= 7); eq([Math.min(...p.cells.map(c => c[0])), Math.min(...p.cells.map(c => c[1])), Math.max(...p.cells.map(c => c[0])) + 1, Math.max(...p.cells.map(c => c[1])) + 1], [0, 0, p.w, p.h]); } });
t('the order of the pieces never changes, saves depend on it', () => eq([T.PIECES.length, DOT, id('##'), I3, id('####'), id('##/##'), BAR, id('###/###'), O9], [37, 0, 1, 3, 9, 11, 28, 34, 36]));
t('placing fills exactly the piece and uses it up', () => { const g = game({ t: [id('##/#.'), DOT, DOT] }), p = T.play(g, 0, 6, 3), c = T.PIECES[g.t[0]].c; eq(p.g.b.flatMap((v, i) => v ? [i, v] : []), [30, c, 31, c, 38, c]); eq(p.cells, [30, 31, 38]); eq(p.g.t, [-1, DOT, DOT]); eq([p.gain, p.g.score, p.g.n, p.lines, p.dealt], [3, 3, 1, 0, false]); eq(g.b, E); });
t('refuses what does not fit', () => { const g = game({ b: E.map((v, i) => i === 9 ? 1 : 0), t: [I3, -1, BAR] }); for (const [s, x, y] of [[0, 0, 1], [0, 6, 0], [0, -1, 0], [0, 0, 8], [0, 0, -1], [1, 0, 0], [2, 4, 0], [3, 0, 0], [-1, 0, 0]]) eq(T.play(g, s, x, y), null); assert(T.play(g, 0, 2, 1)); assert(T.play(g, 2, 3, 7)); eq(T.play({ ...g, over: 1 }, 0, 2, 1), null); eq(T.play({ ...g, paid: 1 }, 0, 2, 1), null); });
t('a full row clears', () => { const b = E.slice(); for (let x = 0; x < 5; x++) b[16 + x] = 2; b[0] = 4; const p = T.play(game({ b, t: [I3, DOT, DOT] }), 0, 5, 2); eq([p.rows, p.cols, p.lines], [[2], [], 1]); eq(p.g.b.flatMap((v, i) => v ? [i] : []), [0]); eq(p.gain, 3 + 10); });
t('a full column clears', () => { const b = E.slice(); for (let y = 1; y < 8; y++) b[y * 8 + 7] = 2; const p = T.play(game({ b, t: [DOT, DOT, DOT] }), 0, 7, 0); eq([p.rows, p.cols], [[], [7]]); eq(p.g.b, E); });
t('row and column clear together and share their corner', () => { const b = E.slice(); for (let i = 0; i < 8; i++) { if (i !== 3) b[3 * 8 + i] = 1; if (i !== 3) b[i * 8 + 3] = 1; } b[0] = 5; const g = game({ b, t: [DOT, DOT, DOT] }); eq(T.preview(b, DOT, 3, 3), { rows: [3], cols: [3], n: 2 }); const p = T.play(g, 0, 3, 3); eq([p.rows, p.cols, p.lines, p.gain], [[3], [3], 2, 1 + 30]); eq(p.g.b.flatMap((v, i) => v ? [i] : []), [0]); });
t('3 rows and 3 columns at once', () => { const b = E.map((_, i) => { const x = i % 8, y = i >> 3; return (x < 3 || y < 3) && !(x < 3 && y < 3) ? 1 : 0; }), p = T.play(game({ b, t: [O9, DOT, DOT] }), 0, 0, 0); eq(p.lines, 6); eq(p.g.b, E); eq(p.gain, 9 + 210); });
t('preview is empty off a clear and null where nothing fits', () => { eq(T.preview(E, DOT, 0, 0), { rows: [], cols: [], n: 0 }); eq(T.preview(E, BAR, 5, 0), null); });
t('several lines pay more than one by one', () => { eq([0, 1, 2, 3, 4].map(k => T.points(0, k, 1)), [0, 10, 30, 60, 100]); eq(T.points(4, 2, 3), 4 + 90); eq(T.points(4, 0, 5), 4); eq(T.points(0, 1, 99), 10 * T.CAP); });
t('combo grows with each clear and ends after three pieces without one', () => {
  const row = (g, y) => { const b = g.b.slice(); for (let x = 0; x < 7; x++) b[y * 8 + x] = 1; return { ...g, b, t: [DOT, DOT, DOT] }; }, miss = (g, x) => T.play({ ...g, t: [DOT, DOT, DOT] }, 0, x, 7).g;
  let g = game({}), p = T.play(row(g, 0), 0, 7, 0); eq([p.g.cb, p.gain], [1, 11]); p = T.play(row(p.g, 0), 0, 7, 0); eq([p.g.cb, p.gain], [2, 21]);
  g = miss(miss(p.g, 0), 1); eq([g.cb, g.cold], [2, 2]); p = T.play(row(g, 0), 0, 7, 0); eq([p.g.cb, p.g.cold, p.gain], [3, 0, 31]);
  g = miss(miss(miss(p.g, 2), 3), 4); eq([g.cb, g.top], [0, 3]); eq(T.play(row(g, 0), 0, 7, 0).g.cb, 1); });
const TIGHT = board('.####### #.###### ##.##### ###.#### ####.### #####.## ######.# #######.');
t('game over only when no piece that is left fits', () => {
  const b = board('######.. ######## ######## ######## ######## ######## ######## ########'.replace(/#{8}/g, '#######.')); // free: one column and one more cell
  eq([T.canPlace(b, DOT), T.canPlace(b, BAR), T.canPlace(b, id('#/#/#/#/#')), T.canPlace(b, id('##/#.')), T.canPlace(b, id('##/.#')), T.canPlace(b, -1)], [true, false, true, false, true, false]);
  const free = E.map((_, i) => (i >> 3) % 2 === i % 2 ? 0 : 1); // chessboard: only single squares fit
  eq(T.play(game({ b: free, t: [DOT, I3, O9] }), 0, 0, 0).g.over, 1); eq(T.play(game({ b: free, t: [DOT, DOT, O9] }), 0, 0, 0).g.over, 0);
  const p = T.play(game({ b: TIGHT, t: [DOT, I3, -1] }), 0, 0, 0); eq([p.lines, p.g.over], [2, 0]); // the clear makes room
});
t('a used up tray is dealt again, and that deal never ends the game', () => { for (let s = 0; s < 200; s++) { const p = T.play(game({ b: near(s, 12), r: s, t: [-1, DOT, -1] }), 1, near(s, 12).indexOf(0) % 8, near(s, 12).indexOf(0) >> 3); eq([p.dealt, p.g.over], [true, 0]); assert(p.g.t.every(v => v >= 0)); } });
t('solve agrees with a plain search, clears in between count', () => { let yes = 0, f = rand(5); for (let i = 0; i < 400; i++) { const b = near(i, 8 + i % 9), set = [0, 1, 2].map(() => Math.floor(f() * (i % 3 ? 16 : 37))), s = slow(b, set); if (s) yes++; eq(!!T.solve(b, set), s); if (s) assert(follow(b, set)); } assert(yes > 40 && yes < 360, yes + ' of 400 solvable');
  eq(!!T.solve(TIGHT, [O9, DOT, DOT]), slow(TIGHT, [O9, DOT, DOT])); assert(T.solve(TIGHT, [I3, DOT, id('#/#/#')]), 'only works after a clear'); });
t('every deal can be placed completely', () => { for (const free of [8, 9, 10, 12, 16, 24, 40]) for (let s = 0; s < 150; s++) { const b = near(s * 31 + free, free), d = T.deal(b, s); eq(d.t.length, 3); assert(follow(b, d.t), free + ' free, seed ' + s); } });
t('also when only one kind of set works: found by the full search', () => { // on a chessboard with single gaps and no line close to full nothing but three single squares fits
  const b = E.map((_, i) => (i >> 3) % 2 === i % 2 ? 0 : 1); for (let s = 0; s < 60; s++) eq(T.deal(b, s).t, [DOT, DOT, DOT]); });
t('a board without any solution still deals three pieces', () => { const d = T.deal(E.map(() => 1), 3); eq(d.t.length, 3); eq(d.t.some(p => T.canPlace(E.map(() => 1), p)), false); });
t('same state, same pieces', () => { const b = near(4, 20); eq(T.deal(b, 9), T.deal(b, 9)); assert(new Set([1, 2, 3, 4, 5, 6].map(s => T.deal(b, s).t.join())).size > 3); });
const run = seed => { let g = T.create(seed), f = rand(seed + 1), log = []; while (!g.over && log.length < 400) { const o = []; g.t.forEach((p, s) => { if (p >= 0) for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { const l = T.preview(g.b, p, x, y); if (l) o.push([s, x, y, l.n * 9 + f() + (x === 0 || y === 0 || g.b[y * 8 + x - 1] ? 1 : 0)]); } }); assert(o.length, 'stuck but not over'); o.sort((a, b) => b[3] - a[3]); const p = T.play(g, ...o[0]); g = p.g; log.push(g.b.join('') + g.t + g.score); eq(T.lines(g.b).n, 0); if (p.dealt) assert(T.solve(g.b, g.t), 'unfair deal'); } return { g, log }; };
t('same seed, same game', () => { eq(run(42).log, run(42).log); assert(run(42).log.join() !== run(43).log.join()); });
t('150 full games end only when nothing fits, every deal fair', () => { let over = 0; for (let s = 0; s < 150; s++) { const { g } = run(s); if (!g.over) continue; over++; eq(g.t.some(p => T.canPlace(g.b, p)), false); g.t.forEach((p, k) => { if (p >= 0) for (let i = 0; i < 64; i++) eq(T.play({ ...g, over: 0 }, k, i % 8, i >> 3), null); }); } assert(over > 100, over + ' ended'); });
t('no kind of piece is missing or everywhere', () => { const c = T.PIECES.map(() => 0); let r = 1; for (let i = 0; i < 4000; i++) { const d = T.deal(E, r); r = d.r; d.t.forEach(p => c[p]++); } assert(Math.min(...c) > 60 && Math.max(...c) < 1500, c.join()); });
t('dealing stays fast on nearly full boards', () => { let worst = 0, all = 0, k = 0; const boards = []; for (const free of [8, 9, 10, 11, 12, 14, 18, 22, 28, 36]) for (let s = 0; s < 40; s++) boards.push(near(s * 7 + free, free)); boards.push(TIGHT, E.map((_, i) => (i >> 3) % 2 === i % 2 ? 0 : 1)); T.deal(TIGHT, 1);
  for (const b of boards) for (let s = 0; s < 5; s++) { const a = performance.now(); T.deal(b, s); const d = performance.now() - a; worst = Math.max(worst, d); all += d; k++; } console.log('tessel deals: ' + (all / k).toFixed(2) + ' ms on average, ' + worst.toFixed(1) + ' ms at most'); assert(all / k < 8 && worst < 250, (all / k).toFixed(2) + ' ms, worst ' + worst.toFixed(1)); });
t('rewards', () => { const g = (ln, score, over) => ({ ln, score, over }); eq(T.reward(g(4, 300, 1)).xp, 0); eq(T.reward(g(24, 1300, 0)).xp, 0); assert(T.reward(g(25, 1300, 0)).xp > 0); const r = T.reward(g(80, 4800, 1)); eq(r, { xp: 392, coins: 784 }); });
console.log('tessel rules: ' + (n - bad) + ' of ' + n + ' ok'); process.exit(bad ? 1 : 0);
