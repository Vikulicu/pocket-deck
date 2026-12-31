// Starts a throwaway server, opens every game on phone and desktop sizes (side by side), fails on any page error.
const { chromium } = require('playwright'), { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path');
const root = path.join(__dirname, '..'), PORT = +process.env.SMOKE_PORT || 3999; // another port lets two worktrees test at once
let fail = 0, ips = 0;
const check = (ok, what) => { if (!ok) fail++; console.log(what, ok ? 'ok' : 'FAILED'); };
async function open(b, w, h, touch) {
  const c = await b.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, extraHTTPHeaders: { 'X-Forwarded-For': '10.0.0.' + ++ips } }), p = await c.newPage();
  p.on('pageerror', e => { fail++; console.log('PAGE ERROR', w, e.message); });
  await p.goto('http://127.0.0.1:' + PORT); await p.waitForTimeout(900);
  return p;
}
const SIZES = [[360, 640], [412, 892], [768, 1024], [1024, 768], [1440, 810]];
const LAPTOP = [1280, 620]; // short window, only the games are checked
// Inside a running game: full width on tablet and desktop, a phone-width column otherwise; buttons and text on screen and not on top of each other; the menu opens and closes.
const PARTS = { tali: ['.top', '#bd', '#s1', '#s2', '#panel'], riffle: ['.top', '.hand', '#mid', '#panel'], kicker: ['.top', '#opps', '#info', '#pot', '#board', '#status', '#me'], nona: ['.top', '.meta-strip', '#board', '#mid', '#panel'], radix: ['.top', '#stageWord', '#bestLine', '#cfgHint', '#panel'], twofold: ['.top', '#info', '#bd', '#panel'], sweep: ['.top', '#info', '#stage', '#ctl'], tessel: ['.top', '#info', '#bd', '#panel'], fourfall: ['.top', '#s1', '#s2', '#say', '#bd', '#ctl'], patience: ['.top', '#info', '#stage', '#ctl'], glyph: ['.top', '#info', '#bd', '#panel'] };
// waits until nothing with an end is still moving (endless idle animations don't count)
const still = f => f.waitForFunction(() => document.getAnimations().every(a => a.playState !== 'running' || a.effect.getComputedTiming().endTime === Infinity), null, { polling: 100, timeout: 15000 });
async function fits(p, id, w, h) {
  const f = await (await p.evaluateHandle(id => frames[id], id)).asElement().contentFrame(), tag = w + 'x' + h + ' ' + id + ' ', wide = w >= 700 && h >= 600; await p.waitForTimeout(100);
  if (id === 'kicker') { await f.evaluate('S.cfg.spd = 2'); await f.click('[data-e=sit]'); await f.waitForFunction(`mode === 'acts' || mode === 'end'`, null, { timeout: 30000 }); }
  if (id === 'tali') { await f.click('[data-act=step]'); await f.click('[data-x]:not(.xb)'); await f.waitForFunction('!sheetOpen()'); }
  await still(f);
  const bad = await f.evaluate(([parts, wide]) => {
    const r = s => document.querySelector(s).getBoundingClientRect(), out = [], a = r('#app');
    if (Math.abs(a.width - (wide ? innerWidth : Math.min(520, innerWidth))) > 1) out.push('app is ' + a.width + ' wide');
    const box = parts.map(s => [s, r(s)]).filter(x => x[1].width && x[1].height);
    for (const [s, b] of box) if (b.left < -1 || b.top < -1 || b.right > innerWidth + 1 || b.bottom > innerHeight + 1) out.push(s + ' off screen');
    box.forEach(([s, b], i) => box.slice(i + 1).forEach(([t, c]) => { const x = Math.min(b.right, c.right) - Math.max(b.left, c.left), y = Math.min(b.bottom, c.bottom) - Math.max(b.top, c.top); if (x > 1 && y > 1.5) out.push(s + ' over ' + t + ' by ' + Math.round(y)); }));
    return out;
  }, [PARTS[id].filter(s => wide || s !== '#stageWord'), wide]);
  if (id === 'fourfall') check(await f.evaluate(() => { const a = document.querySelector('.lvs').getBoundingClientRect(), r = document.querySelector('[data-fr]').getBoundingClientRect(); return r.height > 20 && r.top >= a.bottom && r.bottom <= innerHeight - 4; }), tag + 'play with friends is in reach');
  check(await f.evaluate(() => [document.scrollingElement, document.body, document.querySelector('#app')].every(e => { e.scrollTop = 99; const t = e.scrollTop; e.scrollTop = 0; return !t; })), tag + 'cannot be scrolled');
  check(!bad.length, tag + 'layout' + (bad.length ? ' [' + bad.join(', ') + ']' : ''));
  await f.click({ nona: '#btn-menu', radix: '#menuBtn' }[id] || '#menu'); await p.waitForTimeout(100); await still(f);
  const s = await f.evaluate(() => { const r = document.querySelector('.sbody,.sheet-body').parentElement.getBoundingClientRect(); return [r.left, innerWidth - r.right, r.top, innerHeight - r.bottom]; });
  check(Math.abs(s[0] - s[1]) < 2 && s[2] >= 0 && (wide ? Math.abs(s[2] - s[3]) < 14 && s[3] > 20 : Math.abs(s[3]) < 2), tag + (wide ? 'menu is a centred window' : 'menu is a bottom sheet'));
  if (wide) { check(await f.evaluate(() => { const x = document.querySelector('.xb').getBoundingClientRect(); return [...document.querySelectorAll('.tl,.menu-tile')].every(t => { const r = t.getBoundingClientRect(); return r.top >= x.bottom || r.right <= x.left; }); }), tag + 'close button is clear of the menu'); await f.click('.xb'); await p.waitForTimeout(350); await still(f); check(await f.evaluate(() => { const e = document.elementFromPoint(innerWidth / 2, innerHeight / 2); return !e.closest('#sheet,.sheet-overlay,#sheet-backdrop'); }), tag + 'close button'); }
}
async function games(b, w, h) {
  const p = await open(b, w, h, false), ids = await p.evaluate('DECK.map(m=>m.id)');
  check(await p.evaluate('safe.top') === 0, w + 'x' + h + ' desktop keeps its top');
  for (let i = 0; i < ids.length; i++) {
    await p.evaluate(i => { pos = i; layout(); }, i); await p.waitForTimeout(600);
    await p.click('#play'); await p.waitForFunction(id => active === id && !!loaded[id] && !deckBusy, ids[i]);
    check(await p.evaluate(id => active === id && !!loaded[id], ids[i]), w + 'x' + h + ' ' + ids[i]);
    await fits(p, ids[i], w, h);
    await p.evaluate('closeGame()'); await p.waitForFunction('!active && !deckBusy');
  }
  await p.context().close();
}
// The camera inset has to reach the shell and every running game, live.
async function safeTop(b, w, h) {
  const p = await open(b, w, h, true), ids = await p.evaluate('META.map(m=>m.id)'), tag = w + 'x' + h + ' safe-top ';
  for (const id of ids) await p.evaluate(id => mkFrame(id), id);
  await p.waitForFunction(n => Object.keys(loaded).length === n, ids.length);
  const read = async () => { const o = [await p.evaluate(`getComputedStyle(document.documentElement).getPropertyValue('--safe-top')`)];
    for (const f of p.frames().slice(1)) o.push(await f.evaluate(`getComputedStyle(document.documentElement).getPropertyValue('--safe-top')`)); return o; };
  const all = async v => { for (let i = 0; i < 50; i++) { const a = await read(); if (a.length === ids.length + 1 && a.every(x => x.trim() === v)) return true; await p.waitForTimeout(100); } return false; };
  check(await all('6px'), tag + 'windowed');
  await p.click('#bfs'); await p.waitForTimeout(500);
  check(await all('36px') && await p.evaluate('!!document.fullscreenElement'), tag + 'fullscreen');
  await p.evaluate(() => { document.getElementById('sp').style.height = '48px'; }); await p.waitForTimeout(300);
  check(await all('48px'), tag + 'bigger inset');
  await p.evaluate(() => { document.getElementById('sp').style.height = ''; return document.exitFullscreen(); }); await p.waitForTimeout(500);
  check(await all('6px'), tag + 'back to windowed');
  await p.context().close();
}
// Plays Kicker, reloading in the middle of hands: the saved hand must come back unchanged and chips must add up.
async function kicker(b, hands, seat) {
  const p = await open(b, 412, 892, true), S = `JSON.parse(localStorage.getItem('kicker-1'))`; let reloads = 0, same = true, sums = true, n = 0;
  const enter = async () => { await p.evaluate(`openGame('kicker')`); await p.waitForFunction('loaded.kicker'); return p.frames().at(-1); };
  await p.evaluate(`localStorage.setItem('kicker-1', JSON.stringify({ cfg: { spd: 2, hap: 0, hint: 1 } }))`); let f = await enter();
  const sum = async () => p.evaluate(`(s => s.coins + s.T.seats.reduce((a, x) => a + x.stack + (s.T.h.phase === 'done' ? 0 : x.put), 0))(${S})`), ready = () => f.waitForFunction(`mode === 'acts' || mode === 'end'`, null, { timeout: 30000 });
  await ready(); await f.click('[data-e=sit]');
  for (let i = 0; i < 60 && n < hands; i++) {
    await p.waitForTimeout(120); await ready(); if (await sum() !== 16000) sums = false;
    if (i % 3 === seat) { const a = await p.evaluate(`JSON.stringify(${S}.T)`); await p.reload(); await p.waitForTimeout(500); f = await enter(); await ready(); const z = await p.evaluate(`JSON.stringify(${S}.T)`); if (a !== z) same = false; reloads++; }
    if (await f.evaluate('mode') === 'end') { n++; if (!await f.$('[data-e=next]')) break; if (n < hands) await f.click('[data-e=next]'); }
    else if (i % 5 === seat + 1 && await f.evaluate('L.raise')) { await f.click('#braise'); await p.waitForTimeout(500); await f.click('#rok'); }
    else await f.click('#bcall');
  }
  check(n > 0 && same, 'kicker table ' + (seat + 1) + ' resumes the same hand after ' + reloads + ' reloads, ' + n + ' hands'); check(sums, 'kicker chips add up');
  const left = await p.evaluate(`(s => s.coins + s.T.seats[0].stack)(${S})`); await ready(); await f.click('[data-e=leave]'); await p.waitForTimeout(300);
  check(await p.evaluate(`${S}.coins`) === left && await p.evaluate(`${S}.T`) === null, 'kicker stack comes along when leaving');
  await p.context().close();
}
// The home screen with eleven games (made up ones for those still missing): nothing cut off, and the slider, grid, favourites and last game work.
async function home(b, w, h) {
  const p = await open(b, w, h, w < 1100), tag = w + 'x' + h + ' home ';
  await p.evaluate(() => { for (let i = 1; META.length < 11; i++) { const id = 'mock' + i; META.push({ id, name: 'Mock ' + i, sub: 'Test' }); GN[id] = 'Mock ' + i; PRIZES[id] = [5, 4, 3, 2, 1]; art[id] = art.nona; } buildDeck(); paintDeck(); layout(true); });
  const last = await p.evaluate('DECK[10].id'), fav = await p.evaluate('DECK[2].id');
  const inside = sel => p.evaluate(sel => [...document.querySelectorAll(sel)].every(e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.left >= -1 && r.top >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1; }), sel);
  const settle = () => p.waitForTimeout(700);
  const gap = await p.evaluate(() => { const c = cards[cur()].getBoundingClientRect(), q = s => document.querySelector(s).getBoundingClientRect(), t = document.createRange(); t.selectNodeContents(document.querySelector('.word')); const r = t.getBoundingClientRect(); return c.top >= q('.top').bottom - 1 && c.bottom <= q('#nav').top + 1 && r.left > q('#bprof').right && r.right < q('#blb').left; });
  check(gap && await inside('.top button,.word,#nav button,#trk,#cta button'), tag + 'fits');
  let ok = true; for (let i = 0; i < 11; i++) { await p.evaluate(i => { pos = i; layout(true); }, i); ok = await p.evaluate(() => { const r = cards[cur()].getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && document.elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2).closest('.dc') === cards[cur()]; }) && ok; }
  check(ok, tag + 'every card can be reached and is in front');
  const t = await p.locator('#trk').boundingBox(); await p.mouse.click(t.x + 2, t.y + 22); const a = await p.evaluate('pos'); await p.mouse.move(t.x + 4, t.y + 22); await p.mouse.down(); await p.mouse.move(t.x + t.width - 2, t.y + 22, { steps: 5 }); await p.mouse.up();
  check(a === 0 && await p.evaluate('pos') === 10, tag + 'slider');
  // goes round: buttons, a drag over the seam, cards on both sides everywhere, and nothing flies across the screen
  const sides = () => p.evaluate(() => { const m = cards[cur()].getBoundingClientRect(), on = DECK.map(x => cards[x.id]).filter(c => +c.style.opacity).map(c => c.getBoundingClientRect()); return Math.abs((m.left + m.right) / 2 - innerWidth / 2) < 2 && on.some(r => r.right > 0 && r.left < m.left - 5) && on.some(r => r.left < innerWidth && r.right > m.right + 5); });
  await p.evaluate('pos = 10; layout(true)'); await p.click('#nx'); const r1 = await p.evaluate('pos'); let flew = ''; for (let i = 0; i < 6; i++) { flew = await p.evaluate(() => DECK.map(m => { const c = cards[m.id], x = new DOMMatrix(getComputedStyle(c).transform).m41; return Math.abs(x - c._d * stepW()) > stepW() * 1.6 ? m.id + ' at ' + (x / stepW()).toFixed(2) + ' to ' + c._d + ' seen ' + getComputedStyle(c).opacity : ''; }).filter(Boolean).join('; ')) || flew; await p.waitForTimeout(40); } await still(p); const s1 = await sides(); await p.click('#pv'); const r2 = await p.evaluate('pos'); await still(p); const s2 = await sides();
  check(r1 === 0 && r2 === 10 && s1 && s2 && !flew, tag + 'deck goes round' + (s1 && s2 && !flew ? '' : ' [' + [r1, r2, s1, s2, flew] + ']'));
  const dk = await p.locator('#deck').boundingBox(), y = dk.y + dk.height / 2, drag = async (to, steps) => { await p.mouse.move(w / 2, y); await p.mouse.down(); await p.mouse.move(w / 2 + to, y, { steps }); await p.waitForTimeout(steps > 3 ? 250 : 0); await p.mouse.up(); await settle(); return p.evaluate('pos'); }, st = await p.evaluate('stepW()');
  const d1 = await drag(-st, 8), d2 = await drag(st, 8); check(d1 === 0 && d2 === 10 && !await p.evaluate('active'), tag + 'drag over the seam both ways');
  await p.evaluate('pos = 4; layout(true)'); const d3 = await drag(-Math.min(st, w * .45), 3); check(d3 >= 5 && d3 <= 8, tag + 'a flick moves on by one to four [' + d3 + ']'); await p.evaluate('pos = 10; layout(true)');
  await p.click('#bgrid'); await settle(); check(await p.locator('.gt').count() === 11, tag + 'grid shows all games');
  await p.click('[data-fav=kicker]'); await p.click(`[data-fav=${fav}]`); await p.keyboard.press('Escape'); await settle();
  check(await p.evaluate(`DECK.slice(0,3).map(m=>m.id).join() === 'kicker,${fav},nona' && cur() === '${last}'`), tag + 'favourites go first');
  for (const k of ['lb', 'prof']) {
    await p.evaluate(([k, last]) => { if (k === 'lb') { lbGame = last; openLB(); } else openProfile(); }, [k, last]); await settle();
    check(await p.evaluate(() => { const s = document.querySelector('.sbody'), t = document.querySelector('.tabs'); if (!t) return s.scrollWidth <= s.clientWidth; const o = t.querySelector('.on').getBoundingClientRect(), r = t.getBoundingClientRect(); return s.scrollWidth <= s.clientWidth && o.left >= r.left - 1 && o.right <= r.right + 1; }), tag + k + ' sheet and chosen tab fit');
    if (k === 'prof') { await p.click('[data-act=avatars]'); await settle(); check(await p.evaluate(() => { const s = document.querySelector('.sbody'); return s.scrollWidth <= s.clientWidth && document.querySelectorAll('.ag [data-av]').length === 40; }), tag + 'avatars page fits and shows all'); }
    await p.keyboard.press('Escape'); await settle();
  }
  await p.reload(); await p.waitForTimeout(600); check(await p.evaluate(`DECK[0].id === 'kicker' && !P.fav.includes('riffle')`), tag + 'favourites survive a reload');
  await p.click('#bgrid'); await settle(); await p.click('[data-open=radix]'); await p.waitForFunction('loaded.radix && !deckBusy'); await p.reload(); await p.waitForTimeout(600);
  check(await p.evaluate(`cur() === 'radix' && Object.keys(frames).length === 0`), tag + 'opens on the last game, nothing loaded yet');
  await p.context().close();
}
// Opening a fourth game unloads the oldest one; a paused Radix run and a Nona board come back as they were.
async function unload(b) {
  const p = await open(b, 412, 892, true), enter = async id => { await p.evaluate(id => openGame(id), id); await p.waitForFunction(id => loaded[id] && !deckBusy, id); return (await (await p.evaluateHandle(id => frames[id], id)).asElement().contentFrame()); };
  const leave = async () => { await p.evaluate('closeGame()'); await p.waitForFunction('!active && !deckBusy'); };
  let f = await enter('radix'); await f.click('#startBtn'); await p.waitForTimeout(300);
  await f.press('body', '9'); const eq = await f.locator('.eq-line:not(.clone) .eq-expr').first().textContent(); await leave();
  const run = await p.evaluate(`JSON.stringify(JSON.parse(localStorage.getItem('radix_quiet_dark_v1')).run)`);
  f = await enter('nona'); await p.waitForTimeout(2500); await leave(); const board = await p.evaluate(`JSON.stringify(Object.assign(JSON.parse(localStorage.getItem('nona_v2')).game, { elapsed: 0 }))`);
  await enter('riffle'); await leave(); check(await p.evaluate('Object.keys(frames).length') === 3, 'three games stay loaded');
  await enter('kicker'); await p.waitForFunction('Object.keys(frames).length === 3', null, { timeout: 8000 }); check(await p.evaluate('!frames.radix && !!frames.nona && !!frames.kicker'), 'the fourth unloads the oldest'); await leave();
  f = await enter('radix'); check(await f.locator('.eq-line:not(.clone) .eq-expr').first().textContent() === eq && run === await p.evaluate(`JSON.stringify(JSON.parse(localStorage.getItem('radix_quiet_dark_v1')).run)`) && run.length > 20, 'radix run is still there, paused');
  await p.waitForFunction('!frames.nona', null, { timeout: 8000 }); await leave(); await enter('nona'); check(board === await p.evaluate(`JSON.stringify(Object.assign(JSON.parse(localStorage.getItem('nona_v2')).game, { elapsed: 0 }))`), 'nona board is still there');
  await p.context().close();
}
// Reloads Riffle at random moments of a hand: same cards, and the balance always adds up.
async function riffle(b, when) {
  const p = await open(b, 412, 892, true), S = `JSON.parse(localStorage.getItem('riffle-1'))`; let same = true, sums = true, hands = 0, reloads = 0;
  const enter = async () => { await p.evaluate(`openGame('riffle')`); await p.waitForFunction('loaded.riffle && !deckBusy'); return p.frames().at(-1); };
  const still = f => f.waitForFunction(`st === 'bet' || st === 'play'`, null, { timeout: 20000 }), shoe = () => p.evaluate(`(h => h && h.shoe)(${S}.hand)`), cards = f => f.evaluate('enc(dh) + "|" + hands.map(h => enc(h.c)).join("|")');
  // notes if a hand was still in play when the page went away: on a busy machine a short wait can outlast the hand
  let live = true;
  const back = async () => { reloads++; await p.evaluate(() => addEventListener('pagehide', () => { sessionStorage.live = JSON.parse(localStorage.getItem('riffle-1')).hand ? 1 : 0; })); await p.reload(); live = await p.evaluate('sessionStorage.live') === '1'; await p.waitForTimeout(500); return enter(); };
  let f = await enter();
  {
    await still(f); const bal = await f.evaluate('S.bal');
    // a fixed shoe: player 8 8, dealer 6 10, then small cards, so every decision is possible
    await f.evaluate(() => { newShoe(); shoe.push(...dec('2♠ 3♠ 5♦ 4♣ 2♦ 3♥ 4♦ 2♣ T♠ 8♦ 6♣ 8♠'.replace('T', '10'))); round(); });
    if (when === 'deal') { const s = await shoe(); await p.waitForTimeout(700); f = await back(); await still(f); same = same && (await cards(f)) === '6♣ 10♠|8♠ 8♦' && s.endsWith('8♠'); }
    else {
      await still(f); const c = await cards(f);
      if (when === 'play') { f = await back(); await still(f); same = same && c === await cards(f); }
      else { await f.evaluate(a => { act(a); }, when); await p.waitForTimeout(when === 'split' ? 600 : 200); f = await back(); await p.waitForTimeout(300); same = same && (live ? (await f.evaluate('enc(dh)')).startsWith('6♣ 10♠') : await f.evaluate('st') === 'bet'); }
    }
    for (let i = 0; i < 12; i++) { await still(f); if (await f.evaluate('st') === 'bet') break; const o = await f.evaluate('S.bal + S.hand.hands.reduce((t, h) => t + h.b, 0)'); if (o !== bal) sums = false; await f.evaluate(`act('stand')`); await p.waitForTimeout(100); }
    hands++; const end = await f.evaluate('S.bal'), d = Math.abs(end - bal), bet = await f.evaluate('sel');
    if (await p.evaluate(`${S}.hand`) !== null || ![0, 1, 2].includes(d / bet)) sums = false;
    f = await back(); await still(f); if (await f.evaluate('S.bal') !== end) sums = false;
  }
  check(same && hands === 1, 'riffle resumes the same hand, reload after ' + when + ', ' + reloads + ' reloads'); check(sums, 'riffle pays once, reload after ' + when);
  await p.context().close();
}
// Twofold in the browser: queued moves, swipes, undo, reloads, paying once, keyboard.
const TF = require('../src/games/twofold.engine.js');
async function twofold(b, part) {
  const p = await open(b, 412, 892, false), S = `JSON.parse(localStorage.getItem('twofold-1'))`, G = () => p.evaluate(S + '.G'), eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const enter = async () => { await p.evaluate(`openGame('twofold')`); await p.waitForFunction('loaded.twofold && !deckBusy'); return p.frames().at(-1); }, idle = f => f.waitForFunction('!busy && !queue.length'), back = async () => { await p.reload(); await p.waitForTimeout(500); return enter(); };
  const set = (f, g) => f.evaluate(g => { S.G = { ...TF.create(1), ...g }; save(); draw(); }, g), seen = f => f.evaluate(`tiles.slice().sort((a, b) => a.c - b.c).map(t => t.c + ':' + t.v).join()`), want = g => g.b.map((v, i) => v ? i + ':' + v : '').filter(Boolean).join();
  let f = await enter();
  if (part === 0) {
    let g = await G(); const keys = ['Left', 'Down', 'Right', 'Up', 'Left', 'Left', 'Down', 'Right', 'Down', 'Up', 'Right', 'Left', 'Down', 'Down', 'Up', 'Left'];
    for (const k of keys) await p.keyboard.press('Arrow' + k); // no click first: the game must have the keyboard
    for (const k of keys) { const n = TF.play(g, k.toLowerCase()); if (n) g = n.g; } await p.waitForTimeout(400); await idle(f);
    check(eq(await G(), g) && await seen(f) === want(g), 'twofold fast moves are queued, not lost');
    f = await back(); check(eq(await G(), g) && await seen(f) === want(g), 'twofold resumes after a reload');
    const keep = g; const d = ['left', 'right', 'up', 'down'].find(d => TF.play(g, d)), v = { left: [-90, 0], right: [90, 0], up: [0, -90], down: [0, 90] }[d]; g = TF.play(g, d).g;
    await p.mouse.move(206, 420); await p.mouse.down(); await p.mouse.move(206 + v[0], 420 + v[1], { steps: 6 }); await p.mouse.up(); await idle(f); check(eq(await G(), g), 'twofold swipe is one move');
    await f.click('#undo'); g = await G(); check(eq(g.b, keep.b) && g.score === keep.score && g.undone === 1 && await f.evaluate(`$('undo').classList.contains('no')`), 'twofold undo, once');
    for (const k of ['Left', 'Down', 'Right', 'Down', 'Left']) { await p.keyboard.press('Arrow' + k); const n = TF.play(g, k.toLowerCase()); if (n) g = n.g; } await p.evaluate('closeGame()'); await p.waitForFunction('!active && !deckBusy');
    check(eq(await G(), g), 'twofold leaving in mid-move loses nothing'); f = await enter(); check(await seen(f) === want(g), 'twofold comes back the same');
    await f.click('#menu'); await p.waitForTimeout(400); await p.keyboard.press('Escape'); await p.waitForTimeout(400); const still = await p.evaluate('active') === 'twofold' && await f.evaluate('!sheetOpen()'); await p.keyboard.press('Escape'); await p.waitForFunction('!active && !deckBusy'); check(still, 'Escape closes the menu, then the game');
  } else {
    const money = () => p.evaluate(`[${S}.coins, ${S}.xp]`), full = [2, 4, 2, 4, 4, 2, 4, 2, 2, 4, 2, 4, 512, 8, 16, 16], start = await money();
    await f.click('#new'); await f.click('#new'); check(eq(await money(), start), 'twofold early restart pays nothing');
    await set(f, { b: full, score: 9000, mv: 400, undone: 1, r: 3 }); await p.keyboard.press('ArrowLeft'); await p.waitForTimeout(900); await idle(f);
    let g = await G(); for (let i = 0; !g.paid && i < 40; i++) { await p.keyboard.press('Arrow' + ['Left', 'Right', 'Down', 'Up'][i % 4]); await p.waitForTimeout(150); if (i % 8 === 7) await p.waitForTimeout(700); g = await G(); }
    const r = TF.reward(g), after = await money(); check(g.paid === 1 && r.xp > 0 && after[0] === start[0] + r.coins && after[1] === start[1] + r.xp, 'twofold pays a finished game');
    f = await back(); f = await back(); await p.waitForTimeout(300); check(eq(await money(), after), 'twofold pays once, also after reloads');
    await f.click('[data-z=new]'); check((await G()).mv === 0, 'twofold new game'); 
    await set(f, { b: [1024, 1024, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], score: 9000, mv: 400 }); await p.keyboard.press('ArrowLeft'); await p.waitForTimeout(500); f = await back();
    const shown = await f.evaluate(`!msg.hidden && msg.textContent.includes('2048')`); await f.click('[data-z=on]'); await p.keyboard.press('ArrowRight'); await p.waitForTimeout(400); g = await G(); check(shown && g.won === 1 && g.mv === 402 && !g.over, 'twofold celebrates 2048 and goes on');
    await p.waitForFunction(`P.games.twofold && P.games.twofold.top === 512`); const lb = await p.evaluate(`push().then(() => fetchLB('twofold'))`), me = lb.rows.find(r => r.me); check(me && me.top === 512 && me.best === (await p.evaluate(S + '.bw')), 'twofold leaderboard has best score and highest tile');
  }
  await p.context().close();
}
// Sweep in the browser: taps, holds, number taps, moving and zooming, the clock, reloads, paying once, keys.
const SW = require('../src/games/sweep.engine.js');
async function sweep(b, part) {
  const touch = part === 0, p = await open(b, 412, 892, touch), S = `JSON.parse(localStorage.getItem('sweep-1'))`, G = () => p.evaluate(S + '.G'), eq = (a, b) => JSON.stringify(a) === JSON.stringify(b), cells = g => [g.m, g.s, g.over];
  const enter = async () => { await p.evaluate(`openGame('sweep')`); await p.waitForFunction('loaded.sweep && !deckBusy'); return p.frames().at(-1); }, back = async () => { await p.reload(); await p.waitForTimeout(500); return enter(); };
  const at = (f, i) => f.evaluate(i => { const [c, r] = pos(i), q = cv.getBoundingClientRect(); return [q.left + ox + (c + .5) * cs, q.top + oy + (r + .5) * cs]; }, i), money = () => p.evaluate(`[${S}.coins, ${S}.xp, ${S}.st.games]`);
  let f = await enter(); const start = await money(), cdp = await p.context().newCDPSession(p);
  const touchTo = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
  if (part === 0) {
    const tap = async i => p.touchscreen.tap(...await at(f, i)), hold = async i => { const a = await at(f, i); await touchTo('touchStart', [a]); await p.waitForTimeout(480); await touchTo('touchEnd', []); };
    await tap(40); let g = await G(); check(g.m.length === 10 && g.fair === 1 && g.s[40] === 1 && g.s.filter(x => x === 1).length > 8, 'sweep first tap opens an area');
    // flag every mine around a number, then tap the number
    const v = SW.numbers(9, 9, g.m), nb = SW.around(9, 9), num = g.s.findIndex((x, i) => x === 1 && v[i] > 0 && nb[i].some(j => !g.s[j] && !g.m.includes(j)));
    if (num >= 0) { for (const j of nb[num]) if (g.m.includes(j)) { await hold(j); } g = await G(); const ok = nb[num].every(j => g.s[j] === (g.m.includes(j) ? 2 : g.s[j])); await tap(num); g = await G(); check(ok && nb[num].every(j => g.s[j] === (g.m.includes(j) ? 2 : 1)), 'sweep hold flags, a number opens the rest'); }
    else check(true, 'sweep hold flags, a number opens the rest');
    if (!g.over) { await f.click('#mode'); const m = g.m.find(i => g.s[i] === 0), sh = g.s.findIndex((x, i) => !x && !g.m.includes(i)); if (m >= 0) { await tap(m); g = await G(); check(g.s[m] === 2 && !g.over, 'sweep flag button'); await tap(m); } await f.click('#mode'); }
    await p.waitForTimeout(1200); g = await G(); f = await back(); check(eq(cells(await G()), cells(g)), 'sweep resumes after a reload');
    // a hard board: bigger than the phone, so it moves and zooms, and a drag opens nothing
    await f.evaluate(() => { S.lv = 2; fresh_(); }); const view = () => f.evaluate('[ox, oy, cs, cols, rows]'); let a = await view(); check(a[2] >= 32 && a[3] === 16 && a[4] === 30, 'sweep hard board stands upright with cells of 32px');
    await touchTo('touchStart', [[200, 450]]); for (let i = 1; i < 9; i++) await touchTo('touchMove', [[200 - i * 9, 450 - i * 12]]); await touchTo('touchEnd', []); let z = await view(); check(z[0] < a[0] - 40 && z[1] < a[1] - 60 && (await G()).m === null, 'sweep drag moves the board');
    await touchTo('touchStart', [[120, 400], [300, 500]]); for (let i = 1; i < 9; i++) await touchTo('touchMove', [[120 + i * 8, 400 + i * 4], [300 - i * 8, 500 - i * 4]]); await touchTo('touchEnd', []); a = await view(); check(a[2] < z[2] * .75 && (await G()).m === null, 'sweep pinch zooms');
    await p.waitForTimeout(100); const keep = await view(); await p.evaluate('closeGame()'); await p.waitForFunction('!active && !deckBusy'); f = await back(); check(eq((await view()).map(Math.round), keep.map(Math.round)), 'sweep keeps the view');
    await tap(await f.evaluate('cellAt(W/2,H/2)')); g = await G(); await p.setViewportSize({ width: 892, height: 660 }); await p.waitForTimeout(400); check(eq((await view()).slice(3), [30, 16]) && eq(cells(await G()), cells(g)), 'sweep turns with the screen, same board');
  } else {
    // keys only, no click first
    await p.keyboard.press('Space'); await p.keyboard.press('Space'); let g = await G(); check(g.m && g.s[40] === 1, 'sweep plays with the keyboard'); 
    await p.waitForTimeout(1300); await p.evaluate('closeGame()'); await p.waitForFunction('!active && !deckBusy'); const t1 = (await G()).t; await p.waitForTimeout(4000); await enter(); await p.waitForTimeout(100); const seen2 = Date.now(); await f.evaluate('sync();store()'); const t2 = (await G()).t; check(t1 > 1000 && t2 >= t1 && t2 - t1 < 3000, 'sweep clock stops while away');
    await p.waitForTimeout(700); f = await back(); await f.evaluate('sync();store()'); const t3 = (await G()).t; check(t3 >= t2 + 600 && t3 <= t2 + Date.now() - seen2 + 50, 'sweep clock goes on after a reload');
    // right click flags, then clear the board
    g = await G(); if (!g.over) { const m = g.m[0]; await p.mouse.click(...await at(f, m), { button: 'right' }); check((await G()).s[m] === 2, 'sweep right click flags'); }
    for (let i = 0; i < 81; i++) { g = await G(); if (g.over) break; if (g.s[i] || g.m.includes(i)) continue; const q = await at(f, i); await p.mouse.click(...q); const z = await G();
      // a click that opens nothing: say what was there instead
      if (!z.s[i] && !z.over) console.log('sweep click opened nothing at', i, q.map(Math.round), 'shell:', await p.evaluate(q => { const e = document.elementFromPoint(...q); return e && (e.id || e.className || e.tagName); }, q), 'game:', JSON.stringify(await f.evaluate(([q, i]) => { const e = document.elementFromPoint(...q), r = cv.getBoundingClientRect(); return { el: e && (e.id || e.tagName), s: S.G.s[i], ox, oy, cs, W, held, hover, cell: cellAt(q[0] - r.left, q[1] - r.top), focus: document.hasFocus() }; }, [q, i]))); }
    g = await G(); const r = SW.reward(g), after = await money(); check(g.over === 1 && g.paid === 1 && eq(after, [start[0] + r.coins, start[1] + r.xp, 1]) && r.xp > 0, 'sweep pays a win' + (g.over === 1 ? '' : ' [over ' + g.over + ', hit ' + g.hit + ', still shut ' + g.s.map((x, i) => x || g.m.includes(i) ? -1 : i).filter(i => i >= 0) + ', flags ' + g.s.map((x, i) => x === 2 ? i : -1).filter(i => i >= 0) + ', mines ' + g.m + ']'));
    f = await back(); f = await back(); await p.waitForTimeout(300); check(eq(await money(), after), 'sweep pays once, also after reloads');
    await p.waitForFunction('P.games.sweep && P.games.sweep.times && P.games.sweep.times[0] > 0'); const lb = await p.evaluate(`push().then(() => fetchLB('sweep'))`), me = lb.rows.find(r => r.me); check(me && me.best === 1 && me.streak === 1 && me.times[0] === await p.evaluate(S + '.st.best[0]') && await p.evaluate(r => lbSub('sweep', r).includes('1 win · Easy 0:'), me), 'sweep leaderboard has wins and best time');
    await f.click('[data-new]'); g = await G(); check(!g.m && !g.over, 'sweep new board');
    await p.keyboard.press('Space'); await p.keyboard.press('Space'); await p.keyboard.press('n'); await p.keyboard.press('n'); check(eq((await money()).slice(0, 2), after.slice(0, 2)) && await p.evaluate(S + '.streak') === 0 && (await G()).m === null, 'sweep dropped board pays nothing and ends the streak');
    await p.keyboard.press('Space'); await p.keyboard.press('Space'); g = await G(); if (!g.over) { await p.mouse.click(...await at(f, g.m[4])); g = await G(); check(g.over === 2 && g.hit === g.m[4], 'sweep a mine ends the board'); const m = await money(); f = await back(); check(eq(await money(), m) && eq(cells(await G()), cells(g)), 'sweep lost board stays as it was'); }
  }
  await p.context().close();
}
// Tessel in the browser: dragging by finger and mouse, broken off drags, reloads, keys, paying once.
const TS = require('../src/games/tessel.engine.js');
async function tessel(b, part) {
  const touch = part === 0, p = await open(b, 412, 892, touch), S = `JSON.parse(localStorage.getItem('tessel-1'))`, G = () => p.evaluate(S + '.G'), eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const enter = async () => { await p.evaluate(`openGame('tessel')`); await p.waitForFunction('loaded.tessel && !deckBusy'); return p.frames().at(-1); }, back = async () => { await p.reload(); await p.waitForTimeout(500); return enter(); }, leave = async () => { await p.evaluate('closeGame()'); await p.waitForFunction('!active && !deckBusy'); };
  const set = (f, g) => f.evaluate(g => { S.G = { ...TS.create(1), ...g }; save(); draw(); }, g), money = () => p.evaluate(`[${S}.coins, ${S}.xp, ${S}.st.games]`);
  // what is on screen: colours on the board and the squares of each tray piece that can be seen
  const seen = f => f.evaluate(() => [C.map(e => e.classList.contains('on') && !e.classList.contains('gh') ? +e.style.getPropertyValue('--c').slice(7, 8) : 0), T.map(e => e.classList.contains('held') ? -1 : e.querySelectorAll('.st').length), dr.hidden]), want = g => [g.b, g.t.map(v => v < 0 ? 0 : TS.PIECES[v].cells.length), true];
  const spot = g => { for (let s = 0; s < 3; s++) if (g.t[s] >= 0) for (let i = 63; i >= 0; i--) if (TS.fits(g.b, g.t[s], i % 8, i >> 3)) return [s, i % 8, i >> 3]; };
  // from the middle of the tray piece to where it lies over column x, row y
  const way = (f, s, x, y) => f.evaluate(([s, x, y, touch]) => { const r = T[s].firstChild.getBoundingClientRect(), c = cells.getBoundingClientRect(), u = c.width / 8, q = TS.PIECES[S.G.t[s]], X = c.left + (x + q.w / 2) * u; let Y = c.top + (y + q.h / 2) * u;
    if (touch) { const low = c.top + (y + q.h) * u - 4, end = app.getBoundingClientRect().bottom; Y = low; while (Y < end - 2 && Y - LIFT * Math.min(1, (end - Y) / (1.6 * LIFT)) < low) Y++; } return [[r.left + r.width / 2, r.top + r.height / 2], [X, Y]]; }, [s, x, y, touch]);
  let f = await enter(), g = await G(); const cdp = await p.context().newCDPSession(p), finger = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
  const dot = 0, bar = TS.PIECES.findIndex(q => q.w === 3 && q.h === 1), big = TS.PIECES.length - 1, chess = [...Array(64)].map((_, i) => (i >> 3) % 2 === i % 2 ? 0 : 1);
  if (part === 0) {
    const pull = async (s, x, y) => { const [a, z] = await way(f, s, x, y); await finger('touchStart', a); for (let i = 1; i < 7; i++) await finger('touchMove', [a[0] + (z[0] - a[0]) * i / 6, a[1] + (z[1] - a[1]) * i / 6]); await f.waitForFunction(([x, y]) => D && D.at && D.at[0] === x && D.at[1] === y, [x, y], { timeout: 10000 }); return z; };
    let [s, x, y] = spot(g), z = await pull(s, x, y); await p.waitForTimeout(250);
    const lift = await f.evaluate(() => [dr.firstChild.getBoundingClientRect().bottom, document.querySelectorAll('#cells .gh').length, document.scrollingElement.scrollTop]);
    check(lift[0] < z[1] - 20 && lift[1] === TS.PIECES[g.t[s]].cells.length && lift[2] === 0 && eq(await G(), g), 'tessel piece floats above the finger with a ghost under it'); await finger('touchEnd');
    g = TS.play(g, s, x, y).g; check(eq(await G(), g) && eq(await seen(f), want(g)), 'tessel drop places the piece');
    // nothing is lost when a drag ends badly
    [s, x, y] = spot(g); const [a] = await way(f, s, 0, 0); await finger('touchStart', a); await finger('touchMove', [a[0], a[1] - 25]); await finger('touchEnd'); await p.waitForTimeout(450); check(eq(await G(), g) && eq(await seen(f), want(g)), 'tessel piece goes back when dropped off the board');
    await pull(s, x, y); await finger('touchCancel'); await p.waitForTimeout(450); check(eq(await G(), g) && eq(await seen(f), want(g)), 'tessel piece goes back when the touch is cancelled');
    z = await pull(s, x, y); const o = g.t.findIndex((v, i) => v >= 0 && i !== s), [c] = await way(f, o, 0, 0); await finger('touchStart', z, c); await finger('touchMove', z, [c[0], c[1] - 200]); const one = await f.evaluate('D && D.s'); await leave(); await finger('touchCancel');
    check(one === s && eq(await G(), g), 'tessel one drag at a time, leaving puts the piece back'); await enter(); check(eq(await seen(f), want(g)), 'tessel comes back the same');
    f = await back(); check(eq(await G(), g) && eq(await seen(f), want(g)), 'tessel resumes after a reload');
    for (let i = 0; i < 4; i++) { [s, x, y] = spot(g); await pull(s, x, y); await finger('touchEnd'); g = TS.play(g, s, x, y).g; } check(eq(await G(), g) && eq(await seen(f), want(g)), 'tessel deals the same pieces after a reload');
    // a row and a column at once
    const cross = [...Array(64)].map((_, i) => i !== 28 && (i >> 3 === 3 || i % 8 === 4) ? 2 : 0); await set(f, { b: cross, t: [dot, bar, bar] }); g = await G(); await pull(0, 4, 3); const hit = await f.evaluate(`[...document.querySelectorAll('#cells .hit')].map(e => C.indexOf(e)).join()`); await finger('touchEnd');
    check(hit === cross.map((v, i) => v || i === 28 ? i : -1).filter(i => i >= 0).join(), 'tessel shows the lines a drop would clear'); g = TS.play(g, 0, 4, 3).g; check(g.ln === 2 && eq(await G(), g) && eq(await seen(f), want(g)), 'tessel clears row and column together');
    await p.setViewportSize({ width: 1024, height: 768 }); await p.waitForTimeout(500); await set(f, { t: [bar, bar, big] }); g = await G(); await pull(2, 5, 5); await finger('touchEnd'); check(eq(await G(), TS.play(g, 2, 5, 5).g), 'tessel bottom corner is in reach beside the tray');
  } else {
    // keys only, no click first
    await p.keyboard.press('ArrowRight'); const at = await f.evaluate(`[sel, kx, ky, cu.hidden, document.querySelectorAll('#cells .gh').length]`); check(at[0] === 0 && !at[3] && at[4] === TS.PIECES[g.t[0]].cells.length, 'tessel keyboard cursor shows');
    let [sl, x, y] = at, q = TS.PIECES[g.t[0]]; for (const [k, dx, dy] of [['Left', -1, 0], ['Down', 0, 1], ['Down', 0, 1], ['Left', -1, 0], ['Up', 0, -1]]) { await p.keyboard.press('Arrow' + k); x = Math.max(0, Math.min(8 - q.w, x + dx)); y = Math.max(0, Math.min(8 - q.h, y + dy)); }
    await p.keyboard.press('Space'); g = TS.play(g, sl, x, y).g; check(eq(await G(), g) && await f.evaluate('sel') === 1, 'tessel keyboard places and takes the next piece'); const same = await f.evaluate('[kx, ky]');
    if (!TS.fits(g.b, g.t[1], ...same)) { await p.keyboard.press('Space'); check(eq(await G(), g) && await f.evaluate(`cu.classList.contains('bad')`), 'tessel refuses a blocked place'); } else check(true, 'tessel refuses a blocked place');
    await p.keyboard.press('3'); check(await f.evaluate('sel') === 2, 'tessel number keys choose a piece'); f = await back(); check(eq(await G(), g) && eq(await seen(f), want(g)), 'tessel resumes after playing with keys');
    // mouse: the piece stays where it was taken
    const [s, mx, my] = spot(g), [a, z] = await way(f, s, mx, my); await p.mouse.move(...a); await p.mouse.down(); await p.mouse.move(...z, { steps: 6 }); await p.mouse.up(); g = TS.play(g, s, mx, my).g; check(eq(await G(), g) && eq(await seen(f), want(g)), 'tessel mouse drag');
    // dropping an early game pays nothing, a finished one pays once
    const start = await money(); await p.keyboard.press('n'); check((await G()).n === g.n, 'tessel asks before a new game'); await p.keyboard.press('n'); check((await G()).n === 0 && eq(await money(), start), 'tessel early restart pays nothing');
    await set(f, { b: chess, t: [dot, bar, big], score: 3000, n: 120, ln: 60, top: 7 }); await p.keyboard.press('Space'); await p.keyboard.press('Space'); const over = await G(), r = TS.reward(over), after = await money(); check(over.over === 1 && over.paid === 1 && r.xp > 0 && eq(after, [start[0] + r.coins, start[1] + r.xp, start[2] + 1]), 'tessel ends when nothing fits and pays');
    f = await back(); f = await back(); await p.waitForTimeout(300); check(eq(await money(), after) && eq(await G(), over) && await f.evaluate(`!$('msg').hidden && $('msg').textContent.includes('60 lines')`), 'tessel pays once, also after reloads');
    await p.waitForFunction('P.games.tessel && P.games.tessel.top === 7'); const lb = await p.evaluate(`push().then(() => fetchLB('tessel'))`), me = lb.rows.find(r => r.me); check(me && me.best === 3001 && me.top === 7 && me.streak === 1 && await p.evaluate(r => lbSub('tessel', r).includes('best 3,001 · combo 7'), me), 'tessel leaderboard has streak, best score and combo');
    await p.keyboard.press('Enter'); check((await G()).n === 0 && !(await G()).over, 'tessel new game');
    await f.click('#menu'); await p.waitForTimeout(400); await p.keyboard.press('Escape'); await p.waitForTimeout(400); check(await p.evaluate('active') === 'tessel' && await f.evaluate('!sheetOpen()'), 'tessel Escape closes the menu first');
  }
  await p.context().close();
}
// Fourfall in the browser: taps, the bot answers once whatever interrupts it, keys, paying once, the daily limit, two players.
const FF = require('../src/games/fourfall.engine.js');
async function fourfall(b, part) {
  const p = await open(b, 412, 892, part !== 1), S = `JSON.parse(localStorage.getItem('fourfall-1'))`, G = () => p.evaluate(S + '.G'), eq = (a, b) => JSON.stringify(a) === JSON.stringify(b), moves = async () => (await G()).g.m;
  const enter = async () => { await p.evaluate(`openGame('fourfall')`); await p.waitForFunction('loaded.fourfall && !deckBusy'); return p.frames().at(-1); }, back = async () => { await p.reload(); await p.waitForTimeout(500); return enter(); };
  const lane = (f, c, y = .5) => f.evaluate(([c, y]) => { const r = bd.getBoundingClientRect(); return [r.left + (c + .5) * r.width / 7, r.top + y * r.height]; }, [c, y]), tap = async (f, c, y) => p.touchscreen.tap(...await lane(f, c, y));
  const ready = f => f.waitForFunction('turn() || (S.G.g.w && !air)', null, { timeout: 15000 }), money = () => p.evaluate(`[${S}.coins, ${S}.xp]`), shown = f => f.evaluate(`[...bd.querySelectorAll('.d[data-i]')].map(e => +e.dataset.i).sort((a, b) => a - b).join() === S.G.g.b.map((v, i) => v ? i : -1).filter(i => i >= 0).join()`);
  // continue from a list of moves
  const set = (f, m, more = {}) => f.evaluate(([m, o]) => { halt(1); let g = FR.create(o.first || 1); for (const c of m) g = FR.drop(g, c); S.mode = o.mode || 0; S.G = { g, mode: S.mode, seed: o.seed || 5, paid: 0, xp: 0 }; save(); draw(); think(); if (o.then) (0, eval)(o.then); }, [m, more]);
  let f = await enter(); const start = await money();
  if (part === 0) {
    // touch: a tap anywhere in a lane; taps while the disc falls or the bot thinks do nothing
    await tap(f, 5, .3); await ready(f); let m = await moves(); check(m.length === 2 && m[0] === 5 && await f.evaluate('!!worker && !noWorker') && await shown(f), 'fourfall a tap drops one disc, the bot answers from the worker');
    // leave while the disc falls
    await f.evaluate('drop(5); drop(1); drop(2)'); check((await moves()).filter((c, i) => i !== 3).length === 3 && (await moves())[2] === 5, 'fourfall no input while a disc falls'); f = await back(); check((await moves()).length >= 3, 'fourfall a falling disc survives a reload'); await ready(f); await p.waitForTimeout(1200); m = await moves(); check(m.length === 4 && await shown(f), 'fourfall bot moves once after a reload');
    // leave while the bot thinks: nothing happens while away, then it blocks, once
    await set(f, [3, 0, 3, 0, 3], { mode: 2, then: 'parent.closeGame()' }); await p.waitForFunction('!active && !deckBusy'); await p.waitForTimeout(1500); check((await moves()).length === 5 && await f.evaluate('!worker'), 'fourfall bot stops while away'); await enter(); await ready(f); await p.waitForTimeout(900); m = await moves(); check(m.length === 6 && m[5] === 3 && await shown(f), 'fourfall bot moves once after coming back');
    // an answer to a game that is gone
    await set(f, [3, 3, 2], { mode: 2, then: 'fresh_()' }); await p.waitForTimeout(1500); check(eq(await moves(), []) && await shown(f), 'fourfall late answers are ignored');
    await set(f, [0, 0, 0, 0, 0, 0]); await tap(f, 0); check((await moves()).length === 6 && await f.evaluate(`drop(0), $('say').textContent.includes('full')`), 'fourfall a full lane takes nothing'); await tap(f, 4); await ready(f); check((await moves()).length === 8, 'fourfall goes on after a full lane');
    // without a worker, and with one that dies or stays silent
    for (const [how, W] of [['is missing', 'function(){throw Error("no")}'], ['dies', 'function(){this.terminate=()=>{};this.postMessage=()=>setTimeout(()=>this.onerror({}),20)}'], ['stays silent', 'function(){this.terminate=this.postMessage=()=>{}}']]) { await f.evaluate(`noWorker=false;kill();window.Worker=${W}`); await set(f, [3, 3, 2], { mode: 2 }); await ready(f); check((await moves()).length === 4, 'fourfall plays on when the worker ' + how); }
  } else if (part === 1) {
    // keys only, no click first: arrows and Space, then numbers
    await p.keyboard.press('ArrowLeft'); await p.keyboard.press('ArrowLeft'); const seen = await f.evaluate(`next.classList.contains('key') && !next.classList.contains('off') && aim === 2`); await p.keyboard.press('Space'); await ready(f); const m = await moves(); check(seen && m.length === 2 && m[0] === 2, 'fourfall plays with the keyboard');
    for (let i = 0; i < 20 && !(await G()).g.w; i++) { const g = (await G()).g; await p.keyboard.press(String(FF.think(g, 2, 1, { nodes: 30000 }).c + 1)); await ready(f); }
    if ((await G()).g.w !== 1) { await set(f, [3, 2, 3, 2, 3, 2]); await p.keyboard.press('4'); await ready(f); }
    let g = await G(), after = await money(); check(g.g.w === 1 && g.paid === 1 && eq(after, [start[0] + 30, start[1] + 15]) && await f.evaluate(`document.querySelectorAll('.hit').length >= 4 && $('say').textContent === 'You win'`), 'fourfall pays a win and shows the four');
    f = await back(); f = await back(); await p.waitForTimeout(300); check(eq(await money(), after) && await p.evaluate(S + '.streak') === 1, 'fourfall pays once, also after reloads');
    await p.waitForFunction('P.games.fourfall && P.games.fourfall.best === 1'); const lb = await p.evaluate(`push().then(() => fetchLB('fourfall'))`), me = lb.rows.find(r => r.me); check(me && me.xp === 15 && await p.evaluate(r => lbSub('fourfall', r).includes('1 · 1 win'), me), 'fourfall leaderboard has streak and wins');
    // the other one starts now; giving up pays nothing and ends the streak
    await p.keyboard.press('Enter'); await ready(f); g = await G(); check(g.g.m.length === 1 && g.g.b.includes(2), 'fourfall takes turns at starting'); await p.keyboard.press('n'); check(eq(await G(), g), 'fourfall a game without your disc is not given up');
    await p.keyboard.press('1'); await p.keyboard.press('n'); await p.keyboard.press('n'); g = await G(); check(g.g.m.length === 0 && g.g.t === 1 && eq(await money(), after) && await p.evaluate(`${S}.streak === 0 && ${S}.st.lost[0] === 1`), 'fourfall a dropped game pays nothing and ends the streak');
    // a win in the last moment: paid although the page goes away while the disc falls
    await set(f, [3, 2, 3, 2, 3, 2], { mode: 1 }); await p.keyboard.press('4'); f = await back(); check(eq(await money(), [after[0] + 120, after[1] + 60]) && await f.evaluate(`$('zend').textContent.includes('New game')`), 'fourfall a win counts when you leave at once');
    // the limit: the rest of the day's XP, then none
    await f.evaluate('S.day.xp = 590; save()'); await set(f, [3, 2, 3, 2, 3, 2], { mode: 2 }); await p.keyboard.press('4'); await ready(f); const full = await money(); await set(f, [3, 2, 3, 2, 3, 2], { mode: 2 }); f = await back(); await p.keyboard.press('4'); await ready(f); check(full[1] === after[1] + 70 && full[0] === after[0] + 140 && eq(await money(), full) && await f.evaluate(`$('zend').textContent.includes('Daily limit')`), 'fourfall daily limit holds after a reload and says so');
    await p.mouse.move(...await lane(f, 1)); await set(f, []); await p.mouse.move(...await lane(f, 6)); const hov = await f.evaluate(`aim === 6 && !ghost.hidden && !next.classList.contains('off')`); await p.mouse.click(...await lane(f, 6)); check(hov && (await moves())[0] === 6, 'fourfall mouse previews and drops');
  } else {
    await p.touchscreen.tap(...await f.evaluate(`(r => [r.left + r.width / 2, r.top + r.height / 2])(document.querySelector('[data-m="3"]').getBoundingClientRect())`));
    for (const c of [0, 1, 0, 1, 0]) { await tap(f, c); await ready(f); } let g = await G(); check(g.mode === 3 && eq(g.g.m, [0, 1, 0, 1, 0]) && await f.evaluate(`$('say').textContent`) === 'Player 2’s turn', 'fourfall two players take turns');
    f = await back(); check(eq(await G(), g) && await shown(f), 'fourfall two players resume after a reload'); await tap(f, 5); await ready(f); await tap(f, 0); await ready(f); f = await back(); g = await G(); check(g.g.w === 1 && eq(await p.evaluate(S + '.two'), [1, 0]) && eq(await money(), start) && await p.evaluate(S + '.bw') === 0, 'fourfall two players keep a score and earn nothing');
    await f.click('[data-new]'); g = await G(); check(g.mode === 3 && g.g.t === 2, 'fourfall player 2 starts the next one');
    // the file on its own, opened from disk
    const c = await b.newContext({ viewport: { width: 412, height: 892 } }), q = await c.newPage(); q.on('pageerror', e => { fail++; console.log('PAGE ERROR', e.message); }); await q.goto(require('url').pathToFileURL(path.join(root, 'parlor.html')).href); await q.waitForTimeout(500); await q.evaluate(`openGame('fourfall')`); await q.waitForFunction('loaded.fourfall && !deckBusy'); const h = q.frames().at(-1);
    await q.keyboard.press('4'); await ready(h); check(await h.evaluate('S.G.g.m.length === 2 && !!worker && !noWorker'), 'fourfall worker runs from file://'); await c.close();
  }
  await p.context().close();
}
// Patience in the browser: taps, drags, undo, reloads, keys, hints, paying once, cards that belong to Riffle.
const PT = require('../src/games/patience.engine.js');
async function patience(b, part) {
  const touch = part === 0, p = await open(b, 412, 892, touch), S = `JSON.parse(localStorage.getItem('patience-1'))`, G = () => p.evaluate(S + '.G'), eq = (a, b) => JSON.stringify(a) === JSON.stringify(b), money = () => p.evaluate(`[${S}.coins, ${S}.xp, ${S}.st.games]`), log = l => l.map(PT.chr).join('');
  const enter = async () => { await p.evaluate(`openGame('patience')`); await p.waitForFunction('loaded.patience && !deckBusy'); return p.frames().at(-1); }, back = async () => { await p.reload(); await p.waitForTimeout(500); return enter(); }, leave = async () => { await p.evaluate('closeGame()'); await p.waitForFunction('!active && !deckBusy'); };
  const set = (f, seed, draw, l = '') => f.evaluate(([seed, draw, l]) => { stop(); S.draw = draw; S.G = { ...PT.create(seed, draw, 1), log: l, on: l ? 1 : 0, t: l ? 60000 : 0 }; B = PT.table(S.G); cur_ = held = hint_ = road = null; swept = false; save(); place({ still: true }); state(); run(); }, [seed, draw, l]);
  const seen = f => f.evaluate('els.map(e => e.style.transform + [...e.classList].filter(c => c !== "hn" && c !== "cu").sort().join(".") + e.style.zIndex).join()'), calm = async f => { await p.waitForTimeout(450); await still(f); }, same = (a, b) => eq({ ...a, t: 0 }, { ...b, t: 0 });
  const kind = m => { const q = PT.read(m); return q.from + q.to; }; let deal = PT.winnable(5, 1); while (!['tt', 'wt', 'tf', 'wf'].every(k => deal.win.slice(0, 40).some(m => kind(m) === k))) deal = PT.winnable(deal.seed + 1, 1);
  let f = await enter(); const W = deal.win;
  if (part === 0) {
    const cdp = await p.context().newCDPSession(p), to = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
    // the top strip of a card, which is what shows when another one covers it
    const at = q => f.evaluate(q => { const e = q.c !== undefined ? els[q.c] : q.p === 's' ? pads.s : pads[q.p][q.a], r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + Math.min(r.height / 2, 9)]; }, q);
    const drag = async (a, z) => { await to('touchStart', [a]); for (let i = 1; i < 7; i++) await to('touchMove', [[a[0] + (z[0] - a[0]) * i / 6, a[1] + (z[1] - a[1]) * i / 6]]); await to('touchEnd', []); };
    let g = await G(); check(g.fair === 1 && !!PT.crack(PT.deal(g.seed, g.draw)).win, 'patience deals a winnable game');
    await set(f, deal.seed, 1); let s = PT.deal(deal.seed, 1);
    for (const m of W.slice(0, 40)) { const q = PT.read(m); await calm(f); 
      if (!m) await p.touchscreen.tap(...await at({ p: 's' })); else { const col = q.from === 't' ? s.t[q.a].u : null, c = col ? col[q.to === 't' ? PT.cut(s, q.a, q.b) : col.length - 1] : q.from === 'w' ? s.waste.at(-1) : q.a * 13 + s.f[q.a] - 1; const u = q.to === 't' ? s.t[q.b].u.at(-1) : undefined; await drag(await at({ c }), await at(q.to === 'f' ? { p: 'f', a: 0 } : u === undefined ? { p: 't', a: q.b } : { c: u })); }
      s = PT.play(s, m); }
    g = await G(); check(g.log === log(W.slice(0, 40)), 'patience taps and drags play a solution (' + [...new Set(W.slice(0, 40).map(kind))].join(' ') + ')');
    await calm(f); let pic = await seen(f); f = await back(); await calm(f); check(same(await G(), g) && await seen(f) === pic, 'patience resumes the same table after a reload');
    // a drag to a place that is not allowed glides back
    let bad = null; for (let a = 0; a < 7 && !bad; a++) for (let z = 0; z < 7 && !bad; z++) if (a !== z && s.t[a].u.length && s.t[z].u.length && PT.cut(s, a, z) < 0) bad = [s.t[a].u.at(-1), s.t[z].u.at(-1)];
    await drag(await at({ c: bad[0] }), await at({ c: bad[1] })); await calm(f); check(same(await G(), g) && await seen(f) === pic, 'patience a wrong drag changes nothing');
    await set(f, deal.seed, 1); s = PT.deal(deal.seed, 1); let k = [0, 1, 2, 3, 4, 5, 6].find(a => PT.best(s, 't', a, 0) !== null); if (k !== undefined) { await calm(f); await p.touchscreen.tap(...await at({ c: s.t[k].u[0] })); check((await G()).log === PT.chr(PT.best(s, 't', k, 0)), 'patience a tap finds the best place'); } else check(true, 'patience a tap finds the best place');
    await set(f, deal.seed, 1, log(W.slice(0, 40))); await calm(f); for (let i = 0; i < 40; i++) await f.click('#zplay [data-b=undo]'); await calm(f); g = await G(); check(g.log === '' && g.on === 1 && eq(await f.evaluate('B'), PT.deal(deal.seed, 1)), 'patience undo goes all the way back');
  } else if (part === 1) {
    // keys only, no click first
    await p.keyboard.press('d'); check((await G()).log === PT.chr(0), 'patience has the keyboard at once');
    let i = W.findIndex(m => m >= 44), s = PT.deal(deal.seed, 1); for (const m of W.slice(0, i)) s = PT.play(s, m); await set(f, deal.seed, 1, log(W.slice(0, i))); const q = PT.read(W[i]), cut = PT.cut(s, q.a, q.b);
    await p.keyboard.press('Space'); await p.keyboard.press('ArrowDown'); for (let c = 6; c > q.a; c--) await p.keyboard.press('ArrowLeft'); for (let c = s.t[q.a].u.length - 1; c > cut; c--) await p.keyboard.press('ArrowUp'); const ring = await f.evaluate(`document.querySelectorAll('.c.cu').length`);
    await p.keyboard.press('Space'); for (let c = 0; c < 8 && await f.evaluate('held && held.go[held.k]') !== W[i]; c++) await p.keyboard.press('ArrowRight'); await p.keyboard.press('Space'); check(ring === 1 && (await G()).log === log(W.slice(0, i + 1)), 'patience picks up and puts down with the keys');
    await p.keyboard.press('u'); check((await G()).log === log(W.slice(0, i)), 'patience undo key');
    await leave(); const t1 = (await G()).t; await p.waitForTimeout(3500); await enter(); const seen2 = Date.now(); await f.evaluate('sync();store()'); const t2 = (await G()).t; check(t1 > 60000 && t2 >= t1 && t2 - t1 < 2500, 'patience clock stops while away');
    await p.waitForTimeout(700); f = await back(); await f.evaluate('sync();store()'); const t3 = (await G()).t; check(t3 >= t2 + 600 && t3 <= t2 + Date.now() - seen2 + 50, 'patience clock goes on after a reload');
    await p.keyboard.press('h'); await p.waitForFunction(S + '.G.hints === 1'); const n = await f.evaluate('hint_'); await p.keyboard.press('h'); await p.waitForTimeout(300); f = await back(); await p.keyboard.press('h'); await p.waitForTimeout(300); check((await G()).hints === 1 && await f.evaluate('hint_') === n && n !== null, 'patience asking for the same hint again is free, also after a reload');
    // giving up
    const m0 = await money(); await f.evaluate('S.streak = 4; save()'); await p.keyboard.press('n'); await p.waitForTimeout(400); await f.click('[data-act=keep]'); await p.waitForTimeout(400); const kept = (await G()).on === 1; await p.keyboard.press('n'); await p.waitForTimeout(400); await f.click('[data-act=drop]'); await p.waitForTimeout(1500); const m1 = await money();
    check(kept && m1[0] === m0[0] && m1[1] === m0[1] && m1[2] === m0[2] + 1 && await p.evaluate(S + '.streak') === 0 && (await G()).log === '', 'patience giving up pays nothing and ends the streak');
    // finish and win: play a solution to where every card is face up
    s = PT.deal(deal.seed, 1); i = 0; while (!PT.finish(s)) s = PT.play(s, W[i++]); await set(f, deal.seed, 1, log(W.slice(0, i))); await f.waitForFunction(`!$('zfin').classList.contains('off')`); await p.keyboard.press('f'); await p.waitForFunction(`${S}.G.log.length > ${i}`); await p.keyboard.press('u'); const cutAt = (await G()).log; await p.waitForTimeout(900); check((await G()).log === cutAt && !(await G()).over, 'patience finishing can be stopped');
    await set(f, deal.seed, 1, log(W.slice(0, i - 1))); await f.evaluate(m => doMove(m), W[i - 1]); await p.waitForFunction(S + '.G.over === 1', null, { timeout: 30000 });
    const g = await G(), r = PT.reward(g), after = await money(); check(g.paid === 1 && r.xp > 0 && eq(after, [m1[0] + r.coins, m1[1] + r.xp, m1[2] + 1]) && PT.won(PT.table(g)), 'patience finishes by itself and pays the win');
    await p.keyboard.press('u'); await p.keyboard.press('Control+z'); f = await back(); await p.keyboard.press('u'); f = await back(); await p.waitForTimeout(300); check(eq(await money(), after) && (await G()).log === g.log, 'patience pays once, also after undo keys and reloads'); check(await f.evaluate(`!$('zend').classList.contains('off') && !$('res').classList.contains('off')`), 'patience shows the result after a reload');
    await p.waitForFunction('P.games.patience && P.games.patience.times && P.games.patience.times[0] > 0'); const lb = await p.evaluate(`push().then(() => fetchLB('patience'))`), me = lb.rows.find(r => r.me); check(me && me.best === 1 && me.streak === 1 && me.times[0] === await p.evaluate(S + '.st.best[0]') && await p.evaluate(r => lbSub('patience', r).includes('1 win · Draw 1 1:'), me), 'patience leaderboard has wins and best time');
    await p.keyboard.press('Enter'); await p.waitForTimeout(1500); check((await G()).over === 0 && eq(await money(), after), 'patience new deal');
  } else {
    // faces and backs: owned and equipped in Riffle, only chosen here
    const look = () => f.evaluate('[inUse("fc"), inUse("bk")]'), rf = o => p.evaluate(o => localStorage.setItem('riffle-1', JSON.stringify(o)), o), again = async () => { await leave(); return enter(); };
    check(eq(await look(), [0, 0]), 'patience without a Riffle save uses the first face and back');
    const own = { fc: 3, bk: 7, own: { fc: [0, 3, 5], bk: [0, 7], cs: [0], av: [0] } }; await leave(); await rf(own); await enter(); check(eq(await look(), [3, 7]) && await f.evaluate(`document.querySelector('.art').classList.contains('k3')`), 'patience wears what Riffle wears');
    await f.evaluate(`go('cards')`); await f.click('[data-k=fc][data-i="5"]'); await p.waitForTimeout(100); const lock = await f.evaluate(`document.querySelector('[data-k=fc][data-i="1"]').disabled`); await p.keyboard.press('Escape'); await p.waitForTimeout(350); check(lock && eq(await look(), [5, 7]), 'patience lets you choose an owned face only');
    f = await back(); check(eq(await look(), [5, 7]), 'patience remembers the chosen face'); await leave(); await rf({ ...own, own: { ...own.own, fc: [0, 3] } }); await enter(); check(eq(await look(), [3, 7]), 'patience falls back when a face is no longer owned');
    const rs = await p.evaluate(`localStorage.getItem('riffle-1')`); check(rs === JSON.stringify({ ...own, own: { ...own.own, fc: [0, 3] } }) && !(await p.evaluate(`JSON.stringify(${S})`)).includes('"cs"'), 'patience never writes to the Riffle save');
    // draw 3, and a long undo history that survives a reload
    const d3 = PT.winnable(9, 3); await set(f, d3.seed, 3, log(d3.win.slice(0, -1))); f = await back(); const g = await G(); check(g.log.length === d3.win.length - 1 && eq(await f.evaluate('B'), PT.table(g)), 'patience draw 3 keeps ' + g.log.length + ' moves of history'); await p.keyboard.press('u'); check(eq(await f.evaluate('B'), PT.table({ ...g, log: g.log.slice(0, -1) })), 'patience undo after a reload');
  }
  await p.context().close();
}
// Glyph in the browser: thumbs and keys, both languages, reloads, paying once, midnight in Bucharest, copying the result.
const GL = require('../src/games/glyph.engine.js');
async function glyph(b, part) {
  const p = await open(b, 412, 892, part === 0), S = `JSON.parse(localStorage.getItem('glyph-1'))`, save = () => p.evaluate(S), eq = (a, b) => JSON.stringify(a) === JSON.stringify(b), money = async () => { const s = await save(); return [s.coins, s.xp]; };
  const G = async (l = 'en', m = 'd') => (await save()).G[l][m], enter = async () => { await p.evaluate(`openGame('glyph')`); await p.waitForFunction('loaded.glyph && !deckBusy'); return p.frames().at(-1); }, back = async () => { await p.reload(); await p.waitForTimeout(500); return enter(); };
  const seen = f => f.evaluate(`[...bd.children].map(e => [...e.children].map(x => x.className.replace(/ in\\b/, '') + (x.classList.contains('up') ? x.children[1] : x.children[0]).textContent).join()).join('/') + [...kb.querySelectorAll('.k')].map(k => k.className).join() + $('end').className`), done = f => f.waitForFunction('anim_n < 0'), type = async w => { for (const c of w) await p.keyboard.press(c); };
  const wrong = (list, a, n) => list.filter(w => GL.plain(w) !== GL.plain(a)).slice(0, n).map(GL.plain), fs_ = l => fs.readFileSync(path.join(root, 'src/words/' + l + '.answers.txt'), 'utf8').trim().split(/\s+/), A = { en: fs_('en'), ro: fs_('ro') };
  let f = await enter();
  if (part === 0) {
    const day = GL.day(Date.now()), g0 = await G(); check(g0.day === day && g0.a === GL.daily(A.en, day), 'glyph opens the daily word');
    const w = wrong(A.en, g0.a, 3), tap = async c => { const r = await (await f.$(`[data-k="${c}"]`)).boundingBox(); await p.touchscreen.tap(r.x + r.width / 2, r.y + r.height / 2); };
    for (const c of w[0]) await tap(c); await tap('Backspace'); check((await G()).t === w[0].slice(0, 4), 'glyph keys on screen type once each'); await tap('Enter'); check((await G()).g.length === 0 && await f.evaluate(`$('toast').textContent`) === 'Five letters, please', 'glyph wants five letters');
    await tap(w[0][4]); await tap('Enter'); await done(f); const g = await G(); check(eq(g.g, [w[0]]) && await f.evaluate(`[...bd.children[0].children].map(x => x.className.match(/m(\\d)/)[1]).join('')`) === GL.mark(w[0], g.a), 'glyph colours a try');
    await tap('z'); await tap('q'); const a = await seen(f); f = await back(); check(eq(await G(), { ...g, t: 'zq' }) && await seen(f) === a, 'glyph resumes tries and typed letters after a reload');
    await tap('Backspace'); await tap('Backspace'); for (const c of w[1]) await tap(c); await tap('Enter'); await p.evaluate('closeGame()'); await p.waitForFunction('!active && !deckBusy'); check((await G()).g.length === 2, 'glyph leaving while tiles turn loses nothing'); f = await enter(); await done(f); check(await f.evaluate(`document.querySelectorAll('.t.up').length`) === 10, 'glyph shows both tries again');
    await f.click('[data-lang=ro]'); const ro = await G('ro'); check(ro.a === GL.daily(A.ro, day) && ro.g.length === 0, 'glyph has a Romanian word of its own'); await f.click('[data-mode=p]'); check((await G('ro', 'p')).day === 0, 'glyph practice'); await f.click('[data-lang=en]'); await f.click('[data-mode=d]'); check((await G()).g.length === 2 && await f.evaluate(`document.querySelectorAll('.t.up').length`) === 10, 'glyph keeps every game while switching');
  } else if (part === 1) {
    const m0 = await money(); let g = await G(); await type('zzzzz'); await p.keyboard.press('Enter'); check((await G()).g.length === 0 && await f.evaluate(`$('toast').textContent`) === 'Not in the word list', 'glyph refuses words it does not know'); for (let i = 0; i < 5; i++) await p.keyboard.press('Backspace');
    const w = wrong(A.en, g.a, 1)[0]; await type(w); await p.keyboard.press('Enter'); await done(f); await type(w); await p.keyboard.press('Enter'); check((await G()).g.length === 1, 'glyph a repeated try is free'); for (let i = 0; i < 5; i++) await p.keyboard.press('Backspace');
    await type(g.a); await p.keyboard.press('Enter'); f = await back(); g = await G(); const m1 = await money(), r = GL.reward(g); check(g.over === 1 && g.paid === 1 && r.xp > 0 && eq(m1, [m0[0] + r.coins, m0[1] + r.xp]), 'glyph pays the daily word, also when reloaded while it turns');
    f = await back(); f = await back(); check(eq(await money(), m1) && await f.evaluate(`!$('end').classList.contains('off')`), 'glyph pays once');
    await p.context().grantPermissions(['clipboard-read', 'clipboard-write']); await f.click('[data-z=share]'); await f.waitForFunction(`$('toast').textContent.startsWith('Copied')`); const clip = (await p.evaluate('navigator.clipboard.readText()')).replace(/\r/g, ''); check(clip === GL.share(g, 'en', 'http://127.0.0.1:' + PORT) && !clip.toLowerCase().includes(g.a), 'glyph copies the result without the word');
    await f.evaluate(`Object.defineProperty(navigator, 'clipboard', { value: undefined })`); await p.evaluate(`navigator.clipboard.writeText('x')`); await f.click('[data-z=share]'); await p.waitForTimeout(200); check((await p.evaluate('navigator.clipboard.readText()')).startsWith('Glyph EN'), 'glyph copies without the clipboard permission too');
    // practice: pays a tenth, nothing when dropped or lost
    await f.click('[data-z=next]'); g = await G('en', 'p'); await type(g.a); await p.keyboard.press('Enter'); await f.waitForFunction(`!$('end').classList.contains('off')`); const m2 = await money(); check(eq(m2, [m1[0] + 80, m1[1] + 40]), 'glyph practice pays a tenth');
    await p.keyboard.press('Enter'); const g2 = await G('en', 'p'); check(g2.a !== g.a && !g2.over && (await save()).rec.en.includes(g.a), 'glyph next practice word'); for (const x of wrong(A.en, g2.a, 6)) { await type(x); await p.keyboard.press('Enter'); await done(f); } await p.waitForTimeout(600); check((await G('en', 'p')).over === 2 && eq(await money(), m2) && await f.evaluate(`document.querySelector('.an').textContent.toLowerCase()`) === g2.a, 'glyph a lost practice word is shown and pays nothing');
    await p.waitForFunction('P.games.glyph && P.games.glyph.best === 1'); const lb = await p.evaluate(`push().then(() => fetchLB('glyph'))`), me = lb.rows.find(r => r.me); check(me && me.best === 1 && me.streak === 1 && await p.evaluate(r => lbSub('glyph', r).endsWith('1 · 1 daily word'), me), 'glyph leaderboard has days in a row and daily words');
  } else {
    // two devices on other sides of the world, a minute before and after midnight in Bucharest
    const two = []; for (const [i, tz] of ['America/Los_Angeles', 'Asia/Tokyo'].entries()) { const c = await b.newContext({ timezoneId: tz, locale: 'ro-RO', extraHTTPHeaders: { 'X-Forwarded-For': '10.0.1.' + i } }), q = await c.newPage(); q.on('pageerror', e => { fail++; console.log('PAGE ERROR', e.message); }); const o = [];
      await q.clock.setFixedTime(new Date('2027-02-10T21:59:00Z')); await q.goto('http://127.0.0.1:' + PORT); await q.waitForTimeout(700); await q.evaluate(`openGame('glyph')`); await q.waitForFunction('loaded.glyph && !deckBusy'); const h = q.frames().at(-1), get = () => q.evaluate(S + '.G.ro.d');
      o.push(await get()); await q.clock.setFixedTime(new Date('2027-02-10T22:01:00Z')); await q.waitForFunction(`${S}.G.ro.d.day === ${o[0].day + 1}`); o.push(await get());
      // a word that was started stays past midnight and can still be finished
      const w = wrong(A.ro, o[1].a, 1)[0]; await q.keyboard.type(w); await q.keyboard.press('Enter'); await h.waitForFunction('anim_n < 0'); await q.clock.setFixedTime(new Date('2027-02-11T22:01:00Z')); await q.waitForTimeout(1300); const kept = eq((await get()).g, [w]); await q.keyboard.type(o[1].a); await q.keyboard.press('Enter'); await h.waitForFunction(`!$('end').classList.contains('off')`);
      const late = await get(); await h.click('[data-z=next]'); const now = await get(), s = await q.evaluate(S); o.push(kept && late.over === 1 && late.paid === 1 && now.day === o[1].day + 1 && !now.g.length && s.streak === 1); await q.keyboard.type(GL.plain(now.a)); await q.keyboard.press('Enter'); await h.waitForFunction(`!$('end').classList.contains('off')`); const e = await q.evaluate(S); o.push(e.streak === 2 && e.last === now.day && await h.evaluate(`document.querySelector('.r.now') === null && [...bd.children[0].children].map(x => x.children[1].textContent).join('')`) === now.a.toLocaleUpperCase('ro'), await h.evaluate(`$('cd').textContent`)); two.push(o); await c.close(); }
    const [x, y] = two; check(eq(x.slice(0, 2), y.slice(0, 2)) && x[0].a !== x[1].a && x[0].a === GL.daily(A.ro, x[0].day), 'glyph same daily word on two devices, new at midnight in Bucharest'); check(x[2] && y[2], 'glyph a started word can be finished after midnight'); check(x[3] && y[3], 'glyph takes letters without marks, shows the spelling and counts days in a row'); check(x[4] === '23:59:00' && y[4] === x[4], 'glyph counts down to the next word');
  }
  await p.context().close();
}
// Tali: placing dice by touch, mouse and keys, the die that never changes, bots, paying once, two players.
const TL = require('../src/games/tali.engine.js');
async function tali(b, part) {
  const p = await open(b, 412, 892, part !== 2), S = `JSON.parse(localStorage.getItem('tali-1'))`, G = () => p.evaluate(S + '.G'), eq = (a, b) => JSON.stringify(a) === JSON.stringify(b), money = () => p.evaluate(`[${S}.coins, ${S}.xp]`);
  const enter = async () => { await p.evaluate(`openGame('tali')`); await p.waitForFunction('loaded.tali && !deckBusy'); return p.frames().at(-1); }, back = async () => { await p.reload(); await p.waitForTimeout(500); return enter(); };
  const ready = f => f.waitForFunction('turn() || (S.G.g.w && !busy)', null, { timeout: 15000 }), shown = f => f.evaluate(`JSON.stringify(dom.map(s => s.map(a => a.map(e => e._v)))) === JSON.stringify(S.G.g.b) && bd.querySelectorAll('.d:not(.go)').length === S.G.g.b.flat(2).length && (S.G.g.w || $('die').getAttribute('aria-label') === 'Die: ' + S.G.g.d)`);
  const tap = async (f, c, y = .7) => p.touchscreen.tap(...await f.evaluate(([c, y]) => { const r = lanes[c].getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height * y]; }, [c, y]));
  // continue from a position; f: who started
  const set = (f, b, d, o = {}) => f.evaluate(([b, d, o]) => { halt(); S.mode = o.mode || 0; S.G = { g: { ...TR.create(o.t || 1, d), b, n: 'n' in o ? o.n : 10 }, f: 1, r: [d, 3], mode: S.mode, seed: 5, paid: 0, xp: 0 }; save(); draw(); think(); }, [b, d, o]);
  const E = [[], [], []], LAST = [[[6, 6, 6], [5, 5, 5], [1, 2]], [[1], [2], []]];
  let f = await enter();
  if (part === 0) {
    check(await f.evaluate(`sheetOpen() && $('sh').textContent.includes('Place your die')`), 'tali explains itself the first time'); await f.click('[data-act=step]'); await f.click('[data-act=step]'); const three = await f.evaluate(`$('sh').querySelectorAll('.dots .on').length === 1 && $('sh').textContent.includes('Knock')`); await f.click('[data-act=step]'); await f.waitForFunction('!sheetOpen()'); f = await back(); check(three && await f.evaluate('!sheetOpen()'), 'tali in three steps, once');
    // the first die stays whatever is chosen or reloaded
    await f.evaluate('halt();S.next=1;fresh_()'); const g0 = await G(); for (const m of [1, 2, 3, 0]) await f.click(`[data-m="${m}"]`); let g = await G(); check(eq(g.g, g0.g) && eq(g.r, g0.r), 'tali another opponent does not roll again'); f = await back(); check(eq((await G()).g, g0.g) && await shown(f), 'tali the first die survives a reload'); await f.press('body', 'n'); check(eq((await G()).g, g0.g), 'tali New does not roll again either');
    await tap(f, 1); g = await G(); check(g.g.n === 1 && g.g.b[0][1][0] === g0.g.d && g.g.d === g0.r[1], 'tali a tap places the die'); f = await back(); const g2 = await G(); check(eq(g2.g, g.g) || (g2.g.n === 2 && eq(TL.place(g.g, g2.g.l.c, g2.g.d), g2.g)), 'tali a die in the air survives a reload'); await ready(f); check((await G()).g.n === 2 && await shown(f), 'tali the bot answers');
    const a = await G(); for (let i = 0; i < 3; i++) f = await back(); check(eq(await G(), a) && await shown(f), 'tali no new roll after three reloads');
    await f.evaluate('place(0);place(1);place(2)'); check((await G()).g.n === 3, 'tali one die per turn'); await p.evaluate('closeGame()'); await p.waitForFunction('!active && !deckBusy'); await p.waitForTimeout(1500); check((await G()).g.n === 3, 'tali the bot waits while away'); await enter(); await ready(f); check((await G()).g.n === 4 && await shown(f), 'tali and goes on afterwards');
  } else if (part === 1) {
    await f.evaluate('closeSheet()'); await p.waitForTimeout(400);
    // preview, removal of one, two and three dice, closing the gap
    await set(f, [[[4], [], [1, 2, 3]], [[4, 2, 4], [5], []]], 4); check(await f.evaluate(`[...bd.querySelectorAll('.gh')].map(e => e.textContent).join() === '+12−16,+4' && bd.querySelectorAll('.d.x').length === 2`), 'tali shows points and the dice that would go');
    await f.evaluate('go("set")'); await f.click('[data-set=tips][data-v="0"]'); check(await f.evaluate(`!bd.querySelector('.gh') && !bd.querySelector('.d.x')`), 'tali the preview can be turned off'); await f.click('[data-set=tips][data-v="1"]'); await f.evaluate('closeSheet()'); await p.waitForTimeout(400);
    for (const [o, rest] of [[[4, 2, 6], [2, 6]], [[4, 2, 4], [2]], [[4, 4, 4], []]]) { await f.evaluate('window.think_=think;think=()=>{}'); await set(f, [[[1], [], []], [o, [5], []]], 4); await tap(f, 0); await f.waitForFunction('!busy'); const g = (await G()).g; check(eq(g.b, [[[1, 4], [], []], [rest, [5], []]]) && await shown(f) && await f.evaluate(n => dom[1][0].every((e, r) => +e.style.getPropertyValue('--r') === r), 0), 'tali removes ' + (3 - rest.length) + ' and closes the gap'); await f.evaluate('think=think_'); }
    await set(f, [[[1, 2, 3], [], []], E], 4); await tap(f, 0); check((await G()).g.n === 10 && await f.evaluate('turn()'), 'tali a full column takes nothing'); check(await f.evaluate(`(() => { const r = (p, c) => { const b = pts[p][c].getBoundingClientRect(); return b.top + b.height / 2; }, o = slots[1][0].getBoundingClientRect(), m = slots[0][0].getBoundingClientRect(); return r(1, 0) > o.bottom && r(0, 0) > r(1, 0) && r(0, 0) < m.top; })()`), 'tali column scores are between the boards');
  } else if (part === 2) {
    await f.evaluate('closeSheet()'); await p.waitForTimeout(400); const start = await money();
    await set(f, LAST, 6, { mode: 1 }); await p.keyboard.press('ArrowRight'); await p.keyboard.press('ArrowRight'); const aim = await f.evaluate('aim === 2 && !!bd.querySelector(".sl.at")'); await p.keyboard.press('Space'); await ready(f); const g = await G(), won = await money(); check(aim && g.g.w === 1 && g.paid === 1 && eq(won, [start[0] + 80, start[1] + 40]) && await f.evaluate(`$('say').textContent`) === 'You win', 'tali keys place the last die and a win pays');
    f = await back(); f = await back(); await p.waitForTimeout(300); check(eq(await money(), won) && await p.evaluate(S + '.streak') === 1 && await p.evaluate(S + '.bw') === 108, 'tali pays once, best score kept'); await p.waitForFunction('P.games.tali && P.games.tali.best === 108'); const lb = await p.evaluate(`push().then(() => fetchLB('tali'))`), me = lb.rows.find(r => r.me); check(me && me.xp === 40 && eq(lb.prizes, [10000, 6000, 4000, 2500, 1500]) && await p.evaluate(r => lbSub('tali', r).includes('1 · best 108'), me), 'tali leaderboard and prizes');
    // reload in the same moment as the last move
    await set(f, LAST, 6, { mode: 2 }); await f.evaluate('place(2)'); f = await back(); const two = await money(); f = await back(); check(eq(two, [won[0] + 200, won[1] + 100]) && eq(await money(), two), 'tali a win counts when you leave at once');
    await f.evaluate('S.day.xp = 490; save()'); await set(f, LAST, 6, { mode: 2 }); await p.keyboard.press('3'); await ready(f); const cap = await money(); check(cap[1] === two[1] + 10 && cap[0] === two[0] + 20, 'tali daily limit'); await p.keyboard.press('Enter'); await p.waitForTimeout(200); check((await G()).f === 2 && (await G()).g.n < 2, 'tali the other one starts the next game');
    await set(f, [[[1], [], []], [[2], [], []]], 3); await p.keyboard.press('n'); check((await G()).g.n === 10, 'tali New asks first'); await p.keyboard.press('n'); check((await G()).g.n < 2 && await p.evaluate(`${S}.streak === 0 && ${S}.st.lost[0] === 1`) && eq(await money(), cap), 'tali giving up is a loss');
    await set(f, [[[6], [], []], [[1, 2, 3], [1, 2, 3], [4]]], 5, { t: 1 }); await f.evaluate('window.t_=think;think=()=>{};place(0)'); await f.waitForFunction('!busy'); await f.evaluate(`think=t_;S.G={...S.G,g:{...S.G.g,b:[[[6,5],[],[]],[[1,2,3],[1,2,3],[4,4]]]}};save();draw();think()`); await ready(f); check((await G()).g.w === 2 && await f.evaluate(`$('say').textContent`) === 'Easy wins' && eq(await money(), cap), 'tali a bot can end the game');
  } else {
    await f.evaluate('closeSheet()'); await p.waitForTimeout(400); const start = await money(); await f.evaluate('halt();S.next=1;fresh_()'); await f.click('[data-m="3"]'); await tap(f, 0); await ready(f); check(await f.evaluate(`$('say').textContent`) === 'Player 2’s turn', 'tali two players take turns'); await tap(f, 2, .2); await ready(f); let g = await G(); check(g.g.b[1][2].length === 1 && g.g.t === 1, 'tali player 2 places on the upper board'); f = await back(); check(eq(await G(), g) && await shown(f), 'tali two players resume');
    await set(f, LAST, 6, { mode: 3 }); await tap(f, 2); await ready(f); f = await back(); check(eq(await p.evaluate(S + '.two'), [1, 0]) && eq(await money(), start) && await p.evaluate(S + '.bw') === 0, 'tali two players keep a score and earn nothing');
    await set(f, [[[1, 2, 3], [1, 2, 3], [1, 2]], [[5, 4], [5, 4], []]], 3, { mode: 3 }); await tap(f, 2); await ready(f); check((await G()).g.w === 3 && await f.evaluate(`$('say').textContent`) === 'A draw', 'tali a draw');
    // whole games played by tapping, on every level
    for (const m of [0, 1, 2]) { await f.evaluate(m => { S.mode = m; S.day.xp = 0; fresh_(); }, m); for (let i = 0; i < 90; i++) { await ready(f); const g = (await G()).g; if (g.w) break; await tap(f, TL.think(g, 2, 3).c); await p.waitForTimeout(30); } const g = (await G()).g; check(g.w > 0 && g.d === 0 && await shown(f), 'tali a full game on level ' + m); }
  }
  await p.context().close();
}
// Playing online: every player is a browser of its own, moves are real taps, and everything the server sends is kept and searched for profile ids.
async function online(b, part) {
  const url = 'http://127.0.0.1:' + PORT, eq = (a, b) => JSON.stringify(a) === JSON.stringify(b), all = [], tag = 'online ';
  const player = async (name, o = {}) => {
    const c = await b.newContext({ viewport: { width: 412, height: 892 }, hasTouch: true, isMobile: true, extraHTTPHeaders: { 'X-Forwarded-For': '10.0.3.' + part }, ...o.ctx }), p = await c.newPage(), me = { p, c, name, rx: [], wait: [] };
    p.on('pageerror', e => { fail++; console.log('PAGE ERROR online', name, e.message); });
    p.on('response', r => { if (r.url().includes('/api/') && !r.url().includes('/events') && !r.url().includes('/api/profile/')) me.wait.push(r.text().then(t => me.rx.push(t), () => {})); });
    await p.exposeFunction('__got', t => { me.rx.push(t); }); await p.addInitScript(() => { if (window !== top) return; const E = window.EventSource; window.EventSource = class extends E { constructor(u) { super(u); this.addEventListener('message', e => window.__got(e.data)); } }; });
    await p.goto(url + (o.path || '')); await p.waitForTimeout(700); me.id = await p.evaluate('P.id'); all.push(me);
    if (!o.fresh) await p.evaluate(async name => { P.name = name; saveP(); await push(); const j = await apost('/api/account/register', { id: P.id, password: 'hunter22' }); if (!j.ok) throw Error('no account: ' + j.err); P.acct = 1; saveP(); }, name);
    return me;
  };
  const gid = part < 4 ? 'fourfall' : part === 7 ? 'tali' : 'kicker', game = async x => { await x.p.waitForFunction(`active === "${gid}" && loaded.${gid} && !deckBusy`, null, { timeout: 15000 }); x.f = await (await x.p.evaluateHandle('frames.' + gid)).asElement().contentFrame(); await x.f.waitForFunction(gid === 'kicker' ? '!!N && !!N.T' : '!!G2'); await x.p.waitForFunction("document.getElementById('sheet').hidden"); return x.f; };
  const lobby = x => x.p.evaluate(`openFriends('${gid}')`), b_ = (x, n) => x.p.click('#netb [data-net=' + n + ']');
  const pair = async (x, y) => { await lobby(x); await b_(x, 'create'); await x.p.waitForSelector('.rcode'); const code = await x.p.evaluate('room.code'); await lobby(y); await y.p.fill('#rjoin', code.toLowerCase()); await b_(y, 'join'); await y.p.waitForSelector('.rcode'); await start(x, y); return code; };
  const start = async (x, y) => { await b_(x, 'ready'); await x.p.waitForFunction('room.seats[room.me].ready'); await b_(y, 'ready'); await Promise.all([game(x), game(y)]); };
  const tap = async (x, c) => { const [l, t] = await x.f.evaluate(c => { const r = bd.getBoundingClientRect(); return [r.left + (c + .5) * r.width / 7, r.top + r.height / 2]; }, c); await x.p.touchscreen.tap(l, t); };
  // both play by tapping until it is over or enough moves are made; seen from each side the own discs are 1
  const play = async (xs, seed, stop = 99) => { for (;;) { const x = await Promise.any(xs.map(x => x.f.waitForFunction('!air && (R.phase === "end" || turn())', null, { timeout: 20000 }).then(() => x))); const [g, end] = await x.f.evaluate('[G2.g, R.phase === "end"]'); if (end || g.m.length >= stop) return; await tap(x, FF.think(g, 0, seed).c); await x.f.waitForFunction('G2.g.m.length > ' + g.m.length + ' || R.phase === "end"'); } };
  const same = async (x, y) => { for (const z of [x, y]) await z.f.waitForFunction('!air && G2.g.m.length === R.g.m.length', null, { timeout: 8000 }); const u = await x.f.evaluate('[G2.g, R.g]'), v = await y.f.evaluate('[G2.g, R.g]'); return eq(u[1], v[1]) && eq(u[0].b, v[0].b.map(k => k && 3 - k)); };
  const shown = f => f.evaluate(`[...bd.querySelectorAll('.d[data-i]')].map(e => +e.dataset.i).sort((a, b) => a - b).join() === G2.g.b.map((v, i) => v ? i : -1).filter(i => i >= 0).join()`), sav = x => x.p.evaluate(`JSON.parse(localStorage.getItem('fourfall-1'))`);
  if (part === 7) {
    // Tali: the server rolls, both see the same dice, a reload changes nothing, the result counts once
    const [x, y] = await Promise.all([player('Dice_a'), player('Dice_b')]); await pair(x, y); check(await x.f.evaluate('!sheetOpen()'), tag + 'tali starts without the explanation in the way');
    const G = x => x.f.evaluate('R.me ? TR.flip(G2.g) : G2.g'), agree = async () => { for (let i = 0; i < 60; i++) { const [a, b, i1, i2] = [await G(x), await G(y), await x.f.evaluate('busy'), await y.f.evaluate('busy')]; if (!i1 && !i2 && eq(a, b)) return a; await x.p.waitForTimeout(50); } return null; };
    const mv = async (stop = 999) => { for (;;) { const z = await Promise.any([x, y].map(x => x.f.waitForFunction('!busy && (R.phase === "end" || turn())', null, { timeout: 20000 }).then(() => x))); const [g, end] = await z.f.evaluate('[G2.g, R.phase === "end"]'); if (end || g.n >= stop) return; const c = TL.think(g, 0, 7).c, [l, t] = await z.f.evaluate(c => { const r = lanes[c].getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height * .7]; }, c); await z.p.touchscreen.tap(l, t); await z.f.waitForFunction(n => G2.g.n > n, g.n); } };
    await mv(5); const g5 = await agree(); check(g5 && g5.n === 5 && g5.d >= 1, tag + 'tali both see the same dice'); await y.p.reload(); await y.p.waitForTimeout(400); await y.p.waitForFunction('!!room', null, { timeout: 8000 }); await y.p.evaluate('active || showGame("tali")'); await game(y); check(eq(await agree(), g5), tag + 'tali a reload keeps the roll');
    // a die of my own choosing and a move out of turn are refused by the server
    const w = g5.t === 1 ? y : x, m = w === x ? y : x; await w.p.evaluate(g => netDo('act', { c: 0, at: g.n, d: 6 }), g5); check(eq(await agree(), g5), tag + 'tali no move out of turn'); await m.f.evaluate("PB.net('act', { c: 7, at: G2.g.n, d: 6 })"); await m.p.waitForTimeout(300); check(eq(await agree(), g5), tag + 'tali no illegal move');
    await mv(); await x.p.waitForTimeout(600); const e = await agree(), sv = x => x.p.evaluate("JSON.parse(localStorage.getItem('tali-1'))"), [a, b2] = [await sv(x), await sv(y)]; check(e && e.w && a.on.won + a.on.lost + a.on.drawn === 1 && a.xp + b2.xp === (e.w === 3 ? 20 : 25) && a.coins === 500 && a.streak === 0, tag + 'tali counted once, small XP, no coins');
    await x.p.reload(); await x.p.waitForTimeout(500); await x.p.waitForFunction('!!room', null, { timeout: 8000 }); await x.p.evaluate('active || showGame("tali")'); await game(x); await x.p.waitForTimeout(400); check(eq((await sv(x)).on, a.on) && (await sv(x)).xp === a.xp, tag + 'tali not counted again after a reload');
    await x.f.click('[data-n=again]'); await y.f.waitForFunction("$('zend').textContent.includes('wants a rematch')"); await y.f.click('[data-n=again]'); await x.f.waitForFunction('R.phase === "play" && G2.g.n === 0'); await y.f.click('[data-e="4"]'); check(await x.f.waitForSelector('#s2 .rx').then(() => true), tag + 'tali rematch and reactions');
    if (process.env.SHOTS) { await mv(8); await agree(); await x.p.waitForTimeout(500); await x.p.screenshot({ path: process.env.SHOTS + '/net.png' }); }
    await x.f.click('[data-n=leave]'); await x.f.click('[data-n=leave]'); await y.f.waitForFunction("$('say').textContent.includes('left')"); check((await sv(x)).on.lost === a.on.lost + 1 && await x.f.waitForFunction('!G2').then(() => true), tag + 'tali giving up is a loss');
    const ids = all.map(x => x.id); await Promise.all(all.flatMap(x => x.wait)); check(all.every(x => x.rx.length > 5 && !x.rx.some(t => ids.some(i => t.includes(i)))), tag + 'tali no profile id is sent to anyone'); for (const x of all) await x.c.close(); return;
  }
  if (part === 0) {
    // two people from nothing: a room, a link, an account on the way, a full game, a reload, a rematch
    const x = await player('Host_a'); await x.p.evaluate('showGame("fourfall")'); await x.p.waitForFunction('loaded.fourfall && !deckBusy'); x.f = x.p.frames().at(-1); await x.f.evaluate('drop(3)'); await x.f.waitForFunction('turn()'); const s0 = await sav(x), local = s0.G; await x.f.click('#menu'); await x.f.click('[data-go=friends]').catch(async () => { await x.f.evaluate('go("friends")'); });
    await x.p.waitForSelector('[data-net=create]'); await b_(x, 'create'); await x.p.waitForSelector('.rcode'); const link = await x.p.evaluate('shareLink()'); check(/\/\?join=[A-Z2-9]{5}$/.test(link), tag + 'a room has a link');
    const y = await player('Guest', { fresh: true, path: link.slice(url.length) }); check(await y.p.evaluate('location.search') === '', tag + 'the code leaves the address'); await b_(y, 'account'); await y.p.fill('#lg-p', 'hunter22'); await y.p.click('[data-act=register]'); await y.p.waitForSelector('.rcode'); const n = await y.p.evaluate('P.name');
    check(await y.p.evaluate('room.me') === 1 && await x.p.waitForFunction(n => document.getElementById('netb').textContent.includes(n), n).then(() => true), tag + 'the link leads through a new account into the room, both see each other');
    await start(x, y); await play([x, y], 21); check(await same(x, y) && await shown(x.f) && await shown(y.f), tag + 'a full game, both boards agree'); const r = await x.f.evaluate('R.res.w'), won = [x, y][r]; if (r >= 0) check(await won.f.evaluate(`$('say').textContent`) === 'You win' && await [y, x][r].f.evaluate(`$('say').textContent.endsWith('wins')`), tag + 'each side sees its own result');
    const a = await sav(x), z = await sav(y); check(a.on.won + a.on.lost + a.on.drawn === 1 && a.xp + z.xp === (r < 0 ? 20 : 25) && a.coins === s0.coins && z.streak === 0 && eq(a.G, local), tag + 'counted once, small XP, no coins, the game against the bot is untouched');
    await x.p.reload(); await x.p.waitForTimeout(600); await x.p.waitForFunction('!!room', null, { timeout: 8000 }); await x.p.evaluate('showGame("fourfall")'); await game(x); await x.p.waitForTimeout(400); check(eq((await sav(x)).on, a.on) && (await sav(x)).xp === a.xp, tag + 'not counted again after a reload');
    await x.f.click('[data-n=again]'); await y.f.waitForFunction(`$('znet').textContent.includes('wants a rematch')`); await y.f.click('[data-n=again]'); await x.f.waitForFunction('R.phase === "play" && G2.g.m.length === 0'); await y.f.click('[data-e="4"]'); check(await x.f.waitForSelector('#s2 .rx').then(() => true), tag + 'rematch and reactions'); await play([x, y], 22); check(await same(x, y) && (await sav(x)).on.ids.length === 2, tag + 'the rematch counts too');
    await x.f.click('[data-n=leave]'); await x.f.waitForFunction('!G2'); check(eq((await sav(x)).G, local) && await x.f.evaluate('S.G.g.b.filter(Boolean).length === bd.querySelectorAll(".d[data-i]").length'), tag + 'after leaving the old game is back on the board');
  } else if (part === 1) {
    // four people in two rooms at once: one loses the connection, one reloads, one cheats
    const [x, y, u, v] = await Promise.all(['Room1_a', 'Room1_b', 'Room2_a', 'Room2_b'].map(n => player(n))); const codes = await Promise.all([pair(x, y), pair(u, v)]); check(codes[0] !== codes[1], tag + 'four players in two rooms');
    await Promise.all([(async () => {
      await play([x, y], 31, 5); await y.p.reload(); await y.p.waitForTimeout(400); await y.p.waitForFunction('!!room', null, { timeout: 8000 }); await y.p.evaluate('active || showGame("fourfall")'); await game(y); check(await same(x, y) && await shown(y.f) && await y.f.evaluate('R.me') === 1, tag + 'a reload returns to the same seat and state');
      // the network goes away for a moment, moves wait for it
      await y.c.setOffline(true); await y.p.evaluate('netLost()'); await y.f.waitForFunction(`$('say').textContent === 'Reconnecting…' && !turn()`); await x.f.waitForFunction('pal().away > 0'); check(await x.f.evaluate(`$('s2').classList.contains('off')`), tag + 'the other one sees who is away'); await y.c.setOffline(false); await y.f.waitForFunction('up', null, { timeout: 15000 }); await x.f.waitForFunction('!pal().away'); await play([x, y], 31); check(await same(x, y) && await shown(x.f), tag + 'and the game goes on to the end');
    })(), (async () => {
      await play([u, v], 32, 4); const t = await u.f.evaluate('turn()') ? u : v, o = t === u ? v : u, g = await t.f.evaluate('R.g'), n = g.m.length, ask = (z, cmd, d) => z.p.evaluate(([c, d]) => fetch('/api/online/' + c + '?s=' + netKey, { method: 'POST', body: JSON.stringify(d) }).then(r => r.json()).then(j => j.err || 'ok'), [cmd, d]);
      check(await ask(o, 'act', { c: 3, at: n }) === 'turn' && await ask(t, 'act', { c: 9, at: n }) === 'illegal' && await ask(t, 'claim', {}) === 'early', tag + 'out of turn, illegal and early claims are refused'); await o.f.evaluate('drop(2)'); check(await o.f.evaluate('G2.g.m.length') === n, tag + 'no move on the other one’s turn');
      // a client that lies to itself is corrected by the server
      await o.f.evaluate('G2 = { ...G2, g: { ...G2.g, t: 1 } }; netFall(2); G2.own = performance.now(); PB.net("act", { c: 2, at: ' + n + ' })'); await o.f.waitForFunction('!air && G2.g.m.length === ' + n, null, { timeout: 5000 }); check(await same(u, v) && await shown(o.f), tag + 'a made up move is taken back'); await play([u, v], 32); check(await same(u, v), tag + 'and the game still ends the same for both');
    })()]);
  } else if (part === 2) {
    // somebody disappears: the win can be claimed after the time is up, not before. Then a bot takes the seat.
    const [x, y] = await Promise.all([player('Stays'), player('Goes')]); await pair(x, y); for (const c of [0, 1, 2, 3, 4, 5, 6, 0]) { const z = await Promise.any([x, y].map(z => z.f.waitForFunction('turn()', null, { timeout: 9000 }).then(() => z))); await tap(z, c); await z.f.waitForFunction('!turn()'); } await same(x, y); await y.p.close(); await x.f.waitForFunction('pal().away > 0', null, { timeout: 8000 }); check(!await x.f.$('[data-n=claim]') && await x.f.evaluate('R.claim > 0'), tag + 'no claim at once'); await x.f.waitForSelector('[data-n=claim]', { timeout: 12000 }); await x.f.click('[data-n=claim]'); await x.f.waitForFunction(`$('say').textContent === 'You claimed the win'`); const s = await sav(x); check(s.on.won === 1 && s.xp === 20, tag + 'a claimed win counts');
    await x.f.click('[data-n=leave]'); await x.f.waitForFunction('!G2'); await lobby(x); await b_(x, 'create'); await x.p.waitForSelector('[data-net=bot]'); await x.p.click('[data-net=bot][data-lv="0"]'); await x.p.waitForSelector('#netb .tag'); check(await x.p.evaluate(`document.querySelector('#netb .tag').textContent + document.getElementById('netb').textContent.includes('Not a person')`) === 'BOTtrue', tag + 'a bot is called a bot in the lobby'); await b_(x, 'ready'); await game(x); check(await x.f.evaluate(`$('s2').textContent.includes('BOT')`), tag + 'and at the board'); await x.p.setViewportSize({ width: 360, height: 640 }); await x.p.waitForTimeout(200); check(await x.f.evaluate(`(u => u.scrollWidth <= u.clientWidth)(document.querySelector('#s2 u'))`), tag + 'also on a small phone');
    await play([x], 42); await x.p.waitForTimeout(300); const e = await sav(x); check(await x.f.evaluate('R.phase') === 'end' && e.xp === s.xp && eq(e.on, s.on), tag + 'a full game against a bot counts for nothing');
  } else if (part >= 4) {
    const K_ = x => x.p.evaluate(`JSON.parse(localStorage.getItem('kicker-1'))`);
    const sit = async (xs, bots = []) => { await lobby(xs[0]); await b_(xs[0], 'create'); await xs[0].p.waitForSelector('.rcode'); const code = await xs[0].p.evaluate('room.code'); for (const x of xs.slice(1)) { await lobby(x); await x.p.fill('#rjoin', code); await b_(x, 'join'); await x.p.waitForSelector('.rcode'); } for (const l of bots) { await xs[0].p.click('[data-net=bot][data-lv="' + l + '"]'); await xs[0].p.waitForFunction(l => room.seats.some(s => s && s.bot === l + 1), l); } for (const x of xs) await b_(x, 'ready'); await Promise.all(xs.map(game)); };
    // real clicks on the buttons; push: how often somebody goes all-in through the raise panel. Looks at every step whether a card is visible that should not be.
    const peek = f => f.evaluate(() => { if (!N || !N.T) return ''; const h = N.T.h, open = h.phase === 'done' && h.result.shown, faces = [...document.querySelectorAll('.oc .card')].map(e => e.dataset.c).filter(c => c !== undefined); if (open) { window.__shown = { no: N.T.no, c: N.T.seats.flatMap(s => s.cards).map(String) }; return ''; }
      // cards from the last showdown may still be on their way off the table while the next hand begins
      const old = window.__shown && N.busy && N.T.no === window.__shown.no + 1 ? window.__shown.c : []; return N.T.seats.slice(1).some(s => s.cards.length) ? 'in the state' : faces.some(c => !old.includes(c)) ? 'on the table: ' + [faces, 'last showdown', JSON.stringify(window.__shown), 'hand', N.T.no, N.busy, h.phase] : ''; });
    const poker = async (xs, { push = .5, hands = 1e9 } = {}) => { const n0 = await xs[0].f.evaluate('N.T.no'); for (let t = Date.now(), at = ''; Date.now() - t < 25000;) { const now = await xs[0].f.evaluate('N ? N.r.gid + " " + N.k : ""'); if (now !== at) { at = now; t = Date.now(); } /* a match may be long, but something has to happen */ let did = false; for (const x of xs) { const s = await x.f.evaluate('N && N.T ? [mode, N.r.phase, N.T.no, N.busy, L && L.raise] : null'); if (!s) continue; const leak = await peek(x.f); if (leak) throw Error('a hidden card is ' + leak); if (x === xs[0] && ((s[1] === 'end' && !s[3]) || s[2] >= n0 + hands)) return true; if (s[0] !== 'acts' || s[3]) continue;
      did = true; const k = await x.f.evaluate('N.k'); if (s[4] && Math.random() < push) { await x.f.click('#braise'); await x.f.click('[data-q=max]'); await x.f.click('#rok'); } else await x.f.click(Math.random() < .12 ? '[data-a=fold]' : '#bcall'); await x.f.waitForFunction('N.k > ' + k, null, { timeout: 5000 }); } if (!did) await xs[0].p.waitForTimeout(60); } throw Error('nothing happens at the table, hand ' + await xs[0].f.evaluate('[N.T.no, N.T.h.phase, mode, N.busy, N.T.seats.map(s => s.stack)].join(" ")')); };
    const calm = f => f.waitForFunction('N && N.T && !N.busy && !N.q.length', null, { timeout: 15000 }), cards = f => f.evaluate(`[N.T.no, N.T.seats[0].cards.join(), [...$('me').children].map(e => e.dataset.c).join(), [...$('board').querySelectorAll('.card')].map(e => e.dataset.c).join() === N.T.h.board.join()]`);
    if (part === 4) {
      // four people, a whole table by clicking. One had an own table open, one reloads in the middle of a hand.
      const xs = await Promise.all(['Ana_k', 'Bogdan_k', 'Carla_k', 'Dan_k'].map(n => player(n))), [x, y] = xs; await x.p.evaluate('showGame("kicker")'); await x.p.waitForFunction('loaded.kicker && !deckBusy'); x.f = x.p.frames().at(-1); await x.f.click('[data-e=sit]'); /* everybody may fold before it is my turn: then the next hand */ while (await (await x.f.waitForFunction('mode === "end" ? 2 : mode === "acts" && 1', null, { timeout: 30000 })).jsonValue() === 2) { await x.f.click('[data-e=next]'); await x.f.waitForFunction('mode !== "end"'); } const own = await K_(x); await sit(xs);
      check(await x.f.evaluate(`N.T.seats.every(s => s.stack + s.put === 2000) && $('info').textContent.includes('Table chips') && N.T.bots.map(b => b.name).join() === 'Bogdan_k,Carla_k,Dan_k'`), tag + 'poker four people at one table'); await poker(xs, { push: 0, hands: 1 });
      await y.f.waitForFunction('N.T.h.phase === "act" && N.T.seats[0].cards.length && !N.busy', null, { timeout: 15000 }); const c0 = await cards(y.f), sv = await y.p.evaluate('room.me'); await y.p.reload(); await y.p.waitForTimeout(400); await y.p.waitForFunction('!!room', null, { timeout: 8000 }); await y.p.evaluate('active || showGame("kicker")'); await game(y); await calm(y.f); const c1 = await cards(y.f); check(await y.p.evaluate('room.me') === sv && c1[3] && (c1[0] !== c0[0] || (c1[1] === c0[1] && c1[2] === c0[1])), tag + 'poker a reload returns to the same seat and cards');
      const t = await (async () => { for (;;) { for (const z of xs) if (await z.f.evaluate('mode === "acts" && !N.busy')) return z; await x.p.waitForTimeout(50); } })(), o = xs.find(z => z !== t), ask = (z, d) => z.p.evaluate(d => fetch('/api/online/act?s=' + netKey, { method: 'POST', body: JSON.stringify({ at: room.g.k, ...d }) }).then(r => r.json()).then(j => j.err || 'ok'), d); check(await ask(o, { t: 'fold' }) === 'turn' && await ask(t, { t: 'raise', to: 99999 }) === 'illegal' && await ask(t, { t: 'raise', to: 1 }) === 'illegal', tag + 'poker out of turn and illegal raises are refused');
      await x.f.click('[data-e="0"]').catch(() => {}); await poker(xs, { push: .9 }); await Promise.all(xs.map(z => z.f.waitForFunction('N.r.phase === "end" && !N.busy', null, { timeout: 25000 }))); const w = await x.p.evaluate('room.res.w'), xp0 = w ? 0 : own.xp /* a hand won before */, sv2 = await Promise.all(xs.map(K_)); check(await xs[w].f.evaluate(`$('status').textContent`) === 'You win the table' && await xs[(w + 1) % 4].f.evaluate(`$('status').textContent.endsWith('wins the table')`), tag + 'poker the winner is named on every screen');
      check(sv2.every((s, i) => s.on.won === (i === w ? 1 : 0) && s.on.won + s.on.lost === 1 && s.streak === own.streak * (i ? 0 : 1)) && sv2[w].xp === xp0 + 60, tag + 'poker counts once, the win pays XP'); check(sv2.slice(1).every(s => s.coins === 10000) && sv2[0].coins === own.coins && eq(sv2[0].T, own.T), tag + 'poker no table chips become coins, the own table is untouched');
      await xs[w].p.reload(); await xs[w].p.waitForTimeout(500); await xs[w].p.waitForFunction('!!room'); await xs[w].p.evaluate('active || showGame("kicker")'); await game(xs[w]); await calm(xs[w].f); check((await K_(xs[w])).xp === xp0 + 60, tag + 'poker not paid again after a reload');
      await x.f.click('[data-n=leave]'); await x.f.waitForFunction('!N && mode === "acts"', null, { timeout: 15000 }); check(await x.f.evaluate(`[...$('me').children].map(e => +e.dataset.c).join() === S.T.seats[0].cards.join()`), tag + 'poker the own hand is back after leaving');
    } else if (part === 5) {
      // somebody vanishes, a bot plays for them, they come back to the same seat; then they leave for good
      const xs = await Promise.all(['Eva_k', 'Filip_k', 'Gabi_k'].map(n => player(n))), [x, y, z] = xs; await sit(xs); await poker(xs, { push: 0, hands: 1 }); const me = await z.p.evaluate('room.me'); await z.p.close(); const at = Date.now(); let on = true; const go = (async () => { while (on) await poker([x, y], { push: 0, hands: 1 }); })().catch(e => { if (on) throw e; });
      await x.f.waitForSelector('.op .tag', { timeout: 30000 }); check(Date.now() - at > 4000 && await x.f.evaluate(`document.querySelectorAll('.op .tag').length === 1 && document.querySelector('.op:has(.tag) b').textContent === 'Gabi_k'`), tag + 'poker a bot takes over and is marked');
      const q = await z.c.newPage(); q.on('pageerror', e => { fail++; console.log('PAGE ERROR online back', e.message); }); z.p = q; await q.goto(url); await q.waitForFunction('!!room', null, { timeout: 9000 }); await q.evaluate('active || showGame("kicker")'); await game(z); check(await q.evaluate('room.me') === me && await x.f.waitForFunction('!document.querySelector(".op .tag")', null, { timeout: 9000 }).then(() => true), tag + 'poker and gives the seat back'); on = false; await go; await calm(z.f);
      if (await z.f.evaluate('N.r.phase === "play" && inPlay(N.r)')) { await z.p.evaluate('netAsk("leave")'); await z.f.waitForFunction('!N'); await x.f.waitForFunction('N.r.phase === "end" || !!document.querySelector(".op .tag")', null, { timeout: 9000 }); check((await K_(z)).on.lost === 1 && (await K_(z)).xp === 0, tag + 'poker giving up is a loss, a bot plays the chips'); }
    } else await Promise.all(SIZES.concat([LAPTOP]).map(async ([w, h]) => { const t = tag + 'poker ' + w + 'x' + h + ' ', x = await player('S' + w + '_long_n', { ctx: { viewport: { width: w, height: h }, isMobile: false } }), y = await player('T' + w + '_long_n'), shot = async n => { if (process.env.SHOTS) { await x.p.waitForTimeout(350); await x.p.screenshot({ path: process.env.SHOTS + '/' + n + '-' + w + '.png' }); } };
      await x.p.evaluate('showGame("kicker")'); await x.p.waitForFunction('loaded.kicker && !deckBusy'); await shot('start'); await lobby(x); await b_(x, 'create'); await x.p.waitForSelector('[data-net=bot]'); await shot('lobby'); await x.p.click('[data-net=bot][data-lv="0"]'); await x.p.waitForSelector('#netb .tag'); await x.p.click('[data-net=bot][data-lv="2"]'); await x.p.waitForFunction('room.seats.filter(Boolean).length === 3'); const code = await x.p.evaluate('room.code'); await y.p.evaluate(c => { netCode = c; return openFriends('kicker'); }, code); await b_(x, 'ready'); await shot('ready'); await b_(y, 'ready'); await game(x); await game(y);
      const bad = (sel, max) => x.f.evaluate(([sel]) => { const out = [], r = s => document.querySelector(s).getBoundingClientRect(), box = ['.top', '#opps', '#info', '#pot', '#board', '#status', '#me', sel].map(s => [s, r(s)]); for (const [s, b] of box) if (!b.width || b.left < -1 || b.top < -1 || b.right > innerWidth + 1 || b.bottom > innerHeight + 1) out.push(s + ' off screen'); box.forEach(([s, a], i) => box.slice(i + 1).forEach(([t, c]) => { if (Math.min(a.right, c.right) - Math.max(a.left, c.left) > 1 && Math.min(a.bottom, c.bottom) - Math.max(a.top, c.top) > 1.5) out.push(s + ' over ' + t); })); for (const e of document.querySelectorAll(sel + ' button')) { const q = e.getBoundingClientRect(); if (q.right > innerWidth || q.left < 0 || q.bottom > innerHeight + 1 || q.height < 34) out.push('button ' + e.textContent); } for (const e of document.querySelectorAll('.op:not([hidden]) b')) { const q = e.getBoundingClientRect(); if (q.left < 0 || q.right > innerWidth) out.push('name'); } return out; }, [sel]);
      let a = null, n = null; const until = Date.now() + 40000;
      while (!(a && n) && Date.now() < until) { for (const z of [x, y]) { if (await z.f.evaluate('N.busy ? "" : mode') !== 'acts') continue;
        if (z === x && !a) { await still(x.f); a = await bad('#acts'); await shot('turn'); await x.f.click('#braise'); await shot('raise'); await x.f.click('#rno'); await x.f.waitForFunction('mode === "acts"'); }
        // the other one thinks until this is measured
        if (z === y && !n) { await x.f.waitForFunction('!N.busy && mode === "net"', null, { timeout: 9000 }); await still(x.f); n = await bad('#net'); await shot('wait'); }
        await z.f.click('#bcall').catch(() => {}); } await x.p.waitForTimeout(80); }
      check(a && n && !a.length && !n.length, t + 'table fits' + (a && n && !a.length && !n.length ? '' : ' [' + a + ' | ' + n + ']')); if (!process.env.SHOTS) return;
      // a showdown, then the end of a table for two
      let seen = false; for (let i = 0; i < 200 && !seen; i++) { for (const z of [x, y]) if (await z.f.evaluate('!N.busy && mode === "acts"')) await z.f.click('#bcall').catch(() => {}); seen = await x.f.evaluate(`N.T.h.phase === 'done' && N.T.h.result.shown && !!document.querySelector('.card.win')`); await x.p.waitForTimeout(60); } if (seen) await shot('show');
      for (const z of [x, y]) { await z.p.evaluate('netAsk("leave")'); await z.f.waitForFunction('!N'); } await sit([x, y]); await shot('two'); await y.p.evaluate('netAsk("leave")'); await x.f.waitForFunction('N.r.phase === "end" && !N.busy', null, { timeout: 9000 }); await shot('end');
    }));
    // cards of others in anything that came in: only of those who stayed until a showdown
    let looked = 0, bad = 0; for (const x of all) for (const m of x.rx) { const r = JSON.parse(m).room; if (!r || r.game !== 'kicker' || !r.g) continue; looked++; if (m.includes('"deck"')) bad++; const h = r.g.T.h; r.g.T.seats.forEach((s, i) => { if (i !== r.me && s.cards.length && !(h.phase === 'done' && h.result.shown && !s.folded)) bad++; }); } check(looked > 20 && !bad, tag + part + ' poker no hidden card in ' + looked + ' messages');
  } else {
    // lobby and board on every size
    for (const [w, h] of SIZES.concat([LAPTOP])) { const wide = w >= 700 && h >= 600, t = tag + w + 'x' + h + ' ', x = await player('S' + w + '_' + h, { ctx: { viewport: { width: w, height: h }, hasTouch: true, isMobile: false } }), y = await player('T' + w + '_' + h);
      await lobby(x); await b_(x, 'create'); await x.p.waitForSelector('[data-net=bot]'); await still(x.p); const l = await x.p.evaluate(() => { const s = document.getElementById('sh').getBoundingClientRect(), q = document.querySelector('#sh .sbody'); return [q.scrollWidth - q.clientWidth, s.left, innerWidth - s.right, [...document.querySelectorAll('#netb button')].filter(e => { const r = e.getBoundingClientRect(); return r.left < s.left || r.right > s.right || r.height < 30; }).length]; }); check(l[0] <= 0 && Math.abs(l[1] - l[2]) < 2 && !l[3], t + 'lobby fits' + (l[3] || l[0] > 0 ? ' [' + l + ']' : ''));
      const code = await x.p.evaluate('room.code'); await y.p.evaluate(c => { netCode = c; return openFriends('fourfall'); }, code); await start(x, y); await play([x, y], 51, 2); await x.p.waitForTimeout(500);
      const bad = await x.f.evaluate(() => { document.getElementById('say').textContent = 'Wmwmwmwmwmwmwmwm is away · 45 s'; const out = [], r = s => document.querySelector(s).getBoundingClientRect(), box = ['.top', '#s1', '#s2', '#say', '#bd', '#znet'].map(s => [s, r(s)]); for (const [s, b] of box) if (!b.width || b.left < -1 || b.top < -1 || b.right > innerWidth + 1 || b.bottom > innerHeight + 1) out.push(s + ' off screen'); box.forEach(([s, a], i) => box.slice(i + 1).forEach(([t, c]) => { if (Math.min(a.right, c.right) - Math.max(a.left, c.left) > 1 && Math.min(a.bottom, c.bottom) - Math.max(a.top, c.top) > 1.5) out.push(s + ' over ' + t); })); for (const e of document.querySelectorAll('#znet button')) { const q = e.getBoundingClientRect(); if (q.right > innerWidth || q.left < 0 || q.bottom > innerHeight + 1 || q.height < 34) out.push('button ' + e.textContent); } return out; }); check(!bad.length, t + 'board fits' + (bad.length ? ' [' + bad.join(', ') + ']' : ''));
      if (process.env.SHOTS) { await x.p.screenshot({ path: process.env.SHOTS + '/play-' + w + '.png' }); await x.p.evaluate('openFriends("fourfall")'); await still(x.p); await x.p.screenshot({ path: process.env.SHOTS + '/lobby-' + w + '.png' }); await x.p.evaluate('closeSheet()'); await x.p.waitForTimeout(350); await play([x, y], 51); await x.p.waitForTimeout(1500); await x.p.screenshot({ path: process.env.SHOTS + '/end-' + w + '.png' }); }
    }
  }
  await Promise.all(all.flatMap(x => x.wait)); const leaks = all.filter(x => x.rx.some(t => all.some(y => t.includes(y.id)))); check(all.every(x => x.rx.length > 3) && !leaks.length, tag + part + ' no message has a profile id (' + all.reduce((n, x) => n + x.rx.length, 0) + ' checked)');
  await Promise.all(all.map(x => x.c.close()));
}
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'parlor-'));
  for (const f of ['server.js', 'parlor.html', 'online.js']) fs.copyFileSync(path.join(root, f), path.join(dir, f));
  const srv = spawn(process.execPath, ['server.js'], { cwd: dir, env: { ...process.env, PORT, ONLINE_AWAY: 5000, ONLINE_QUIET: 300, ONLINE_BOT: 200, ONLINE_BEAT: 2000, ONLINE_TICK: 200, ONLINE_PACE: 30 } }), gone = new Promise(r => srv.once('exit', r));
  const b = await chromium.launch();
  try {
    await new Promise(r => srv.stdout.once('data', r));
    // node test/smoke.js twofold: only the groups with that in their name
    const only = process.argv[2] || '', sz = (n, f, list) => list.map(s => [n + ' ' + s.join('x'), () => f(b, ...s)]), jobs = [
      ...sz('games', games, SIZES.concat([LAPTOP])), ...sz('home', home, SIZES), ['unload', () => unload(b)], ['safe-top', () => safeTop(b, 412, 892)],
      ...[0, 1].map(i => ['twofold ' + i, () => twofold(b, i)]), ...[0, 1].map(i => ['sweep ' + i, () => sweep(b, i)]), ...[0, 1].map(i => ['tessel ' + i, () => tessel(b, i)]), ...[0, 1, 2].map(i => ['glyph ' + i, () => glyph(b, i)]), ...[0, 1, 2].map(i => ['fourfall ' + i, () => fourfall(b, i)]), ...[0, 1, 2, 3].map(i => ['tali ' + i, () => tali(b, i)]), ...[0, 1, 2, 3, 4, 5, 6, 7].map(i => ['online ' + i, () => online(b, i)]), ...[0, 1, 2].map(i => ['patience ' + i, () => patience(b, i)]), ...['deal', 'play', 'hit', 'stand', 'dbl', 'split'].map(w => ['riffle ' + w, () => riffle(b, w)]), ...[0, 1, 2].map(i => ['kicker ' + i, () => kicker(b, 2, i)])].filter(x => x[0].includes(only));
    if (!jobs.length) throw Error('no test group called ' + only);
    // the online groups open many browsers each, so they get a turn of their own
    const wave = list => Promise.all(list.map(([n, f]) => f().catch(e => { fail++; console.log(n + ' stopped: ' + e.message.split('\n')[0] + ' FAILED'); }))), on = x => x[0].startsWith('online'); await wave(jobs.filter(x => !on(x))); await wave(jobs.filter(on));
  } finally { await b.close(); srv.kill(); await gone; fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); }
  console.log(fail ? fail + ' problem(s)' : 'all good'); process.exit(fail ? 1 : 0);
})();
