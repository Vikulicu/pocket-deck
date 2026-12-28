/* Tessel rules as pure functions. A board is 64 numbers, row by row: 0 = empty, 1 to 7 = colour. Nothing here touches the page or Math.random. */
const TS = (() => {
  // mulberry32: takes the state, gives [value in 0..1, next state]
  const rnd = s => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return [((t ^ t >>> 14) >>> 0) / 4294967296, s]; };
  /* Every piece in every orientation: there is no rotation. Saved games hold the position in this list, so only add at the end.
     One line per family: how often it comes, its colour, then the shapes with rows split by "/". */
  const PIECES = [], WEIGHT = [];
  for (const [w, c, ...shapes] of [
    [2, 4, '#'],
    [6, 4, '##', '#/#'],
    [9, 3, '###', '#/#/#'],
    [9, 6, '##/#.', '##/.#', '#./##', '.#/##'],
    [9, 2, '####', '#/#/#/#'],
    [10, 5, '##/##'],
    [14, 1, '###/#..', '###/..#', '#../###', '..#/###', '##/#./#.', '##/.#/.#', '#./#./##', '.#/.#/##'],
    [9, 7, '###/.#.', '.#./###', '#./##/#.', '.#/##/.#'],
    [8, 3, '##./.##', '.##/##.', '#./##/.#', '.#/##/#.'],
    [7, 2, '#####', '#/#/#/#/#'],
    [8, 6, '###/#../#..', '###/..#/..#', '#../#../###', '..#/..#/###'],
    [8, 1, '###/###', '##/##/##'],
    [6, 5, '###/###/###']]) for (const s of shapes) {
    const rows = s.split('/'), cells = rows.flatMap((r, y) => [...r].flatMap((ch, x) => ch === '#' ? [[x, y]] : []));
    PIECES.push({ w: rows[0].length, h: rows.length, c, cells }); WEIGHT.push(w / shapes.length);
  }
  const SUM = WEIGHT.reduce((a, b) => a + b, 0);
  /* For the search a board is two 32-bit numbers, rows 0 to 3 and rows 4 to 7. AT[piece] = every place it can lie on an empty board. */
  const bits = cells => { let lo = 0, hi = 0; for (const i of cells) if (i < 32) lo |= 1 << i; else hi |= 1 << (i - 32); return [lo, hi]; };
  const cover = (p, x, y) => PIECES[p].cells.map(c => (y + c[1]) * 8 + x + c[0]);
  const AT = PIECES.map((p, k) => { const o = []; for (let y = 0; y + p.h <= 8; y++) for (let x = 0; x + p.w <= 8; x++) o.push([...bits(cover(k, x, y)), x, y]); return o; });
  const pack = b => bits(b.flatMap((v, i) => v ? [i] : []));
  const fold = (lo, hi) => { let c = lo & hi; c &= c >>> 16; return c & c >>> 8 & 255; }; // columns that are full
  function wipe(lo, hi) { // takes away full rows and columns, all at once
    let a = 0, b = 0; const c = fold(lo, hi);
    for (let r = 0; r < 4; r++) { if ((lo >>> r * 8 & 255) === 255) a |= 255 << r * 8; if ((hi >>> r * 8 & 255) === 255) b |= 255 << r * 8; }
    if (c) { const m = c | c << 8 | c << 16 | c << 24; a |= m; b |= m; }
    return a | b ? [lo & ~a, hi & ~b] : [lo, hi];
  }
  const roomFor = (lo, hi, p) => AT[p].some(m => !(lo & m[0] || hi & m[1]));
  // An order and places that put all these pieces down, as [[index in set, x, y], ...], or null
  function path(lo, hi, set, left) {
    if (left.length === 1) { const m = AT[set[left[0]]].find(m => !(lo & m[0] || hi & m[1])); return m ? [[left[0], m[2], m[3]]] : null; }
    for (let i = 0; i < left.length; i++) {
      if (left.findIndex(k => set[k] === set[left[i]]) < i) continue; // the same piece again
      const rest = left.filter((_, k) => k !== i);
      for (const m of AT[set[left[i]]]) { if (lo & m[0] || hi & m[1]) continue; const [a, b] = wipe(lo | m[0], hi | m[1]), r = path(a, b, set, rest); if (r) return [[left[i], m[2], m[3]], ...r]; }
    }
    return null;
  }
  const solve = (b, set) => path(...pack(b), set, set.map((_, i) => i));
  // Looks through everything for a set that works, trying pieces in the given order
  function search(lo, hi, order, n) {
    for (const p of order) for (const m of AT[p]) { if (lo & m[0] || hi & m[1]) continue; if (n === 1) return [p]; const r = search(...wipe(lo | m[0], hi | m[1]), order, n - 1); if (r) return [p, ...r]; }
    return null;
  }
  const pick = r => { let a; [a, r] = rnd(r); a *= SUM; let k = 0; while (k < WEIGHT.length - 1 && (a -= WEIGHT[k]) >= 0) k++; return [k, r]; };
  /* The next three pieces. Random sets until one can be placed completely; if luck does not find one, a full search does.
     A single square is among the pieces and a board without full lines has at least 8 empty cells, so in play there is always one. */
  function deal(b, r) {
    const [lo, hi] = pack(b); let t;
    for (let i = 0; i < 40; i++) { t = []; for (let k = 0; k < 3; k++) { let p; [p, r] = pick(r); t.push(p); } if (path(lo, hi, t, [0, 1, 2])) return { t, r }; }
    const order = PIECES.map((_, i) => i); for (let i = order.length - 1; i > 0; i--) { let a; [a, r] = rnd(r); const k = Math.floor(a * (i + 1)); [order[i], order[k]] = [order[k], order[i]]; }
    return { t: search(lo, hi, order, 3) || t, r };
  }
  const fits = (b, p, x, y) => { const s = PIECES[p]; return x >= 0 && y >= 0 && x + s.w <= 8 && y + s.h <= 8 && s.cells.every(c => !b[(y + c[1]) * 8 + x + c[0]]); };
  const canPlace = (b, p) => p >= 0 && roomFor(...pack(b), p);
  // Full rows and columns of a board
  function lines(b) { const rows = [], cols = [], N = [0, 1, 2, 3, 4, 5, 6, 7]; for (const i of N) { if (N.every(k => b[i * 8 + k])) rows.push(i); if (N.every(k => b[k * 8 + i])) cols.push(i); } return { rows, cols, n: rows.length + cols.length }; }
  const put = (b, p, x, y) => { const o = b.slice(); for (const i of cover(p, x, y)) o[i] = PIECES[p].c; return o; };
  // What a placement would clear, for the preview
  const preview = (b, p, x, y) => fits(b, p, x, y) ? lines(put(b, p, x, y)) : null;
  /* 1 point per square. Lines cleared together pay 10, 30, 60, 100, 150... and that is multiplied by the combo.
     The combo goes up with every piece that clears and ends after three pieces without a clear. */
  const CAP = 8, points = (cells, n, combo) => cells + 5 * n * (n + 1) * Math.min(CAP, Math.max(1, combo));
  /* b board, r random state, t the three places of the tray (-1 = used), n pieces placed, ln lines cleared, cb combo now, cold pieces since the last clear, top highest combo */
  function create(seed) { const b = Array(64).fill(0), d = deal(b, seed >>> 0); return { b, r: d.r, t: d.t, score: 0, n: 0, ln: 0, cb: 0, cold: 0, top: 0, over: 0, paid: 0 }; }
  // Puts piece `slot` of the tray at column x, row y. Returns null if it does not fit.
  function play(g, slot, x, y) {
    const p = g.t[slot]; if (g.over || g.paid || !(p >= 0) || !fits(g.b, p, x, y)) return null;
    const full = put(g.b, p, x, y), l = lines(full), b = l.n ? full.map((v, i) => l.rows.includes(i >> 3) || l.cols.includes(i % 8) ? 0 : v) : full;
    const cold = l.n ? 0 : g.cold + 1, cb = l.n ? g.cb + 1 : cold >= 3 ? 0 : g.cb, gain = points(PIECES[p].cells.length, l.n, cb);
    let t = g.t.map((v, i) => i === slot ? -1 : v), r = g.r; const dealt = t.every(v => v < 0); if (dealt) ({ t, r } = deal(b, r));
    return { g: { ...g, b, r, t, score: g.score + gain, n: g.n + 1, ln: g.ln + l.n, cb, cold, top: Math.max(g.top, cb), over: t.some(v => canPlace(b, v)) ? 0 : 1 }, full, cells: cover(p, x, y), rows: l.rows, cols: l.cols, lines: l.n, gain, dealt };
  }
  // Lines are the work, the score adds what combos were worth. Nothing for a game that ended before 5 lines or was dropped before 25.
  function reward(g) { if (g.ln < (g.over ? 5 : 25)) return { xp: 0, coins: 0 }; const xp = Math.round(g.ln * 2.5 + g.score / 25); return { xp, coins: xp * 2 }; }
  return { PIECES, CAP, rnd, deal, solve, fits, canPlace, lines, preview, points, create, play, reward };
})();
if (typeof module !== 'undefined') module.exports = TS;
