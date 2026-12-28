/* Twofold rules as pure functions. A board is 16 numbers, row by row, 0 = empty. Nothing here touches the page or Math.random. */
const TF = (() => {
  // mulberry32: takes the state, gives [value in 0..1, next state]
  const rnd = s => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return [((t ^ t >>> 14) >>> 0) / 4294967296, s]; };
  // cells of line i, starting at the wall the tiles move to
  const cell = { left: (i, k) => i * 4 + k, right: (i, k) => i * 4 + 3 - k, up: (i, k) => k * 4 + i, down: (i, k) => (3 - k) * 4 + i };
  // moves: every tile as { f: from, t: to, m: 1 if it merges there }
  function slide(b, dir) {
    const out = Array(16).fill(0), moves = [], at = cell[dir]; let gain = 0, changed = false;
    for (let i = 0; i < 4; i++) {
      let n = 0, open = false; // open: the last placed tile may still merge
      for (let k = 0; k < 4; k++) {
        const f = at(i, k), v = b[f]; if (!v) continue;
        if (open && out[at(i, n - 1)] === v) { const t = at(i, n - 1); out[t] = v * 2; gain += v * 2; open = false; moves.push({ f, t, m: 1 }); moves.find(m => m.t === t).m = 1; changed = true; }
        else { const t = at(i, n++); out[t] = v; open = true; moves.push({ f, t, m: 0 }); if (f !== t) changed = true; }
      }
    }
    return { b: out, gain, moves, changed };
  }
  function spawn(b, r) {
    const free = b.flatMap((v, i) => v ? [] : [i]); let a, c; [a, r] = rnd(r); [c, r] = rnd(r);
    const at = free[Math.floor(a * free.length)], o = b.slice(); o[at] = c < .9 ? 2 : 4; return { b: o, r, at };
  }
  const canMove = b => b.some((v, i) => !v || (i % 4 < 3 && b[i + 1] === v) || (i < 12 && b[i + 4] === v));
  const top = b => Math.max(...b);
  function create(seed) {
    const a = spawn(Array(16).fill(0), seed >>> 0), c = spawn(a.b, a.r);
    return { b: c.b, r: c.r, score: 0, mv: 0, won: 0, seen: 0, over: 0, undone: 0, paid: 0, prev: null };
  }
  // One move. Returns null when nothing on the board changes (then no tile appears either).
  function play(g, dir) {
    if (g.over || g.paid) return null;
    const s = slide(g.b, dir); if (!s.changed) return null;
    const n = spawn(s.b, g.r), won = g.won || top(n.b) >= 2048 ? 1 : 0;
    const prev = g.undone ? null : { b: g.b, r: g.r, score: g.score, mv: g.mv, won: g.won, seen: g.seen };
    return { g: { ...g, b: n.b, r: n.r, score: g.score + s.gain, mv: g.mv + 1, won, over: canMove(n.b) ? 0 : 1, prev }, moves: s.moves, at: n.at, gain: s.gain };
  }
  // One undo per game. The random state goes back too, so the same move brings the same tile.
  const canUndo = g => !!g.prev && !g.undone && !g.paid;
  const undo = g => canUndo(g) ? { ...g, ...g.prev, over: 0, undone: 1, prev: null } : null;
  // Grows faster than the score, so a good game beats many careless ones. Games dropped before a 256 tile pay nothing.
  function reward(g) {
    const t = top(g.b); if (t < 128 || (!g.over && t < 256)) return { xp: 0, coins: 0 };
    const xp = Math.max(1, Math.round(g.score * g.score / (g.score + 8000) / 16)); return { xp, coins: xp * 2 + (g.won ? 500 : 0) };
  }
  return { rnd, slide, spawn, canMove, top, create, play, canUndo, undo, reward };
})();
if (typeof module !== 'undefined') module.exports = TF;
