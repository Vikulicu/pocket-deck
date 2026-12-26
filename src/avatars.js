const RiffleAv=(()=>{
const AV=[];
const ball=(n,c,st,r,p)=>AV.push(['Ball '+n,'b',p,'<circle cx="32" cy="32" r="26" fill="'+c+'"/>'+(st?'<path d="M7.3 24A26 26 0 0 1 56.7 24Z" fill="#f4f4f4"/><path d="M7.3 40A26 26 0 0 0 56.7 40Z" fill="#f4f4f4"/>':'')+'<circle cx="32" cy="32" r="11" fill="#f7f7f7"/><text x="32" y="37.5" text-anchor="middle" font-size="15" font-weight="700" font-family="Arial,sans-serif" fill="#1b1b1d">'+n+'</text><ellipse cx="22" cy="19" rx="8" ry="4.5" fill="#fff" opacity=".22"/>','#1f2a24',r]);
[[1,'#f2c230',0,0,2000],[2,'#2f62c9',0,0,2000],[3,'#d23b3b',0,0,2000],[4,'#6b3fa0',0,1,6000],[5,'#ee7d2e',0,1,6000],[6,'#2b8f4f',0,1,6000],[7,'#7a2430',0,2,18000],[8,'#16161a',0,3,0],[9,'#f2c230',1,1,6000],[10,'#2f62c9',1,2,18000],[11,'#d23b3b',1,2,0],[12,'#6b3fa0',1,3,0]].forEach(b=>ball(b[0],b[1],b[2],b[3],b[4]));
const ER=c=>'<circle cx="13" cy="17" r="9" fill="'+c+'"/><circle cx="51" cy="17" r="9" fill="'+c+'"/>',EP=c=>'<path d="M10 28L13 6L28 19Z" fill="'+c+'"/><path d="M54 28L51 6L36 19Z" fill="'+c+'"/>';
const an=(n,r,p,bg,h,ears,mz,ns,pre,post)=>AV.push([n,'a',p,ears+'<circle cx="32" cy="37" r="21" fill="'+h+'"/>'+pre+'<ellipse cx="32" cy="45" rx="10" ry="7" fill="'+mz+'"/><circle cx="23.5" cy="34" r="3" fill="#1c1c22"/><circle cx="40.5" cy="34" r="3" fill="#1c1c22"/><ellipse cx="32" cy="41.5" rx="3.2" ry="2.2" fill="'+ns+'"/>'+post,bg,r]);
an('Cat',0,2000,'#3b2a4a','#f0a64a',EP('#f0a64a'),'#fde3c4','#e86a8a','','<path d="M6 42h10M6 47l10-2M58 42H48M58 47l-10-2" stroke="#fff" stroke-width="1.4" stroke-linecap="round" opacity=".8"/>');
an('Dog',0,2000,'#2d3a55','#c98f5a',ER('#7b5232'),'#f3d9b8','#2b2b30','','');
an('Pig',0,2000,'#3d2a3a','#f3a1b5',EP('#f08aa3'),'#f08aa3','#a8456a','','<circle cx="29" cy="45" r="1.4" fill="#a8456a"/><circle cx="35" cy="45" r="1.4" fill="#a8456a"/>');
an('Fox',1,6000,'#2e2a40','#e8743b',EP('#e8743b'),'#fff2e0','#222','','');
an('Panda',1,6000,'#223a34','#f4f4f4',ER('#1c1c22'),'#f4f4f4','#1c1c22','<ellipse cx="23" cy="34" rx="5.5" ry="6.5" fill="#1c1c22"/><ellipse cx="41" cy="34" rx="5.5" ry="6.5" fill="#1c1c22"/>','<circle cx="24.5" cy="32.5" r="1.6" fill="#fff"/><circle cx="39.5" cy="32.5" r="1.6" fill="#fff"/>');
an('Frog',1,6000,'#2a3d2c','#5fc16a','','#8fdc96','#2f7a3a','<circle cx="22" cy="22" r="8" fill="#5fc16a"/><circle cx="42" cy="22" r="8" fill="#5fc16a"/><circle cx="22" cy="22" r="4.6" fill="#fff"/><circle cx="42" cy="22" r="4.6" fill="#fff"/><circle cx="22" cy="22" r="2.3" fill="#1c1c22"/><circle cx="42" cy="22" r="2.3" fill="#1c1c22"/>','<circle cx="23.5" cy="34" r="3.6" fill="#5fc16a"/><circle cx="40.5" cy="34" r="3.6" fill="#5fc16a"/><path d="M24 46q8 6 16 0" stroke="#2f7a3a" stroke-width="2" fill="none" stroke-linecap="round"/>');
an('Bear',2,18000,'#3a2f2a','#8b5a3c',ER('#8b5a3c'),'#d9b48a','#2b2b30','','');
an('Rabbit',3,0,'#33284a','#f7f0f3','<ellipse cx="22" cy="12" rx="6" ry="13" fill="#f7f0f3"/><ellipse cx="42" cy="12" rx="6" ry="13" fill="#f7f0f3"/><ellipse cx="22" cy="13" rx="3" ry="9" fill="#f5b3c6"/><ellipse cx="42" cy="13" rx="3" ry="9" fill="#f5b3c6"/>','#fff','#f08aa3','','');
const pe=(n,r,p,bg,sk,hr,st,sh,ex)=>{const cap='<path d="M15 34a17 17 0 0 1 34 0c-5-3-11-6-17-6s-12 3-17 6z" fill="'+hr+'"/>',bk=st=='l'?'<rect x="13" y="28" width="38" height="30" rx="15" fill="'+hr+'"/>':st=='c'?'<circle cx="19" cy="27" r="8" fill="'+hr+'"/><circle cx="32" cy="22" r="9" fill="'+hr+'"/><circle cx="45" cy="27" r="8" fill="'+hr+'"/><circle cx="14" cy="36" r="6" fill="'+hr+'"/><circle cx="50" cy="36" r="6" fill="'+hr+'"/>':st=='b'?'<circle cx="32" cy="14" r="7" fill="'+hr+'"/>':'',top=st=='k'?'<path d="M14 32a18 18 0 0 1 36 0z" fill="'+hr+'"/><rect x="12" y="31" width="30" height="5" rx="2.5" fill="'+hr+'"/>':cap;
 AV.push([n,'p',p,bk+'<path d="M8 64a24 20 0 0 1 48 0z" fill="'+sh+'"/><circle cx="32" cy="36" r="17" fill="'+sk+'"/>'+top+'<circle cx="26" cy="37" r="2" fill="#2a2024"/><circle cx="38" cy="37" r="2" fill="#2a2024"/><path d="M27 44q5 4 10 0" stroke="#7a2e3a" stroke-width="2" fill="none" stroke-linecap="round"/>'+ex,bg,r])};
const GL='<circle cx="26" cy="37" r="5" fill="none" stroke="#2a2024" stroke-width="1.6"/><circle cx="38" cy="37" r="5" fill="none" stroke="#2a2024" stroke-width="1.6"/><path d="M31 37h2" stroke="#2a2024" stroke-width="1.6"/>';
pe('Alex',0,2000,'#2d3a55','#f2c9a5','#2b2420','s','#4a6fa5','');
pe('Sam',0,2000,'#3b2f2a','#c98f6a','#1d1715','l','#a5546b','');
pe('Robin',0,2000,'#2c3b32','#f6d3b8','#8a4b2a','c','#4f8f6b','');
pe('Casey',1,6000,'#3a3350','#8a5a3b','#16120f','b','#d1a23a','');
pe('Jordan',1,6000,'#2a3340','#f2c9a5','#d9a441','s','#7a4fb5',GL);
pe('Morgan',2,18000,'#3a2a2e','#6b4429','#2f6fd6','k','#c0392b','');
pe('Quinn',2,18000,'#2a2f3f','#f6d3b8','#b0b8c4','l','#2f2f3a',GL);
pe('Phantom',3,0,'#1a1a22','#d9d4cc','#0e0e12','s','#101018','<rect x="18" y="33" width="28" height="7" rx="3" fill="#0e0e12"/>');
AV.push(['Donut','f',2000,'<circle cx="32" cy="34" r="21" fill="#d9a066"/><circle cx="32" cy="31" r="20" fill="#f48fb1"/><circle cx="32" cy="31" r="6.5" fill="#3a2a3a"/><path d="M20 22l4 2M40 20l-3 3M44 34l-4-1M22 40l4-2M33 16l-1 4" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/>','#3a2a3a',0]);
AV.push(['Pizza','f',2000,'<path d="M32 58L9 16Q32 4 55 16Z" fill="#f3c25f"/><path d="M9 16Q32 4 55 16l-2 6Q32 11 11 22z" fill="#d98a4a"/><circle cx="27" cy="26" r="4.5" fill="#d0463b"/><circle cx="39" cy="31" r="4.5" fill="#d0463b"/><circle cx="31" cy="42" r="3.8" fill="#d0463b"/>','#3a2f2a',0]);
AV.push(['Burger','f',2000,'<path d="M12 30a20 16 0 0 1 40 0z" fill="#e0a05a"/><rect x="11" y="31" width="42" height="5" rx="2.5" fill="#5fc16a"/><rect x="11" y="36" width="42" height="7" rx="3.5" fill="#6b3a24"/><path d="M12 45h40a8 8 0 0 1-8 8H20a8 8 0 0 1-8-8z" fill="#e0a05a"/><circle cx="26" cy="22" r="1.3" fill="#fbe3b8"/><circle cx="34" cy="19" r="1.3" fill="#fbe3b8"/><circle cx="41" cy="23" r="1.3" fill="#fbe3b8"/>','#2d3a55',0]);
AV.push(['Cherries','f',6000,'<path d="M22 46Q26 22 40 12M42 46Q40 26 40 12" stroke="#3f8a45" stroke-width="3" fill="none" stroke-linecap="round"/><circle cx="22" cy="46" r="9" fill="#d0243b"/><circle cx="42" cy="46" r="9" fill="#d0243b"/><path d="M40 12q10-4 14 4q-10 4-14-4z" fill="#5fc16a"/><circle cx="19" cy="43" r="2.2" fill="#fff" opacity=".4"/><circle cx="39" cy="43" r="2.2" fill="#fff" opacity=".4"/>','#2f2a40',1]);
AV.push(['Apple','f',6000,'<path d="M32 22c-6-6-18-2-18 12 0 12 8 22 14 22 2 0 2-1 4-1s2 1 4 1c6 0 14-10 14-22 0-14-12-18-18-12z" fill="#d0243b"/><path d="M32 22q0-8 6-10" stroke="#6b3a24" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M34 16q8-6 14 0q-8 6-14 0z" fill="#5fc16a"/>','#2a3d2c',1]);
AV.push(['Cookie','f',6000,'<circle cx="32" cy="33" r="22" fill="#d9a066"/><circle cx="24" cy="26" r="3.5" fill="#4a2a1c"/><circle cx="38" cy="24" r="3" fill="#4a2a1c"/><circle cx="42" cy="37" r="3.6" fill="#4a2a1c"/><circle cx="27" cy="40" r="3.2" fill="#4a2a1c"/><circle cx="33" cy="32" r="2.4" fill="#4a2a1c"/>','#33284a',1]);
AV.push(['Strawberry','f',18000,'<path d="M32 56C16 46 12 30 16 24c6-6 26-6 32 0 4 6 0 22-16 32z" fill="#e0344c"/><path d="M20 24l12-8 12 8-12 5z" fill="#5fc16a"/><circle cx="24" cy="34" r="1.3" fill="#ffe1a0"/><circle cx="34" cy="38" r="1.3" fill="#ffe1a0"/><circle cx="42" cy="32" r="1.3" fill="#ffe1a0"/><circle cx="30" cy="46" r="1.3" fill="#ffe1a0"/>','#2d2a40',2]);
AV.push(['Fried egg','f',0,'<path d="M14 36c-4-14 10-22 20-18s22 2 18 18-14 20-24 18-12-6-14-18z" fill="#fafafa"/><circle cx="32" cy="35" r="9" fill="#f5b82e"/><circle cx="29" cy="32" r="2.5" fill="#fff" opacity=".6"/>','#3a3a2a',3]);
const avSvg=i=>{const a=AV[i]||AV[0];return'<svg viewBox="0 0 64 64"><rect width="64" height="64" fill="'+a[4]+'"/>'+a[3]+'</svg>'};
const avHtml=(i,s)=>'<div class="avt" style="width:'+s+'px;height:'+s+'px">'+avSvg(i)+'</div>';
return{AV,avSvg};})();
const NonaAv=(()=>{
const RARITIES = {
  common:    { label: "Common",    color: "#8b8f94", refund: 150 },
  rare:      { label: "Rare",      color: "#5ea4f5", refund: 450 },
  epic:      { label: "Epic",      color: "#b48ef7", refund: 1200 },
  legendary: { label: "Legendary", color: "#f6c86a", refund: 2800 },
  mythic:    { label: "Mythic",    color: "#6ee7b7", refund: 5500 }
};

const AVATAR_SETS = [
  { id: "all",      label: "All" },
  { id: "billiard", label: "Billiard" },
  { id: "animals",  label: "Animals" },
  { id: "people",   label: "People" },
  { id: "food",     label: "Food" }
];

const AVATARS = [
  // Billiard Balls (9)
  { id: "b1", name: "1-Yellow", set: "billiard", rarity: "common",    src: "shop", cost: 400,  bg: "#e7b932", num: "1" },
  { id: "b2", name: "2-Blue",   set: "billiard", rarity: "common",    src: "shop", cost: 450,  bg: "#2b6cd4", num: "2" },
  { id: "b3", name: "3-Red",    set: "billiard", rarity: "common",    src: "shop", cost: 500,  bg: "#c93838", num: "3" },
  { id: "b4", name: "4-Purple", set: "billiard", rarity: "rare",      src: "shop", cost: 1300, bg: "#6c48a8", num: "4" },
  { id: "b5", name: "5-Orange", set: "billiard", rarity: "rare",      src: "shop", cost: 1500, bg: "#d96c2a", num: "5" },
  { id: "b7", name: "7-Maroon", set: "billiard", rarity: "epic",      src: "case", cost: 0,    bg: "#7d2432", num: "7" },
  { id: "b8", name: "8-Ball",   set: "billiard", rarity: "epic",      src: "shop", cost: 3800, bg: "#17171b", num: "8" },
  { id: "b9", name: "9-Stripe", set: "billiard", rarity: "legendary", src: "case", cost: 0,    bg: "#e9b93b", num: "9", stripe: true },
  { id: "bc", name: "Cue Prism",set: "billiard", rarity: "mythic",    src: "case", cost: 0,    bg: "#141418", num: "", prism: true },
  // Animals (9)
  { id: "a_fox",    name: "Fox",          set: "animals", rarity: "common",    src: "starter", cost: 0,    bg: "#2a201b" },
  { id: "a_cat",    name: "Cat",          set: "animals", rarity: "common",    src: "shop",    cost: 450,  bg: "#23252c" },
  { id: "a_frog",   name: "Frog",         set: "animals", rarity: "common",    src: "shop",    cost: 550,  bg: "#1d2a20" },
  { id: "a_panda",  name: "Panda",        set: "animals", rarity: "rare",      src: "shop",    cost: 1400, bg: "#222428" },
  { id: "a_owl",    name: "Owl",          set: "animals", rarity: "rare",      src: "shop",    cost: 1600, bg: "#26212c" },
  { id: "a_wolf",   name: "Wolf",         set: "animals", rarity: "epic",      src: "shop",    cost: 3600, bg: "#1f242b" },
  { id: "a_shiba",  name: "Shiba",        set: "animals", rarity: "epic",      src: "case",    cost: 0,    bg: "#2c2219" },
  { id: "a_koi",    name: "Golden Koi",   set: "animals", rarity: "legendary", src: "case",    cost: 0,    bg: "#241d15" },
  { id: "a_dragon", name: "Frost Dragon", set: "animals", rarity: "mythic",    src: "case",    cost: 0,    bg: "#132224" },
  // People (8)
  { id: "p_classic", name: "Classic",    set: "people", rarity: "common",    src: "starter", cost: 0,    bg: "#242429" },
  { id: "p_coder",   name: "Coder",      set: "people", rarity: "common",    src: "shop",    cost: 500,  bg: "#1d222b" },
  { id: "p_skater",  name: "Beanie",     set: "people", rarity: "rare",      src: "shop",    cost: 1200, bg: "#252028" },
  { id: "p_chef",    name: "Chef",       set: "people", rarity: "rare",      src: "shop",    cost: 1500, bg: "#232327" },
  { id: "p_explore", name: "Explorer",   set: "people", rarity: "epic",      src: "shop",    cost: 3500, bg: "#24261e" },
  { id: "p_dj",      name: "DJ",         set: "people", rarity: "epic",      src: "case",    cost: 0,    bg: "#211d2e" },
  { id: "p_astro",   name: "Astronaut",  set: "people", rarity: "legendary", src: "case",    cost: 0,    bg: "#171c26" },
  { id: "p_cyber",   name: "Cyber Visor",set: "people", rarity: "mythic",    src: "case",    cost: 0,    bg: "#121f22" },
  // Food (8)
  { id: "f_onigiri", name: "Onigiri",    set: "food", rarity: "common",    src: "shop", cost: 400,  bg: "#24262b" },
  { id: "f_avo",     name: "Avocado",    set: "food", rarity: "common",    src: "shop", cost: 500,  bg: "#1d261f" },
  { id: "f_crois",   name: "Croissant",  set: "food", rarity: "rare",      src: "shop", cost: 1300, bg: "#29221b" },
  { id: "f_donut",   name: "Donut",      set: "food", rarity: "rare",      src: "shop", cost: 1600, bg: "#2b1f27" },
  { id: "f_boba",    name: "Boba Tea",   set: "food", rarity: "rare",      src: "shop", cost: 1800, bg: "#27221d" },
  { id: "f_sushi",   name: "Nigiri",     set: "food", rarity: "epic",      src: "shop", cost: 4200, bg: "#271f1e" },
  { id: "f_ramen",   name: "Ramen",      set: "food", rarity: "epic",      src: "case", cost: 0,    bg: "#291e1a" },
  { id: "f_matcha",  name: "Matcha Cake",set: "food", rarity: "legendary", src: "case", cost: 0,    bg: "#1c261c" },
  { id: "f_truffle", name: "Star Truffle",set:"food", rarity: "mythic",    src: "case", cost: 0,    bg: "#1b1826" }
];
const AVATAR_MAP = Object.fromEntries(AVATARS.map(a => [a.id, a]));

const CASES = [
  { id: "standard", name: "Standard Case", cost: 1200, odds: { common: 48, rare: 32, epic: 14, legendary: 5, mythic: 1 } },
  { id: "premier",  name: "Premier Case",  cost: 3200, odds: { common: 0,  rare: 52, epic: 30, legendary: 14, mythic: 4 } },
  { id: "obsidian", name: "Obsidian Case", cost: 7500, odds: { common: 0,  rare: 0,  epic: 54, legendary: 34, mythic: 12 } }
];

const THEMES = [
  { id: "obsidian", name: "Obsidian Pure", cost: 0,   sw: "#1c1c20" },
  { id: "slate",    name: "Slate Midnight",cost: 400, sw: "#232a36" },
  { id: "moss",     name: "Deep Moss",     cost: 600, sw: "#222c27" },
  { id: "ash",      name: "Warm Ash",      cost: 800, sw: "#2c2724" }
];
const ACCENTS = [
  { id: "mint",  name: "Mint",  cost: 0,   sw: "#6ee7b7" },
  { id: "amber", name: "Amber", cost: 500, sw: "#f6c86a" },
  { id: "ice",   name: "Ice",   cost: 500, sw: "#7dd3fc" },
  { id: "rose",  name: "Rose",  cost: 700, sw: "#fda4af" }
];
const SHAPES = [
  { id: "soft",  name: "Soft Rounded", cost: 0,   r: "6px" },
  { id: "pill",  name: "Pill",         cost: 350, r: "14px" },
  { id: "crisp", name: "Crisp Square", cost: 350, r: "2px" }
];

const MEDAL_TIERS = [
  { name: "Bronze",   min: 0,    grad: "radial-gradient(circle at 30% 30%, #e0a97a, #8b5a2b)" },
  { name: "Silver",   min: 500,  grad: "radial-gradient(circle at 30% 30%, #f4f4f6, #8b8f94)" },
  { name: "Gold",     min: 1500, grad: "radial-gradient(circle at 30% 30%, #fde68a, #d99b26)" },
  { name: "Emerald",  min: 3000, grad: "radial-gradient(circle at 30% 30%, #6ee7b7, #047857)" },
  { name: "Amethyst", min: 4800, grad: "radial-gradient(circle at 30% 30%, #d8b4fe, #6d28d9)" },
  { name: "Diamond",  min: 6500, grad: "radial-gradient(circle at 30% 30%, #e0f2fe, #38bdf8)" },
  { name: "Obsidian", min: 8500, grad: "radial-gradient(circle at 30% 30%, #52525b, #111113)" }
];
function getMedalTier(monthlyXP){
  let t = MEDAL_TIERS[0];
  for(const m of MEDAL_TIERS) if(monthlyXP >= m.min) t = m;
  return t;
}

/* Unique SVG ID counter so identical avatars never clash on <defs> */
let _svgSeq = 0;
function renderAvatarSVG(id, size = 40){
  const a = AVATAR_MAP[id] || AVATAR_MAP.a_fox;
  const uid = `av${++_svgSeq}`;
  let defs = `<radialGradient id="${uid}g" cx="32%" cy="28%" r="72%"><stop offset="0%" stop-color="#fff" stop-opacity=".22"/><stop offset="100%" stop-color="#000" stop-opacity=".35"/></radialGradient>`;
  let body = "";

  if(a.set === "billiard"){
    if(a.prism){
      defs += `<linearGradient id="${uid}p" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#6ee7b7"/><stop offset="50%" stop-color="#7dd3fc"/><stop offset="100%" stop-color="#f6c86a"/></linearGradient>`;
      body = `<circle cx="32" cy="32" r="24" fill="#141418" stroke="url(#${uid}p)" stroke-width="2"/>
        <polygon points="32,14 48,32 32,50 16,32" fill="url(#${uid}p)" fill-opacity=".28" stroke="url(#${uid}p)" stroke-width="1.5"/>
        <circle cx="32" cy="32" r="6" fill="#f4f4f4"/>`;
    } else if(a.stripe){
      body = `<clipPath id="${uid}c"><circle cx="32" cy="32" r="24"/></clipPath>
        <circle cx="32" cy="32" r="24" fill="#f2efe9"/>
        <rect x="4" y="19" width="56" height="26" fill="${a.bg}" clip-path="url(#${uid}c)"/>
        <circle cx="32" cy="32" r="24" fill="url(#${uid}g)"/>
        <circle cx="32" cy="32" r="10.5" fill="#f7f7f5"/>
        <text x="32" y="36.5" font-size="13" font-weight="600" fill="#111" text-anchor="middle">${a.num}</text>`;
    } else {
      body = `<circle cx="32" cy="32" r="24" fill="${a.bg}"/>
        <circle cx="32" cy="32" r="24" fill="url(#${uid}g)"/>
        <ellipse cx="23" cy="19" rx="7" ry="3.5" fill="#fff" fill-opacity=".35" transform="rotate(-28 23 19)"/>
        <circle cx="32" cy="32" r="10.5" fill="#f7f7f5"/>
        <text x="32" y="36.5" font-size="13" font-weight="600" fill="#111" text-anchor="middle">${a.num}</text>`;
    }
  } else if(a.set === "animals"){
    if(a.id === "a_fox") body = `<polygon points="16,18 24,28 15,34" fill="#e07a3f"/><polygon points="48,18 40,28 49,34" fill="#e07a3f"/><circle cx="32" cy="34" r="17" fill="#e68a4d"/><path d="M18 39 Q32 52 46 39 L32 49 Z" fill="#f4f1ea"/><circle cx="25" cy="33" r="2.2" fill="#111"/><circle cx="39" cy="33" r="2.2" fill="#111"/><circle cx="32" cy="40" r="2.8" fill="#1a1a1f"/>`;
    else if(a.id === "a_cat") body = `<polygon points="16,20 26,28 16,33" fill="#9ca3af"/><polygon points="48,20 38,28 48,33" fill="#9ca3af"/><circle cx="32" cy="35" r="16" fill="#a8b0bc"/><circle cx="25" cy="33" r="2.3" fill="#111"/><circle cx="39" cy="33" r="2.3" fill="#111"/><polygon points="30,38 34,38 32,41" fill="#e298a8"/>`;
    else if(a.id === "a_frog") body = `<circle cx="22" cy="23" r="7" fill="#5da66b"/><circle cx="42" cy="23" r="7" fill="#5da66b"/><circle cx="22" cy="22" r="2.6" fill="#111"/><circle cx="42" cy="22" r="2.6" fill="#111"/><ellipse cx="32" cy="37" rx="18" ry="13" fill="#63b572"/><path d="M24 39 Q32 45 40 39" fill="none" stroke="#1b3a22" stroke-width="2" stroke-linecap="round"/>`;
    else if(a.id === "a_panda") body = `<circle cx="19" cy="21" r="7" fill="#18181b"/><circle cx="45" cy="21" r="7" fill="#18181b"/><circle cx="32" cy="35" r="17" fill="#f0f0f2"/><ellipse cx="25" cy="33" rx="4.5" ry="3.8" fill="#18181b"/><ellipse cx="39" cy="33" rx="4.5" ry="3.8" fill="#18181b"/><circle cx="25" cy="32.5" r="1.4" fill="#fff"/><circle cx="39" cy="32.5" r="1.4" fill="#fff"/><ellipse cx="32" cy="40" rx="3" ry="2" fill="#18181b"/>`;
    else if(a.id === "a_owl") body = `<circle cx="32" cy="34" r="18" fill="#6c5c4f"/><circle cx="24" cy="31" r="6.5" fill="#e7e1d8"/><circle cx="40" cy="31" r="6.5" fill="#e7e1d8"/><circle cx="24" cy="31" r="2.8" fill="#111"/><circle cx="40" cy="31" r="2.8" fill="#111"/><polygon points="29,36 35,36 32,42" fill="#f6c86a"/>`;
    else if(a.id === "a_wolf") body = `<polygon points="15,17 25,27 16,35" fill="#6b7280"/><polygon points="49,17 39,27 48,35" fill="#6b7280"/><circle cx="32" cy="35" r="17" fill="#7c8594"/><path d="M19 40 L32 49 L45 40 L32 35 Z" fill="#e5e7eb"/><circle cx="25" cy="32" r="2.3" fill="#6ee7b7"/><circle cx="39" cy="32" r="2.3" fill="#6ee7b7"/><circle cx="32" cy="40" r="2.6" fill="#111"/>`;
    else if(a.id === "a_shiba") body = `<polygon points="16,18 25,27 16,33" fill="#d4934f"/><polygon points="48,18 39,27 48,33" fill="#d4934f"/><circle cx="32" cy="35" r="17" fill="#dfa05a"/><ellipse cx="32" cy="41" rx="11" ry="8" fill="#f7efe3"/><circle cx="25" cy="32" r="2.2" fill="#111"/><circle cx="39" cy="32" r="2.2" fill="#111"/><ellipse cx="32" cy="38" rx="3" ry="2" fill="#111"/>`;
    else if(a.id === "a_koi") body = `<path d="M14 40 C16 20, 44 16, 48 34 C44 50, 22 48, 14 40 Z" fill="#f6c86a"/><path d="M14 40 L8 31 L10 47 Z" fill="#e07a3f"/><circle cx="40" cy="30" r="2.4" fill="#111"/><circle cx="29" cy="31" r="5" fill="#e0563f"/>`;
    else body = `<polygon points="16,16 26,26 16,30" fill="#6ee7b7"/><polygon points="48,16 38,26 48,30" fill="#6ee7b7"/><path d="M20 44 L32 18 L44 44 L32 50 Z" fill="#2c4c52" stroke="#6ee7b7" stroke-width="1.8"/><circle cx="26" cy="34" r="2.3" fill="#6ee7b7"/><circle cx="38" cy="34" r="2.3" fill="#6ee7b7"/>`;
  } else if(a.set === "people"){
    body = `<path d="M14 54 C16 42, 48 42, 50 54 Z" fill="#3a3d46"/>
      <circle cx="32" cy="28" r="13" fill="#e0c2a8"/>`;
    if(a.id === "p_classic") body = `<path d="M14 54 C16 42, 48 42, 50 54 Z" fill="#525560"/><circle cx="32" cy="27" r="12" fill="#d4d4d8"/>`;
    else if(a.id === "p_coder") body += `<path d="M19 26 Q32 12 45 26" fill="#27272a"/><rect x="21" y="25" width="9" height="6" rx="2" fill="none" stroke="#18181b" stroke-width="2"/><rect x="34" y="25" width="9" height="6" rx="2" fill="none" stroke="#18181b" stroke-width="2"/><line x1="30" y1="28" x2="34" y2="28" stroke="#18181b" stroke-width="2"/>`;
    else if(a.id === "p_skater") body += `<path d="M18 26 Q32 10 46 26 Z" fill="#b48ef7"/><rect x="18" y="23" width="28" height="4" rx="2" fill="#9a72e6"/>`;
    else if(a.id === "p_chef") body += `<path d="M19 23 Q15 12 25 14 Q32 7 39 14 Q49 12 45 23 Z" fill="#f4f4f4"/>`;
    else if(a.id === "p_explore") body += `<ellipse cx="32" cy="21" rx="18" ry="4" fill="#8b6f47"/><path d="M21 21 Q32 8 43 21 Z" fill="#a08156"/>`;
    else if(a.id === "p_dj") body += `<path d="M17 29 A15 15 0 0 1 47 29" fill="none" stroke="#6ee7b7" stroke-width="3.5"/><rect x="13" y="25" width="6" height="11" rx="3" fill="#6ee7b7"/><rect x="45" y="25" width="6" height="11" rx="3" fill="#6ee7b7"/>`;
    else if(a.id === "p_astro") body = `<path d="M14 54 C16 42, 48 42, 50 54 Z" fill="#d4d4d8"/><circle cx="32" cy="29" r="15" fill="#f4f4f4"/><rect x="21" y="21" width="22" height="14" rx="7" fill="#1e293b"/><ellipse cx="27" cy="25" rx="4" ry="2" fill="#7dd3fc" fill-opacity=".6"/>`;
    else body += `<rect x="18" y="23" width="28" height="8" rx="4" fill="#111" stroke="#6ee7b7" stroke-width="1.8"/><line x1="22" y1="27" x2="42" y2="27" stroke="#6ee7b7" stroke-width="2" stroke-linecap="round"/>`;
  } else {
    if(a.id === "f_onigiri") body = `<polygon points="32,14 50,46 14,46" fill="#f4f4f4" stroke="#e5e5e5" stroke-width="2" stroke-linejoin="round"/><rect x="24" y="34" width="16" height="12" rx="2" fill="#18181b"/>`;
    else if(a.id === "f_avo") body = `<ellipse cx="32" cy="33" rx="15" ry="20" fill="#4f7d3a"/><ellipse cx="32" cy="34" rx="11.5" ry="16" fill="#b7d972"/><circle cx="32" cy="38" r="7" fill="#6e4427"/>`;
    else if(a.id === "f_crois") body = `<path d="M14 38 C16 20, 48 20, 50 38 C42 32, 22 32, 14 38 Z" fill="#d99748"/><path d="M25 24 L27 33 M39 24 L37 33" stroke="#9e6220" stroke-width="2"/>`;
    else if(a.id === "f_donut") body = `<circle cx="32" cy="32" r="20" fill="#d9a066"/><circle cx="32" cy="32" r="17" fill="#ec8fb4"/><circle cx="32" cy="32" r="7" fill="${a.bg}"/><circle cx="24" cy="22" r="1.8" fill="#f6c86a"/><circle cx="41" cy="25" r="1.8" fill="#6ee7b7"/><circle cx="36" cy="42" r="1.8" fill="#f4f4f4"/>`;
    else if(a.id === "f_boba") body = `<rect x="21" y="21" width="22" height="28" rx="5" fill="#d9b38c"/><path d="M18 21 H46" stroke="#f4f4f4" stroke-width="3.5" stroke-linecap="round"/><line x1="34" y1="11" x2="32" y2="21" stroke="#6ee7b7" stroke-width="3" stroke-linecap="round"/><circle cx="26" cy="43" r="2.6" fill="#18181b"/><circle cx="33" cy="44" r="2.6" fill="#18181b"/><circle cx="38" cy="42" r="2.6" fill="#18181b"/>`;
    else if(a.id === "f_sushi") body = `<rect x="16" y="30" width="32" height="14" rx="7" fill="#f4f4f4"/><path d="M14 32 Q32 16 50 32 Z" fill="#e86f51"/><path d="M24 25 L22 31 M32 23 L30 31 M40 25 L38 31" stroke="#ffd6c9" stroke-width="1.5"/>`;
    else if(a.id === "f_ramen") body = `<path d="M13 30 H51 A19 19 0 0 1 13 30 Z" fill="#c94b3b"/><rect x="13" y="28" width="38" height="4" rx="2" fill="#f4f4f4"/><circle cx="27" cy="25" r="4" fill="#f6c86a"/><line x1="28" y1="22" x2="48" y2="14" stroke="#d99748" stroke-width="2.5" stroke-linecap="round"/>`;
    else if(a.id === "f_matcha") body = `<polygon points="15,43 32,22 49,43" fill="#77b255"/><rect x="15" y="36" width="34" height="8" rx="2" fill="#f4f4f4"/><circle cx="32" cy="20" r="3.5" fill="#f6c86a"/>`;
    else body = `<circle cx="32" cy="34" r="18" fill="#3a2c4f" stroke="#6ee7b7" stroke-width="1.8"/><polygon points="32,16 35,26 45,29 35,32 32,42 29,32 19,29 29,26" fill="#f6c86a"/>`;
  }
  return `<svg width="${size}" height="${size}" viewBox="0 0 64 64"><defs>${defs}</defs><circle cx="32" cy="32" r="32" fill="${a.bg}"/>${body}</svg>`;
}


return{AVATARS,RARITIES,renderAvatarSVG};})();
const RadixAv=(()=>{
const AVATARS = [
    { id: 'root',    tab: 'Roots',  name: 'Radix',  rarity: 'Common', cost: 0 },
    { id: 'ring',    tab: 'Roots',  name: 'Unit',   rarity: 'Common', cost: 0 },
    { id: 'tri',     tab: 'Roots',  name: 'Simplex',rarity: 'Rare',   cost: 500 },
    { id: 'orbit',   tab: 'Orbits', name: 'Pulse',  rarity: 'Common', cost: 0 },
    { id: 'eclipse', tab: 'Orbits', name: 'Phase',  rarity: 'Rare',   cost: 750 },
    { id: 'nova',    tab: 'Orbits', name: 'Vector', rarity: 'Epic',   cost: 1400 },
    { id: 'delta',   tab: 'Glyphs', name: 'Delta',  rarity: 'Common', cost: 0 },
    { id: 'sigma',   tab: 'Glyphs', name: 'Sigma',  rarity: 'Rare',   cost: 900 },
    { id: 'inf',     tab: 'Glyphs', name: 'Lemniscate', rarity: 'Epic', cost: 1600 }
  ];
function avatarSvg(id, size = 32) {
    const c = 'currentColor';
    switch (id) {
      case 'root': return `<svg width="${size}" height="${size}" viewBox="0 0 36 36" fill="none" stroke="${c}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 20h5l5 10 6-22h8"/></svg>`;
      case 'tri': return `<svg width="${size}" height="${size}" viewBox="0 0 36 36" fill="none" stroke="#6ee7b7" stroke-width="2" stroke-linejoin="round"><polygon points="18,6 30,28 6,28"/></svg>`;
      case 'orbit': return `<svg width="${size}" height="${size}" viewBox="0 0 36 36" fill="none" stroke="${c}" stroke-width="2"><circle cx="18" cy="18" r="4" fill="${c}"/><circle cx="18" cy="18" r="11" opacity=".5"/></svg>`;
      case 'eclipse': return `<svg width="${size}" height="${size}" viewBox="0 0 36 36" fill="none" stroke="#6ee7b7" stroke-width="2"><circle cx="18" cy="18" r="10"/><circle cx="23" cy="14" r="5" fill="var(--row)"/></svg>`;
      case 'nova': return `<svg width="${size}" height="${size}" viewBox="0 0 36 36" fill="none" stroke="#f6c86a" stroke-width="1.8"><ellipse cx="18" cy="18" rx="13" ry="5" transform="rotate(-30 18 18)"/><ellipse cx="18" cy="18" rx="13" ry="5" transform="rotate(30 18 18)"/><circle cx="18" cy="18" r="2.5" fill="#f6c86a"/></svg>`;
      case 'delta': return `<svg width="${size}" height="${size}" viewBox="0 0 36 36" fill="none" stroke="${c}" stroke-width="2" stroke-linejoin="round"><path d="M18 8L28 27H8L18 8Z"/><line x1="18" y1="8" x2="18" y2="27" opacity=".4"/></svg>`;
      case 'sigma': return `<svg width="${size}" height="${size}" viewBox="0 0 36 36" fill="none" stroke="#6ee7b7" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M25 9H11l8 9-8 9h14"/></svg>`;
      case 'inf': return `<svg width="${size}" height="${size}" viewBox="0 0 36 36" fill="none" stroke="#f6c86a" stroke-width="2" stroke-linecap="round"><path d="M18 18c-3-4-9-4-9 0s6 4 9 0 9-4 9 0-6 4-9 0z"/></svg>`;
      default: return `<svg width="${size}" height="${size}" viewBox="0 0 36 36" fill="none" stroke="${c}" stroke-width="2"><circle cx="18" cy="18" r="10"/></svg>`;
    }
  }

  
return{AVATARS,avatarSvg};})();
