/* Patience (Klondike) rules as pure functions, and a solver. Nothing here touches the page, the clock or Math.random.
   Cards are 0 to 51: suit = card / 13 (spades, hearts, diamonds, clubs), rank = card % 13 (0 = ace).
   Table: stock and waste (last = top), f = cards on each suit's foundation, t = seven columns {d: face down, u: face up}, last = top.
   A move is a number from 0 to 85 and one character in a saved game's log, so seed + log is the whole game:
   0 draw or turn the waste over, 1 waste to foundation, 2.. waste to column, 9.. column to foundation, 16.. foundation to column, 44.. column to column. */
const PT = (() => {
  const SUITS = '♠♥♦♣', RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'], NAMES = ['spades', 'hearts', 'diamonds', 'clubs'];
  const suit = c => c / 13 | 0, rank = c => c % 13, red = c => c > 12 && c < 39, top = a => a[a.length - 1];
  const say = c => ['Ace', ...RANKS.slice(1, 10), 'Jack', 'Queen', 'King'][rank(c)] + ' of ' + NAMES[suit(c)];
  // mulberry32 as a function that keeps its own state
  const rng = s => () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const M = { draw: 0, wf: 1, wt: c => 2 + c, tf: c => 9 + c, ft: (s, c) => 16 + s * 7 + c, tt: (a, b) => 44 + a * 6 + (b > a ? b - 1 : b) };
  // what a move number means: from and to are 's' stock, 'w' waste, 'f' foundation, 't' column; a and b say which one
  function read(m) {
    if (m === 0) return { from: 's', to: 'w' }; if (m === 1) return { from: 'w', to: 'f' }; if (m < 9) return { from: 'w', to: 't', b: m - 2 }; if (m < 16) return { from: 't', a: m - 9, to: 'f' };
    if (m < 44) return { from: 'f', a: (m - 16) / 7 | 0, to: 't', b: (m - 16) % 7 }; const a = (m - 44) / 6 | 0, b = (m - 44) % 6; return { from: 't', a, to: 't', b: b >= a ? b + 1 : b };
  }
  const chr = m => String.fromCharCode(40 + m), num = (log, i) => log.charCodeAt(i) - 40;

  function deal(seed, draw) {
    const r = rng(seed), d = Array.from({ length: 52 }, (_, i) => i); for (let i = 51; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [d[i], d[j]] = [d[j], d[i]]; }
    const t = []; for (let c = 0; c < 7; c++) t.push({ d: d.splice(0, c), u: d.splice(0, 1) });
    return { draw: draw === 3 ? 3 : 1, stock: d, waste: [], f: [0, 0, 0, 0], t };
  }
  const copy = s => ({ draw: s.draw, stock: s.stock.slice(), waste: s.waste.slice(), f: s.f.slice(), t: s.t.map(c => ({ d: c.d.slice(), u: c.u.slice() })) });
  const onCol = (c, col) => col.u.length ? red(top(col.u)) !== red(c) && rank(top(col.u)) === rank(c) + 1 : !col.d.length && rank(c) === 12;
  const onFound = (c, f) => c !== undefined && f[suit(c)] === rank(c);
  // where in column a the run starts that may go to column b, -1 if none. There is never more than one.
  const cut = (s, a, b) => s.t[a].u.findIndex(c => onCol(c, s.t[b]));
  // changes s, says if the move was legal (s stays as it was if not)
  function step(s, m) {
    if (!(m >= 0 && m < 86) || m % 1) return false;
    if (m === 0) { if (s.stock.length) { for (let i = 0; i < s.draw && s.stock.length; i++) s.waste.push(s.stock.pop()); return true; } if (!s.waste.length) return false; s.stock = s.waste.reverse(); s.waste = []; return true; }
    const { from, to, a, b } = read(m);
    if (from === 'w') { const c = top(s.waste); if (c === undefined) return false; if (to === 'f') { if (!onFound(c, s.f)) return false; s.f[suit(c)]++; } else { if (!onCol(c, s.t[b])) return false; s.t[b].u.push(c); } s.waste.pop(); return true; }
    if (from === 'f') { if (!s.f[a]) return false; const c = a * 13 + s.f[a] - 1; if (!onCol(c, s.t[b])) return false; s.f[a]--; s.t[b].u.push(c); return true; }
    const A = s.t[a]; if (!A.u.length) return false;
    if (to === 'f') { if (!onFound(top(A.u), s.f)) return false; s.f[suit(A.u.pop())]++; } else { const i = cut(s, a, b); if (i < 0) return false; s.t[b].u.push(...A.u.splice(i)); }
    if (!A.u.length && A.d.length) A.u.push(A.d.pop()); return true;
  }
  const play = (s, m) => { const n = copy(s); return step(n, m) ? n : null; };
  const legal = s => { const o = []; for (let m = 0; m < 86; m++) if (play(s, m)) o.push(m); return o; };
  // the table after a saved game's moves; null if one of them is not legal
  function table(g) { const s = deal(g.seed, g.draw); for (let i = 0; i < g.log.length; i++) if (!step(s, num(g.log, i))) return null; return s; }
  const won = s => s.f.every(n => n === 13);

  /* ---------- a game as it is saved ----------
     log = one character per move, on = a move was made (undoing them all does not make it a fresh deal again), hints = how many were paid for,
     hk, hl, hs = the last hint: which log it was given for and the moves it covers. */
  const create = (seed, draw, fair) => ({ seed: seed >>> 0, draw: draw === 3 ? 3 : 1, fair: fair ? 1 : 0, log: '', t: 0, on: 0, hints: 0, hk: 0, hl: 0, hs: '', over: 0, paid: 0, rec: 0 });
  // s is the table that belongs to g. Gives both after the move, or null.
  function move(g, s, m) { if (g.over) return null; const n = play(s, m); return n ? { g: { ...g, log: g.log + chr(m), on: 1, over: won(n) ? 1 : 0 }, s: n } : null; }
  // Takes back any number of moves. Not after a win: a finished game stays finished, so it pays once.
  function undo(g, n = 1) { if (g.over || !g.log) return null; const k = { ...g, log: g.log.slice(0, Math.max(0, g.log.length - n)) }; return { g: k, s: table(k) }; }

  const hash = t => { let h = 7; for (let i = 0; i < t.length; i++) h = Math.imul(h, 31) + t.charCodeAt(i) | 0; return h; };
  // A hint covers the next move, or all the draws up to the next card worth moving and that move. Asking again while following it is free.
  const hinted = g => { const n = g.log.length - g.hl; return g.hs && n >= 0 && n < g.hs.length && hash(g.log.slice(0, g.hl)) === g.hk && g.hs.startsWith(g.log.slice(g.hl)) ? num(g.hs, n) : -1; };
  function hint(g, moves) { const i = moves.findIndex(m => m !== 0); return { ...g, hints: g.hints + 1, hl: g.log.length, hk: hash(g.log), hs: moves.slice(0, i < 0 ? 1 : i + 1).map(chr).join('') }; }

  /* ---------- help for the player ---------- */
  // The best legal move for a tapped card: foundation first, then the column that hides the fewest cards. i = position in the column's face up cards.
  function best(s, pile, a, i) {
    const top1 = pile === 't' ? i === s.t[a].u.length - 1 : true, m = pile === 'w' ? 1 : pile === 't' ? M.tf(a) : -1; if (m > 0 && top1 && play(s, m)) return m;
    const c = pile === 'w' ? top(s.waste) : pile === 'f' ? (s.f[a] ? a * 13 + s.f[a] - 1 : undefined) : s.t[a].u[i]; if (c === undefined) return null;
    let r = null, min = 99; for (let b = 0; b < 7; b++) { if (pile === 't' && b === a || !onCol(c, s.t[b])) continue; if (pile === 't' && i === 0 && !s.t[a].d.length && !s.t[b].u.length) continue; const n = s.t[b].d.length + (s.t[b].u.length ? 0 : .5); if (n < min) { min = n; r = pile === 'w' ? M.wt(b) : pile === 'f' ? M.ft(a, b) : M.tt(a, b); } }
    return r;
  }
  // The moves that end the game once every card lies face up, or null
  function finish(s) {
    if (won(s) || s.t.some(c => c.d.length)) return null; const n = copy(s), o = []; let dry = 0;
    while (!won(n)) { let m = -1; for (let c = 0; c < 7 && m < 0; c++) if (n.t[c].u.length && onFound(top(n.t[c].u), n.f)) m = M.tf(c); if (m < 0 && onFound(top(n.waste), n.f)) m = 1;
      if (m < 0) { m = 0; if (++dry > 60) return null; } else dry = 0; if (!step(n, m)) return null; o.push(m); }
    return o;
  }
  // Moves that change something for the better, best first. Without them only turning the stock is left.
  function useful(s) {
    const o = [], add = (m, v) => o.push([m, v]);
    for (let a = 0; a < 7; a++) { const A = s.t[a]; if (!A.u.length) continue; if (onFound(top(A.u), s.f)) add(M.tf(a), A.u.length === 1 && A.d.length ? 90 : rank(top(A.u)) < 2 ? 95 : 40);
      for (let b = 0; b < 7; b++) { if (a === b) continue; const i = cut(s, a, b); if (i === 0) { if (A.d.length) add(M.tt(a, b), 80 + A.d.length); else if (s.t[b].u.length) add(M.tt(a, b), 20); } else if (i > 0 && onFound(A.u[i - 1], s.f)) add(M.tt(a, b), 50); } }
    if (s.waste.length) { const c = top(s.waste); if (onFound(c, s.f)) add(1, rank(c) < 2 ? 95 : 45); for (let b = 0; b < 7; b++) if (onCol(c, s.t[b])) add(M.wt(b), 60); }
    return o.sort((x, y) => y[1] - x[1]).map(x => x[0]);
  }
  // true when neither the table nor any card the stock can still show has a useful move
  function stuck(s) { if (won(s)) return false; const n = copy(s); for (let i = 0, turns = 0; i < 60; i++) { if (useful(n).length) return false; if (!n.stock.length && ++turns > 1) return true; if (!step(n, 0)) return true; } return true; }
  function suggest(s) { const u = useful(s); return u.length ? u[0] : stuck(s) ? null : 0; }

  /* ---------- solver ----------
     Depth first with a memory of the tables it has seen. It knows every card, the way "winnable" is usually meant.
     It jumps straight to each card the stock can show, so draw 1 and draw 3 differ only in which cards those are.
     The answer holds real moves for step(). open = true: it ran out of budget, so nothing is known; open = false: no win among the lines it tries. */
  const Z = (() => { const r = rng(20240607), o = []; for (let i = 0; i < 400; i++) o.push(r() * 4294967296 | 0); return o; })();
  const mix = (a, k) => { a = Math.imul(a ^ a >>> 15, k); return a ^ a >>> 13; };
  function solve(s0, budget = 20000, seed = 0, more = () => true) {
    const n = s0.draw, D = s0.t.map(c => c.d), dn = D.map(d => d.length), U = s0.t.map(c => c.u.slice()), F = s0.f.slice(), seen = new Set(), path = [], r = rng(seed);
    let L = s0.waste.concat(s0.stock.slice().reverse()), w = s0.waste.length, nodes = 0, out = false;
    const key = () => { let a = 0, b = 0; for (let c = 0; c < 7; c++) { let h = dn[c] ? Z[60 + c * 7 + dn[c]] : 0; const u = U[c]; for (let i = 0; i < u.length; i++) h ^= Z[u[i]]; if (h) { a = a + mix(h, 0x2c1b3c6d) | 0; b = b + mix(h, 0x297a2d39) | 0; } }
      for (let i = 0; i < 4; i++) { const h = Z[120 + i * 14 + F[i]]; a = a + mix(h, 0x2c1b3c6d) | 0; b = b + mix(h, 0x297a2d39) | 0; } if (n > 1) { a = a + mix(Z[200 + w], 0x2c1b3c6d) | 0; b = b + mix(Z[200 + w], 0x297a2d39) | 0; } return (a >>> 0) * 2097152 + (b & 2097151); };
    const fits = (c, b) => { const u = U[b]; return u.length ? red(u[u.length - 1]) !== red(c) && rank(u[u.length - 1]) === rank(c) + 1 : rank(c) === 12; };
    const safe = c => { const k = rank(c), q = red(c) ? [0, 3] : [1, 2]; return k < 2 || F[q[0]] >= k && F[q[1]] >= k; };
    // which places in the stock can come to the top of the waste
    const reach = () => { const o = [], N = L.length; if (n === 1) { for (let i = 0; i < N; i++) o.push(i); return o; } const see = i => { if (!o.includes(i)) o.push(i); }; if (w) see(w - 1); for (let i = w - 1; i < N - 1;) { i = Math.min(N - 1, i + n); see(i); } for (let i = -1; i < N - 1;) { i = Math.min(N - 1, i + n); see(i); } return o; };
    function gen() {
      const o = [], N = L.length; let empty = -1, kings = 0; for (let c = 0; c < 7; c++) { if (!U[c].length) empty = c; else if (rank(U[c][0]) === 12 && dn[c]) kings++; }
      for (let a = 0; a < 7; a++) { const u = U[a]; if (!u.length) continue; const c = u[u.length - 1]; if (F[suit(c)] === rank(c)) { if (safe(c)) return [[0, a, 0, 0]]; o.push([0, a, 0, u.length === 1 && dn[a] ? 70 : 30 - rank(c)]); } }
      const R = reach(); if (n === 1) for (const i of R) { const c = L[i]; if (F[suit(c)] === rank(c) && safe(c)) return [[2, i, 0, 0]]; }
      let king = kings > 0; for (const i of R) if (rank(L[i]) === 12) king = true;
      for (let a = 0; a < 7; a++) { const u = U[a]; if (!u.length) continue;
        for (let b = 0; b < 7; b++) { if (b === a || (!U[b].length && b !== empty)) continue;
          if (fits(u[0], b)) { if (dn[a]) o.push([1, a, b, 60 + dn[a] * 2, 0]); else if (U[b].length && king) o.push([1, a, b, 25, 0]); }
          else if (U[b].length) for (let i = 1; i < u.length; i++) if (fits(u[i], b)) { const x = u[i - 1]; if (F[suit(x)] === rank(x)) o.push([1, a, b, 35, i]); else if (L.some(c => rank(c) === rank(x) - 1 && red(c) !== red(x)) ) o.push([1, a, b, 1, i]); break; } } }
      for (const i of R) { const c = L[i]; if (F[suit(c)] === rank(c)) o.push([2, i, 0, 45 - rank(c)]); for (let b = 0; b < 7; b++) if ((U[b].length || b === empty) && fits(c, b)) o.push([3, i, b, 40 - (n > 1 ? 0 : rank(c) === 12 ? -5 : 0) + rank(c) * .3]); }
      for (let q = 0; q < 4; q++) if (F[q] > 2) { const c = q * 13 + F[q] - 1; if (safe(c)) continue; for (let b = 0; b < 7; b++) if (U[b].length && fits(c, b)) o.push([4, q, b, 0]); }
      if (seed) for (const m of o) m[3] += r() * 30;
      return o.sort((x, y) => y[3] - x[3]);
    }
    function walk(depth, last) {
      if (F[0] + F[1] + F[2] + F[3] === 52) return true; if (depth > 400) { out = true; return false; } if (++nodes > budget || (nodes % 500 === 0 && !more())) { out = true; return false; }
      const k = key(); if (seen.has(k)) return false; seen.add(k);
      for (const m of gen()) {
        const [t, a, b, , i] = m; if (last === 4 && t === 0) continue; path.push(m); let hit = false;
        if (t === 0) { const c = U[a].pop(), f = !U[a].length && dn[a]; F[suit(c)]++; if (f) U[a].push(D[a][--dn[a]]); hit = walk(depth + 1, t); if (hit) return true; if (f) { U[a].pop(); dn[a]++; } F[suit(c)]--; U[a].push(c); }
        else if (t === 1) { const x = U[a].splice(i), f = !U[a].length && dn[a], z = U[b].length; U[b].push(...x); if (f) U[a].push(D[a][--dn[a]]); hit = walk(depth + 1, t); if (hit) return true; if (f) { U[a].pop(); dn[a]++; } U[b].length = z; U[a].push(...x); }
        else if (t === 4) { const c = a * 13 + --F[a]; U[b].push(c); hit = walk(depth + 1, t); if (hit) return true; U[b].pop(); F[a]++; }
        else { const L0 = L, w0 = w, c = L[a]; L = L.slice(0, a).concat(L.slice(a + 1)); w = a; if (t === 2) F[suit(c)]++; else U[b].push(c); hit = walk(depth + 1, t); if (hit) return true; if (t === 2) F[suit(c)]--; else U[b].pop(); L = L0; w = w0; }
        path.pop(); if (out) return false;
      }
      return false;
    }
    const ok = walk(0, -1); if (!ok) return { win: null, open: out, nodes };
    // turn the jumps into real moves
    const s = copy(s0), win = [], go = m => { if (!step(s, m)) throw Error('solver made an illegal move'); win.push(m); };
    for (const [t, a, b] of path) { if (t === 0) go(M.tf(a)); else if (t === 1) go(M.tt(a, b)); else if (t === 4) go(M.ft(a, b)); else { for (let i = 0; s.waste.length !== a + 1; i++) { if (i > 60) throw Error('solver lost a card'); go(0); } go(t === 2 ? 1 : M.wt(b)); } }
    return { win, open: false, nodes };
  }
  // A few short tries in different orders beat one long one
  function crack(s, more = () => true, tries = 6, budget = 4000) { let r = null, nodes = 0; for (let i = 0; i < tries; i++) { r = solve(s, budget * (1 + i), i, more); nodes += r.nodes; if (r.win || !r.open || !more()) break; } return { ...r, nodes }; }
  // The shortest of several solutions, for hints
  function route(s, more = () => true) { let r = null; for (let i = 0; i < 12; i++) { const x = solve(s, 5000 * (1 + (i >> 2)), i, more); if (!r || x.win && (!r.win || x.win.length < r.win.length)) r = x; if (!x.win && !x.open && !i || !more()) break; } return r; }
  // The first seed from here on whose deal can be won, with the moves that win it; null if more() says stop first
  function winnable(seed, draw, more = () => true, tries, budget) { for (let i = 0; ; i++) { const x = (seed + i) >>> 0, r = crack(deal(x, draw), more, tries, budget); if (r.win) return { seed: x, win: r.win, tried: i + 1 }; if (!more()) return null; } }

  // A win pays more for draw 3 and up to half more when fast. Each hint takes a quarter off, down to a quarter. Anything else pays nothing.
  const PAR = 600, factor = h => Math.max(.25, 1 - h * .25);
  function reward(g) { if (g.over !== 1) return { xp: 0, coins: 0 }; const xp = Math.round((g.draw === 3 ? 320 : 200) * (1 + .5 * Math.max(0, 1 - g.t / 1000 / PAR)) * factor(g.hints)); return { xp, coins: xp * 2 }; }
  return { SUITS, RANKS, suit, rank, red, say, rng, M, read, chr, num, deal, copy, step, play, legal, table, won, create, move, undo, hint, hinted, best, cut, onCol, onFound, finish, useful, stuck, suggest, solve, crack, route, winnable, factor, reward };
})();
if (typeof module !== 'undefined') module.exports = PT;
