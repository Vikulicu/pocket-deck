/* Glyph rules as pure functions. Nothing here touches the page or Math.random; the time and the seed are passed in.
   Marks are a string of five digits: 2 = right place, 1 = elsewhere in the word, 0 = not (or no longer) in it.
   Answers are stored as they are spelled, guesses without diacritics: ă and â count as a, î as i, ș as s, ț as t. */
const GL = (() => {
  const LEN = 5, TRIES = 6, DAY1 = 20815, KEEP = 60; // DAY1: 28 December 2026 counted in days from 1970, the first daily word
  const plain = s => s.toLowerCase().replace(/[ăâ]/g, 'a').replace(/î/g, 'i').replace(/[șş]/g, 's').replace(/[țţ]/g, 't');
  // Exact letters first, then the others from left to right as long as the answer still has some of that letter left
  function mark(guess, answer) {
    const g = plain(guess), a = plain(answer), left = {}, o = Array(LEN).fill(0);
    for (let i = 0; i < LEN; i++) if (g[i] === a[i]) o[i] = 2; else left[a[i]] = (left[a[i]] || 0) + 1;
    for (let i = 0; i < LEN; i++) if (!o[i] && left[g[i]]) { o[i] = 1; left[g[i]]--; }
    return o.join('');
  }
  // the best thing known about every letter tried so far
  function letters(guesses, answer) { const o = {}; for (const w of guesses) { const m = mark(w, answer); for (let i = 0; i < LEN; i++) o[w[i]] = Math.max(o[w[i]] || 0, +m[i]); } return o; }

  const rng = s => () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  /* ---------- the day in Bucharest, whatever the phone's own time zone ---------- */
  const zone = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Bucharest', year: 'numeric', month: '2-digit', day: '2-digit' });
  const day = now => { const p = {}; for (const x of zone.formatToParts(now)) p[x.type] = +x.value; return Date.UTC(p.year, p.month - 1, p.day) / 864e5; };
  // milliseconds until the next word. Looks for the change itself, so days of 23 and 25 hours come out right.
  function untilNext(now) { const d = day(now); let a = now, b = now + 26 * 36e5; while (b - a > 1) { const m = Math.floor((a + b) / 2); if (day(m) === d) a = m; else b = m; } return b - now; }
  // Every word once in a fixed order, then the same order again
  const orders = new Map();
  function daily(list, d) { let o = orders.get(list); if (!o) { const r = rng(list.length * 7919 + 41); o = list.slice(); for (let i = o.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; } orders.set(list, o); } return o[(((d - DAY1) % o.length) + o.length) % o.length]; }
  // a practice word that is not in skip
  function pick(list, seed, skip = []) { const r = rng(seed); let w; for (let i = 0; i < 200; i++) { w = list[Math.floor(r() * list.length)]; if (!skip.includes(w)) break; } return w; }

  /* ---------- a game as it is saved ----------
     a = the answer, kept so that a newer word list cannot change a running game; g = guesses; t = letters typed so far; day = 0 for practice; over: 1 solved, 2 not */
  const create = (a, day = 0) => ({ a, day, g: [], t: '', over: 0, paid: 0 });
  function type(s, c) { const l = plain(c); return s.over || s.t.length >= LEN || !/^[a-z]$/.test(l) ? null : { ...s, t: s.t + l }; }
  const erase = s => s.over || !s.t ? null : { ...s, t: s.t.slice(0, -1) };
  // known(word) says if a word is accepted. Gives {g} or {err: 'short' | 'unknown' | 'again' | 'over'}
  function enter(s, known) {
    if (s.over) return { err: 'over' }; if (s.t.length < LEN) return { err: 'short' }; if (s.g.includes(s.t)) return { err: 'again' }; if (!known(s.t)) return { err: 'unknown' };
    const g = s.g.concat(s.t); return { g: { ...s, g, t: '', over: s.t === plain(s.a) ? 1 : g.length === TRIES ? 2 : 0 } };
  }
  // A daily word pays by how few tries it took, and a little when all six were used without finding it. Practice pays a tenth, and only when solved.
  function reward(s) { if (!s.over) return { xp: 0, coins: 0 }; const x = s.over === 1 ? [400, 360, 320, 280, 240, 200][s.g.length - 1] : s.day ? 40 : 0, xp = s.day ? x : x / 10; return { xp, coins: xp * 2 }; }
  // Days in a row with a solved daily word; either language counts, both on one day count once. An older word finished late changes nothing.
  function streak(n, last, d) { return d <= last ? n : d === last + 1 ? n + 1 : 1; }
  const alive = (n, last, today) => last >= today - 1 ? n : 0;
  // What gets copied: no letters, and the shapes differ as well as the colours
  function share(s, lang, link) { return 'Glyph ' + lang.toUpperCase() + (s.day ? ' #' + (s.day - DAY1 + 1) : ' practice') + ' ' + (s.over === 1 ? s.g.length : 'X') + '/' + TRIES + '\n' + s.g.map(w => [...mark(w, s.a)].map(m => ['⬛', '🟪', '🟢'][m]).join('')).join('\n') + (link ? '\n' + link : ''); }

  /* ---------- word lists in the built file: answers one after the other, guesses as "ab" + the endings of all words that start with ab ---------- */
  const pack = (answers, guesses) => { const m = new Map(); for (const w of guesses) m.set(w.slice(0, 2), (m.get(w.slice(0, 2)) || '') + w.slice(2)); return { a: answers.join(''), g: [...m].map(x => x.join('')).join(',') }; };
  const unpack = p => ({ answers: p.a.match(/.{5}/gu) || [], guesses: new Set(p.g.split(',').flatMap(x => x.slice(2).match(/.{3}/g).map(e => x.slice(0, 2) + e))) });
  return { LEN, TRIES, DAY1, KEEP, plain, mark, letters, day, untilNext, daily, pick, create, type, erase, enter, reward, streak, alive, share, pack, unpack };
})();
if (typeof module !== 'undefined') module.exports = GL;
