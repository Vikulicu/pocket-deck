/* Shared by the newer games (Twofold and later). build.js puts it in place of the KIT_JS marker, before the engine.
   The game defines before it: GAME (id) and KEY (localStorage key).
   And after it: DEF() (fresh save), MENU, SHEETS, LBSUB(row), statRows(), onReset(), if needed extraStats(), onMonth(), onCfg(key), then calls kit.load() and, once drawn, kit.ready(). */
window.PB=(function(){
 const standalone=(parent===window);let prof={name:'Player',av:'',avSvg:'',unlocked:[]},lbCb=null,subs=[],full=false;
 const post=m=>{if(standalone)return;try{parent.postMessage(Object.assign({p:'parlor',game:GAME},m),'*')}catch(e){}};
 const st=document.createElement('style');st.textContent='.pb-av,.pav{border-radius:50%;overflow:hidden;display:inline-block;flex:none;vertical-align:middle;background:#1c1c20}.pb-av>*,.pav>*{width:100%;height:100%;display:block}';(document.head||document.documentElement).appendChild(st);
 // rendered icons live once in the shell; tools/render-icons.js makes them
 let IC={};try{IC=(!standalone&&parent.ICONS)||{}}catch(e){}
 const ic=(n,s,c)=>'<img class="ic'+(c?' '+c:'')+'" src="'+(IC[n]||'data:,')+'" width="'+s+'" height="'+s+'" alt="" draggable="false">';
 st.textContent+='.ic{display:inline-block;flex:none;vertical-align:middle;object-fit:contain;pointer-events:none}:root{--ic-coin:url('+(IC.coin||'data:,')+');--ic-case:url('+(IC.case||'data:,')+')}';
 document.querySelectorAll('[data-ic]').forEach(e=>{e.src=IC[e.dataset.ic]||'data:,'});
 addEventListener('message',e=>{const d=e.data;if(!d||d.p!=='parlor')return;
  if(d.t==='profile'){prof=d.profile;subs.forEach(f=>{try{f(prof)}catch(x){}})}
  else if(d.t==='safe'){full=!!d.full;document.documentElement.style.setProperty('--safe-top',d.top+'px');try{window.__safe&&window.__safe()}catch(x){}}
  else if(d.t==='suspend'){try{window.__suspend&&window.__suspend()}catch(x){}}
  else if(d.t==='save'){let ok=true;try{ok=window.__save?window.__save()!==false:true}catch(x){ok=false}post({t:'saved',ok})}
  /* the shell asks for the coins of an avatar; no answer if it went wrong, then it asks again with the same id */
  else if(d.t==='charge'){if(e.source!==parent)return;try{const r=window.__charge(d.id,d.cost);post({t:'charged',id:d.id,ok:r===true,err:r===true?'':r})}catch(x){console.error(x)}}
  else if(d.t==='resume'){try{window.__resume&&window.__resume()}catch(x){}}
  else if(d.t==='net'){try{window.__net&&window.__net(d)}catch(x){console.error(x)}}
  else if(d.t==='lb'){lbCb&&lbCb(d.data)}
  else if(d.t==='prize'){try{window.__prize&&window.__prize(d)}catch(x){}}});
 return{game:GAME,ic,avOf:id=>{try{return standalone?'':'<span class="pb-av">'+parent.avInner(id,64)+'</span>'}catch(e){return''}},icon:n=>IC[n]||'data:,',medal:t=>t==='Diamond'?'diamondtier':t.toLowerCase(),embedded:!standalone,isFull:()=>standalone?!!document.fullscreenElement:full,get profile(){return prof},name:()=>prof.name,av:()=>prof.av,has:id=>prof.unlocked.indexOf(id)>=0,
  avHtml:s=>'<span class="pb-av" style="width:'+s+'px;height:'+s+'px">'+(prof.avSvg||'')+'</span>',
  unlock:id=>{if(prof.unlocked.indexOf(id)<0)prof.unlocked.push(id);post({t:'unlock',id})},equip:id=>{prof.av=id;post({t:'equip',id})},
  openProfile:()=>post({t:'openProfile'}),openAvatars:()=>post({t:'openAvatars'}),avs:()=>{try{return parent.AvCat?parent.AvCat.CAT:[]}catch(e){return[]}},home:()=>post({t:'home'}),fullscreen:()=>post({t:'fullscreen'}),
  stats:o=>post({t:'stats',stats:o}),lb:cb=>{lbCb=cb;post({t:'lb'})},prizeDone:d=>post({t:'prizeDone',month:d.month}),friends:()=>post({t:'friends'}),net:(cmd,o)=>post({t:'net',cmd,o}),on:f=>subs.push(f),hello:()=>post({t:'hello'})}
})();
const $=id=>document.getElementById(id),wait=ms=>new Promise(r=>setTimeout(r,ms)),fmt=n=>Math.round(+n||0).toLocaleString('en-US');
const esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const mkey=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')};
const newSeed=()=>crypto.getRandomValues(new Uint32Array(1))[0];
/* ---------- save: coins, xp, streak; bs, bw = best streak and best score this month ---------- */
const BASE=()=>({coins:500,xp:0,streak:0,bs:0,bw:0,season:mkey(),hist:{},cfg:{hap:1},st:{}});
let S=null,cur='',coinsShown=0,hudRaf=0,repT=0;
const lv=()=>Math.floor(S.xp/500),hap=ms=>{if(S.cfg.hap)try{navigator.vibrate&&navigator.vibrate(ms)}catch(e){}};
const fresh=()=>{const b=BASE(),d=DEF();return Object.assign(b,d,{cfg:Object.assign(b.cfg,d.cfg),st:d.st||{}})};
/* store() only writes, save() also reports to the shell */
function store(){try{localStorage.setItem(KEY,JSON.stringify(S))}catch(e){}}
function save(){store();clearTimeout(repT);repT=setTimeout(kit.report,1200)}
function hud(){$('lv').textContent=lv();$('ring').setAttribute('stroke-dashoffset',150.8*(1-(S.xp%500)/500));
 cancelAnimationFrame(hudRaf);const from=coinsShown,to=S.coins,t0=performance.now();
 const step=t=>{const k=Math.min(1,Math.max(0,(t-t0)/700)),e=1-Math.pow(1-k,3);coinsShown=from+(to-from)*e;$('coins').textContent=fmt(coinsShown);if(k<1)hudRaf=requestAnimationFrame(step)};hudRaf=requestAnimationFrame(step)}
