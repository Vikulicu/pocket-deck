/* Sweep rules as pure functions. Cells are numbered row by row. Nothing here touches the page, the clock or Math.random.
   Game: m = mine cells (null until the first tap), s = per cell 0 closed, 1 open, 2 flag. */
const SW = (() => {
  const LEVELS = [{ name: 'Easy', w: 9, h: 9, n: 10, rate: 2, par: 60 }, { name: 'Medium', w: 16, h: 16, n: 40, rate: 2.6, par: 240 }, { name: 'Hard', w: 30, h: 16, n: 99, rate: 3.5, par: 600 }];
  // mulberry32 as a function that keeps its own state
  const rng = s => () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const cache = {};
  // neighbours of every cell
  const around = (w, h) => cache[w + 'x' + h] || (cache[w + 'x' + h] = Array.from({ length: w * h }, (_, i) => { const x = i % w, y = i / w | 0, o = []; for (let b = y - 1; b <= y + 1; b++) for (let a = x - 1; a <= x + 1; a++) if (a >= 0 && b >= 0 && a < w && b < h && (a !== x || b !== y)) o.push(b * w + a); return o; }));
  // -1 for a mine, else how many touch the cell
  function numbers(w, h, m) { const v = Array(w * h).fill(0), nb = around(w, h); for (const i of m) for (const j of nb[i]) v[j]++; for (const i of m) v[i] = -1; return v; }
  function create(lv, seed, fair) { const l = LEVELS[lv]; return { lv, w: l.w, h: l.h, n: l.n, seed: seed >>> 0, fair: fair ? 1 : 0, m: null, s: Array(l.w * l.h).fill(0), t: 0, over: 0, hit: -1, paid: 0 }; }
  // n random mines, none on or next to the first cell
  function scatter(w, h, n, first, r) { const no = new Set([first, ...around(w, h)[first]]), c = []; for (let i = 0; i < w * h; i++) if (!no.has(i)) c.push(i); for (let i = 0; i < n; i++) { const j = i + Math.floor(r() * (c.length - i)); [c[i], c[j]] = [c[j], c[i]]; } return c.slice(0, n).sort((a, b) => a - b); }

  /* Plays a board by logic only: single numbers, pairs of numbers that share cells, and the total mine count. k: 0 unknown, 1 open, 2 mine. */
  function solve(w, h, m, first) {
    const nb = around(w, h), v = numbers(w, h, m), k = new Uint8Array(w * h); let open = 0, mines = 0, work = [];
    const show = i => { const q = [i]; while (q.length) { const c = q.pop(); if (k[c]) continue; k[c] = 1; open++; work.push(c); for (const j of nb[c]) if (k[j] === 1) work.push(j); if (!v[c]) for (const j of nb[c]) if (!k[j]) q.push(j); } };
    const mark = i => { if (k[i]) return; k[i] = 2; mines++; for (const j of nb[i]) if (k[j] === 1) work.push(j); };
    const facts = c => { let need = v[c]; const u = []; for (const j of nb[c]) if (k[j] === 2) need--; else if (!k[j]) u.push(j); return { need, u }; };
    const singles = () => { while (work.length) { const c = work.pop(), { need, u } = facts(c); if (!u.length) continue; if (!need) u.forEach(show); else if (need === u.length) u.forEach(mark); } };
    show(first);
    for (;;) {
      singles(); if (open === w * h - m.length) break;
      let moved = false;
      // a needs p mines, b needs q: if the cells only b has must all be mines, the cells only a has are safe
      for (let a = 0; a < k.length && !moved; a++) if (k[a] === 1 && v[a]) {
        const A = facts(a); if (!A.u.length) continue;
        const ax = a % w, ay = a / w | 0;
        for (let y = Math.max(0, ay - 2); y <= Math.min(h - 1, ay + 2); y++) for (let x = Math.max(0, ax - 2); x <= Math.min(w - 1, ax + 2); x++) {
          const b = y * w + x; if (b === a || k[b] !== 1 || !v[b]) continue; const B = facts(b); if (!B.u.length) continue;
          const onlyB = B.u.filter(c => !A.u.includes(c)); if (onlyB.length === B.u.length || B.need - A.need !== onlyB.length) continue;
          const onlyA = A.u.filter(c => !B.u.includes(c)); if (!onlyA.length && !onlyB.length) continue;
          onlyA.forEach(show); onlyB.forEach(mark); moved = true; break;
        }
        if (moved) break;
      }
      if (moved) continue;
      if (mines === m.length) { for (let i = 0; i < k.length; i++) if (!k[i]) show(i); continue; }
      break;
    }
    return { done: open === w * h - m.length, open, k };
  }
  /* A board that logic alone can clear. Where the solver gets stuck, one mine moves in or out of that spot and the change stays if it gets no worse.
     Yields after every attempt so the caller can stop when its time is up. */
  function* fair(w, h, n, first, seed) {
    const r = rng(seed), nb = around(w, h), any = a => a[Math.floor(r() * a.length)];
    for (;;) {
      let m = scatter(w, h, n, first, r), a = solve(w, h, m, first);
      for (let dull = 0; dull < 60; dull++) {
        if (a.done) return m; yield;
        const mine = new Set(m), un = []; for (let i = 0; i < w * h; i++) if (a.k[i] !== 1) un.push(i);
        const edge = un.filter(i => !a.k[i] && nb[i].some(j => a.k[j] === 1)), x = any(edge.length ? edge : un), other = un.filter(i => mine.has(i) !== mine.has(x)); if (!other.length) break;
        const y = any(other), [from, to] = mine.has(x) ? [x, y] : [y, x], c = m.filter(i => i !== from).concat(to).sort((p, q) => p - q), z = solve(w, h, c, first);
        if (z.open > a.open) dull = -1; if (z.open >= a.open) { m = c; a = z; }
      }
      yield;
    }
  }

  // Puts the mines down for the first tap. more() says if there is time left for a fair board; without one the board may need a guess (fair becomes 0).
  function lay(g, first, more = () => true) {
    if (g.m) return g;
    if (g.fair) { const it = fair(g.w, g.h, g.n, first, g.seed); for (;;) { const x = it.next(); if (x.done) return { ...g, m: x.value }; if (!more()) break; } }
    return { ...g, fair: 0, m: scatter(g.w, g.h, g.n, first, rng(g.seed)) };
  }
  const live = g => !!g.m && !g.over;
  // Opens cells, spreading from every zero. Flags stay shut. Gives the new game and the cells in the order they opened.
  function reveal(g, cells) {
    const v = numbers(g.w, g.h, g.m), nb = around(g.w, g.h), s = g.s.slice(), out = [], q = cells.slice(); let hit = -1;
    for (let p = 0; p < q.length; p++) { const c = q[p]; if (s[c]) continue; if (v[c] < 0) { if (hit < 0) hit = c; continue; } s[c] = 1; out.push(c); if (!v[c]) for (const j of nb[c]) if (!s[j]) q.push(j); }
    let over = hit >= 0 ? 2 : 0; if (!over && s.reduce((a, x) => a + (x === 1), 0) === g.w * g.h - g.n) { over = 1; for (const i of g.m) s[i] = 2; }
    return { g: { ...g, s, over, hit }, cells: out };
  }
  const open = (g, i) => live(g) && g.s[i] === 0 ? reveal(g, [i]) : null;
  const flag = (g, i) => { if (g.over || !g.m || g.s[i] === 1) return null; const s = g.s.slice(); s[i] = s[i] ? 0 : 2; return { g: { ...g, s }, cells: [i] }; };
  // Tap on an open number: opens the rest around it once it has as many flags as it says. Wrong flags lose the game.
  function chord(g, i) {
    if (!live(g) || g.s[i] !== 1) return null; const nb = around(g.w, g.h)[i], v = nb.filter(j => g.m.includes(j)).length, shut = nb.filter(j => !g.s[j]);
    return v && shut.length && nb.filter(j => g.s[j] === 2).length === v ? reveal(g, shut) : null;
  }
  const left = g => g.n - g.s.reduce((a, x) => a + (x === 2), 0);
  // The fewest taps that clear the board, and how many of them are done: an honest measure of the work.
  function effort(g) {
    if (!g.m) return { all: 0, done: 0 }; const v = numbers(g.w, g.h, g.m), nb = around(g.w, g.h), seen = new Set(); let all = 0, done = 0; const add = i => { all++; if (g.s[i] === 1) done++; };
    for (let i = 0; i < v.length; i++) if (!v[i] && !seen.has(i)) { add(i); const q = [i]; seen.add(i); while (q.length) for (const j of nb[q.pop()]) if (!seen.has(j)) { seen.add(j); if (!v[j]) q.push(j); } }
    for (let i = 0; i < v.length; i++) if (v[i] > 0 && !seen.has(i)) add(i);
    return { all, done };
  }
  // A win pays for the work, up to half more when fast. A loss pays a fifth of what was done, from half the board on. A dropped game pays nothing.
  function reward(g) {
    if (!g.over) return { xp: 0, coins: 0 }; const l = LEVELS[g.lv], e = effort(g); let xp = 0;
    if (g.over === 1) xp = e.all * l.rate * (1 + .5 * Math.max(0, 1 - g.t / 1000 / l.par)); else if (e.done >= 10 && e.done * 2 >= e.all) xp = e.done * l.rate / 5;
    xp = Math.round(xp); return { xp, coins: xp * 2 };
  }
  return { LEVELS, rng, around, numbers, create, scatter, solve, fair, lay, open, flag, chord, left, effort, reward };
})();
if (typeof module !== 'undefined') module.exports = SW;
