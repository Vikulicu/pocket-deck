// Rules of Kicker: evaluator, pots, betting. Then many bot-only hands, checking that chips are never made or lost.
const K = require('../src/games/kicker.engine.js'), assert = require('assert');
const { Worker, isMainThread, workerData, parentPort } = require('worker_threads');
const HANDS = 10000, WORKERS = 4;
const rng = s => () => { s = s + 0x6d2b79f5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

// Any legal move at random, with plenty of all-ins: reaches odd side pots the sensible bots rarely do
const wild = (v, rnd) => { const r = rnd(); if (v.raise && r < .3) return { t: 'raise', to: r < .12 ? v.max : v.min + Math.floor(rnd() * Math.min(v.max - v.min, v.pot) ) }; return v.check ? { t: 'check' } : r < .55 ? { t: 'fold' } : { t: 'call' }; };
if (!isMainThread) {
  const rnd = rng(workerData.seed); let done = 0, shown = 0, side = 0, folds = 0, headsUp = 0, tables = 0; const kinds = ['tight', 'loose', 'aggressive', 'loose'];
  while (done < workerData.n) {
    tables++; const t = K.newTable([2000, 2000, 2000, 2000]), sum = () => t.seats.reduce((n, s) => n + s.stack, 0); let last = -1;
    while (done < workerData.n && K.newHand(t, rnd)) {
      const a = t.seats.filter(s => !s.out).length; if (a === 2) { headsUp++; if (t.h.sbAt !== t.btn) throw Error('heads-up button must be the small blind'); if (t.bbAt === last) throw Error('big blind paid twice in a row'); } last = t.bbAt;
      let steps = 0;
      while (t.h.phase !== 'done') {
        if (++steps > 400) throw Error('hand is stuck');
        if (sum() + K.total(t) !== 8000) throw Error('chips changed during a hand');
        if (t.h.phase === 'act') { const w = K.view(t, t.h.cur); K.act(t, workerData.wild ? wild(w, rnd) : K.decide(w, kinds[t.h.cur], rnd, 24)); } else K.step(t);
        if (t.seats.some(s => s.stack < 0 || !Number.isInteger(s.stack))) throw Error('bad stack');
      }
      if (sum() !== 8000) throw Error('chips changed at the payout: ' + sum());
      done++; shown += t.h.result.shown; folds += !t.h.result.shown; side += t.h.result.pots.length > 1;
    }
  }
  parentPort.postMessage({ done, shown, folds, side, headsUp, tables });
} else {
  let fail = 0, n = 0; const test = (what, f) => { n++; try { f(); } catch (e) { fail++; console.log('poker: ' + what + ' FAILED\n  ' + e.message); } };
  const C = s => s.split(' ').map(x => K.R.indexOf(x.slice(0, -1)) * 4 + 'shdc'.indexOf(x.at(-1))), v = s => K.score(C(s)), nm = s => K.name(v(s));
  test('every hand rank, in order', () => {
    const l = [['K♠', 'As Js 8h 6d 3c'], ['p', '2s 2h 8h 6d 3c'], ['2p', '2s 2h 3h 3d 4c'], ['3', '2s 2h 2d 3d 4c'], ['st', '5s 4h 3d 2d Ac'], ['fl', '7s 5s 4s 3s 2s'], ['fh', '2s 2h 2d 3d 3c'], ['4', '2s 2h 2d 2c 3c'], ['sf', '5s 4s 3s 2s As']].map(x => x[1]);
    l.forEach((h, i) => { assert.equal(K.cat(v(h)), i, h); if (i) assert(v(h) > v(l[i - 1])); });
    assert.deepEqual(['As Ks Qs Js 10s', '9h 8h 7h 6h 5h', '9s 9h 9d 9c 2s', 'Ks Kh Kd 5s 5h', 'Ah Jh 9h 4h 2h', '10s 9h 8d 7c 6s', '7s 7h 7d Kc 2s', 'Ks Kh 6d 6c 2s', 'Ks Kh 7d 6c 2s', 'As Jh 7d 6c 2s'].map(nm),
      ['Royal flush', 'Nine-high straight flush', 'Four nines', 'Full house, kings over fives', 'Ace-high flush', 'Ten-high straight', 'Three sevens', 'Two pair, kings and sixes', 'Pair of kings', 'Ace high']);
  });
  test('kickers', () => {
    assert(v('Ks Kh Ad 6c 2s') > v('Kd Kc Qd Jc 10s')); assert(v('Ks Kh Ad 6c 3s') > v('Kd Kc Ah 6d 2s')); assert(v('Ks Kh 6d 6c 3s') > v('Kd Kc 6h 6s 2s')); assert(v('2s 2h 2d 2c 9s') > v('2s 2h 2d 2c 8s'));
    assert(v('Ah Jh 9h 4h 3h') > v('As Js 9s 4s 2s')); assert(v('5s 5h 5d Kc 4s') > v('5s 5h 5d Qc Js')); assert.equal(v('Ks Kh Ad 6c 2s'), v('Kd Kc Ah 6s 2c'));
  });
  test('ace plays low in a straight and does not wrap', () => { assert.equal(nm('As 2h 3d 4c 5s'), 'Five-high straight'); assert(v('2s 3h 4d 5c 6s') > v('As 2h 3d 4c 5s')); assert.equal(K.cat(v('Qs Kh Ad 2c 3s')), 0); assert.equal(nm('Ah 2h 3h 4h 5h'), 'Five-high straight flush'); });
  test('best five of seven', () => {
    assert.equal(nm('As Ks 2s 7s 9s Ah Ad'), 'Ace-high flush'); assert.equal(nm('Ks Kh 5d 5c 5s 9h 9d'), 'Full house, fives over kings'); assert.equal(nm('Ks Kh Kd 5c 5s 5h 9d'), 'Full house, kings over fives');
    assert.equal(nm('Ks Kh 9d 9c 5s 5h 2d'), 'Two pair, kings and nines'); assert.equal(nm('As 2h 3d 4c 5s 6h Kd'), 'Six-high straight'); assert.equal(v('Ks Kh 9d 9c 5s 5h Ad'), v('Ks Kh 9d 9c Ad'));
    const r = rng(7); for (let i = 0; i < 4000; i++) { const h = K.shuffled(r).slice(0, 7), b = K.best(h); assert.equal(b.length, 5); assert.equal(K.score(h), K.score(b)); } // the direct 7-card score equals the best of all 21 fives
  });
  test('side pots with three all-ins of different sizes', () => {
    const S = (put, folded = false) => ({ put, folded });
    assert.deepEqual(K.pots([S(100), S(300), S(700), S(700)]), [{ amount: 400, who: [0, 1, 2, 3] }, { amount: 600, who: [1, 2, 3] }, { amount: 800, who: [2, 3] }]);
    assert.deepEqual(K.pots([S(100), S(250, true), S(300), S(300)]), [{ amount: 400, who: [0, 2, 3] }, { amount: 550, who: [2, 3] }]);
    assert.deepEqual(K.pots([S(50, true), S(200), S(200)]), [{ amount: 450, who: [1, 2] }]);
  });
  test('split pots and odd chips', () => { assert.deepEqual(K.split(101, [0, 2], 0, 4), { 0: 50, 2: 51 }); assert.deepEqual(K.split(200, [1, 3], 0, 4), { 1: 100, 3: 100 }); assert.deepEqual(K.split(11, [0, 1, 3], 1, 4), { 0: 4, 1: 3, 3: 4 }); });

  // A deck that deals the given hole cards (by seat) and board
  const rig = (t, btn, holes, board) => { const h = holes.map(C), b = C(board), used = new Set([...h.flat(), ...b]), rest = K.shuffled(rng(1)).filter(c => !used.has(c)), seq = [], n = t.seats.length;
    for (let r = 0; r < 2; r++) for (let k = 1; k <= n; k++) seq.push(h[(btn + k) % n][r]); return [...rest.slice(3), ...[...seq, rest[0], b[0], b[1], b[2], rest[1], b[3], rest[2], b[4]].reverse()]; };
  const start = (stacks, holes, board) => { const t = K.newTable(stacks); t.no = 1; t.btn = stacks.length - 1; K.newHand(t, rng(3), holes && rig(t, 0, holes, board)); return t; };
  const A = (t, ...as) => as.forEach(a => K.act(t, a === 'f' ? { t: 'fold' } : a === 'c' ? { t: 'call' } : a === 'x' ? { t: 'check' } : { t: 'raise', to: a })), out = t => { while (t.h.phase !== 'done') t.h.phase === 'act' ? K.act(t, { t: 'check' }) : K.step(t); return t.seats.map(s => s.stack); };
  test('three all-ins pay the right side pots', () => {
    const t = start([1000, 100, 300, 700], ['2s 7h', 'As Ah', 'Ks Kh', 'Qs Qh'], '3d 8c 9c Jd 4s'); // button 0, blinds 1 and 2, seat 3 opens
    A(t, 700, 'f', 'c', 'c'); assert.deepEqual(out(t), [1000, 300, 400, 400]);
  });
  test('split pot at the table', () => { const t = start([1000, 1000, 1000], ['As 2h', 'Ah 3d', '7c 6d'], 'Kd Kc Qh Js 9s'); A(t, 201, 'c', 'f', ); assert.deepEqual(out(t), [1010, 1010, 980]); });
  test('odd chip goes left of the button', () => { const t = start([1000, 1000, 1000], ['As 2h', 'Ah 3d', '7c 6d'], 'Kd Kc Qh Js 9s'); A(t, 60, 'c', 'c'); assert.equal(t.h.street, 0); K.step(t); A(t, 'x', 41, 'c', 'c'); K.step(t); A(t, 'x', 'f', 'x'); const s = out(t); assert.equal(s[0] + s[1] + s[2], 3000); assert.equal(s[1] - s[0], 1); });
  test('minimum raises', () => {
    const t = start([1000, 1000, 1000, 1000]); assert.equal(K.legal(t).min, 40); assert.throws(() => A(t, 39)); A(t, 60); assert.equal(K.legal(t).min, 100); A(t, 160); assert.equal(K.legal(t).min, 260); A(t, 'f', 'f', 'c');
    K.step(t); assert.equal(K.legal(t).min, 20); assert.throws(() => A(t, 'c')); A(t, 'x', 50); assert.equal(K.legal(t).min, 100);
  });
  test('big blind may raise an unraised pot', () => { const t = start([1000, 1000, 1000]); A(t, 'c', 'c'); assert.equal(t.h.cur, 2); assert(K.legal(t).check && K.legal(t).raise); A(t, 'x'); assert.equal(t.h.phase, 'deal'); });
  test('a short all-in does not reopen the betting', () => {
    const t = start([1000, 1000, 150, 1000]); A(t, 100, 'c', 'f', 150); assert.equal(t.h.cur, 3); const l = K.legal(t); assert.equal(l.call, 50); assert.equal(l.raise, false); assert.throws(() => A(t, 400)); A(t, 'c'); assert.equal(K.legal(t).raise, false); A(t, 'c'); assert.equal(t.h.phase, 'deal');
  });
  test('a player who has not acted may raise a short all-in, by a full raise', () => { const t = start([1000, 1000, 1000, 150]); A(t, 100); /* seat 3 opens */ A(t, 180); const l = K.legal(t); assert(l.raise); assert.equal(l.min, 260); });
  test('two short all-ins that add up to a full raise reopen the betting', () => { const t = start([1000, 150, 180, 1000]); A(t, 100, 'c', 150, 180); assert.equal(K.legal(t).raise, true); });
  test('uncalled bets come back', () => { const t = start([1000, 1000, 1000]); A(t, 500, 'f', 'f'); assert.deepEqual(t.h.back, { i: 0, n: 480 }); assert.deepEqual(out(t), [1030, 990, 980]); const u = start([1000, 200, 200]); A(u, 1000, 'c', 'f'); assert.equal(u.seats[0].put, 200); });
  test('heads-up: button posts the small blind and acts first, then last', () => { const t = start([1000, 1000]); assert.equal(t.seats[t.btn].last, 'Small blind'); assert.equal(t.h.cur, t.btn); A(t, 'c', 'x'); K.step(t); assert.notEqual(t.h.cur, t.btn); });
  test('blinds rise every ten hands', () => { assert.deepEqual([1, 10, 11, 21].map(K.blinds), [[10, 20], [10, 20], [15, 30], [25, 50]]); });
  test('a blind who is all-in is not asked to act', () => { const t = start([1000, 1000, 15]); A(t, 'c', 'c'); assert.equal(t.h.phase, 'deal'); assert.equal(K.pots(t.seats)[0].amount, 45); });
  test('bots only see their own cards', () => { const mk = () => start([1000, 1000, 1000, 1000]), a = mk(), b = mk(); b.seats.forEach((s, i) => { if (i !== b.h.cur) s.cards = [0, 1]; }); b.h.deck = []; assert.deepEqual(K.view(a, a.h.cur), K.view(b, b.h.cur)); assert(!JSON.stringify(Object.keys(K.view(a, a.h.cur))).includes('deck')); });
  test('a saved hand plays out identically', () => { const t = start([1000, 1000, 1000, 1000]); A(t, 60, 'c'); const u = JSON.parse(JSON.stringify(t)); for (const x of [t, u]) { A(x, 'c', 'c'); while (x.h.phase !== 'done') x.h.phase === 'act' ? A(x, 'x') : K.step(x); } assert.deepEqual(t, u); });
  test('XP grows with the pot, is capped, and needs a profit', () => { assert.equal(K.xpFor(30, 20, 20), 1); assert.equal(K.xpFor(400, 200, 20), 10); assert.equal(K.xpFor(8000, 2000, 20), K.XP_CAP); assert.equal(K.xpFor(100, 100, 20), 0); assert.equal(K.xpFor(0, 50, 20), 0); });
  test('one seat sees only what is public', () => { const t = start([1000, 1000, 1000, 1000]); t.secret = 1; t.h.secret = 1; t.seats[1].secret = 1; for (let i = 0; i < 4; i++) { const s = K.seen(t, i), j = JSON.stringify(s); assert(!j.includes('deck') && !j.includes('secret')); s.seats.forEach((x, k) => assert.deepEqual(x.cards, k === i ? t.seats[k].cards : [])); assert.deepEqual(K.legal(s), K.legal(t)); } });
  test('a showdown shows who stayed in, a fold shows nothing', () => { const t = start([1000, 1000, 1000]); A(t, 'c', 'c', 'x'); K.step(t); A(t, 'x', 'x', 40, 'c', 'f'); out(t); const s = K.seen(t, 0); assert.deepEqual(s.seats.map((x, i) => x.cards.length), t.seats.map((x, i) => i === 0 || !x.folded ? 2 : 0)); const u = start([1000, 1000, 1000]); A(u, 100, 'f', 'f'); out(u); assert.deepEqual(K.seen(u, 1).seats.map(x => x.cards.length), [0, 2, 0]); });
  test('the table looks the same from every seat', () => { const t = start([1000, 500, 1000, 700]); A(t, 400, 'c', 'c', 'f'); out(t); for (let i = 0; i < 4; i++) { const r = K.rotate(t, i); assert.deepEqual(r.seats[0], t.seats[i]); assert.deepEqual(r.seats[r.h.btn], t.seats[t.h.btn]); assert.deepEqual(K.rotate(r, 4 - i), t); assert.equal(r.h.result.win[0], t.h.result.win[i]); } });
  test('XP with friends is small and not given for nothing', () => { const X = K.friendXp; assert.equal(X({ won: 1, hands: 20, pals: 4 }), 60); assert.equal(X({ won: 1, hands: 1, pals: 2 }), 20); assert.equal(X({ won: 1, left: 1, hands: 2, pals: 2 }), 0); assert.equal(X({ won: 0, hands: 12, pals: 3 }), 10); assert.equal(X({ won: 0, hands: 3, pals: 3 }), 0); assert.equal(X({ won: 1, hands: 30, pals: 1 }), 0); });
  console.log('poker rules: ' + (n - fail) + ' of ' + n + ' ok');
  const t0 = Date.now();
  const run = wild => Promise.all(Array.from({ length: WORKERS }, (_, i) => new Promise((ok, no) => { const w = new Worker(__filename, { workerData: { wild, seed: 101 + i, n: HANDS / WORKERS } }); w.once('message', ok); w.once('error', no); })));
  const report = what => r => { const s = k => r.reduce((a, x) => a + x[k], 0); console.log(`poker ${what}: ${s('done')} hands ok in ${((Date.now() - t0) / 1000).toFixed(1)}s (${s('shown')} showdowns, ${s('side')} with side pots, ${s('headsUp')} heads-up, ${s('tables')} tables)`); if (s('done') !== HANDS) fail++; };
  run(false).then(report('simulation')).then(() => run(true)).then(report('random play')).catch(e => { fail++; console.log('poker simulation FAILED: ' + e.message); })
    .then(() => process.exit(fail ? 1 : 0));
}