const kit={
 load(){S=fresh();try{const o=JSON.parse(localStorage.getItem(KEY));if(o){const d=fresh();S=Object.assign({},d,o,{cfg:Object.assign(d.cfg,o.cfg),st:Object.assign(d.st,o.st),hist:o.hist||{}})}}catch(e){}coinsShown=S.coins;kit.roll()},
 /* a new month starts XP and the monthly bests again; call it before adding any */
 roll(){const k=mkey();if(S.season!=k){if(S.season)S.hist[S.season]=lv();Object.assign(S,{season:k,xp:0,bw:0,bs:0,streak:0});if(typeof onMonth=='function')onMonth();save()}},
 report(){PB.stats(Object.assign({xp:S.xp,streak:S.bs,best:S.bw,season:S.season,level:lv(),coins:S.coins},typeof extraStats=='function'?extraStats():{}))},
 ready(){hud();kit.report();PB.hello()}};
window.__save=()=>{save();return localStorage.getItem(KEY)===JSON.stringify(S)};
/* takes coins for an avatar, once per purchase id: coins and id go into the save together */
window.__charge=(id,cost)=>{const o=S,was=o.paid||[];if(was.includes(id))return true;if(!(cost>0)||!(S.coins>=cost))return'coins';
 S.coins-=cost;o.paid=was.concat(id).slice(-40);if(window.__save()===false){S.coins+=cost;o.paid=was;window.__save();return'save'}hud();return true};
