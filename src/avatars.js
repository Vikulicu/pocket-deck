// The avatar collection: one list for every game. The shell and the server (through online.js) use this same file.
// Entries: [id, model in tools/avatar-models.js, name, 'a' animal or 'o' object, rarity 0-3, price; 0 = only from cases].
// Ids are in players' saves: never rename or remove one. 'riffle:' and 'nona:' ids are avatars that were kept from before.
const AvCat = (function () {
  const RARITY = ['Common', 'Rare', 'Epic', 'Legendary'];
  const CAT = [
    ['riffle:12', 'cat', 'Cat', 'a', 0, 2000], ['nona:a_fox', 'fox', 'Fox', 'a', 0, 450], ['pd:duck', 'duck', 'Duck', 'a', 0, 450], ['pd:hamster', 'hamster', 'Hamster', 'a', 0, 450], ['pd:penguin', 'penguin', 'Penguin', 'a', 0, 450],
    ['riffle:28', 'donut', 'Donut', 'o', 0, 2000], ['pd:mug', 'mug', 'Mug', 'o', 0, 450], ['pd:cactus', 'cactus', 'Cactus', 'o', 0, 450], ['pd:balloon', 'balloon', 'Balloon', 'o', 0, 450], ['pd:backpack', 'backpack', 'Backpack', 'o', 0, 450],
    ['riffle:13', 'dog', 'Dog', 'a', 0, 2000], ['riffle:14', 'pig', 'Pig', 'a', 0, 2000], ['riffle:29', 'pizza', 'Pizza', 'o', 0, 2000], ['riffle:30', 'burger', 'Burger', 'o', 0, 2000], ['nona:f_avo', 'avocado', 'Avocado', 'o', 0, 500],
    ['riffle:16', 'panda', 'Panda', 'a', 1, 6000], ['riffle:17', 'frog', 'Frog', 'a', 1, 6000], ['nona:a_owl', 'owl', 'Owl', 'a', 1, 1600], ['pd:redpanda', 'redpanda', 'Red panda', 'a', 1, 1500], ['pd:koala', 'koala', 'Koala', 'a', 1, 1500], ['pd:turtle', 'turtle', 'Turtle', 'a', 1, 1500],
    ['riffle:31', 'cherries', 'Cherries', 'o', 1, 6000], ['nona:f_crois', 'croissant', 'Croissant', 'o', 1, 1300], ['nona:f_boba', 'boba', 'Boba tea', 'o', 1, 1800], ['pd:camera', 'camera', 'Camera', 'o', 1, 1500], ['pd:clock', 'clock', 'Alarm clock', 'o', 1, 1500], ['pd:headphones', 'headphones', 'Headphones', 'o', 1, 1500],
    ['riffle:18', 'bear', 'Bear', 'a', 2, 18000], ['nona:a_wolf', 'wolf', 'Wolf', 'a', 2, 3600], ['pd:lion', 'lion', 'Lion', 'a', 2, 3800], ['pd:octopus', 'octopus', 'Octopus', 'a', 2, 3800],
    ['riffle:34', 'strawberry', 'Strawberry', 'o', 2, 18000], ['nona:f_ramen', 'ramen', 'Ramen', 'o', 2, 0], ['pd:gamepad', 'gamepad', 'Gamepad', 'o', 2, 3800], ['pd:umbrella', 'umbrella', 'Umbrella', 'o', 2, 3800],
    ['riffle:19', 'rabbit', 'Rabbit', 'a', 3, 0], ['nona:a_koi', 'koi', 'Golden koi', 'a', 3, 0], ['pd:axolotl', 'axolotl', 'Axolotl', 'a', 3, 0], ['riffle:7', 'eightball', 'Eight ball', 'o', 3, 0], ['nona:f_matcha', 'matcha', 'Matcha cake', 'o', 3, 0]
  ].map(([id, model, name, kind, rar, price]) => ({ id, model, name, kind, rar, price })), MAP = Object.assign(Object.create(null), Object.fromEntries(CAT.map(a => [a.id, a]))); // no prototype: ids come from other players too
  const DEFAULT = 'riffle:12', STARTERS = CAT.slice(0, 10).map(a => a.id);

  // Avatars that went away -> the one that replaces it, same or higher rarity. Fixed: friends' old ids are shown through it too.
  // The first seven are the old starters, which everybody owned; each has a replacement of its own.
  const OLD = Object.assign(Object.create(null), {
    'riffle:0': 'pd:balloon', 'riffle:20': 'pd:hamster', 'nona:p_classic': 'pd:penguin', 'radix:root': 'pd:mug', 'radix:ring': 'pd:duck', 'radix:orbit': 'pd:cactus', 'radix:delta': 'pd:backpack',
    // common
    'riffle:1': 'riffle:13', 'riffle:2': 'riffle:29', 'riffle:21': 'riffle:14', 'riffle:22': 'riffle:30', 'nona:b1': 'nona:f_avo', 'nona:b2': 'riffle:13', 'nona:b3': 'riffle:29', 'nona:a_cat': 'riffle:12', 'nona:a_frog': 'riffle:17', 'nona:p_coder': 'riffle:14', 'nona:f_onigiri': 'nona:f_avo',
    // rare
    'riffle:3': 'pd:clock', 'riffle:4': 'pd:camera', 'riffle:5': 'pd:turtle', 'riffle:8': 'pd:headphones', 'riffle:15': 'pd:redpanda', 'riffle:23': 'pd:koala', 'riffle:24': 'nona:a_owl', 'riffle:32': 'riffle:31', 'riffle:33': 'nona:f_crois',
    'nona:b4': 'pd:clock', 'nona:b5': 'pd:camera', 'nona:a_panda': 'riffle:16', 'nona:p_skater': 'pd:headphones', 'nona:p_chef': 'nona:f_crois', 'nona:f_donut': 'nona:f_boba', 'radix:tri': 'pd:turtle', 'radix:eclipse': 'pd:koala', 'radix:sigma': 'nona:a_owl',
    // epic
    'riffle:6': 'pd:gamepad', 'riffle:9': 'pd:umbrella', 'riffle:10': 'pd:octopus', 'riffle:25': 'pd:lion', 'riffle:26': 'riffle:18', 'nona:b7': 'pd:gamepad', 'nona:b8': 'riffle:7', 'nona:a_shiba': 'pd:lion', 'nona:p_explore': 'nona:a_wolf', 'nona:p_dj': 'pd:octopus', 'nona:f_sushi': 'nona:f_ramen', 'radix:nova': 'pd:umbrella', 'radix:inf': 'riffle:34',
    // legendary, and the four that were called mythic
    'riffle:11': 'riffle:7', 'riffle:27': 'pd:axolotl', 'riffle:35': 'nona:f_matcha', 'nona:b9': 'riffle:7', 'nona:p_astro': 'riffle:19', 'nona:bc': 'riffle:7', 'nona:a_dragon': 'pd:axolotl', 'nona:p_cyber': 'nona:a_koi', 'nona:f_truffle': 'nona:f_matcha'
  });
  const OLDS = Object.keys(OLD), OLD_STARTERS = OLDS.slice(0, 7);
  const now = id => MAP[id] ? id : OLD[id] || DEFAULT; // what any id, old or new, looks like today

  // Avatars a game wrote down itself in the old version, in case it never got to tell the shell
  function fromSaves(saves) {
    const o = [], read = (k, f) => { try { const l = f(JSON.parse(saves[k])); if (Array.isArray(l)) o.push(...l.map(x => k + ':' + x)); } catch (e) {} };
    read('riffle', s => s.own.av); read('nona', s => s.unlockedAvatars); read('radix', s => s.profile.unlockedAvatars);
    return o;
  }
  // Swaps every old avatar in a profile for a new one, in place; true if anything changed. Safe to run any number of times:
  // p.was lists the old ids that were already swapped. Device and server get the same result from the same profile.
  function migrate(p, saves) {
    const before = JSON.stringify([p.unlocked, p.was, p.av]), was = new Set(Array.isArray(p.was) ? p.was : []), all = new Set((Array.isArray(p.unlocked) ? p.unlocked : []).concat(p.av || [], fromSaves(saves || {})));
    const have = new Set([...all].filter(id => MAP[id])), todo = OLDS.filter(id => all.has(id) && !was.has(id)), twice = [];
    for (const id of todo) { if (have.has(OLD[id])) twice.push(id); else have.add(OLD[id]); was.add(id); }
    // its replacement is already owned: another one of the same or higher rarity, or the rarest that is left
    for (const id of twice) {
      const r = MAP[OLD[id]].rar, left = CAT.filter(a => !have.has(a.id)), a = left.filter(a => a.rar >= r).sort((a, b) => a.rar - b.rar)[0] || left.sort((a, b) => b.rar - a.rar)[0];
      if (a) have.add(a.id);
    }
    STARTERS.forEach(id => have.add(id)); OLD_STARTERS.forEach(id => was.add(id));
    p.unlocked = CAT.filter(a => have.has(a.id)).map(a => a.id); p.was = OLDS.filter(id => was.has(id)); p.av = now(p.av);
    return JSON.stringify([p.unlocked, p.was, p.av]) !== before;
  }
  return { CAT, MAP, RARITY, DEFAULT, STARTERS, OLD, OLD_STARTERS, now, migrate };
})();
if (typeof module !== 'undefined') module.exports = AvCat;
