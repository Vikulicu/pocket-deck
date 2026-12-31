// Tali's rules, bots and pay. The page and online play are tested in smoke.js and online.js.
const T = require('../src/games/tali.engine.js'), assert = require('assert'), eq = assert.deepStrictEqual, { Worker, isMainThread, workerData, parentPort } = require('worker_threads');
let n = 0, bad = 0; const said = [], t = (name, f) => { n++; try { f(); } catch (e) { bad++; console.log('FAILED ' + name + ': ' + e.message.split('\n').slice(0, 6).join(' ')); } };
const at = (mine, theirs, d, more) => ({ ...T.create(1, d), b: [mine, theirs], ...more });

t('every column: all 259 ways to fill it', () => {
  const by = a => { const c = {}; a.forEach(v => { c[v] = (c[v] || 0) + 1; }); return Object.entries(c).reduce((s, [v, k]) => s + v * k * k, 0); }; let seen = 0;
  const go = a => { seen++; assert.strictEqual(T.column(a), by(a), a.join()); if (a.length < 3) for (let v = 1; v <= 6; v++) go(a.concat(v)); }; go([]); assert.strictEqual(seen, 259);
  eq([[], [4], [4, 4], [4, 4, 4], [4, 4, 2], [4, 2, 4], [1, 2, 3], [6, 6, 6], [1, 1, 1]].map(T.column), [0, 4, 16, 36, 18, 18, 6, 54, 9]);
});
t('a board is the sum of its columns', () => assert.strictEqual(T.total([[4, 4, 2], [], [6]]), 24));
t('removes one, two and three dice, and the gap closes', () => {
  for (const [o, rest, x] of [[[5, 2, 6], [2, 6], 1], [[2, 5, 6], [2, 6], 1], [[2, 6, 5], [2, 6], 1], [[5, 2, 5], [2], 2], [[5, 5, 2], [2], 2], [[5, 5, 5], [], 3], [[1, 2, 3], [1, 2, 3], 0], [[], [], 0]]) {
    const g = at([[], [1], []], [[5], o, [5, 5]], 5), p = T.preview(g, 1), a = T.place(g, 1, 3); eq(a.b, [[[], [1, 5], []], [[5], rest, [5, 5]]]); eq([a.l.x, p.x], [x, x]); eq(p.loss, T.column(o) - T.column(rest)); eq(p.gain, 5);
  }
});
t('preview says what happens, for both players', () => { const g = at([[4], [], []], [[4, 4, 1], [], []], 4); eq(T.preview(g, 0), { gain: 12, loss: 16, x: 2 }); eq(T.preview({ ...g, t: 2 }, 0), null); eq(T.preview({ ...g, t: 2 }, 1), { gain: 4, loss: 0, x: 0 }); });
t('a move changes nothing but the new state', () => { const g = at([[4], [], []], [[4], [], []], 4), s = JSON.stringify(g); T.place(g, 0, 2); T.preview(g, 0); assert.strictEqual(JSON.stringify(g), s); });
t('turns and the next die', () => { let g = T.create(2, 3); eq([g.t, g.d, g.n], [2, 3, 0]); g = T.place(g, 0, 6); eq([g.t, g.d, g.n, g.l], [1, 6, 1, { p: 2, c: 0, v: 3, x: 0 }]); });
t('refuses full and unknown columns, and a die that is not rolled', () => { const g = at([[1, 2, 3], [], []], [[], [], []], 4); for (const c of [0, -1, 3, 1.5, '1', null, undefined, NaN]) assert.strictEqual(T.place(g, c, 1), null); assert(T.place(g, 1, 1)); for (const d of [0, 7, -1, 2.5, null, '3']) assert.strictEqual(T.place({ ...g, d }, 1, 1), null); });
t('ends when either board is full: win, loss, draw', () => {
  const m = [[1, 2, 3], [1, 2, 3], [1, 2]]; let g = T.place(at(m, [[6], [], []], 3), 2, 5); eq([g.w, g.d], [1, 0]); assert.strictEqual(T.place(g, 0, 1), null);
  eq(T.place(at(m, [[6, 6], [], []], 3), 2, 5).w, 2); eq(T.place(at(m, [[5, 4], [5, 4], []], 3), 2, 5).w, 3);
  eq(T.place(at([[1, 2, 3], [1, 2, 3], [1]], [[], [], []], 3), 2, 5).w, 0); eq(T.place({ ...at([[6], [], []], m, 3), t: 2 }, 2, 5).w, 2);
  eq(T.place(at(m, [[], [], [6, 6, 5]], 6), 2, 5).w, 1); // the last die still removes what faces it
});
t('swapped sides are the same game', () => { let g = T.create(1, 4); for (const [c, d] of [[0, 4], [0, 2], [1, 2], [1, 5]]) { const f = T.place(T.flip(g), c, d); g = T.place(g, c, d); eq(T.flip(f), g); } });
t('bots answer the same way again and do not see the next die', () => { for (const lv of [0, 1, 2]) for (let s = 1; s < 60; s++) { const g = at([[1], [2, 2], [s % 6 + 1]], [[3], [2], [5, 5]], s % 6 + 1); eq(T.think(g, lv, s), T.think(JSON.parse(JSON.stringify(g)), lv, s)); assert(T.free(g, T.think(g, lv, s).c)); } assert(!T.think.toString().includes('next')); });
t('Medium takes the best move at once', () => { eq(T.think(at([[], [6], []], [[], [], [6, 6]], 6), 1, 1).c, 2); eq(T.think(at([[], [6], []], [[], [], [6]], 6), 1, 1).c, 1); });
// a match between two levels, every state checked. The matches run at the same time in workers.
function match([a, b, games, half = 0]) {
  let s = 77 + a * 10 + b + half * 1000, longest = 0; const w = [0, 0, 0, 0], die = () => { s = (s + 0x6D2B79F5) >>> 0; let x = Math.imul(s ^ s >>> 15, 1 | s); x = x + Math.imul(x ^ x >>> 7, 61 | x) ^ x; return 1 + ((x ^ x >>> 14) >>> 0) % 6; };
  const must = (ok, what) => { if (!ok) throw Error(what); };
  for (let i = 0; i < games; i++) {
    let g = T.create(i % 2 + 1, die());
    while (!g.w) {
      const c = T.think(g, g.t === 1 ? a : b, i).c, h = T.place(g, c, die()), me = g.t - 1; must(h, 'illegal move');
      must(h.b.every(x => x.length === 3 && x.every(y => y.length <= 3 && y.every(v => v >= 1 && v <= 6))), 'bad board'); must(h.b[me].flat().length === g.b[me].flat().length + 1 && h.b[1 - me].flat().length === g.b[1 - me].flat().length - h.l.x, 'dice do not add up'); must(!h.b[1 - me][c].includes(g.d), 'a die was not removed');
      must(h.w ? h.d === 0 : h.t !== g.t && h.d >= 1, 'bad turn'); must(!!h.w === h.b.some(T.full), 'bad end'); g = h; must(g.n < 1000, 'endless');
    }
    const p = g.b.map(T.total); must(g.w === (p[0] === p[1] ? 3 : p[0] > p[1] ? 1 : 2), 'wrong winner'); w[g.w]++; longest = Math.max(longest, g.n);
  }
  return { w, longest };
}
if (!isMainThread) { parentPort.postMessage(match(workerData)); return; }
t('pay: more for higher levels, up to the daily limit', () => {
  const g = { w: 1, n: 20 }; assert(T.reward(g, 0, 1) < T.reward(g, 1, 1) && T.reward(g, 1, 1) < T.reward(g, 2, 1)); eq([T.reward({ w: 0 }, 2, 1), T.reward({ w: 3 }, 1, 1), T.reward({ w: 2 }, 0, 1)], [0, 15, 0]);
  let day = { d: '', xp: 0 }, sum = 0; for (let i = 0; i < 9; i++) { const p = T.pay(day, 'a', 100); day = p.day; sum += p.xp; assert.strictEqual(p.coins, p.xp * 2); } eq([sum, T.left(day, 'a'), T.left(day, 'b')], [500, 0, 500]); eq([T.friend({ n: 5 }, 1, 1), T.friend(g, 1, 1), T.friend(g, 3, 1), T.friend(g, 2, 1)], [0, 20, 10, 5]);
});
const N = ['Easy', 'Medium', 'Hard'], M = [[1, 0, 7000], [2, 1, 750], [2, 1, 750, 1], [2, 0, 750], [2, 0, 750, 1]];
Promise.all(M.map(m => new Promise((r, no) => new Worker(__filename, { workerData: m }).on('message', r).on('error', no)))).then(o => t('10,000 games between the levels, no illegal state', () => {
  const rate = {}; for (const [a, b] of [[1, 0], [2, 1], [2, 0]]) { const l = o.filter((_, i) => M[i][0] === a && M[i][1] === b), sum = k => l.reduce((s, x) => s + x.w[k], 0), all = sum(1) + sum(2) + sum(3); rate[a + '' + b] = sum(1) / all; said.push(N[a] + ' beats ' + N[b] + ' ' + (sum(1) / all * 100).toFixed(1) + '%, loses ' + (sum(2) / all * 100).toFixed(1) + '% of ' + all); }
  said.push('longest game ' + Math.max(...o.map(x => x.longest)) + ' dice'); assert(rate[10] > .68 && rate[21] > .6 && rate[20] > .75 && rate[20] > rate[10], 'levels too close: ' + JSON.stringify(rate));
}), e => { bad++; console.log('FAILED ' + e.message); }).then(() => { console.log('tali rules: ' + (n - bad) + ' of ' + n + ' ok; ' + said.join('; ')); process.exit(bad ? 1 : 0); });