window.__prize=d=>{S.coins+=d.coins;save();hud();toast('Last month: #'+d.place+', +'+fmt(d.coins)+' coins');PB.prizeDone(d)};
/* ---------- toast, confetti ---------- */
let toastT=0;function toast(m){const t=$('toast');t.textContent=m;t.classList.add('on');clearTimeout(toastT);toastT=setTimeout(()=>t.classList.remove('on'),3500)}
function confetti(box,cols){for(let i=0;i<30;i++){const s=document.createElement('span'),a=Math.random()*6.28,r=70+Math.random()*170;s.className='fx';s.style.cssText='background:'+cols[i%cols.length]+';--x:'+Math.cos(a)*r+'px;--y:'+Math.sin(a)*r+'px';box.appendChild(s);setTimeout(()=>s.remove(),1400)}}
/* ---------- sheets ---------- */
let closing=0;const X='<svg width="16" height="16" viewBox="0 0 16 16" stroke="#f4f4f4" stroke-width="2" stroke-linecap="round"><path d="M2 2l12 12M14 2L2 14"/></svg>';
function sheet(title,body,back){const sh=$('sh'),s=$('sheet'),old=sh.querySelector('.sbody'),top=old&&!s.hidden&&sh.dataset.k===cur?old.scrollTop:0;
 closing++;sh.style.transform=sh.style.transition=s.style.opacity=s.style.transition='';sh.innerHTML='<button class="xb" data-x aria-label="Close">'+X+'</button><div class="grab"><i></i></div><div class="sbody">'+(title?'<div class="hd">'+(back?'<button class="bkb" data-go="menu" aria-label="Back">‹</button>':'<span></span>')+'<h2>'+title+'</h2><span></span></div>':'')+body+'</div>';sh.dataset.k=cur;s.hidden=false;if(top)sh.querySelector('.sbody').scrollTop=top}
function closeSheet(){const s=$('sheet'),sh=$('sh');if(s.hidden)return;const id=++closing;sh.style.transition='transform .28s cubic-bezier(.5,0,.9,.4)';sh.style.transform='translateY(100%)';s.style.transition='opacity .28s';s.style.opacity='0';setTimeout(()=>{if(id===closing)s.hidden=true},300)}
const sheetOpen=()=>!$('sheet').hidden;
const seg=(k,a)=>'<div class="seg">'+a.map((x,i)=>'<button data-set="'+k+'" data-v="'+i+'" class="'+(S.cfg[k]==i?'on':'')+'">'+x+'</button>').join('')+'</div>',row=(l,s,x)=>'<div class="rw"><span>'+l+(s?'<small>'+s+'</small>':'')+'</span>'+x+'</div>',RESET='<button class="rst" data-act="reset">Reset progress</button>';
const TI=[['Bronze',0],['Silver',5],['Gold',10],['Emerald',15],['Amethyst',20],['Diamond',30],['Obsidian',40]];
const tier=l=>TI.filter(t=>l>=t[1]).pop()[0],medal=l=>'<div class="md">'+PB.ic(PB.medal(tier(l)),62)+'<b>'+l+'</b></div>';
const menuHtml=()=>'<div class="tg">'+MENU.concat([['stats','stats','Stats'],['lb','trophy','Leaderboard',()=>'Monthly prizes'],['set','settings','Settings'],['home','deck','Deck',()=>'All games']]).map(m=>'<button class="tl" data-go="'+m[0]+'">'+PB.ic(m[1],60)+m[2]+(m[3]?'<small>'+m[3]()+'</small>':'')+'</button>').join('')+'</div>';
function statsHtml(){const d=new Date(),ms=new Date(d.getFullYear(),d.getMonth()+1,1)-d,ks=Object.keys(S.hist).sort().reverse().slice(0,11);
 return'<div class="cd"><div class="lt">'+PB.avHtml(60)+'<div style="flex:1;padding:0 14px;min-width:0"><b>'+esc(PB.name())+'</b><small>Level '+lv()+' · '+tier(lv())+'</small></div>'+medal(lv())+'</div><div class="bar"><div style="width:'+(S.xp%500)/5+'%"></div></div><div class="lt row"><span>XP '+(S.xp%500)+' / 500</span><span>'+PB.ic('history',20)+' '+Math.floor(ms/864e5)+'d '+Math.floor(ms%864e5/36e5)+'h</span></div><button class="sbt" style="margin-top:12px" data-act="prof">Edit profile</button></div>'
 +'<div class="sg">'+statRows().map(r=>'<div><b>'+r[0]+'</b>'+r[1]+'</div>').join('')+'</div>'
 +'<h3>Medals</h3><div class="mg"><div>'+medal(lv())+'Now</div>'+ks.map(k=>'<div>'+medal(S.hist[k])+new Date(+k.slice(0,4),+k.slice(5)-1).toLocaleString('en',{month:'short'})+'</div>').join('')+'</div>'}
function lbHtml(d){const row=r=>'<div class="lbr'+(r.me?' me':'')+'"><span class="lrk">'+r.rank+'</span>'+(r.svg||'')+'<div class="lnm"><b>'+esc(r.name)+'</b><small>'+LBSUB(r)+'</small></div><span class="lxp">'+fmt(r.xp)+' XP</span></div>';
 if(d.off)return'<div class="cnt">The leaderboard needs the hosted version with auto sync on.</div>';if(d.err)return'<div class="cnt">Could not load the leaderboard.</div>';
 return'<div class="cnt" style="margin-bottom:10px">Month-end prizes: '+(d.prizes||[]).map((p,i)=>(i+1)+'. '+fmt(p)).join(' · ')+'</div>'+(d.rows.length?d.rows.map(row).join(''):'<div class="cnt">Nobody has earned XP this month yet.</div>')+(d.me?'<div class="cnt">…</div>'+row(d.me):'')}
function go(n){if(n=='home'){closeSheet();return PB.home()}if(n=='friends'){closeSheet();return PB.friends()}cur=n;
 if(n=='menu')return sheet('',menuHtml());if(n=='stats')return sheet('Stats',statsHtml(),1);
 if(n=='lb'){sheet('Leaderboard','<div id="lbx"><div class="cnt">Loading…</div></div>',1);return PB.lb(d=>{if(cur=='lb'&&$('lbx'))$('lbx').innerHTML=lbHtml(d)})}
 sheet(SHEETS[n][0],SHEETS[n][1](),1)}
/* buttons in a sheet: data-go opens a sheet, data-set changes a setting, data-act runs ACT[name] */
const ACT={prof(){PB.openProfile()},
 reset(b){if(!b.dataset.s){b.dataset.s=1;b.textContent='Tap again to confirm';return}const c=S.cfg;S=fresh();S.cfg=c;save();closeSheet();hud();onReset()}};
$('sh').addEventListener('click',e=>{const b=e.target.closest('[data-go],[data-set],[data-act]');if(!b)return;const d=b.dataset;if(d.go)go(d.go);else if(d.set){S.cfg[d.set]=+d.v;save();if(typeof onCfg=='function')onCfg(d.set);go('set')}else ACT[d.act](b)});
$('sheet').addEventListener('click',e=>{if(e.target.id=='sheet'||e.target.closest('[data-x]'))closeSheet()});
$('menu').onclick=()=>go('menu');$('lvl').onclick=()=>go('stats');
(()=>{let y0=0,t0=0,dy=0,on=false;const sh=$('sh'),s=$('sheet');
 sh.addEventListener('pointerdown',e=>{if(!e.target.closest('.grab'))return;on=true;y0=e.clientY;t0=e.timeStamp;dy=0;sh.style.transition='none';s.style.transition='none';try{sh.setPointerCapture(e.pointerId)}catch(_){}});
 sh.addEventListener('pointermove',e=>{if(!on)return;dy=Math.max(0,e.clientY-y0);sh.style.transform='translateY('+dy+'px)';s.style.opacity=String(1-Math.min(.7,dy/Math.max(1,sh.offsetHeight)))});
 const end=e=>{if(!on)return;on=false;const v=dy/Math.max(1,e.timeStamp-t0);if(dy>sh.offsetHeight*.3||v>.6)closeSheet();else{sh.style.transition='transform .3s var(--ease)';sh.style.transform='translateY(0)';s.style.transition='opacity .3s';s.style.opacity='1'}};
 sh.addEventListener('pointerup',end);sh.addEventListener('pointercancel',end)})();
PB.on(()=>{if(cur=='stats'&&sheetOpen())go('stats')});
