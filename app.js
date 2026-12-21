/* =========================================================
   1) PASTE YOUR FIREBASE CONFIG HERE (Project settings → Your apps → Web app)
   ========================================================= */
const firebaseConfig = {
  apiKey: "AIzaSyCkIjTkdYJwcsPORxPbWoLJT4Ipxbh306c",
  authDomain: "habit-tracker-291f6.firebaseapp.com",
  projectId: "habit-tracker-291f6",
  storageBucket: "habit-tracker-291f6.firebasestorage.app",
  messagingSenderId: "912320064818",
  appId: "1:912320064818:web:6224498947dd2cb0337b2b"
};

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut }
  from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore, initializeFirestore, persistentLocalCache, persistentMultipleTabManager, doc, getDoc, setDoc, updateDoc, deleteDoc, addDoc, collection, query, where,
  onSnapshot, arrayUnion, serverTimestamp, getDocs } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { initP25, renderP25, p25Progress, p25Week, p25Summary, p25View, p25Look, p25Tasks, p25Toggle, p25Quests, p25QuestToggle } from "./p25.js?v=18";
import { initStudy, renderStudy, stopStudyAmb, renderBubble, openStudy, studyMode } from "./study.js?v=37";

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
let db; try{ db = initializeFirestore(app,{ localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }), experimentalAutoDetectLongPolling: true }); }catch(e){ db = getFirestore(app); }

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const CATS = ['Health','Fitness','Sleep','Food','Mind','Money','Us','Growth'];
const SUGGEST = [
  ['Sleep by 11 pm','Sleep',3],['Wake up on time','Sleep',2],['Workout','Fitness',3],['Take supplements','Health',2],
  ['Eat a healthy meal','Food',2],['Drink enough water','Health',1],['Walk 20 minutes','Fitness',1],
  ['10 minutes of calm / prayer / journaling','Mind',2],['Save money today','Money',1],['Quality time together','Us',3]
];
const MILESTONES = [[25,'Getting stronger'],[50,'Halfway there'],[75,'Almost ready'],[100,'Ready']];

let me=null, profile=null, couple=null, habits=[], goals=[], fun=[], logs=new Map();
let pendingGo=null;
try{ const q=new URLSearchParams(location.search); if(q.get('go')||q.get('st')){ pendingGo={go:q.get('go'),st:q.get('st')}; history.replaceState(null,'',location.pathname); } }catch(e){}
let unsubs=[], tab='dash', editHabit=null, editGoal=null, duaIdx=0;

/* ---------- dates ---------- */
const fmt = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const todayStr = () => fmt(new Date());
/* ---------- sick days: shared, pause streaks and scores without breaking anything ---------- */
const sickKey=d=>String(d).replace(/-/g,'');
const isSick=(uid,d)=>{ const s=couple&&couple.sick, k=s&&s[sickKey(d)]; return !!(k&&k[uid]); };
const yesterdayStr=()=>{ const t=new Date(); t.setDate(t.getDate()-1); return fmt(t); };
/* ---------- period mode: prayers aren't expected, streaks and scores skip those days.
   The ranges live on the shared couple doc, so your partner sees them too (card on Home, Juju, care taps). ---------- */
const periodRanges=uid=>((couple&&couple.pr&&couple.pr[uid])||[]);
const isPeriod=(uid,d)=>periodRanges(uid).some(r=>d>=r.f&&(!r.t||d<=r.t));
const PER={open:false,f:'',t:''};
const dayGap=(a,b)=>Math.round((new Date(b+'T12:00')-new Date(a+'T12:00'))/864e5);
function mergeRanges(R){
  const S=R.filter(r=>r&&r.f).map(r=>({f:r.f,t:r.t||null})).sort((a,b)=>a.f<b.f?-1:a.f>b.f?1:0), out=[];
  for(const r of S){ const l=out[out.length-1];
    if(l&&(!l.t||r.f<=l.t)){ if(!l.t||!r.t) l.t=null; else if(r.t>l.t) l.t=r.t; } else out.push({...r}); }
  return out;
}
async function savePeriods(R){ await updateDoc(doc(db,'couples',profile.coupleId),{[`pr.${me.uid}`]:mergeRanges(R).slice(-24)}); }
/* a period that stopped for a day or two and then came back is still ONE period */
const periodJustEnded=uid=>{ const td=todayStr(); return periodRanges(uid).filter(r=>r.t&&dayGap(r.t,td)>=0&&dayGap(r.t,td)<=3).sort((a,b)=>a.t<b.t?1:-1)[0]||null; };
function logicalRanges(R){
  const S=R.filter(r=>r&&r.f).map(r=>({f:r.f,t:r.t||null})).sort((a,b)=>a.f<b.f?-1:1), out=[];
  for(const r of S){ const l=out[out.length-1]; if(l&&l.t&&dayGap(l.t,r.f)<=3){ l.t=r.t; } else out.push({...r}); }
  return out;
}
async function setPeriod(mode){
  const R=periodRanges(me.uid).map(r=>({...r})), open=R.findIndex(r=>!r.t), td=todayStr(), y=yesterdayStr();
  if(mode==='back'){
    if(open>=0) return;
    const j=R.sort((a,b)=>a.f<b.f?-1:1).filter(r=>r.t&&dayGap(r.t,td)>=0&&dayGap(r.t,td)<=3).pop(); if(!j) return;
    j.t=null; toast('It came back 🌸 Kept as one period, not a new one.'); await savePeriods(R); return;
  }
  if(mode==='end'){ if(open<0) return; if(y<R[open].f) R.splice(open,1); else R[open].t=y; PER.open=false; toast('Welcome back 🤍 Prayers count again from today. If it comes back, tap “It came back”.'); }
  else { if(open>=0) return; const sf=mode==='yday'?y:td, prev=R.filter(r=>r.t&&r.f<=sf).sort((a,b)=>a.t<b.t?1:-1)[0];
    if(prev&&dayGap(prev.t,sf)<=3){ prev.t=null; toast('Joined with your last period 🌸 It stopped for a bit and came back, so it stays one period.'); }
    else { R.push({f:sf,t:null}); toast('Period mode on 🌸 No prayers are expected and your streaks are safe.'); } }
  await savePeriods(R);
}
async function addPeriodDates(){
  const td=todayStr(); let f=PER.f, t=PER.t;
  if(!f){ toast('Pick the day it started'); return; }
  if(f>td){ toast('That date is in the future'); return; }
  if(t&&t<f){ toast('The end can’t be before the start'); return; }
  if(t&&t>td) t=td;
  if(!t&&f<yesterdayStr()){ toast('Add the day it ended too'); return; }
  await savePeriods([...periodRanges(me.uid),{f,t:t||null}]);
  PER.f=''; PER.t=''; toast('Saved 🌸'+(partnerId()?` ${nameOf(partnerId())} can see it too`:'')); render();
}
function periodStats(uid){
  const R=logicalRanges(periodRanges(uid)), gaps=[];
  for(let i=1;i<R.length;i++){ const g=dayGap(R[i-1].f,R[i].f); if(g>=15&&g<=60) gaps.push(g); }
  const g6=gaps.slice(-6), cyc=g6.length?Math.round(g6.reduce((x,y)=>x+y,0)/g6.length):0;
  const L=R.filter(r=>r.t).map(r=>dayGap(r.f,r.t)+1).filter(n=>n>=1&&n<=12).slice(-6), len=L.length?Math.round(L.reduce((x,y)=>x+y,0)/L.length):0;
  const last=R.length?R[R.length-1].f:'', next=(cyc&&last)?pdate(last,cyc):'';
  return {cyc,len,last,next,n:R.length};
}
function periodDayNum(uid){ const td=todayStr(), r=periodRanges(uid).find(r=>td>=r.f&&(!r.t||td<=r.t)); return r?dayGap(r.f,td)+1:0; }
const perIn=n=>n>0?`in ${n} day${n>1?'s':''}`:n===0?'today':`${-n} day${n<-1?'s':''} late`;
const PCARE=[['🍫','Chocolate','🍫 Chocolate is on its way to you, my love. Take it easy today 💗'],['🫖','Warm tea','🫖 Sending you a warm cup of tea. Rest well 💗'],['🔥','Hot water bottle','🔥 A warm hot water bottle, sent with all my love 💗'],['🤗','Big hug','🤗 Sending you the biggest, softest hug 💗'],['🍲','Comfort food','🍲 Tell me what you’d like to eat today and I’ll sort it out 💗'],['🛋️','Rest day','🛋️ You don’t have to do anything today. I’ve got you 💗']];
function periodCardHTML(pid){
  const td=todayStr(); let out='';
  const R=periodRanges(me.uid);
  if(PER.open||isPeriod(me.uid,td)){
    const on=isPeriod(me.uid,td), S=periodStats(me.uid), list=R.slice().sort((a,b)=>a.f<b.f?1:-1).slice(0,6), chrono=R.slice().sort((a,b)=>a.f<b.f?-1:1), prevOf=r=>{ const i=chrono.findIndex(x=>x.f===r.f); return i>0?chrono[i-1]:null; }, jr=periodJustEnded(me.uid);
    const status=on?`<b>Day ${periodDayNum(me.uid)} 🌸</b> <span class="muted">Prayers aren’t expected and your streaks are safe.</span>`
      :S.next?`<span class="muted">Next one is expected around <b>${pShort(S.next)}</b> (${perIn(dayGap(td,S.next))}). It’s an estimate from your past periods.</span>`
      :`<span class="muted">Add a couple of past periods and I’ll estimate the next one.</span>`;
    out+=`<section class="card" id="percard" aria-label="My period" style="margin-bottom:14px;border-left:4px solid #f4a6c0">
      <div class="row" style="justify-content:space-between;align-items:center"><h3>🌸 My period</h3>${PER.open?`<button class="btn ghost small" data-pclose="1">Close ✕</button>`:''}</div>
      <p style="margin:6px 0 10px">${status}</p>
      <div class="row" style="gap:8px;flex-wrap:wrap">${on?'<button class="btn small" data-per="end">My period has ended</button>':'<button class="btn small" data-per="start">I’m on my period</button><button class="btn ghost small" data-per="yday">It started yesterday</button>'}${!on&&jr?'<button class="btn small" data-per="back">🌸 It came back</button>':''}</div>
      ${on?`<small class="muted" style="display:block;margin-top:8px">Stopped for a day? Tap “ended”, and if it comes back tap “It came back”. It stays one period.</small>`:''}
      ${PER.open?`
      <p class="muted" style="margin:12px 0 4px;font-size:14px">Add past dates</p>
      <div class="row" style="gap:8px;flex-wrap:wrap;align-items:flex-end"><label style="font-size:13px">Started<br><input type="date" data-perd="f" max="${td}" value="${esc(PER.f)}"></label><label style="font-size:13px">Ended<br><input type="date" data-perd="t" max="${td}" value="${esc(PER.t)}"></label><button class="btn small" data-peradd="1">Add</button></div>
      ${list.length?`<div style="margin-top:10px">${list.map(r=>`<div class="ptask"><span class="ptxt">🌸 ${pShort(r.f)}${r.t?' – '+pShort(r.t):' · ongoing'}${r.t?` <small class="muted">· ${dayGap(r.f,r.t)+1} day${dayGap(r.f,r.t)?'s':''}</small>`:''}</span>${(()=>{ const p=prevOf(r); return p&&p.t&&dayGap(p.t,r.f)<=7?`<button class="btn ghost small" data-perjoin="${r.f}">Join with previous</button>`:''; })()}<button class="pdel" data-perdel="${r.f}" aria-label="Delete this period">✕</button></div>`).join('')}</div>`:''}
      ${S.cyc?`<small class="muted" style="display:block;margin-top:8px">Usual cycle about ${S.cyc} days${S.len?`, period about ${S.len} days`:''}.</small>`:''}
      `:`<button class="btn ghost small" data-pmanage="1" style="margin-top:10px">Dates &amp; cycle</button>`}
      ${pid&&PER.open?`<small class="muted" style="display:block;margin-top:6px">💗 ${esc(nameOf(pid))} can see this.</small>`:''}</section>`;
  }
  if(pid&&periodRanges(pid).length){
    const on=isPeriod(pid,td), S=periodStats(pid), nm=esc(nameOf(pid)), dn=S.next?dayGap(td,S.next):null, jr=periodJustEnded(pid), endedMsg=!on&&jr&&dayGap(jr.t,td)<=2;
    if(on) out+=`<section class="card" id="pcare" aria-label="${nm}'s period" style="margin-bottom:14px;border-left:4px solid #f4a6c0">
      <h3>🌸 ${nm} is on her period · day ${periodDayNum(pid)}</h3>
      <p class="muted" style="margin:6px 0 10px">Be extra gentle today. A tiny treat goes a long way 💗 Tap one to send it.</p>
      <div class="chips">${PCARE.map((c,i)=>`<button class="chip qa" data-pcare="${i}">${c[0]} ${c[1]}</button>`).join('')}</div></section>`;
    else if(endedMsg) out+=`<section class="card" id="pcare" aria-label="${nm}'s period has ended" style="margin-bottom:14px;border-left:4px solid #f4a6c0"><h3>🤍 ${nm}’s period has ended</h3><p class="muted" style="margin:6px 0 0">She’s feeling lighter now. A little hug and her favourite treat would be sweet 💗</p></section>`;
    else if(S.next&&dn>=-3&&dn<=7) out+=`<section class="card" id="pcare" aria-label="${nm}'s period" style="margin-bottom:14px;border-left:4px solid #f4a6c0">
      <h3>🌸 ${nm}’s period is expected around ${pShort(S.next)}</h3>
      <p class="muted" style="margin:6px 0 0">${perIn(dn)[0].toUpperCase()+perIn(dn).slice(1)}, going by her last few. It’s only an estimate. A cosy plan and her favourite snacks would be sweet 💗</p></section>`;
  }
  return out;
}
document.addEventListener('click',e=>{
  const t=e.target.closest&&e.target.closest('[data-per],[data-perjoin],[data-peradd],[data-perdel],[data-pcare],[data-pmanage],[data-pclose],[data-dl]'); if(!t||!me||!profile||!couple) return;
  if(t.dataset.dl) dayAction(t.dataset.dl,t);
  else if(t.dataset.per) setPeriod(t.dataset.per);
  else if(t.dataset.perjoin){ const R=periodRanges(me.uid).map(r=>({...r})).sort((a,b)=>a.f<b.f?-1:1), i=R.findIndex(r=>r.f===t.dataset.perjoin); if(i>0){ R[i-1].t=R[i].t||null; R.splice(i,1); savePeriods(R); toast('Joined into one period 🌸'); } }
  else if(t.dataset.peradd) addPeriodDates();
  else if(t.dataset.perdel){ savePeriods(periodRanges(me.uid).filter(r=>r.f!==t.dataset.perdel)); toast('Removed'); }
  else if(t.dataset.pcare!==undefined){ const c=PCARE[+t.dataset.pcare], pid=partnerId(); if(c&&pid){ sendNudge(pid,c[2]); toast(`${c[0]} Sent 💗`); } }
  else if(t.dataset.pmanage){ PER.open=true; goTab('dash'); render(); setTimeout(()=>{ const el=$('percard'); if(el) el.scrollIntoView({behavior:'smooth',block:'start'}); },80); }
  else if(t.dataset.pclose){ PER.open=false; render(); }
});
document.addEventListener('change',e=>{ const k=e.target&&e.target.dataset&&e.target.dataset.perd; if(k) PER[k]=e.target.value; });
async function setSick(d,on){ await updateDoc(doc(db,'couples',profile.coupleId),{[`sick.${sickKey(d)}.${me.uid}`]:!!on}); toast(on?'Sick day on. Rest well 🤍 Your streaks are safe.':'Welcome back! 🤍'); }
document.addEventListener('click',e=>{ const b=e.target.closest&&e.target.closest('[data-sick]'); if(b&&me&&profile) setSick(b.dataset.sick==='y'?yesterdayStr():todayStr(),b.dataset.on==='1'); });
const lastDays = (n, offset=0) => { const out=[]; for(let i=n-1+offset;i>=offset;i--){ const d=new Date(); d.setDate(d.getDate()-i); out.push(fmt(d)); } return out; };

/* ---------- scoring ---------- */
const isApart = () => !!(couple && couple.apart);
const partnerId = () => isApart() ? null : (couple.members.find(u => u !== me.uid) || null);
const memberIds = () => isApart() ? [me.uid] : couple.members;
const storedNicks = uid => { const a=couple.nicksFor&&couple.nicksFor[uid]; if(Array.isArray(a)) return a; const o=couple.nicks&&couple.nicks[uid]; return o?[o]:[]; };
const nickList = uid => { const a=storedNicks(uid); return a.length?a:[nameOf(uid)]; };
const nickOf = (uid,i=0) => { const l=nickList(uid); return l[((i%l.length)+l.length)%l.length]; };
const nameOf = uid => (couple.names && couple.names[uid]) || 'Partner';
const hOf = uid => habits.filter(h => h.owner === uid || h.owner === 'both');
const logKey = (hid, uid, d) => `${hid}_${uid}_${d}`;

function dayScore(uid, d){
  if(isSick(uid,d)) return null;
  let poss=0, done=0;
  for(const h of hOf(uid)){
    if(h.start > d) continue;
    poss += h.weight;
    if(logs.has(logKey(h.id, uid, d))) done += h.weight;
  }
  return poss ? done/poss : null;
}
function avg(arr){ const v=arr.filter(x=>x!==null); return v.length ? v.reduce((a,b)=>a+b,0)/v.length : null; }
const rangeScore = (uid, ds) => avg(ds.map(d => dayScore(uid,d)));
function catScore(uid, cat, ds){
  const hs = hOf(uid).filter(h => h.cat===cat);
  let poss=0, done=0;
  for(const d of ds){ if(isSick(uid,d)) continue; for(const h of hs){ if(h.start>d) continue; poss+=h.weight; if(logs.has(logKey(h.id,uid,d))) done+=h.weight; } }
  return poss ? done/poss : null;
}
function streak(uid){
  let s=0;
  const days = lastDays(60).reverse();
  for(let i=0;i<days.length;i++){
    if(isSick(uid,days[i])) continue;
    const v = dayScore(uid, days[i]);
    if(v===null){ if(i===0) continue; break; }
    if(v>=0.6) s++; else if(i===0) continue; else break;
  }
  return s;
}
const goalProgress = g => {
  const t = Math.max(1, g.target||1);
  if(g.mode==='each' && couple){
    const v = memberIds().map(u => Math.min(1, ((g.counts||{})[u]||0)/t));
    return v.reduce((a,b)=>a+b,0)/v.length;
  }
  return Math.min(1, (g.current||0)/t);
};
const D30 = () => lastDays(30);
const earliestLog=(uid,test)=>{ let m=null; for(const v of logs.values()){ if(v.uid===uid && test(v.habitId) && (!m||v.date<m)) m=v.date; } return m; };
const earliestFun=(uid,kind)=>{ let m=null; for(const f of fun){ if(f.kind===kind && f.uid===uid && (!m||f.date<m)) m=f.date; } return m; };
function trackScore(uid,starts,dayFn){
  const st=starts.filter(Boolean).sort()[0]; if(!st) return null;
  return avg(D30().filter(d=>d>=st&&!isSick(uid,d)).map(dayFn));
}
const spiritDay=(uid,d)=>isPeriod(uid,d)?null:Math.min(1, prayW(uid,d)/5*0.7 + (quranDoc(uid,d)?0.3:0) + (has('prayer_','tahajjud',uid,d)?0.1:0));
const foodDay=(uid,d)=>{ const b=0.8*cnt('meal_',MEALS,uid,d)/3+0.2*cnt('tea_',TEA,uid,d)/2, ws=earliestLog(uid,id=>id.startsWith('water_'));
  return ws&&d>=ws ? 0.75*b+0.25*Math.min(1,waterCount(uid,d)/WATER_N) : b; };
const sleepDay=(uid,d)=>{ const x=sleepDoc(uid,d); return x?Math.min(1,x.hours/SLEEP_TARGET):0; };
const COMPS=[['habits','Habits',25],['spirit','Prayers and Quran',25],['food','Meals, tea and water',15],['sleep','Sleep',15]];
function compScore(uid,key){
  if(key==='habits') return rangeScore(uid,D30());
  if(key==='spirit') return trackScore(uid,[earliestLog(uid,id=>id.startsWith('prayer_')),earliestFun(uid,'quran')],d=>spiritDay(uid,d));
  if(key==='food')   return trackScore(uid,[earliestLog(uid,id=>id.startsWith('meal_')||id.startsWith('tea_')||id.startsWith('water_'))],d=>foodDay(uid,d));
  if(key==='sleep')  return trackScore(uid,[earliestFun(uid,'sleep')],d=>sleepDay(uid,d));
  return null;
}
const goalsScore=()=>goals.length ? goals.reduce((a,g)=>a+goalProgress(g),0)/goals.length : null;
function readiness(){
  let sum=0, wsum=0;
  for(const [key,,w] of COMPS){
    const v=avg(memberIds().map(u=>compScore(u,key)));
    if(v!==null){ sum+=v*w; wsum+=w; }
  }
  const g=goalsScore(); if(g!==null){ sum+=g*20; wsum+=20; }
  return wsum? Math.round(sum/wsum*100) : 0;
}
const pct = v => v===null ? '–' : Math.round(v*100)+'%';

/* ---------- auth ---------- */
function show(which){ ['auth','pair','app'].forEach(k => $(k).classList.toggle('hidden', k!==which)); }
document.addEventListener('click',e=>{
  const t=e.target.closest('.tick:not(.ro)');
  if(!t||t.classList.contains('on')||matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const kb=document.getElementById('kitbtn'); if(kb){ kb.classList.add('cheer'); setTimeout(()=>kb.classList.remove('cheer'),800); }
  const r=t.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
  ['💗','✨','💖','🌸','💕'].forEach((c,i)=>{ const b=document.createElement('span'); b.className='burst'; b.textContent=c;
    b.style.cssText=`left:${x}px;top:${y}px;--dx:${(i-2)*24+(Math.random()*12-6)}px;--dy:${-40-Math.random()*30}px`;
    document.body.appendChild(b); setTimeout(()=>b.remove(),950); });
},true);
let toastTxt='', toastAt=0;
function toast(t){ const now=Date.now(); if(t===toastTxt&&now-toastAt<4000&&document.querySelector('.toast')) return; document.querySelectorAll('.toast').forEach(e=>e.remove()); const el=document.createElement('div'); el.className='toast'; el.textContent=t; document.body.appendChild(el); toastTxt=t; toastAt=now; setTimeout(()=>el.remove(),t.length>70?4200:2800); }

$('signin').onclick = async () => {
  $('autherr').textContent='';
  try{ await signInWithEmailAndPassword(auth, $('email').value.trim(), $('pass').value); }
  catch(e){ $('autherr').textContent = 'Could not sign in: ' + e.code.replace('auth/',''); }
};
$('signup').onclick = async () => {
  $('autherr').textContent='';
  const name = $('name').value.trim();
  if(!name){ $('autherr').textContent='Type your first name above to create an account.'; return; }
  try{
    const cred = await createUserWithEmailAndPassword(auth, $('email').value.trim(), $('pass').value);
    await setDoc(doc(db,'users',cred.user.uid), { name, coupleId:null });
  }catch(e){ $('autherr').textContent = 'Could not create account: ' + e.code.replace('auth/',''); }
};
$('editname').onclick = async () => {
  const current = (couple && couple.names && couple.names[me.uid]) || profile.name || '';
  const input = prompt('Type your name as you want it to show:', current);
  if(input === null) return;
  const name = input.trim();
  if(!name) return;
  try{
    await updateDoc(doc(db,'users',me.uid), { name });
    await updateDoc(doc(db,'couples',profile.coupleId), { [`names.${me.uid}`]: name });
    profile.name = name;
    toast('Name updated');
  }catch(e){ toast('Could not update the name. Try again.'); }
};
function renderNicks(){
  const pid=partnerId(); if(!pid) return;
  $('nickh').textContent=`Nicknames for ${nameOf(pid)}`;
  $('nickdesc').textContent='What do you call them? Add as many as you like. Your messages will use them.';
  const list=storedNicks(pid);
  $('nicklist').innerHTML = list.map((n,i)=>`<div class="row" style="justify-content:space-between;margin:6px 0"><span>${esc(n)}</span><button class="btn ghost small" data-nr="${i}">Remove</button></div>`).join('') || '<p class="muted">No nicknames yet.</p>';
  $('nicklist').querySelectorAll('[data-nr]').forEach(b=>b.onclick=async()=>{
    const next=storedNicks(pid).filter((_,i)=>i!==Number(b.dataset.nr));
    await updateDoc(doc(db,'couples',profile.coupleId),{[`nicksFor.${pid}`]:next});
  });
}
$('editnick').onclick = () => {
  if(!partnerId()){ toast('Nicknames unlock once your partner joins'); return; }
  renderNicks(); $('nickmodal').classList.remove('hidden'); $('nickin').focus();
};
$('nickclose').onclick = () => $('nickmodal').classList.add('hidden');
$('nickmodal').onclick = e => { if(e.target===$('nickmodal')) $('nickmodal').classList.add('hidden'); };
const addNick = async () => {
  const pid=partnerId(), n=$('nickin').value.trim(); if(!pid||!n) return;
  const next=[...new Set([...storedNicks(pid), n])];
  await updateDoc(doc(db,'couples',profile.coupleId),{[`nicksFor.${pid}`]:next});
  $('nickin').value='';
};
$('nickadd').onclick = addNick;
$('nickin').onkeydown = e => { if(e.key==='Enter') addNick(); };
const doSignOut = () => signOut(auth);
$('bkup').onclick=doBackup; $('bkrest').onclick=()=>$('bkfile').click(); $('bkfile').onchange=e=>{ const f=e.target.files[0]; e.target.value=''; if(f) doRestore(f); };
$('signout').onclick = doSignOut; $('signout2').onclick = doSignOut;

const randCode = () => { const a='ABCDEFGHJKMNPQRSTUVWXYZ23456789'; let s=''; for(let i=0;i<8;i++) s+=a[Math.floor(Math.random()*a.length)]; return s; };

$('create').onclick = async () => {
  const code = randCode();
  await setDoc(doc(db,'couples',code), { members:[me.uid], names:{[me.uid]:profile.name}, createdAt:serverTimestamp() });
  await updateDoc(doc(db,'users',me.uid), { coupleId: code });
  profile.coupleId = code; start();
};
$('join').onclick = async () => {
  $('pairerr').textContent='';
  const code = $('code').value.trim().toUpperCase();
  if(!code) return;
  try{
    const snap = await getDoc(doc(db,'couples',code));
    if(!snap.exists()){ $('pairerr').textContent='That code was not found. Check it and try again.'; return; }
    const data = snap.data();
    if(data.members.length>=2 && !data.members.includes(me.uid)){ $('pairerr').textContent='That space already has two people.'; return; }
    await updateDoc(doc(db,'couples',code), { members: arrayUnion(me.uid), [`names.${me.uid}`]: profile.name });
    await updateDoc(doc(db,'users',me.uid), { coupleId: code });
    profile.coupleId = code; start();
  }catch(e){ $('pairerr').textContent='Could not join: ' + e.code; }
};

/* ---------- ending the shared space: personal mode ---------- */
function updateApartMenu(){
  const a=isApart(), mine=a&&couple.apart.by===me.uid;
  const set=(id,show)=>{ const e=$(id); if(e) e.classList.toggle('hidden',!show); };
  set('breakup',!a); set('regroup',mine); set('editnick',!a);
  const ci=$('codeInfo'); if(ci) ci.classList.toggle('hidden',a);
}
$('breakup').onclick=()=>$('apartmodal').classList.remove('hidden');
$('apartno').onclick=()=>$('apartmodal').classList.add('hidden');
$('apartmodal').onclick=e=>{ if(e.target===$('apartmodal')) $('apartmodal').classList.add('hidden'); };
$('apartyes').onclick=async()=>{
  const b=$('apartyes'); b.disabled=true;
  try{
    await updateDoc(cref(),{apart:{by:me.uid,at:Date.now()}});
    try{ await deleteDoc(doc(cref(),'fun',`char_${me.uid}`)); }catch(e){}
    $('apartmodal').classList.add('hidden');
    toast('Personal mode is on 🌿 Everything of yours is still here.');
  }catch(e){ toast('Couldn’t switch right now. Check your connection and try again.'); }
  b.disabled=false;
};
$('regroup').onclick=async()=>{
  if(!confirm('Turn the couple features back on for both of you?')) return;
  try{ await updateDoc(cref(),{apart:null}); toast('Couple features are back on 💗'); }catch(e){ toast('Couldn’t switch right now.'); }
};
document.addEventListener('click',e=>{ if(e.target&&e.target.id==='apartok'&&couple&&me){ try{ localStorage.setItem('rr_apart_seen_'+me.uid+'_'+((couple.apart&&couple.apart.at)||0),'1'); }catch(x){} render(); } });
$('solocreate').onclick = async () => {
  const code = randCode();
  await setDoc(doc(db,'couples',code), { members:[me.uid], names:{[me.uid]:profile.name}, createdAt:serverTimestamp(), apart:{by:me.uid,at:Date.now()} });
  await updateDoc(doc(db,'users',me.uid), { coupleId: code });
  profile.coupleId = code; start();
};

onAuthStateChanged(auth, async user => {
  unsubs.forEach(u=>u()); unsubs=[]; alertKeys=null; funLoaded=false;
  if(!user){ me=null; show('auth'); return; }
  me = user;
  let snap = await getDoc(doc(db,'users',user.uid));
  if(!snap.exists()){
    await setDoc(doc(db,'users',user.uid), { name:($('name').value.trim()||'Me'), coupleId:null });
    snap = await getDoc(doc(db,'users',user.uid));
  }
  profile = snap.data();
  if(profile.coupleId) start(); else show('pair');
});

/* ---------- live data ---------- */
function dataBanner(msg,kind){
  let b=$('dataerr'); if(!b){ b=document.createElement('div'); b.id='dataerr'; b.setAttribute('role','alert');
    b.style.cssText='position:fixed;left:10px;right:10px;top:10px;z-index:60;padding:12px 14px;border-radius:14px;background:#2a1517;color:#ffd6d6;border:1.5px solid #e5484d;font-size:14px;box-shadow:0 8px 24px rgba(0,0,0,.4)'; document.body.appendChild(b); }
  b.innerHTML=`<b>${kind==='wait'?'Still loading…':'Can’t load your data'}</b><div style="margin-top:4px">${esc(msg)}</div><button class="btn small" style="margin-top:8px" id="dataretry">Try again</button>`;
  $('dataretry').onclick=()=>location.reload();
}
function hideDataBanner(){ const b=$('dataerr'); if(b) b.remove(); }
function dataErr(e){
  const c=(e&&e.code)||'unknown', m={ 'resource-exhausted':'Firebase’s daily limit was reached. It resets around 1:30 pm India time, or a few minutes after billing is switched on.', 'permission-denied':'Firebase is refusing access. Sign out and in again; if it continues, the Firestore security rules need checking.', 'unavailable':'Can’t reach Firebase. Check your internet connection.', 'unauthenticated':'You’re signed out. Sign in again.' };
  dataBanner((m[c]||'Something went wrong.')+' (code: '+c+')','err');
}
/* ---------- push notifications when the app is closed (needs the Cloud Function in /functions) ---------- */
const VAPID_KEY='BIeK9KTFk55Xxytem9ldsi93J5m_R5CY7EcA5yYgKxsKjaMqSkCgC_zgrIudAvTMV4gJD2GE4e_33XC6KOn5NNY';  // paste the Web Push certificate key from Firebase console → Project settings → Cloud Messaging
let bedSyncAt=0;
async function syncBedtime(){
  try{
    if(!me||Date.now()-bedSyncAt<30*60000) return; const docs=lastDays(14).map(d=>sleepDoc(me.uid,d)).filter(Boolean); if(docs.length<3) return; bedSyncAt=Date.now();
    const mains=docs.map(x=>{ const b=sleepBlocks(x); return b.reduce((m,y)=>y.hours>m.hours?y:m,b[0]); });
    const avg=Math.round(mains.reduce((a,b)=>a+bedMin(b),0)/mains.length)%1440;
    const old=Number(localStorage.getItem('rr_bedmin')); if(localStorage.getItem('rr_bedmin')!==null&&Math.abs(old-avg)<10) return;
    await updateDoc(doc(db,'users',me.uid),{bedMin:avg}); localStorage.setItem('rr_bedmin',String(avg));
  }catch(e){}
}
let pushState={ok:false,msg:'Not checked yet'};
const setPushState=(ok,msg)=>{ pushState={ok,msg}; try{ if(!$('notifmodal').classList.contains('hidden')) renderNotif(); }catch(e){} };
async function registerPush(){
  try{
    if(!VAPID_KEY) return setPushState(false,'The notification key is missing from the app.');
    if(!me) return;
    if(!('Notification' in window)||!('serviceWorker' in navigator)) return setPushState(false,'This browser can’t receive notifications.');
    if(Notification.permission!=='granted') return setPushState(false,'Alerts aren’t allowed yet. Tap “Turn on alerts”.');
    setPushState(false,'Connecting…');
    const {getMessaging,getToken,isSupported}=await import('https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging.js');
    if(!(await isSupported())) return setPushState(false,'This browser doesn’t support push messages.');
    const reg=await navigator.serviceWorker.ready;
    const token=await getToken(getMessaging(app),{vapidKey:VAPID_KEY,serviceWorkerRegistration:reg});
    if(!token) return setPushState(false,'Couldn’t get a notification address for this phone.');
    try{ await updateDoc(doc(db,'users',me.uid),{fcmTokens:arrayUnion(token)}); }
    catch(e){ return setPushState(false,'Got an address but couldn’t save it ('+((e&&e.code)||'error')+'). The database rules may need a small change.'); }
    localStorage.setItem('rr_fcm',token);
    setPushState(true,'This phone is ready to get notifications.');
  }catch(e){ setPushState(false,'Something went wrong: '+((e&&(e.code||e.message))||'unknown')); }
}
async function sendPushTest(){
  try{ await addDoc(collection(cref(),'outbox'),{kind:'pushtest',by:me.uid,at:Date.now()}); toast('Test sent. It should pop up in a few seconds.'); }
  catch(e){ toast('Couldn’t send the test'); }
}
let waitT=0;
function start(){
  clearTimeout(waitT); waitT=setTimeout(()=>{ if(!couple) dataBanner('Your data hasn’t arrived yet. Check your internet, or wait a moment and try again.','wait'); },12000);
  snapSig='';
  alertKeys=null; funLoaded=false;
  show('app');
  const cid = profile.coupleId;
  const base = doc(db,'couples',cid);
  const cutoff = lastDays(70)[0];
  unsubs.push(onSnapshot(base, s => { hideDataBanner(); clearTimeout(waitT); couple = s.data(); couple && couple.id===undefined && (couple.id=cid); checkAlerts(); snapRender(); runPending(); if(!$('nickmodal').classList.contains('hidden')&&!isTyping()) renderNicks(); if(!$('notifmodal').classList.contains('hidden')) renderNotif(); }, dataErr));
  unsubs.push(onSnapshot(collection(base,'habits'), s => { habits = s.docs.map(d=>({id:d.id,...d.data()})); snapRender(); }, dataErr));
  unsubs.push(onSnapshot(collection(base,'fun'), s => { fun = s.docs.map(d=>({id:d.id,...d.data()})); funLoaded=true; lastLive=Date.now(); try{ planLive(); }catch(e){} checkAlerts(); snapRender(); runPending(); syncBedtime(); }, dataErr));
  unsubs.push(onSnapshot(collection(base,'goals'), s => { goals = s.docs.map(d=>({id:d.id,...d.data()})); snapRender(); }, dataErr));
  unsubs.push(onSnapshot(query(collection(base,'logs'), where('date','>=',cutoff)), s => {
    logs = new Map(s.docs.map(d=>[d.id, d.data()])); snapRender();
  }, dataErr));
  $('codeInfo').textContent = 'Partner code: ' + cid;
  registerPush();
}
/* ---------- app icon shortcuts: long-press the icon to set status or mood ---------- */
function leaveAfterShortcut(){ setTimeout(()=>{ try{ window.close(); }catch(e){} },1100); }
function runPending(){
  if(!pendingGo||!me||!profile||!couple||!funLoaded) return;
  const g=pendingGo; pendingGo=null;
  if(g.st){
    const all=[...STATUS_PRESETS,...fun.filter(f=>f.kind==='quick'&&f.uid===me.uid).map(q=>[q.emoji,q.text])];
    const hit=all.find(([e,t])=>t.toLowerCase()===g.st.toLowerCase())||['💭',g.st];
    setNow(hit[0],hit[1]).then(leaveAfterShortcut); return;
  }
  if(g.go==='mood'){ $('moodbtn').click(); return; }
  if(g.go==='status'){ renderQuickStatus(); $('qstmodal').classList.remove('hidden'); }
}
function renderQuickStatus(){
  const quick=fun.filter(f=>f.kind==='quick'&&f.uid===me.uid), cur=statusOf(me.uid);
  $('qstbody').innerHTML=`<h3>What are you up to?</h3><p class="muted" style="margin:4px 0 0">${cur?`Now: ${esc(cur.emoji)} ${esc(cur.text)}`:'Tap one to let '+(partnerId()?esc(nickOf(partnerId())):'your partner')+' know.'}</p>
    <div class="chips" style="margin-top:10px">${[...STATUS_PRESETS,...quick.map(q=>[q.emoji,q.text])].map(([e,t])=>`<button class="chip qa" data-qse="${esc(e)}" data-qst="${esc(t)}">${esc(e)} ${esc(t)}</button>`).join('')}</div>`;
  $('qstbody').querySelectorAll('[data-qst]').forEach(b=>b.onclick=async()=>{ await setNow(b.dataset.qse,b.dataset.qst); $('qstmodal').classList.add('hidden'); leaveAfterShortcut(); });
}
$('qstclose').onclick=()=>$('qstmodal').classList.add('hidden');
$('qstmodal').onclick=e=>{ if(e.target===$('qstmodal')) $('qstmodal').classList.add('hidden'); };
const cref = () => doc(db,'couples',profile.coupleId);

function confetti(){
  const cols=['#e0457b','#1f9d8f','#f2b134','#7a5cff'];
  for(let i=0;i<70;i++){
    const c=document.createElement('i'); c.className='conf';
    c.style.left=Math.random()*100+'vw'; c.style.background=cols[i%cols.length];
    c.style.animationDelay=(Math.random()*0.5)+'s'; c.style.animationDuration=(1.4+Math.random()*1.2)+'s';
    document.body.appendChild(c); setTimeout(()=>c.remove(),3500);
  }
}
function togetherStreak(){
  const pid = partnerId(); if(!pid) return 0;
  const days = lastDays(60).reverse(); let s=0;
  for(let i=0;i<days.length;i++){
    if(isSick(me.uid,days[i])||isSick(pid,days[i])) continue;
    const a=dayScore(me.uid,days[i]), b=dayScore(pid,days[i]);
    const ok = a!==null && b!==null && a>=0.6 && b>=0.6;
    if(ok) s++; else if(i===0) continue; else break;
  }
  return s;
}
async function toggle(hid){
  const d = todayStr(), key = logKey(hid, me.uid, d);
  const ref = doc(db,'couples',profile.coupleId,'logs',key);
  if(logs.has(key)) await deleteDoc(ref);
  else{
    const left = hOf(me.uid).filter(h => h.start<=d && !logs.has(logKey(h.id,me.uid,d)));
    const finishing = left.length===1 && left[0].id===hid;
    await setDoc(ref, { habitId:hid, uid:me.uid, date:d });
    if(finishing){ confetti(); toast('All done for today. Well done! 🎉'); }
  }
}
async function addHabit(name, cat, weight, owner){
  if(!name.trim()) return;
  await addDoc(collection(cref(),'habits'), { name:name.trim(), cat, weight:Number(weight), owner, start:todayStr() });
}
async function removeHabit(id){ if(confirm('Delete this habit? Past progress for it will stop counting.')) await deleteDoc(doc(cref(),'habits',id)); }
async function addGoal(title, cat, target, mode){
  if(!title.trim()) return;
  await addDoc(collection(cref(),'goals'), { title:title.trim(), cat, target:Math.max(1,Number(target)||1), mode:mode||'together', current:0, counts:{}, touched:Date.now() });
}
async function bumpGoal(g, by){
  if(g.mode==='each'){
    const cur = Math.max(0, Math.min(g.target, ((g.counts||{})[me.uid]||0)+by));
    await updateDoc(doc(cref(),'goals',g.id), { [`counts.${me.uid}`]: cur, touched:Date.now() });
    return;
  }
  const cur = Math.max(0, Math.min(g.target, (g.current||0)+by));
  await updateDoc(doc(cref(),'goals',g.id), { current:cur, touched:Date.now() });
}
async function removeGoal(id){ if(confirm('Delete this goal?')) await deleteDoc(doc(cref(),'goals',id)); }


/* ---------- prayers & meals ---------- */
const PRAYERS=[['fajr','Fajr'],['dhuhr','Dhuhr'],['asr','Asr'],['maghrib','Maghrib'],['isha','Isha']];
const NAFL=[['tahajjud','Tahajjud (night prayer)']];
const MEALS=[['breakfast','Breakfast'],['lunch','Lunch'],['dinner','Dinner']];
const TEA=[['morning','Morning tea'],['evening','Evening tea']];
const lk=(pre,id,uid,d)=>logKey(pre+id,uid,d);
const has=(pre,id,uid,d)=>logs.has(lk(pre,id,uid,d));
const cnt=(pre,list,uid,d)=>list.filter(([id])=>has(pre,id,uid,d)).length;
/* a prayer can be logged on time or late (made up); late still counts as prayed but is graded a little lower */
const isLate=(pre,id,uid,d)=>{ const v=logs.get(lk(pre,id,uid,d)); return !!(v&&v.late); };
const LATE_W=0.6;
const prayW=(uid,d)=>PRAYERS.reduce((a,[id])=>a+(has('prayer_',id,uid,d)?(isLate('prayer_',id,uid,d)?LATE_W:1):0),0);
let prayDay=0; /* 0 = today, 1 = yesterday (for logging a prayer made up later) */
const prayDate=()=>prayDay?yesterdayStr():todayStr();
function fullStreak(pre,list,uid){
  const days=lastDays(60).reverse(); let n=0;
  for(let i=0;i<days.length;i++){ if(isSick(uid,days[i])||(pre==='prayer_'&&isPeriod(uid,days[i]))) continue; if(cnt(pre,list,uid,days[i])===list.length) n++; else if(i===0) continue; else break; }
  return n;
}
function listFor(pre,id){ return pre==='meal_'?MEALS:((pre==='tea_'||id==='tahajjud')?null:PRAYERS); }
async function cyclePrayer(id,d){
  const key=lk('prayer_',id,me.uid,d), ref=doc(db,'couples',profile.coupleId,'logs',key), cur=logs.get(key);
  if(!cur){ const before=cnt('prayer_',PRAYERS,me.uid,d); await setDoc(ref,{habitId:'prayer_'+id,uid:me.uid,date:d}); if(before===PRAYERS.length-1) toast('Alhamdulillah, all five done 🤲'); }
  else if(!cur.late){ await setDoc(ref,{habitId:'prayer_'+id,uid:me.uid,date:d,late:true}); toast('Marked as prayed late 🕰️ It still counts, just a little less than on time.'); }
  else await deleteDoc(ref);
}
async function toggleLog(pre,id,d0){
  const d=d0||todayStr(), key=lk(pre,id,me.uid,d), list=listFor(pre,id);
  const ref=doc(db,'couples',profile.coupleId,'logs',key);
  if(logs.has(key)){ await deleteDoc(ref); return; }
  const before = list ? cnt(pre,list,me.uid,d) : -1;
  await setDoc(ref,{habitId:pre+id,uid:me.uid,date:d});
  if(list && before===list.length-1) toast(pre==='meal_' ? 'All three meals done. Well done! 🍽️' : 'Alhamdulillah, all five done today 🤲');
}
function togetherRows(pre,list,pid,okIcon){
  const d=pre==='prayer_'?prayDate():todayStr(), isP=pre==='prayer_'&&list===PRAYERS;
  return list.map(([id,label])=>{
    const a=has(pre,id,me.uid,d), b=pid?has(pre,id,pid,d):false, al=isP&&a&&isLate(pre,id,me.uid,d), bl=isP&&b&&isLate(pre,id,pid,d);
    let st='<span class="st muted" title="Not yet">○</span>';
    if(pid){
      if(a&&b) st=`<span class="st" title="You both did it">${okIcon}</span>`;
      else if(a||b) st='<span class="st" title="Only one of you so far">😢</span>';
    }else if(a) st=`<span class="st">${okIcon}</span>`;
    return `<div class="trow"><span>${label}</span>
      <button class="tick ${a?'on':''}" style="--c:var(--me)" data-l="${pre}|${id}" aria-label="${label}: ${a?(isP?(al?'prayed late, tap to clear':'on time, tap to mark late'):'done, tap to undo'):'tap when done'}">${a?(al?'🕰️':'💗'):''}</button>
      <span class="tick ro ${b?'on':''}" style="--c:var(--you)" aria-label="${pid?esc(nameOf(pid)):'Partner'}: ${b?(bl?'prayed late':'done'):'not yet'}">${b?(bl?'🕰️':'💗'):''}</span>${st}</div>`;
  }).join('');
}
function theadRow(pid){
  return `<div class="trow thead"><span></span><span>${esc(nameOf(me.uid))}</span><span>${pid?esc(nameOf(pid)):'Partner'}</span><span></span></div>`;
}
function statsCard(uid,color,pre,list,extra){
  const off=x=>pre==='prayer_'&&isPeriod(uid,x), L7=lastDays(7), total=list.length*(7-L7.filter(off).length);
  const week=L7.reduce((a,x)=>a+(off(x)?0:cnt(pre,list,uid,x)),0);
  const strip=L7.map(x=>{ if(off(x)) return `<i title="${x}: rest day" style="background:#f3c1d8;opacity:.6;border-color:transparent"></i>`; const c=cnt(pre,list,uid,x);
    return `<i title="${x}: ${c}/${list.length}" style="${c?`background:${color};opacity:${(0.25+0.75*c/list.length).toFixed(2)};border-color:transparent`:''}"></i>`; }).join('');
  return `<div class="card person"><h3><span class="dot" style="background:${color}"></span>${esc(nameOf(uid))}${uid===me.uid?' <span class="tag">you</span>':''}</h3>
    <div class="stats"><div><span class="big" style="color:${color}">${week}/${total}</span><small>this week</small></div>
    <div><span class="big">${fullStreak(pre,list,uid)}</span><small>days with all ${list.length}</small></div>${extra||''}</div>
    <p class="muted" style="margin:0;font-size:14px">Last 7 days</p>
    <div class="heat" style="grid-template-columns:repeat(7,1fr)">${strip}</div></div>`;
}
function bindTicks(el){ el.querySelectorAll('[data-l]').forEach(b=>b.onclick=()=>{ const [pre,id]=b.dataset.l.split('|'); if(pre==='prayer_'&&PRAYERS.some(x=>x[0]===id)) cyclePrayer(id,prayDate()); else toggleLog(pre,id,pre==='prayer_'?prayDate():undefined); }); }
const waitingCardHTML='<div class="card muted">Your partner’s stats will show here once they join.</div>';
const waitingCardFn=()=>isApart()?'':waitingCardHTML;

function renderPray(pid){
  const host=$('prlog'); if(!host) return;
  const taha=uid=>`<div><span class="big">${lastDays(7).filter(x=>has('prayer_','tahajjud',uid,x)).length}/7</span><small>tahajjud nights</small></div>`;
  const html=`
    <div class="card"><h3>${prayDay?'Yesterday’s prayers':'Today’s prayers'}</h3>
      <div class="row" style="gap:6px;margin:4px 0 8px"><button class="btn ${prayDay?'ghost':''} small" data-pday="0">Today</button><button class="btn ${prayDay?'':'ghost'} small" data-pday="1">Yesterday</button></div>
      ${isPeriod(me.uid,todayStr())?`<p style="margin:6px 0 8px"><b>🌸 Period mode is on.</b> <span class="muted">Prayers aren’t expected, and your streaks and scores skip these days.</span> <button class="btn ghost small" data-per="end">My period has ended</button></p>`:(periodJustEnded(me.uid)?`<p style="margin:6px 0 8px"><span class="muted">🌸 Period ended. Did it come back?</span> <button class="btn ghost small" data-per="back">It came back</button></p>`:'')}
      ${theadRow(pid)}${togetherRows('prayer_',PRAYERS,pid,'🥰')}
      <small class="muted" style="display:block;margin-top:8px;font-size:12px">💗 on time · 🕰️ late · tap again to clear · 🥰 both prayed</small>
      <p class="muted" style="margin:14px 0 0">Extra</p>
      ${togetherRows('prayer_',NAFL,pid,'🥰')}
    </div>
    <div class="grid2" style="margin-top:14px">${statsCard(me.uid,'var(--me)','prayer_',PRAYERS,taha(me.uid))}
      ${pid?statsCard(pid,'var(--you)','prayer_',PRAYERS,taha(pid)):waitingCardFn()}</div>
    <button class="btn ghost" id="qopen" style="margin-top:14px;width:100%">📖 Open Quran &amp; duas</button>
    <small class="muted" style="display:block;margin-top:12px;font-size:12px">Prayers and Quran feed your readiness bar and your characters’ world.</small>`;
  if(host.__h===html) return; const sc=window.scrollY; host.__h=html; host.innerHTML=html; window.scrollTo(0,sc);
  bindTicks(host);
  host.querySelectorAll('[data-pday]').forEach(b=>b.onclick=()=>{ prayDay=+b.dataset.pday; renderPray(pid); });
  $('qopen').onclick=()=>setQ(true);
}
const teaStat=uid=>`<div><span class="big">${lastDays(7).reduce((a,x)=>a+cnt('tea_',TEA,uid,x),0)}/14</span><small>teas this week</small></div>`;
const WATER_N=12, WATER_OK=8;
const waterCount=(uid,d)=>{ let n=0; for(let i=1;i<=WATER_N;i++) if(has('water_',String(i),uid,d)) n++; return n; };
async function setWater(n){
  n=Math.max(0,Math.min(WATER_N,n)); const d=todayStr(), cur=waterCount(me.uid,d);
  if(n===cur) return;
  const ops=[];
  for(let i=1;i<=WATER_N;i++){
    const key=lk('water_',String(i),me.uid,d), ref=doc(db,'couples',profile.coupleId,'logs',key), want=i<=n;
    if(want&&!logs.has(key)) ops.push(setDoc(ref,{habitId:'water_'+i,uid:me.uid,date:d}));
    if(!want&&logs.has(key)) ops.push(deleteDoc(ref));
  }
  await Promise.all(ops);
  if(n>=WATER_N&&cur<WATER_N) { toast('All 12 glasses! The kitten is so proud 💧🐱'); autoTick('water'); }
}
function waterCardHTML(pid){
  const d=todayStr(), a=waterCount(me.uid,d), b=pid?waterCount(pid,d):0;
  const gl=n=>Array.from({length:WATER_N},(_,i)=>`<span style="font-size:20px;${i<n?'':'opacity:.2;filter:grayscale(1)'}">💧</span>`).join('');
  const face=!pid?'':((a>=WATER_OK&&b>=WATER_OK)?'😊':((a>=WATER_OK||b>=WATER_OK)?'😢':''));
  return `<div class="card"><div class="row" style="justify-content:space-between"><h3>Water today</h3><span class="st">${face}</span></div>
    <p class="muted" style="margin:4px 0 8px">Aim for ${WATER_N} glasses. ${WATER_OK} or more keeps the kitten happy. 😊 means you both got there, 😢 means only one of you did.</p>
    <div style="margin-top:6px"><b style="color:var(--me)">${esc(nameOf(me.uid))}</b> <span class="muted">${a}/${WATER_N}</span><div>${gl(a)}</div>
      <div class="row" style="margin-top:6px"><button class="btn ghost small" data-wat="-1" aria-label="Remove a glass">− glass</button><button class="btn small" data-wat="1">+ glass 💧</button></div></div>
    ${pid?`<div style="margin-top:12px"><b style="color:var(--you)">${esc(nameOf(pid))}</b> <span class="muted">${b}/${WATER_N}</span><div>${gl(b)}</div></div>`:''}</div>`;
}
function renderMeals(pid){
  $('v-meals').innerHTML=`
    ${waterCardHTML(pid)}
    <div class="card" style="margin-top:14px"><h3>Today’s meals</h3>
      <p class="muted" style="margin:4px 0 8px">Tap your circle when you have eaten. 😊 means you both ate, 😢 means only one of you has.</p>
      ${theadRow(pid)}${togetherRows('meal_',MEALS,pid,'😊')}
      <p class="muted" style="margin:14px 0 0">Tea</p>
      ${togetherRows('tea_',TEA,pid,'😊')}
    </div>
    <div class="grid2" style="margin-top:14px">${statsCard(me.uid,'var(--me)','meal_',MEALS,teaStat(me.uid))}
      ${pid?statsCard(pid,'var(--you)','meal_',MEALS,teaStat(pid)):waitingCardFn()}</div>`;
  bindTicks($('v-meals'));
  $('v-meals').querySelectorAll('[data-wat]').forEach(b=>b.onclick=()=>setWater(waterCount(me.uid,todayStr())+Number(b.dataset.wat)));
}

/* ---------- sleep ---------- */
const SLEEP_TARGET=7;
const sleepDoc=(uid,d)=>fun.find(f=>f.id===`sleep_${d}_${uid}`);
function sleepHours(bed,wake){
  const [bh,bm]=bed.split(':').map(Number),[wh,wm]=wake.split(':').map(Number);
  let b=bh*60+bm, w=wh*60+wm; if(w<=b) w+=1440;
  return Math.round((w-b)/6)/10;
}
const sleepBlocks=x=>x?(Array.isArray(x.blocks)&&x.blocks.length?x.blocks:[{bed:x.bed,wake:x.wake,hours:x.hours}]):[];
async function writeSleep(blocks){
  const d=todayStr(), id=`sleep_${d}_${me.uid}`;
  if(!blocks.length){ await deleteDoc(doc(cref(),'fun',id)); return; }
  const main=blocks.reduce((m,x)=>x.hours>m.hours?x:m,blocks[0]); // longest block = the main night, used for bedtime steadiness
  const hours=Math.round(blocks.reduce((a,x)=>a+x.hours,0)*10)/10;
  await setDoc(doc(cref(),'fun',id),{kind:'sleep',date:d,uid:me.uid,bed:main.bed,wake:main.wake,hours,blocks});
}
async function saveSleep(bed,wake){
  if(!bed||!wake){ toast('Pick both times first'); return; }
  const blocks=sleepBlocks(sleepDoc(me.uid,todayStr())).map(x=>({...x}));
  blocks.push({bed,wake,hours:sleepHours(bed,wake)});
  blocks.sort((x,y)=>x.bed.localeCompare(y.bed));
  await writeSleep(blocks);
  toast('Sleep added');
}
async function removeSleepBlock(i){
  const blocks=sleepBlocks(sleepDoc(me.uid,todayStr())).map(x=>({...x}));
  blocks.splice(i,1); await writeSleep(blocks);
}
async function clearSleep(){ await deleteDoc(doc(cref(),'fun',`sleep_${todayStr()}_${me.uid}`)); }
function prevSleep(){
  const t=todayStr(); const d=[...fun].filter(f=>f.kind==='sleep'&&f.uid===me.uid&&f.date<t).sort((a,b)=>b.date.localeCompare(a.date))[0];
  if(!d) return null; const bl=sleepBlocks(d), m=bl.reduce((a,b)=>b.hours>a.hours?b:a,bl[0]);
  return {bed:m.bed,wake:m.wake,when:d.date===yesterdayStr()?'yesterday':'last time'};
}
const sameSleepLabel=p=>`Same as ${p.when} · ${t12s(p.bed)} → ${t12s(p.wake)}`;
async function addSameSleep(){ const p=prevSleep(); if(p) await saveSleep(p.bed,p.wake); }
const t12s=x=>new Date('2000-01-01T'+x).toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'});
const bedMin=x=>{ const [h,m]=x.bed.split(':').map(Number); let t=h*60+m; if(t<12*60) t+=1440; return t; };
function sleepAvg(uid,ds){ const v=ds.map(d=>sleepDoc(uid,d)).filter(Boolean); return v.length? v.reduce((a,x)=>a+x.hours,0)/v.length : null; }
function sleepCard(uid,color){
  const wk=lastDays(7), docs=wk.map(d=>sleepDoc(uid,d)).filter(Boolean);
  const a=sleepAvg(uid,wk), b=sleepAvg(uid,lastDays(7,7));
  let steady='–';
  if(docs.length>=3){ const ms=docs.map(bedMin), mean=ms.reduce((x,y)=>x+y,0)/ms.length;
    const dev=ms.reduce((x,y)=>x+Math.abs(y-mean),0)/ms.length; steady = dev<=30?'very steady':(dev<=60?'fairly steady':'varies a lot'); }
  let delta='<span class="delta flat">New</span>';
  if(a!==null&&b!==null){ const d=Math.round((a-b)*10)/10; delta = d>0?`<span class="delta up">▲ ${d}h vs last week</span>`:(d<0?`<span class="delta down">▼ ${-d}h vs last week</span>`:'<span class="delta flat">Same as last week</span>'); }
  const bars=wk.map(d=>{ const x=sleepDoc(uid,d); const h=x?Math.max(4,Math.round(Math.min(10,x.hours)/10*100)):0;
    return `<i title="${d}: ${x?x.hours+'h':'no log'}" style="height:${h}%;background:${color};${x?'':'opacity:.15'}"></i>`; }).join('');
  return `<div class="card person"><h3><span class="dot" style="background:${color}"></span>${esc(nameOf(uid))}${uid===me.uid?' <span class="tag">you</span>':''}</h3>
    <div class="stats"><div><span class="big" style="color:${color}">${a===null?'–':a.toFixed(1)+'h'}</span><small>average this week</small></div>
      <div><span class="big">${docs.length}/7</span><small>nights logged</small></div></div>
    ${delta}
    <p class="muted" style="margin:12px 0 0">Bedtime: <b>${steady}</b></p>
    <div class="sbars" aria-label="Hours slept, last 7 days">${bars}</div></div>`;
}
function sleepInsights(uid,color){
  const days=lastDays(14), docs=days.map(d=>[d,sleepDoc(uid,d)]).filter(x=>x[1]);
  if(docs.length<2) return `<div class="card person"><h3><span class="dot" style="background:${color}"></span>${esc(nameOf(uid))} · insights</h3><p class="muted" style="margin:8px 0 0">Log at least 2 days of sleep to see your patterns.</p></div>`;
  const main=x=>sleepBlocks(x).reduce((m,b)=>b.hours>m.hours?b:m,sleepBlocks(x)[0]);
  const avgOf=a=>a.reduce((p,q)=>p+q,0)/a.length;
  const total=avgOf(docs.map(([,x])=>x.hours));
  const night=avgOf(docs.map(([,x])=>main(x).hours));
  const napDays=docs.filter(([,x])=>sleepBlocks(x).length>1);
  const nap=napDays.length?avgOf(napDays.map(([,x])=>x.hours-main(x).hours)):0;
  const bed=avgOf(docs.map(([,x])=>bedMin(main(x)))), wake=avgOf(docs.map(([,x])=>{ const [h,m]=main(x).wake.split(':').map(Number); return h*60+m; }));
  const clock=mins=>{ const t=((Math.round(mins)%1440)+1440)%1440; return t12s(`${String(Math.floor(t/60)).padStart(2,'0')}:${String(t%60).padStart(2,'0')}`); };
  let low=0; for(const d of [...days].reverse()){ const x=sleepDoc(uid,d); if(!x){ if(d===todayStr()) continue; break; } if(x.hours<6) low++; else break; }
  const best=docs.reduce((a,b)=>b[1].hours>a[1].hours?b:a), worst=docs.reduce((a,b)=>b[1].hours<a[1].hours?b:a);
  const f=n=>(Math.round(n*10)/10)+'h';
  let note;
  if(low>=2) note=`You’ve slept under 6 hours ${low} days in a row. Try an earlier night tonight 🌙`;
  else if(total>=SLEEP_TARGET) note='You’re getting enough sleep on average. Keep it going 🤍';
  else note=`You’re about ${f(SLEEP_TARGET-total)} short of ${SLEEP_TARGET}h a day on average. A small earlier bedtime would help.`;
  return `<div class="card person"><h3><span class="dot" style="background:${color}"></span>${esc(nameOf(uid))} · insights</h3>
    <p class="muted" style="margin:4px 0 8px;font-size:14px">Last 14 days · ${docs.length} days logged</p>
    <div class="stats"><div><span class="big" style="color:${color}">${f(total)}</span><small>average per day</small></div>
      <div><span class="big">${f(night)}</span><small>main sleep</small></div>
      <div><span class="big">${napDays.length?f(nap):'–'}</span><small>nap${napDays.length?`, ${napDays.length} days`:''}</small></div></div>
    <p style="margin:10px 0 0">Usual bedtime <b>${clock(bed)}</b> · usual wake-up <b>${clock(wake)}</b></p>
    <p class="muted" style="margin:6px 0 0;font-size:14px">Best: ${f(best[1].hours)} (${best[0].slice(5)}) · Shortest: ${f(worst[1].hours)} (${worst[0].slice(5)})</p>
    <p style="margin:10px 0 0">${note}</p></div>`;
}
function renderSleep(pid){
  const d=todayStr(), mine=sleepDoc(me.uid,d), theirs=pid?sleepDoc(pid,d):null;
  const last=[...fun].filter(f=>f.kind==='sleep'&&f.uid===me.uid).sort((x,y)=>y.date.localeCompare(x.date))[0];
  const mb=sleepBlocks(mine);
  const bed=mb.length?'':((last||{}).bed||'23:00'), wake=mb.length?'':((last||{}).wake||'06:00');
  const ok=x=>x&&x.hours>=SLEEP_TARGET;
  let face='<span class="st muted">○</span>';
  if(pid){ if(ok(mine)&&ok(theirs)) face='<span class="st">😊</span>'; else if(ok(mine)||ok(theirs)) face='<span class="st">😢</span>'; }
  $('v-sleep').innerHTML=`
    <div class="card"><h3>Today’s sleep</h3>
      <p class="muted" style="margin:4px 0 0">Add each sleep separately, like last night and an afternoon nap. They all add up to one total for the day. ${SLEEP_TARGET} hours or more in total counts as a full night. 😊 means you both got enough, 😢 means only one of you did.</p>
      <div class="row" style="margin-top:12px">
        <label>Went to bed <input type="time" id="sb" value="${bed}" style="width:140px"></label>
        <label>Woke up <input type="time" id="sw" value="${wake}" style="width:140px"></label>
        <button class="btn" id="ss">${mb.length?'Add another sleep':'Add sleep'}</button>${mine?'<button class="btn ghost" id="sc">Remove all</button>':''}
      </div>
      ${(!mb.length&&prevSleep())?`<div class="row" style="margin-top:8px"><button class="btn ghost" id="ssame">${sameSleepLabel(prevSleep())}</button></div>`:''}
      ${mb.map((x,i)=>`<div class="find" style="border-left:4px solid var(--me);display:flex;align-items:center;justify-content:space-between;gap:8px"><span>😴 <b>${t12s(x.bed)}</b> → <b>${t12s(x.wake)}</b> · ${x.hours}h</span><button class="pdel" data-sdel="${i}" aria-label="Remove this sleep">✕</button></div>`).join('')}
      <div class="trow" style="margin-top:14px;grid-template-columns:1fr 90px 90px 44px"><span class="muted">Today</span>
        <span style="text-align:center;color:var(--me)"><b>${mine?mine.hours+'h':'–'}</b></span>
        <span style="text-align:center;color:var(--you)"><b>${theirs?theirs.hours+'h':'–'}</b></span>${face}</div>
      <div class="trow thead" style="grid-template-columns:1fr 90px 90px 44px;border-top:0"><span></span><span>${esc(nameOf(me.uid))}</span><span>${pid?esc(nameOf(pid)):'Partner'}</span><span></span></div>
    </div>
    <div class="grid2" style="margin-top:14px">${sleepCard(me.uid,'var(--me)')}${pid?sleepCard(pid,'var(--you)'):waitingCardFn()}</div>
    <div class="grid2" style="margin-top:14px">${sleepInsights(me.uid,'var(--me)')}${pid?sleepInsights(pid,'var(--you)'):''}</div>`;
  $('ss').onclick=()=>saveSleep($('sb').value,$('sw').value);
  if($('sc')) $('sc').onclick=clearSleep;
  if($('ssame')) $('ssame').onclick=addSameSleep;
  $('v-sleep').querySelectorAll('[data-sdel]').forEach(b=>b.onclick=()=>removeSleepBlock(Number(b.dataset.sdel)));
}

/* ---------- when we meet wishlist ---------- */
const WISHES=['Pray side by side','Eat biryani together','Go for a long walk','Cook a meal together','Take a photo together','Watch the sunset together'];
async function addWish(t){ if(!t.trim()) return;
  await addDoc(collection(cref(),'fun'),{kind:'wish',title:t.trim(),by:me.uid,done:false,doneOn:null,at:Date.now()});
  notifyPartner(`${pn()} added to When we meet 💞`,'Open Road to Ready to see'); }
async function toggleWish(f){ await updateDoc(doc(cref(),'fun',f.id), f.done?{done:false,doneOn:null}:{done:true,doneOn:todayStr()}); }
async function deleteWish(id){ if(confirm('Delete this one?')) await deleteDoc(doc(cref(),'fun',id)); }
function wishCard(){
  const w=fun.filter(f=>f.kind==='wish');
  const row=f=>`<div class="item ${f.done?'done':''}" style="--c:var(--me);cursor:default">
      <button class="box" style="background:${f.done?'var(--bg)':'transparent'};border-color:${f.done?'var(--me)':'var(--line)'};font-size:16px;cursor:pointer" data-w="${f.id}" aria-label="Mark ${f.done?'not done':'done'}">${f.done?'💗':''}</button>
      <span class="t" style="flex:1">${esc(f.title)}${f.done&&f.doneOn?` <span class="tag">${esc(f.doneOn)}</span>`:''}</span>
      <button class="btn ghost small" data-wx="${f.id}">Delete</button></div>`;
  const starters=w.length===0?`<p class="muted" style="margin:10px 0 0">Tap to add a starter:</p><div class="chips">`+
    WISHES.map((t,i)=>`<button class="chip" data-ws="${i}">${esc(t)}</button>`).join('')+`</div>`:'';
  return `<div class="card" style="margin-top:14px"><h3>When we meet</h3>
    <p class="muted" style="margin:4px 0 0">Things we want to do together once we’re in the same place. Tap the circle on the day you do it.</p>
    <div class="row" style="margin-top:10px"><input id="wi" style="flex:1;min-width:200px" placeholder="Add something"><button class="btn" id="wa">Add</button></div>
    ${starters}
    <div style="margin-top:8px">${w.filter(f=>!f.done).map(row).join('')}</div>
    ${w.some(f=>f.done)?`<p class="muted" style="margin:16px 0 0">Done together: <b>${w.filter(f=>f.done).length}</b></p><div>${w.filter(f=>f.done).map(row).join('')}</div>`:''}</div>`;
}
function bindWishes(){
  const el=$('v-fun'); if(!$('wa')) return;
  $('wa').onclick=()=>addWish($('wi').value);
  $('wi').onkeydown=e=>{ if(e.key==='Enter') $('wa').click(); };
  el.querySelectorAll('[data-ws]').forEach(b=>b.onclick=()=>addWish(WISHES[b.dataset.ws]));
  el.querySelectorAll('[data-w]').forEach(b=>b.onclick=()=>toggleWish(fun.find(f=>f.id===b.dataset.w)));
  el.querySelectorAll('[data-wx]').forEach(b=>b.onclick=()=>deleteWish(b.dataset.wx));
}

/* ---------- problems and solutions ---------- */
const dd=(a,b)=>Math.round((new Date(b)-new Date(a))/864e5);
const solsOf=pid=>fun.filter(f=>f.kind==='solution'&&f.problemId===pid).sort((a,b)=>a.at-b.at);
const trialDoc=(sid,uid,d)=>fun.find(f=>f.id===`trial_${sid}_${uid}_${d}`);
const RESULT={worked:'💗 It worked',partly:'🙂 Partly worked',failed:'😢 It didn’t work'};
async function addProblem(title,details){
  if(!title.trim()) return;
  await addDoc(collection(cref(),'fun'),{kind:'problem',title:title.trim(),details:details.trim(),by:me.uid,status:'open',at:Date.now()});
  outbox({kind:'problem',title:title.trim().slice(0,120)});
  notifyPartner(`${pn()} added a problem`,'Open the Problems tab to help 🤍');
  toast('Added');
}
async function addSolution(problemId,text){
  if(!text.trim()) return;
  await addDoc(collection(cref(),'fun'),{kind:'solution',problemId,text:text.trim(),by:me.uid,at:Date.now(),state:'idea'});
  notifyPartner(`${pn()} suggested a solution`,'Open the Problems tab 🤍');
}
async function acceptSolution(s,days){
  await updateDoc(doc(cref(),'fun',s.id),{state:'trying',startedOn:todayStr(),days:Number(days)});
  await updateDoc(doc(cref(),'fun',s.problemId),{status:'trying'});
  notifyPartner(`${pn()} accepted a solution`,'The trial has started 💞');
  toast('Accepted. The trial has started 💞');
}
async function toggleTrial(s){
  const d=todayStr(), ref=doc(cref(),'fun',`trial_${s.id}_${me.uid}_${d}`);
  if(trialDoc(s.id,me.uid,d)) await deleteDoc(ref);
  else await setDoc(ref,{kind:'trial',solutionId:s.id,uid:me.uid,date:d});
}
async function finishTrial(s,result,note){
  await updateDoc(doc(cref(),'fun',s.id),{state:result,outcomeNote:note.trim(),outcomeOn:todayStr()});
  await updateDoc(doc(cref(),'fun',s.problemId),{status:result==='worked'?'solved':'open'});
  notifyPartner(`${pn()} saved a trial result`,'Open the Problems tab 🤍');
  toast('Saved');
}
async function removeSolution(s){
  if(!confirm('Delete this solution?')) return;
  for(const t of fun.filter(f=>f.kind==='trial'&&f.solutionId===s.id)) await deleteDoc(doc(cref(),'fun',t.id));
  await deleteDoc(doc(cref(),'fun',s.id));
  if(s.state==='trying') await updateDoc(doc(cref(),'fun',s.problemId),{status:'open'});
}
async function removeProblem(p){
  if(!confirm('Delete this problem and everything saved under it?')) return;
  for(const s of solsOf(p.id)){
    for(const t of fun.filter(f=>f.kind==='trial'&&f.solutionId===s.id)) await deleteDoc(doc(cref(),'fun',t.id));
    await deleteDoc(doc(cref(),'fun',s.id));
  }
  await deleteDoc(doc(cref(),'fun',p.id));
}
const setStatus=(p,status)=>updateDoc(doc(cref(),'fun',p.id),{status});

function solutionHTML(s,pid){
  const d=todayStr(), col=s.by===me.uid?'var(--me)':'var(--you)';
  const head=`<div class="sol" style="--c:${col}"><b>${esc(s.text)}</b> <small class="muted">· ${esc(nameOf(s.by))}</small>`;
  if(s.state==='idea'){
    return `${head}<div class="row" style="margin-top:8px">
      <select data-days style="width:auto"><option value="7">Try for 7 days</option><option value="14">Try for 14 days</option><option value="30">Try for 30 days</option></select>
      <button class="btn small" data-acc="${s.id}">Accept and try it</button>
      <button class="btn ghost small" data-sx="${s.id}">Delete</button></div></div>`;
  }
  const ct=uid=>fun.filter(f=>f.kind==='trial'&&f.solutionId===s.id&&f.uid===uid).length;
  if(s.state==='trying'){
    const passed=dd(s.startedOn,d)+1, day=Math.min(s.days,passed), over=passed>=s.days;
    const a=!!trialDoc(s.id,me.uid,d), b=pid?!!trialDoc(s.id,pid,d):false;
    let st='<span class="st muted">○</span>';
    if(pid){ if(a&&b) st='<span class="st">🥰</span>'; else if(a||b) st='<span class="st">😢</span>'; } else if(a) st='<span class="st">🥰</span>';
    return `${head} <span class="tag">trying</span>
      <div class="trial"><b>Day ${day} of ${s.days}</b>${over?' <span class="tag">time’s up, write how it went</span>':''}
        ${theadRow(pid)}
        <div class="trow"><span>Did it today</span>
          <button class="tick ${a?'on':''}" style="--c:var(--me)" data-tr="${s.id}" aria-label="${a?'done, tap to undo':'tap when done'}">${a?'💗':''}</button>
          <span class="tick ro ${b?'on':''}" style="--c:var(--you)">${b?'💗':''}</span>${st}</div>
        <p class="muted" style="margin:6px 0 10px;font-size:14px">Days done: ${esc(nameOf(me.uid))} ${ct(me.uid)}${pid?`, ${esc(nameOf(pid))} ${ct(pid)}`:''}</p>
        <div style="display:grid;gap:8px" data-fin-box>
          <select data-res><option value="worked">${RESULT.worked}</option><option value="partly">${RESULT.partly}</option><option value="failed">${RESULT.failed}</option></select>
          <textarea data-note placeholder="How did it go? What did you notice?"></textarea>
          <div class="row"><button class="btn small" data-fin="${s.id}">Save result</button><button class="btn ghost small" data-sx="${s.id}">Delete</button></div>
        </div></div></div>`;
  }
  return `${head} <span class="tag">${RESULT[s.state]||esc(s.state)}</span>
    <p class="muted" style="margin:6px 0 0;font-size:14px">Tried ${s.startedOn} for ${s.days} days · days done: ${esc(nameOf(me.uid))} ${ct(me.uid)}${pid?`, ${esc(nameOf(pid))} ${ct(pid)}`:''}</p>
    ${s.outcomeNote?`<p style="margin:6px 0 0">${esc(s.outcomeNote)}</p>`:''}
    <div style="margin-top:8px"><button class="btn ghost small" data-sx="${s.id}">Delete</button></div></div>`;
}
function problemHTML(p,pid){
  const sols=solsOf(p.id);
  const tagText={open:'Open',trying:'Trying a solution',solved:'Solved 💗'}[p.status]||'Open';
  return `<div class="card"><div class="row" style="justify-content:space-between;align-items:flex-start">
      <div><h3>${esc(p.title)}</h3><small class="muted">raised by ${esc(nameOf(p.by))}</small></div><span class="tag">${tagText}</span></div>
    ${p.details?`<p style="margin:8px 0 0;white-space:pre-wrap">${esc(p.details)}</p>`:''}
    <div style="margin-top:10px">${sols.map(s=>solutionHTML(s,pid)).join('')||'<p class="muted" style="margin:0">No solutions yet. Both of you can add ideas.</p>'}</div>
    <div class="row" style="margin-top:10px"><input class="solin" data-p="${p.id}" style="flex:1;min-width:200px" placeholder="Suggest a solution">
      <button class="btn small" data-addsol="${p.id}">Add</button></div>
    <div class="row" style="margin-top:10px">
      ${p.status==='solved'?`<button class="btn ghost small" data-pstat="${p.id}|open">Reopen</button>`:`<button class="btn ghost small" data-pstat="${p.id}|solved">Mark as solved</button>`}
      <button class="btn ghost small" data-pdel="${p.id}">Delete problem</button></div></div>`;
}
function renderProblems(pid){
  const ps=fun.filter(f=>f.kind==='problem');
  const order={trying:0,open:1,solved:2};
  ps.sort((a,b)=>(order[a.status]??1)-(order[b.status]??1)||b.at-a.at);
  $('v-problems').innerHTML=`
    <div class="card"><h3>Add a problem</h3>
      <p class="muted" style="margin:4px 0 8px">Something bothering you, or something you are both facing. Then you both suggest solutions, accept one, try it for a while, and write down if it worked.</p>
      <div style="display:grid;gap:8px"><input id="pt" placeholder="What is the problem?">
        <textarea id="pd" placeholder="Tell more if you want (optional)"></textarea>
        <div><button class="btn" id="pa">Add problem</button></div></div></div>
    <div style="display:grid;gap:14px;margin-top:14px">${ps.map(p=>problemHTML(p,pid)).join('')||'<div class="card muted">No problems yet. That’s fine too 🤍</div>'}</div>`;
  const el=$('v-problems');
  $('pa').onclick=async()=>{ await addProblem($('pt').value,$('pd').value); };
  el.querySelectorAll('[data-addsol]').forEach(b=>b.onclick=async()=>{
    const inp=el.querySelector(`.solin[data-p="${b.dataset.addsol}"]`); await addSolution(b.dataset.addsol,inp.value); });
  el.querySelectorAll('.solin').forEach(i=>i.onkeydown=e=>{ if(e.key==='Enter') el.querySelector(`[data-addsol="${i.dataset.p}"]`).click(); });
  el.querySelectorAll('[data-acc]').forEach(b=>b.onclick=()=>{
    const s=fun.find(f=>f.id===b.dataset.acc); acceptSolution(s,b.parentElement.querySelector('[data-days]').value); });
  el.querySelectorAll('[data-tr]').forEach(b=>b.onclick=()=>toggleTrial(fun.find(f=>f.id===b.dataset.tr)));
  el.querySelectorAll('[data-fin]').forEach(b=>b.onclick=()=>{
    const box=b.closest('[data-fin-box]'); finishTrial(fun.find(f=>f.id===b.dataset.fin),box.querySelector('[data-res]').value,box.querySelector('[data-note]').value); });
  el.querySelectorAll('[data-sx]').forEach(b=>b.onclick=()=>removeSolution(fun.find(f=>f.id===b.dataset.sx)));
  el.querySelectorAll('[data-pstat]').forEach(b=>b.onclick=()=>{ const [id,st]=b.dataset.pstat.split('|'); setStatus(fun.find(f=>f.id===id),st); });
  el.querySelectorAll('[data-pdel]').forEach(b=>b.onclick=()=>removeProblem(fun.find(f=>f.id===b.dataset.pdel)));
}

/* ---------- love jar ---------- */
const JAR_WHEN=[['any','Anytime'],['miss','Open when you miss me'],['sad','Open when you’re sad'],['happy','Open when you’re happy']];
const whenLabel=k=>(JAR_WHEN.find(x=>x[0]===k)||JAR_WHEN[0])[1];
let justOpened=null;
async function writeNote(text,when,to){
  if(!text.trim()) return;
  await addDoc(collection(cref(),'fun'),{kind:'jarnote',text:text.trim(),when,by:me.uid,to,at:Date.now(),opened:false});
  notifyPartner(`${pn()} left you a note 🫙`,'Pull it from the love jar');
  toast('Into the jar it goes 🫙');
}
async function pullNote(when){
  const pool=fun.filter(f=>f.kind==='jarnote'&&f.to===me.uid&&!f.opened&&(when==='any'||f.when===when||f.when==='any'));
  if(!pool.length){ toast('No notes waiting for that yet 🥺'); return; }
  const n=pool[Math.floor(Math.random()*pool.length)];
  justOpened=n.id;
  await updateDoc(doc(cref(),'fun',n.id),{opened:true,openedOn:todayStr()});
}
function renderJar(pid){
  if(!pid){ $('v-jar').innerHTML='<div class="card muted">The love jar opens once your partner has joined.</div>'; return; }
  const waiting=fun.filter(f=>f.kind==='jarnote'&&f.to===me.uid&&!f.opened).length;
  const written=fun.filter(f=>f.kind==='jarnote'&&f.by===me.uid).length;
  const opened=fun.filter(f=>f.kind==='jarnote'&&f.to===me.uid&&f.opened).sort((a,b)=>(b.openedOn||'').localeCompare(a.openedOn||'')||b.at-a.at);
  const just=justOpened&&opened.find(f=>f.id===justOpened);
  $('v-jar').innerHTML=`
    <div class="card" style="text-align:center">
      <div style="font-size:64px;line-height:1.1">🫙</div>
      <h3 style="margin-top:6px">${waiting?`${waiting} note${waiting>1?'s':''} waiting for you`:'No new notes right now'}</h3>
      <p class="muted" style="margin:4px 0 12px">You’ve written ${written} for ${esc(nickOf(pid))}</p>
      <div class="row" style="justify-content:center">
        <select id="jw" style="width:auto">${JAR_WHEN.map(([k,l])=>`<option value="${k}">${k==='any'?'Any note':l}</option>`).join('')}</select>
        <button class="btn" id="jp">Pull a note 💌</button>
      </div>
      ${just?`<div class="bubble in" style="--c:var(--you);margin:14px auto 0;text-align:left"><small>${esc(whenLabel(just.when))} · from ${esc(nickOf(just.by))}</small><p>${esc(just.text)}</p></div>`:''}
    </div>
    <div class="card" style="margin-top:14px"><h3>Write a note for ${esc(nickOf(pid))}</h3>
      <p class="muted" style="margin:4px 0 8px">Small, sweet, or silly. ${esc(nickOf(pid))} can only read it when they pull it from the jar.</p>
      <div style="display:grid;gap:8px"><textarea id="jt" placeholder="Write something for later…"></textarea>
        <select id="jl">${JAR_WHEN.map(([k,l])=>`<option value="${k}">${l}</option>`).join('')}</select>
        <div><button class="btn" id="jn">Put it in the jar 🫙</button></div></div></div>
    <div class="card" style="margin-top:14px"><h3>Notes you’ve opened</h3>
      ${opened.map(f=>`<div class="find" style="border-left:4px solid var(--you)"><small class="muted">${esc(whenLabel(f.when))} · from ${esc(nickOf(f.by))}${f.openedOn?` · opened ${esc(f.openedOn)}`:''}</small><br>${esc(f.text)}</div>`).join('')||'<p class="muted">Nothing opened yet.</p>'}
    </div>`;
  $('jp').onclick=()=>pullNote($('jw').value);
  $('jn').onclick=async()=>{ await writeNote($('jt').value,$('jl').value,pid); $('jt').value=''; };
}

/* ---------- dashboard extras: status, dua, prayer and Quran charts ---------- */
const STATUS_PRESETS=[['📖','Reading'],['✏️','Studying'],['🏫','In class'],['👯','Out with friends'],['🍽️','Eating'],['🕌','Praying'],['🚶','Out and about'],['😴','Sleeping']];
const statusOf=uid=>fun.find(f=>f.id===`status_${uid}`);
function ago(t){
  const m=Math.round((Date.now()-t)/60000);
  if(m<1) return 'just now'; if(m<60) return m+' min ago';
  const h=Math.round(m/60); if(h<24) return h+' h ago';
  return Math.round(h/24)+' d ago';
}
/* Notifications: the app drops a tiny note in couples/{id}/outbox. The server only wakes up for those notes (and deletes them), never for ordinary saves. */
async function outbox(o){ try{ if(!me||!profile||!profile.coupleId) return; await addDoc(collection(cref(),'outbox'),{...o,by:me.uid,at:Date.now()}); }catch(e){ console.error(e); } }
async function setNow(emoji,text){
  if(!text.trim()) return;
  { const cur=statusOf(me.uid); if(cur&&cur.src){ toast('You’re in a Workroom or prayer session. End it first.'); return; } }
  { const cur=statusOf(me.uid), em=(emoji||'').trim()||'💭'; if(!cur||cur.text!==text.trim()||cur.emoji!==em) outbox({kind:'status',emoji:em,text:text.trim()}); }
  await setDoc(doc(cref(),'fun',`status_${me.uid}`),{kind:'status',uid:me.uid,emoji:(emoji||'').trim()||'💭',text:text.trim(),at:Date.now()});
  { const n=pn(), L=[`${n} just updated their status 💗`,`${n} changed their status 🥰`,`New status from ${n} 💞`,`${n} is up to something new 👀`];
    notifyPartner(L[Math.floor(Math.random()*L.length)],'Open Road to Ready to see'); }
  toast('Status updated');
}
async function clearNow(){ { const cur=statusOf(me.uid); if(cur&&cur.src){ toast('End your Workroom or prayer session first.'); return; } } await deleteDoc(doc(cref(),'fun',`status_${me.uid}`)); }
async function saveQuick(emoji,text){
  if(!text.trim()) return;
  await addDoc(collection(cref(),'fun'),{kind:'quick',uid:me.uid,emoji:(emoji||'').trim()||'💭',text:text.trim()});
  toast('Saved as a quick option');
}
let statusOpen=false;
function statusHTML(pid){
  const mine=statusOf(me.uid), theirs=pid?statusOf(pid):null;
  const quick=fun.filter(f=>f.kind==='quick'&&f.uid===me.uid);
  const bub=(u,x,cls,col)=>`<div class="bubble ${cls}" style="--c:${col}"><small>${esc(nickOf(u))} is</small>
    <p>${x?`${esc(x.emoji)} ${esc(x.text)} <small>· ${ago(x.at)}</small>`:'<span class="muted">not sharing right now</span>'}</p></div>`;
  return `<div class="card" style="margin-bottom:14px"><h3>What we’re up to</h3>
    ${pid?bub(pid,theirs,'in','var(--you)'):''}
    ${bub(me.uid,mine,'out','var(--me)')}
    <div style="margin-top:10px"><button class="btn ghost small" id="stog" aria-expanded="${statusOpen}">${statusOpen?'Close ▴':'Change what I’m up to ▾'}</button></div>
    ${statusOpen?`<p class="muted" style="margin:12px 0 0;font-size:14px">Tell ${pid?esc(nickOf(pid)):'your partner'} what you’re doing now:</p>
    <div class="chips">${STATUS_PRESETS.map(([e,t])=>`<button class="chip" data-ne="${e}" data-nt="${esc(t)}">${e} ${esc(t)}</button>`).join('')}
      ${quick.map(q=>`<span class="quick"><button class="chip" data-ne="${esc(q.emoji)}" data-nt="${esc(q.text)}">${esc(q.emoji)} ${esc(q.text)}</button><button class="x" data-qx="${q.id}" aria-label="Remove quick option">×</button></span>`).join('')}</div>
    <div class="row" style="margin-top:10px"><input id="ne" style="width:64px;text-align:center" placeholder="😊" aria-label="Emoji" maxlength="8">
      <input id="nw" style="flex:1;min-width:160px" placeholder="Something else, e.g. making biryani">
      <button class="btn small" id="nset">Set</button><button class="btn ghost small" id="nsave">Save as quick option</button>${mine?'<button class="btn ghost small" id="nclr">Clear</button>':''}</div>`:''}</div>`;
}
function bindStatus(){
  const el=$('v-dash'); if($('stog')) $('stog').onclick=()=>{ statusOpen=!statusOpen; renderDash(partnerId()); };
  if(!$('nset')) return;
  el.querySelectorAll('[data-ne]').forEach(b=>b.onclick=()=>{ statusOpen=false; setNow(b.dataset.ne,b.dataset.nt); });
  el.querySelectorAll('[data-qx]').forEach(b=>b.onclick=()=>deleteDoc(doc(cref(),'fun',b.dataset.qx)));
  $('nset').onclick=async()=>{ statusOpen=false; await setNow($('ne').value,$('nw').value); };
  $('nw').onkeydown=e=>{ if(e.key==='Enter') $('nset').click(); };
  $('nsave').onclick=async()=>{ await saveQuick($('ne').value,$('nw').value); };
  if($('nclr')) $('nclr').onclick=clearNow;
}
function renderDuaModal(){
  const duas=fun.filter(f=>f.kind==='dua').sort((a,b)=>a.id.localeCompare(b.id));
  let h;
  if(!duas.length) h='<h3>🤲 Dua</h3><p class="muted">No duas saved yet. Add one in the Quran &amp; duas tab 🤍</p>';
  else { const n=Math.floor(Date.now()/864e5), d=duas[(n+duaIdx)%duas.length];
    h=`<small class="muted">🤲 Dua · ${esc(d.title)} · added by ${esc(nameOf(d.by))}</small><p style="white-space:pre-wrap;font-size:17px;margin:8px 0 0">${esc(d.text||d.title)}</p>`; }
  $('duabody').innerHTML=h;
  $('duanext').style.display=duas.length>1?'':'none';
}
function openDua(){ renderDuaModal(); $('duamodal').classList.remove('hidden'); }
function bindDua(){}
function spiritChartHTML(pid){
  const ds=lastDays(14), uids=pid?[me.uid,pid]:[me.uid], cols=['var(--me)','var(--you)'];
  const lab=ds.map(d=>`<span>${d.slice(8)}</span>`).join('');
  const maxAyahs=Math.max(10,...ds.flatMap(d=>uids.map(u=>(quranDoc(u,d)||{}).ayahs||0)));
  const pray=ds.map(d=>`<div class="wk">${uids.map((u,i)=>{ const c=cnt('prayer_',PRAYERS,u,d), rest=isPeriod(u,d);
    return `<i title="${esc(nameOf(u))}, ${d}: ${rest?'rest day':c+'/5'}" style="height:${c?c*20:3}%;background:${rest&&!c?'#f3c1d8':cols[i]};${c||rest?(rest&&!c?'opacity:.6':''):'opacity:.25'}"></i>`; }).join('')}</div>`).join('');
  const qur=ds.map(d=>`<div class="wk">${uids.map((u,i)=>{ const q=quranDoc(u,d);
    const h=q?(q.ayahs?Math.max(12,Math.round(q.ayahs/maxAyahs*100)):35):3;
    return `<i title="${esc(nameOf(u))}, ${d}: ${q?(q.ayahs?q.ayahs+' ayahs':(q.pages?q.pages+' pages':'read')):'not read'}" style="height:${h}%;background:${cols[i]};${q?'':'opacity:.25'}"></i>`; }).join('')}</div>`).join('');
  const sum=u=>`${esc(nameOf(u))}: ${lastDays(7).reduce((a,x)=>a+cnt('prayer_',PRAYERS,u,x),0)}/${(7-lastDays(7).filter(x=>isPeriod(u,x)).length)*5} prayers, ${lastDays(7).filter(x=>quranDoc(u,x)).length} days of Quran this week`;
  return `<div class="grid2" style="margin-top:14px">
    <div class="card"><h3>Prayers</h3><p class="muted" style="margin:4px 0 0;font-size:14px">Last 14 days · taller means more of the five</p>
      <div class="weeks">${pray}</div><div class="wl">${lab}</div></div>
    <div class="card"><h3>Quran</h3><p class="muted" style="margin:4px 0 0;font-size:14px">Last 14 days · taller means more ayahs</p>
      <div class="weeks">${qur}</div><div class="wl">${lab}</div></div></div>
    <p class="muted" style="margin:8px 2px 0;font-size:14px">${uids.map(sum).join(' · ')}</p>`;
}

/* ---------- notifications ---------- */
let alertKeys=null, funLoaded=false;
const lastSeenTs=()=>{ try{ return Number(localStorage.getItem('rr_seen_'+me.uid)||0); }catch(e){ return 0; } };
const markSeen=()=>{ try{ localStorage.setItem('rr_seen_'+me.uid,String(Date.now())); }catch(e){} };
function feedItems(){
  const pid=partnerId(); if(!pid||!couple) return [];
  const who=nickOf(pid), out=[];
  for(const f of fun){
    if(!f.at) continue;
    let t=null;
    if(f.kind==='nudge'&&f.to===me.uid) t=[`${who} sent you a nudge 💌`,f.text];
    else if(f.kind==='mood'&&f.uid===pid) t=[`${who} is feeling ${f.w} ${f.e}${Array.isArray(f.more)&&f.more.length?` +${f.more.length}`:''}`,''];
    else if(f.kind==='status'&&f.uid===pid) t=[`${who} is now ${f.emoji}`,f.text];
    else if(f.kind==='problem'&&f.by===pid) t=[`${who} added a problem`,f.title];
    else if(f.kind==='solution'&&f.by===pid) t=[`${who} suggested a solution`,f.text];
    else if(f.kind==='jarnote'&&f.to===me.uid) t=[`${who} left you a note 🫙`,'Pull it from the love jar'];
    else if(f.kind==='dua'&&f.by===pid) t=[`${who} added a dua 🤲`,f.title];
    else if(f.kind==='wish'&&f.by===pid) t=[`${who} added to When we meet`,f.title];
    else if(f.kind==='knock'&&f.from===pid&&f.to===me.uid) t=[`${who} is knocking on your room door 🚪`,'Open Who I’m becoming → Room to let them in'];
    else if(f.kind==='roomshare'&&f.owner===pid) t=[`${who} opened their room door for you 🚪✨`,'Open Who I’m becoming → Room to visit'];
    else if(f.kind==='chal'&&f.uid===pid) t=[`${who} finished this week’s challenge 🎯`,f.note||''];
    else if(f.kind==='gmd'&&f.uid===pid) t=[`${who} locked in their answers 🕵️`,'Come and guess their day'];
    else if(f.kind==='gmdg'&&f.uid===pid) t=[`${who} guessed your day 👀`,''];
    else if(f.kind==='dround'&&f.by===pid) t=[`${who} picked a drawing prompt 🎨`,f.prompt];
    else if(f.kind==='draw'&&f.uid===pid) t=[`${who} finished their drawing ✏️`,'Draw yours to see it'];
    else if(f.kind==='colour'&&f.uid===pid) t=[`${who} found something ${String(f.colour||'').toLowerCase()} 🎨`,f.note||'Sent a photo 📷'];
    if(t) out.push({key:f.id+'@'+f.at,at:f.at,title:t[0],text:t[1]});
  }
  return out.sort((a,b)=>b.at-a.at).slice(0,30);
}

/* service worker: needed so notifications work on Android Chrome */
let swReg=null;
/* ---------- update notice: when a new version is installed in the background, say so and offer a refresh ---------- */
function showUpdateBar(){
  if(document.getElementById('updbar')) return;
  const b=document.createElement('div'); b.id='updbar'; b.setAttribute('role','status'); b.setAttribute('aria-live','polite');
  b.style.cssText='position:fixed;left:50%;top:calc(10px + env(safe-area-inset-top,0px));transform:translateX(-50%);z-index:95;display:flex;gap:8px;align-items:center;max-width:94vw;background:var(--ink,#222);color:var(--bg,#fff);padding:10px 12px 10px 16px;border-radius:999px;box-shadow:0 8px 24px rgba(0,0,0,.28);font-size:14px';
  b.innerHTML='<span>✨ A new update is ready</span><button type="button" id="updgo" style="border:0;border-radius:999px;padding:6px 14px;font-weight:700;background:var(--bg,#fff);color:var(--ink,#222);cursor:pointer">Refresh</button><button type="button" id="updlater" aria-label="Dismiss" style="border:0;background:transparent;color:inherit;font-size:16px;padding:4px 6px;cursor:pointer">✕</button>';
  document.body.appendChild(b);
  document.getElementById('updgo').onclick=()=>{ location.reload(); };
  document.getElementById('updlater').onclick=()=>b.remove();
}
if('serviceWorker' in navigator){
  const hadCtl=!!navigator.serviceWorker.controller;   // false on the very first install, so no banner then
  navigator.serviceWorker.addEventListener('controllerchange',()=>{ if(hadCtl) showUpdateBar(); });
  navigator.serviceWorker.register('sw.js').then(r=>{
    swReg=r;
    r.addEventListener('updatefound',()=>{ const w=r.installing; if(w) w.addEventListener('statechange',()=>{ if(w.state==='installed'&&navigator.serviceWorker.controller) showUpdateBar(); }); });
    const chk=()=>{ try{ r.update().catch(()=>{}); }catch(e){} };
    document.addEventListener('visibilitychange',()=>{ if(document.visibilityState==='visible') chk(); });
    window.addEventListener('online',chk);
    setInterval(chk,20*60*1000);
  }).catch(()=>{});
}

function showAlert(it){
  if(document.hidden && 'Notification' in window && Notification.permission==='granted'){
    const o={body:it.text||'',icon:'icon-192.png',badge:'icon-192.png',tag:it.key};
    if(swReg) swReg.showNotification(it.title,o).catch(()=>{});
    else { try{ new Notification(it.title,o); }catch(e){} }
  } else toast(it.title);
}

/* check for new items every 3 minutes, as a backup when the live listener stalls */
let lastLive=0;
async function pollNow(){
  if(!couple||!me||!profile||!profile.coupleId) return;
  if(navigator.onLine===false) return;
  if(Date.now()-lastLive<170000) return; /* live listener delivered recently, so no extra read is needed */
  try{
    const s=await getDocs(collection(cref(),'fun'));
    fun=s.docs.map(d=>({id:d.id,...d.data()}));
    try{ planLive(); }catch(e){}
    checkAlerts(); snapRender();
  }catch(e){}
}
setInterval(pollNow,3*60*1000);
document.addEventListener('visibilitychange',()=>{ if(!document.hidden) pollNow(); });

/* keep-alive: a looping near-silent sound stops Chrome from freezing the app in the background */
let keepEl=null;
function silentWavURL(){
  const n=8000,b=new ArrayBuffer(44+n*2),v=new DataView(b);
  const w=(o,s)=>[...s].forEach((c,i)=>v.setUint8(o+i,c.charCodeAt(0)));
  w(0,'RIFF');v.setUint32(4,36+n*2,true);w(8,'WAVEfmt ');v.setUint32(16,16,true);
  v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,8000,true);v.setUint32(28,16000,true);
  v.setUint16(32,2,true);v.setUint16(34,16,true);w(36,'data');v.setUint32(40,n*2,true);
  for(let i=0;i<n;i++) v.setInt16(44+i*2,(i%2?1:-1),true);
  return URL.createObjectURL(new Blob([b],{type:'audio/wav'}));
}
let keepWanted=false;
try{ keepWanted=localStorage.getItem('rr_keep')==='1'; }catch(e){}
function startKeep(){
  if(keepEl) return Promise.resolve();
  const a=new Audio(silentWavURL()); a.loop=true; a.volume=0.01;
  a.addEventListener('pause',()=>{ if(keepEl===a && keepWanted) a.play().catch(()=>{}); });
  return a.play().then(()=>{ keepEl=a; }).catch(()=>{});
}
function toggleKeepAlive(){
  if(keepEl){
    const a=keepEl; keepEl=null; keepWanted=false;
    try{ localStorage.setItem('rr_keep','0'); }catch(e){}
    a.pause(); toast('Keep-alive off'); renderNotif(); return;
  }
  keepWanted=true;
  try{ localStorage.setItem('rr_keep','1'); }catch(e){}
  startKeep().then(()=>{ toast(keepEl?'Keep-alive on':'Tap again to allow'); renderNotif(); });
}
/* after a reload, switch it back on at the first tap */
document.addEventListener('pointerdown',()=>{
  if(keepWanted && !keepEl) startKeep().then(()=>{ if(keepEl) renderNotif(); });
},{passive:true});
document.addEventListener('visibilitychange',()=>{
  if(keepWanted && keepEl && keepEl.paused) keepEl.play().catch(()=>{});
});

function checkAlerts(){
  if(!me||!couple||!funLoaded) return;
  const items=feedItems();
  if(alertKeys===null){ alertKeys=new Set(items.map(i=>i.key)); return; }
  for(const it of items){ if(!alertKeys.has(it.key)){ alertKeys.add(it.key); showAlert(it); } }
}
function updateBell(){
  if(!couple||!me||!$('bellcount')) return;
  const seen=lastSeenTs(), n=feedItems().filter(i=>i.at>seen).length;
  $('bellcount').textContent=n?` ${n}`:'';
  document.title=(n?`(${n}) `:'')+'Our Road to Ready';
  try{ if(navigator.setAppBadge){ n?navigator.setAppBadge(n):navigator.clearAppBadge(); } }catch(e){}
}
const pn=()=>nickOf(me.uid,Math.floor(Math.random()*1000));
/* ntfy removed: partner now gets updates through the app itself */
function notifyPartner(){}
function renderNotif(){
  const pid=partnerId();
  const items=feedItems().slice(0,15);
  const canAlert='Notification' in window;
  const perm=canAlert?Notification.permission:'unsupported';
  $('notifbody').innerHTML=`
    <h3>Updates</h3>
    ${items.length?items.map(i=>`<div class="find"><b>${esc(i.title)}</b>${i.text?`<br>${esc(i.text)}`:''}<br><small class="muted">${ago(i.at)}</small></div>`).join(''):'<p class="muted">Nothing new yet.</p>'}
    <h3 style="margin-top:20px">Notifications on this phone</h3>
    <p class="muted" style="margin:4px 0 8px">Get your partner’s updates, nudges and the kitten’s messages, even when the app is closed.</p>
    ${perm==='default'?'<button class="btn small" id="nperm">Turn on alerts</button>':
      perm==='denied'?'<p class="muted" style="margin:0">Alerts are blocked in your phone’s settings for this app.</p>':
      perm==='unsupported'?'<p class="muted" style="margin:0">This device doesn’t support alerts in the browser.</p>':''}
    ${perm==='granted'?`<p style="margin:0">${pushState.ok?'✅':'⚠️'} ${esc(pushState.msg)}</p>
      <div class="row" style="margin-top:8px"><button class="btn small" id="ntest">Send me a test</button><button class="btn ghost small" id="nretry">Reconnect</button></div>
      <label style="display:flex;gap:8px;align-items:center;margin-top:12px"><input type="checkbox" id="nbed" ${profile&&profile.noBed?'':'checked'}> 🐱 Bedtime message from the kitten (about 30 min before your usual bedtime)</label>`:''}
    ${pushState.ok?'':`<h3 style="margin-top:20px">Keep running in background</h3>
    <p class="muted" style="margin:4px 0 8px">Only needed if the notifications above aren’t working. Leave the app in the background (don’t swipe it away). It checks for updates every few minutes.</p>
    <button class="btn small" id="nkeep">${keepEl?'Turn keep-alive off':'Turn keep-alive on'}</button>`}
    ${pid?`<p class="muted" style="margin:12px 0 0;font-size:14px">Each of you needs to do this on your own phone.</p>`:''}`;
  if($('nperm')) $('nperm').onclick=async()=>{ try{ await Notification.requestPermission(); }catch(e){} registerPush(); renderNotif(); };
  if($('nkeep')) $('nkeep').onclick=toggleKeepAlive;
  if($('ntest')) $('ntest').onclick=sendPushTest;
  if($('nbed')) $('nbed').onchange=async()=>{ const off=!$('nbed').checked; try{ profile.noBed=off; await updateDoc(doc(db,'users',me.uid),{noBed:off}); toast(off?'Bedtime message off':'Bedtime message on 🌙'); }catch(e){ toast('Couldn’t save that'); } };
  if($('nretry')) $('nretry').onclick=registerPush;
}
$('bell').onclick=()=>{ markSeen(); updateBell(); renderNotif(); $('notifmodal').classList.remove('hidden'); };
$('notifclose').onclick=()=>$('notifmodal').classList.add('hidden');
$('notifmodal').onclick=e=>{ if(e.target===$('notifmodal')) $('notifmodal').classList.add('hidden'); };

/* ---------- nudges ---------- */
let nudgeSeed=Math.floor(Math.random()*100), nudgeCustom=false, nudgeText='';
const MEAL_DUE={breakfast:10,lunch:15,dinner:21}, PRAYER_DUE={fajr:7,dhuhr:14,asr:17,maghrib:19.5,isha:21};
const NUDGE_MEAL=[
  "{nick} you didn’t eat {miss}… pleaseee 🥺 babyyy I’m worried",
  "{nick}!! {miss} is still waiting for you. Eat something for me, okay? 💗",
  "Hey {nick}, my heart can’t relax when I know you haven’t had {miss}. Go eat, then tell me what you had 🥹",
  "{nick}… {miss}. Now. Please. I’ll wait right here, I promise 🫶",
  "Skipping {miss} is not allowed, {nick} 😤💗 Eat first, then we talk.",
  "Baby {nick}, take care of my favourite person. Go eat {miss} 🥺"];
const NUDGE_PRAY=[
  "{nick} you haven’t prayed {miss} yet… pleaseee 🤲 babyyy I’m worried",
  "{nick}, {miss} is waiting for you. Pray, and make a dua for us too 🤍",
  "A little reminder from me, {nick}: {miss} 💗 Allah first, then everything else. Love you.",
  "{nick}… {miss}. Go now, I’ll be right here when you’re back 🥹",
  "My heart feels lighter when we both pray, {nick}. Please pray {miss} 🤲",
  "Don’t make me worry, {nick} 🥺 {miss} is still left."];
const NUDGE_BOTH=[
  "{nick}, you haven’t eaten {meal} and haven’t prayed {pray}… babyyy I’m worried 🥺 please look after yourself",
  "{nick}!! {meal} and {pray} are both still left today. Please do them for me 💗",
  "Hey {nick}, my heart is worried: no {meal} and no {pray} yet. Go, I’ll be waiting 🥹",
  "{nick}… food and prayer, both missing today 🥺 Please, my love. {meal}, then {pray}."];
const NUDGE_TASK=[
  "{nick}, take it easy tonight. The {n} left can wait until tomorrow 💗",
  "Hey {nick}, you’ve done enough today. Leave the {n} for tomorrow, okay? 🤍",
  "{nick}, need my help with anything? You still have {n} left and I’m right here 🫶",
  "No pressure, {nick}. If today was heavy, do what you can and rest. Want me to take something off your plate? 💗"];
const nowH=()=>{ const t=new Date(); return t.getHours()+t.getMinutes()/60; };
const joinAnd=a=>a.length<2?a.join(''):a.slice(0,-1).join(', ')+' and '+a[a.length-1];
function missedFor(uid){
  const d=todayStr(), h=nowH();
  return { meals:MEALS.filter(([id])=>h>=MEAL_DUE[id]&&!has('meal_',id,uid,d)).map(([,l])=>l.toLowerCase()),
           prayers:PRAYERS.filter(([id])=>h>=PRAYER_DUE[id]&&!has('prayer_',id,uid,d)).map(([,l])=>l) };
}
function autoNudge(pid){
  const m=missedFor(pid); const vars={nick:nickOf(pid,nudgeSeed)}; let pool;
  if(m.meals.length&&m.prayers.length){ pool=NUDGE_BOTH; vars.meal=joinAnd(m.meals); vars.pray=joinAnd(m.prayers); }
  else if(m.meals.length){ pool=NUDGE_MEAL; vars.miss=joinAnd(m.meals); }
  else if(m.prayers.length){ pool=NUDGE_PRAY; vars.miss=joinAnd(m.prayers); }
  else { const L=dayLoad(pid,todayStr()); if(nowH()>=18&&L.left>0){ pool=NUDGE_TASK; vars.n=L.left+(L.left>1?' things':' thing'); } else return null; }
  return pool[nudgeSeed%pool.length].replace(/\{(\w+)\}/g,(_,k)=>vars[k]);
}
async function sendNudge(pid,text){
  if(!text.trim()) return;
  await addDoc(collection(cref(),'fun'),{kind:'nudge',from:me.uid,to:pid,text:text.trim(),at:Date.now(),seen:false});
  outbox({kind:'nudge',text:text.trim().slice(0,200)});
  notifyPartner(`${pn()} sent you a nudge 💌`,'Open Road to Ready to read it');
  nudgeCustom=false; nudgeText=''; nudgeSeed++;
  toast('Sent 💌');
}
function nudgeHTML(pid){
  if(!pid) return '';
  const inc=fun.filter(f=>f.kind==='nudge'&&f.to===me.uid&&!f.seen).sort((a,b)=>b.at-a.at).slice(0,3);
  const incoming=inc.map(f=>`<div class="bubble in" style="--c:var(--you)"><small>${esc(nickOf(f.from))} says</small><p>${esc(f.text)}</p>
    <div style="margin-top:8px"><button class="btn ghost small" data-seen="${f.id}">Okay, on it 💗</button></div></div>`).join('');
  const sent=fun.filter(f=>f.kind==='nudge'&&f.from===me.uid).sort((a,b)=>b.at-a.at)[0];
  const sentLine=sent?`<p class="muted" style="margin:10px 0 0;font-size:14px">Your last message: “${esc(sent.text.length>60?sent.text.slice(0,60)+'…':sent.text)}” · ${sent.seen?'seen 💗':'not seen yet'}</p>`:'';
  const auto=autoNudge(pid);
  const bubble = nudgeCustom
    ? `<div class="bubble out" style="--c:var(--me)"><textarea id="nt" placeholder="Write something sweet for ${esc(nickOf(pid))}">${esc(nudgeText)}</textarea></div>`
    : `<div class="bubble out" style="--c:var(--me)"><small>You to ${esc(nickOf(pid))}</small><p>${auto?esc(auto):`${esc(nickOf(pid))} is all caught up for now 🥰 You can still send a little message.`}</p></div>`;
  return `${inc.length?`<div class="card" style="margin-bottom:14px"><h3>From ${esc(nickOf(partnerId()))}</h3>${incoming}</div>`:''}
    <div class="card" style="margin-bottom:14px"><div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><h3 style="margin:0">A little nudge for ${esc(nickOf(pid))}</h3>${taskHeadHTML(pid)}</div>
      ${bubble}
      <div class="row" style="margin-top:12px;justify-content:flex-end">
        ${(!nudgeCustom&&auto)?'<button class="btn ghost small" id="nn">Another one</button>':''}
        <button class="btn ghost small" id="nc">${nudgeCustom?(auto?'Use a suggested message':'Cancel'):'Write my own'}</button>
        ${(nudgeCustom||auto)?'<button class="btn small" id="ns">Send 💌</button>':''}
      </div>${sentLine}</div>`;
}
function bindNudges(){
  const pid=partnerId(); if(!pid) return;
  document.querySelectorAll('[data-seen]').forEach(b=>b.onclick=()=>updateDoc(doc(cref(),'fun',b.dataset.seen),{seen:true}));
  if($('nn')) $('nn').onclick=()=>{ nudgeSeed++; render(); };
  if($('nc')) $('nc').onclick=()=>{ nudgeCustom=!nudgeCustom; render(); if(nudgeCustom) setTimeout(()=>$('nt')&&$('nt').focus(),50); };
  if($('nt')) $('nt').oninput=e=>{ nudgeText=e.target.value; };
  if($('ns')) $('ns').onclick=()=>sendNudge(pid, nudgeCustom ? ($('nt')?$('nt').value:nudgeText) : autoNudge(pid)||'');
}

/* ---------- quran & duas ---------- */
const quranDoc=(uid,d)=>fun.find(f=>f.id===`quran_${d}_${uid}`);
const qTag=q=>q.ayahs?` <span class="tag">${q.ayahs} ayahs</span>`:(q.pages?` <span class="tag">${q.pages} pages</span>`:'');
const quranEntries=q=>q?(Array.isArray(q.entries)&&q.entries.length?q.entries:[{what:q.what||'',ayahs:q.ayahs||0,pages:q.pages||0}]):[];
async function writeQuran(entries){
  const d=todayStr(), id=`quran_${d}_${me.uid}`;
  if(!entries.length){ await deleteDoc(doc(cref(),'fun',id)); return; }
  // what and ayahs stay as combined fields so the charts, streaks and cards keep working
  await setDoc(doc(cref(),'fun',id),{kind:'quran',date:d,uid:me.uid,entries,what:entries.map(e=>e.what).join(', '),ayahs:entries.reduce((a,e)=>a+(e.ayahs||0),0)});
}
async function saveQuran(what,ayahs){
  if(!what.trim()) return;
  const entries=quranEntries(quranDoc(me.uid,todayStr())).map(e=>({...e}));
  entries.push({what:what.trim(),ayahs:Math.max(0,Math.floor(Number(ayahs)||0))});
  await writeQuran(entries);
  toast('Added'); autoTick('quran');
}
async function removeQuranEntry(i){
  const entries=quranEntries(quranDoc(me.uid,todayStr())).map(e=>({...e}));
  entries.splice(i,1); await writeQuran(entries);
}
async function clearQuran(){ await deleteDoc(doc(cref(),'fun',`quran_${todayStr()}_${me.uid}`)); }
function quranStreak(uid){
  const days=lastDays(60).reverse(); let n=0;
  for(let i=0;i<days.length;i++){ if(isSick(uid,days[i])) continue; if(quranDoc(uid,days[i])) n++; else if(i===0) continue; else break; }
  return n;
}
async function addDua(title,text){
  if(!title.trim()&&!text.trim()) return;
  await addDoc(collection(cref(),'fun'),{kind:'dua',title:(title.trim()||'Dua'),text:text.trim(),by:me.uid,at:Date.now()});
  notifyPartner(`${pn()} added a dua 🤲`,'Open Quran & duas');
}
async function deleteDua(id){ if(confirm('Delete this dua?')) await deleteDoc(doc(cref(),'fun',id)); }

function quranCard(uid,color){
  const week=lastDays(7).filter(x=>quranDoc(uid,x)).length;
  const ayahs=lastDays(30).reduce((a,x)=>a+((quranDoc(uid,x)||{}).ayahs||0),0);
  const recent=lastDays(7).reverse().map(x=>{ const q=quranDoc(uid,x);
    return q?`<div class="find" style="border-left:4px solid ${color}"><small class="muted">${x}</small><br>${quranEntries(q).map(e=>esc(e.what)+qTag(e)).join('<br>')}</div>`:''; }).join('');
  return `<div class="card person"><h3><span class="dot" style="background:${color}"></span>${esc(nameOf(uid))}${uid===me.uid?' <span class="tag">you</span>':''}</h3>
    <div class="stats"><div><span class="big" style="color:${color}">${week}/7</span><small>days read this week</small></div>
    <div><span class="big">${quranStreak(uid)}</span><small>day streak</small></div>
    <div><span class="big">${ayahs}</span><small>ayahs, 30 days</small></div></div>
    ${recent||'<p class="muted">Nothing logged in the last 7 days.</p>'}</div>`;
}
function renderQuran(pid){
  const d=todayStr(); const mine=quranDoc(me.uid,d), theirs=pid?quranDoc(pid,d):null;
  const bothToday = pid && mine && theirs;
  const duas=fun.filter(f=>f.kind==='dua');
  $('v-quran').innerHTML=`
    <div class="qhead"><h2>📖 Quran &amp; duas</h2><button class="btn ghost small" id="qclose">Close ✕</button></div>
    <div class="card"><h3>Quran today</h3>
      ${quranRead>=1?`<p style="margin:6px 0 0">You read for <b>${quranRead} min</b> ⏱️ What did you read?</p>`:''}<p class="muted" style="margin:4px 0 0">${bothToday?'You both read today 🤍':(mine||theirs?'One of you has read today. 😢':'Write what you read today, like “Surah Al-Kahf, ayah 1 to 10”.')}</p>
      <div class="row" style="margin-top:12px"><input id="qw" style="flex:1;min-width:200px" placeholder="What did you read?">
        <input id="qp" type="number" min="0" style="width:110px" placeholder="Ayahs" aria-label="Ayahs read">
        <button class="btn" id="qs">${mine?'Add another':'Add'}</button>${mine?'<button class="btn ghost" id="qc">Remove all</button>':''}</div>
      ${quranEntries(mine).map((e,i)=>`<div class="find" style="border-left:4px solid var(--me);display:flex;align-items:center;justify-content:space-between;gap:8px"><span>${esc(e.what)}${qTag(e)}</span><button class="pdel" data-qdel="${i}" aria-label="Remove this entry">✕</button></div>`).join('')}
      ${mine&&quranEntries(mine).length>1?`<p class="muted" style="margin:8px 0 0;font-size:14px">Total today: <b>${mine.ayahs||0} ayahs</b></p>`:''}
      ${pid?`<div class="find" style="border-left:4px solid var(--you)"><b>${esc(nameOf(pid))}</b> ${theirs?`read: ${quranEntries(theirs).map(e=>esc(e.what)+qTag(e)).join(' · ')}`:'<span class="muted">hasn’t logged yet</span>'}</div>`:''}
    </div>
    <div class="grid2" style="margin-top:14px">${quranCard(me.uid,'var(--me)')}${pid?quranCard(pid,'var(--you)'):waitingCardFn()}</div>
    <div class="card" style="margin-top:14px"><h3>Our duas</h3>
      <p class="muted" style="margin:4px 0 0">Save duas you want to make for each other and for your future together.</p>
      <div style="display:grid;gap:8px;margin-top:10px">
        <input id="dt" placeholder="Title, e.g. For our marriage">
        <textarea id="dx" placeholder="Write the dua here"></textarea>
        <div><button class="btn" id="da">Add dua</button></div>
      </div>
      ${duas.map(f=>`<div class="dua"><b>${esc(f.title)}</b>${f.text?`<p>${esc(f.text)}</p>`:''}
        <div class="row" style="justify-content:space-between"><small class="muted">added by ${esc(nameOf(f.by))}</small>
        <button class="btn ghost small" data-dx="${f.id}">Delete</button></div></div>`).join('')||'<p class="muted" style="margin-top:10px">No duas yet. Add your first one above.</p>'}
    </div>`;
  $('qclose').onclick=()=>setQ(false);
  $('qs').onclick=()=>saveQuran($('qw').value,$('qp').value);
  if($('qc')) $('qc').onclick=clearQuran;
  $('v-quran').querySelectorAll('[data-qdel]').forEach(b=>b.onclick=()=>removeQuranEntry(Number(b.dataset.qdel)));
  $('qw').onkeydown=e=>{ if(e.key==='Enter') $('qs').click(); };
  $('da').onclick=async()=>{ await addDua($('dt').value,$('dx').value); };
  $('v-quran').querySelectorAll('[data-dx]').forEach(b=>b.onclick=()=>deleteDua(b.dataset.dx));
}

/* ---------- fun together ---------- */
const COLOURS_OLD=[['Red','#d62839'],['Orange','#f77f00'],['Yellow','#f2b134'],['Green','#2a9d4a'],['Blue','#2563eb'],['Purple','#7a5cff'],
  ['Pink','#e0457b'],['White','#f5f5f5'],['Black','#1a1a1a'],['Brown','#8b5a2b'],['Teal','#1f9d8f'],['Gold','#d4a017']];
/* everyday colours (no teal) */
const COLOURS_COMMON=[['Red','#d62839'],['Orange','#f77f00'],['Yellow','#f2b134'],['Green','#2a9d4a'],['Blue','#2563eb'],['Purple','#7a5cff'],
  ['Pink','#e0457b'],['White','#f5f5f5'],['Black','#1a1a1a'],['Brown','#8b5a2b'],['Gold','#d4a017'],
  ['Burgundy','#800020'],['Navy','#1d2f6f'],['Lavender','#b39ddb'],['Peach','#ffb38a'],['Grey','#8e8e93'],['Cream','#f3e5c0'],['Olive','#708238'],['Coral','#ff6f61']];
const COLOUR_TEAL=['Teal','#1f9d8f'];
const COLOUR_RAINBOW=['Rainbow','linear-gradient(135deg,#d62839,#f77f00,#f2b134,#2a9d4a,#2563eb,#7a5cff)'];  /* the 15th of every month: any colour counts */
const TEAL_EVERY=45;                 /* teal only shows up about once every 6 to 7 weeks */
const COLOUR_NEW_FROM='2026-12-21';  /* days before this keep their old colour so history doesn't change */
const COLOURS=COLOURS_COMMON.concat([COLOUR_TEAL,['Rainbow','#e0457b']]);
const IDEAS=['Watch a movie together on a call','Cook the same recipe and compare','Send a voice note story of your day',
  'Play an online game together','Write each other a letter','Make a shared playlist','Quiz each other: 20 questions',
  'Look at the moon at the same time','Virtual walk on a video call'];
function colourForDate(ds){
  const [y,m,dd]=ds.split('-').map(Number);
  const n=Math.floor(Date.UTC(y,m-1,dd)/86400000);
  if(ds<COLOUR_NEW_FROM) return COLOURS_OLD[n%COLOURS_OLD.length];
  if(ds.slice(8)==='15') return COLOUR_RAINBOW;
  if(n%TEAL_EVERY===0) return COLOUR_TEAL;
  return COLOURS_COMMON[n%COLOURS_COMMON.length];
}
function colourOfDay(){ return colourForDate(todayStr()); }
const colourDoc=(uid,d)=>fun.find(f=>f.kind==='colour'&&f.uid===uid&&f.date===d);
const findsOn=d=>fun.filter(f=>f.kind==='colour'&&f.date===d).sort((x,y)=>(x.at||0)-(y.at||0));
const findsOf=(uid,d)=>findsOn(d).filter(f=>f.uid===uid);
let pendingPhoto=null, findDraft='', histDays=7;
const photoCache={}, photoLoading=new Set();
const randId=()=>Math.random().toString(36).slice(2,10)+Date.now().toString(36);

function shrinkImage(file,max=800,q=0.6){
  return new Promise((res,rej)=>{
    const url=URL.createObjectURL(file), img=new Image();
    img.onload=()=>{
      const k=Math.min(1,max/Math.max(img.width,img.height));
      const w=Math.round(img.width*k), h=Math.round(img.height*k);
      const c=document.createElement('canvas'); c.width=w; c.height=h;
      c.getContext('2d').drawImage(img,0,0,w,h);
      URL.revokeObjectURL(url);
      let out=c.toDataURL('image/jpeg',q);
      if(out.length>900000) out=c.toDataURL('image/jpeg',0.4);
      res(out);
    };
    img.onerror=()=>{ URL.revokeObjectURL(url); rej(new Error('bad image')); };
    img.src=url;
  });
}
async function loadPhotos(){
  document.querySelectorAll('img[data-ph]').forEach(async img=>{
    const id=img.dataset.ph;
    if(photoCache[id]){ if(!img.getAttribute('src')) img.src=photoCache[id]; return; }
    if(photoLoading.has(id)) return;
    photoLoading.add(id);
    try{
      const snap=await getDoc(doc(cref(),'photos',id));
      if(snap.exists()){ photoCache[id]=snap.data().data;
        document.querySelectorAll('img[data-ph="'+id+'"]').forEach(i=>i.src=photoCache[id]); }
    }catch(e){}
    photoLoading.delete(id);
  });
}
async function addFind(name,note){
  note=(note||'').trim();
  if(!note && !pendingPhoto){ toast('Write what you found or add a photo'); return; }
  const d=todayStr(), pid=partnerId();
  const mineCount=findsOf(me.uid,d).length;
  if(mineCount>=10){ toast('That’s 10 for today. Enough! 😄'); return; }
  const bonus=mineCount===0 && pid && findsOf(pid,d).length>0;
  let photoId=null;
  if(pendingPhoto){
    photoId=randId();
    try{ await setDoc(doc(cref(),'photos',photoId),{data:pendingPhoto,uid:me.uid,at:Date.now()}); photoCache[photoId]=pendingPhoto; }
    catch(e){ toast('Could not save the photo. Check your Firestore rules.'); return; }
  }
  await addDoc(collection(cref(),'fun'),{kind:'colour',date:d,uid:me.uid,colour:name,note,photoId,at:Date.now()});
  outbox({kind:'colour',colour:String(name).slice(0,40),note:String(note||'').slice(0,120)});
  pendingPhoto=null; findDraft='';
  if(document.activeElement&&document.activeElement.blur) document.activeElement.blur();
  const gain=(mineCount<3?1:0)+(bonus?2:0);
  toast(bonus?'+3 points for the team! You both found one 🎉':(gain?'+1 point 💗':'Added'));
  render();
}
async function deleteFind(id){
  const f=fun.find(x=>x.id===id); if(!f||!confirm('Delete this find?')) return;
  await deleteDoc(doc(cref(),'fun',id));
  if(f.photoId){ try{ await deleteDoc(doc(cref(),'photos',f.photoId)); }catch(e){} }
}
function colourCounts(uid){
  const m=new Map();
  for(const f of fun) if(f.kind==='colour'&&f.uid===uid) m.set(f.date,(m.get(f.date)||0)+1);
  return m;
}
const colourDays=uid=>new Set(colourCounts(uid).keys());
function colourStats(pid){
  const mM=colourCounts(me.uid), tM=pid?colourCounts(pid):new Map();
  const mineS=new Set(mM.keys()), theirS=new Set(tM.keys());
  const all=[...new Set([...mineS,...theirS])];
  let points=0;
  for(const d of all){ points+=Math.min(3,mM.get(d)||0)+Math.min(3,tM.get(d)||0); if(mineS.has(d)&&theirS.has(d)) points+=2; }
  const days=lastDays(365);
  let best=0, run=0;
  for(const d of days){ if(mineS.has(d)&&theirS.has(d)){ run++; if(run>best) best=run; } else run=0; }
  const cur=set=>{ let n=0; const r=[...days].reverse(); for(let i=0;i<r.length;i++){ if(set.has(r[i])) n++; else if(i===0) continue; else break; } return n; };
  const bothSet=new Set([...mineS].filter(d=>theirS.has(d)));
  return {points,best,together:pid?cur(bothSet):0,mine:cur(mineS),theirs:pid?cur(theirS):0};
}
function findHTML(f){
  const col=f.uid===me.uid?'var(--me)':'var(--you)';
  return `<div class="find" style="border-left:4px solid ${col}"><b>${esc(nameOf(f.uid))}</b> found: ${esc(f.note||'a photo')}
    ${f.photoId?`<div><img class="fimg" data-ph="${f.photoId}" ${photoCache[f.photoId]?`src="${photoCache[f.photoId]}"`:''} alt="Photo of what ${esc(nameOf(f.uid))} found"></div>`:''}
    ${f.uid===me.uid?`<div style="margin-top:6px"><button class="btn ghost small" data-fdel="${f.id}">Delete</button></div>`:''}</div>`;
}
const huntWord=c=>c==='Rainbow'?'colourful':c.toLowerCase();
function colourTodayHTML(pid,cname,chex){
  const d=todayStr(), mine=findsOf(me.uid,d), theirs=pid?findsOf(pid,d):[];
  const all=[...mine,...theirs].sort((x,y)=>(x.at||0)-(y.at||0));
  return `<div class="card">
    <div class="row" style="gap:16px"><span class="swatch" style="background:${chex}"></span>
      <div><h3>Colour hunt: ${cname}</h3>
      <p class="muted" style="margin:4px 0 0">${cname==='Rainbow'?'🌈 Rainbow day! Any colour counts today. Find the most colourful things near you.':'Find things that are '+cname.toLowerCase()+' near you today.'} Add as many as you like, with a photo if you want.</p></div></div>
    <div class="row" style="margin-top:12px"><input id="cf" style="flex:1;min-width:200px" placeholder="e.g. a ${huntWord(cname)} door on my street" value="${esc(findDraft)}">
      <label class="btn ghost" style="cursor:pointer">📷 ${pendingPhoto?'Change photo':'Add photo'}<input id="cp" type="file" accept="image/*" class="hidden"></label>
      <button class="btn" id="cs">Add</button></div>
    ${pendingPhoto?`<div><img class="fimg" src="${pendingPhoto}" alt="Photo to add"><button class="btn ghost small" id="cpx" style="margin-top:6px">Remove photo</button></div>`:''}
    <p class="muted" style="margin:14px 0 0">Today: ${esc(nameOf(me.uid))} ${mine.length}${pid?`, ${esc(nameOf(pid))} ${theirs.length}`:''}</p>
    ${all.map(findHTML).join('')||`<div class="find muted">Nothing found yet today</div>`}
  </div>`;
}
function colourHistoryHTML(pid){
  const today=todayStr();
  const dates=[...new Set(fun.filter(f=>f.kind==='colour'&&f.date!==today).map(f=>f.date))].sort().reverse();
  const label=ds=>{ const [y,m,dd]=ds.split('-').map(Number); return new Date(y,m-1,dd).toLocaleDateString(undefined,{weekday:'short',day:'numeric',month:'short'}); };
  const days=dates.slice(0,histDays).map(ds=>{ const [cn,hex]=colourForDate(ds);
    return `<div style="margin-top:14px"><div class="row" style="gap:8px"><span class="dot" style="background:${hex}"></span><b>${label(ds)}</b><span class="muted">· ${cn}</span></div>
      ${findsOn(ds).map(findHTML).join('')}</div>`; }).join('');
  return `<div class="card" style="margin-top:14px"><h3>Past colour hunts</h3>
    ${days||'<p class="muted" style="margin:6px 0 0">Earlier days will show up here.</p>'}
    ${dates.length>histDays?'<div style="margin-top:14px"><button class="btn ghost small" id="hmore">Show older days</button></div>':''}</div>`;
}
/* ---------- colour collage ---------- */
let collageColour=null;
function collageColours(){
  const m=new Map();
  for(const f of fun) if(f.kind==='colour'&&f.photoId&&f.colour) m.set(f.colour,(m.get(f.colour)||0)+1);
  return m;
}
function colourCollageHTML(){
  const m=collageColours(), names=COLOURS.map(c=>c[0]).filter(n=>m.has(n));
  if(!names.length) return `<div class="card" style="margin-top:14px"><h3>Colour collage</h3><p class="muted" style="margin:6px 0 0">Add photos to your finds and you can download a collage for each colour.</p></div>`;
  if(!names.includes(collageColour)) collageColour=names.includes(colourOfDay()[0])?colourOfDay()[0]:names[0];
  return `<div class="card" style="margin-top:14px"><h3>Colour collage</h3>
    <p class="muted" style="margin:4px 0 0">Pick a colour and get one picture with all the photos you both found for it.</p>
    <div class="row" style="margin-top:10px"><select id="colsel" style="width:auto;flex:1;min-width:180px" aria-label="Colour">${names.map(n=>`<option value="${n}" ${n===collageColour?'selected':''}>${n} (${m.get(n)} photo${m.get(n)>1?'s':''})</option>`).join('')}</select>
      <button class="btn" id="colgo">Make collage</button></div></div>`;
}
const loadImg=src=>new Promise((res,rej)=>{ const i=new Image(); i.onload=()=>res(i); i.onerror=rej; i.src=src; });
async function photoData(id){
  if(photoCache[id]) return photoCache[id];
  const snap=await getDoc(doc(cref(),'photos',id));
  if(!snap.exists()) throw new Error('missing');
  photoCache[id]=snap.data().data; return photoCache[id];
}
async function makeCollage(name){
  let list=fun.filter(f=>f.kind==='colour'&&f.photoId&&f.colour===name).sort((a,b)=>(a.at||0)-(b.at||0));
  if(!list.length){ toast('No photos for that colour yet'); return; }
  const MAXP=30, trimmed=list.length>MAXP; if(trimmed) list=list.slice(-MAXP);
  toast('Making your collage…');
  const items=[];
  for(const f of list){ try{ items.push({f,img:await loadImg(await photoData(f.photoId))}); }catch(e){} }
  if(!items.length){ toast('Could not load the photos'); return; }
  const hex=(COLOURS.find(c=>c[0]===name)||['','#e0457b'])[1];
  const n=items.length, cols=n===1?1:(n<=4?2:3), cell=440, gap=16, cap=56, head=150;
  const rows=Math.ceil(n/cols), W=cols*cell+(cols+1)*gap, H=head+rows*(cell+cap)+(rows+1)*gap;
  const c=document.createElement('canvas'); c.width=W; c.height=H;
  const g=c.getContext('2d');
  g.fillStyle='#ffffff'; g.fillRect(0,0,W,H);
  g.fillStyle=hex; g.fillRect(0,0,W,head);
  const lum=(parseInt(hex.slice(1,3),16)*299+parseInt(hex.slice(3,5),16)*587+parseInt(hex.slice(5,7),16)*114)/1000;
  g.fillStyle=lum>150?'#24203b':'#ffffff';
  g.textAlign='left'; g.textBaseline='alphabetic';
  g.font='700 54px "Bricolage Grotesque","DM Sans",sans-serif';
  g.fillText('Our '+name.toLowerCase()+' finds',gap+8,76);
  g.font='500 28px "DM Sans",sans-serif';
  const pid=partnerId();
  g.fillText(nameOf(me.uid)+(pid?' & '+nameOf(pid):'')+' · '+n+' photo'+(n>1?'s':''),gap+8,120);
  items.forEach(({f,img},i)=>{
    const col=i%cols, row=Math.floor(i/cols);
    const x=gap+col*(cell+gap), y=head+gap+row*(cell+cap+gap);
    const k=Math.max(cell/img.width,cell/img.height), sw=cell/k, sh=cell/k;
    g.drawImage(img,(img.width-sw)/2,(img.height-sh)/2,sw,sh,x,y,cell,cell);
    g.fillStyle=f.uid===me.uid?(accOf(me.uid)||'#e0457b'):(accOf(f.uid)||'#1f9d8f'); g.fillRect(x,y+cell,cell,6);
    g.fillStyle='#24203b'; g.font='500 24px "DM Sans",sans-serif';
    let t=(nameOf(f.uid)+(f.note?': '+f.note:'')).trim();
    if(g.measureText(t).width>cell-8){ while(t.length>1&&g.measureText(t+'…').width>cell-8) t=t.slice(0,-1); t+='…'; }
    g.fillText(t,x+4,y+cell+38);
  });
  c.toBlob(b=>{ if(!b){ toast('Could not make the collage'); return; } showCollage(b,name,trimmed); },'image/jpeg',0.88);
}
function showCollage(blob,name,trimmed){
  const url=URL.createObjectURL(blob), fname='colour-hunt-'+name.toLowerCase()+'.jpg';
  const file=new File([blob],fname,{type:'image/jpeg'});
  const canShare=!!(navigator.canShare&&navigator.canShare({files:[file]}));
  const m=document.createElement('div'); m.className='modal';
  m.innerHTML=`<div class="card"><h3>Our ${esc(name.toLowerCase())} collage</h3>
    <img src="${url}" alt="Collage of your ${esc(name.toLowerCase())} finds" style="width:100%;border-radius:12px;margin-top:10px">
    ${trimmed?'<p class="muted" style="font-size:14px;margin:8px 0 0">This shows your latest 30 photos.</p>':''}
    <p class="muted" style="font-size:14px;margin:8px 0 0">If the download doesn’t start, press and hold the picture to save it.</p>
    <div class="row" style="justify-content:flex-end;margin-top:12px">
      ${canShare?'<button class="btn ghost small" id="cshare">Share</button>':''}
      <a class="btn small" href="${url}" download="${esc(fname)}" style="text-decoration:none">Download</a>
      <button class="btn ghost small" id="cclose">Close</button></div></div>`;
  document.body.appendChild(m);
  const close=()=>{ m.remove(); URL.revokeObjectURL(url); };
  m.querySelector('#cclose').onclick=close;
  m.onclick=e=>{ if(e.target===m) close(); };
  const sh=m.querySelector('#cshare');
  if(sh) sh.onclick=()=>navigator.share({files:[file],title:'Our '+name.toLowerCase()+' finds'}).catch(()=>{});
}
function bindColour(cname){
  if(!$('cs')) return;
  $('cs').onclick=()=>addFind(cname,$('cf').value);
  $('cf').oninput=e=>{ findDraft=e.target.value; };
  $('cf').onkeydown=e=>{ if(e.key==='Enter') $('cs').click(); };
  $('cp').onchange=async e=>{
    const f=e.target.files&&e.target.files[0]; if(!f) return;
    try{ pendingPhoto=await shrinkImage(f); }catch(err){ toast('Could not read that photo'); return; }
    findDraft=$('cf').value;
    if(document.activeElement&&document.activeElement.blur) document.activeElement.blur();
    render();
  };
  if($('cpx')) $('cpx').onclick=()=>{ pendingPhoto=null; render(); };
  $('v-study').querySelectorAll('[data-fdel]').forEach(b=>b.onclick=()=>deleteFind(b.dataset.fdel));
  if($('colgo')){ $('colsel').onchange=e=>{ collageColour=e.target.value; }; $('colgo').onclick=()=>makeCollage($('colsel').value); }
  if($('hmore')) $('hmore').onclick=()=>{ histDays+=14; render(); };
}
const COLOUR_LEVELS=[[0,'Just starting'],[10,'Colour spotters'],[30,'Sharp eyes'],[60,'Colour masters'],[100,'Rainbow legends']];
function colourLevel(p){
  let cur=COLOUR_LEVELS[0];
  for(const l of COLOUR_LEVELS) if(p>=l[0]) cur=l;
  return {cur,next:COLOUR_LEVELS.find(l=>l[0]>p)||null};
}
function colourStatsHTML(pid){
  const s=colourStats(pid), {cur,next}=colourLevel(s.points);
  const mineS=colourDays(me.uid), theirS=pid?colourDays(pid):new Set();
  const strip=lastDays(7).map(d=>{ const a=mineS.has(d), b=theirS.has(d);
    const st=(a&&b)?'background:var(--gold);border-color:transparent':((a||b)?'background:var(--line);border-color:transparent':'');
    return `<i title="${d}: ${a&&b?'you both found one':(a||b?'only one of you':'none')}" style="${st}"></i>`; }).join('');
  const prog=next?Math.round((s.points-cur[0])/(next[0]-cur[0])*100):100;
  return `<div class="card" style="margin-top:14px"><h3>Colour points</h3>
    <div class="stats"><div><span class="big" style="color:var(--gold)">${s.points}</span><small>team points</small></div>
      <div><span class="big">${s.together}</span><small>day streak together</small></div>
      <div><span class="big">${s.best}</span><small>best streak</small></div></div>
    <p style="margin:0"><b>${esc(cur[1])}</b>${next?` <span class="muted">· ${next[0]-s.points} points to ${esc(next[1])}</span>`:' <span class="muted">· top level reached 🌈</span>'}</p>
    <div class="gbar" role="progressbar" aria-valuenow="${prog}" aria-valuemin="0" aria-valuemax="100"><i style="width:${prog}%"></i></div>
    ${pid?`<p class="muted" style="margin:12px 0 0;font-size:14px">Streaks: ${esc(nameOf(me.uid))} ${s.mine} days, ${esc(nameOf(pid))} ${s.theirs} days</p>`:''}
    <p class="muted" style="margin:12px 0 0;font-size:14px">Last 7 days · gold means you both found one</p>
    <div class="heat" style="grid-template-columns:repeat(7,1fr)">${strip}</div>
    <p class="muted" style="margin:10px 0 0;font-size:14px">1 point for each find (up to 3 a day each), plus 2 bonus points on days you both find at least one. The streak counts days in a row when you both did.</p></div>`;
}
/* ===== BACKUP: my data as a file (download / share) and restore ===== */
const BK_COLS=['habits','goals','fun','logs','study','photos'];
const bkMine=(d,uid)=>{ const a=[d.by,d.uid,d.from].filter(x=>x!==undefined&&x!==null); return !a.length||a.includes(uid)||d.to===uid; };
const bkAge=()=>{ const t=+localStorage.getItem('rr_bk')||0; return t?Math.floor((Date.now()-t)/864e5):-1; };
function bkLabel(){ const b=$('bkup'); if(!b) return; const n=bkAge(); b.textContent='💾 Back up my data'+(n<0?'':n===0?' · done today':` · ${n}d ago`); }
let bkNudged=false;
function bkNudge(){ if(bkNudged) return; bkNudged=true; bkLabel(); const n=bkAge();
  if(n>=14) toast(`It’s been ${n} days since your last backup. Open ☰ and tap Back up my data.`);
  else if(n<0&&!localStorage.getItem('rr_bk_tip')){ localStorage.setItem('rr_bk_tip','1'); toast('Tip: ☰ → Back up my data saves a copy on your phone 💾'); } }
async function doBackup(){ if(!me||!profile||!profile.coupleId){ toast('Sign in first'); return; } toast('Collecting your data…');
  try{ const out={app:'road-to-ready',v:1,at:new Date().toISOString(),uid:me.uid,cid:profile.coupleId,name:profile.name||'',cols:{},local:{}}; let n=0;
    for(const c of BK_COLS){ const sn=await getDocs(collection(cref(),c)); out.cols[c]=sn.docs.map(x=>({id:x.id,...x.data()})).filter(x=>bkMine(x,me.uid)).map(({id,...r})=>({id,d:r})); n+=out.cols[c].length; }
    for(let i=0;i<localStorage.length;i++){ const k=localStorage.key(i); if(/^(m_|rr_|sr_)/.test(k)&&k!=='rr_bk'&&k!=='rr_bk_tip'){ const v=localStorage.getItem(k); if(v&&v.length<2e5) out.local[k]=v; } }
    const txt=JSON.stringify(out,(k,v)=>v&&typeof v==='object'&&typeof v.toMillis==='function'?v.toMillis():v), name=`road-to-ready-backup-${todayStr()}.json`, file=new File([txt],name,{type:'application/json'});
    let done=false;
    if(navigator.canShare&&navigator.canShare({files:[file]})){ try{ await navigator.share({files:[file],title:'Road to Ready backup'}); done=true; }catch(e){ if(e&&e.name==='AbortError') return; } }
    if(!done){ const a=document.createElement('a'); a.href=URL.createObjectURL(file); a.download=name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(a.href),4000); }
    localStorage.setItem('rr_bk',String(Date.now())); bkLabel(); toast(`Backed up ${n} items 💾`);
  }catch(e){ toast('Backup failed. Check your connection and try again.'); } }
function doRestore(file){ const r=new FileReader(); r.onload=async()=>{ let b; try{ b=JSON.parse(r.result); }catch(e){ toast('That file isn’t a valid backup'); return; }
    if(!b||b.app!=='road-to-ready'||!b.cols){ toast('That file isn’t a Road to Ready backup'); return; }
    if(!me||!profile||b.uid!==me.uid||b.cid!==profile.coupleId){ toast('This backup belongs to a different account'); return; }
    const n=BK_COLS.reduce((a,c)=>a+(b.cols[c]||[]).length,0), when=b.at?new Date(b.at).toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric'}):'earlier';
    if(!confirm(`Restore ${n} items from your ${when} backup?\n\nThose items go back to how they were then. Anything you added after that backup is kept.`)) return;
    toast('Restoring…');
    try{ for(const c of BK_COLS){ const L=b.cols[c]||[]; for(let i=0;i<L.length;i+=20) await Promise.all(L.slice(i,i+20).map(x=>setDoc(doc(cref(),c,x.id),x.d))); }
      Object.entries(b.local||{}).forEach(([k,v])=>{ try{ localStorage.setItem(k,v); }catch(e){} });
      toast('Restored ✓ Reloading…'); setTimeout(()=>location.reload(),1200);
    }catch(e){ toast('Restore stopped partway. Your backup file is safe, so try again.'); } };
  r.readAsText(file); }
/* ===== BACKUP: end ===== */
/* ===== PLANNER: start ===== */
/* Personal day/week checklist + errands. Stored in the 'fun' collection as kind:'task' (date=null means errand). */
let planWk=0, planSig='', planTab='plan', calOff=0, calOpen={college:false,home:false,care:false,grow:false}, calSel='', PD={dt:'',dc:'',dd:'',ct:''};
const pdate=(d,n)=>{ const x=new Date(d+'T12:00'); x.setDate(x.getDate()+n); return fmt(x); };
const pDay=d=>new Date(d+'T12:00').toLocaleDateString(undefined,{weekday:'long',day:'numeric',month:'short'});
const pShort=d=>new Date(d+'T12:00').toLocaleDateString(undefined,{day:'numeric',month:'short'});
let chOpen='', chAll={home:false,care:false,grow:false};
const myTasks=()=>fun.filter(f=>f.kind==='task'&&f.by===me.uid).sort((a,b)=>(a.at||0)-(b.at||0));
const pRef=id=>doc(cref(),'fun',id);
const MIN_OPTS=[[0,'⏱ time'],[5,'5m'],[10,'10m'],[15,'15m'],[20,'20m'],[30,'30m'],[45,'45m'],[60,'1h'],[90,'1h 30m'],[120,'2h'],[180,'3h']];
const minSel=(cls,extra='')=>`<select class="${cls}" ${extra} aria-label="How long will it take?" style="max-width:92px">${MIN_OPTS.map(([v,l])=>`<option value="${v}">${l}</option>`).join('')}</select>`;
const fmtMins=m=>{ m=Math.round(m); return m<60?m+'m':(Math.floor(m/60)+'h'+(m%60?' '+(m%60)+'m':'')); };
const parseMins=t=>{ const r=/\s*[(\[]?\b(\d{1,3})\s*(m|min|mins|minutes?|h|hr|hrs|hours?)\b[)\]]?\s*$/i.exec(t); if(!r) return null; const n=Number(r[1])*(/^h/i.test(r[2])?60:1); return n>0&&n<=720?{n,text:t.slice(0,r.index).trim()}:null; };
const dayMins=ds=>{ let m=0,u=0; myTasks().filter(f=>f.date===ds&&!f.done).forEach(f=>{ if(f.mins) m+=f.mins; else u++; }); myDocs('class').filter(f=>f.date===ds&&!f.done).forEach(f=>{ m+=Number(f.mins)||0; }); choresOn(null,ds).filter(f=>!choreDone(f,ds)).forEach(f=>{ if(f.mins) m+=f.mins; else u++; }); return {m,u}; };
const awakeMins=()=>{ const d=lastDays(14).map(x=>sleepDoc(me.uid,x)).filter(Boolean); const sl=d.length>=3?d.reduce((a,x)=>a+x.hours,0)/d.length:8; return Math.max(12,Math.min(18,24-sl))*60; };
function loadLine(ds){ const {m,u}=dayMins(ds); if(!m) return ''; const r=m/awakeMins(), msg=r>0.75?'That’s a packed day. Maybe move something to another day.':r>0.5?'A busy day, but doable.':'Looks doable.', col=r>0.75?'#e5484d':r>0.5?'#c98f00':'#1f9d8f';
  return `<p style="margin:6px 0 0;font-size:14px;color:${col}">⏱ About ${fmtMins(m)} planned${u?` (${u} without a time)`:''} · ${msg}</p>`; }
async function addTask(text,date,mins){
  text=(text||'').trim(); if(!text) return;
  if(!mins){ const p=parseMins(text); if(p&&p.text){ text=p.text; mins=p.n; } }
  mins=Number(mins)>0?Number(mins):0;
  try{ await addDoc(collection(cref(),'fun'),{kind:'task',by:me.uid,text:text.slice(0,200),date:(date&&date!=='undefined')?date:null,done:false,at:Date.now(),...(mins?{mins}:{})});
    if(mins&&date&&date!=='undefined'){ const tot=dayMins(date).m+mins; if(tot/awakeMins()>0.75) toast('That makes a packed day (about '+fmtMins(tot)+'). Maybe move something.'); } }
  catch(e){ console.error(e); toast('Couldn’t add that. Check your connection and try again.'); }
}
const myDocs=k=>fun.filter(f=>f.kind===k&&f.by===me.uid);
const byDate=(a,b)=>a.date<b.date?-1:a.date>b.date?1:0;
const dueDiff=d=>Math.round((new Date(d+'T12:00')-new Date(todayStr()+'T12:00'))/864e5);
const dueLabel=d=>{ const n=dueDiff(d); return (n===0?'Due today':n===1?'Due tomorrow':n>1?`Due in ${n} days`:`${-n} day${n<-1?'s':''} overdue`)+' · '+pShort(d); };
const DN=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
const planWeek=()=>{ const n=new Date(); n.setDate(n.getDate()-((n.getDay()+6)%7)+planWk*7); return [0,1,2,3,4,5,6].map(i=>pdate(fmt(n),i)); };
const choresOn=(area,ds)=>myDocs('chore').filter(f=>(!area||f.area===area)&&(f.sched||[]).includes(ds)).sort((a,b)=>(a.at||0)-(b.at||0));
const choreDone=(f,ds)=>(f.ld||[]).includes(ds);
const AREA={home:['🏠','Home maintenance'],care:['🧴','Self-care'],grow:['🌱','Self-improvement']};
const chRow=(f,ds)=>{ const d=choreDone(f,ds); return `<div class="ptask${d?' done':''}"><button class="pchk" data-ctog="${f.id}|${ds}" aria-label="${d?'Mark as not done':'Mark as done'}">${d?'☑':'☐'}</button><span class="ptxt">${(AREA[f.area]||AREA.home)[0]} ${esc(f.title)}${f.mins?` <small class="muted">· ${fmtMins(f.mins)}</small>`:''}</span><button class="pdel" data-cun="${f.id}|${ds}" aria-label="Take off this day" title="Take off this day">✕</button></div>`; };
function pickHTML(ds,area){
  const C=myDocs('chore').filter(f=>(!area||f.area===area)&&!(f.sched||[]).includes(ds)).sort((a,b)=>(a.at||0)-(b.at||0)); if(!C.length) return '';
  const g=(a,n)=>{ const X=C.filter(f=>f.area===a); return X.length?`<optgroup label="${n}">${X.map(f=>`<option value="${f.id}">${esc(f.title)}</option>`).join('')}</optgroup>`:''; };
  return `<select class="cpick" data-cpick="${ds}" aria-label="Add a task to this day"><option value="">＋ ${area?AREA[area][1]:'Home / self-care / growth'} task for this day…</option>${area?C.map(f=>`<option value="${f.id}">${esc(f.title)}</option>`).join(''):g('home','🏠 Home')+g('care','🧴 Self-care')+g('grow','🌱 Self-improvement')}</select>`;
}
async function schedChore(id,ds,on){ const f=fun.find(x=>x.id===id); if(!f) return; const keep=pdate(todayStr(),-90), S=new Set(f.sched||[]), L=new Set(f.ld||[]);
  if(on) S.add(ds); else { S.delete(ds); L.delete(ds); }
  await updateDoc(pRef(id),{sched:[...S].filter(d=>d>=keep).sort(),ld:[...L].filter(d=>d>=keep).sort()}); }
const PRE={home:['Do the laundry','Clean the bathroom','Change bedsheets','Take out the bins','Vacuum & mop','Water the plants','Clean the kitchen','Clean the fish tank','Gardening'],
  care:['Face mask','Hair mask','Hair oiling','Exfoliate','Trim nails','Long bath or shower'],
  grow:['🧠 Read 10 pages','🧠 Journal','🧠 Meditate','🧠 Learn something new','🧠 Practise a skill','💪 Walk 20 min','💪 Stretch','💪 Workout','💪 Yoga']};

/* ---- classes (students), weekly study goals, daily minimum ---- */
let PK={s:'',j:'',d:'',m:'',l:'60',r:'1',as:'',ag:'',at:'',rt:'',rn:'3',qa:'care',qd:'0',qt:'',qm:'0'};
const kin=(k,ph,x='')=>`<input id="k-${k}" data-pin="1" data-kin="${k}" value="${esc(PK[k])}" placeholder="${ph}" aria-label="${ph}" ${x}>`;
const classRow=(f,del)=>`<div class="ptask${f.done?' done':''}"><button class="pchk" data-ktog="${f.id}" aria-label="${f.done?'Mark as not taken':'Mark as taken'}">${f.done?'☑':'☐'}</button><span class="ptxt">🧑‍🏫 <b>${esc(f.time||'')}</b>${f.mins?` <span class="muted">(${f.mins} min)</span>`:''} ${esc(f.student||'')}${f.title?' · '+esc(f.title):''}</span>${del?`<button class="pdel" data-kdel="${f.id}" aria-label="Delete class">✕</button>`:''}</div>`;
const topicRow=([g,t,i])=>`<div class="ptask${t.done?' done':''}"><button class="pchk" data-atog="${g.id}|${i}" aria-label="${t.done?'Mark as not done':'Mark as done'}">${t.done?'☑':'☐'}</button><span class="ptxt">📚 ${esc(g.subject)}: ${esc(t.t)}</span></div>`;
const xOn=ds=>{ const K=myDocs('class').filter(f=>f.date===ds).sort((a,b)=>(a.time||'').localeCompare(b.time||'')), T=[];
  myDocs('acad').forEach(g=>(g.topics||[]).forEach((t,i)=>{ if(t.d===ds) T.push([g,t,i]); }));
  return {n:K.length+T.length, dn:K.filter(f=>f.done).length+T.filter(x=>x[1].done).length, html:K.map(f=>classRow(f)).join('')+T.map(topicRow).join('')}; };
async function addClass(){ const {s:st,j,d,m,l,r}=PK; if(!d||!m||!(st.trim()||j.trim())){ toast('Add a date, a time and who / what'); return; }
  const n=Math.max(1,Math.min(26,+r||1)), rows=[];
  for(let i=0;i<n;i++){ const date=pdate(d,7*i); if(myDocs('class').some(f=>f.date===date&&f.time===m&&(f.student||'')===st.trim().slice(0,60)&&(f.title||'')===j.trim().slice(0,60))) continue; rows.push({kind:'class',by:me.uid,student:st.trim().slice(0,60),title:j.trim().slice(0,60),date,time:m,mins:+l||60,done:false,at:Date.now()+i}); }
  PK.s=PK.j=PK.d=PK.m=''; PK.r='1'; planSig=''; renderPlan();
  if(!rows.length){ toast('That class is already added'); return; }
  toast(rows.length>1?rows.length+' classes added ✓':'Class added ✓');
  try{ await Promise.all(rows.map(x=>addDoc(collection(cref(),'fun'),x))); }catch(e){ console.error(e); toast('Couldn’t save the class. Check your connection and add it again.'); } }
async function addStudyGoal(){ const subj=PK.as.trim(), tp=PK.at.split('\n').map(x=>x.trim()).filter(Boolean).slice(0,30); if(!subj||!tp.length){ toast('Add a subject and at least one topic'); return; }
  const W=planWeek(), t0=todayStr(); let days=W.slice(0,6).filter(d=>d>=t0); if(!days.length) days=W.slice(0,6);
  const topics=tp.map((t,i)=>({t:t.slice(0,100),d:days[Math.floor(i*days.length/tp.length)],done:false}));
  const goal=PK.ag.trim().slice(0,120); PK.as=PK.ag=PK.at=''; planSig=''; renderPlan(); toast('Weekly goal added ✓');
  try{ await addDoc(collection(cref(),'fun'),{kind:'acad',by:me.uid,subject:subj.slice(0,60),goal,wk:W[0],topics,at:Date.now()}); }catch(e){ console.error(e); toast('Couldn’t save the goal. Check your connection and try again.'); } }
function classHTML(){ const t0=todayStr(), K=myDocs('class').filter(f=>f.date>=pdate(t0,-7)).sort((a,b)=>(a.date+a.time)<(b.date+b.time)?-1:1), by={};
  K.forEach(f=>(by[f.date]=by[f.date]||[]).push(f));
  return `<section class="card" style="margin-bottom:14px"><h2>🧑‍🏫 Schedule a class</h2><div style="display:grid;gap:6px;margin-top:6px">${kin('s','Student or batch name','maxlength="60"')}${kin('j','Subject / topic (optional)','maxlength="60"')}<input id="k-d" type="date" data-pin="1" data-kin="d" value="${esc(PK.d)}" aria-label="Class date"><div class="row" style="gap:6px;flex-wrap:nowrap"><input id="k-m" type="time" data-pin="1" data-kin="m" value="${esc(PK.m)}" aria-label="Start time" style="flex:1;min-width:0"><select data-kin="l" aria-label="Length" style="flex:1">${[30,45,60,90,120].map(n=>`<option value="${n}"${+PK.l===n?' selected':''}>${n} min</option>`).join('')}</select></div><select data-kin="r" aria-label="Repeat">${[[1,'Just once'],[4,'Every week · 4 weeks'],[8,'Every week · 8 weeks'],[12,'Every week · 12 weeks']].map(([n,l])=>`<option value="${n}"${+PK.r===n?' selected':''}>${l}</option>`).join('')}</select><button class="btn small" data-kadd>Add class</button></div></section>`+
  `<section class="card" style="margin-bottom:14px"><h2>Classes</h2>${K.length?Object.keys(by).map(d=>`<h3 class="muted" style="margin:12px 0 2px;font-size:14px">${pDay(d)}${d===t0?' · today':''}</h3>${by[d].map(f=>classRow(f,1)).join('')}`).join(''):'<p class="muted">No classes yet. They also show in your Today list and weekly plan.</p>'}</section>`; }
function acadHTML(){ return examHTML()+acadMain(); }
function acadMain(){ const W=planWeek(), G=myDocs('acad').filter(g=>g.wk===W[0]).sort((a,b)=>(a.at||0)-(b.at||0));
  const card=g=>{ const T=g.topics||[], dn=T.filter(t=>t.done).length, pc=T.length?Math.round(dn/T.length*100):0;
    return `<section class="card" style="margin-bottom:14px"><div class="row" style="justify-content:space-between;align-items:center"><h2>📚 ${esc(g.subject)}</h2><button class="pdel" data-adel="${g.id}" aria-label="Delete goal">🗑</button></div>${g.goal?`<div class="muted">${esc(g.goal)}</div>`:''}<div style="height:8px;border-radius:6px;background:var(--line);margin:8px 0"><div style="height:100%;width:${pc}%;border-radius:6px;background:var(--me)"></div></div><small class="muted">${dn}/${T.length} topics · ${pc}%</small>`+
      T.map((t,i)=>`<div class="ptask${t.done?' done':''}"><button class="pchk" data-atog="${g.id}|${i}" aria-label="Toggle topic">${t.done?'☑':'☐'}</button><span class="ptxt">${esc(t.t)}</span><select data-amv="${g.id}|${i}" aria-label="Day" style="width:auto">${W.map((d,k)=>`<option value="${d}"${t.d===d?' selected':''}>${DN[k]}</option>`).join('')}</select></div>`).join('')+`</section>`; };
  return `<section class="card" style="margin-bottom:14px"><div class="row" style="justify-content:space-between;align-items:center"><button class="btn ghost small" data-pwk="-1" aria-label="Previous week">‹</button><div style="text-align:center"><b>${pShort(W[0])} – ${pShort(W[6])}</b><div class="muted" style="font-size:13px">${planWk===0?'This week':'Planning ahead'}</div></div><button class="btn small ghost" data-pwk="1" aria-label="Next week">›</button></div>${planWk?`<button class="btn ghost small" data-pwk="0" style="margin-top:8px">Back to this week</button>`:''}</section>`+
  (G.map(card).join('')||'<section class="card" style="margin-bottom:14px"><p class="muted">No study goals this week yet.</p></section>')+
  `<section class="card" style="margin-bottom:14px"><h2>＋ Weekly goal</h2><p class="muted" style="margin:4px 0 6px">One topic per line. They’re spread over the week (Sunday stays free for revision); change any day with the day picker.</p><div style="display:grid;gap:6px">${kin('as','Subject (e.g. Genetics)','maxlength="60"')}${kin('ag','Goal (e.g. Finish chapter 4)','maxlength="120"')}<textarea id="k-at" data-pin="1" data-kin="at" rows="5" placeholder="Topics, one per line" aria-label="Topics">${esc(PK.at)}</textarea><button class="btn small" data-aadd>Add goal</button></div></section>`; }
const hitA=(a,d)=>myDocs('chore').some(f=>f.area===a&&(f.ld||[]).includes(d)), fullD=d=>Object.keys(AREA).every(a=>hitA(a,d));
function dailyHTML(){ const t=todayStr(), A=Object.keys(AREA), M=t.slice(0,8); let st=0, d=fullD(t)?t:pdate(t,-1); while(st<90&&fullD(d)){ st++; d=pdate(d,-1); }
  let days=0, per={home:0,care:0,grow:0}; for(let i=1;i<=+t.slice(8);i++){ const ds=M+String(i).padStart(2,'0'); if(fullD(ds)) days++; A.forEach(a=>{ if(hitA(a,ds)) per[a]++; }); }
  return `<section class="card" style="margin-bottom:14px"><h2>⭐ Daily minimum</h2><p class="muted" style="margin:4px 0 6px">At least one of each today. Do more if you have the mood and energy.</p>`+A.map(a=>{ const X=choresOn(a,t), dn=X.filter(f=>choreDone(f,t)).length, any=myDocs('chore').some(f=>f.area===a);
    return `<div style="margin-top:8px"><b>${AREA[a][0]} ${AREA[a][1]}</b> <span class="${dn?'':'muted'}">${dn?'✓ '+dn+' done':'· pick one'}</span>${X.map(f=>chRow(f,t)).join('')}${any?pickHTML(t,a):`<small class="muted" style="display:block">Add tasks in the ${AREA[a][0]} tab first.</small>`}</div>`; }).join('')+
  `<p class="muted" style="margin:12px 0 0">🔥 ${st} day streak · this month: ${days} full day${days===1?'':'s'} (🏠 ${per.home} · 🧴 ${per.care} · 🌱 ${per.grow})</p></section>`; }

/* ---- money: monthly buy list, savings, investing ---- */
Object.assign(PK,{fn:'',fa:'',fy:'save',fx:'',fm:'',ts:'',ti:''});
let finOff=0;
const finMo=()=>{ const d=new Date(); d.setDate(1); d.setMonth(d.getMonth()+finOff); return {k:d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0'),n:d.toLocaleDateString(undefined,{month:'long',year:'numeric'})}; };
const rs=n=>'₹'+(+n||0).toLocaleString('en-IN'), sumA=L=>L.reduce((a,f)=>a+(+f.amt||0),0);
const fbar=(a,b)=>`<div style="height:8px;border-radius:6px;background:var(--line);margin:6px 0"><div style="height:100%;width:${b?Math.min(100,Math.round(a/b*100)):0}%;border-radius:6px;background:var(--me)"></div></div>`;
async function addBuy(){ const n=PK.fn.trim(); if(!n){ toast('Add what you need to buy'); return; } await addDoc(collection(cref(),'fun'),{kind:'buy',by:me.uid,title:n.slice(0,80),amt:Math.max(0,+PK.fa||0),mo:finMo().k,done:false,at:Date.now()}); PK.fn=PK.fa=''; }
async function addMoney(){ const a=+PK.fx; if(!(a>0)){ toast('Add an amount'); return; } await addDoc(collection(cref(),'fun'),{kind:'mon',by:me.uid,type:PK.fy==='invest'?'invest':'save',k:PK.fy,title:PK.fm.trim().slice(0,60),amt:a,mo:finMo().k,at:Date.now()}); PK.fx=PK.fm=''; }
async function setTargets(){ const m=finMo().k, d=myDocs('fset').find(f=>f.mo===m), v={save:Math.max(0,+PK.ts||0),invest:Math.max(0,+PK.ti||0)}; if(d) await updateDoc(pRef(d.id),v); else await addDoc(collection(cref(),'fun'),{kind:'fset',by:me.uid,mo:m,...v,at:Date.now()}); toast('Targets saved'); }
const shiftMo=(mo,n)=>{ const [y,m]=mo.split('-').map(Number), d=new Date(y,m-1+n,1); return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0'); };
const moName=mo=>{ const [y,m]=mo.split('-').map(Number); return new Date(y,m-1,1).toLocaleDateString(undefined,{month:'short',year:'numeric'}); };
function finHTML(){ const M=finMo(), by=(a,b)=>(a.at||0)-(b.at||0), B=myDocs('buy').filter(f=>f.mo===M.k).sort(by), L=myDocs('mon').filter(f=>f.mo===M.k).sort((a,b)=>by(b,a)), S=curBud().inc?{save:Math.round(freeInc(curBud())*savPct(curBud())/100),invest:0}:(myDocs('fset').find(f=>f.mo===M.k)||{});
  const sv=sumA(L.filter(f=>f.type==='save')), iv=sumA(L.filter(f=>f.type==='invest')), pl=sumA(B), sp=sumA(B.filter(f=>f.done)), num='inputmode="decimal"';
  const ts=PK.ts!==''?PK.ts:(S.save||''), ti=PK.ti!==''?PK.ti:(S.invest||'');
  const E=myDocs('buy').filter(f=>f.mo<M.k&&!f.done).sort(by);
  const carry=E.length?`<section class="card" style="margin-bottom:14px;border:2px dashed var(--gold)"><div class="row" style="justify-content:space-between;align-items:center;gap:8px"><b>📥 Still not bought, from earlier months (${E.length})</b><button class="btn small" data-fallhere>Move all to ${M.n}</button></div>${E.map(f=>`<div class="ptask"><span class="ptxt">${esc(f.title)}${f.amt?` · ${rs(f.amt)}`:''} <small class="muted">· ${moName(f.mo)}</small></span><button class="btn ghost small" data-fhere="${f.id}">Move here</button></div>`).join('')}</section>`:'';
  const ent=f=>`<div class="ptask"><span class="ptxt">${SVI[kindOf(f)]} ${esc(f.title||SVN[kindOf(f)])} · <b>${rs(f.amt)}</b></span><button class="pdel" data-fdel="${f.id}" aria-label="Delete">✕</button></div>`;
  return `<section class="card" style="margin-bottom:14px"><div class="row" style="justify-content:space-between;align-items:center"><button class="btn ghost small" data-fmo="-1" aria-label="Previous month">‹</button><b>${M.n}</b><button class="btn ghost small" data-fmo="1" aria-label="Next month">›</button></div>${finOff?`<button class="btn ghost small" data-fmo="0" style="margin-top:8px">Back to this month</button>`:''}`+
  `<div style="margin-top:10px"><b>🪙 Saved &amp; invested</b> ${rs(sv+iv)}${(S.save||S.invest)?` of ${rs((S.save||0)+(S.invest||0))}`:''}${fbar(sv+iv,(S.save||0)+(S.invest||0))}<b>🛍️ Bought</b> ${rs(sp)} of ${rs(pl)} planned${fbar(sp,pl)}</div></section>`+
  `${carry}<section class="card" style="margin-bottom:14px"><h2>🛍️ To buy this month</h2><p class="muted" style="margin:2px 0 4px;font-size:14px">Use ‹ › on an item to move it to the previous or next month.</p>${B.map(f=>`<div class="ptask${f.done?' done':''}"><button class="pchk" data-ftog="${f.id}" aria-label="${f.done?'Mark as not bought':'Mark as bought'}">${f.done?'☑':'☐'}</button><span class="ptxt">${esc(f.title)}${f.amt?` · ${rs(f.amt)}`:''}${f.cat?` <small class="muted">· ${esc(f.cat)}</small>`:''}${f.from&&f.from!==f.mo?` <small class="muted">↪ from ${moName(f.from)}</small>`:''}</span>${f.done?'':`<button class="pmv" data-fmvi="${f.id}|-1" aria-label="Move to the previous month" title="Move to the previous month">‹</button><button class="pmv" data-fmvi="${f.id}|1" aria-label="Move to the next month" title="Move to the next month">›</button>`}<button class="pdel" data-fdel="${f.id}" aria-label="Delete">✕</button></div>`).join('')||'<p class="muted">Nothing planned yet.</p>'}<div class="row" style="gap:6px;margin-top:8px;flex-wrap:nowrap">${kin('fn','What to buy','maxlength="80" style="flex:2;min-width:0"')}${kin('fa','₹ cost',num+' style="flex:1;min-width:0"')}<button class="btn small" data-fbuy>Add</button></div></section>`+
  `<section class="card" style="margin-bottom:14px"><h2>🪙 Savings &amp; investing</h2><div style="display:grid;gap:6px;margin-top:6px"><select data-kin="fy" aria-label="Type"><option value="save"${PK.fy==='save'?' selected':''}>🪙 I saved</option><option value="invest"${PK.fy==='invest'?' selected':''}>📈 I invested</option><option value="item"${PK.fy==='item'?' selected':''}>💍 I bought something lasting</option></select>${kin('fm','Where / what (e.g. Emergency fund, SIP)','maxlength="60"')}${kin('fx','₹ amount',num)}<button class="btn small" data-fmon>Add to ${M.n}</button></div>${L.length?`<div style="margin-top:8px">${L.map(ent).join('')}</div>`:''}</section>`+(curBud().inc?'':`<section class="card" style="margin-bottom:14px"><h2>🎯 ${M.n} targets</h2><div class="row" style="gap:6px;margin-top:6px;flex-wrap:nowrap"><input id="k-ts" data-pin="1" data-kin="ts" ${num} value="${esc(ts)}" placeholder="Save ₹" aria-label="Savings target" style="flex:1;min-width:0"><input id="k-ti" data-pin="1" data-kin="ti" ${num} value="${esc(ti)}" placeholder="Invest ₹" aria-label="Investing target" style="flex:1;min-width:0"><button class="btn small" data-fset>Set</button></div></section>`); }

/* ---- money v2: income budget with limits, big-buy savings goals, side quests / projects ---- */
Object.assign(PK,{cn:'',cp:'',sc:'',sa:'',sn:'',gn:'',gt:'',gd:'',qn:'',qy:'project',qb:'',la:'',lt:'save',gw:'',gm:'',iw:'',ia:''});
let finSub='bud'; const QI={research:'🔬',project:'🧪',side:'🧭'}, DEFCATS=[{n:'Hobbies',p:10},{n:'Plants',p:5},{n:'Fish',p:10},{n:'Self-care',p:10},{n:'Fun',p:10}];
function curBud(){ const M=finMo().k, own=myDocs('bud').find(f=>f.mo===M); if(own) return own; const pv=myDocs('bud').filter(f=>f.mo<M).sort((a,b)=>a.mo<b.mo?1:-1)[0];
  return {mo:M,inc:0,ip:pv?pv.ip:20,sp:pv?pv.sp:10,im:pv?pv.im||'pct':'pct',cats:pv?pv.cats:DEFCATS}; }
async function budSave(patch){ const b=curBud(); if(b.id) await updateDoc(pRef(b.id),patch); else await addDoc(collection(cref(),'fun'),{kind:'bud',by:me.uid,mo:b.mo,at:Date.now(),inc:b.inc,ip:b.ip,sp:b.sp,im:b.im||'pct',cats:b.cats,...patch}); }
async function addBig(){ const t=+PK.gt; if(!PK.gn.trim()||!(t>0)){ toast('Add a name and a target amount'); return; } await addDoc(collection(cref(),'fun'),{kind:'goal',by:me.uid,title:PK.gn.trim().slice(0,80),target:t,saved:0,due:PK.gd||'',done:false,at:Date.now()}); PK.gn=PK.gt=PK.gd=''; }
async function addQuest(){ if(!PK.qn.trim()){ toast('Give it a name'); return; } await addDoc(collection(cref(),'fun'),{kind:'quest',by:me.uid,title:PK.qn.trim().slice(0,80),type:PK.qy,budget:Math.max(0,+PK.qb||0),spent:0,steps:[],done:false,at:Date.now()}); PK.qn=PK.qb=''; }
function finPage(){ const nav=`<section class="card" style="margin-bottom:14px"><div class="row" style="gap:6px;flex-wrap:wrap">${[['bud','📊 Budget'],['spend','🧾 Spend'],['bills','🔁 Bills'],['goal','🎯 Big buys'],['quest','🧭 Quests'],['plan','🛍️ Month'],['over','📋 Overview']].map(([k,n])=>`<button class="btn small ${finSub===k?'':'ghost'}" data-fsub="${k}">${n}</button>`).join('')}</div></section>`;
  return nav+(finSub==='bud'?budHTML():finSub==='spend'?spendHTML():finSub==='over'?overviewHTML():finSub==='goal'?goalHTML():finSub==='quest'?questHTML():finSub==='bills'?billsHTML():finHTML()); }

const monthNav=M=>`<section class="card" style="margin-bottom:14px"><div class="row" style="justify-content:space-between;align-items:center"><button class="btn ghost small" data-fmo="-1" aria-label="Previous month">‹</button><b>${M.n}</b><button class="btn ghost small" data-fmo="1" aria-label="Next month">›</button></div>${finOff?`<button class="btn ghost small" data-fmo="0" style="margin-top:8px">Back to this month</button>`:''}</section>`;
/* ---- savings & investing are one thing now: cash saved, invested, or something lasting you bought (a silver ring, a coin) ---- */
const SVI={save:'🪙',invest:'📈',item:'💍'}, SVN={save:'Cash saved',invest:'Invested',item:'Bought to keep'};
const kindOf=f=>f.k||(f.type==='invest'?'invest':'save');
const savPool=M=>myDocs('mon').filter(f=>f.mo===M.k&&(f.type==='save'||f.type==='invest'));
const savPct=b=>(+b.sp||0)+(b.im==='amt'||b.sm==='amt'?0:(+b.ip||0)), savAmt=b=>b.sm==='amt'||b.im==='amt';
const onceM=M=>myDocs('bill').filter(f=>f.once&&(f.date||'').slice(0,7)===M.k).reduce((a,f)=>a+(+f.amt||0),0);
function budLeft(M,b){ const base=freeInc(b), bm=Math.round(billsM()+onceM(M)), svT=Math.round(sumA(savPool(M).filter(f=>f.title!=='From what was left'))), sav=savAmt(b)?svT:Math.max(svT,Math.round(base*savPct(b)/100)), spend=Math.max(0,base-bm-sav), names=b.cats.map(c=>c.n);
  const planned=budBuy(M).filter(f=>names.includes(f.cat)).reduce((x,f)=>x+mine(f),0), spent=sumA(myDocs('spd').filter(f=>f.mo===M.k)), alSum=sumA(myDocs('alloc').filter(f=>f.mo===M.k));
  return {base,bm,inv:0,sav,spend,planned,spent,alSum,used:planned+spent,leftover:spend-planned-spent-alSum}; }
async function addSave(){ const a=+PK.va, k=PK.vk||'save'; if(!PK.vw.trim()||!(a>0)){ toast('Add what it is and the amount'); return; } await addDoc(collection(cref(),'fun'),{kind:'mon',by:me.uid,type:k==='invest'?'invest':'save',k,title:PK.vw.trim().slice(0,60),amt:a,mo:finMo().k,at:Date.now()}); PK.vw=PK.va=''; }
function savCard(){ const M=finMo(), b=curBud(), L=budLeft(M,b), base=L.base, amtMode=savAmt(b), pc=savPct(b), sel2='background:var(--me);color:#fff;border-color:var(--me)', num='inputmode="decimal"', k=PK.vk||'save';
  const SV=savPool(M).sort((x,y)=>(x.at||0)-(y.at||0)), svT=sumA(SV), tgt=Math.round(base*pc/100), seen=[];
  myDocs('mon').filter(f=>(f.type==='save'||f.type==='invest')&&kindOf(f)===k&&f.title&&f.title!=='From what was left').sort((x,y)=>(y.at||0)-(x.at||0)).forEach(f=>{ if(!seen.includes(f.title)) seen.push(f.title); });
  const defs={save:['Piggy bank / cash','Emergency fund','Bank RD','Fixed deposit','Chit fund','Savings account'],invest:['Digital gold','Mutual fund / SIP','Stocks','Crypto','Mom’s business'],item:['Silver ring','Silver jewellery','Gold jewellery','Silver coin','Gold coin']};
  const chips=[...seen.slice(0,4),...defs[k].filter(d=>!seen.includes(d))].slice(0,7), ph={save:'What / how (e.g. Bank RD)',invest:'Where (e.g. Digital gold)',item:'What (e.g. Silver ring)'}[k];
  return `<section class="card" style="margin-bottom:14px"><h2>🪙 Savings &amp; investing</h2><p class="muted" style="margin:4px 0">Cash you put away, money you invest, and things you buy to keep (like silver) all count here, as one.</p><div class="chips"><button class="chip" data-bsm="pct" aria-pressed="${!amtMode}" style="${!amtMode?sel2:''}">A % of my money</button><button class="chip" data-bsm="amt" aria-pressed="${amtMode}" style="${amtMode?sel2:''}">Exact amounts</button></div>${amtMode?`<p style="margin:8px 0 0"><b>${rs(svT)}</b> going into savings &amp; investing${base?` (${Math.round(svT/base*100)}% of ${rs(base)})`:''}</p>`:`<p style="margin:8px 0 0"><b>${rs(svT)}</b> of ${rs(tgt)} target (${pc}%)${base&&svT>=tgt&&tgt?' ✅':''}</p>${fbar(svT,tgt)}`}${SV.map(f=>`<div class="ptask"><span class="ptxt">${SVI[kindOf(f)]} ${esc(f.title||SVN[kindOf(f)])} · <b>${rs(f.amt)}</b></span><button class="pdel" data-fdel="${f.id}" aria-label="Delete">✕</button></div>`).join('')}<p class="muted" style="margin:10px 0 4px">What did you do with it?</p><div class="chips">${Object.keys(SVI).map(x=>`<button class="chip" data-vk="${x}" aria-pressed="${k===x}" style="${k===x?sel2:''}">${SVI[x]} ${SVN[x]}</button>`).join('')}</div><div class="chips" style="margin-top:6px">${chips.map(n=>`<button class="chip" data-vw="${esc(n)}">${esc(n)}</button>`).join('')}</div><div class="row" style="gap:6px;margin-top:8px;flex-wrap:nowrap">${kin('vw',ph,'maxlength="60" style="flex:2;min-width:0"')}${kin('va','₹',num+' style="flex:1;min-width:0"')}<button class="btn small" data-vadd>Add</button></div>${k==='item'?'<small class="muted" style="display:block;margin-top:6px">Something that keeps its value counts as savings. Enter what you paid.</small>':''}</section>`; }
Object.assign(PK,{scn:'',vk:'save'});
function spendHTML(){ const M=finMo(), b=curBud(), names=b.cats.map(c=>c.n), D=myDocs('spd').filter(f=>f.mo===M.k).sort((x,y)=>(y.date||'')<(x.date||'')?-1:(y.date||'')>(x.date||'')?1:(y.at||0)-(x.at||0)), tot=sumA(D), num='inputmode="decimal"', by={};
  D.forEach(f=>{ const k=f.date||M.k+'-01'; (by[k]=by[k]||[]).push(f); });
  return monthNav(M)+`<section class="card" style="margin-bottom:14px"><h2>🧾 Add spending</h2><div style="display:grid;gap:6px;margin-top:6px">${kin('sn','Item name','maxlength="60"')}${kin('sa','Cost ₹',num)}<select data-kin="sc" aria-label="Category (optional)"><option value="Other"${!PK.sc||PK.sc==='Other'?' selected':''}>Category: none</option>${names.map(n=>`<option${PK.sc===n?' selected':''}>${esc(n)}</option>`).join('')}</select>${kin('scn','…or make a new category (e.g. Groceries, Home)','maxlength="30"')}<button class="btn small" data-sadd>Add</button></div></section>`+
  `<section class="card" style="margin-bottom:14px"><h2>${M.n}</h2><p style="margin:4px 0"><b>${rs(tot)}</b> spent · ${D.length} item${D.length===1?'':'s'}</p><small class="muted">Your buy-list items are counted separately in the 🛍️ Month tab.</small>${Object.keys(by).map(d=>`<h3 class="muted" style="margin:12px 0 2px;font-size:14px">${pShort(d)} · ${rs(sumA(by[d]))}</h3>${by[d].map(f=>`<div class="ptask"><span class="ptxt">${esc(f.title||f.note||f.cat)} · <b>${rs(f.amt)}</b>${f.cat&&f.cat!=='Other'?` <span class="muted">${esc(f.cat)}</span>`:''}</span><button class="pdel" data-fdel="${f.id}" aria-label="Delete">✕</button></div>`).join('')}`).join('')||'<p class="muted" style="margin-top:8px">Nothing added yet this month.</p>'}</section>`; }
async function addSpend(){ const b=curBud(), a=+PK.sa, nm=PK.sn.trim(); if(!nm){ toast('What did you buy?'); return; } if(!(a>0)){ toast('Add the cost'); return; } let cat=PK.sc||'Other'; const M=finMo(), today=todayStr(), nc=(PK.scn||'').trim().slice(0,30);
  if(nc){ const ex=b.cats.find(c=>c.n.toLowerCase()===nc.toLowerCase()); if(ex) cat=ex.n; else { cat=nc; await budSave({cats:[...b.cats,{n:nc,p:0}]}); toast('New category “'+nc+'” added. Set a limit for it in 📊 Budget if you want one.'); } PK.sc=cat; PK.scn=''; }
  const before=sumA(myDocs('spd').filter(f=>f.mo===M.k&&f.cat===cat)), c=b.cats.find(x=>x.n===cat), lim=c&&c.p>0?Math.round(freeInc(b)*c.p/100):0;
  await addDoc(collection(cref(),'fun'),{kind:'spd',by:me.uid,mo:M.k,cat,amt:a,note:nm.slice(0,60),title:nm.slice(0,60),date:finOff===0?today:M.k+'-01',at:Date.now()}); PK.sa=PK.sn='';
  if(lim&&before+a>lim) toast('Over your '+cat+' limit by '+rs(before+a-lim)); }
function overviewData(){ const M=finMo(), b=curBud(), L=budLeft(M,b), base=L.base, o={M,b,L,base};
  o.gifts=myDocs('gift').filter(f=>f.mo===M.k); o.paid=myDocs('bpay').filter(f=>f.mo===M.k).sort((x,y)=>(x.at||0)-(y.at||0)); o.paidT=sumA(o.paid);
  o.due=myDocs('bill').filter(f=>billOn(f)&&f.date&&f.date.slice(0,7)===M.k).sort((x,y)=>x.date<y.date?-1:1);
  o.once=myDocs('bill').filter(f=>f.once&&!f.closed&&(f.date||'').slice(0,7)===M.k).sort((x,y)=>x.date<y.date?-1:1);
  o.ems=billsOn().filter(f=>+f.dues>0); o.sv=savPool(M).sort((x,y)=>(x.at||0)-(y.at||0)); o.svT=sumA(o.sv);
  o.spd=myDocs('spd').filter(f=>f.mo===M.k); o.buy=budBuy(M); o.bought=o.buy.filter(f=>f.done); o.al=myDocs('alloc').filter(f=>f.mo===M.k);
  o.cat={}; o.spd.forEach(f=>{ const k=f.cat||'Other'; o.cat[k]=(o.cat[k]||0)+(+f.amt||0); }); o.buy.forEach(f=>{ const k=f.cat||'Other'; o.cat[k]=(o.cat[k]||0)+mine(f); });
  o.spdT=sumA(o.spd); o.buyT=o.buy.reduce((x,f)=>x+mine(f),0); o.boughtT=o.bought.reduce((x,f)=>x+mine(f),0); return o; }
function overviewText(){ const o=overviewData(), r=rs, ln=[`Money overview · ${o.M.n}`,'',`Money in: ${r(o.base)}`,`Bills & EMIs: ${r(o.L.bm)}`+(o.paidT?` (paid so far ${r(o.paidT)})`:''),`Savings & investing: ${r(Math.max(o.svT,o.L.sav))}`,`Spent (not on buy list): ${r(o.spdT)}`,`Buy list: ${r(o.boughtT)} bought of ${r(o.buyT)} planned`,`Left: ${r(o.L.leftover)}`];
  Object.entries(o.cat).forEach(([k,v])=>ln.push(`  ${k}: ${r(v)}`)); return ln.join('\n'); }
function overviewHTML(){ const o=overviewData(), {M,b,L,base}=o, pct=v=>base?Math.round(v/base*100)+'%':'', C={bills:'#7b6fd6',sav:'#3fa37a',spend:'#e39a3b',aside:'#4e9bd4'}, names=b.cats.map(c=>c.n);
  const dot=c=>`<i style="display:inline-block;width:10px;height:10px;border-radius:50%;background:${c};margin-right:8px"></i>`;
  const row=(c,t,v,x,cls)=>`<div class="row" style="justify-content:space-between;gap:8px;margin-top:8px;align-items:center;flex-wrap:nowrap"><span>${c?dot(c):''}${t}</span><span style="text-align:right" class="${cls||''}"><b>${v}</b>${x?` <small class="muted">${x}</small>`:''}</span></div>`;
  const sec=(h,x)=>`<section class="card" style="margin-bottom:14px"><h2>${h}</h2>${x}</section>`, li=(ic,t,v,x)=>`<div class="ptask"><span class="ptxt">${ic} ${esc(t)}${x?` <small class="muted">${esc(x)}</small>`:''} · <b>${rs(v)}</b></span></div>`, h3=t=>`<h3 class="muted" style="margin:12px 0 2px;font-size:14px">${t}</h3>`;
  const used=L.used+L.alSum, tot=Math.max(base,L.bm+L.sav+used,1), w=v=>Math.max(0,v/tot*100).toFixed(1);
  const hero=base?`<div style="text-align:center;margin:2px 0"><div class="muted" style="font-size:14px">${L.leftover<0?'Over budget by':'Left this month'}</div><div class="${L.leftover<0?'plate':''}" style="font-size:34px;font-weight:700;line-height:1.2">${rs(Math.abs(L.leftover))}</div><small class="muted">of ${rs(base)} coming in</small></div><div style="display:flex;height:14px;border-radius:8px;overflow:hidden;background:var(--line);margin:12px 0 8px"><div style="width:${w(L.bm)}%;background:${C.bills}"></div><div style="width:${w(L.sav)}%;background:${C.sav}"></div><div style="width:${w(used)}%;background:${C.spend}"></div></div><div class="row" style="gap:12px;flex-wrap:wrap;font-size:12px;justify-content:center"><span>${dot(C.bills)}Bills</span><span>${dot(C.sav)}Savings</span><span>${dot(C.spend)}Spending</span></div>`:'<p class="muted" style="margin:4px 0">Add what you’re earning in the 📊 Budget tab and this page fills in.</p>';
  const goes=base?row(C.bills,'Bills &amp; EMIs',rs(L.bm),pct(L.bm))+row(C.sav,'Savings &amp; investing',rs(L.sav),pct(L.sav))+row(C.spend,'Spending &amp; buy list',rs(L.used),pct(L.used))+(L.alSum?row(C.aside,'Set aside',rs(L.alSum),pct(L.alSum)):'')+`<div style="border-top:1px solid var(--line);margin-top:10px"></div>`+row('','✅ Left',rs(L.leftover),pct(Math.max(0,L.leftover)),L.leftover<0?'plate':''):'';
  const top=Object.entries(o.cat).sort((x,y)=>y[1]-x[1])[0], overC=b.cats.filter(c=>base&&c.p>0&&(o.cat[c.n]||0)>Math.round(base*c.p/100)), tips=[];
  if(base){ if(L.leftover<0) tips.push('You’re '+rs(-L.leftover)+' over this month.'); else tips.push('You have '+rs(L.leftover)+' left to put to work.'); tips.push('Saved + invested: '+pct(L.sav)+' of your money.'); if(top) tips.push('Biggest spending area: '+top[0]+' ('+rs(top[1])+').'); overC.forEach(c=>tips.push(c.n+' is over its limit by '+rs((o.cat[c.n]||0)-Math.round(base*c.p/100))+'.')); }
  const glance=sec('📋 '+M.n,`${hero}${o.gifts.length?`<small class="muted" style="display:block;text-align:center;margin-top:6px">${rs(+b.inc||0)} earned + ${rs(sumA(o.gifts))} from ${[...new Set(o.gifts.map(g=>g.from))].map(esc).join(', ')}</small>`:''}${goes}${tips.map(t=>`<p class="muted" style="margin:8px 0 0">• ${esc(t)}</p>`).join('')}<button class="btn ghost small" data-ocopy style="margin-top:10px">📋 Copy summary</button>`);
  const sk=k=>o.sv.filter(f=>kindOf(f)===k), tgt=Math.round(base*savPct(b)/100);
  const sav=sec('🪙 Savings &amp; investing',`<p style="margin:4px 0"><b>${rs(o.svT)}</b> in total${!savAmt(b)&&base?` · target ${rs(tgt)} (${savPct(b)}%)`:''}</p>${!savAmt(b)&&base?fbar(o.svT,tgt):''}${Object.keys(SVI).map(k=>sk(k).length?h3(`${SVI[k]} ${SVN[k]} · ${rs(sumA(sk(k)))}`)+sk(k).map(f=>li(SVI[k],f.title||SVN[k],f.amt)).join(''):'').join('')||'<p class="muted">Nothing logged yet. Add it in the 📊 Budget tab.</p>'}`);
  const bills=sec('🔁 Bills &amp; EMIs',`<p style="margin:4px 0"><b>${rs(o.paidT)}</b> paid of <b>${rs(L.bm)}</b> this month</p>${o.paid.map(f=>li('✓',f.title,f.amt,(f.note||'')+(f.n>1&&!f.fc?' · '+f.n+' dues':'')+' · '+pShort(f.date))).join('')||'<p class="muted">No payments marked yet this month.</p>'}${o.due.length||o.once.length?h3('Still due this month')+o.once.map(f=>li('⏳',f.title,f.amt,'one-time · '+pShort(f.date))).join('')+o.due.map(f=>li('⏳',f.title,f.amt,pShort(f.date))).join(''):''}${o.ems.length?h3('EMI progress')+o.ems.map(f=>`<div style="margin:6px 0"><b>${esc(f.title)}</b> <small class="muted">${+f.paid||0} of ${f.dues} paid · ${rs(Math.max(0,f.dues-(+f.paid||0))*f.amt)} to go</small>${fbar(+f.paid||0,f.dues)}</div>`).join(''):''}`);
  const extra=Object.entries(o.cat).filter(([k])=>!names.includes(k));
  const spend=sec('🛍️ Spending',`<p style="margin:4px 0"><b>${rs(o.spdT)}</b> spent on ${o.spd.length} item${o.spd.length===1?'':'s'} · buy list: <b>${rs(o.boughtT)}</b> bought of ${rs(o.buyT)} planned</p>${b.cats.map(c=>{ const u=o.cat[c.n]||0, lim=Math.round(base*c.p/100), hasLim=base&&c.p>0; return `<div style="margin:6px 0"><span>${esc(c.n)}</span> <small class="${hasLim&&u>lim?'plate':'muted'}">${rs(u)}${hasLim?' of '+rs(lim):' · no limit'}</small>${hasLim?fbar(u,lim):''}</div>`; }).join('')}${extra.map(([k,v])=>`<small class="muted" style="display:block">${esc(k==='Other'?'No category':k)}: ${rs(v)}</small>`).join('')}${o.spd.length?h3('Items')+o.spd.sort((x,y)=>(y.at||0)-(x.at||0)).map(f=>li('🧾',f.title||f.note||f.cat,f.amt,pShort(f.date||M.k+'-01'))).join(''):''}`);
  return monthNav(M)+glance+sav+bills+spend+(o.al.length?sec('🎯 Set aside from what was left',o.al.map(f=>li(f.to==='save'?'🪙':f.to==='goal'?'🎯':'🧭',f.label,f.amt)).join('')):''); }

/* ---- shared schedule: each of us plans our own, both can see what's shared ---- */
let schDay='', schWk=0;
const XI=['📌','📚','🎓','💼','🧑‍🏫','💪','🕌','🍽️','🛒','🎨','😴','💗'], wdi=ds=>(new Date(ds+'T12:00').getDay()+6)%7, hm=x=>x?new Date('2000-01-01T'+x).toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'}):'';
const schPref=u=>fun.find(f=>f.kind==='schp'&&f.by===u)||{};
async function setSchPref(patch){ const d=schPref(me.uid); if(d.id) await updateDoc(pRef(d.id),patch); else await addDoc(collection(cref(),'fun'),{kind:'schp',by:me.uid,at:Date.now(),...patch}); }
let carryDay='';
const lateTasks=()=>{ const t=todayStr(); return myTasks().filter(f=>f.date&&f.date<t&&!f.done&&f.date>=pdate(t,-60)); };
const lateChores=()=>{ const t=todayStr(), lo=pdate(t,-60); return myDocs('chore').map(f=>({f,d:(f.sched||[]).filter(x=>x<t&&x>=lo&&!(f.ld||[]).includes(x))})).filter(x=>x.d.length); };
const lateCount=()=>lateTasks().length+lateChores().length;
const carriedAt=new Map(); let carryToastN=0, carryToastT=0, carryToastDay='';
function carryLate(){ const t=todayStr(), now=Date.now(), fresh=id=>!(carriedAt.get(id)>now-120000), T=lateTasks().filter(f=>fresh(f.id)), C=lateChores().filter(x=>fresh(x.f.id));
  T.forEach(f=>{ carriedAt.set(f.id,now); updateDoc(pRef(f.id),{date:t,from:f.from||f.date}).catch(()=>{}); });
  C.forEach(({f,d})=>{ carriedAt.set(f.id,now); const S=new Set((f.sched||[]).filter(x=>!d.includes(x))); S.add(t); updateDoc(pRef(f.id),{sched:[...S].sort()}).catch(()=>{}); });
  return T.length+C.length; }
let carryKey='', carryAt=0;
function planCarry(){ const t=todayStr(); if(!funLoaded||!me) return; carryDay=t; if(schPref(me.uid).carry===false) return; const key=lateTasks().map(f=>f.id+f.date).join()+'|'+lateChores().map(x=>x.f.id+x.d.join()).join(); if(!key.replace('|','')) return; if(key===carryKey&&Date.now()-carryAt<60000) return; carryKey=key; carryAt=Date.now(); const n=carryLate(); if(n){ carryToastN+=n; clearTimeout(carryToastT); carryToastT=setTimeout(()=>{ const k=carryToastN; carryToastN=0; if(!k||carryToastDay===todayStr()) return; carryToastDay=todayStr(); toast('↪ '+k+' unfinished task'+(k>1?'s':'')+' moved to today'); },3000); } }
const carryNote=()=>{ const on=schPref(me.uid).carry!==false, n=lateCount();
  return `<section class="card" style="margin-bottom:14px"><div class="row" style="justify-content:space-between;align-items:center;gap:8px;flex-wrap:nowrap"><span class="ptxt"><b>↪ Unfinished tasks</b><br><small class="muted">${on?'Anything you don’t tick (tasks, home, self-care, self-improvement) moves to today by itself.':'Auto-move is off. You move them yourself.'}</small></span><button class="chip" data-xcarry aria-pressed="${on}" style="${on?'background:var(--me);color:#fff;border-color:var(--me)':''}">${on?'On':'Off'}</button></div>${n?`<button class="btn ghost small" data-pcarry style="margin-top:8px">↪ Move ${n} unfinished to today now</button>`:''}</section>`; };
/* items on one day for user u. Mine shows everything (private ones marked); theirs shows only what they chose to share. */
function schedItems(u,ds,all){ const L=[], wd=wdi(ds), pr=schPref(u);
  fun.filter(f=>f.kind==='sch'&&f.by===u).forEach(f=>{ if(f.date?f.date===ds:(f.days||[]).includes(wd)) L.push({id:f.id,t:f.start||'',e:f.end||'',ic:f.icon||'📌',n:f.title,priv:false,own:true,rep:!f.date}); });
  if(true){ fun.filter(f=>f.kind==='class'&&f.by===u&&f.date===ds).forEach(f=>{ const e=f.time&&f.mins?(()=>{ const d=new Date('2000-01-01T'+f.time); d.setMinutes(d.getMinutes()+(+f.mins||0)); return String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0'); })():''; L.push({t:f.time||'',e,ic:'🧑‍🏫',n:f.title||'Class',priv:false}); });
    fun.filter(f=>f.kind==='exam'&&f.by===u&&f.date===ds).forEach(f=>L.push({t:'',e:'',ic:'🎓',n:'Exam: '+f.title,priv:false})); }
  return L.sort((a,b)=>(a.t||'').localeCompare(b.t||'')); }
const schTime=x=>x.t?hm(x.t)+(x.e?' – '+hm(x.e):''):'All day';
const schLine=(x,edit)=>`<div class="ptask"><span class="ptxt">${x.ic} <b>${esc(x.n)}</b><br><small class="muted">${schTime(x)}${x.rep?' · every week':''}</small></span>${edit&&x.own?`<button class="pdel" data-xdel="${x.id}" aria-label="Delete">✕</button>`:''}</div>`;
const monOf=ds=>{ const d=new Date(ds+'T12:00'); d.setDate(d.getDate()-((d.getDay()+6)%7)); return d; };
function schShow(ds){ schDay=ds; schWk=Math.round((monOf(ds)-monOf(todayStr()))/(7*86400000)); }
async function addSched(){ const t=PK.xt.trim(); if(!t){ toast('Give it a name'); return; } if(!PK.xw&&!PK.xd){ toast('Pick the weekdays it repeats on, or a date'); return; }
  const x={kind:'sch',by:me.uid,title:t.slice(0,60),icon:PK.xi||'📌',days:PK.xd?[]:[...PK.xw].map(Number).sort(),date:PK.xd||'',start:PK.xs||'',end:PK.xe||'',share:true,at:Date.now()};
  if(fun.some(f=>f.kind==='sch'&&f.by===me.uid&&f.title===x.title&&f.date===x.date&&f.start===x.start&&JSON.stringify(f.days||[])===JSON.stringify(x.days))){ toast('That is already in your schedule'); return; }
  /* jump to the first day it happens, so you can see it straight away */
  if(x.date) schShow(x.date); else { const t0=todayStr(); for(let k=0;k<14;k++){ const ds=pdate(t0,k); if(x.days.includes(wdi(ds))){ schShow(ds); break; } } }
  PK.xt=PK.xs=PK.xe=PK.xd=PK.xw=''; planSig=''; renderPlan(); toast('Added to your schedule ✓');
  try{ await addDoc(collection(cref(),'fun'),x); }catch(e){ console.error(e); toast('Couldn’t save that. Check your connection and try again.'); } }
function schWeek(){ const n=new Date(); n.setDate(n.getDate()-((n.getDay()+6)%7)+schWk*7); return [0,1,2,3,4,5,6].map(i=>pdate(fmt(n),i)); }
const toMin=t=>{ if(!t) return null; const [h,m]=t.split(':').map(Number); return h*60+(m||0); };
const SGH=52;
function sgCol(items,edit,cls,s0){
  const ev=items.filter(x=>x.t).map(x=>{ const a=toMin(x.t); let b=x.e?toMin(x.e):a+60; if(b<=a) b=a+30; return {x,a,b}; }).sort((p,q)=>p.a-q.a||p.b-q.b);
  const cl=[]; ev.forEach(e=>{ const c=cl[cl.length-1]; if(c&&e.a<c.end){ c.list.push(e); c.end=Math.max(c.end,e.b); } else cl.push({list:[e],end:e.b}); });
  let out=''; cl.forEach(c=>{ const lanes=[]; c.list.forEach(e=>{ let k=lanes.findIndex(le=>le<=e.a); if(k<0){ k=lanes.length; lanes.push(0); } lanes[k]=e.b; e.k=k; }); c.list.forEach(e=>{ const top=(e.a-s0)*SGH/60, h=Math.max(26,(e.b-e.a)*SGH/60-2), w=100/lanes.length;
    out+=`<div class="sgev ${cls}" style="top:${top}px;height:${h}px;left:calc(${e.k*w}% + 1px);width:calc(${w}% - 2px)"><b>${e.x.ic} ${esc(e.x.n)}</b><small>${hm(e.x.t)}${e.x.e?' – '+hm(e.x.e):''}</small>${edit&&e.x.own?`<button class="pdel sgx" data-xdel="${e.x.id}" aria-label="Delete">✕</button>`:''}</div>`; }); });
  return out; }
function schGrid(cols,ds,t0){
  let s0=6*60, e0=22*60;
  cols.forEach(c=>c.items.filter(x=>x.t).forEach(x=>{ const a=toMin(x.t); let b=x.e?toMin(x.e):a+60; if(b<=a) b=a+30; s0=Math.min(s0,Math.floor(a/60)*60); e0=Math.max(e0,Math.ceil(b/60)*60); }));
  s0=Math.max(0,s0); e0=Math.min(1440,e0); const hrs=[]; for(let m=s0;m<e0;m+=60) hrs.push(m);
  const H=(e0-s0)*SGH/60, n=new Date(), nowM=n.getHours()*60+n.getMinutes(), showNow=ds===t0&&nowM>=s0&&nowM<=e0;
  const ad=cols.map(c=>c.items.filter(x=>!x.t));
  const allDay=ad.some(a=>a.length)?`<div class="sgad"><span class="sgl">All day</span>${cols.map((c,i)=>`<div class="sgc">${ad[i].map(x=>`<span class="sgchip ${c.cls}">${x.ic} ${esc(x.n)}${c.edit&&x.own?` <button class="pdel sgx" data-xdel="${x.id}" aria-label="Delete">✕</button>`:''}</span>`).join('')}</div>`).join('')}</div>`:'';
  const head=cols.length>1?`<div class="sghd"><span class="sgl"></span>${cols.map(c=>`<div class="sgc"><b>${c.label}</b></div>`).join('')}</div>`:'';
  return `<div class="sg">${head}${allDay}<div class="sgbody" style="height:${H}px"><div class="sgt">${hrs.map(m=>`<span style="top:${(m-s0)*SGH/60}px">${hm(String(Math.floor(m/60)).padStart(2,'0')+':00')}</span>`).join('')}</div><div class="sgcols" style="background-size:100% ${SGH}px">${cols.map(c=>`<div class="sgc" style="position:relative">${sgCol(c.items,c.edit,c.cls,s0)}</div>`).join('')}${showNow?`<div class="sgnow" style="top:${(nowM-s0)*SGH/60}px"></div>`:''}</div></div></div>`; }
function schedHTML(){ const t0=todayStr(), W=schWeek(), ds=W.includes(schDay)?schDay:(W.includes(t0)?t0:W[0]), pid=couple&&me?partnerId():null, mineL=schedItems(me.uid,ds,true), thL=pid?schedItems(pid,ds,false):[], pn=pid?esc(nickOf(pid)):'', sel2='background:var(--me);color:#fff;border-color:var(--me)';
  const cols=[{label:'Me',items:mineL,edit:true,cls:'me'}].concat(pid?[{label:'💗 '+pn,items:thL,edit:false,cls:'you'}]:[]);
  return `<section class="card" style="margin-bottom:14px"><div class="row" style="justify-content:space-between;align-items:center"><button class="btn ghost small" data-xwk="-1" aria-label="Previous week">‹</button><div style="text-align:center"><b>${pShort(W[0])} – ${pShort(W[6])}</b><div class="muted" style="font-size:13px">${schWk===0?'This week':'Another week'}</div></div><button class="btn ghost small" data-xwk="1" aria-label="Next week">›</button></div><div class="row" style="gap:6px;margin-top:8px"><button class="btn ghost small" data-xgo="0">Today</button><button class="btn ghost small" data-xgo="1">Tomorrow</button></div><div class="dchips sm" style="margin-top:8px">${W.map((d,i)=>{ const c=schedItems(me.uid,d,true).length; return `<button class="dchip${d===ds?' on':''}" data-xday="${d}" aria-label="${pDay(d)}">${DN[i]}<small style="display:block;font-size:10px;line-height:1">${new Date(d+'T12:00').getDate()}${c?' · '+c:''}</small></button>`; }).join('')}</div></section>`+
  `<section class="card" style="margin-bottom:14px"><h2>🗓️ ${pDay(ds)}${ds===t0?' · today':ds===pdate(t0,1)?' · tomorrow':''}</h2>${schGrid(cols,ds,t0)}${mineL.length||thL.length?'':'<p class="muted" style="margin:8px 0 0">Nothing planned. Add something below.</p>'}</section>`+
  `<section class="card" style="margin-bottom:14px"><h2>＋ Add to my schedule</h2><div style="display:grid;gap:6px;margin-top:6px">${kin('xt','What (e.g. Lab, Study block, Gym)','maxlength="60"')}<div class="chips">${XI.map(e=>`<button class="chip" data-xi="${e}" aria-pressed="${PK.xi===e}" style="${PK.xi===e?sel2:''}">${e}</button>`).join('')}</div><small class="muted">Repeats every week on:</small><div class="dchips sm">${DN.map((n,i)=>`<button class="dchip${PK.xw.includes(String(i))?' on':''}" data-xwd="${i}" aria-label="${n}">${n}</button>`).join('')}</div><small class="muted">…or just one date:</small><input id="k-xd" type="date" data-pin="1" data-kin="xd" value="${esc(PK.xd)}" aria-label="One-off date"><div class="row" style="gap:6px;flex-wrap:nowrap"><input id="k-xs" type="time" data-pin="1" data-kin="xs" value="${esc(PK.xs)}" aria-label="Start time" style="flex:1;min-width:0"><input id="k-xe" type="time" data-pin="1" data-kin="xe" value="${esc(PK.xe)}" aria-label="End time" style="flex:1;min-width:0"></div><button class="btn small" data-xadd>Add</button></div></section>`+
  `<section class="card" style="margin-bottom:14px"><h2>↪ Unfinished tasks</h2><p class="muted" style="margin:4px 0">Tasks, home, self-care and self-improvement items you didn’t tick move to today by themselves (up to 2 months back).</p><button class="chip" data-xcarry aria-pressed="${schPref(me.uid).carry!==false}" style="${schPref(me.uid).carry!==false?sel2:''}">${schPref(me.uid).carry!==false?'✓ Moving them automatically':'Off. I move them myself'}</button></section>`; }

let bEdit='';
const mine=f=>Math.max(0,(+f.amt||0)-(+f.cov||0));
const budBuy=M=>myDocs('buy').filter(f=>f.mo===M.k);
const catUsed=(M,c)=>budBuy(M).filter(f=>f.cat===c.n).reduce((x,f)=>x+mine(f),0)+sumA(myDocs('spd').filter(f=>f.mo===M.k&&f.cat===c.n));
async function addInvest(){ const a=+PK.ia; if(!PK.iw.trim()||!(a>0)){ toast('Add where it’s going and the amount'); return; } await addDoc(collection(cref(),'fun'),{kind:'mon',by:me.uid,type:'invest',title:PK.iw.trim().slice(0,60),amt:a,mo:finMo().k,at:Date.now()}); PK.iw=PK.ia=''; }
async function addGift(){ const a=+PK.gm; if(!PK.gw.trim()||!(a>0)){ toast('Add who it’s from and the amount'); return; } await addDoc(collection(cref(),'fun'),{kind:'gift',by:me.uid,mo:finMo().k,from:PK.gw.trim().slice(0,30),amt:a,at:Date.now()}); PK.gw=PK.gm=''; }
async function allocLeft(){ const M=finMo(), b=curBud(), amt=Math.round(+PK.la||0); if(!(amt>0)){ toast('Add an amount'); return; }
  const L=budLeft(M,b); if(amt>L.leftover){ toast('You only have '+rs(Math.max(0,L.leftover))+' left'); return; }
  const [to,id]=(PK.lt||'save').split(':'); let label='Savings', ref=id||'', ref2='';
  if(to==='goal'){ const g=fun.find(x=>x.id===id); if(!g){ toast('Pick a big buy'); return; } await updateDoc(pRef(id),{saved:(+g.saved||0)+amt}); label=g.title; }
  else if(to==='quest'){ const q=fun.find(x=>x.id===id); if(!q){ toast('Pick a quest'); return; } await updateDoc(pRef(id),{budget:(+q.budget||0)+amt}); label=q.title; }
  else { const r=await addDoc(collection(cref(),'fun'),{kind:'mon',by:me.uid,type:'save',title:'From what was left',amt,mo:M.k,at:Date.now()}); ref2=r.id; }
  await addDoc(collection(cref(),'fun'),{kind:'alloc',by:me.uid,mo:M.k,amt,to,ref,ref2,label:label.slice(0,80),at:Date.now()});
  PK.la=''; toast(rs(amt)+' set aside for '+label); }
async function undoAlloc(id){ const f=fun.find(x=>x.id===id); if(!f) return; if(!confirm('Undo this and put the money back in what’s left?')) return;
  try{ if(f.to==='goal'){ const g=fun.find(x=>x.id===f.ref); if(g) await updateDoc(pRef(g.id),{saved:Math.max(0,(+g.saved||0)-f.amt)}); }
    else if(f.to==='quest'){ const q=fun.find(x=>x.id===f.ref); if(q) await updateDoc(pRef(q.id),{budget:Math.max(0,(+q.budget||0)-f.amt)}); }
    else if(f.ref2){ await deleteDoc(pRef(f.ref2)); }
  }catch(e){ console.error(e); }
  await deleteDoc(pRef(id)); }
function budHTML(){ const M=finMo(), b=curBud(), inc=+b.inc||0, L=budLeft(M,b), base=L.base, bm=L.bm, am=p=>Math.round(base*p/100), D=myDocs('spd').filter(f=>f.mo===M.k).sort((x,y)=>(y.at||0)-(x.at||0)), num='inputmode="decimal"';
  const names=b.cats.map(c=>c.n), tot=sumA(D), cp=b.cats.reduce((x,c)=>x+c.p,0), sel=PK.sc||names[0]||'Other', pct=v=>base?Math.round(v/base*100):0, invP=pct(L.inv);
  const BU=budBuy(M).sort((x,y)=>(x.at||0)-(y.at||0)), BL=myDocs('bill').filter(f=>!f.once&&billOn(f)).sort((x,y)=>(x.date||'9')<(y.date||'9')?-1:1), AL=myDocs('alloc').filter(f=>f.mo===M.k).sort((x,y)=>(x.at||0)-(y.at||0)), GF=myDocs('gift').filter(f=>f.mo===M.k).sort((x,y)=>(x.at||0)-(y.at||0)), gs=sumA(GF), famCov=BU.reduce((x,f)=>x+(+f.cov||0),0);
  const sel2='background:var(--me);color:#fff;border-color:var(--me)';
  const row=(c,i)=>{ const used=catUsed(M,c), lim=am(c.p), over=base&&c.p>0&&used>lim, items=BU.filter(f=>f.cat===c.n);
    return `<div style="padding:8px 0;border-bottom:1px solid var(--line)"><div class="row" style="gap:6px;flex-wrap:nowrap;align-items:center"><input data-bcat="${i}|n" value="${esc(c.n)}" aria-label="Category name" style="flex:2;min-width:0"><input type="number" ${num} data-bcat="${i}|p" value="${c.p}" aria-label="Percent of income" style="width:64px">%<button class="pdel" data-bcdel="${i}" aria-label="Delete category">🗑</button></div>${c.p>0?`<small class="${over?'plate':'muted'}">${rs(used)} of ${rs(lim)} (${c.p}% of ${rs(base)})${over?' · over by '+rs(used-lim):base?' · '+rs(lim-used)+' left':''}</small>${fbar(used,lim)}`:`<small class="muted">${rs(used)} spent · no limit (type a % above if you want one)</small>`}${items.length?`<small class="muted" style="display:block;margin-top:4px">${items.map(f=>esc(f.title)+(f.cov?' 🎁':'')).join(' · ')}</small>`:''}</div>`; };
  const bi=f=>{ const open=bEdit===f.id, cat=f.cat&&names.includes(f.cat)?f.cat:'', my=mine(f);
    const chips=names.map((n,k)=>{ const c=b.cats[k], on=cat===n, w=!on&&base&&c.p>0&&catUsed(M,c)+my>am(c.p); return `<button class="chip" data-bpick="${f.id}|${k}" aria-pressed="${on}" style="${on?sel2:''}">${esc(n)}${w?' ⚠':''}</button>`; }).join('');
    const ed=open?`<div style="display:grid;gap:6px;margin-top:8px;padding:8px;border:1px dashed var(--line);border-radius:10px"><small class="muted">Is someone else paying for some or all of this?</small><div class="chips">${['Dad','Mom','Brother','Other'].map(w=>`<button class="chip" data-bwho="${f.id}|${w}" style="${(f.who||'')===w?sel2:''}">${w}</button>`).join('')}</div><div class="row" style="gap:6px;flex-wrap:nowrap"><input id="bc-${f.id}" type="number" ${num} value="${f.cov||''}" placeholder="₹ they cover" aria-label="Amount they cover" style="flex:1;min-width:0"><button class="btn ghost small" data-bfull="${f.id}">All of it</button><button class="btn small" data-bcov="${f.id}">Save</button></div></div>`:'';
    return `<div style="padding:8px 0;border-bottom:1px solid var(--line)"><div class="row" style="justify-content:space-between;gap:6px;flex-wrap:nowrap;align-items:flex-start"><span class="ptxt"><b>${esc(f.title)}</b>${f.amt?` · ${rs(f.amt)}`:''}${f.cov?`<br><small class="muted">🎁 ${esc(f.who||'Family')} pays ${rs(f.cov)} · you pay ${rs(my)}</small>`:''}</span><button class="btn ghost small" data-bhelp="${f.id}" aria-expanded="${open}" aria-label="Someone else is paying" title="Someone else is paying">🎁${open?' ▾':''}</button></div><div class="chips" style="margin-top:6px">${chips}</div>${ed}</div>`; };
  const oth=sumA(D.filter(f=>!names.includes(f.cat)));
  const wl=(t,v,cls)=>`<div class="row" style="justify-content:space-between;gap:6px;margin-top:4px"><span class="${cls||''}">${t}</span><b class="${cls||''}">${v}</b></div>`;
  const tg=[`<option value="save"${PK.lt==='save'||!PK.lt?' selected':''}>🪙 Just save it</option>`].concat(myDocs('goal').filter(g=>!g.done).map(g=>`<option value="goal:${g.id}"${PK.lt==='goal:'+g.id?' selected':''}>🎯 Big buy: ${esc(g.title)}</option>`),myDocs('quest').filter(q=>!q.done).map(q=>`<option value="quest:${q.id}"${PK.lt==='quest:'+q.id?' selected':''}>🧭 Quest: ${esc(q.title)}</option>`)).join('');
  const IV=myDocs('mon').filter(f=>f.mo===M.k&&f.type==='invest').sort((x,y)=>(x.at||0)-(y.at||0)), ivT=sumA(IV), amtMode=b.im==='amt', tgt=Math.round(base*b.ip/100), seen=[];
  myDocs('mon').filter(f=>f.type==='invest'&&f.title).sort((x,y)=>(y.at||0)-(x.at||0)).forEach(f=>{ if(!seen.includes(f.title)) seen.push(f.title); });
  const ichips=[...seen.slice(0,5),...['Digital gold','Mom’s business','Crypto','Mutual fund / SIP'].filter(d=>!seen.includes(d))].slice(0,8);
  const limTot=am(cp);
  return `<section class="card" style="margin-bottom:14px"><div class="row" style="justify-content:space-between;align-items:center"><button class="btn ghost small" data-fmo="-1" aria-label="Previous month">‹</button><b>${M.n}</b><button class="btn ghost small" data-fmo="1" aria-label="Next month">›</button></div>${finOff?`<button class="btn ghost small" data-fmo="0" style="margin-top:8px">Back to this month</button>`:''}<h2 style="margin-top:10px">💵 What I’m earning</h2><div class="row" style="gap:6px;margin-top:6px;flex-wrap:nowrap;align-items:center"><input type="number" ${num} data-bset="inc" value="${inc||''}" placeholder="Earnings this month ₹" aria-label="Earnings this month" style="flex:2;min-width:0"></div><div class="row" style="gap:6px;margin-top:6px;flex-wrap:nowrap;align-items:center"><span>🪙 Save &amp; invest</span>${savAmt(b)?'<span class="muted">exact amounts, set below</span>':`<input type="number" ${num} data-bsp value="${savPct(b)}" aria-label="Savings and investing percent" style="width:64px">%`}</div><p class="muted" style="margin:8px 0 0">${base?`All the percentages below are a share of <b>${rs(base)}</b>${gs?` (${rs(inc)} earned + ${rs(gs)} from family)`:''}. 🪙 ${rs(L.sav)} goes to savings &amp; investing.`:'Enter what you’re earning this month and every % below turns into a ₹ amount.'}</p><p class="muted" style="margin:6px 0 0;font-size:13px">A common guide is about 50% needs (bills &amp; EMIs), 30% wants, 20% saving &amp; investing.${base?` Right now: bills ${pct(bm)}% · wants ${cp}% · save &amp; invest ${pct(L.sav)}%.`:''}</p></section>`+
  savCard()+
  `<section class="card" style="margin-bottom:14px"><h2>🎁 Money from family</h2><p class="muted" style="margin:4px 0">When your dad, mom or brother gives you money this month, add it here. It’s added to what you’re budgeting.</p>${GF.map(f=>`<div class="ptask"><span class="ptxt">💝 ${esc(f.from)} · <b>${rs(f.amt)}</b></span><button class="pdel" data-fdel="${f.id}" aria-label="Delete">✕</button></div>`).join('')}<div class="row" style="gap:6px;margin-top:8px;flex-wrap:nowrap">${kin('gw','From (e.g. Dad)','maxlength="30" style="flex:2;min-width:0"')}${kin('gm','₹',num+' style="flex:1;min-width:0"')}<button class="btn small" data-gift>Add</button></div></section>`+
  `<section class="card" style="margin-bottom:14px"><h2>🔁 Bills, EMIs &amp; subscriptions</h2>${BL.map(f=>`<div class="ptask"><span class="ptxt"><b>${esc(f.title)}</b> · ${billCost(f)}</span></div>`).join('')+myDocs('bill').filter(f=>f.once&&(f.date||'').slice(0,7)===M.k).map(f=>`<div class="ptask"><span class="ptxt"><b>${esc(f.title)}</b> · ${rs(f.amt)} <small class="muted">one-time${f.closed?' · paid ✓':''}</small></span></div>`).join('')||'<p class="muted">None yet. Add your subscriptions and EMIs in the 🔁 Bills tab.</p>'}<p style="margin:8px 0 0"><b>${rs(bm)}</b> this month${base?` (${pct(bm)}% of ${rs(base)})`:''}</p><button class="btn ghost small" data-fsub="bills" style="margin-top:6px">Manage bills</button></section>`+
  `<section class="card" style="margin-bottom:14px"><h2>💰 What’s left this month</h2>${base?`${wl('Money in',rs(base))}${wl('− Bills &amp; EMIs',rs(bm))}${wl('− Savings &amp; investing ('+pct(L.sav)+'%)',rs(L.sav))}<div style="border-top:1px solid var(--line);margin-top:6px"></div>${wl('= To spend',rs(L.spend))}${wl('− Your share of buy list &amp; spending',rs(L.used),'muted')}${L.alSum?wl('− Set aside',rs(L.alSum),'muted'):''}<div style="border-top:1px solid var(--line);margin-top:6px"></div>${wl('✅ Left',rs(L.leftover),L.leftover<0?'plate':'')}${famCov?`<small class="muted" style="display:block;margin-top:6px">🎁 Family is covering ${rs(famCov)} of your buy list, so that isn’t taken from you.</small>`:''}${L.leftover>0?`<p class="muted" style="margin:10px 0 4px">Put some of it to work:</p><div style="display:grid;gap:6px"><select data-kin="lt" aria-label="Where should it go">${tg}</select><div class="row" style="gap:6px;flex-wrap:nowrap">${kin('la','₹ (up to '+rs(L.leftover)+')',num+' style="flex:1;min-width:0"')}<button class="btn ghost small" data-lall>All</button><button class="btn small" data-lalloc>Set aside</button></div></div>`:L.leftover<0?'<p class="plate" style="margin:8px 0 0">You’ve planned more than you have to spend. Move something out of a category below.</p>':''}${AL.map(f=>`<div class="ptask"><span class="ptxt">${f.to==='save'?'🪙':f.to==='goal'?'🎯':'🧭'} ${esc(f.label)} · <b>${rs(f.amt)}</b></span><button class="pdel" data-aldel="${f.id}" aria-label="Undo" title="Undo">✕</button></div>`).join('')}`:'<p class="muted">Enter what you’re earning above to see what’s left.</p>'}</section>`+
  `<section class="card" style="margin-bottom:14px"><h2>🛍️ Spending limits</h2><p class="muted" style="margin:4px 0">Each % is a share of this month’s money in. Stop buying once a category is full.</p>${b.cats.map(row).join('')}${oth?`<small class="muted" style="display:block;margin-top:8px">Other: ${rs(oth)}</small>`:''}<p class="${limTot>L.spend?'plate':'muted'}" style="margin:8px 0">${base?`Limits add up to ${cp}% (${rs(limTot)}). After bills, invest and save you have ${rs(L.spend)} to spend${limTot>L.spend?' · limits are '+rs(limTot-L.spend)+' too high':''}.`:`Limits add up to ${cp}%.`}</p><div class="row" style="gap:6px;flex-wrap:nowrap">${kin('cn','New category','maxlength="30" style="flex:2;min-width:0"')}${kin('cp','%',num+' style="flex:1;min-width:0"')}<button class="btn small" data-bcadd>Add</button></div></section>`+
  `<section class="card" style="margin-bottom:14px"><h2>🗂️ Sort my buy list</h2><p class="muted" style="margin:4px 0">Tap a category under each thing to file it there (tap again to take it out). ⚠ means it would go over that limit. Tap 🎁 if someone else is paying.</p>${BU.map(bi).join('')||'<p class="muted">Your buy list is empty. Add things in the 🛍️ Month tab and they show up here.</p>'}</section>`+
  `<section class="card" style="margin-bottom:14px"><h2>🧾 Spending</h2><p class="muted" style="margin:4px 0">Spent ${rs(tot)} outside the buy list this month.</p><button class="btn small" data-fsub="spend">Add spending</button></section>`; }

function goalHTML(){ const t0=todayStr(), b=curBud(), G=myDocs('goal').sort((a,c)=>(a.at||0)-(c.at||0)), open=G.filter(g=>!g.done), need=g=>{ const r=Math.max(0,g.target-(+g.saved||0)); if(!r||!g.due) return 0; return Math.ceil(r/Math.max(1,Math.ceil(dueDiff(g.due)/30))); };
  const card=g=>{ const sv=+g.saved||0, r=Math.max(0,g.target-sv), n=need(g);
    return `<section class="card" style="margin-bottom:14px"><div class="row" style="justify-content:space-between;align-items:center"><h2>🎯 ${esc(g.title)}</h2><button class="pdel" data-fdel="${g.id}" aria-label="Delete">🗑</button></div><div><b>${rs(sv)}</b> of ${rs(g.target)}${g.due?` · by ${pShort(g.due)}`:''}</div>${fbar(sv,g.target)}${g.done?'<p class="muted" style="margin:4px 0">✅ Bought</p>':r?`<small class="muted">${rs(r)} to go${n?` · save about <b>${rs(n)}</b> a month`:''}</small>`:'<p style="margin:4px 0">🎉 You have enough. Time to buy it!</p>'}<div class="row" style="gap:6px;margin-top:8px;flex-wrap:nowrap">${g.done?'':`<input id="gf-${g.id}" type="number" inputmode="decimal" placeholder="₹ put aside" aria-label="Amount to add" style="flex:1;min-width:0"><button class="btn small" data-gfund="${g.id}">Add</button>`}${sv>=g.target||g.done?`<button class="btn ghost small" data-gdone="${g.id}">${g.done?'Reopen':'Mark bought'}</button>`:''}</div></section>`; };
  const nm=open.reduce((a,g)=>a+need(g),0), sv=Math.round(freeInc(b)*savPct(b)/100);
  return `<section class="card" style="margin-bottom:14px"><h2>🎯 Big buys</h2><p class="muted" style="margin:4px 0">For things that cost more than one month’s fun money, like a canister filter. Put a little aside each month until you can buy it.</p>${nm?`<p style="margin:6px 0 0">Needed each month: <b>${rs(nm)}</b>${sv?` · your save budget: <b>${rs(sv)}</b>${nm>sv?' <span class="plate">(short by '+rs(nm-sv)+')</span>':''}`:''}</p>`:''}</section>`+
  (G.map(card).join('')||'')+
  `<section class="card" style="margin-bottom:14px"><h2>＋ New big buy</h2><div style="display:grid;gap:6px;margin-top:6px">${kin('gn','What (e.g. Canister filter)','maxlength="80"')}${kin('gt','Target ₹','inputmode="decimal"')}<input id="k-gd" type="date" data-pin="1" data-kin="gd" value="${esc(PK.gd)}" aria-label="Buy by (optional)"><small class="muted">Buy by (optional) lets the app work out a monthly amount.</small><button class="btn small" data-gadd>Start saving</button></div></section>`; }
function questHTML(){ const Q=myDocs('quest').sort((a,b)=>(a.done?1:0)-(b.done?1:0)||(a.at||0)-(b.at||0));
  const card=q=>{ const S=q.steps||[], dn=S.filter(x=>x.done).length, nx=S.find(x=>!x.done), bu=+q.budget||0, sp=+q.spent||0;
    return `<section class="card" style="margin-bottom:14px${q.done?';opacity:.65':''}"><div class="row" style="justify-content:space-between;align-items:center"><h2>${QI[q.type]||'🧭'} ${esc(q.title)}</h2><button class="pdel" data-fdel="${q.id}" aria-label="Delete">🗑</button></div>${nx?`<div>➡️ <b>Next:</b> ${esc(nx.t)}</div>`:S.length?'<div>✅ All steps done</div>':'<div class="muted">Add your first step below.</div>'}${S.length?fbar(dn,S.length)+`<small class="muted">${dn}/${S.length} steps</small>`:''}${S.map((x,i)=>`<div class="ptask${x.done?' done':''}"><button class="pchk" data-qtog="${q.id}|${i}" aria-label="Toggle step">${x.done?'☑':'☐'}</button><span class="ptxt">${esc(x.t)}</span><button class="pdel" data-qsdel="${q.id}|${i}" aria-label="Delete step">✕</button></div>`).join('')}<div class="row" style="gap:6px;margin-top:8px;flex-wrap:nowrap"><input id="qs-${q.id}" maxlength="100" placeholder="Add a step" aria-label="Add a step" style="flex:1;min-width:0"><button class="btn small" data-qstep="${q.id}">Add</button></div><div style="margin-top:10px"><b>💸 ${rs(sp)}</b>${bu?` of ${rs(bu)}${sp>bu?' · <span class="plate">over by '+rs(sp-bu)+'</span>':''}`:' spent'}${bu?fbar(sp,bu):''}<div class="row" style="gap:6px;margin-top:6px;flex-wrap:nowrap"><input id="qp-${q.id}" type="number" inputmode="decimal" placeholder="₹ spent" aria-label="Amount spent" style="flex:1;min-width:0"><button class="btn small" data-qspend="${q.id}">Add</button></div></div><button class="btn ghost small" data-qdone="${q.id}" style="margin-top:10px">${q.done?'Reopen':'Mark complete'}</button></section>`; };
  return (Q.map(card).join('')||`<section class="card" style="margin-bottom:14px"><h2>🧭 Quests &amp; projects</h2><p class="muted">Your research, college projects and side quests. Each one gets steps, a clear next step and a budget.</p></section>`)+
  `<section class="card" style="margin-bottom:14px"><h2>＋ New quest</h2><div style="display:grid;gap:6px;margin-top:6px">${kin('qn','Name (e.g. Herba-Dent research)','maxlength="80"')}<select data-kin="qy" aria-label="Type">${[['project','🧪 College project'],['research','🔬 Research'],['side','🧭 Side quest']].map(([k,n])=>`<option value="${k}"${PK.qy===k?' selected':''}>${n}</option>`).join('')}</select>${kin('qb','Budget ₹ (optional)','inputmode="decimal"')}<button class="btn small" data-qadd>Add quest</button></div></section>`; }

/* ---- bills & subscriptions, exam countdown ---- */
Object.assign(PK,{bn:'',ba:'',bf:'month',bd:'',en:'',ed:'',bk:'',bp:'',bt:'',bn2:'',vw:'',va:'',xt:'',xi:'📌',xs:'',xe:'',xd:'',xw:'',xp:'1',fc:'',pg:'',ps:''});
const CYC={month:1,quarter:3,half:6,year:12}, CYN={month:'Every month',quarter:'Every 3 months',half:'Every 6 months',year:'Every year'}, cyc=f=>CYC[f.freq]||1;
const billOn=f=>!f.once&&!f.closed&&!((+f.dues||0)>0&&(+f.paid||0)>=(+f.dues||0)), billsOn=()=>myDocs('bill').filter(billOn);
const billsM=()=>billsOn().reduce((a,f)=>a+(+f.amt||0)/cyc(f),0), freeInc=b=>Math.max(0,(+b.inc||0)+sumA(myDocs('gift').filter(f=>f.mo===b.mo)));
const billCost=f=>{ const c=cyc(f); return c===1?`${rs(f.amt)}/mo`:`${rs(Math.round(f.amt/c))}/mo <small class="muted">(${rs(f.amt)} every ${c} months)</small>`; };
const addCyc=(ds,n,c)=>{ const d=new Date(ds+'T12:00'), day=d.getDate(); d.setDate(1); d.setMonth(d.getMonth()+n*c); d.setDate(Math.min(day,new Date(d.getFullYear(),d.getMonth()+1,0).getDate())); return fmt(d); };
const inDays=n=>n<0?`${-n} day${n<-1?'s':''} ago`:n===0?'today':n===1?'tomorrow':`in ${n} days`;
async function addBill(){ const a=+PK.ba; if(!PK.bn.trim()||!(a>0)){ toast('Add a name and an amount'); return; }
  const fixed=PK.bt==='1', dues=fixed?Math.max(1,Math.round(+PK.bk||0)):0, paid=fixed?Math.max(0,Math.min(dues,Math.round(+PK.bp||0))):0;
  if(fixed&&!(+PK.bk>0)){ toast('How many payments in total?'); return; }
  const once=PK.bt==='o';
  await addDoc(collection(cref(),'fun'),{kind:'bill',by:me.uid,title:PK.bn.trim().slice(0,60),amt:a,freq:PK.bf,date:PK.bd||'',dues,paid,closed:false,at:Date.now(),...(once?{once:true,freq:'month',dues:0,paid:0,date:PK.bd||todayStr()}:{})}); PK.bn=PK.ba=PK.bd=PK.bk=PK.bp=''; PK.bt=''; if(once) toast('One-time bill added'); }
async function payBill(id,n,note){ const f=fun.find(x=>x.id===id); if(!f) return;
  if(f.once){ if(f.closed){ toast('Already paid'); return; } const td=todayStr(); await addDoc(collection(cref(),'fun'),{kind:'bpay',by:me.uid,bill:id,title:f.title,amt:+f.amt||0,n:1,mo:td.slice(0,7),date:td,note:'One-time',at:Date.now()}); await updateDoc(pRef(id),{closed:true,paid:1,paidOn:td}); toast('Marked paid'); return; } const left=(+f.dues||0)>0?Math.max(0,f.dues-(+f.paid||0)):99; n=Math.max(1,Math.min(left,Math.round(n)||1)); if(!left){ toast('Nothing left to pay on this one'); return; }
  const today=todayStr(), np=(+f.paid||0)+n, patch={paid:np}; if(f.date) patch.date=addCyc(f.date,n,cyc(f));
  await addDoc(collection(cref(),'fun'),{kind:'bpay',by:me.uid,bill:id,title:f.title,amt:(+f.amt||0)*n,n,mo:today.slice(0,7),date:today,note:note||'',at:Date.now()});
  await updateDoc(pRef(id),patch);
  toast(n>1?n+' payments marked paid':'Marked paid'+((+f.dues||0)>0?` · ${Math.max(0,f.dues-np)} left`:'')); }
async function undoBillPay(id){ const f=fun.find(x=>x.id===id), P=myDocs('bpay').filter(x=>x.bill===id&&!x.fc).sort((a,b)=>(b.at||0)-(a.at||0)); if(!f||!P.length){ toast('No payment to undo'); return; } const x=P[0];
  if(!confirm('Undo the last payment ('+rs(x.amt)+')?')) return; const patch={paid:Math.max(0,(+f.paid||0)-(x.n||1))}; if(f.once){ patch.closed=false; patch.paid=0; patch.paidOn=''; } else if(f.date) patch.date=addCyc(f.date,-(x.n||1),cyc(f)); await updateDoc(pRef(id),patch); await deleteDoc(pRef(x.id)); }
async function forecloseBill(id){ const f=fun.find(x=>x.id===id); if(!f) return; const left=(+f.dues||0)>0?Math.max(0,f.dues-(+f.paid||0)):0, inp=$('fc-'+id), amt=Math.max(0,+(inp&&inp.value)||left*(+f.amt||0));
  if(!confirm('Close “'+f.title+'” now'+(amt?' and record '+rs(amt)+' as paid':'')+'?')) return;
  await addDoc(collection(cref(),'fun'),{kind:'bpay',by:me.uid,bill:id,title:f.title,amt,n:left||1,mo:todayStr().slice(0,7),date:todayStr(),note:'Foreclosed',fc:true,at:Date.now()});
  await updateDoc(pRef(id),{closed:true,closedOn:todayStr(),closeAmt:amt,paid:(+f.dues||0)>0?f.dues:(+f.paid||0)}); bOpenB=''; toast('Closed. It no longer counts in your monthly bills'); }
let bOpenB='';
async function addExam(){ if(!PK.en.trim()||!PK.ed){ toast('Add the exam and its date'); return; } const x={kind:'exam',by:me.uid,title:PK.en.trim().slice(0,60),date:PK.ed,at:Date.now()}; PK.en=PK.ed=''; planSig=''; renderPlan(); toast('Exam added ✓');
  try{ await addDoc(collection(cref(),'fun'),x); }catch(e){ console.error(e); toast('Couldn’t save the exam. Check your connection and try again.'); } }
const exams=()=>myDocs('exam').filter(f=>dueDiff(f.date)>=0).sort(byDate);
function examLine(){ const X=exams().filter(f=>dueDiff(f.date)<=60).slice(0,2); return X.length?`<small class="muted" style="display:block;margin-top:8px">${X.map(f=>`🎓 ${esc(f.title)} · ${dueDiff(f.date)===0?'today':dueDiff(f.date)+' day'+(dueDiff(f.date)>1?'s':'')+' to go'}`).join('<br>')}</small>`:''; }
function examHTML(){ const X=exams();
  return `<section class="card" style="margin-bottom:14px"><h2>🎓 Exam countdown</h2>${X.map(f=>{ const n=dueDiff(f.date); return `<div class="ptask"><span class="ptxt"><b>${esc(f.title)}</b><br><small class="${n<=7?'plate':'muted'}">${n===0?'Today':n+' day'+(n>1?'s':'')+' to go'} · ${pShort(f.date)}</small></span><button class="pdel" data-fdel="${f.id}" aria-label="Delete exam">✕</button></div>`; }).join('')||'<p class="muted">No exams added yet.</p>'}<div style="display:grid;gap:6px;margin-top:8px">${kin('en','Exam (e.g. Genetics, internal 2)','maxlength="60"')}<input id="k-ed" type="date" data-pin="1" data-kin="ed" value="${esc(PK.ed)}" aria-label="Exam date"><button class="btn small" data-eadd>Add exam</button></div></section>`; }
function billsHTML(){ const all=myDocs('bill').sort((a,b)=>(a.date||'9')<(b.date||'9')?-1:1), B=all.filter(billOn), F=all.filter(f=>!f.once&&!billOn(f)), O=all.filter(f=>f.once), m=Math.round(billsM()), num='inputmode="decimal"', sel2='background:var(--me);color:#fff;border-color:var(--me)', fixed=PK.bt==='1', once=PK.bt==='o';
  const row=f=>{ const n=f.date?dueDiff(f.date):null, dues=+f.dues||0, pd=+f.paid||0, left=dues?Math.max(0,dues-pd):0, open=bOpenB===f.id, c=cyc(f);
    const lab=c===1?'mo':c===12?'yr':c+' mo';
    return `<div style="padding:8px 0;border-bottom:1px solid var(--line)"><div class="row" style="justify-content:space-between;gap:6px;flex-wrap:nowrap;align-items:flex-start"><span class="ptxt"><b>${esc(f.title)}</b> · ${rs(f.amt)}/${lab}${dues?`<br><small class="muted">${pd} of ${dues} paid · <b>${left} left</b> · ${rs(left*f.amt)} to go</small>`:''}${n===null?'':`<br><small class="${n<=3?'plate':'muted'}">Due ${inDays(n)} · ${pShort(f.date)}</small>`}</span><button class="btn small" data-bpay="${f.id}" aria-label="Mark this payment as paid">✓ Paid</button><button class="btn ghost small" data-bmore="${f.id}" aria-expanded="${open}" aria-label="More options" title="Pay ahead, foreclose, undo">⋯</button></div>${dues?fbar(pd,dues):''}${open?`<div style="display:grid;gap:8px;margin-top:8px;padding:8px;border:1px dashed var(--line);border-radius:10px"><div class="row" style="gap:6px;flex-wrap:nowrap;align-items:center"><input id="ba-${f.id}" type="number" ${num} placeholder="How many dues to pay ahead" aria-label="Dues to pay in advance" style="flex:1;min-width:0"><button class="btn small" data-bahead="${f.id}">Pay ahead</button></div><div class="row" style="gap:6px;flex-wrap:nowrap;align-items:center"><input id="fc-${f.id}" type="number" ${num} placeholder="${dues?'₹ to close it ('+rs(left*f.amt)+' left)':'₹ paid to close it'}" aria-label="Amount paid to close" style="flex:1;min-width:0"><button class="btn ghost small" data-bfc="${f.id}">Foreclose</button></div><div class="row" style="gap:6px"><button class="btn ghost small" data-bundo="${f.id}">↶ Undo last payment</button><button class="btn ghost small" data-fdel="${f.id}">🗑 Delete</button></div></div>`:''}</div>`; };
  const fin=f=>`<div class="ptask done"><span class="ptxt"><b>${esc(f.title)}</b> · ${rs(f.amt)}/${cyc(f)===1?'mo':cyc(f)+' mo'}<br><small class="muted">${f.closed?'Foreclosed'+(f.closedOn?' · '+pShort(f.closedOn):'')+(f.closeAmt?' · paid '+rs(f.closeAmt):''):'All '+f.dues+' paid ✓'}</small></span><button class="pdel" data-fdel="${f.id}" aria-label="Delete">✕</button></div>`;
  return `<section class="card" style="margin-bottom:14px"><h2>🔁 Bills, EMIs &amp; subscriptions</h2><p style="margin:4px 0"><b>${rs(m)}</b> a month · ${rs(m*12)} a year</p><p class="muted" style="margin:0">Spread per month, so a 3-month plan counts as a third each month. Finished EMIs stop counting.</p>${B.map(row).join('')||'<p class="muted">None yet. Add one below.</p>'}</section>`+(O.length?`<section class="card" style="margin-bottom:14px"><h2>1️⃣ One-time bills</h2><p class="muted" style="margin:0 0 4px">Only counted in the month they’re due. Tap ✓ Paid once it’s done.</p>${O.map(f=>{ const n=f.date?dueDiff(f.date):null; return `<div style="padding:8px 0;border-bottom:1px solid var(--line)" class="${f.closed?'done':''}"><div class="row" style="justify-content:space-between;gap:6px;flex-wrap:nowrap;align-items:flex-start"><span class="ptxt"><b>${esc(f.title)}</b> · ${rs(f.amt)}<br><small class="${!f.closed&&n!==null&&n<=3?'plate':'muted'}">${f.closed?'Paid ✓'+(f.paidOn?' · '+pShort(f.paidOn):''):'Due '+(n===null?'':inDays(n)+' · ')+pShort(f.date)}</small></span>${f.closed?`<button class="btn ghost small" data-bundo="${f.id}">↶ Undo</button>`:`<button class="btn small" data-bpay="${f.id}" aria-label="Mark as paid">✓ Paid</button>`}<button class="pdel" data-fdel="${f.id}" aria-label="Delete">✕</button></div></div>`; }).join('')}</section>`:'')+
  (F.length?`<section class="card" style="margin-bottom:14px"><h2>✅ Finished &amp; closed</h2>${F.map(fin).join('')}</section>`:'')+
  `<section class="card" style="margin-bottom:14px"><h2>＋ Add one</h2><div style="display:grid;gap:6px;margin-top:6px">${kin('bn','Name (e.g. YouTube Premium, phone EMI)','maxlength="60"')}${kin('ba',once?'₹ amount':'₹ amount each payment','inputmode="decimal"')}${once?'':`<select data-kin="bf" aria-label="How often">${Object.keys(CYN).map(k=>`<option value="${k}"${PK.bf===k?' selected':''}>${CYN[k]}</option>`).join('')}</select>`}<div class="chips"><button class="chip" data-btog="0" aria-pressed="${!fixed&&!once}" style="${!fixed&&!once?sel2:''}">Keeps going</button><button class="chip" data-btog="1" aria-pressed="${fixed}" style="${fixed?sel2:''}">Fixed dues (EMI)</button><button class="chip" data-btog="o" aria-pressed="${once}" style="${once?sel2:''}">One time</button></div>${fixed?`<div class="row" style="gap:6px;flex-wrap:nowrap">${kin('bk','Total dues','inputmode="numeric" style="flex:1;min-width:0"')}${kin('bp','Already paid','inputmode="numeric" style="flex:1;min-width:0"')}</div>`:''}<input id="k-bd" type="date" data-pin="1" data-kin="bd" value="${esc(PK.bd)}" aria-label="${once?'Due date (optional)':'Next due date (optional)'}"><small class="muted">${once?'One-time bill: pick the day it’s due (today if you leave it empty). It only counts in that month.':''} ${once?'':'Next due date is optional. Tap ✓ Paid each time you pay and it moves to the next due date. ⋯ lets you pay several ahead or foreclose.'}</small><button class="btn small" data-badd>Add</button></div></section>`; }

/* ---- energy check-in (from the paper tracker): one tap 1-5, T = tense, levers, day graph, patterns ---- */
Object.assign(PK,{et:'',eb:''});
let enOff=0;
const LV=[['C','☕ Caffeine'],['PT','🌿 Peppermint'],['CT','🍵 Chamomile'],['CS','🥶 Cold shower'],['WS','🚿 Warm shower'],['W','🚶 5-min walk'],['N','😴 Nap'],['L','☀️ Sunlight'],['S','🤲 Salah / dhikr']], LVN=Object.fromEntries(LV), ENL=['','drained','sluggish','okay','alert','buzzing'];
const enDay=()=>pdate(todayStr(),enOff), hrs=ts=>{ const d=new Date(ts); return d.getHours()+d.getMinutes()/60; }, tm=ts=>new Date(ts).toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'});
const enEntries=ds=>myDocs('en').filter(f=>f.date===ds).sort((a,b)=>a.ts-b.ts), enDayDoc=ds=>myDocs('enday').find(f=>f.date===ds)||{};
async function logEn(v,lv){ const tense=!!(v&&PK.et); if(v) PK.et=''; await addDoc(collection(cref(),'fun'),{kind:'en',by:me.uid,date:todayStr(),ts:Date.now(),v:v||0,t:tense,lv:lv?[lv]:[],at:Date.now()}); }
async function saveEnDay(patch){ const ds=enDay(), d=enDayDoc(ds); if(d.id) await updateDoc(pRef(d.id),patch); else await addDoc(collection(cref(),'fun'),{kind:'enday',by:me.uid,date:ds,at:Date.now(),...patch}); }
function enQuick(){ const L=enEntries(todayStr()).filter(f=>f.v).pop();
  return `<div class="row" style="gap:6px;margin-top:10px;align-items:center;flex-wrap:wrap"><span class="muted">⚡ Energy</span>${[1,2,3,4,5].map(n=>`<button class="btn ghost small" data-env="${n}" aria-label="Energy ${n}, ${ENL[n]}">${n}</button>`).join('')}<button class="btn ${PK.et?'':'ghost '}small" data-etog aria-label="Tense or anxious">T</button></div>${L?`<small class="muted">Last: ${L.v} (${ENL[L.v]}) at ${tm(L.ts)}${L.t?' · tense':''}</small>`:''}`; }
function enPatterns(){ const all=myDocs('en').filter(f=>f.date>=pdate(todayStr(),-14)).sort((a,b)=>a.ts-b.ts), R=all.filter(f=>f.v), sl=Array.from({length:12},()=>[]);
  R.forEach(f=>sl[Math.min(11,Math.floor(hrs(f.ts)/2))].push(f.v));
  const rows=sl.map((a,i)=>a.length?`<div class="row" style="gap:8px;flex-wrap:nowrap;align-items:center;margin:4px 0"><span style="width:52px;font-size:13px">${i*2}–${i*2+2}</span><div style="flex:1;height:8px;border-radius:6px;background:var(--line)"><div style="height:100%;width:${Math.round(a.reduce((x,y)=>x+y,0)/a.length/5*100)}%;border-radius:6px;background:var(--me)"></div></div><small class="muted" style="width:62px;text-align:right">${(a.reduce((x,y)=>x+y,0)/a.length).toFixed(1)} · ${a.length}×</small></div>`:'').join('');
  const eff={}; all.filter(f=>(f.lv||[]).length).forEach(f=>{ const b=R.filter(r=>r.ts<f.ts&&r.ts>=f.ts-72e5).pop(), a=R.find(r=>r.ts>=f.ts+18e5&&r.ts<=f.ts+72e5); if(b&&a) f.lv.forEach(c=>(eff[c]=eff[c]||[]).push(a.v-b.v)); });
  const E=Object.entries(eff).filter(([,d])=>d.length>=2).map(([c,d])=>{ const m=d.reduce((x,y)=>x+y,0)/d.length; return `<div style="margin:4px 0">${esc(LVN[c]||c)}: <b>${m>0?'+':''}${m.toFixed(1)}</b> <small class="muted">avg over ${d.length} times</small></div>`; }).join('');
  return `<section class="card" style="margin-bottom:14px"><h2>📈 Your patterns</h2><p class="muted" style="margin:4px 0">Last 14 days, average energy by time of day.</p>${rows||'<p class="muted">Log a few ratings and your pattern shows up here.</p>'}<h3 class="muted" style="margin:12px 0 2px;font-size:14px">What seems to lift or drop you</h3>${E||'<p class="muted" style="margin:4px 0">Rate before a lever, then again 30–90 minutes after. It needs 2 or more tries per lever.</p>'}<p class="muted" style="margin:10px 0 0;font-size:13px">Small samples, so compare and don’t judge. Tired all the time despite enough rest? Mention it to a doctor.</p></section>`; }
/* ---- energy score: measured from what you actually got done, the energy you logged, and your sleep ---- */
const ES_W={out:.5,en:.3,sl:.2};
function cycleDayOn(uid,ds){
  const R=logicalRanges(periodRanges(uid)).filter(r=>r.f<=ds); if(!R.length) return null;
  const last=R[R.length-1], day=dayGap(last.f,ds)+1, S=periodStats(uid);
  if(day<1||day>60) return null;
  return {day,cyc:S.cyc,late:!!(S.cyc&&day>S.cyc+2),start:last.f};
}
function outputOn(uid,ds){
  let plan=0, done=0;
  fun.forEach(f=>{ if(f.by!==uid) return;
    if(f.kind==='task'){ const dn=!!f.done&&(f.doneOn?f.doneOn===ds:f.date===ds), pl=f.date===ds||f.doneOn===ds; if(pl){ plan++; if(dn) done++; } }
    else if(f.kind==='chore'){ const sc=(f.sched||[]).includes(ds), dn=(f.ld||[]).includes(ds); if(sc||dn){ plan++; if(dn) done++; } }
    else if(f.kind==='class'&&f.date===ds){ plan++; if(f.done) done++; } });
  hOf(uid).filter(x=>x.start<=ds).forEach(x=>{ plan++; if(logs.has(logKey(x.id,uid,ds))) done++; });
  return {plan,done};
}
function energyScore(uid,ds,noOut){
  const O=outputOn(uid,ds), E=fun.filter(f=>f.kind==='en'&&f.by===uid&&f.date===ds&&f.v), sl=sleepDoc(uid,ds), hrs=sl&&Number(sl.hours)||0;
  const c={};
  if(O.plan>0&&!noOut) c.out=Math.round((0.6*(O.done/O.plan)+0.4*Math.min(1,O.done/6))*100);
  if(E.length) c.en=Math.round((E.reduce((a,f)=>a+f.v,0)/E.length-1)/4*100);
  if(hrs) c.sl=Math.round(Math.min(1,hrs/SLEEP_TARGET)*100);
  const keys=Object.keys(c); if(!keys.length) return null;
  const wsum=keys.reduce((a,k)=>a+ES_W[k],0), score=Math.round(keys.reduce((a,k)=>a+c[k]*ES_W[k],0)/wsum);
  return {score,c,O,n:E.length,hrs};
}
const esLabel=n=>n>=80?'Strong':n>=60?'Steady':n>=40?'Lowish':'Very low';

/* ---- reports: your energy against your cycle, so you can plan ahead ---- */
function cycleDayAt(uid,d){
  const R=logicalRanges(periodRanges(uid)), past=R.filter(r=>r.f<=d); if(!past.length) return null;
  const S=periodStats(uid); let day=dayGap(past[past.length-1].f,d)+1;
  if(!R.find(r=>r.f>d)&&d>todayStr()&&S.cyc&&day>S.cyc) day=((day-1)%S.cyc)+1;
  return day>=1&&day<=60?day:null;
}
function dayVal(uid,d){
  const ed=fun.find(f=>f.kind==='enday'&&f.by===uid&&f.date===d); if(ed&&typeof ed.sc==='number') return ed.sc;
  const S=energyScore(uid,d,d<pdate(todayStr(),-7)); return S?S.score:null;
}
/* a day's score is saved once it is over, because finished tasks are cleaned up after 7 days and old habit ticks drop out */
function snapScores(){
  if(!me||!funLoaded) return; const t=todayStr();
  for(let i=1;i<=7;i++){ const d=pdate(t,-i), S=energyScore(me.uid,d); if(!S) continue; const ed=enDayDoc(d); if(typeof ed.sc==='number') continue;
    try{ if(ed.id) updateDoc(pRef(ed.id),{sc:S.score}); else addDoc(collection(cref(),'fun'),{kind:'enday',by:me.uid,date:d,at:Date.now(),sc:S.score}); }catch(e){} }
}
const avgOf=a=>a.length?a.reduce((x,y)=>x+y,0)/a.length:0;
let ECR={k:'',v:null};
function cycleModel(uid){
  const td=todayStr(), R=logicalRanges(periodRanges(uid)), k=td+'|'+fun.length+'|'+JSON.stringify(R); if(ECR.k===k) return ECR.v;
  const H={}, cur=R.filter(r=>r.f<=td).length-1, from=pdate(td,-180), all=[];
  for(let d=R.length&&R[0].f>from?R[0].f:from; d<td; d=pdate(d,1)){ const v=dayVal(uid,d); if(v==null) continue; if(d>=pdate(td,-60)) all.push(v);
    const day=cycleDayAt(uid,d), ci=R.filter(r=>r.f<=d).length-1; if(!day||ci<0||ci===cur) continue; (H[day]=H[day]||[]).push({v,ci}); }
  const base=avgOf(all), cycles=new Set(Object.values(H).flat().map(x=>x.ci)).size;
  const fc=day=>{ if(!day) return null; const W=[day-1,day,day+1].flatMap(n=>H[n]||[]), n=new Set(W.map(x=>x.ci)).size; if(n<2) return null; const m=avgOf(W.map(x=>x.v)); return {m:Math.round(m),diff:Math.round(m-base),n}; };
  ECR={k,v:{base:Math.round(base),has:all.length>=5,cycles,fc}}; return ECR.v;
}
const fcMark=f=>!f?'·':f.diff<=-10?'▼':f.diff>=10?'▲':'●';
function planAdvice(f){
  if(!f) return '';
  if(f.diff<=-10) return `Plan lighter: pick 2–3 must-dos, move heavy or boring tasks to a stronger day, and protect your sleep tonight.`;
  if(f.diff>=10) return `A good day to put your hardest task first, and maybe move something heavy here.`;
  return `About your usual, so plan as normal.`;
}
function energyReportHTML(){
  const uid=me.uid, td=todayStr(), M=cycleModel(uid), day=cycleDayAt(uid,td), S0=periodStats(uid), f=M.fc(day);
  let out='';
  // cycle forecast
  if(!periodRanges(uid).length) out+=`<p class="muted" style="margin:4px 0">Log a couple of periods and I’ll match your energy to your cycle day.</p>`;
  else if(!day) out+=`<p class="muted" style="margin:4px 0">It’s been a long time since your last logged period, so I can’t place today in your cycle.</p>`;
  else {
    out+=`<p style="margin:4px 0"><b>Today is cycle day ${day}.</b></p>`;
    out+=f?`<p style="margin:4px 0">${f.n} of your past cycles had check-ins around this day. Your score averaged <b>${f.m}</b>, which is ${f.diff===0?'right at':Math.abs(f.diff)+(f.diff>0?' points above':' points below')} your usual ${M.base}.</p><p style="margin:4px 0">${planAdvice(f)}</p>`
      :`<p class="muted" style="margin:4px 0">${M.cycles<2?`Not enough history yet. I need check-ins across at least 2 cycles, and I have ${M.cycles}. Keep logging and this fills in.`:'Not enough check-ins around this day in your past cycles yet.'}</p>`;
    // look ahead
    const days=Array.from({length:7},(_,i)=>pdate(td,i)), cells=days.map(d=>{ const n=cycleDayAt(uid,d), x=M.fc(n); return `<div style="flex:1;text-align:center;min-width:0"><small class="muted" style="font-size:10px">${new Date(d+'T12:00').toLocaleDateString(undefined,{weekday:'short'})}</small><div style="font-size:16px;color:${!x?'var(--muted,#999)':x.diff<=-10?'#e0586b':x.diff>=10?'#3aa57a':'inherit'}">${fcMark(x)}</div><small class="muted" style="font-size:10px">${n?'d'+n:'–'}</small></div>`; }).join('');
    out+=`<h3 class="muted" style="margin:12px 0 2px;font-size:14px">Next 7 days</h3><div class="row" style="gap:2px;flex-wrap:nowrap">${cells}</div><small class="muted">▼ usually lower · ● about usual · ▲ usually higher · · not enough history. Based on your own past cycles.</small>`;
    const nx=S0.next&&dayGap(td,S0.next)>=0&&dayGap(td,S0.next)<=10?`<p class="muted" style="margin:8px 0 0">Your next period is expected around ${pShort(S0.next)} (${perIn(dayGap(td,S0.next))}).</p>`:''; out+=nx;
  }
  // weekly look
  const W=Array.from({length:7},(_,i)=>pdate(td,i-6)), P=Array.from({length:7},(_,i)=>pdate(td,i-13)), sc=a=>a.map(d=>dayVal(uid,d)).filter(v=>v!=null);
  const a=sc(W), b=sc(P), en=W.flatMap(d=>enEntries(d).filter(f=>f.v).map(f=>f.v)), sl=W.map(d=>{ const x=sleepDoc(uid,d); return x&&Number(x.hours)||0; }).filter(Boolean);
  let wk='';
  if(a.length){ const m=Math.round(avgOf(a)); wk+=`<p style="margin:4px 0">Score averaged <b>${m}</b> over ${a.length} day${a.length>1?'s':''}${b.length?`, ${Math.round(avgOf(b))>m?'down':Math.round(avgOf(b))<m?'up':'level'} from ${Math.round(avgOf(b))} the week before`:''}.</p>`;
    if(en.length) wk+=`<p style="margin:4px 0">Logged energy averaged <b>${avgOf(en).toFixed(1)}</b> out of 5 across ${en.length} check-ins.</p>`;
    if(sl.length) wk+=`<p style="margin:4px 0">Sleep averaged <b>${avgOf(sl).toFixed(1)}h</b>.</p>`;
    const good=[],low=[]; Array.from({length:30},(_,i)=>pdate(td,-i-1)).forEach(d=>{ const x=sleepDoc(uid,d), v=dayVal(uid,d), h=x&&Number(x.hours)||0; if(!h||v==null) return; (h>=SLEEP_TARGET?good:low).push(v); });
    if(good.length>=3&&low.length>=3) wk+=`<p style="margin:4px 0">Over the last month, on days after ${SLEEP_TARGET}h+ sleep your score averaged <b>${Math.round(avgOf(good))}</b>, against <b>${Math.round(avgOf(low))}</b> after less.</p>`;
    const hr=Array.from({length:12},()=>[]); Array.from({length:30},(_,i)=>pdate(td,-i)).forEach(d=>enEntries(d).filter(f=>f.v).forEach(f=>hr[Math.min(11,Math.floor(hrs(f.ts)/2))].push(f.v)));
    const bt=hr.map((x,i)=>({i,n:x.length,m:avgOf(x)})).filter(x=>x.n>=3).sort((x,y)=>y.m-x.m)[0];
    if(bt) wk+=`<p style="margin:4px 0">Your best window lately is <b>${bt.i*2}:00–${bt.i*2+2}:00</b> (average ${bt.m.toFixed(1)}). Put your hardest work there.</p>`;
  } else wk=`<p class="muted" style="margin:4px 0">Nothing logged in the last 7 days yet.</p>`;
  return `<section class="card" style="margin-bottom:14px"><h2>📅 Energy &amp; cycle report</h2>${out}<h3 class="muted" style="margin:14px 0 2px;font-size:14px">Last 7 days</h3>${wk}<small class="muted" style="display:block;margin-top:8px">These are patterns in your own data and they can be wrong, especially early on. Use them to plan, not to predict. If you’re worn out all the time or your cycle changes a lot, mention it to a doctor.</small></section>`;
}
function energyScoreHTML(ds){
  const S=energyScore(me.uid,ds); if(!S) return `<section class="card" style="margin-bottom:14px"><h2>🎯 Energy score</h2><p class="muted" style="margin:4px 0 0">Your score builds from what you get done, the energy you log and your sleep. Tick a task, habit or chore, or log a rating, and it appears here.</p></section>`;
  const bar=(ic,t,v,sub)=>`<div class="row" style="gap:8px;flex-wrap:nowrap;align-items:center;margin:6px 0"><span style="width:96px;font-size:13px">${ic} ${t}</span><div style="flex:1;height:8px;border-radius:6px;background:var(--line)">${v==null?'':`<div style="height:100%;width:${v}%;border-radius:6px;background:var(--me)"></div>`}</div><small class="muted" style="width:92px;text-align:right">${sub}</small></div>`;
  const days=Array.from({length:7},(_,i)=>pdate(ds,i-6)), tr=days.map(d=>{ const x=energyScore(me.uid,d); return `<div style="flex:1;text-align:center"><div style="height:44px;display:flex;align-items:flex-end;justify-content:center"><div style="width:70%;height:${x?Math.max(4,x.score*0.44):2}px;border-radius:4px;background:${x?'var(--me)':'var(--line)'};opacity:${d===ds?1:.55}"></div></div><small class="muted" style="font-size:10px">${x?x.score:'–'}</small><br><small class="muted" style="font-size:10px">${new Date(d+'T12:00').toLocaleDateString(undefined,{weekday:'narrow'})}</small></div>`; }).join('');
  return `<section class="card" style="margin-bottom:14px"><h2>🎯 Energy score</h2><div style="display:flex;align-items:baseline;gap:8px;margin:4px 0"><b style="font-size:34px">${S.score}</b><span class="muted">/ 100 · ${esLabel(S.score)}</span></div>
  ${bar('✅','Done',S.c.out,S.O.plan?`${S.O.done} of ${S.O.plan}`:'nothing planned')}${bar('⚡','Logged',S.c.en,S.n?`${S.n} check-in${S.n>1?'s':''}`:'none yet')}${bar('😴','Sleep',S.c.sl,S.hrs?`${Math.round(S.hrs*10)/10}h`:'not logged')}
  <small class="muted" style="display:block;margin-top:6px">Half is what you completed (tasks, habits, chores, classes), 30% is the energy you logged and 20% is sleep. Anything missing is left out, not counted as zero.</small>
  <div class="row" style="gap:4px;flex-wrap:nowrap;margin-top:10px">${tr}</div></section>`;
}
function enHTML(){ const t0=todayStr(), ds=enDay(), isT=ds===t0, sl=sleepDoc(me.uid,ds), t12=x=>new Date('2000-01-01T'+x).toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'}), E=enEntries(ds), R=E.filter(f=>f.v), D=enDayDoc(ds), cy=cycleDayOn(me.uid,ds), nb=PK.eb.length, sug=[4,3,2,2,1][nb];
  const X=h=>22+h/24*310, Y=v=>10+(5-v)/4*116, f1=n=>n.toFixed(1), pts=R.map(f=>[X(hrs(f.ts)),Y(f.v),f]);
  const svg=`<svg viewBox="0 0 340 152" style="width:100%;height:auto" role="img" aria-label="Energy through the day">${[1,2,3,4,5].map(v=>`<line x1="22" x2="332" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--line)"/><text x="16" y="${Y(v)+3}" font-size="9" text-anchor="end" fill="currentColor" opacity=".6">${v}</text>`).join('')}${[0,4,8,12,16,20,24].map(h=>`<text x="${X(h)}" y="150" font-size="9" text-anchor="middle" fill="currentColor" opacity=".6">${h}</text>`).join('')}${pts.length>1?`<polyline points="${pts.map(q=>f1(q[0])+','+f1(q[1])).join(' ')}" fill="none" stroke="var(--me)" stroke-width="2"/>`:''}${pts.map(([x,y,f])=>`<circle cx="${f1(x)}" cy="${f1(y)}" r="4" fill="var(--me)"/>${f.t?`<text x="${f1(x)}" y="${f1(y-7)}" font-size="10" font-weight="700" text-anchor="middle" fill="#e0457b">T</text>`:''}`).join('')}${E.filter(f=>(f.lv||[]).length).map(f=>`<text x="${f1(X(hrs(f.ts)))}" y="140" font-size="9" text-anchor="middle" fill="currentColor">${f.lv[0]}</text>`).join('')}</svg>`;
  return `<section class="card" style="margin-bottom:14px"><div class="row" style="justify-content:space-between;align-items:center"><button class="btn ghost small" data-emo="-1" aria-label="Previous day">‹</button><div style="text-align:center"><b>${isT?'Today':pDay(ds)}</b>${isT?'':`<div><button class="btn ghost small" data-emo="0" style="margin-top:4px">Back to today</button></div>`}</div><button class="btn ghost small" data-emo="1" aria-label="Next day"${isT?' disabled':''}>›</button></div></section>`+
  energyScoreHTML(ds)+
  (isT?energyReportHTML():'')+
  (isT?enStatusHTML():'')+
  (isT?`<section class="card" style="margin-bottom:14px"><h2>⚡ How’s your energy right now?</h2><div class="dchips" style="grid-template-columns:repeat(5,1fr);margin-top:8px">${[1,2,3,4,5].map(n=>`<button class="dchip" data-env="${n}" aria-label="Energy ${n}, ${ENL[n]}" style="height:48px;font-size:18px">${n}</button>`).join('')}</div><div class="dchips" style="grid-template-columns:repeat(5,1fr);margin-top:4px">${[1,2,3,4,5].map(n=>`<small class="muted" style="text-align:center;font-size:11px">${ENL[n]}</small>`).join('')}</div><button class="btn ${PK.et?'':'ghost '}small" data-etog style="margin-top:10px">T · tense or anxious${PK.et?' ✓':''}</button><p class="muted" style="margin:6px 0 0;font-size:13px">Turn T on first if you feel tense, then tap your number.</p>
  <details style="margin-top:10px"><summary class="muted">Not sure? Quick body check</summary><div style="margin-top:6px">${['eyes heavy or dry','yawning or slumping','brain foggy','hard to start a boring task'].map((x,i)=>`<div class="ptask"><button class="pchk" data-ebody="${i}" aria-label="${x}">${PK.eb.includes(i)?'☑':'☐'}</button><span class="ptxt">${x}</span></div>`).join('')}<p style="margin:6px 0 0">More ticks means a lower number. Suggests about <b>${sug}</b>. Sad but wide awake is still a 4.</p></div></details></section>`+
  `<section class="card" style="margin-bottom:14px"><h2>🧪 Log a lever</h2><p class="muted" style="margin:4px 0 8px">Tap when you do one. It’s stamped with the time.</p><div class="row" style="gap:6px;flex-wrap:wrap">${LV.map(([c,n])=>`<button class="btn ghost small" data-elv="${c}" aria-label="Log ${n}">${n}</button>`).join('')}</div></section>`:'')+
  `<section class="card" style="margin-bottom:14px"><h2>Your day</h2>${svg}<small class="muted">Hours of the day along the bottom. T marks a tense moment, letters mark levers.</small></section>`+
  `<section class="card" style="margin-bottom:14px"><div class="row" style="gap:6px;flex-wrap:nowrap"><div style="flex:1;min-width:0"><small class="muted">Sleep (from your Sleep tab)</small><div>${sl?`${sleepBlocks(sl).map(x=>`${t12(x.bed)} → ${t12(x.wake)}`).join(', ')} · ${sl.hours}h`:'<span class="muted">Not logged yet</span>'}</div></div><div style="flex:1;min-width:0"><small class="muted">Cycle day (automatic)</small><div>${cy?`<b>Day ${cy.day}</b>${cy.cyc?` <span class="muted">of about ${cy.cyc}</span>`:''}${cy.late?' <small class="muted">· later than usual</small>':''}`:`<span class="muted">${periodRanges(me.uid).length?'Too long since your last period to count':'Log a period to start counting'}</span>`}</div></div></div><textarea data-eday="note" rows="2" placeholder="Notes for the day" aria-label="Notes" style="width:100%;margin-top:8px">${esc(D.note||'')}</textarea>${E.map(f=>`<div class="ptask"><span class="ptxt"><b>${tm(f.ts)}</b> ${f.v?`${f.v} · ${ENL[f.v]}${f.t?' · tense':''}`:''}${(f.lv||[]).map(c=>' '+esc(LVN[c]||c)).join('')}</span><button class="pdel" data-fdel="${f.id}" aria-label="Delete">✕</button></div>`).join('')}</section>`+enPatterns(); }
async function addDeadline(){ const t=PD.dt.trim(); if(!t||!PD.dd){ toast('Add a title and a date'); return; }
  const d={kind:'deadline',by:me.uid,title:t.slice(0,120),course:PD.dc.trim().slice(0,60),date:PD.dd,done:false,doneOn:null,at:Date.now()}; PD.dt=PD.dc=PD.dd=''; calSel=''; planSig=''; renderPlan(); toast('Deadline added ✓');
  try{ await addDoc(collection(cref(),'fun'),d); }catch(e){ console.error(e); toast('Couldn’t save the deadline. Check your connection and try again.'); } }
async function addChore(area,title,mins,day){ title=(title||'').trim(); if(!title) return;
  if(!mins){ const p=parseMins(title); if(p&&p.text){ title=p.text; mins=p.n; } }
  mins=Number(mins)>0?Number(mins):0;
  try{ const r=await addDoc(collection(cref(),'fun'),{kind:'chore',by:me.uid,area,title:title.slice(0,80),sched:day?[day]:[],ld:[],at:Date.now(),...(mins?{mins}:{})}); if(!day) chOpen=r.id; }catch(e){ console.error(e); toast('Couldn’t save that. Check your connection and try again.'); } planSig=''; renderPlan(); }
const pTaskRow=f=>`<div class="ptask${f.done?' done':''}"><button class="pchk" data-ptog="${f.id}" aria-label="${f.done?'Mark as not done':'Mark as done'}">${f.done?'☑':'☐'}</button><span class="ptxt">${esc(f.text)}${f.from&&f.date&&f.from!==f.date?` <small class="muted">↪ from ${pShort(f.from)}</small>`:''}${f.mins?` <small class="muted">· ${fmtMins(f.mins)}</small>`:''}</span><button class="pmv" data-pmin="${f.id}" aria-label="Set how long it takes" title="How long?">⏱</button>${f.date?'':`<button class="pmv" data-ptoday="${f.id}" aria-label="Move to today" title="Move to today">📅</button>`}<button class="pdel" data-pdel="${f.id}" aria-label="Delete">✕</button></div>`;
const pAddRow=(sc,date,ph)=>`<div class="row" style="gap:6px;margin-top:8px"><input id="pin${sc}-${date||'errand'}" data-pin="1" maxlength="200" placeholder="${ph}" aria-label="${ph}" style="flex:1;min-width:0">${minSel('pmin')}<button class="btn small" data-padd="${date}">Add</button></div>`;
/* ---------- my routines: simple weekly targets (e.g. "Publish 2 KDP planners"), counted per week ---------- */
const rWk=()=>'w'+planWeek()[0].replace(/-/g,'');
function routinesHTML(){
  const R=myDocs('routine').sort((a,b)=>(a.at||0)-(b.at||0)), wk=rWk();
  const row=f=>{ const n=(f.counts||{})[wk]||0, t=f.target||1, pc=Math.min(100,Math.round(n/t*100)), ok=n>=t;
    return `<div style="margin:12px 0"><div class="row" style="justify-content:space-between;align-items:center;gap:8px;flex-wrap:nowrap"><b style="min-width:0">${esc(f.title)}${ok?' ✓':''}</b><span style="white-space:nowrap">${n} / ${t}</span></div>
      <div style="height:8px;border-radius:6px;background:var(--line);margin:6px 0"><div style="height:100%;width:${pc}%;border-radius:6px;background:${ok?'#1f9d8f':'var(--me)'}"></div></div>
      <div class="row" style="gap:6px;align-items:center"><button class="btn small" data-rinc="${f.id}|1" aria-label="Add one: ${esc(f.title)}">+1</button><button class="btn ghost small" data-rinc="${f.id}|-1" aria-label="Take one away: ${esc(f.title)}">−1</button>${ok?'<small class="muted">Done for this week 🎉</small>':`<small class="muted">${t-n} to go</small>`}<span style="flex:1"></span><button class="pdel" data-rdel="${f.id}" aria-label="Delete routine">🗑</button></div></div>`; };
  return `<section class="card" style="margin-bottom:14px"><h2>🔁 My routines</h2><p class="muted" style="margin:4px 0 0">Things you want to do a set number of times each week. Tap +1 when you do one. It starts fresh every Monday.</p>
    ${R.length?R.map(row).join(''):'<p class="muted" style="margin:10px 0 0">No routines yet. Add one below, like “Publish KDP planners” 2 times a week.</p>'}
    <div style="display:grid;gap:6px;margin-top:12px;border-top:1px solid var(--line);padding-top:12px">${kin('rt','New routine, e.g. Email 5 people','maxlength="60"')}<div class="row" style="gap:6px;flex-wrap:nowrap"><select data-kin="rn" aria-label="Times per week" style="flex:1">${[1,2,3,4,5,6,7,10,14,20].map(n=>`<option value="${n}"${+PK.rn===n?' selected':''}>${n} time${n>1?'s':''} a week</option>`).join('')}</select><button class="btn small" data-radd>Add routine</button></div></div></section>`; }
async function addRoutine(){ const title=(PK.rt||'').trim(); if(!title){ toast('Type what the routine is first'); return; }
  try{ await addDoc(collection(cref(),'fun'),{kind:'routine',by:me.uid,title:title.slice(0,60),target:Math.max(1,+PK.rn||1),counts:{},at:Date.now()}); PK.rt=''; planSig=''; renderPlan(); toast('Routine added 🔁'); }
  catch(e){ console.error(e); toast('Couldn’t save that. Check your connection and try again.'); } }
async function bumpRoutine(id,d){ const f=fun.find(x=>x.id===id); if(!f||f.by!==me.uid) return; const wk=rWk(), n=Math.max(0,((f.counts||{})[wk]||0)+d);
  try{ await updateDoc(pRef(id),{['counts.'+wk]:n}); if(d>0&&n===(f.target||1)) toast('Routine done for this week 🎉'); }catch(e){ console.error(e); toast('Couldn’t save that. Try again.'); } }
function planBind(root){
  root.querySelectorAll('[data-ptog]').forEach(b=>b.onclick=()=>{ const f=fun.find(x=>x.id===b.dataset.ptog); if(f) updateDoc(pRef(f.id),{done:!f.done,doneOn:f.done?null:todayStr()}); });
  root.querySelectorAll('[data-pdel]').forEach(b=>b.onclick=()=>deleteDoc(pRef(b.dataset.pdel)));
  root.querySelectorAll('[data-pmin]').forEach(b=>b.onclick=()=>{ const f=fun.find(x=>x.id===b.dataset.pmin); if(!f) return; const v=prompt('About how many minutes will this take? (leave empty to clear)',f.mins||''); if(v===null) return; const n=Math.max(0,Math.min(720,Math.round(Number(v)||0))); updateDoc(pRef(f.id),{mins:n||null}); });
  root.querySelectorAll('[data-ptoday]').forEach(b=>b.onclick=()=>updateDoc(pRef(b.dataset.ptoday),{date:todayStr()}));
  root.querySelectorAll('[data-padd]').forEach(b=>{ const inp=b.parentElement.querySelector('input'); const go=()=>{ const v=inp.value.trim(); if(!v) return; const sel=b.parentElement.querySelector('select'); const mn=sel?Number(sel.value):0; inp.value=''; if(sel) sel.value='0'; addTask(v,b.dataset.padd||null,mn); }; b.onclick=go; inp.onkeydown=e=>{ if(e.key==='Enter'){ e.preventDefault(); go(); } }; });
  root.querySelectorAll('[data-pcarry]').forEach(b=>b.onclick=()=>{ const n=carryLate(); if(n) toast('↪ '+n+' moved to today'); });
  root.querySelectorAll('[data-pclear]').forEach(b=>b.onclick=()=>myTasks().filter(f=>!f.date&&f.done).forEach(f=>deleteDoc(pRef(f.id))));
  root.querySelectorAll('[data-pwk]').forEach(b=>b.onclick=()=>{ planWk=b.dataset.pwk==='0'?0:planWk+(+b.dataset.pwk); renderPlan(); });
  root.querySelectorAll('[data-ptab]').forEach(b=>b.onclick=()=>{ planTab=b.dataset.ptab; calSel=''; renderPlan(); $('planmodal').scrollTop=0; });
  root.querySelectorAll('[data-calopen]').forEach(b=>b.onclick=()=>{ const k=b.dataset.calopen; calOpen[k]=!calOpen[k]; renderPlan(); });
  root.querySelectorAll('[data-cal]').forEach(b=>b.onclick=()=>{ calOff=b.dataset.cal==='0'?0:calOff+(+b.dataset.cal); renderPlan(); });
  root.querySelectorAll('[data-cald]').forEach(b=>b.onclick=()=>{ calSel=calSel===b.dataset.cald?'':b.dataset.cald; renderPlan(); });
  root.querySelectorAll('[data-dtog]').forEach(b=>b.onclick=()=>{ const f=fun.find(x=>x.id===b.dataset.dtog); if(f) updateDoc(pRef(f.id),{done:!f.done,doneOn:f.done?null:todayStr()}); });
  root.querySelectorAll('[data-ddel]').forEach(b=>b.onclick=()=>deleteDoc(pRef(b.dataset.ddel)));
  root.querySelectorAll('[data-ctog]').forEach(b=>b.onclick=()=>{ const [id,ds]=b.dataset.ctog.split('|'), f=fun.find(x=>x.id===id); if(!f) return; const a=new Set(f.ld||[]); a.has(ds)?a.delete(ds):a.add(ds); updateDoc(pRef(id),{ld:[...a].sort().slice(-90)}); });
  root.querySelectorAll('[data-cdel]').forEach(b=>b.onclick=()=>{ const f=fun.find(x=>x.id===b.dataset.cdel); if(f&&confirm('Delete “'+f.title+'”?')) deleteDoc(pRef(f.id)); });
  root.querySelectorAll('[data-cpre]').forEach(b=>b.onclick=()=>{ const [a,i]=b.dataset.cpre.split(':'); addChore(a,PRE[a][+i]); });
  root.querySelectorAll('[data-csch]').forEach(b=>b.onclick=()=>{ const [id,ds]=b.dataset.csch.split('|'), f=fun.find(x=>x.id===id); if(f) schedChore(id,ds,!(f.sched||[]).includes(ds)); });
  root.querySelectorAll('[data-cun]').forEach(b=>{ const [id,ds]=b.dataset.cun.split('|'); b.onclick=()=>schedChore(id,ds,false); });
  root.querySelectorAll('[data-cmin]').forEach(s=>s.onchange=()=>{ const n=+s.value||0; updateDoc(pRef(s.dataset.cmin),{mins:n||null}); });
  root.querySelectorAll('[data-cpick]').forEach(sel=>sel.onchange=()=>{ if(sel.value) schedChore(sel.value,sel.dataset.cpick,true); });
  root.querySelectorAll('[data-dadd]').forEach(b=>b.onclick=addDeadline);
  root.querySelectorAll('[data-cadd]').forEach(b=>b.onclick=()=>{ if(!PD.ct.trim()){ toast('Add a name first'); return; } const t=PD.ct, ms=root.querySelector('.cadd-min'), m=ms?+ms.value:0; PD.ct=''; planSig=''; renderPlan(); addChore(b.dataset.cadd,t,m); });
  root.querySelectorAll('[data-draft]').forEach(i=>{ i.oninput=()=>{ PD[i.dataset.draft]=i.value; }; i.onkeydown=e=>{ if(e.key==='Enter'){ e.preventDefault(); const b=root.querySelector(i.dataset.draft[0]==='d'?'[data-dadd]':'[data-cadd]'); if(b) b.click(); } }; });
  root.querySelectorAll('[data-kin]').forEach(i=>i.oninput=i.onchange=()=>{ PK[i.dataset.kin]=i.value; });
  root.querySelectorAll('[data-qrefresh]').forEach(i=>i.addEventListener('change',()=>{ planSig=''; renderPlan(); }));
  root.querySelectorAll('[data-qlpick]').forEach(b=>b.onclick=()=>{ schedChore(b.dataset.qlpick,pdate(todayStr(),+PK.qd||0),true); toast('Added to '+(PK.qd==='1'?'tomorrow':'today')+' 🌿'); });
  root.querySelectorAll('[data-qladd]').forEach(b=>b.onclick=addFromLists);
  root.querySelectorAll('[data-kadd]').forEach(b=>b.onclick=addClass);
  root.querySelectorAll('[data-radd]').forEach(b=>b.onclick=addRoutine);
  root.querySelectorAll('[data-skind]').forEach(b=>b.onclick=()=>{ stressKind=stressKind===b.dataset.skind?'':b.dataset.skind; renderPlan(); });
  root.querySelectorAll('[data-scalm]').forEach(b=>b.onclick=()=>{ stressCalm=true; calmStart(); renderPlan(); $('planmodal').scrollTop=0; });
  root.querySelectorAll('[data-sback]').forEach(b=>b.onclick=()=>{ stressCalm=false; clearInterval(calmTick); renderPlan(); });
  root.querySelectorAll('[data-rinc]').forEach(b=>b.onclick=()=>{ const [id,d]=b.dataset.rinc.split('|'); bumpRoutine(id,+d); });
  root.querySelectorAll('[data-rdel]').forEach(b=>b.onclick=()=>{ if(confirm('Delete this routine?')) deleteDoc(pRef(b.dataset.rdel)); });
  root.querySelectorAll('[data-aadd]').forEach(b=>b.onclick=addStudyGoal);
  root.querySelectorAll('[data-ktog]').forEach(b=>b.onclick=()=>{ const f=fun.find(x=>x.id===b.dataset.ktog); if(f) updateDoc(pRef(f.id),{done:!f.done}); });
  root.querySelectorAll('[data-kdel]').forEach(b=>b.onclick=()=>{ if(confirm('Delete this class?')) deleteDoc(pRef(b.dataset.kdel)); });
  root.querySelectorAll('[data-atog]').forEach(b=>b.onclick=()=>{ const [id,i]=b.dataset.atog.split('|'), g=fun.find(x=>x.id===id); if(!g) return; const T=g.topics.map(x=>({...x})); T[+i].done=!T[+i].done; updateDoc(pRef(id),{topics:T}); });
  root.querySelectorAll('[data-amv]').forEach(sel=>sel.onchange=()=>{ const [id,i]=sel.dataset.amv.split('|'), g=fun.find(x=>x.id===id); if(!g) return; const T=g.topics.map(x=>({...x})); T[+i].d=sel.value; updateDoc(pRef(id),{topics:T}); });
  root.querySelectorAll('[data-adel]').forEach(b=>b.onclick=()=>{ if(confirm('Delete this weekly goal?')) deleteDoc(pRef(b.dataset.adel)); });
  root.querySelectorAll('[data-fbuy]').forEach(b=>b.onclick=addBuy);
  root.querySelectorAll('[data-fmon]').forEach(b=>b.onclick=addMoney);
  root.querySelectorAll('[data-fset]').forEach(b=>b.onclick=setTargets);
  root.querySelectorAll('[data-fmo]').forEach(b=>b.onclick=()=>{ finOff=b.dataset.fmo==='0'?0:finOff+(+b.dataset.fmo); renderPlan(); });
  root.querySelectorAll('[data-fmvi]').forEach(b=>b.onclick=()=>{ const [id,n]=b.dataset.fmvi.split('|'), f=fun.find(x=>x.id===id); if(!f) return; const mo=shiftMo(f.mo,+n); updateDoc(pRef(id),{mo,from:f.from||f.mo}); toast('Moved to '+moName(mo)); });
  root.querySelectorAll('[data-fhere]').forEach(b=>b.onclick=()=>{ const f=fun.find(x=>x.id===b.dataset.fhere), M=finMo(); if(!f) return; updateDoc(pRef(f.id),{mo:M.k,from:f.from||f.mo}); toast('Moved to '+M.n); });
  root.querySelectorAll('[data-fallhere]').forEach(b=>b.onclick=async()=>{ const M=finMo(), L=myDocs('buy').filter(f=>f.mo<M.k&&!f.done); await Promise.all(L.map(f=>updateDoc(pRef(f.id),{mo:M.k,from:f.from||f.mo}))); toast(L.length+' moved to '+M.n); });
  root.querySelectorAll('[data-ftog]').forEach(b=>b.onclick=()=>{ const f=fun.find(x=>x.id===b.dataset.ftog); if(f) updateDoc(pRef(f.id),{done:!f.done}); });
  root.querySelectorAll('[data-fdel]').forEach(b=>b.onclick=()=>{ if(confirm('Delete this?')) deleteDoc(pRef(b.dataset.fdel)); });
  root.querySelectorAll('[data-fsub]').forEach(b=>b.onclick=()=>{ finSub=b.dataset.fsub; renderPlan(); });
  root.querySelectorAll('[data-bset]').forEach(i=>i.onchange=()=>budSave({[i.dataset.bset]:Math.max(0,+i.value||0)}));
  root.querySelectorAll('[data-bcat]').forEach(i=>i.onchange=()=>{ const [k,f]=i.dataset.bcat.split('|'), C=curBud().cats.map(c=>({...c})); C[+k][f]=f==='p'?Math.max(0,+i.value||0):(i.value.trim().slice(0,30)||C[+k].n); budSave({cats:C}); });
  root.querySelectorAll('[data-bcadd]').forEach(b=>b.onclick=()=>{ const n=PK.cn.trim(); if(!n){ toast('Name the category'); return; } budSave({cats:[...curBud().cats,{n:n.slice(0,30),p:Math.max(0,+PK.cp||0)}]}); PK.cn=PK.cp=''; });
  root.querySelectorAll('[data-bcdel]').forEach(b=>b.onclick=()=>budSave({cats:curBud().cats.filter((_,i)=>i!==+b.dataset.bcdel)}));
  root.querySelectorAll('[data-sadd]').forEach(b=>b.onclick=addSpend);
  root.querySelectorAll('[data-bpick]').forEach(bn=>bn.onclick=()=>{ const [id,k]=bn.dataset.bpick.split('|'), b=curBud(), c=b.cats[+k], M=finMo(), f=fun.find(x=>x.id===id); if(!c||!f) return;
    if(f.cat===c.n){ updateDoc(pRef(id),{cat:''}); return; }
    const base=freeInc(b), lim=Math.round(base*c.p/100), after=catUsed(M,c)+mine(f); updateDoc(pRef(id),{cat:c.n});
    toast(base?`${c.n}: ${rs(after)} of ${rs(lim)} (${Math.round(after/base*1000)/10}% of your income, limit ${c.p}%)`+(after>lim?' · over by '+rs(after-lim):''):c.n+': added'); });
  root.querySelectorAll('[data-bhelp]').forEach(bn=>bn.onclick=()=>{ bEdit=bEdit===bn.dataset.bhelp?'':bn.dataset.bhelp; renderPlan(); });
  root.querySelectorAll('[data-bwho]').forEach(bn=>bn.onclick=()=>{ const [id,w]=bn.dataset.bwho.split('|'), f=fun.find(x=>x.id===id); if(f) updateDoc(pRef(id),{who:f.who===w?'':w}); });
  root.querySelectorAll('[data-bfull]').forEach(bn=>bn.onclick=()=>{ const f=fun.find(x=>x.id===bn.dataset.bfull), i2=$('bc-'+bn.dataset.bfull); if(f&&i2) i2.value=+f.amt||0; });
  root.querySelectorAll('[data-bcov]').forEach(bn=>bn.onclick=()=>{ const f=fun.find(x=>x.id===bn.dataset.bcov), i2=$('bc-'+bn.dataset.bcov); if(!f||!i2) return; const cov=Math.max(0,Math.min(+f.amt||0,+i2.value||0)); bEdit=''; updateDoc(pRef(f.id),{cov,who:cov?(f.who||'Family'):''}); renderPlan(); });
  root.querySelectorAll('[data-gift]').forEach(bn=>bn.onclick=addGift);
  root.querySelectorAll('[data-bim]').forEach(bn=>bn.onclick=()=>budSave({im:bn.dataset.bim}));
  root.querySelectorAll('[data-iw]').forEach(bn=>bn.onclick=()=>{ PK.iw=bn.dataset.iw; renderPlan(); const i2=$('k-ia'); if(i2) i2.focus(); });
  root.querySelectorAll('[data-iadd]').forEach(bn=>bn.onclick=addInvest);
  root.querySelectorAll('[data-lalloc]').forEach(bn=>bn.onclick=allocLeft);
  root.querySelectorAll('[data-lall]').forEach(bn=>bn.onclick=()=>{ PK.la=String(Math.max(0,budLeft(finMo(),curBud()).leftover)); renderPlan(); });
  root.querySelectorAll('[data-aldel]').forEach(bn=>bn.onclick=()=>undoAlloc(bn.dataset.aldel));
  root.querySelectorAll('[data-gadd]').forEach(b=>b.onclick=addBig);
  root.querySelectorAll('[data-gfund]').forEach(b=>b.onclick=()=>{ const g=fun.find(x=>x.id===b.dataset.gfund), v=+$('gf-'+b.dataset.gfund).value; if(g&&v>0) updateDoc(pRef(g.id),{saved:(+g.saved||0)+v}); });
  root.querySelectorAll('[data-gdone]').forEach(b=>b.onclick=()=>{ const g=fun.find(x=>x.id===b.dataset.gdone); if(g) updateDoc(pRef(g.id),{done:!g.done}); });
  root.querySelectorAll('[data-qadd]').forEach(b=>b.onclick=addQuest);
  root.querySelectorAll('[data-qdone]').forEach(b=>b.onclick=()=>{ const q=fun.find(x=>x.id===b.dataset.qdone); if(q) updateDoc(pRef(q.id),{done:!q.done}); });
  root.querySelectorAll('[data-qstep]').forEach(b=>b.onclick=()=>{ const q=fun.find(x=>x.id===b.dataset.qstep), v=$('qs-'+b.dataset.qstep).value.trim(); if(q&&v) updateDoc(pRef(q.id),{steps:[...(q.steps||[]),{t:v.slice(0,100),done:false}]}); });
  root.querySelectorAll('[data-qtog]').forEach(b=>b.onclick=()=>{ const [id,i]=b.dataset.qtog.split('|'), q=fun.find(x=>x.id===id); if(!q) return; const S=q.steps.map(x=>({...x})); S[+i].done=!S[+i].done; updateDoc(pRef(id),{steps:S}); });
  root.querySelectorAll('[data-qsdel]').forEach(b=>b.onclick=()=>{ const [id,i]=b.dataset.qsdel.split('|'), q=fun.find(x=>x.id===id); if(q) updateDoc(pRef(id),{steps:q.steps.filter((_,k)=>k!==+i)}); });
  root.querySelectorAll('[data-qspend]').forEach(b=>b.onclick=()=>{ const q=fun.find(x=>x.id===b.dataset.qspend), v=+$('qp-'+b.dataset.qspend).value; if(q&&v>0) updateDoc(pRef(q.id),{spent:(+q.spent||0)+v}); });
  root.querySelectorAll('[data-badd]').forEach(b=>b.onclick=addBill);
  root.querySelectorAll('[data-eadd]').forEach(b=>b.onclick=addExam);
  root.querySelectorAll('[data-bpay]').forEach(b=>b.onclick=()=>payBill(b.dataset.bpay,1));
  root.querySelectorAll('[data-bmore]').forEach(b=>b.onclick=()=>{ bOpenB=bOpenB===b.dataset.bmore?'':b.dataset.bmore; renderPlan(); });
  root.querySelectorAll('[data-bahead]').forEach(b=>b.onclick=()=>{ const v=+$('ba-'+b.dataset.bahead).value; if(!(v>0)){ toast('How many dues?'); return; } payBill(b.dataset.bahead,v,'Paid in advance'); });
  root.querySelectorAll('[data-bfc]').forEach(b=>b.onclick=()=>forecloseBill(b.dataset.bfc));
  root.querySelectorAll('[data-bundo]').forEach(b=>b.onclick=()=>undoBillPay(b.dataset.bundo));
  root.querySelectorAll('[data-btog]').forEach(b=>b.onclick=()=>{ PK.bt=['1','o'].includes(b.dataset.btog)?b.dataset.btog:''; renderPlan(); });
  root.querySelectorAll('[data-vadd]').forEach(b=>b.onclick=addSave);
  root.querySelectorAll('[data-vw]').forEach(b=>b.onclick=()=>{ PK.vw=b.dataset.vw; renderPlan(); const i2=$('k-va'); if(i2) i2.focus(); });
  root.querySelectorAll('[data-bsm]').forEach(b=>b.onclick=()=>budSave({sm:b.dataset.bsm,im:b.dataset.bsm}));
  root.querySelectorAll('[data-bsp]').forEach(i=>i.onchange=()=>budSave({sp:Math.max(0,+i.value||0),ip:0}));
  root.querySelectorAll('[data-vk]').forEach(b=>b.onclick=()=>{ PK.vk=b.dataset.vk; renderPlan(); });
  root.querySelectorAll('[data-ocopy]').forEach(b=>b.onclick=()=>{ const t=overviewText(); (navigator.clipboard?navigator.clipboard.writeText(t):Promise.reject()).then(()=>toast('Summary copied'),()=>toast('Couldn’t copy on this device')); });
  root.querySelectorAll('[data-xwd]').forEach(b=>b.onclick=()=>{ const k=b.dataset.xwd; PK.xw=PK.xw.includes(k)?PK.xw.replace(k,''):PK.xw+k; renderPlan(); });
  root.querySelectorAll('[data-xi]').forEach(b=>b.onclick=()=>{ PK.xi=b.dataset.xi; renderPlan(); });
  root.querySelectorAll('[data-xp]').forEach(b=>b.onclick=()=>{ PK.xp=b.dataset.xp; renderPlan(); });
  root.querySelectorAll('[data-xadd]').forEach(b=>b.onclick=addSched);
  root.querySelectorAll('[data-xdel]').forEach(b=>b.onclick=()=>{ const f=fun.find(x=>x.id===b.dataset.xdel); if(f&&confirm('Delete “'+f.title+'”'+(f.date?'':' (it repeats every week)')+'?')) deleteDoc(pRef(f.id)); });
  root.querySelectorAll('[data-xshare]').forEach(b=>b.onclick=()=>{ const f=fun.find(x=>x.id===b.dataset.xshare); if(f) updateDoc(pRef(f.id),{share:f.share===false}); });
  root.querySelectorAll('[data-xday]').forEach(b=>b.onclick=()=>{ schDay=b.dataset.xday; renderPlan(); });
  root.querySelectorAll('[data-dgo]').forEach(b=>b.onclick=()=>openPlanAt('sched',b.dataset.dgo));
  root.querySelectorAll('[data-xgo]').forEach(b=>b.onclick=()=>{ schShow(pdate(todayStr(),+b.dataset.xgo)); renderPlan(); });
  root.querySelectorAll('[data-xwk]').forEach(b=>b.onclick=()=>{ schWk=b.dataset.xwk==='0'?0:schWk+(+b.dataset.xwk); schDay=''; renderPlan(); });
  root.querySelectorAll('[data-xpref]').forEach(b=>b.onclick=()=>setSchPref({cls:!schPref(me.uid).cls}));
  root.querySelectorAll('[data-xcarry]').forEach(b=>b.onclick=()=>{ const on=schPref(me.uid).carry!==false; setSchPref({carry:!on}); if(on) toast('Auto-move is off'); else { carryDay=''; planCarry(); } });
  root.querySelectorAll('[data-cexp]').forEach(b=>b.onclick=()=>{ chOpen=chOpen===b.dataset.cexp?'':b.dataset.cexp; renderPlan(); });
  root.querySelectorAll('[data-call]').forEach(b=>b.onclick=()=>{ chAll[b.dataset.call]=!chAll[b.dataset.call]; renderPlan(); });
  root.querySelectorAll('[data-pne]').forEach(b=>b.onclick=()=>setNow(b.dataset.pne,b.dataset.pnt));
  root.querySelectorAll('[data-pnclr]').forEach(b=>b.onclick=()=>clearNow());
  root.querySelectorAll('[data-env]').forEach(b=>b.onclick=()=>logEn(+b.dataset.env,''));
  root.querySelectorAll('[data-elv]').forEach(b=>b.onclick=()=>logEn(0,b.dataset.elv));
  root.querySelectorAll('[data-etog]').forEach(b=>b.onclick=()=>{ PK.et=PK.et?'':'1'; renderPlanBox(); if(!$('planmodal').classList.contains('hidden')) renderPlan(); refreshMaster(); });
  root.querySelectorAll('[data-ebody]').forEach(b=>b.onclick=()=>{ const k=b.dataset.ebody; PK.eb=PK.eb.includes(k)?PK.eb.replace(k,''):PK.eb+k; renderPlan(); });
  root.querySelectorAll('[data-emo]').forEach(b=>b.onclick=()=>{ enOff=b.dataset.emo==='0'?0:Math.min(0,enOff+(+b.dataset.emo)); renderPlan(); });
  root.querySelectorAll('[data-eday]').forEach(i=>i.onchange=()=>saveEnDay({[i.dataset.eday]:i.dataset.eday==='cd'?(i.value===''?'':Math.max(1,Math.min(60,+i.value||1))):i.value.slice(0,300)}));
  root.querySelectorAll('[data-eopen]').forEach(b=>b.onclick=()=>{ enOpen=!enOpen; renderPlan(); });
  root.querySelectorAll('[data-pback]').forEach(b=>b.onclick=()=>closePlan());
}
function tomorrowHTML(){ const tm=pdate(todayStr(),1), L=myTasks().filter(f=>f.date===tm), X=choresOn(null,tm), K=xOn(tm), S=schedItems(me.uid,tm,true).filter(x=>x.id), n=L.length+X.length+K.n+S.length;
  return `<section class="card" style="margin-bottom:14px" aria-label="Tomorrow"><div class="row" style="justify-content:space-between;align-items:center"><h2>🌅 Tomorrow</h2><span class="muted">${pDay(tm)}${n?' · '+n:''}</span></div>${S.length?S.map(x=>schLine(x,false)).join(''):''}${L.map(pTaskRow).join('')}${X.map(f=>chRow(f,tm)).join('')}${K.html}${n?'':'<p class="muted" style="margin:6px 0 0">Nothing planned yet.</p>'}${pAddRow('t',tm,'Add something for tomorrow…')}</section>`; }
/* one small card in the Today planner to add from the Home / Self-care / Self-improvement lists */
function listsAddHTML(){
  const day=pdate(todayStr(),+PK.qd||0), A=AREA[PK.qa]?PK.qa:'care';
  const have=myDocs('chore').filter(f=>f.area===A&&!(f.sched||[]).includes(day)).sort((a,b)=>(a.title||'').localeCompare(b.title||'')).slice(0,8);
  return `<section class="card" style="margin-bottom:14px" aria-label="Add from my lists"><h2>➕ Add from my lists</h2>
    <div class="row" style="gap:6px;margin-top:6px;flex-wrap:nowrap"><select data-kin="qa" data-qrefresh aria-label="Which list" style="flex:1;min-width:0">${Object.keys(AREA).map(k=>`<option value="${k}"${A===k?' selected':''}>${AREA[k][0]} ${AREA[k][1]}</option>`).join('')}</select>
      <select data-kin="qd" data-qrefresh aria-label="Which day" style="width:auto"><option value="0"${PK.qd!=='1'?' selected':''}>Today</option><option value="1"${PK.qd==='1'?' selected':''}>Tomorrow</option></select></div>
    ${have.length?`<div class="chips" style="margin-top:8px">${have.map(f=>`<button class="chip" data-qlpick="${f.id}">＋ ${esc(f.title)}${f.mins?` · ${fmtMins(f.mins)}`:''}</button>`).join('')}</div>`:`<p class="muted" style="margin:8px 0 0;font-size:14px">Nothing saved in this list yet, or it’s all on that day.</p>`}
    <div class="row" style="gap:6px;margin-top:8px;flex-wrap:nowrap">${kin('qt','Or add a new one…','maxlength="80" style="flex:1;min-width:0"')}<select data-kin="qm" aria-label="How long will it take?" style="max-width:92px">${MIN_OPTS.map(([v,l])=>`<option value="${v}"${+PK.qm===v?' selected':''}>${l}</option>`).join('')}</select><button class="btn small" data-qladd>Add</button></div></section>`;
}
async function addFromLists(){ const t=(PK.qt||'').trim(); if(!t){ toast('Type what you want to add first'); return; }
  const day=pdate(todayStr(),+PK.qd||0), title=t; PK.qt=''; await addChore(PK.qa,title,+PK.qm||0,day); toast('Added to '+(PK.qd==='1'?'tomorrow':'today')+' 🌿'); }
function planTodayHTML(sc){
  const t=todayStr(), L=myTasks().filter(f=>f.date===t), X=choresOn(null,t), K=xOn(t), n=L.length+X.length+K.n, dn=L.filter(f=>f.done).length+X.filter(f=>choreDone(f,t)).length+K.dn;
  return `<section class="card" style="margin-bottom:14px" aria-label="Today's tasks"><div class="row" style="justify-content:space-between;align-items:center"><h2>📝 Today</h2><span class="muted">${n?`${dn}/${n} done`:'Nothing planned yet'}</span></div>${loadLine(t)}${L.map(pTaskRow).join('')}${X.map(f=>chRow(f,t)).join('')}${K.html}${examLine()}${enQuick()}${pAddRow(sc,t,'Add something for today…')}</section>`;
}
function renderPlanBox(){ /* the Today card now lives in the planner; the 📝 Today capsule opens it */ }
/* the small 📝 chip in the header shows how many of today's tasks are left */
function renderPlanChip(){
  const b=$('planbtn'); if(!b||!me) return;
  const t=todayStr(), L=myTasks().filter(f=>f.date===t), X=choresOn(null,t), K=xOn(t), n=L.length+X.length+K.n, left=L.filter(f=>!f.done).length+X.filter(f=>!choreDone(f,t)).length+(K.n-K.dn);
  b.innerHTML=`<span aria-hidden="true">📝</span>${n?`<span class="pbub">${left||'✓'}</span>`:''}`;
  b.setAttribute('aria-label','Planner'+(n?(left?`: ${left} left today`:': all done today'):''));
}
function errandsHTML(){ const E=myTasks().filter(f=>!f.date);
  return `<section class="card" style="margin-bottom:14px"><h2>🛒 Errands</h2><p class="muted" style="margin:4px 0">No date needed. Tap 📅 to move one to today.</p>${E.map(pTaskRow).join('')||'<p class="muted">No errands waiting.</p>'}${pAddRow('p','','Add an errand…')}${E.some(f=>f.done)?'<button class="btn ghost small" data-pclear style="margin-top:8px">Clear done errands</button>':''}</section>`; }
function planWeekHTML(){
  const t0=todayStr(), now=new Date(); now.setDate(now.getDate()-((now.getDay()+6)%7)+planWk*7);
  const days=[0,1,2,3,4,5,6].map(i=>pdate(fmt(now),i)), T=myTasks();
  const wk=T.filter(f=>days.includes(f.date)), wd=wk.filter(f=>f.done).length, E=T.filter(f=>!f.date), late=lateCount();
  return `<section class="card" style="margin-bottom:14px"><div class="row" style="justify-content:space-between;align-items:center"><button class="btn ghost small" data-pwk="-1" aria-label="Previous week">‹</button><div style="text-align:center"><b>${pShort(days[0])} – ${pShort(days[6])}</b><div class="muted" style="font-size:13px">${planWk===0?'This week · ':''}${wd}/${wk.length} done</div></div><button class="btn ghost small" data-pwk="1" aria-label="Next week">›</button></div>${planWk?`<button class="btn ghost small" data-pwk="0" style="margin-top:8px">Back to this week</button>`:''}${myDocs('chore').length?'':'<p class="muted" style="margin:8px 0 0;font-size:13px">Add your home &amp; self-care tasks in the 🏠 and 🧴 tabs, then pick a day for each one here.</p>'}${late?`<button class="btn ghost small" data-pcarry style="margin-top:8px">↪ Move ${late} unfinished from earlier to today</button>`:''}</section>`+
  days.map(d=>{ const L=T.filter(f=>f.date===d), dn=L.filter(f=>f.done).length; return `<section class="card" style="margin-bottom:14px;${d===t0?'border-color:var(--me)':''}"><div class="row" style="justify-content:space-between"><b>${pDay(d)}${d===t0?' · today':''}</b><span class="muted">${L.length?`${dn}/${L.length}`:''}</span></div>${L.map(pTaskRow).join('')}${xOn(d).html}${pAddRow('p',d,'Add for this day…')}${(()=>{ const X=choresOn(null,d); return (X.length?`<small class="muted" style="display:block;margin-top:10px">Home &amp; self-care</small>${X.map(f=>chRow(f,d)).join('')}`:'')+pickHTML(d,''); })()}</section>`; }).join('');
}
function calHTML(dot,list){
  const b=new Date(); b.setDate(1); b.setMonth(b.getMonth()+calOff);
  const y=b.getFullYear(), m=b.getMonth(), lead=(new Date(y,m,1).getDay()+6)%7, nd=new Date(y,m+1,0).getDate(), t0=todayStr();
  let cells='<i></i>'.repeat(lead);
  for(let d=1;d<=nd;d++){ const ds=`${y}-${String(m+1).padStart(2,'0')}-${String(d).padStart(2,'0')}`, x=dot(ds);
    cells+=`<button class="cald${ds===t0?' today':''}${ds===calSel?' sel':''}" data-cald="${ds}" aria-label="${ds}${x.n?', '+x.n+' item'+(x.n>1?'s':''):''}">${d}${x.n?`<b class="${x.open?(ds<t0?'late':''):'ok'}"></b>`:''}</button>`; }
  return `<div class="row" style="justify-content:space-between;align-items:center;margin-bottom:8px"><button class="btn ghost small" data-cal="-1" aria-label="Previous month">‹</button><b>${b.toLocaleDateString(undefined,{month:'long',year:'numeric'})}</b><button class="btn ghost small" data-cal="1" aria-label="Next month">›</button></div>`+
  `<div class="calg">${['M','T','W','T','F','S','S'].map(x=>`<span class="calh">${x}</span>`).join('')}${cells}</div>${calOff?'<button class="btn ghost small" data-cal="0" style="margin-top:8px">Back to this month</button>':''}`+
  `<div style="margin-top:10px">${calSel?`<b>${pDay(calSel)}</b>${list(calSel)||'<p class="muted" style="margin:4px 0">Nothing on this day.</p>'}`:'<p class="muted" style="margin:4px 0">Tap a day to see what’s on it.</p>'}</div>`;
}
const calBox=(k,sub)=>`<button class="calbox" data-calopen="${k}" aria-expanded="${!!calOpen[k]}"><span style="float:right">${calOpen[k]?'▾':'▸'}</span>📅 <b>${k==='college'?'Deadlines calendar':k==='home'?'Home calendar':k==='care'?'Self-care calendar':'Growth calendar'}</b><div class="muted" style="font-size:13px;margin-top:2px">${sub}</div></button>`;
function collegeHTML(){
  const t0=todayStr(), D=myDocs('deadline').sort(byDate), op=D.filter(f=>!f.done), nx=op.find(f=>f.date>=t0)||op[0], by={};
  D.forEach(f=>{ (by[f.date]=by[f.date]||[]).push(f); });
  const row=f=>{ const late=!f.done&&f.date<t0; return `<div class="ptask${f.done?' done':''}"><button class="pchk" data-dtog="${f.id}" aria-label="${f.done?'Mark as not done':'Mark as done'}">${f.done?'☑':'☐'}</button><span class="ptxt"><b>${esc(f.title)}</b>${f.course?` <span class="muted">· ${esc(f.course)}</span>`:''}<br><small class="${late?'plate':'muted'}">${esc(dueLabel(f.date))}</small></span><button class="pdel" data-ddel="${f.id}" aria-label="Delete">✕</button></div>`; };
  const sec=(h,L)=>L.length?`<h3 class="muted" style="margin:12px 0 2px;font-size:14px">${h}</h3>${L.map(row).join('')}`:'';
  const over=op.filter(f=>f.date<t0), soon=op.filter(f=>f.date>=t0), dn=D.filter(f=>f.done);
  const dot=ds=>{ const L=by[ds]||[]; return {n:L.length,open:L.filter(f=>!f.done).length}; }, list=ds=>(by[ds]||[]).map(row).join('');
  return calBox('college',nx?'Next: '+esc(nx.title)+' · '+esc(dueLabel(nx.date)):'No deadlines yet')+
  (calOpen.college?`<section class="card" style="margin-bottom:14px">${calHTML(dot,list)}</section>`:'')+
  `<section class="card" style="margin-bottom:14px"><h2>🎓 Add a deadline</h2><div style="display:grid;gap:6px;margin-top:6px"><input id="drdt" data-pin="1" data-draft="dt" value="${esc(PD.dt)}" maxlength="120" placeholder="What’s due? (e.g. Essay draft)"><input id="drdc" data-pin="1" data-draft="dc" value="${esc(PD.dc)}" maxlength="60" placeholder="Course (optional)"><input id="drdd" type="date" data-pin="1" data-draft="dd" value="${esc(PD.dd)}" aria-label="Due date"><button class="btn small" data-dadd>Add deadline</button></div></section>`+
  `<section class="card" style="margin-bottom:14px"><h2>Coming up</h2>${op.length?sec('Overdue',over)+sec('Upcoming',soon):'<p class="muted">No open deadlines. 🎉</p>'}${sec('Done (cleared after a week)',dn)}</section>`;
}
function choreHTML(area){
  const home=area==='home', t0=todayStr(), W=planWeek(), L=myDocs('chore').filter(f=>f.area===area).sort((a,b)=>(a.at||0)-(b.at||0)), have=new Set(L.map(f=>f.title.toLowerCase()));
  const td=choresOn(area,t0), left=td.filter(f=>!choreDone(f,t0)).length;
  const dot=ds=>{ const X=choresOn(area,ds); return {n:X.length,open:X.filter(f=>!choreDone(f,ds)).length}; }, list=ds=>choresOn(area,ds).map(f=>chRow(f,ds)).join('')+pickHTML(ds,area);
  const chips=PRE[area].map((n,i)=>have.has(n.toLowerCase())?'':`<button class="btn ghost small" data-cpre="${area}:${i}" style="margin:0 6px 6px 0">＋ ${esc(n)}</button>`).join('');
  const planned=f=>W.some(ds=>(f.sched||[]).includes(ds)), dayTxt=f=>{ const d=W.map((ds,i)=>(f.sched||[]).includes(ds)?DN[i]:'').filter(Boolean); return d.length?d.join(' '):'not planned'; };
  const cr=f=>{ const open=chOpen===f.id; return `<div style="padding:4px 0;border-bottom:1px solid var(--line)"><div class="row" style="justify-content:space-between;align-items:center;gap:6px"><button data-cexp="${f.id}" aria-expanded="${open}" style="flex:1;min-width:0;display:flex;justify-content:space-between;align-items:center;gap:8px;text-align:left;background:none;border:0;padding:6px 2px;font:inherit;color:inherit;cursor:pointer"><b class="ptxt" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(f.title)}${f.mins?` <small class="muted">· ${fmtMins(f.mins)}</small>`:''}${choreDone(f,t0)?' ✓':''}</b><span class="muted" style="font-size:12px;white-space:nowrap">${dayTxt(f)} ${open?'▾':'▸'}</span></button><button class="pdel" data-cdel="${f.id}" aria-label="Delete task" title="Delete task">🗑</button></div>${open?`<div class="row" style="gap:6px;align-items:center;margin:4px 0"><span class="muted" style="font-size:13px">⏱ How long does it take?</span><select data-cmin="${f.id}" aria-label="How long does it take?" style="max-width:110px">${MIN_OPTS.map(([v,l])=>`<option value="${v}" ${(f.mins||0)===v?'selected':''}>${l}</option>`).join('')}${f.mins&&!MIN_OPTS.some(o=>o[0]===f.mins)?`<option value="${f.mins}" selected>${fmtMins(f.mins)}</option>`:''}</select></div><div class="dchips sm">${W.map((ds,i)=>`<button class="dchip${(f.sched||[]).includes(ds)?' on':''}" data-csch="${f.id}|${ds}" aria-label="${pDay(ds)}">${DN[i]}</button>`).join('')}</div>`:''}</div>`; };
  const S1=L.filter(planned), S2=L.filter(f=>!planned(f)).reverse(), S=[...S1,...S2], show=chAll[area]?S:[...S1,...S2.slice(0,3)];
  return calBox(area,td.length?(left?`Today: ${left} to do`:'Today: all done ✓'):'Nothing planned today')+
  (calOpen[area]?`<section class="card" style="margin-bottom:14px">${calHTML(dot,list)}</section>`:'')+
  `<section class="card" style="margin-bottom:14px"><h2>${AREA[area][0]} ${AREA[area][1]}</h2><div class="row" style="justify-content:space-between;align-items:center;margin:8px 0 4px"><button class="btn ghost small" data-pwk="-1" aria-label="Previous week">‹</button><div style="text-align:center"><b>${pShort(W[0])} – ${pShort(W[6])}</b><div class="muted" style="font-size:13px">${planWk===0?'This week':'Planning ahead'}</div></div><button class="btn ghost small" data-pwk="1" aria-label="Next week">›</button></div>${planWk?`<button class="btn ghost small" data-pwk="0" style="margin-bottom:4px">Back to this week</button>`:''}<p class="muted" style="margin:4px 0 6px">Tap a task to pick the days you’ll do it this week. It then shows on those days in your weekly plan.</p>${show.map(cr).join('')||'<p class="muted">Nothing here yet. Add your tasks below.</p>'}${S.length>S1.length+3?`<button class="btn ghost small" data-call="${area}" style="margin-top:8px">${chAll[area]?'Show less ▴':`Show all ${S.length} ▾`}</button>`:''}</section>`+
  `<section class="card" style="margin-bottom:14px"><h2>Add a task</h2><div class="row" style="gap:6px;margin-top:6px"><input id="drct" data-pin="1" data-draft="ct" value="${esc(PD.ct)}" maxlength="80" placeholder="${home?'e.g. Clean the oven':area==='care'?'e.g. Moisturise hands':'e.g. 🧠 Read an article'}" style="flex:1;min-width:0">${minSel('cadd-min')}<button class="btn small" data-cadd="${area}">Add</button></div>${chips?`<p class="muted" style="margin:10px 0 4px">Quick adds</p>${chips}`:''}</section>`;
}
let enOpen=false;
const PT={plan:['📝','Week plan & energy','#e0457b'],college:['🎓','College','#3b82f6'],home:['🏠','Home maintenance','#f2b134'],care:['🧴','Self-care','#ff7a90'],grow:['🌱','Self-improvement','#22a06b'],class:['🧑‍🏫','Classes','#8b5cf6'],sched:['🗓️','Schedule','#6366f1'],fin:['💰','Money','#14b8a6'],good:['🌟','Good things','#f2b134'],stress:['😮‍💨','Stressed','#8b7ec8']};
function tileSub(k){ try{ const t=todayStr();
  if(k==='stress') return 'Calm down. Pick what kind.';
  if(k==='good'){ const n=fun.filter(f=>f.kind==='good').length; return n?`${n} saved so far`:'One good thing a day, saved here'; }
  if(k==='plan'){ const L=myTasks().filter(f=>f.date===t), X=choresOn(null,t), K=xOn(t), n=L.length+X.length+K.n, left=L.filter(f=>!f.done).length+X.filter(f=>!choreDone(f,t)).length+(K.n-K.dn); return n?(left?`${left} left today`:'All done today ✓'):'Nothing planned yet'; }
  if(k==='college'){ const e=exams()[0]; if(e){ const d=dueDiff(e.date); return `🎓 ${e.title} · ${d===0?'today':d+' day'+(d>1?'s':'')+' to go'}`; } const o=myDocs('deadline').filter(f=>!f.done).sort(byDate)[0]; return o?'Next: '+o.title:'Exams, deadlines, study goals'; }
  if(['home','care','grow'].includes(k)){ const X=choresOn(k,t), l=X.filter(f=>!choreDone(f,t)).length; return X.length?(l?`Today: ${l} to do`:'Today: all done ✓'):'Nothing picked today'; }
  if(k==='class'){ const n=myDocs('class').filter(f=>f.date===t).length; if(n) return `${n} class${n>1?'es':''} today`; const nx=myDocs('class').filter(f=>f.date>t).sort(byDate)[0]; return nx?'Next: '+pShort(nx.date):'No classes yet'; }
  if(k==='sched'){ const n=schedItems(me.uid,t,true).length, pid=couple?partnerId():null, m=pid?schedItems(pid,t,false).length:0; return n||m?`Today: ${n} for you${pid?' · '+m+' for '+nickOf(pid):''}`:'Plan your days, shared with your partner'; }
  if(k==='fin'){ const sp=sumA(myDocs('spd').filter(f=>f.mo===t.slice(0,7))), bm=Math.round(billsM()); return sp?`${rs(sp)} spent this month`:bm?`${rs(bm)}/month in bills`:'Budget, bills, big buys'; }
 }catch(e){} return ''; }
/* ---------- Stressed button: nothing is saved, so it adds no Firebase writes ---------- */
const STRESS=[
 {id:'much',e:'📋',t:'Too much to do',breathe:1,ideas:['Pick the one task that matters most today. Only that one.','Move the rest to tomorrow. They aren’t lost, only later.','Take 5 minutes of slow breathing before you start.']},
 {id:'sleep',e:'🌙',t:'Can’t switch off or sleep',breathe:1,ideas:['Slow breathing with long out-breaths.','Write tomorrow’s worries on paper, then close the page.','Keep your wind-down ritual: the same warm drink, the same time, lights low.','Put your phone in another room.','Make dua or dhikr if that calms you.']},
 {id:'worry',e:'🌀',t:'Racing worries',breathe:1,ideas:['Write everything for 5 to 10 minutes without editing. Don’t reread it. Then stop.','Choose one worry you can act on and write its first small step. Leave the others for later.','Make dua or dhikr if that calms you.']},
 {id:'body',e:'🧍',t:'Body tense or restless',ideas:['Walk outside for 20 minutes, somewhere green if you can, and leave your phone in your bag.','Roll your shoulders, unclench your jaw and stretch slowly.']},
 {id:'drained',e:'🪫',t:'Drained',ideas:['Drop everything optional today.','Drink water, eat something and rest for 15 minutes.','Go to bed earlier tonight.']},
 {id:'people',e:'💬',t:'People or relationship stress',ideas:['Write the message you’d like to send, and don’t send it yet.','When you’re calmer, say what you need in one clear sentence.']},
 {id:'study',e:'🎓',t:'Study pressure',ideas:['Cut your list to three things.','Do a 25-minute focused block, then a real 5-minute break.']}];
let stressKind='', stressCalm=false, calmEnd=0, calmTick=0;
const calmLeft=()=>Math.max(0,Math.round((calmEnd-Date.now())/1000));
const calmText=()=>{ const l=calmLeft(); return l?`${Math.floor(l/60)}:${String(l%60).padStart(2,'0')}`:'Done 🤍'; };
function calmStart(){ calmEnd=Date.now()+300000; clearInterval(calmTick);
  calmTick=setInterval(()=>{ const el=document.getElementById('calmt'); if(!el){ clearInterval(calmTick); return; } el.textContent=calmText(); if(!calmLeft()) clearInterval(calmTick); },500); }
function stressHTML(){
  if(stressCalm) return `<section class="card" style="text-align:center"><p style="margin:6px 0 16px;font-size:17px">This is a stress feeling. It’s unpleasant, and it will pass.</p>
    <div class="calmc" aria-hidden="true"><span class="c1">In</span><span class="c2">A little more</span><span class="c3">Out slowly</span><span class="cs">Slow, long out-breaths</span></div>
    <p class="muted" style="margin:14px 0 0">In through your nose, a small second breath, then a long slow breath out.</p>
    <div id="calmt" role="timer" style="font-size:24px;margin:10px 0">${calmText()}</div>
    <button class="btn ghost small" data-sback>Done</button></section>`;
  const K=STRESS.find(k=>k.id===stressKind);
  return `<section class="card"><button class="btn" data-scalm style="width:100%">🌙 Stressed about being stressed</button><small class="muted" style="display:block;margin-top:6px">One calm screen. Nothing to decide.</small></section>
    <section class="card"><h3>What kind of stress?</h3><div class="chips" style="margin-top:8px">${STRESS.map(k=>`<button class="chip ${stressKind===k.id?'on':''}" data-skind="${k.id}" aria-pressed="${stressKind===k.id}">${k.e} ${esc(k.t)}</button>`).join('')}</div></section>`+
    (K?`<section class="card"><h3>${K.e} ${esc(K.t)}</h3>${K.ideas.map(i=>`<p style="margin:8px 0">• ${esc(i)}</p>`).join('')}${K.breathe?`<button class="btn small" data-scalm style="margin-top:6px">Start 5 minutes of slow breathing</button>`:''}</section>`:'')+
    `<small class="muted" style="display:block;margin:4px 2px 12px;font-size:12px">These ideas help for ordinary stress. If it feels like too much, or doesn’t lift for weeks, please talk to someone you trust or a doctor.</small>`;
}
function goodHTML(){
  const G=fun.filter(f=>f.kind==='good'&&f.date&&f.text).sort((a,b)=>a.date<b.date?1:a.date>b.date?-1:(a.at||0)-(b.at||0)), by={}, pid=couple?partnerId():null;
  G.forEach(f=>(by[f.date]=by[f.date]||[]).push(f));
  const days=Object.keys(by);
  return `<section class="card" style="margin-bottom:14px"><h2>🌟 Good things</h2><p class="muted" style="margin:4px 0 0">Add today’s in Quick add. Every day is kept here.</p></section>`+
    (days.length?days.map(d=>`<section class="card" style="margin-bottom:10px"><h3 class="muted" style="margin:0 0 6px;font-size:14px">${pDay(d)}${d===todayStr()?' · today':''}</h3>${by[d].map(f=>`<p style="margin:4px 0"><b>${f.uid===me.uid?'You':esc(nameOf(f.uid))}</b>: ${esc(f.text)}</p>`).join('')}</section>`).join(''):'<section class="card"><p class="muted">Nothing saved yet.</p></section>');
}
function planGrid(){ const tile=k=>{ const [ic,nm,c]=PT[k], big=k==='plan'; return `<button class="ptile" data-ptab="${k}" style="--c:${c};${big?'grid-column:1/-1;min-height:92px':''}"><span class="pe" style="font-size:${big?34:28}px">${ic}</span><b>${nm}</b><small class="muted">${esc(tileSub(k))}</small></button>`; };
  return `<p class="muted" style="margin:0 2px 12px">More of your planner ✨</p><div class="ptiles">${['plan','stress','sched','college','home','care','grow','class','fin','good'].map(tile).join('')}</div>`; }
const energyNow=u=>u?fun.filter(f=>f.kind==='en'&&f.by===u&&f.date===todayStr()&&f.v).sort((a,b)=>a.ts-b.ts).pop()||null:null;
/* partner's latest energy today (level + time only, nothing else from their check-ins is shown) */
const partnerEn=()=>{ const pid=couple&&me?partnerId():null; return pid?fun.filter(f=>f.kind==='en'&&f.by===pid&&f.date===todayStr()&&f.v).sort((a,b)=>a.ts-b.ts).pop()||null:null; };
function enStatusHTML(){
  const pid=partnerId(), mine=statusOf(me.uid), theirs=pid?statusOf(pid):null, quick=fun.filter(f=>f.kind==='quick'&&f.uid===me.uid);
  const line=(u,x)=>`<div style="font-size:14px;margin-top:4px"><b>${esc(nickOf(u))}</b>: ${x?`${esc(x.emoji)} ${esc(x.text)} <small class="muted">· ${ago(x.at)}</small>`:'<span class="muted">not sharing right now</span>'}</div>`;
  const chips=STATUS_PRESETS.concat(quick.map(q=>[q.emoji,q.text])).map(([e,t])=>`<button class="chip" data-pne="${esc(e)}" data-pnt="${esc(t)}">${esc(e)} ${esc(t)}</button>`).join('');
  return `<section class="card" style="margin-bottom:14px"><h2>💬 What we’re up to</h2>${pid?line(pid,theirs):''}${line(me.uid,mine)}<div class="chips" style="margin-top:8px">${chips}</div>${mine?'<button class="btn ghost small" data-pnclr style="margin-top:8px">Clear mine</button>':''}</section>`;
}
function energyBox(){ const L=enEntries(todayStr()).filter(f=>f.v).pop(), PE=partnerEn(), pid=couple&&me?partnerId():null;
  const pline=pid?`<div class="muted" style="font-size:13px;margin-top:2px">💗 ${esc(nameOf(pid))}: ${PE?`${PE.v} (${ENL[PE.v]}) at ${tm(PE.ts)}`:'no check-in yet today'}</div>`:'';
  return `<button class="calbox" data-eopen aria-expanded="${enOpen}"><span style="float:right">${enOpen?'▾':'▸'}</span>⚡ <b>Energy</b><div class="muted" style="font-size:13px;margin-top:2px">${L?`You: ${L.v} (${ENL[L.v]}) at ${tm(L.ts)}`:'Log how you feel, levers and your day graph'}</div>${(()=>{ try{ const M=cycleModel(me.uid), dy=cycleDayAt(me.uid,todayStr()), f=M.fc(dy); return f&&Math.abs(f.diff)>=10?`<div class=\"muted\" style=\"font-size:13px;margin-top:2px\">📅 Cycle day ${dy}: ${f.diff<0?'usually a lower-energy day for you, plan lighter':'usually a higher-energy day for you'}</div>`:''; }catch(e){ return ''; } })()}${(()=>{ const q=energyScore(me.uid,todayStr()); return q?`<div class="muted" style="font-size:13px;margin-top:2px">🎯 Energy score today: <b>${q.score}</b> · ${esLabel(q.score)}</div>`:''; })()}${pline}</button>${enOpen?enHTML():''}`; }
function renderPlan(){
  const el=$('planbody'); if(!el||!me) return;
  const dia=planTab==='diary', pt=dia?null:PT[planTab], head=dia?`<b style="flex:1;font-size:19px">📔 Diary</b>`:pt?`<button class="btn ghost small" data-ptab="diary" aria-label="Back to diary">‹</button><b style="flex:1;font-size:17px">${pt[0]} ${pt[1]}</b>`:`<b style="flex:1;font-size:19px">📝 Today</b>`;
  const html=`<section class="card" style="margin-bottom:14px;position:sticky;top:0;z-index:2"><div class="row" style="gap:8px;flex-wrap:nowrap;align-items:center">${head}<button class="btn ghost small" data-pback aria-label="Close planner">✕</button></div></section>`+
    (dia?`<p class="muted" style="margin:0 2px 12px">Everything in one place ✨</p>`+planGrid():!pt?planTodayHTML('m')+listsAddHTML()+tomorrowHTML()+errandsHTML()+carryNote():planTab==='college'?acadHTML()+collegeHTML():planTab==='class'?classHTML():planTab==='sched'?schedHTML():planTab==='fin'?finPage():planTab==='good'?goodHTML():planTab==='stress'?stressHTML():['home','care','grow'].includes(planTab)?choreHTML(planTab):energyBox()+dailyHTML()+routinesHTML()+planWeekHTML());
  setPlanHTML(el,html);
}
/* finished tasks are deleted 7 days after you ticked them (checked once per day, mine only) */
let planCleanDay='';
function planClean(){
  const t=todayStr(); if(planCleanDay===t||!funLoaded) return; planCleanDay=t; const cut=pdate(t,-7); try{ snapScores(); }catch(e){ console.error(e); }
  [...myTasks(),...myDocs('deadline')].filter(f=>f.done&&(f.doneOn||f.date||t)<=cut).forEach(f=>deleteDoc(pRef(f.id)).catch(()=>{}));
}
/* Redraw only when the markup actually changed, and never lose half-typed text in the add boxes. */
function draftsOf(el){ const v={}; if(el) el.querySelectorAll('input[data-pin]:not([data-kin]):not([data-draft])').forEach(i=>{ if(i.id&&i.value) v[i.id]=i.value; }); return v; }
function restoreDrafts(el,v){ if(!el) return; Object.keys(v).forEach(id=>{ const n=el.querySelector('#'+CSS.escape(id)); if(n&&!n.value) n.value=v[id]; }); }
function setPlanHTML(el,html){ if(el.__h===html) return; const dr=draftsOf(el); el.innerHTML=html; el.__h=html; restoreDrafts(el,dr); planBind(el); }
function planLive(){
  if(!me) return;
  { const a=document.activeElement; if(isTyping()&&!(a.dataset&&a.dataset.pin)){ planSig=''; pendingRender=true; return; } }
  planClean(); planCarry(); bkNudge();
  const sig=JSON.stringify(fun.filter(f=>f.by===me.uid&&(f.kind==='task'||f.kind==='deadline'||f.kind==='chore'||f.kind==='class'||f.kind==='acad'||f.kind==='buy'||f.kind==='mon'||f.kind==='fset'||f.kind==='routine')).map(f=>[f.counts,f.target,f.id,f.text||f.title,f.date,f.done,f.sched,f.ld,f.course,f.time,f.topics,f.student,f.amt,f.type,f.save,f.invest,f.mo,f.cat,f.cov,f.who]))+JSON.stringify(fun.filter(f=>f.by===me.uid&&['bud','spd','goal','quest','bill','bpay','exam','en','enday','alloc','gift','good'].includes(f.kind)))+JSON.stringify(fun.filter(f=>f.kind==='sch'||f.kind==='schp'||(f.by!==me.uid&&(f.kind==='class'||f.kind==='exam'))))+JSON.stringify([(partnerEn()||{}).ts||0,fun.filter(f=>f.kind==='status'||f.kind==='quick').map(f=>[f.id,f.emoji,f.text,f.at])])+logs.size+JSON.stringify(sleepDoc(me.uid,enDay())||0)+JSON.stringify(periodRanges(me.uid))+tab+planWk+planTab+calOff+Object.values(calOpen).join()+calSel; if(sig===planSig) return; planSig=sig;
  const ae=document.activeElement, fid=ae&&ae.dataset&&ae.dataset.pin?ae.id:'', st=fid?(ae.dataset.kin?PK[ae.dataset.kin]:ae.dataset.draft?PD[ae.dataset.draft]:undefined):undefined, fv=fid?(st!==undefined?String(st):ae.value):'', ss=fid?ae.selectionStart:0;
  renderPlanBox(); renderPlanChip(); if(!$('planmodal').classList.contains('hidden')) renderPlan(); refreshMaster();
  if(fid){ const n=$(fid); if(n){ n.value=fv; n.focus(); try{ n.setSelectionRange(ss,ss); }catch(e){} } }
}
/* ===== PLANNER: end ===== */

async function addIdea(title){ if(!title.trim()) return;
  await addDoc(collection(cref(),'fun'),{kind:'idea',title:title.trim(),by:me.uid,done:false,doneOn:null}); }
async function toggleIdea(f){ await updateDoc(doc(cref(),'fun',f.id), f.done?{done:false,doneOn:null}:{done:true,doneOn:todayStr()}); }
async function deleteIdea(id){ if(confirm('Delete this idea?')) await deleteDoc(doc(cref(),'fun',id)); }

function renderFun(pid){
  const ideas=fun.filter(f=>f.kind==='idea');
  const todo=ideas.filter(f=>!f.done), done=ideas.filter(f=>f.done);
  const row=f=>`<div class="item ${f.done?'done':''}" style="--c:var(--you);cursor:default">
      <button class="box" style="background:${f.done?'var(--bg)':'transparent'};border-color:${f.done?'var(--you)':'var(--line)'};font-size:16px;cursor:pointer" data-id="${f.id}" aria-label="Mark ${f.done?'not done':'done'}">${f.done?'💗':''}</button>
      <span class="t" style="flex:1">${esc(f.title)}${f.done&&f.doneOn?` <span class="tag">${esc(f.doneOn)}</span>`:''}</span>
      <button class="btn ghost small" data-x="${f.id}">Delete</button></div>`;
  const starters=ideas.length===0?`<p class="muted" style="margin:10px 0 0">Tap to add a starter idea:</p><div class="chips">`+
    IDEAS.map((t,i)=>`<button class="chip" data-s="${i}">${esc(t)}</button>`).join('')+`</div>`:'';
  $('v-fun').innerHTML=`${playCard(pid)}
    <div class="card" style="margin-top:14px"><h3>Things to do together</h3>
      <p class="muted" style="margin:4px 0 0">Tick one off when you’ve done it together.</p>
      <div class="row" style="margin-top:10px"><input id="ii" style="flex:1;min-width:200px" placeholder="Add an idea"><button class="btn" id="ia">Add</button></div>
      ${starters}
      <div style="margin-top:8px">${todo.map(row).join('')}</div>
      ${done.length?`<p class="muted" style="margin:16px 0 0">Done together: <b>${done.length}</b></p><div>${done.map(row).join('')}</div>`:''}
    </div>${wishCard()}`;
  $('ia').onclick=()=>addIdea($('ii').value);
  $('ii').onkeydown=e=>{ if(e.key==='Enter') $('ia').click(); };
  $('v-fun').querySelectorAll('[data-s]').forEach(b=>b.onclick=()=>addIdea(IDEAS[b.dataset.s]));
  $('v-fun').querySelectorAll('[data-id]').forEach(b=>b.onclick=()=>toggleIdea(ideas.find(f=>f.id===b.dataset.id)));
  $('v-fun').querySelectorAll('[data-x]').forEach(b=>b.onclick=()=>deleteIdea(b.dataset.x));
  bindWishes(); playBind(pid);
}

/* ---------- play together: weekly challenge, guess my day, draw it ---------- */
const CHALLENGES=[
  'Send a photo of something that reminded you of your partner',
  'Learn one new word in your partner’s favourite language and use it in a sentence',
  'Write three things you love about your partner and send them',
  'Each of you drinks an extra glass of water every day this week and reports back',
  'Send a voice note singing (badly) a line of a song you both know',
  'Take a photo of the sky at the same time on the same day',
  'Tell your partner something you’ve never told them before',
  'Cook or order the same dish on the same evening and compare',
  'Send a 10 second video of your view right now',
  'Make each other a tiny playlist of 3 songs (send the names)',
  'Go for a 10 minute walk at the same time and share one thing you noticed',
  'Share your most embarrassing school memory',
  'Say a dua for each other and tell them you did',
  'Send a picture of what you looked like as a child',
  'Pick a movie quote and have your partner guess the movie',
  'Compliment your partner on something that’s not their looks',
  'Each learn one fun fact and teach it to the other',
  'Send a photo of your workspace or study corner',
  'Plan an imaginary perfect day together and write the schedule',
  'Tell each other one thing you’re proud of this week',
  'Send a good morning message that isn’t “good morning”',
  'Try one new food or drink this week and rate it for the other',
  'Share your favourite photo from your phone and tell its story',
  'Write a short letter to your partner and send it',
  'Both try to stay off your phones for one hour and tell each other how it went',
  'Send three things you’re grateful for about your partner’s week'
];
const GMD_Q=['What did I eat for lunch?','Who did I talk to the most today?','What was the best part of my day?','What annoyed me today?','What was I doing at 5 pm?','What song was stuck in my head?','What am I wearing?','What am I looking forward to tomorrow?','What made me laugh today?','What did I snack on?','Where did I spend most of my day?','What did I think about before sleeping last night?'];
const DRAW_PROMPTS=['Our future home','How I feel right now','Us as cartoon animals','Our dream holiday','The kitten’s big adventure','A funny monster','A dinner we’d cook together','My favourite place in the world','What we’ll look like at 80','A superhero version of me','The view from our window one day','Our wedding cake','A robot that does the chores','An animal that’s secretly us','The perfect cozy evening','A treasure map to our next date','Our hobby, but in space','Our house plants having a party'];
const DRAW_COLOURS=['#222222','#d62839','#f77f00','#f2b134','#2a9d4a','#2563eb','#7a5cff','#e0457b','#8b5a2b','#ffffff'];
let playOpen=null;
const PL={ga:['','',''],gg:['','',''],cn:'',sk:{strokes:[],color:'#222222',size:5}};
const chalWeek=ds=>{ const [y,m,d]=ds.split('-').map(Number); const dt=new Date(y,m-1,d); dt.setDate(dt.getDate()-((dt.getDay()+6)%7)); return fmt(dt); };
const weekIdx=wk=>{ const [y,m,d]=wk.split('-').map(Number); return Math.floor(Date.UTC(y,m-1,d)/864e5/7); };
const chalOf=wk=>CHALLENGES[weekIdx(wk)%CHALLENGES.length];
const chalDoc=(uid,wk)=>fun.find(f=>f.kind==='chal'&&f.uid===uid&&f.week===wk);
const gmdQs=d=>{ const [y,m,dd]=d.split('-').map(Number); const n=Math.floor(Date.UTC(y,m-1,dd)/864e5); return [0,1,2].map(k=>GMD_Q[(n*3+k)%GMD_Q.length]); };
const gmdDoc=(uid,d)=>fun.find(f=>f.kind==='gmd'&&f.uid===uid&&f.date===d);
const gmdgDoc=(uid,d)=>fun.find(f=>f.kind==='gmdg'&&f.uid===uid&&f.date===d);
const drRounds=()=>fun.filter(f=>f.kind==='dround').sort((a,b)=>(b.at||0)-(a.at||0));
const drDoc=(uid,rid)=>fun.find(f=>f.kind==='draw'&&f.uid===uid&&f.round===rid);
function playBadge(k,pid){
  if(!pid) return false;
  if(k==='chal') return !chalDoc(me.uid,chalWeek(todayStr()));
  if(k==='gmd'){ const d=todayStr(); return !!gmdDoc(pid,d)&&!gmdgDoc(me.uid,d); }
  const r=drRounds()[0]; return !!r&&!drDoc(me.uid,r.id);
}
function playCard(pid){
  const tiles=[['chal','🎯','Weekly challenge'],['gmd','🕵️','Guess my day'],['draw','🎨','Draw it']];
  return `<div class="card" style="margin-top:14px"><h3>Play together</h3>
    <p class="muted" style="margin:4px 0 0">Little activities for when you feel like it. No streaks, no pressure.</p>
    <div class="ptiles">${tiles.map(t=>`<button class="ptile ${playOpen===t[0]?'on':''}" data-pl="${t[0]}"><span class="pe">${t[1]}</span>${t[2]}${playBadge(t[0],pid)?'<i class="pdot" aria-label="Something is waiting"></i>':''}</button>`).join('')}</div>
    ${playOpen==='chal'?chalHTML(pid):playOpen==='gmd'?gmdHTML(pid):playOpen==='draw'?drawHTML(pid):''}</div>`;
}
/* --- weekly challenge --- */
function chalHTML(pid){
  const wk=chalWeek(todayStr()), mine=chalDoc(me.uid,wk), theirs=pid?chalDoc(pid,wk):null;
  const both=new Set(); for(const f of fun) if(f.kind==='chal'&&f.uid===me.uid&&pid&&chalDoc(pid,f.week)) both.add(f.week);
  const state=r=>r?`✅ ${esc(r.note||'done')}`:'<span class="muted">not yet</span>';
  return `<div class="pbody"><p class="muted" style="margin:0">This week’s challenge (it changes every Monday)</p>
    <p style="font-size:18px;margin:6px 0 10px"><b>${esc(chalOf(wk))}</b></p>
    ${mine?`<div class="find" style="border-left:4px solid var(--me)"><b>${esc(nameOf(me.uid))}</b>: ${state(mine)} <button class="btn ghost small" data-chu="1" style="margin-left:6px">Undo</button></div>`
      :`<div class="row"><input id="chn" style="flex:1;min-width:180px" placeholder="How did it go? (optional)" value="${esc(PL.cn)}"><button class="btn" id="chd">We did it ✓</button></div>`}
    ${pid?`<div class="find" style="border-left:4px solid var(--you)"><b>${esc(nameOf(pid))}</b>: ${state(theirs)}</div>`:''}
    ${mine&&theirs?'<p style="margin:10px 0 0">🎉 You both did it this week!</p>':''}
    <p class="muted" style="margin:10px 0 0;font-size:14px">${both.size?`Challenges you’ve both finished: <b>${both.size}</b>`:'Finish one together to start your collection.'}</p></div>`;
}
async function chalDone(){
  const wk=chalWeek(todayStr()); const note=($('chn')?$('chn').value:'').trim().slice(0,140); PL.cn='';
  await setDoc(doc(cref(),'fun',`chal_${wk}_${me.uid}`),{kind:'chal',week:wk,uid:me.uid,note,at:Date.now()}); toast('Nice 🎯');
}
async function chalUndo(){ const wk=chalWeek(todayStr()), d=chalDoc(me.uid,wk); if(d) await deleteDoc(doc(cref(),'fun',d.id)); }
/* --- guess my day --- */
function gmdHTML(pid){
  const d=todayStr(), qs=gmdQs(d), mine=gmdDoc(me.uid,d), theirs=pid?gmdDoc(pid,d):null, myG=pid?gmdgDoc(me.uid,d):null;
  let h=`<div class="pbody"><p class="muted" style="margin:0">Answer about your own day. Your partner tries to guess, then you compare. Today’s questions:</p>`;
  if(!mine){
    h+=qs.map((q,i)=>`<label class="plab">${esc(q)}<input data-ga="${i}" value="${esc(PL.ga[i])}" placeholder="Your answer"></label>`).join('')+`<button class="btn" id="gal" style="margin-top:10px">Lock in my answers 🔒</button>`;
  } else {
    h+=`<div class="find" style="border-left:4px solid var(--me)">Your answers are locked in 🔒</div>`;
  }
  if(pid){
    h+=`<h4 class="ph">Guess ${esc(nameOf(pid))}’s day</h4>`;
    if(!theirs) h+=`<div class="find muted">Waiting for ${esc(nameOf(pid))} to answer today’s questions.</div>`;
    else if(!myG) h+=qs.map((q,i)=>`<label class="plab">${esc(q.replace(/\bam I\b/g,'is '+nameOf(pid)).replace(/\bI\b/g,nameOf(pid)).replace(/\bmy\b/g,nameOf(pid)+'’s').replace(/\bme\b/g,nameOf(pid)))}<input data-gg="${i}" value="${esc(PL.gg[i])}" placeholder="Your guess"></label>`).join('')+`<button class="btn" id="ggo" style="margin-top:10px">Reveal 👀</button>`;
    else h+=gmdReveal(qs,theirs,myG,pid,true);
    const theirG=gmdgDoc(pid,d);
    if(mine&&theirG){ h+=`<h4 class="ph">${esc(nameOf(pid))}’s guesses about you</h4>`+gmdReveal(qs,mine,theirG,me.uid,false); }
  }
  const past=fun.filter(f=>f.kind==='gmdg'&&f.date!==d).sort((a,b)=>b.date.localeCompare(a.date)).slice(0,6);
  if(past.length) h+=`<p class="muted" style="margin:14px 0 0;font-size:14px">Earlier rounds: ${past.map(g=>`${esc(nameOf(g.uid))} got ${(g.hit||[]).filter(Boolean).length}/3 (${esc(g.date.slice(5))})`).join(' · ')}</p>`;
  return h+'</div>';
}
function gmdReveal(qs,ans,g,aboutUid,canScore){
  return qs.map((q,i)=>{ const ok=!!(g.hit||[])[i];
    return `<div class="find"><small class="muted">${esc(q)}</small><br>Answer: <b>${esc((ans.a||[])[i]||'(blank)')}</b><br>Guess: ${esc((g.g||[])[i]||'(blank)')}
      ${canScore?`<br><button class="btn ghost small" data-gh="${i}" style="margin-top:4px">${ok?'✅ Got it':'Count it as right?'}</button>`:`<span style="float:right">${ok?'✅':'❌'}</span>`}</div>`; }).join('')+
    `<p style="margin:8px 0 0">Score: <b>${(g.hit||[]).filter(Boolean).length}/3</b></p>`;
}
async function gmdLock(){
  const d=todayStr(), a=PL.ga.map(x=>x.trim().slice(0,100));
  if(a.some(x=>!x)){ toast('Answer all three first'); return; }
  await setDoc(doc(cref(),'fun',`gmd_${d}_${me.uid}`),{kind:'gmd',date:d,uid:me.uid,a,at:Date.now()}); PL.ga=['','','']; toast('Locked in 🔒');
}
async function gmdGuess(pid){
  const d=todayStr(), g=PL.gg.map(x=>x.trim().slice(0,100));
  if(g.some(x=>!x)){ toast('Guess all three first'); return; }
  await setDoc(doc(cref(),'fun',`gmdg_${d}_${me.uid}`),{kind:'gmdg',date:d,uid:me.uid,about:pid,g,hit:[false,false,false],at:Date.now()}); PL.gg=['','',''];
}
async function gmdHit(i){
  const d=todayStr(), g=gmdgDoc(me.uid,d); if(!g) return; const hit=[...(g.hit||[false,false,false])]; hit[i]=!hit[i];
  await updateDoc(doc(cref(),'fun',g.id),{hit});
}
/* --- draw it --- */
function drawHTML(pid){
  const r=drRounds()[0];
  let h=`<div class="pbody"><p class="muted" style="margin:0">Each of you draws the same prompt. You see each other’s drawing once you’ve both finished.</p>`;
  if(!r) return h+`<button class="btn" id="drn" style="margin-top:10px">Give us a prompt 🎲</button></div>`;
  const mine=drDoc(me.uid,r.id), theirs=pid?drDoc(pid,r.id):null;
  h+=`<p style="font-size:18px;margin:8px 0"><b>Draw: ${esc(r.prompt)}</b> <button class="btn ghost small" id="drn">New prompt 🎲</button></p>`;
  if(!mine){
    h+=`<canvas id="skc" width="600" height="450" class="skc" aria-label="Drawing area"></canvas>
      <div class="skbar">${DRAW_COLOURS.map(c=>`<button class="skcol ${PL.sk.color===c?'on':''}" data-skc="${c}" style="background:${c}" aria-label="Colour ${c}"></button>`).join('')}
      <input type="range" id="sks" min="2" max="24" value="${PL.sk.size}" aria-label="Brush size"></div>
      <div class="row" style="margin-top:8px"><button class="btn ghost small" id="sku">Undo</button><button class="btn ghost small" id="skx">Clear</button><button class="btn" id="sks2">Save my drawing</button></div>
      ${theirs?`<div class="find muted">${esc(nameOf(pid))} has finished theirs 🎨</div>`:''}`;
  } else if(pid&&!theirs){
    h+=`<div class="find muted">Your drawing is saved. Waiting for ${esc(nameOf(pid))} to finish theirs…</div><button class="btn ghost small" data-drx="${mine.id}" style="margin-top:8px">Redraw mine</button>`;
  } else {
    h+=drPair(r,pid);
    h+=`<button class="btn ghost small" data-drx="${mine.id}" style="margin-top:8px">Redraw mine</button>`;
  }
  const past=drRounds().slice(1).filter(x=>drDoc(me.uid,x.id)&&(!pid||drDoc(pid,x.id))).slice(0,4);
  if(past.length) h+=`<h4 class="ph">Earlier drawings</h4>`+past.map(x=>`<p class="muted" style="margin:10px 0 0"><b>${esc(x.prompt)}</b></p>`+drPair(x,pid)).join('');
  return h+'</div>';
}
function drPair(r,pid){
  const img=(uid)=>{ const f=drDoc(uid,r.id); return f?`<figure class="drf"><img class="fimg drimg" data-ph="${f.photoId}" ${photoCache[f.photoId]?`src="${photoCache[f.photoId]}"`:''} alt="Drawing by ${esc(nameOf(uid))}"><figcaption class="muted">${esc(nameOf(uid))}</figcaption></figure>`:''; };
  return `<div class="drpair">${img(me.uid)}${pid?img(pid):''}</div>`;
}
function skRedraw(c){
  const x=c.getContext('2d'); x.fillStyle='#fff'; x.fillRect(0,0,c.width,c.height); x.lineCap='round'; x.lineJoin='round';
  for(const s of PL.sk.strokes){ x.strokeStyle=s.c; x.lineWidth=s.w; x.beginPath(); s.p.forEach((p,i)=>i?x.lineTo(p[0],p[1]):x.moveTo(p[0],p[1])); if(s.p.length===1) x.lineTo(s.p[0][0]+.1,s.p[0][1]); x.stroke(); }
}
function skBind(){
  const c=$('skc'); if(!c) return; skRedraw(c);
  let cur=null;
  const pos=e=>{ const r=c.getBoundingClientRect(); return [(e.clientX-r.left)*c.width/r.width,(e.clientY-r.top)*c.height/r.height]; };
  c.onpointerdown=e=>{ e.preventDefault(); window._drawing=true; try{ c.setPointerCapture(e.pointerId); }catch(_){} cur={c:PL.sk.color,w:PL.sk.size,p:[pos(e)]}; PL.sk.strokes.push(cur); skRedraw(c); };
  c.onpointermove=e=>{ if(!cur) return; e.preventDefault(); cur.p.push(pos(e)); skRedraw(c); };
  const end=()=>{ if(!cur) return; cur=null; window._drawing=false; if(pendingRender){ pendingRender=false; render(); } };
  c.onpointerup=end; c.onpointercancel=end; c.onpointerleave=end;
  $('v-fun').querySelectorAll('[data-skc]').forEach(b=>b.onclick=()=>{ PL.sk.color=b.dataset.skc; $('v-fun').querySelectorAll('[data-skc]').forEach(x=>x.classList.toggle('on',x===b)); });
  $('sks').oninput=e=>{ PL.sk.size=+e.target.value; };
  $('sku').onclick=()=>{ PL.sk.strokes.pop(); skRedraw(c); };
  $('skx').onclick=()=>{ PL.sk.strokes=[]; skRedraw(c); };
  $('sks2').onclick=async()=>{
    if(!PL.sk.strokes.length){ toast('Draw something first'); return; }
    const r=drRounds()[0]; if(!r) return;
    let out=c.toDataURL('image/jpeg',0.7); if(out.length>800000) out=c.toDataURL('image/jpeg',0.45);
    const pid2=randId();
    try{ await setDoc(doc(cref(),'photos',pid2),{data:out,uid:me.uid,at:Date.now()}); photoCache[pid2]=out; }
    catch(e){ toast('Could not save the drawing. Check your Firestore rules.'); return; }
    await setDoc(doc(cref(),'fun',`draw_${r.id}_${me.uid}`),{kind:'draw',round:r.id,uid:me.uid,photoId:pid2,at:Date.now()});
    PL.sk.strokes=[]; toast('Saved 🎨');
  };
}
async function drNew(){
  const last=drRounds()[0]; let p; do{ p=DRAW_PROMPTS[Math.floor(Math.random()*DRAW_PROMPTS.length)]; }while(last&&p===last.prompt&&DRAW_PROMPTS.length>1);
  PL.sk.strokes=[];
  await addDoc(collection(cref(),'fun'),{kind:'dround',prompt:p,by:me.uid,at:Date.now()});
}
async function drRedo(id){
  const f=fun.find(x=>x.id===id); if(!f||!confirm('Delete your drawing and draw again?')) return;
  await deleteDoc(doc(cref(),'fun',id)); if(f.photoId){ try{ await deleteDoc(doc(cref(),'photos',f.photoId)); }catch(e){} }
}
function playBind(pid){
  const el=$('v-fun'); if(!el) return;
  el.querySelectorAll('[data-pl]').forEach(b=>b.onclick=()=>{ playOpen=playOpen===b.dataset.pl?null:b.dataset.pl; render(); });
  if($('chd')) $('chd').onclick=chalDone;
  if($('chn')) $('chn').oninput=e=>{ PL.cn=e.target.value; };
  el.querySelectorAll('[data-chu]').forEach(b=>b.onclick=chalUndo);
  el.querySelectorAll('[data-ga]').forEach(i=>i.oninput=e=>{ PL.ga[+i.dataset.ga]=e.target.value; });
  el.querySelectorAll('[data-gg]').forEach(i=>i.oninput=e=>{ PL.gg[+i.dataset.gg]=e.target.value; });
  if($('gal')) $('gal').onclick=gmdLock;
  if($('ggo')) $('ggo').onclick=()=>gmdGuess(pid);
  el.querySelectorAll('[data-gh]').forEach(b=>b.onclick=()=>gmdHit(+b.dataset.gh));
  if($('drn')) $('drn').onclick=drNew;
  el.querySelectorAll('[data-drx]').forEach(b=>b.onclick=()=>drRedo(b.dataset.drx));
  skBind(); loadPhotos();
}

/* ---------- room visits (knock, let in, close the door) ---------- */
window.rrRoomApi={
  state(){
    const pid=partnerId(); if(!pid||!me) return null; const now=Date.now();
    const mine=fun.find(f=>f.kind==='roomshare'&&f.owner===me.uid&&f.till>now), theirs=fun.find(f=>f.kind==='roomshare'&&f.owner===pid&&f.till>now);
    const kin=fun.find(f=>f.kind==='knock'&&f.from===pid&&f.to===me.uid&&now-f.at<6*36e5), kout=fun.find(f=>f.kind==='knock'&&f.from===me.uid&&f.to===pid&&now-f.at<6*36e5);
    return {pid,pname:nameOf(pid),knockIn:!!kin&&!mine,knockOut:!!kout&&!theirs,doorOpen:!!mine,theirShare:theirs||null};
  },
  async knock(){ const pid=partnerId(); if(!pid) return; try{ await setDoc(doc(cref(),'fun',`knock_${me.uid}`),{kind:'knock',from:me.uid,to:pid,at:Date.now()}); toast('Knock knock 🚪'); }catch(e){ toast('Couldn’t knock. Check your connection.'); } },
  async letIn(cfg){ const pid=partnerId(); if(!pid) return;
    try{ await setDoc(doc(cref(),'fun',`roomshare_${me.uid}`),{kind:'roomshare',owner:me.uid,room:JSON.stringify(cfg),till:Date.now()+2*36e5,at:Date.now()}); toast('Door is open for 2 hours 🚪✨'); }catch(e){ toast('Couldn’t open the door.'); return; }
    try{ await deleteDoc(doc(cref(),'fun',`knock_${pid}`)); }catch(e){} },
  async notNow(){ const pid=partnerId(); if(!pid) return; try{ await deleteDoc(doc(cref(),'fun',`knock_${pid}`)); }catch(e){} },
  async close(){ try{ await deleteDoc(doc(cref(),'fun',`roomshare_${me.uid}`)); toast('Door closed 🔒'); }catch(e){} },
  refresh(cfg){ const mine=fun.find(f=>f.kind==='roomshare'&&f.owner===me.uid&&f.till>Date.now()); if(mine) updateDoc(doc(cref(),'fun',mine.id),{room:JSON.stringify(cfg)}).catch(()=>{}); }
};
/* ---------- our kitten ---------- */
const CARE=[
  ['water','Drink water','💧',h=>/water|hydrat/i.test(h.name)],
  ['workout','Workout','💪',h=>/workout|exercise|gym|fitness|run|jog|walk|yoga/i.test(h.name)||h.cat==='Fitness'],
  ['study','Study','📚',h=>/study|read|learn|homework|revis|assignment/i.test(h.name)||h.cat==='Growth']
];
const CARE_ALL=[...CARE.slice(0,1).map(c=>[c[0],c[1],c[2]]),['meals','Eat 2+ meals','🍽️'],...CARE.slice(1).map(c=>[c[0],c[1],c[2]]),['sleep','Sleep well','😴']];
const CARE_DEFAULTS={workout:['Workout','Fitness',3],study:['Study','Growth',2]};
const PET_STAGES=[[0,'Newborn kitten'],[20,'Little kitten'],[60,'Playful kitten'],[120,'Young cat'],[220,'Grown cat'],[350,'Royal fluffball']];
const careHabits=(uid,key)=>{ const c=CARE.find(x=>x[0]===key); return c?hOf(uid).filter(c[3]):[]; };
function careDone(uid,key,d){
  if(key==='water'&&waterCount(uid,d)>=WATER_OK) return true;
  if(key==='meals') return cnt('meal_',MEALS,uid,d)>=2;
  if(key==='sleep'){
    const x=sleepDoc(uid,d);
    if(x&&x.hours>=SLEEP_TARGET) return true;
    return hOf(uid).some(h=>/sleep|bedtime|wake/i.test(h.name)&&h.start<=d&&logs.has(logKey(h.id,uid,d)));
  }
  return careHabits(uid,key).some(h=>h.start<=d&&logs.has(logKey(h.id,uid,d)));
}
function petLive(d){
  const mem=memberIds(); let pts=0;
  for(const [k] of CARE_ALL){
    const n=mem.filter(u=>careDone(u,k,d)).length;
    pts+= mem.length===1 ? n*2 : n;
  }
  return pts;
}
const petBank=()=>{ const m=new Map(); for(const f of fun) if(f.kind==='petday') m.set(f.date,f.points); return m; };
const petPointsOn=(d,bank)=>bank.has(d)?bank.get(d):petLive(d);
function petXP(){
  const bank=petBank(), today=todayStr(), set=new Set([...bank.keys(),...lastDays(70)]);
  let xp=0;
  for(const d of set) xp+= d===today ? petLive(d) : petPointsOn(d,bank);
  return xp;
}
function petStage(xp){
  let i=0; PET_STAGES.forEach((s,idx)=>{ if(xp>=s[0]) i=idx; });
  return {i,cur:PET_STAGES[i],next:PET_STAGES[i+1]||null};
}
function petMood(xp){
  const bank=petBank(), days=lastDays(3), today=petLive(days[2]);
  const avg=(petPointsOn(days[0],bank)+petPointsOn(days[1],bank))/2;
  if(xp===0&&today===0) return 'ok';
  const score=Math.max(avg,today);
  return score>=5?'happy':(score>=2?'ok':'sleepy');
}
const petName=()=>{ const f=fun.find(x=>x.id==='pet_name'); return (f&&f.name)||'Kitty'; };
async function savePetName(n){
  n=(n||'').trim().slice(0,20); if(!n) return;
  await setDoc(doc(cref(),'fun','pet_name'),{kind:'petname',name:n});
  toast('Named 🐱');
}
const banking=new Set();
function bankPetDays(){
  if(!funLoaded||!couple||!profile) return;
  const bank=petBank(), today=todayStr();
  for(const d of lastDays(70)){
    if(d===today||bank.has(d)||banking.has(d)) continue;
    const pts=petLive(d); if(pts<=0) continue;
    banking.add(d);
    setDoc(doc(cref(),'fun','petday_'+d),{kind:'petday',date:d,points:pts}).catch(()=>banking.delete(d));
  }
}
async function toggleCare(key){
  const d=todayStr();
  if(key==='sleep'){ tab='sleep'; $('kitmodal').classList.add('hidden'); render(); return; }
  if(key==='water'||key==='meals'){ tab='meals'; $('kitmodal').classList.add('hidden'); render(); return; }
  const hs=careHabits(me.uid,key).filter(h=>h.start<=d);
  if(!hs.length){ toast('Add a habit for this first'); return; }
  const done=hs.filter(h=>logs.has(logKey(h.id,me.uid,d)));
  if(done.length){
    for(const h of done) await deleteDoc(doc(db,'couples',profile.coupleId,'logs',logKey(h.id,me.uid,d)));
  }else{
    await setDoc(doc(db,'couples',profile.coupleId,'logs',logKey(hs[0].id,me.uid,d)),{habitId:hs[0].id,uid:me.uid,date:d});
    toast('The kitten says thank you 🐱💗');
  }
}
/* ---------- kitten health: shared, slow and gradual ---------- */
let pokeMsg=null;
const HDAYS=14, DECAY=0.82;
const lerp=(a,b,t)=>a+(b-a)*t, clamp01=x=>Math.max(0,Math.min(1,x));
const mixHex=(a,b,t)=>{ const p=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)); const x=p(a),y=p(b);
  return '#'+x.map((n,i)=>Math.round(lerp(n,y[i],t)).toString(16).padStart(2,'0')).join(''); };
function trackStarts(uid){
  const first=(...a)=>a.filter(Boolean).sort()[0]||null;
  return { food:earliestLog(uid,id=>id.startsWith('meal_')||id.startsWith('tea_')||id.startsWith('water_')),
    sleep:earliestFun(uid,'sleep'),
    spirit:first(earliestLog(uid,id=>id.startsWith('prayer_')),earliestFun(uid,'quran')) };
}
function dimDay(dim,uid,d,S){
  if(isSick(uid,d)) return null;
  if(dim==='habits') return dayScore(uid,d);
  const s=S[uid][dim]; if(dim==='spirit'){ if(d>=S.start||(s&&d>=s)) return spiritDay(uid,d); return null; } if(!s||d<s) return null;
  return dim==='food'?foodDay(uid,d):(dim==='sleep'?sleepDay(uid,d):spiritDay(uid,d));
}
/* recent days count most (each older day counts 18% less), so one bad day dents a little and a long streak of bad days sinks it */
function dimHealth(dim,S,prior){
  const days=lastDays(HDAYS+1).reverse(), vals=days.map(d=>avg(memberIds().map(u=>dimDay(dim,u,d,S))));
  if(prior!==undefined) for(let i=1;i<vals.length;i++) if(vals[i]===null) vals[i]=prior;
  let ws=0, wt=0;
  for(let i=1;i<vals.length;i++) if(vals[i]!==null){ const w=Math.pow(DECAY,i); ws+=vals[i]*w; wt+=w; }
  const base=wt?ws/wt:null;
  if(vals[0]!==null){ const exp=clamp01((nowH()-6)/16); ws+=Math.min(1,vals[0]+(1-exp)*(base===null?0.7:base)); wt+=1; }
  return wt?ws/wt:null;
}
/* goals: health drops the longer no open goal has been moved */
function goalHealth(){
  const t=goals.filter(g=>g.touched); if(!t.length) return null;
  const open=t.filter(g=>goalProgress(g)<1); if(!open.length) return 1;
  const lt=Math.max(...open.map(g=>g.touched)), sk=new Set(); for(const dk in (couple&&couple.sick)||{}){ const m=(couple.sick[dk]||{}); if(Object.values(m).some(Boolean)&&dk>=sickKey(fmt(new Date(lt)))) sk.add(dk); }
  const days=Math.max(0,(Date.now()-lt)/864e5-sk.size);
  return days<=2?1:Math.max(0.1,1-(days-2)/14*0.9);
}
const kittenStart=()=>{ const f=fun.find(x=>x.id==='kitten_start'); return (f&&f.date)||todayStr(); };
let startSaving=false;
function ensureKittenStart(){
  if(!funLoaded||!couple||!profile||startSaving||fun.some(x=>x.id==='kitten_start')) return;
  startSaving=true;
  setDoc(doc(cref(),'fun','kitten_start'),{kind:'kittenstart',date:todayStr()}).catch(()=>{ startSaving=false; });
}
const HW={habits:30,food:20,sleep:15,spirit:20,goals:15};
const HLAB={habits:'Habits',food:'Meals',sleep:'Sleep',spirit:'Spirit',goals:'Goals'};
function kittyHealth(){
  const S={}; for(const u of memberIds()) S[u]=trackStarts(u); S.start=kittenStart();
  const c={}; for(const k of ['habits','food','sleep','spirit']) c[k]=dimHealth(k,S,k==='spirit'?0.8:undefined);
  c.goals=goalHealth();
  let s=0, w=0; for(const k in HW) if(c[k]!==null){ s+=c[k]*HW[k]; w+=HW[k]; }
  const fresh=!w, v=fresh?0.75:s/w;
  const dark=c.spirit===null?0:clamp01((0.8-c.spirit)/0.7);
  return {c,v,fresh,dark,light:c.spirit!==null&&c.spirit>=0.85&&v>=0.8};
}
const hLabel=v=>v>=0.85?'Glowing':(v>=0.65?'Healthy':(v>=0.45?'Tired':(v>=0.25?'Weak':'Fading')));
const hColor=v=>`hsl(${Math.round(v*120)} 62% 46%)`;

const IMP='<path d="M-9 9 Q-11 -8 0 -11 Q11 -8 9 9 Q5 13 3 9 Q0 13 -3 9 Q-5 13 -9 9Z" fill="#0e0716"/><path d="M-8 -7 L-12 -18 L-3 -10Z M8 -7 L12 -18 L3 -10Z" fill="#0e0716"/><circle cx="-3.6" cy="-2" r="2" fill="#ff3b30"/><circle cx="3.6" cy="-2" r="2" fill="#ff3b30"/><path d="M-4 3.5 q4 3.5 8 0" stroke="#ff3b30" stroke-width="1.2" fill="none" stroke-linecap="round"/>';
const IMPS=[[24,72,1.5,.1],[176,64,1.5,.3],[22,142,1.7,.5],[178,140,1.7,.7],[100,16,1.4,.9]];
const WISPS=['M24 188 q-18 -34 2 -58 q14 -18 -2 -40','M176 188 q18 -34 -2 -58 q-14 -18 2 -40','M52 190 q-12 -26 6 -44','M150 190 q12 -26 -6 -44','M10 150 q16 -14 8 -34','M190 150 q-16 -14 -8 -34'];

function kittenSVG(stage,H,name,size){
  const v=H.v, dk=H.dark, w=clamp01((0.8-v)/0.8), sc=[0.5,0.62,0.74,0.86,0.95,1][stage]||1, u='k'+size;
  /* f must be declared before fur uses it */
  const f=clamp01((v-0.65)/0.3);
  const ink='#24203b', fur=mixHex(mixHex('#f58a1f','#ff9d3a',f),'#9a8b80',w*0.85), belly=mixHex('#ffe3c2','#cfc4b8',w*0.8), pink='#f7a8b8';
  const bx=lerp(52,36,w)+f*6, by=lerp(34,23,w)+f*3, cy=4-by, sad=w*5, bo=Math.min(1,w*1.3).toFixed(2);
  const happy=v>=0.78&&dk<0.3, ery=lerp(6,2.6,w).toFixed(1), m=lerp(8,-6,w), hi=(1-w*1.4).toFixed(2);
  const tail=`M46 -16 C${lerp(82,70,w)} ${lerp(-18,-8,w)} ${lerp(86,82,w)} ${lerp(-62,-2,w)} ${lerp(58,80,w)} ${lerp(-72,10,w)}`;
  const fluff=f>0.12?[[-bx+3,cy+9],[bx-3,cy+9],[-bx+8,cy-11],[bx-8,cy-11],[-bx*0.45,3],[bx*0.45,3]].map(([x,y])=>`<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(4+5*f).toFixed(1)}" fill="${fur}"/>`).join('')+`<path d="M-9 ${cy+16} l4.5 9 l4.5 -9 l4.5 9 l4.5 -9Z" fill="${belly}"/><ellipse cx="-12" cy="${cy-9}" rx="15" ry="5" fill="#fff" opacity="${(0.28*f).toFixed(2)}"/>`:'';
  const cheeks=f>0.12?`<path d="M-38 -76 l-9 -2 l6 6 l-9 3 l10 3Z M38 -76 l9 -2 l-6 6 l9 3 l-10 3Z" fill="${fur}" opacity="${f.toFixed(2)}"/>`:'';
  const eyes=happy
    ? `<path d="M-23 -83 q8 -11 16 0 M7 -83 q8 -11 16 0" stroke="${ink}" stroke-width="4" fill="none" stroke-linecap="round"/>`
    : `<ellipse cx="-15" cy="-84" rx="6" ry="${ery}" fill="${ink}"/><ellipse cx="15" cy="-84" rx="6" ry="${ery}" fill="${ink}"/>
       ${w<0.7?`<circle cx="-13" cy="-86" r="2" fill="#fff" opacity="${hi}"/><circle cx="17" cy="-86" r="2" fill="#fff" opacity="${hi}"/>`:''}
       <path d="M-24 ${(-90+sad*0.5).toFixed(1)} L-8 ${(-96-sad*0.6).toFixed(1)} M24 ${(-90+sad*0.5).toFixed(1)} L8 ${(-96-sad*0.6).toFixed(1)}" stroke="${ink}" stroke-width="2.5" stroke-linecap="round" opacity="${bo}"/>`;
  const face=`<ellipse cx="-15" cy="-77" rx="8" ry="3" fill="#3a2d4a" opacity="${(w*0.35).toFixed(2)}"/><ellipse cx="15" cy="-77" rx="8" ry="3" fill="#3a2d4a" opacity="${(w*0.35).toFixed(2)}"/>
    ${w>0.5?`<path d="M-15 -77 q-3 6 0 9 q3 -3 0 -9" fill="#7ec8ff" opacity="${clamp01((w-0.5)*2).toFixed(2)}"/>`:''}`;
  const ribs=w>0.45?`<path d="M-30 ${cy-4} q8 5 16 0 M-28 ${cy+4} q8 5 16 0 M14 ${cy-4} q8 5 16 0 M12 ${cy+4} q8 5 16 0" stroke="#7a5a44" stroke-width="2" fill="none" stroke-linecap="round" opacity="${clamp01((w-0.45)*1.8).toFixed(2)}"/>`:'';
  const nW=Math.ceil(dk*6), wisps=WISPS.slice(0,nW).map((p,i)=>`<path class="wisp" d="${p}" stroke="#3b1d5e" stroke-width="8" fill="none" stroke-linecap="round" stroke-opacity="${Math.min(0.55,dk*0.9).toFixed(2)}" style="animation-delay:${i*0.7}s"/>`).join('');
  const imps=IMPS.map(([x,y,s,t],i)=>{ const o=clamp01((dk-t+0.1)/0.25); return o>0.02?`<g transform="translate(${x} ${y}) scale(${s})" opacity="${o.toFixed(2)}"><g class="imp-in" style="animation-delay:${i*0.5}s">${IMP}</g></g>`:''; }).join('');
  const extra=happy?`<text x="150" y="48" font-size="22">💗</text><text x="34" y="62" font-size="16">✨</text>`:(w>0.3?`<text x="140" y="50" font-size="20" fill="#6f6a8a">z</text>`:'');
  return `<svg class="kit" viewBox="0 0 200 200" width="${size}" height="${size}" role="img" aria-label="${esc(name)} the kitten, ${hLabel(v)}">
    <defs><radialGradient id="${u}a"><stop offset="35%" stop-color="#1a0b2e" stop-opacity="${(dk*0.75).toFixed(2)}"/><stop offset="100%" stop-color="#1a0b2e" stop-opacity="0"/></radialGradient>
      <radialGradient id="${u}g"><stop offset="30%" stop-color="#ffd76a" stop-opacity=".55"/><stop offset="100%" stop-color="#ffd76a" stop-opacity="0"/></radialGradient></defs>
    ${dk>0.02?`<circle cx="100" cy="100" r="99" fill="url(#${u}a)"/>`:''}${H.light?`<circle cx="100" cy="105" r="95" fill="url(#${u}g)"/>`:''}${wisps}
    <ellipse cx="100" cy="188" rx="${(60*sc).toFixed(1)}" ry="7" fill="rgba(0,0,0,.12)"/>
    <g transform="translate(100 185) scale(${sc})">
      <path d="${tail}" stroke="${fur}" stroke-width="${(13+5*f).toFixed(1)}" fill="none" stroke-linecap="round"/>
      <ellipse cx="0" cy="${cy}" rx="${bx.toFixed(1)}" ry="${by.toFixed(1)}" fill="${fur}"/>
      <ellipse cx="0" cy="${(cy+6).toFixed(1)}" rx="${(bx*0.58).toFixed(1)}" ry="${(by*0.58).toFixed(1)}" fill="${belly}"/>
      ${ribs}${fluff}
      <ellipse cx="-24" cy="-3" rx="15" ry="9" fill="${fur}"/><ellipse cx="24" cy="-3" rx="15" ry="9" fill="${fur}"/>
      <g transform="translate(0 ${(w*9).toFixed(1)}) rotate(${(-w*5).toFixed(1)} 0 -60)">
        <path d="M-34 -104 L-30 -142 L-8 -116 Z M34 -104 L30 -142 L8 -116 Z" fill="${fur}"/>
        <path d="M-30 -108 L-28 -132 L-15 -115 Z M30 -108 L28 -132 L15 -115 Z" fill="${pink}"/>
        <circle cx="0" cy="-82" r="${lerp(38,35,w).toFixed(1)}" fill="${fur}"/>${cheeks}
        <path d="M-8 -118 v10 M0 -120 v12 M8 -118 v10" stroke="#c96a12" stroke-width="3" stroke-linecap="round" opacity="${(1-w*0.6).toFixed(2)}"/>
        ${stage>=2?`<path d="M-26 -50 q26 14 52 0" stroke="#e0457b" stroke-width="7" fill="none" stroke-linecap="round"/>`:''}
        ${stage>=4?`<circle cx="0" cy="-42" r="5.5" fill="#f2b134" stroke="#c98d10" stroke-width="1.5"/>`:''}
        ${eyes}${face}
        <ellipse cx="-27" cy="-72" rx="7" ry="4" fill="${pink}" opacity="${(0.6*(1-w)).toFixed(2)}"/><ellipse cx="27" cy="-72" rx="7" ry="4" fill="${pink}" opacity="${(0.6*(1-w)).toFixed(2)}"/>
        <path d="M-4 -75 h8 l-4 5 Z" fill="#e8708a"/>
        <path d="M0 -68 q-6 ${m.toFixed(1)} -13 ${(m*0.4).toFixed(1)} M0 -68 q6 ${m.toFixed(1)} 13 ${(m*0.4).toFixed(1)}" stroke="${ink}" stroke-width="3" fill="none" stroke-linecap="round"/>
        <path d="M-42 -76 l-18 -4 M-42 -70 l-18 2 M42 -76 l18 -4 M42 -70 l18 2" stroke="${ink}" stroke-width="2" stroke-linecap="round" opacity=".55"/>
        ${stage>=5&&w<0.5?`<text x="0" y="-146" text-anchor="middle" font-size="30">👑</text>`:''}
      </g>
    </g>${imps}${extra}</svg>`;
}

/* ---------- what the kitten says ---------- */
const SAY={
  spirit:['Mew… it feels so peaceful when you pray together 🤲 Maybe soon?','It’s getting dark around me… I can hear whispers 🥺 Please pray and read Quran, both of you.','I’m so scared… the shadows are all around me 😿 Please, I need the light. Pray, please.'],
  food:['My tummy is rumbling 🍽️ Did you both eat today?','I’m getting thin… please eat your meals, for me too 🥺','I can barely stand… I’m so hungry 😿 Please eat and look after each other.'],
  sleep:['Yaaawn… 😴 Sleep on time tonight?','I’m so tired… my eyes won’t stay open 🥺 Please rest well.','I can’t keep my eyes open any more… 😿 Please sleep, both of you.'],
  habits:['Our little habits help me grow 🌱 Shall we do some today?','I’m feeling weak… our habits have slipped 🥺 Even one small one helps.','I feel so faint… we stopped everything 😿 Please start with just one thing today.'],
  goals:['Our goals miss us 🎯 Tap one forward today?','I’m drooping… our goals haven’t moved in days 🥺','I’m fading… our goals were forgotten 😿 Move one forward, please.']
};
const HAPPY=['Purrrr 💗 I feel strong and warm!','Mew! 🐾 You two take such good care of me.','*rubs against you* 💞 Thank you!','Prrrr… everything feels light today ✨'];
const POKE=[['Prrr… 💗','*purrs and bumps your hand* 🐾','Mew mew! 😸'],['Mew… 🐾','*a weak little purr*','Mrrp… thank you 🥺'],['…mew… 😿','*barely lifts her head*','…still here… please help me 🥺']];
const hTier=v=>v>=0.55?0:(v>=0.3?1:2);
function kittySays(H){
  if(H.fresh) return 'Mew! 🐾 I’m brand new. Take care of each other and I’ll grow up strong!';
  let worst=null, wd=0.2;
  for(const k in H.c){ if(H.c[k]===null) continue; const d=(1-H.c[k])*(k==='spirit'?1.2:1); if(d>wd){ wd=d; worst=k; } }
  return worst?SAY[worst][hTier(H.c[worst])]:HAPPY[Number(todayStr().replace(/-/g,''))%HAPPY.length];
}

function careRows(pid){
  const d=todayStr();
  return CARE_ALL.map(([k,label,ic])=>{
    const a=careDone(me.uid,k,d), b=pid?careDone(pid,k,d):false;
    let st='<span class="st muted" title="Not yet">○</span>';
    if(pid){ if(a&&b) st='<span class="st" title="You both did it">🥰</span>'; else if(a||b) st='<span class="st" title="Only one of you so far">😢</span>'; }
    else if(a) st='<span class="st">🥰</span>';
    return `<div class="trow"><span>${ic} ${label}</span>
      <button class="tick ${a?'on':''}" style="--c:var(--me)" data-care="${k}" aria-label="${label}: ${a?'done, tap to undo':'tap when done'}">${a?'💗':''}</button>
      <span class="tick ro ${b?'on':''}" style="--c:var(--you)" aria-label="${pid?esc(nameOf(pid)):'Partner'}: ${b?'done':'not yet'}">${b?'💗':''}</span>${st}</div>`;
  }).join('');
}
function renderKitten(pid){
  bankPetDays();
  const H=kittyHealth(), xp=petXP(), st=petStage(xp), name=petName(), d=todayStr(), today=petLive(d);
  const hp=Math.round(H.v*100), prog=st.next?Math.round((xp-st.cur[0])/(st.next[0]-st.cur[0])*100):100;
  const marks=[[25,'Weak'],[50,'Tired'],[75,'Healthy']].map(([p,l])=>`<div class="mile ${hp>=p?'hit':''}" style="left:${p}%"><span>${l}</span></div>`).join('');
  const rows=Object.keys(HLAB).map(k=>{ const v=H.c[k];
    return `<div class="bar" style="grid-template-columns:70px 1fr 44px"><span>${HLAB[k]}</span><span class="b"><i style="width:${v===null?0:Math.round(v*100)}%;background:${v===null?'var(--line)':hColor(v)}"></i></span><small class="muted">${pct(v)}</small></div>`; }).join('');
  const chips=Object.keys(CARE_DEFAULTS).map(k=>{
    const lacking=memberIds().filter(u=>!careHabits(u,k).length);
    if(!lacking.length) return '';
    return `<button class="chip" data-addcare="${k}">+ ${esc(CARE_DEFAULTS[k][0])} habit for ${lacking.map(u=>esc(nameOf(u))).join(' &amp; ')}</button>`;
  }).join('');
  $('v-kitten').innerHTML=`
    <div class="card" style="text-align:center">
      ${kittenSVG(st.i,H,name,230)}
      <h2 style="margin-top:6px;font-size:28px">${esc(name)}</h2>
      <p style="margin:2px 0 0"><span class="tag">${hLabel(H.v)}</span> <span class="tag">${st.cur[1]}</span></p>
      <div class="bubble in" style="--c:var(--gold);margin:14px auto 0;text-align:left"><small>${esc(name)} says · tap me to pet me</small><p>${esc(pokeMsg||(jujuMood()||{}).t||kittySays(H))}</p></div>
      <div style="text-align:left;margin-top:16px"><b>Health</b> <span class="muted">${hp}%</span></div>
      <div class="track" style="margin:10px 0 30px" role="progressbar" aria-label="Kitten health" aria-valuenow="${hp}" aria-valuemin="0" aria-valuemax="100">
        <div class="fill" style="width:${hp}%;background:${hColor(H.v)}"></div>${marks}
        <div class="heart" style="left:${Math.max(4,Math.min(96,hp))}%;font-size:24px">🐾</div>
      </div>
    </div>
    <div class="card" style="margin-top:14px"><h3>What keeps ${esc(name)} healthy</h3>
      <p class="muted" style="margin:4px 0 8px;font-size:14px">Both of you count together, and the last few days count most. One missed day makes ${esc(name)} a little weaker. Many missed days in a row make ${esc(name)} much weaker. It always heals again, a little more with each good day.</p>
      <div class="bars">${rows}</div>
      <p class="muted" style="margin:10px 0 0;font-size:14px">Spirit is your prayers and Quran, and days you don’t log them count as missed. When they fade, shadows slowly gather around ${esc(name)}. Goals count when you tap +1 or −1 on one that is still open.</p>
    </div>
    <div class="card" style="margin-top:14px"><h3>Growing up</h3>
      <div class="gbar" role="progressbar" aria-valuenow="${prog}" aria-valuemin="0" aria-valuemax="100"><i style="width:${prog}%"></i></div>
      <p class="muted" style="margin:6px 0 0;font-size:14px">${xp} growth points · ${st.next?`${st.next[0]-xp} points until ${esc(st.next[1])}`:'Fully grown. Look at that fluff 👑'}</p>
    </div>
    <div class="card" style="margin-top:14px"><h3>Today’s care</h3>
      <p class="muted" style="margin:4px 0 8px">Care makes ${esc(name)} grow. 1 point each, 2 when you both do one, up to 10 a day. Today: <b>${today}/10</b></p>
      ${theadRow(pid)}${careRows(pid)}
      <p class="muted" style="margin:12px 0 0;font-size:14px">Water and meals come from your Meals tab (8 or more glasses, and 2 or more meals, count) and sleep from your Sleep tab (7 hours or more). Workout and study use your habits.</p>
      ${chips?`<p class="muted" style="margin:14px 0 0">Add the habits ${esc(name)} is waiting for:</p><div class="chips">${chips}</div>`:''}
    </div>
    <div class="card" style="margin-top:14px"><h3>Rename</h3>
      <div class="row" style="margin-top:8px"><input id="pn" style="flex:1;min-width:160px" maxlength="20" placeholder="Kitten’s name" value="${esc(name)}"><button class="btn small" id="pns">Save</button></div></div>`;
  const el=$('v-kitten');
  { const jm=jujuMood(); el.className=jm?'jr-'+jm.k:''; }
  el.querySelector('.kit').onclick=()=>{ const a=POKE[hTier(H.v)]; pokeMsg=a[Math.floor(Math.random()*a.length)]; renderKitten(pid); const k=$('v-kitten').querySelector('.kit'); if(k) k.classList.add('cheer'); };
  el.querySelectorAll('[data-care]').forEach(b=>b.onclick=()=>toggleCare(b.dataset.care));
  el.querySelectorAll('[data-addcare]').forEach(b=>b.onclick=()=>{
    const k=b.dataset.addcare, def=CARE_DEFAULTS[k], mem=memberIds();
    const lacking=mem.filter(u=>!careHabits(u,k).length);
    const owner= lacking.length===mem.length ? (mem.length>1?'both':me.uid) : lacking[0];
    addHabit(def[0],def[1],def[2],owner); toast('Habit added');
  });
  $('pns').onclick=()=>savePetName($('pn').value);
  $('pn').onkeydown=e=>{ if(e.key==='Enter') $('pns').click(); };
}

/* ===== FEELINGS: start ===== */
/* ---------- feelings (moods) ---------- */
const ZONES={
  y:{n:'Energised',d:'high energy · pleasant',c:'#f2b134',bg:'rgba(242,177,52,.2)'},
  g:{n:'Calm',d:'low energy · pleasant',c:'#3aa57a',bg:'rgba(58,165,122,.17)'},
  r:{n:'Tense',d:'high energy · unpleasant',c:'#e0586b',bg:'rgba(224,88,107,.17)'},
  b:{n:'Low',d:'low energy · unpleasant',c:'#5a7fd8',bg:'rgba(90,127,216,.17)'}
};
/* Word|emoji|other words people might type|what it means */
const VOC_RAW={
  y:`Happy|😊|glad pleased joyful|Feeling good and light, like things are right;Excited|🤩|thrilled pumped happy|Buzzing with anticipation for something good;Joyful|😄|delighted happy|Deep, bright happiness that spills out;Cheerful|😁|bubbly happy|Upbeat and sunny, easy to smile;Thrilled|🥳|elated|Very happy about something that just happened or is about to;Overjoyed|🥰|ecstatic happy|Happiness so big it is hard to hold in;Energised|⚡|energetic charged|Full of get-up-and-go;Playful|😜|silly fun|In a light, fun, teasing mood;Silly|🤪|goofy|Goofy and laughing at nothing much;Giddy|🤭||Lightheaded with excitement, can't stop smiling;Inspired|✨|creative|Sparked with ideas and the urge to create or do;Motivated|💪|driven|Ready to work toward something that matters;Determined|🔥|focused resolute|Set on getting it done, whatever it takes;Confident|😎|sure bold|Trusting yourself and what you can do;Proud|🥹|accomplished|Glad about something you or someone you love achieved;Triumphant|🏆|victorious|The joy of winning or finally getting through it;Amazed|😲|wow astonished|Struck with wonder at something unexpected;Surprised|😮||Caught off guard, for good or bad;Curious|🧐|intrigued|Wanting to find out more;Optimistic|🌞|positive|Expecting good things ahead;Hopeful|🌈||Believing things can still turn out well;Eager|🙌|keen|Can't wait to get started;Enthusiastic|🎉||Fully into it, with lots of energy;Lively|💃||Awake, active and full of spark;Adventurous|🧭||Up for something new and a little daring;Radiant|🌟|glowing|Glowing from the inside;Flirty|😘|romantic|Feeling playful and romantic;Cheeky|😏|naughty|Mischievous in a harmless, teasing way;Fired up|🚀||Pumped and charged to act;Free|🕊️|liberated|Unburdened, with room to breathe and choose;Lucky|🍀||Feeling that things worked out in your favour;Alive|🌸||Fully present and aware of being here;Hyped|🎶||Wound up with excitement and energy;Productive|✅||Getting things done and feeling good about it;Passionate|🔥|intense ardent|Deeply and warmly invested in something or someone;Fervent|🔥|zealous sincere|Burning with strong, sincere feeling;Elated|🎈|overjoyed|Lifted high with joy;Euphoric|🤩|blissful|Intensely, almost dizzily happy;Exhilarated|🎢|thrilled|Rushing with excitement after something bold or fast;Jubilant|🎊|rejoicing|Celebrating loudly in your heart;Ecstatic|🥳|overjoyed|Overflowing with joy;Gleeful|😆|merry|Delighted in a bubbly, almost mischievous way;Delighted|😃|pleased|Pleasantly and openly happy about something;Amused|😄|entertained|Finding something funny or delightful;Stoked|🤙|pumped|Really looking forward to it;Zesty|🍋|spirited|Fresh, spirited and full of zip;Spirited|🐎|lively|Full of life and a bit of fight;Feisty|🐯|sassy|Lively, with a bit of attitude;Sassy|💅|cheeky|Confident and a little cheeky with it;Mischievous|😈|naughty|Up to something playful, on purpose;Bold|🦁|brave|Willing to take a risk or speak up;Courageous|🛡️|brave|Acting with heart even though you are afraid;Fearless|🦅|brave|Not holding back, even when it is scary;Daring|🎯|risky|Ready to try something risky;Gutsy|🥊|brave|Taking a brave step;Empowered|✊|strong|Feeling you have the strength and the say to act;Unstoppable|🚀|invincible|Sure nothing can slow you down right now;Ambitious|📈|driven goal|Reaching for something bigger;Competitive|🏁|rivalry|Wanting to win or do better than before;Accomplished|🏅|achieved done|Proud after getting something meaningful done;Awe|🌌|wonder|Small and amazed in front of something vast and beautiful;Wonderstruck|🌠|awed|Full of wonder at something beautiful or vast;Dazzled|✨|stunned|Taken by something bright and impressive;Smitten|😍|infatuated crush|Quietly swept away by someone you adore;Infatuated|🥰|crush|Head over heels, a little carried away;Romantic|🌹|love|Warm and dreamy about love;Alert|👀|attentive|Sharp, focused and aware;Focused|🎯|locked in|Mind fully on one thing;Intrigued|🔍|curious|Pulled in and wanting to know more;Fascinated|🧠|captivated|Absorbed by something interesting;Invigorated|🌬️|refreshed|Refreshed and full of new energy;Renewed|🌱|reset|Feeling a fresh start inside;Celebratory|🎉|party|In the mood to celebrate;Smug|😏|pleased|Quietly pleased with yourself;Expectant|👀|anticipating|Waiting with hopeful anticipation;Vibrant|🌈|colourful|Full of colour and life;Spontaneous|🎈|impulsive|Up for doing something on the spur of the moment`,
  g:`Calm|😌|relaxed peaceful|Quiet inside, nothing pulling at you;Peaceful|🕊️|tranquil|At ease, with no worry in the way;Content|🙂|satisfied happy|Okay with how things are right now;Grateful|🙏|thankful|Thankful for what you have or what someone did;Thankful|🤲|appreciative|Appreciating a kindness or a blessing;Blessed|✨||Feeling that good things were given to you;Relaxed|😊|easy calm|Body and mind have let go of tension;Cozy|🧸|snug comfy|Warm, snug and comfortable;Safe|🛡️|secure|Protected, with nothing to fear;Secure|🏠||Steady, sure that things are stable;Loved|🥰|adored cherished|Feeling cared for by someone;Tender|💗|soft gentle|Soft-hearted and gentle toward someone;Serene|🌿||Deeply still and peaceful;Relieved|😮‍💨|phew|The weight lifted after a worry ended;Satisfied|😋||Having had enough, in a good way;Fulfilled|🌻||Feeling your life or effort has meaning;Mellow|🍃||Smooth, soft and unhurried;Chill|😎|laid-back|Easygoing, nothing is bothering you;Comfortable|🛋️||At ease in your body and surroundings;Balanced|⚖️||Everything feels in fair proportion;Centered|🧘|grounded|Grounded and in touch with yourself;Humble|🌱||Quietly grateful, with nothing to prove;Touched|🥹|moved|Moved by someone's kindness or a sweet moment;Appreciated|💐|valued|Feeling seen and valued for what you do;Nostalgic|🍂|sentimental|A warm ache for a time that has passed;Warm|☕||A friendly, glowing feeling inside;Rested|🛌|refreshed|Refreshed after proper sleep or a break;Sleepy|😴|drowsy tired|Drowsy and ready for sleep;Spiritually connected|🕌|iman|Close to Allah and at peace in your faith;Humbled|🌙||Aware of how small you are and how great Allah is;Cuddly|🫂||Wanting closeness and warmth with someone;Settled|🪴||Things have fallen into place;Patient|⏳||Able to wait without getting upset;Trusting|🤝||Feeling you can rely on someone;Understood|💞||Feeling that someone truly gets you;Tranquil|🌊|still|Still and smooth, like calm water;Quiet|🤫|hushed|Soft and still inside, without needing noise;Gentle|🪶|soft|Soft, kind and unhurried;Soothed|🫶|comforted|Eased after something was hurting;Comforted|🧣|consoled|Reassured when you needed it;Reassured|🤗|calmed|Worry eased by someone or something;Affectionate|🥰|fond|Warmly fond of someone and wanting to show it;Fond|💕|attached|A quiet, steady liking for someone;Adored|💖|cherished|Deeply treasured by someone;Cherished|🌷|treasured|Held dear and cared for;Cared for|🫂|looked after|Feeling looked after;Supported|🤝|backed|Knowing someone has your back;Accepted|🧡|welcome|Feeling you are okay just as you are;Belonging|🏡|included|Feeling you are part of something;Included|👥|part of|Welcome and counted in;Connected|🔗|close|Close and in tune with others;Close|💞|bonded|Near to someone in heart;Intimate|🕯️|close|Warm, private closeness;Devoted|💍|committed|Giving your steady love and loyalty;Faithful|🕋|loyal|Steady in your faith or in your loyalty;Prayerful|🤲|dua|In a quiet, praying state of heart;Reverent|🕌|respectful|Deep respect and awe toward Allah or something sacred;Wholesome|🧺|good|Simple, good and nourishing;Pure|🤍|clean|Clear-hearted and uncomplicated;Light|🕊️|weightless|Free of heaviness;Lighthearted|🎈|carefree|Unburdened and easy;Carefree|🌼|unbothered|No worries pulling at you;Unbothered|😌|calm|Not letting things get to you;At ease|🛋️|relaxed|No tension in body or mind;Refreshed|🚿|renewed|Revived after rest or a break;Recharged|🔋|rested|Energy back after rest;Restored|🌿|healed|Brought back to yourself;Healing|🩹|recovering|Slowly mending after something hard;Recovering|🌤️|getting better|Getting better step by step;Pleased|🙂|glad|Quietly glad about how things went;Glad|😊|happy|Plain, simple happiness;Grounded|🌳|steady|Steady, with your feet on the earth;Steady|⚓|stable|Even and reliable inside;Stable|🧱|balanced|Not tossed around by things;Clear|💧|clear-headed|Clear-minded, with nothing muddy;Present|🕰️|mindful|Fully here in the moment;Mindful|🧘‍♀️|aware|Paying gentle attention to now;Meditative|🪷|contemplative|Calm and inwardly focused;Contemplative|💭|thoughtful|Thinking something over slowly;Thoughtful|🤔|considerate|Careful and caring in your thoughts;Pensive|💭|thinking|Quietly deep in thought;Reflective|🪞|reflecting|Looking back and thinking things over;Sentimental|🥹|tender|Tender and moved by memories or meaningful things;Zen|☯️|centred|Calm, centred and unbothered;Nurtured|🌱|looked after|Feeling looked after and cared for;Welcomed|🚪|greeted|Warmly received;Respected|🏅|valued|Treated as someone who matters;Seen|👁️|noticed|Noticed and understood for who you are;Heard|👂|listened to|Listened to and taken seriously;Valued|💎|worth|Knowing you are worth something to others;Enough|✅|sufficient|Feeling you are enough as you are`,
  r:`Angry|😠|mad furious|A hot feeling that something is unfair or wrong;Furious|🤬|enraged angry|Intense anger that is hard to hold in;Frustrated|😤|angry|Blocked from something and getting nowhere;Irritated|😒|angry|Small things are getting under your skin;Annoyed|🙄|angry|Mildly bothered by something or someone;Anxious|😰|worried nervous uneasy|Uneasy about what might happen;Nervous|😬|anxious|Jittery before something that matters;Worried|😟|anxious|Your mind keeps returning to what could go wrong;Stressed|😖|anxious|Too much to handle and not enough time or energy;Overwhelmed|🤯|swamped|So much at once that you can't sort it out;Panicked|😱|anxious|Sudden fear, racing heart, hard to think;Scared|😨|afraid frightened|Afraid of something real or imagined;Tense|😣||Tight in body and mind, on edge;Restless|🌀|fidgety anxious|Can't settle, need to move or do something;Jittery|🫨||Shaky and wired, often from nerves or caffeine;Agitated|😾||Stirred up and unable to calm down;Embarrassed|😳||Awkward after feeling exposed or silly;Insecure|🫣|self-conscious|Doubting yourself or your place;Jealous|😒|envious|Afraid of losing something to someone else;Resentful|😡|bitter|Holding on to anger about something unfair;Betrayed|🗡️||Hurt because trust was broken;Disgusted|🤢||Strong dislike or revulsion;Shocked|😧||Stunned by something sudden;Defensive|🛡️||Guarding yourself against blame or criticism;Impatient|⏳||Wanting it to happen now;Pressured|🏋️||Feeling pushed to deliver or decide;Rushed|🏃||Hurrying with no time to breathe;Hangry|🍽️|hungry|Cranky because you are hungry;Cranky|😫|grumpy|Short-tempered and easily bothered;Dreading|😰||Fearing something that is coming up;Confused|😵‍💫|lost|Can't make sense of things or what to do;Triggered|⚡||Something touched an old sore spot;Offended|😤||Hurt by something said or done;Fed up|🙄||Had enough and can't take any more of it;Enraged|😡|furious|Overwhelmed by anger;Livid|🤬|furious|So angry your face feels hot;Outraged|😤|indignant|Angry at something that feels deeply unjust;Indignant|😠|offended|Angry at being treated unfairly;Irate|😡|angry|Very angry and showing it;Infuriated|🤬|angry|Made very angry by something;Exasperated|😩|fed up|Worn out by something repeating again and again;Bitter|🍋|resentful|Sour inside from old hurt;Spiteful|😾|vengeful|Wanting to hurt back;Vengeful|😈|revenge|Wanting to get even;Hostile|🥊|aggressive|Ready to fight or lash out;Aggressive|💢|hostile|Pushing hard, close to lashing out;Grumpy|😒|cranky|In a sour, snappy mood;Moody|🌩️|irritable|Feelings shifting quickly and heavily;Irritable|😖|touchy|Easily set off;Touchy|🌵|sensitive|Sensitive and easily upset;Edgy|🪒|on edge|On edge, ready to snap;On edge|⚡|edgy|Wound tight, waiting for something;Uneasy|😕|uncomfortable|A quiet sense that something isn't right;Apprehensive|😟|nervous|Wary about what's coming;Fearful|😨|afraid|Full of fear;Terrified|😱|scared|Gripped by strong fear;Alarmed|🚨|startled|Suddenly aware of danger;Startled|😲|jumpy|Jolted by something sudden;Paranoid|🕵️|suspicious|Sure something bad is going on;Suspicious|🤨|doubtful|Doubting someone or something;Distrustful|🙅|wary|Not able to trust right now;Threatened|🛑|unsafe|Feeling in danger or under attack;Trapped|🪤|cornered|Feeling you have no way out;Cornered|🐾|trapped|Backed into a corner with no good options;Desperate|🆘|frantic|Urgently needing a way out;Frantic|🏃|panicky|Rushing around, unable to settle;Flustered|😳|rattled|Thrown off and a bit of a mess;Rattled|🫨|shaken|Shaken up and thrown off balance;Shaken|😵|shocked|Upset after something frightening;Self-conscious|🫣|shy|Painfully aware of being watched;Awkward|😅|uncomfortable|Out of place and unsure what to do;Humiliated|🙈|shamed|Made to feel small in front of others;Mortified|😖|embarrassed|So embarrassed you wish you could vanish;Envious|💚|jealous|Wanting what someone else has;Possessive|🔒|clingy|Holding on tight out of fear of losing;Torn|💔|conflicted|Pulled between two things;Conflicted|⚖️|torn|Part of you wants one thing, part wants another;Ambivalent|🤷|unsure|Pulled in two directions, unsure how you feel;Overstimulated|🤯|overloaded|Too much noise, light or input at once, and your mind needs a break;Overloaded|📚|swamped|Too much to carry at once;Burdened|🎒|weighed down|Carrying more than feels fair;Wired|☕|buzzing|Buzzing and alert, hard to switch off;Hypervigilant|👁️|alert|Always watching for danger;Craving|🍫|urge|A strong pull toward something;Fixated|🔁|stuck on|Mind stuck circling one thing;Overthinking|🌀|ruminating|Mind going round and round;Impulsive|⚡|rash|Wanting to act now without thinking;Reckless|🎲|careless|Not caring about the risks;Stubborn|🪨|obstinate|Refusing to budge;Disrespected|😤|insulted|Feeling treated as if you don't matter;Provoked|🧨|baited|Pushed to react;Unsettled|🌪️|disturbed|Things feel off-balance;Disturbed|😧|upset|Bothered by something you saw or heard;Appalled|😨|horrified|Shocked and upset at something wrong;Horrified|😱|appalled|Strong shock and fear at something awful`,
  b:`Sad|😢|down blue unhappy upset|A heavy, low feeling, often after loss or disappointment;Tired|😩|exhausted|Low on energy and needing rest;Exhausted|😫|tired|Completely worn out, in body or mind;Drained|🪫|tired|Emptied out from giving or coping too much;Lonely|🥺|alone sad|Wanting connection and not feeling it;Down|😞|sad low|Low in mood, a bit flat;Disappointed|😞|sad let-down|Let down because things didn't go as hoped;Heartbroken|💔|sad|Deep pain from losing someone or something loved;Hurt|💔|sad|Pain from something someone said or did;Homesick|🏠||Missing home and what feels familiar;Bored|😑||Nothing is holding your interest;Numb|😶||Feeling nothing, as if emotions are switched off;Empty|🕳️||A hollow feeling, like something is missing inside;Gloomy|☁️|sad|A dark, heavy mood, like a grey day inside;Melancholy|🌧️|sad|A quiet, thoughtful sadness;Discouraged|😔||Losing confidence that effort will pay off;Guilty|😔||Feeling you did something wrong;Ashamed|🙈||Feeling there is something wrong with you, not just with what you did;Regretful|😔|sorry|Wishing you had done something differently;Grieving|🖤|mourning|Mourning a loss;Missing you|🥺|miss|Longing for someone who isn't near;Unmotivated|🥱||No push to start or keep going;Burnt out|🪫|burnout tired|Worn down by too much for too long;Stuck|🧱||Not moving forward and unsure how to;Weary|😪|tired|Deeply tired of carrying on;Fragile|🥀||Easily hurt right now, handle with care;Apathetic|😐||Not caring much either way;Wistful|🌫️||A soft sadness mixed with longing;Hopeless|🕯️||Feeling nothing will get better. It is worth sharing this with someone you trust;Worthless|🥀||Feeling you don't matter, which is not true. Please tell someone you trust;Left out|🚪|excluded|Feeling excluded from the group;Ignored|🔇||Feeling unseen or unheard;Sick|🤒|ill unwell|Unwell in body, which can weigh on your mood;Sore|🤕|achy pain|Aching or in pain;Longing|💭|yearning|A deep wish for something or someone;Distant|🌫️||Feeling far away from people or from yourself;Overlooked|🫥||Passed over when you deserved notice;Sluggish|🐌|lazy|Slow, heavy and low on drive;Foggy|🌁||Hard to think clearly;Low|🌑||Mood is down, with little energy;Bittersweet|🍂|nostalgic|Happy and sad at the same time;Vulnerable|🐚|exposed|Open and exposed, aware you could be hurt;Yearning|🌙|longing|A strong, aching wish for something or someone;Dejected|😞|downhearted|Low after hope was lost;Downhearted|💙|sad|Spirit sinking;Despondent|🌫️|hopeless|Spirits very low, with little hope;Despairing|🕳️|hopeless|Feeling hope has run out. It is worth telling someone you trust;Depressed|🌑|low|A deep, lasting low mood. If it stays, please talk to someone you trust or a doctor;Sorrowful|😢|sad|Deep sadness, often after loss;Mournful|🖤|grief|Sad in a quiet, heavy way;Bereaved|🕊️|loss|Grieving someone who has died;Heavy-hearted|💧|sad|A weight on your heart;Teary|😭|crying|Close to crying;Tearful|🥲|teary|Eyes wet, feelings close to the surface;Wounded|🩹|hurt|Deeply hurt by something said or done;Rejected|🚪|refused|Pushed away or turned down;Abandoned|🏚️|left|Left behind when you needed someone;Neglected|🥀|forgotten|Not given the care or attention you needed;Unwanted|💔|unloved|Feeling you aren't wanted;Unloved|🥀|unwanted|Feeling you aren't loved;Isolated|🧊|cut off|Cut off from other people;Alone|🌑|solitary|On your own, and feeling it;Excluded|🚫|left out|Kept out of something;Invisible|🫥|unseen|Feeling no one sees you;Small|🐜|insignificant|Feeling little or unimportant;Inadequate|📉|not enough|Feeling you aren't enough;Inferior|⬇️|less than|Feeling less than others;Incompetent|🙁|useless|Feeling you can't do it;Useless|🗑️|pointless|Feeling you aren't helping or aren't useful;Defeated|🏳️|beaten|Worn down after trying and losing;Beaten down|😞|crushed|Worn down by one blow after another;Crushed|🫠|devastated|Flattened by bad news;Devastated|🌪️|shattered|Hit very hard by a loss;Shattered|💥|broken|Feeling broken into pieces;Broken|🧩|shattered|Feeling in pieces;Lost|🧭|directionless|Not sure where you are going;Directionless|🧭|aimless|No sense of which way to go;Aimless|🍃|drifting|Drifting without a goal;Indifferent|😐|unbothered|Neither here nor there;Detached|🪟|disconnected|Feeling separated from what's happening;Disconnected|🔌|cut off|Out of touch with people or yourself;Dull|🌫️|flat|Flat, with no spark;Flat|➖|blank|No highs, no lows, just flat;Blank|⬜|empty|Mind and feelings gone quiet;Zoned out|😶‍🌫️|spaced out|Mind drifting away;Spaced out|🛸|dazed|Not really here;Dazed|💫|dizzy|Stunned and not quite clear;Groggy|🥴|sleepy|Heavy and slow, as if just woken;Lethargic|🐢|sluggish|Heavy, slow and low on energy;Listless|🥱|lifeless|No energy or interest;Lazy|🛋️|idle|Not wanting to do anything;Procrastinating|⏰|delaying|Putting off what needs doing;Overworked|💼|overloaded|Too much work for too long;Run-down|🪫|worn out|Worn down in body and spirit;Depleted|🫗|emptied|Used up, with nothing left to give;Spent|🥵|used up|All used up;Faint|😵|dizzy|Weak and light-headed;Nauseous|🤢|queasy|Sick to the stomach;Ill|🤧|sick|Unwell;Achy|🤕|sore|Dull pain all over;Headachy|🤕|headache|A head that hurts;Crampy|😣|cramps|Aching low in the belly;Hungry|🍽️|starving|Needing food;Thirsty|🥤|dry|Needing water;Cold|🥶|freezing|Chilly and uncomfortable;Hot|🥵|overheated|Too warm and uncomfortable;Sleep-deprived|🌙|insomnia|Not enough sleep;Lovesick|💘|pining|Aching for someone;Pining|🌙|longing|Longing for someone far away;Heartsick|💔|lovesick|Sick at heart;Remorseful|😔|sorry|Deeply sorry for what you did;Sorry|🙏|apologetic|Wishing you could take it back;Pessimistic|🌧️|negative|Expecting things to go wrong;Cynical|🙄|doubtful|Doubting that people mean well;Disillusioned|🥀|let down|Let down after finding things are not as you believed;Discontent|😒|unsatisfied|Not satisfied with how things are;Dissatisfied|📋|unhappy|Not getting what you hoped for;Unfulfilled|🕳️|empty|Feeling something meaningful is missing;Shy|🫣|timid|Hesitant around other people;Timid|🐭|shy|Nervous and hesitant`
};
const VOC=[]; for(const z of Object.keys(VOC_RAW)) for(const row of VOC_RAW[z].split(';')){ const [w,e,s,t]=row.split('|'); VOC.push({w,e,z,s:s||'',t:t||''}); }
const FL_TAGS=['🕌 Prayer','😴 Sleep','📚 Study','👨‍👩‍👧 Family','💞 Us','🏃 Body','🍽️ Food','💼 Work','👯 Friends','🌫️ Nothing specific'];
const FL_EMOJI=['😊','😄','🥰','😌','🥹','😎','🤔','😮‍💨','😢','😔','😞','😰','😠','😤','😴','🤒','🥱','💗','✨','🌧️','🌈','🔥','🫠','😶‍🌫️'];
const FL_TTL=24*3600*1000, FL_MAX=3;
/* meanings for words people often add themselves, used until someone writes their own */
const FL_FALLBACK={impassioned:'Filled with strong, intense feeling or deep conviction about something',passionate:'Deeply and warmly invested in something or someone',bittersweet:'Happy and sad at the same time',ambivalent:'Pulled in two directions, unsure how you feel',overstimulated:'Too much noise, light or input at once, and your mind needs a break',sentimental:'Tender and moved by memories or meaningful things',vulnerable:'Open and exposed, aware you could be hurt',conflicted:'Part of you wants one thing, part wants another',pensive:'Quietly deep in thought',reflective:'Looking back and thinking things over',yearning:'A strong, aching wish for something or someone',wired:'Buzzing and alert, hard to switch off',zen:'Calm, centred and unbothered',nurtured:'Feeling looked after and cared for',fervent:'Burning with strong, sincere feeling'};
const nz=s=>String(s||'').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^\p{L}\p{N}\s-]/gu,'').replace(/\s+/g,' ').trim();
const cap=s=>s.charAt(0).toUpperCase()+s.slice(1);
const lev=(a,b)=>{ const m=a.length,n=b.length; if(Math.abs(m-n)>2) return 9; let p=Array.from({length:n+1},(_,j)=>j); for(let i=1;i<=m;i++){ const c=[i]; for(let j=1;j<=n;j++) c[j]=Math.min(p[j]+1,c[j-1]+1,p[j-1]+(a[i-1]===b[j-1]?0:1)); p=c; } return p[n]; };
const firstEmoji=v=>{ v=(v||'').trim(); if(!v) return ''; try{ return [...new Intl.Segmenter(undefined,{granularity:'grapheme'}).segment(v)][0].segment; }catch(e){ return Array.from(v)[0]||''; } };
const moodsOf=uid=>fun.filter(f=>f.kind==='mood'&&f.uid===uid).sort((a,b)=>b.at-a.at);
const curMood=uid=>{ const m=moodsOf(uid)[0]; return m&&Date.now()-m.at<FL_TTL?m:null; };
const customFeels=()=>fun.filter(f=>f.kind==='feeling').map(f=>({w:f.w,e:f.e,z:f.z,s:'',t:f.t||FL_FALLBACK[nz(f.w)]||'',c:1}));
function allFeels(){ const seen=new Set(VOC.map(f=>nz(f.w))), out=[...VOC]; for(const c of customFeels()){ const k=nz(c.w); if(!seen.has(k)){ seen.add(k); out.push(c); } } return out; }
const feelOf=w=>allFeels().find(f=>nz(f.w)===nz(w));
const feelText=w=>(feelOf(w)||{}).t||'';
function feelUse(){ const m=new Map(); for(const x of moodsOf(me.uid)){ for(const f of [x,...(x.more||[])]){ const k=nz(f.w); m.set(k,(m.get(k)||0)+1); } } return m; }
function matchFeels(q0){
  const q=nz(q0); if(!q) return [];
  const use=feelUse(), out=[];
  for(const f of allFeels()){
    const w=nz(f.w), parts=w.split(/[\s-]+/), syn=nz(f.s).split(' ').filter(Boolean);
    let sc=0;
    if(w===q) sc=100;
    else if(w.startsWith(q)) sc=80;
    else if(parts.some(p=>p.startsWith(q))) sc=70;
    else if(syn.some(p=>p===q||p.startsWith(q))) sc=55;
    else if(q.length>=3&&w.includes(q)) sc=45;
    if(sc) out.push([sc+(use.get(w)||0)*.5,f]);
  }
  if(!out.length&&q.length>=4){ /* nothing direct: forgive a typo */
    const th=q.length>=6?2:1;
    for(const f of allFeels()){ const w=nz(f.w), parts=w.split(/[\s-]+/), syn=nz(f.s).split(' ').filter(Boolean);
      if(lev(w,q)<=th||parts.some(p=>lev(p,q)<=th)||lev(w.slice(0,q.length),q)<=th||syn.some(p=>lev(p,q)<=th)) out.push([30,f]); }
  }
  return out.sort((a,b)=>b[0]-a[0]||a[1].w.localeCompare(b[1].w)).slice(0,14).map(x=>x[1]);
}
const flRd=k=>{ try{ return localStorage.getItem(k); }catch(e){ return null; } };
const flWr=(k,v)=>{ try{ localStorage.setItem(k,v); }catch(e){} };
const flZ=z=>ZONES[z]||ZONES.g;
const flVars=z=>`--zc:${flZ(z).c};--zb:${flZ(z).bg}`;
const flMore=m=>Array.isArray(m.more)?m.more:[];

/* the little box in the header: my feeling as the icon, the partner's feeling as a bubble */
function renderMoodChip(){
  const b=$('moodbtn'); if(!b||!couple||!me) return;
  const pid=partnerId(), mine=curMood(me.uid), th=pid?curMood(pid):null, show=th||(!pid?mine:null);
  const unread=th&&th.at>Number(flRd('rr_mood_seen_'+me.uid)||0), extra=show?flMore(show).length:0;
  b.innerHTML=`${show?`<span class="flbub" style="${flVars(show.z)}">${show.e} ${esc(show.w)}${extra?` +${extra}`:''}</span>`:''}<span aria-hidden="true">${mine?mine.e:'💭'}</span>${unread?'<i class="fldot"></i>':''}`;
  b.setAttribute('aria-label',`Feelings${show?`: ${show.w}${extra?` and ${extra} more`:''}`:''}${unread?', new':''}`);
}

let MS={v:'home',q:'',z:'y',sel:[],main:0,info:null,editM:null,mtext:'',tags:[],why:'',nf:null};
const flReset=()=>{ MS={v:'home',q:'',z:'y',sel:[],main:0,info:null,editM:null,mtext:'',tags:[],why:'',nf:null}; };
const flChip=f=>`<button class="flchip" style="${flVars(f.z)}" data-m="pick" data-k="${esc(nz(f.w))}" aria-pressed="${MS.sel.some(x=>nz(x.w)===nz(f.w))}">${f.e} ${esc(f.w)}</button>`;
const flAbout=f=>{
  const ed=MS.editM&&nz(MS.editM)===nz(f.w);
  return `<div class="flinfo" style="${flVars(f.z)}"><span class="flbig" style="font-size:30px">${f.e}</span><div style="flex:1;min-width:0"><b>${esc(f.w)}</b> <small class="muted">· ${flZ(f.z).n}</small>${ed
    ?`<input id="flmean" type="text" maxlength="90" placeholder="What does it mean to you?" value="${esc(MS.mtext)}" style="margin:6px 0"><div class="row" style="gap:6px"><button class="btn small" data-m="msave">Save</button><button class="btn ghost small" data-m="mcancel">Cancel</button></div>`
    :`<div>${f.t?esc(f.t):'<span class="muted">No description yet.</span>'}</div>${f.c?`<button class="flx" style="padding:2px 0;font-size:13px;color:var(--me);font-weight:700" data-m="medit">✏️ ${f.t?'Edit':'Add'} the meaning</button>`:''}`}</div></div>`;
};
function flStrip(uid){
  const ms=moodsOf(uid);
  return `<div class="flstrip" aria-label="Last 7 days">${lastDays(7).map(d=>{ const m=ms.find(x=>x.date===d); return m?`<i title="${esc(d)}: ${esc(m.w)}" style="background:${flZ(m.z).bg}">${m.e}</i>`:`<i title="${esc(d)}">·</i>`; }).join('')}</div>`;
}
function flCard(uid,title){
  const m=moodsOf(uid)[0];
  if(!m) return `<div class="flcard"><b>${title}</b><span class="muted">No feeling shared yet</span></div>`;
  const old=Date.now()-m.at>=FL_TTL, more=flMore(m), mean=feelText(m.w);
  return `<div class="flcard" style="${flVars(m.z)}"><div class="row" style="justify-content:space-between;flex-wrap:nowrap"><b>${title}</b><small class="muted">${old?'last felt ':''}${ago(m.at)}</small></div>
    <div class="row" style="flex-wrap:nowrap;gap:12px"><span class="flbig">${m.e}</span><div><div style="font-family:var(--head);font-size:22px;font-weight:600">${esc(m.w)}</div><small class="muted">${flZ(m.z).n} · ${flZ(m.z).d}</small></div></div>
    ${mean?`<div class="muted" style="font-size:14px">${esc(mean)}</div>`:''}
    ${more.length?`<div class="flalso"><small class="muted">Also feeling</small>${more.map(f=>`<div>${f.e} <b>${esc(f.w)}</b>${feelText(f.w)?` <span class="muted">· ${esc(feelText(f.w))}</span>`:''}</div>`).join('')}</div>`:''}
    ${(m.tags||[]).length?`<div class="row" style="gap:6px">${m.tags.map(t=>`<span class="tag">${esc(t)}</span>`).join('')}</div>`:''}
    ${m.why?`<div class="flwhy">${esc(m.why)}</div>`:''}
    ${flStrip(uid)}</div>`;
}
function renderMood(){
  const el=$('moodbody'); if(!el||!couple||!me) return;
  const pid=partnerId();
  if(MS.v==='home'){
    const all=fun.filter(f=>f.kind==='mood').sort((a,b)=>b.at-a.at).slice(0,12);
    el.innerHTML=`<div class="fl"><div class="row" style="justify-content:space-between"><h2>Feelings 💭</h2><button class="btn ghost small" data-m="close">Close</button></div>
      ${pid?flCard(pid,esc(nameOf(pid))):''}${flCard(me.uid,pid?'Me':'How I feel')}
      <button class="btn" data-m="new">How are you feeling? 💗</button>
      ${all.length?`<div><h3 style="font-size:16px;margin-bottom:4px">Recent</h3>${all.map(m=>`<div class="flrow"><span class="em">${m.e}</span><div style="flex:1;min-width:0"><b>${m.uid===me.uid?'Me':esc(nameOf(m.uid))}</b> felt <b style="color:${flZ(m.z).c}">${esc(m.w)}</b>${flMore(m).map(f=>` <span class="muted">+</span> <b style="color:${flZ(f.z).c}">${esc(f.w)}</b>`).join('')} <small class="muted">· ${ago(m.at)}</small>${(m.tags||[]).length?`<div><small class="muted">${m.tags.map(esc).join(' · ')}</small></div>`:''}${m.why?`<div class="flwhy" style="margin-top:4px">${esc(m.why)}</div>`:''}</div>${m.uid===me.uid?`<button class="x flx" data-m="del" data-id="${esc(m.id)}" aria-label="Delete this entry">×</button>`:''}</div>`).join('')}</div>`:''}</div>`;
  }else if(MS.v==='pick'){
    el.innerHTML=`<div class="fl"><div class="row" style="justify-content:space-between"><button class="btn ghost small" data-m="home">← Back</button><h2 style="font-size:20px">How are you feeling?</h2></div>
      <input id="flq" type="text" placeholder="Type a feeling…" autocomplete="off" maxlength="28" value="${esc(MS.q)}"><div id="flres"></div></div>`;
    renderPickRes();
  }else if(MS.v==='newf'){
    const n=MS.nf;
    el.innerHTML=`<div class="fl"><div class="row" style="justify-content:space-between"><button class="btn ghost small" data-m="pick-back">← Back</button><h2 style="font-size:20px">New feeling ➕</h2></div>
      <p class="muted" style="margin:0">Name it, give it an emoji and say where it sits. Then it’s saved for both of you. 💗</p>
      <input id="nfw" type="text" maxlength="28" placeholder="Feeling name" value="${esc(n.w)}">
      <input id="nfm" type="text" maxlength="90" placeholder="What does it mean to you? (optional)" value="${esc(n.t||'')}">
      <div><small class="muted">Emoji</small><div class="flgrid">${FL_EMOJI.map(e=>`<button class="flchip" data-m="nfe" data-e="${e}" aria-pressed="${n.e===e}" style="--zc:var(--me);--zb:transparent">${e}</button>`).join('')}</div>
      <div class="row" style="margin-top:8px"><input id="nfet" type="text" placeholder="…or type your own" style="max-width:190px" value="${FL_EMOJI.includes(n.e)?'':esc(n.e)}"><span id="nfprev" class="flbig" style="font-size:30px">${n.e||''}</span></div></div>
      <div><small class="muted">Where does it sit?</small><div class="flzones">${Object.keys(ZONES).map(z=>`<button class="flzone" data-m="nfz" data-z="${z}" aria-pressed="${n.z===z}" style="${flVars(z)}"><b>${ZONES[z].n}</b><small>${ZONES[z].d}</small></button>`).join('')}</div></div>
      <button class="btn" data-m="nfsave" ${n.w.trim()&&n.e&&n.z?'':'disabled style="opacity:.45"'}>Save feeling</button></div>`;
  }else if(MS.v==='why'){
    const main=MS.sel[MS.main]||MS.sel[0];
    el.innerHTML=`<div class="fl"><div class="row" style="justify-content:space-between"><button class="btn ghost small" data-m="chg">← Change</button><h2 style="font-size:20px">Why? <small class="muted">(optional)</small></h2></div>
      ${[main,...MS.sel.filter(f=>f!==main)].map(f=>`<div class="flcard" style="${flVars(f.z)}"><div class="row" style="flex-wrap:nowrap;gap:12px"><span class="flbig">${f.e}</span><div><div style="font-family:var(--head);font-size:20px;font-weight:600">${esc(f.w)}${MS.sel.length>1&&f===main?' <small class="muted">· main</small>':''}</div><small class="muted">${f.t?esc(f.t):`${flZ(f.z).n} · ${flZ(f.z).d}`}</small></div></div></div>`).join('')}
      <div class="flgrid">${FL_TAGS.map(t=>`<button class="flchip" data-m="tag" data-t="${esc(t)}" aria-pressed="${MS.tags.includes(t)}" style="--zc:var(--me);--zb:transparent">${esc(t)}</button>`).join('')}</div>
      <textarea id="flwhy" maxlength="600" placeholder="Want to say more? Only if you like…">${esc(MS.why)}</textarea>
      <button class="btn" data-m="save">Share how I feel 💗</button></div>`;
  }
}
function renderPickRes(){
  const el=$('flres'); if(!el) return;
  const q=MS.q.trim(); let h='';
  /* what you've picked so far (up to 3, tap the star to choose the main one) */
  if(MS.sel.length){
    h+=`<div class="fltray"><small class="muted">${MS.sel.length>1?'Your feelings (★ = main)':'Your feeling'}</small><div class="flgrid">${MS.sel.map((f,i)=>`<span class="fltag" style="${flVars(f.z)}">${MS.sel.length>1?`<button data-m="main" data-i="${i}" aria-label="Make ${esc(f.w)} the main feeling" aria-pressed="${i===MS.main}">${i===MS.main?'★':'☆'}</button>`:''}${f.e} ${esc(f.w)}<button data-m="rm" data-i="${i}" aria-label="Remove ${esc(f.w)}">×</button></span>`).join('')}</div><button class="btn" data-m="next" style="margin-top:8px;width:100%">Next →</button></div>`;
  }
  const info=MS.info&&feelOf(MS.info);
  h+=info?flAbout(info):`<p class="muted" style="margin:0;font-size:14px">Tap a feeling to see what it means ✨ You can pick up to ${FL_MAX}.</p>`;
  if(q){
    const ms=matchFeels(q), exact=ms.some(f=>nz(f.w)===nz(q));
    h+=ms.length?`<div class="flgrid">${ms.map(flChip).join('')}</div>`:`<p class="muted" style="margin:4px 0">No feeling with that name yet.</p>`;
    if(!exact&&nz(q).length>=2) h+=`<button class="flchip" data-m="addnew" style="margin-top:6px;border-style:dashed;--zc:var(--me);--zb:transparent">➕ Add “${esc(q)}” as a new feeling</button>`;
  }else{
    const use=feelUse(), all=allFeels(), rec=[...use.entries()].sort((a,b)=>b[1]-a[1]).slice(0,8).map(([k])=>all.find(f=>nz(f.w)===k)).filter(Boolean);
    const cu=customFeels();
    if(rec.length) h+=`<small class="muted">Your usual feelings</small><div class="flgrid" style="margin:4px 0 12px">${rec.map(flChip).join('')}</div>`;
    if(cu.length) h+=`<small class="muted">✨ Our own feelings</small><div class="flgrid" style="margin:4px 0 12px">${cu.map(flChip).join('')}</div>`;
    h+=`<small class="muted">Or browse by how it feels</small><div class="flzones" style="margin:4px 0 10px">${Object.keys(ZONES).map(z=>`<button class="flzone" data-m="zone" data-z="${z}" aria-pressed="${MS.z===z}" style="${flVars(z)}"><b>${ZONES[z].n}</b><small>${ZONES[z].d}</small></button>`).join('')}</div>
      <div class="flgrid">${(()=>{ const zl=all.filter(f=>f.z===MS.z), lim=MS.showAll?zl.length:30; return zl.slice(0,lim).map(flChip).join('')+(zl.length>lim?`<button class="flchip" data-m="more" style="border-style:dashed;--zc:var(--me);--zb:transparent">Show all ${zl.length} ▾</button>`:''); })()}</div>`;
  }
  el.innerHTML=h;
}
/* add or remove a feeling from the picked list (max 3) */
function flToggle(f){
  const i=MS.sel.findIndex(x=>nz(x.w)===nz(f.w));
  MS.info=f.w; MS.editM=null;
  if(i>=0){ MS.sel.splice(i,1); if(MS.main>=MS.sel.length) MS.main=0; else if(i<MS.main) MS.main--; }
  else if(MS.sel.length>=FL_MAX){ toast(`Up to ${FL_MAX} feelings. Remove one first.`); }
  else MS.sel.push(f);
}
const flClearQ=()=>{ MS.q=''; const q=$('flq'); if(q) q.value=''; };
async function saveFeeling(){
  const n=MS.nf, w=(n.w||'').trim().slice(0,28); if(!w||!n.e||!n.z) return;
  const ex=allFeels().find(x=>nz(x.w)===nz(w)); let f=ex;
  if(!ex){
    const t=((n.t||'').trim()||FL_FALLBACK[nz(w)]||'').slice(0,90);
    try{ await setDoc(doc(cref(),'fun','feel_'+(nz(w).replace(/\s+/g,'-')||'x')),{kind:'feeling',w,e:n.e,z:n.z,t,by:me.uid,at:Date.now()}); }
    catch(e){ toast('Could not save that feeling. Try again.'); return; }
    f={w,e:n.e,z:n.z,s:'',t,c:1};
  }
  flToggle(f); if(!MS.sel.some(x=>nz(x.w)===nz(f.w))&&MS.sel.length<FL_MAX) MS.sel.push(f);
  MS.v='pick'; flClearQ(); renderMood();
}
async function saveMeaning(){
  const f=feelOf(MS.editM), t=(MS.mtext||'').trim().slice(0,90); if(!f||!f.c) return;
  const d=fun.find(x=>x.kind==='feeling'&&nz(x.w)===nz(f.w)); if(!d) return;
  const {id,...rest}=d;
  try{ await setDoc(doc(cref(),'fun',id),{...rest,t}); }catch(e){ toast('Could not save. Try again.'); return; }
  MS.sel.forEach(x=>{ if(nz(x.w)===nz(f.w)) x.t=t; });
  MS.editM=null; renderPickRes(); toast('Meaning saved 💗');
}
async function saveMood(){
  if(!MS.sel.length) return;
  const main=MS.sel[MS.main]||MS.sel[0], rest=MS.sel.filter(f=>f!==main).map(f=>({w:f.w,e:f.e,z:f.z}));
  const at=Date.now();
  try{ await setDoc(doc(cref(),'fun',`mood_${at}_${me.uid}`),{kind:'mood',uid:me.uid,at,date:todayStr(),w:main.w,e:main.e,z:main.z,more:rest,tags:MS.tags,why:MS.why.trim().slice(0,600)}); }
  catch(e){ toast('Could not save. Try again.'); return; }
  outbox({kind:'mood',w:main.w,e:main.e});
  toast(`Shared: ${[main,...rest].map(f=>f.e).join(' ')} ${main.w}${rest.length?` +${rest.length}`:''}`);
  flReset(); renderMood(); renderMoodChip();
}
async function deleteMood(id){
  if(!id||!id.startsWith('mood_')||!id.endsWith('_'+me.uid)) return;
  if(confirm('Delete this entry?')) await deleteDoc(doc(cref(),'fun',id));
}
const closeMood=()=>{ $('moodmodal').classList.add('hidden'); flReset(); };
$('moodbtn').onclick=()=>{ flReset(); flWr('rr_mood_seen_'+me.uid,String(Date.now())); renderMood(); $('moodmodal').classList.remove('hidden'); renderMoodChip(); };
$('moodmodal').onclick=e=>{ if(e.target===$('moodmodal')) closeMood(); };
const openEnergy=()=>{ planTab='plan'; enOpen=true; renderPlan(); $('planmodal').classList.remove('hidden'); document.body.style.overflow='hidden'; $('planmodal').scrollTop=0; };
const openPlan=()=>{ planTab=''; renderPlan(); $('planmodal').classList.remove('hidden'); document.body.style.overflow='hidden'; $('planmodal').scrollTop=0; };
const closePlan=()=>{ $('planmodal').classList.add('hidden'); document.body.style.overflow=''; };
$('planbtn').onclick=openPlan;
$('moodbody').onclick=e=>{
  const t=e.target.closest('[data-m]'); if(!t) return;
  const a=t.dataset.m;
  if(a==='close') closeMood();
  else if(a==='home'){ flReset(); renderMood(); }
  else if(a==='new'){ flReset(); MS.v='pick'; renderMood(); setTimeout(()=>{ const q=$('flq'); if(q) q.focus(); },60); }
  else if(a==='zone'){ MS.z=t.dataset.z; MS.showAll=false; renderPickRes(); }
  else if(a==='more'){ MS.showAll=true; renderPickRes(); }
  else if(a==='pick'){ const f=allFeels().find(x=>nz(x.w)===t.dataset.k); if(f){ flToggle(f); if(MS.q){ flClearQ(); } renderPickRes(); } }
  else if(a==='rm'){ const i=+t.dataset.i; MS.sel.splice(i,1); if(MS.main>=MS.sel.length) MS.main=0; else if(i<MS.main) MS.main--; renderPickRes(); }
  else if(a==='main'){ MS.main=+t.dataset.i; renderPickRes(); }
  else if(a==='next'){ if(MS.sel.length){ MS.v='why'; renderMood(); } }
  else if(a==='addnew'){ MS.nf={w:cap(MS.q.trim()),e:'',z:'',t:''}; MS.v='newf'; renderMood(); }
  else if(a==='medit'){ const f=feelOf(MS.info); if(f){ MS.editM=f.w; MS.mtext=f.t||''; renderPickRes(); const i=$('flmean'); if(i) i.focus(); } }
  else if(a==='mcancel'){ MS.editM=null; renderPickRes(); }
  else if(a==='msave') saveMeaning();
  else if(a==='pick-back'){ MS.v='pick'; renderMood(); }
  else if(a==='nfe'){ MS.nf.e=t.dataset.e; renderMood(); }
  else if(a==='nfz'){ MS.nf.z=t.dataset.z; renderMood(); }
  else if(a==='nfsave') saveFeeling();
  else if(a==='tag'){ const v=t.dataset.t; MS.tags=MS.tags.includes(v)?MS.tags.filter(x=>x!==v):[...MS.tags,v]; renderMood(); }
  else if(a==='save') saveMood();
  else if(a==='chg'){ MS.v='pick'; renderMood(); }
  else if(a==='del') deleteMood(t.dataset.id);
};
$('moodbody').addEventListener('input',e=>{
  const id=e.target.id, okBtn=()=>{ const b=$('moodbody').querySelector('[data-m="nfsave"]'); if(b){ const ok=MS.nf.w.trim()&&MS.nf.e&&MS.nf.z; b.disabled=!ok; b.style.opacity=ok?'':'.45'; } };
  if(id==='flq'){ MS.q=e.target.value; renderPickRes(); }
  else if(id==='flwhy') MS.why=e.target.value;
  else if(id==='nfw'){ MS.nf.w=e.target.value; okBtn(); }
  else if(id==='nfm') MS.nf.t=e.target.value;
  else if(id==='flmean') MS.mtext=e.target.value;
  else if(id==='nfet'){ MS.nf.e=firstEmoji(e.target.value); $('nfprev').textContent=MS.nf.e; okBtn(); }
});
$('moodbody').addEventListener('keydown',e=>{
  if(e.key==='Enter'&&e.target.id==='flq'){ e.preventDefault(); const q=MS.q.trim();
    if(!q){ if(MS.sel.length){ MS.v='why'; renderMood(); } return; }
    const ms=matchFeels(q);
    if(ms.length){ flToggle(ms[0]); flClearQ(); renderPickRes(); }
    else{ MS.nf={w:cap(q),e:'',z:'',t:''}; MS.v='newf'; renderMood(); } }
});
/* ===== FEELINGS: end ===== */

function sickCardHTML(pid){
  const d=todayStr(), y=yesterdayStr(), mine=isSick(me.uid,d), their=pid&&isSick(pid,d), my_y=isSick(me.uid,y);
  const yb=my_y?'':'<button class="btn ghost small" data-sick="y" data-on="1">I was sick yesterday too</button>';
  const ptl=their?`<p style="margin:8px 0 0;font-size:14px">${esc(nameOf(pid))} is on a sick day 🤒 Be extra gentle today 💗</p>`:'';
  if(!mine&&!their) return '';
  if(!mine) return `<section class="card" aria-label="Sick day" style="margin-top:14px">${ptl}</section>`;
  if(mine) return `<section class="card" aria-label="Sick day" style="margin-top:14px;border-left:4px solid #9cc3e6"><b>🤒 Sick day is on</b><p class="muted" style="margin:6px 0 10px;font-size:14px">Your streaks, scores and kitten health are paused for today. Nothing is expected of you. Drink water, rest, and tick off only what feels easy.</p><div class="row" style="gap:8px;flex-wrap:wrap"><button class="btn small" data-sick="t" data-on="0">I’m feeling better</button>${yb}</div>${ptl}</section>`;
  return `<section class="card" aria-label="Sick day" style="margin-top:14px"><div class="row" style="gap:10px;align-items:center;justify-content:space-between;flex-wrap:wrap"><span><b>🤒 Not feeling well?</b><span class="muted" style="font-size:13px;display:block">A sick day pauses streaks and scores so nothing breaks.</span></span><span class="row" style="gap:8px;flex-wrap:wrap"><button class="btn small" data-sick="t" data-on="1">Start a sick day</button>${yb}</span></div>${ptl}</section>`;
}
function updateSickMenu(){
  const el=$('sickmenu'); if(!el||!me||!couple) return;
  const mine=isSick(me.uid,todayStr()), my_y=isSick(me.uid,yesterdayStr());
  const html=(mine?'<button data-sick="t" data-on="0">🤒 Sick day is on · I’m feeling better</button>':'<button data-sick="t" data-on="1">🤒 Start a sick day</button>')
    +(my_y?'':'<button data-sick="y" data-on="1">🤒 I was sick yesterday too</button>');
  const R=periodRanges(me.uid).find(r=>!r.t), pd=R?Math.max(1,Math.round((new Date(todayStr()+'T12:00')-new Date(R.f+'T12:00'))/864e5)+1):0;
  const ph=R?`<button data-per="end">🌸 Period is on (day ${pd}) · It has ended</button>`:'<button data-per="start">🌸 I’m on my period</button><button data-per="yday">🌸 It started yesterday</button>'+(periodJustEnded(me.uid)?'<button data-per="back">🌸 It came back (same period)</button>':'');
  const ph2=ph+'<button data-pmanage="1">🌸 Period dates &amp; cycle</button>';
  if(el.dataset.h!==html+ph2){ el.dataset.h=html+ph2; el.innerHTML=html+ph2; }
}
/* ---------- Juju reacts to how you're doing ---------- */
function jujuMood(){
  if(!couple||!me) return null;
  const d=todayStr(), pid=partnerId(), a=dayScore(me.uid,d), b=pid?dayScore(pid,d):null, hr=new Date().getHours();
  const full=v=>v!==null&&v>=0.999;
  if(isPeriod(me.uid,d)) return {k:'sleepy',e:'🌸',t:'Be gentle with yourself today 🌸 No prayers are expected. Rest, warm drinks and snacks 🐾💗'};
  if(isSick(me.uid,d)) return {k:'sleepy',e:'🤒',t:'Rest up… I’ll curl up next to you. Nothing is expected today 🐾💗'};
  if(pid&&isSick(pid,d)) return {k:'sleepy',e:'🥺',t:`${nameOf(pid)} isn’t feeling well. Let’s be extra sweet today 💗`};
  if(pid&&isPeriod(pid,d)) return {k:'sleepy',e:'🌸',t:`${nameOf(pid)} is on her period 🌸 Let’s be extra sweet today: warm tea, snacks and hugs 💗`};
  if(full(a)&&(!pid||b===null||full(b))) return {k:'party',e:'🎉',t:pid?'We did it! Everything is done today. I’m SO proud of you both! 🥳':'Everything done today! I’m so proud of you! 🥳'};
  if(pid&&full(a)&&b!==null) return {k:'wait',e:'👀',t:`You’re all done! Now I’m waiting for ${nameOf(pid)}… 🐾`};
  if(pid&&full(b)&&a!==null) return {k:'nudge',e:'🥺',t:`${nameOf(pid)} finished everything. Your turn! I believe in you 💗`};
  if(hr>=22||hr<5) return {k:'sleepy',e:'💤',t:'Zzz… it’s late. Sleep well so we’re strong tomorrow 🌙'};
  return null;
}

/* ---------- confetti and streak celebrations ---------- */
const MILES=[3,7,14,21,30,50,75,100,150,200,365];
const CEL={3:['3 days in a row!','A cute little start 🌱'],7:['A whole week! 🔥','Seven days of showing up. Juju is so proud.'],14:['Two weeks strong! 💪','Look at you two go!'],21:['21 days: a habit is born ✨','They say this is when it starts to stick.'],30:['A whole month! 🏆','Thirty days of becoming who you want to be.'],50:['50 days! 👑','Royalty behavior, honestly.'],75:['75 days! 🌟','Nothing can stop you now.'],100:['100 DAYS!! 🎊','A hundred days. Unbelievable. Proud of you!'],150:['150 days! 💎','You’re unstoppable.'],200:['200 days! 🚀','Legend status unlocked.'],365:['A FULL YEAR! 🌍','Every single day. You did it.']};
function emojiRain(list,n=36){
  if(matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  for(let i=0;i<n;i++){
    const c=document.createElement('span'); c.className='erain'; c.textContent=list[i%list.length];
    c.style.cssText=`left:${Math.random()*100}vw;--r:${Math.round(Math.random()*720-360)}deg;--t:${(2.4+Math.random()*1.8).toFixed(2)}s;animation-delay:${(Math.random()*.9).toFixed(2)}s;font-size:${16+Math.floor(Math.random()*14)}px`;
    document.body.appendChild(c); setTimeout(()=>c.remove(),5400);
  }
}
function celebrate(n,together){
  const c=CEL[n]||[`${n} days in a row!`,'You keep showing up 💗'];
  emojiRain(['🎉','✨','💗','🌸','⭐','🎊'],46);
  const el=document.createElement('div'); el.className='celeb'; el.setAttribute('role','dialog'); el.setAttribute('aria-label','Streak milestone');
  el.innerHTML=`<div class="celebcard"><div class="celebn">${n}</div><div class="celebd">${together?'days in a row, together 💞':'days in a row'}</div><h2>${c[0]}</h2><p>${together?'Both of you, every day. Juju is so proud of you two.':c[1]}</p><div class="celebj" aria-hidden="true">🐱💗</div><button class="btn">Yay! 💗</button></div>`;
  el.onclick=e=>{ if(e.target===el||e.target.closest('button')) el.remove(); };
  document.body.appendChild(el);
}
function checkCelebrations(){
  if(!couple||!me||!logs.size) return;
  const rd=k=>{ try{ return localStorage.getItem(k); }catch{ return null; } }, wr=(k,v)=>{ try{ localStorage.setItem(k,v); }catch{} };
  /* a milestone is celebrated once, the day the streak reaches it */
  const chk=(key,s,tog)=>{
    const seen=rd(key), top=Math.max(0,...MILES.filter(m=>m<=s));
    if(seen===null){ wr(key,String(top)); if(MILES.includes(s)){ celebrate(s,tog); return true; } return false; }
    if(MILES.includes(s)&&Number(seen)!==s){ wr(key,String(s)); celebrate(s,tog); return true; }
    if(s<Number(seen)) wr(key,String(top));
    return false;
  };
  const shown=chk('rtr_streak_'+me.uid,streak(me.uid),false);
  if(!shown&&partnerId()) chk('rtr_tstreak_'+me.uid,togetherStreak(),true);
}

/* ---------- header kitten box and hamburger menu ---------- */
function renderKitBox(){
  const b=$('kitbtn'); if(!b||!couple) return;
  ensureKittenStart();
  bankPetDays();
  const H=kittyHealth(), st=petStage(petXP()), name=petName(), hp=Math.round(H.v*100);
  const jm=jujuMood(), keep=b.classList.contains('cheer')?' cheer':'';
  b.className='btn ghost small kitbox'+(jm?' jr-'+jm.k:'')+keep;
  b.innerHTML=`${jm?`<span class="jbub" aria-hidden="true">${jm.e}</span>`:''}${kittenSVG(st.i,H,name,44)}<span class="kl"><b>${esc(name)}</b><small>${hLabel(H.v)} · ${hp}%</small><span class="mb"><i style="width:${hp}%;background:${hColor(H.v)}"></i></span></span>`;
  b.setAttribute('aria-label',`Visit ${name}, ${hLabel(H.v)}`);
}
$('kitbtn').onclick=()=>{ pokeMsg=null; renderKitten(partnerId()); $('kitmodal').classList.remove('hidden'); };
$('kitclose').onclick=()=>$('kitmodal').classList.add('hidden');
$('kitmodal').onclick=e=>{ if(e.target===$('kitmodal')) $('kitmodal').classList.add('hidden'); };

const menuEl=$('menu'), menuBtn=$('menubtn');
const closeMenu=()=>{ menuEl.classList.add('hidden'); menuBtn.setAttribute('aria-expanded','false'); };
menuBtn.onclick=e=>{ e.stopPropagation(); const open=menuEl.classList.toggle('hidden')===false; menuBtn.setAttribute('aria-expanded',String(open)); };
menuEl.onclick=e=>{ if(e.target.closest('button')) closeMenu(); };
document.addEventListener('click',e=>{ if(!menuEl.contains(e.target)) closeMenu(); });

/* ---------- our colours (accent per person) + what's new ---------- */
const ACC_DEFAULT_ME='#e0457b', ACC_DEFAULT_YOU='#1f9d8f';
const ACC_PRESETS=[['Rose','#e0457b'],['Burgundy','#800020'],['Red','#d62839'],['Coral','#e8604c'],['Orange','#e07b00'],['Gold','#b8860b'],['Olive','#708238'],['Green','#2a9d4a'],['Teal','#1f9d8f'],['Sky','#2f8fd8'],['Blue','#2563eb'],['Navy','#1d2f6f'],['Purple','#7a5cff'],['Plum','#8e3b8f'],['Lavender','#9b87d6'],['Brown','#8b5a2b'],['Slate','#5b6b7f']];
const accRgb=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));
const accMix=(a,b,t)=>{ const A=accRgb(a),B=accRgb(b); return '#'+A.map((v,i)=>Math.round(v*(1-t)+B[i]*t).toString(16).padStart(2,'0')).join(''); };
const accOf=uid=>{ const c=couple&&couple.accents&&couple.accents[uid]; return /^#[0-9a-f]{6}$/i.test(c||'')?c:null; };
function applyAccents(){
  if(!couple||!me) return;
  const pid=partnerId(), dark=!!(window.matchMedia&&matchMedia('(prefers-color-scheme: dark)').matches), r=document.documentElement.style;
  const m=accOf(me.uid)||ACC_DEFAULT_ME, y=(pid&&accOf(pid))||ACC_DEFAULT_YOU, soft=c=>dark?accMix(c,'#16132a',.72):accMix(c,'#ffffff',.86);
  r.setProperty('--me',m); r.setProperty('--you',y); r.setProperty('--me-soft',soft(m)); r.setProperty('--you-soft',soft(y)); r.setProperty('--me-2',accMix(m,'#ffffff',.25));
  const tc=document.querySelector('meta[name="theme-color"]'); if(tc) tc.setAttribute('content',m);
}
async function setAccent(uid,hex){
  try{ await updateDoc(cref(),{[`accents.${uid}`]:hex}); }
  catch(e){ console.error(e); toast('Couldn’t save the colour. Check your connection and Firestore rules.'); }
}
function renderAcc(){
  const pid=partnerId(), ids=[me.uid];
  $('accdesc').textContent=pid?`Pick your own colour. ${nameOf(pid)} picks theirs, and you each see the other’s choice.`:'Pick your colour.';
  $('accbody').innerHTML=ids.map(uid=>{ const cur=accOf(uid), eff=cur||(uid===me.uid?ACC_DEFAULT_ME:ACC_DEFAULT_YOU);
    return `<div class="accrow"><h4><span class="accdot" style="background:${eff}"></span>${uid===me.uid?'Me':esc(nameOf(uid))}</h4>
      <div class="accsw">${ACC_PRESETS.map(p=>`<button data-au="${uid}" data-ac="${p[1]}" class="${eff.toLowerCase()===p[1]?'on':''}" style="background:${p[1]}" aria-label="${p[0]}" title="${p[0]}"></button>`).join('')}</div>
      <button class="btn ghost small" data-ar="${uid}" style="margin-top:8px">Back to default</button></div>`; }).join('');
  $('accbody').querySelectorAll('[data-ac]').forEach(b=>b.onclick=async()=>{
    const u=b.dataset.au, c=b.dataset.ac;
    await setAccent(u,c); const pp=partnerId(); if(pp&&accOf(pp)===c) toast('That’s the same colour as '+nameOf(pp)+'’s'); });
  $('accbody').querySelectorAll('[data-ar]').forEach(b=>b.onclick=()=>setAccent(b.dataset.ar,''));
}
$('editcolours').onclick=()=>{ renderAcc(); $('accmodal').classList.remove('hidden'); };
$('accclose').onclick=()=>$('accmodal').classList.add('hidden');
$('accmodal').onclick=e=>{ if(e.target===$('accmodal')) $('accmodal').classList.add('hidden'); };

const WHATS_NEW=[
  {v:'2026-12-21',t:'21 December 2026',items:[
    ['🏠','Your own room','New tab in Who I’m becoming: create and decorate your own private room, with a bed, sofa, tea table, L-shaped desk, a long shelf, a balcony, lots of plants and day, dusk or night lighting. Edit it any time. Knock on each other’s door to visit when you’re let in.'],
    ['⚔️','Quests in the master list','Your main quest, side quests and wild card for the week now show up in the master list, so you can tick them off from there.'],
    ['🎨','Our colours','Pick your own colour from the ☰ menu. You see your partner’s colour and they see yours.'],
    ['🎈','Play together','New in Fun together: a weekly challenge, Guess my day, and Draw it.'],
    ['🌈','Colour hunt','Teal is now rare, there are 8 new colours (burgundy, navy, lavender, peach, grey, cream, olive and coral), and the 15th of every month is Rainbow day when any colour counts.'],
    ['✨','What’s new','This page. A dot shows on ☰ when there’s something new.']
  ]}
];
const wnSeen=()=>{ try{ return localStorage.getItem('rr_wn')||''; }catch(e){ return ''; } };
function updateWnDot(){
  const n=wnSeen()!==WHATS_NEW[0].v; $('menubtn').classList.toggle('wn-dot',n); $('wnbadge').classList.toggle('hidden',!n);
  let bar=document.getElementById('wnbar');
  if(n&&!bar){
    const host=document.querySelector('.duorow'); if(!host) return;
    bar=document.createElement('button'); bar.id='wnbar'; bar.type='button'; bar.setAttribute('aria-label','See what is new');
    bar.innerHTML='<span class="wnstar">✨</span><span class="wntxt"><b>What’s new!</b> Tap to see the latest updates</span><span class="wngo">See →</span>';
    bar.onclick=()=>$('whatsnew').click();
    host.parentNode.insertBefore(bar,host);
  } else if(!n&&bar){ bar.remove(); }
}
$('whatsnew').onclick=()=>{
  $('wnbody').innerHTML=WHATS_NEW.map(r=>`<p class="muted" style="margin:10px 0 0">${esc(r.t)}</p>`+r.items.map(i=>`<div class="wnitem"><b>${i[0]} ${esc(i[1])}</b><span>${esc(i[2])}</span></div>`).join('')).join('');
  $('wnmodal').classList.remove('hidden'); try{ localStorage.setItem('rr_wn',WHATS_NEW[0].v); }catch(e){} updateWnDot();
};
$('wnclose').onclick=()=>$('wnmodal').classList.add('hidden');
$('wnmodal').onclick=e=>{ if(e.target===$('wnmodal')) $('wnmodal').classList.add('hidden'); };
updateWnDot();
document.addEventListener('keydown',e=>{ if(e.key==='Escape') closeMenu(); });

/* ---------- tabs ---------- */
let prevTab='dash';
const railEl=$('rail'), railBg=$('railbg'), railBtn=$('railbtn');
let qopen=false;
const setRail=o=>{ railEl.classList.toggle('open',o); railBg.classList.toggle('hidden',!o); railBtn.setAttribute('aria-expanded',String(o)); if(o){ const f=railEl.querySelector('.rl'); f&&f.focus(); } };
let quranRead=null;
const prayRoom=()=>tab==='study'&&studyMode()==='pray';
const applyQ=()=>{ const on=prayRoom()&&qopen; $('v-quran').classList.toggle('open',on); $('qbg').classList.toggle('hidden',!on); $('qedge').classList.toggle('hidden',!prayRoom()||on); };
const setQ=o=>{ qopen=o; if(!o) quranRead=null; applyQ(); if(o) setTimeout(()=>{ const c=$(quranRead!=null?'qw':'qclose'); c&&c.focus(); },380); };
const goTab=t=>{ if(isApart()&&(t==='fun'||t==='jar')) t='dash'; if(t==='pray'){ openStudy('pray'); return; } if(t==='p25' && tab!=='p25') prevTab=tab; tab=t; qopen=false; setRail(false); window.scrollTo({top:0}); render(); };
document.querySelectorAll('.tab').forEach(b => b.onclick = () => goTab(b.dataset.tab));
const openPlanAt=(tabName,ds)=>{ planTab=tabName; if(ds) schShow(ds); else schDay=''; renderPlan(); $('planmodal').classList.remove('hidden'); document.body.style.overflow='hidden'; $('planmodal').scrollTop=0; };
$('diarybtn').onclick=()=>openPlanAt('diary','');
$('qsched').onclick=()=>openPlanAt('sched',todayStr());
$('qweek').onclick=()=>openPlanAt('plan','');
$('duo').onclick=e=>{ const c=e.target.closest('.dcard'); if(!c) return; if(c.dataset.setup){ goTab('p25'); return; } if(c.dataset.u){ avU=c.dataset.u; avWk=false; renderAv(); $('avmodal').classList.remove('hidden'); } };
$('duapill').onclick=openDua;
$('qsclose').onclick=()=>$('qsmodal').classList.add('hidden');
$('qsmodal').onclick=e=>{ if(e.target===$('qsmodal')) $('qsmodal').classList.add('hidden'); };
$('qsadd').onclick=async()=>{ await saveSleep($('qsb').value,$('qsw').value); if($('qsb').value&&$('qsw').value) $('qsmodal').classList.add('hidden'); };
$('duanext').onclick=()=>{ duaIdx++; renderDuaModal(); };
$('duaclose').onclick=()=>$('duamodal').classList.add('hidden');
$('duamodal').onclick=e=>{ if(e.target===$('duamodal')) $('duamodal').classList.add('hidden'); };
$('avmodal').onclick=e=>{ if(e.target===$('avmodal')) $('avmodal').classList.add('hidden'); };
$('p25back').onclick=()=>goTab(prevTab||'dash');
railBtn.onclick=()=>setRail(!railEl.classList.contains('open'));
railBg.onclick=()=>setRail(false);
$('qedge').onclick=()=>setQ(true);
$('qbg').onclick=()=>setQ(false);
document.addEventListener('keydown',e=>{ if(e.key==='Escape'){ $('avmodal').classList.add('hidden'); $('duamodal').classList.add('hidden'); if(!$('moodmodal').classList.contains('hidden')) closeMood(); if(!$('planmodal').classList.contains('hidden')) closePlan(); setRail(false); if(qopen) setQ(false); } });
const RAIL_INFO={goals:['🎯','Goals'],problems:['🧩','Problems'],fun:['🎈','Fun'],jar:['💌','Love jar']};
const avSm={}; let avU=null, avWk=false;
function avGameHTML(u,mine){ const sm=avSm[u], g=sm&&sm.gp; if(!g) return mine?`<div style="width:100%;margin-top:10px;padding:10px;border:1px dashed var(--line);border-radius:14px"><b>🎯 Game plan</b><div><small class="muted">Nothing here yet. Add it in My space › Goals.</small></div></div>`:'';
  const I=Array.isArray(g.i)?g.i:[...(g.d?[g.d]:[]),...(g.h||[]).map(x=>x[0]),...(g.x||[])];
  if(!I.length) return mine?`<div style="width:100%;margin-top:10px;padding:10px;border:1px dashed var(--line);border-radius:14px"><b>🎯 Game plan</b><div><small class="muted">Nothing here yet. Add it in My space › Goals.</small></div></div>`:'';
  return `<div style="width:100%;margin-top:10px;padding:10px;border:1px solid var(--line);border-radius:14px;text-align:left"><b>🎯 Game plan</b>${I.map(x=>`<div style="font-size:14px;margin-top:4px;white-space:pre-wrap">• ${esc(x)}</div>`).join('')}</div>`; }
function avSchedHTML(u,mine){ const t0=todayStr(), all=!!mine, today=schedItems(u,t0,all), row=x=>`<div style="font-size:14px;margin-top:3px">${x.ic} <b>${esc(x.n)}</b> <span class="muted">${schTime(x)}</span></div>`;
  let body; if(!avWk) body=today.length?today.slice(0,4).map(row).join('')+(today.length>4?`<small class="muted">+${today.length-4} more today</small>`:''):`<small class="muted">${mine?'Nothing planned for today':'Nothing shared for today'}</small>`;
  if(!avWk){ const tm=schedItems(u,pdate(t0,1),all); body+=`<div style="margin-top:8px;text-align:left"><small class="muted">Tomorrow</small>${tm.length?tm.slice(0,3).map(row).join('')+(tm.length>3?`<small class="muted">+${tm.length-3} more</small>`:''):'<div class="muted" style="font-size:13px">free</div>'}</div>`; }
  else { const W=[0,1,2,3,4,5,6].map(i=>pdate(t0,i)); body=W.map((d,i)=>{ const l=schedItems(u,d,all); return `<div style="margin-top:6px;text-align:left"><b style="font-size:13px">${DN[wdi(d)]} ${pShort(d)}${i===0?' · today':i===1?' · tomorrow':''}</b>${l.map(row).join('')||'<div class="muted" style="font-size:13px">free</div>'}</div>`; }).join(''); }
  return `<div style="width:100%;margin-top:10px;padding:10px;border:1px solid var(--line);border-radius:14px;text-align:${avWk?'left':'center'}"><b>📅 ${avWk?'Next 7 days':'Today'}</b>${body}<div><button class="btn ghost small" data-avwk style="margin-top:8px">${avWk?'Just today':'See the full week'}</button></div></div>`; }
function renderAv(){
  const sm=avSm[avU]; if(!sm){ $('avmodal').classList.add('hidden'); return; }
  const u=avU, mine=me&&u===me.uid, nm=esc(nameOf(u));
  const v=p25View(sm,260,{pr:{t:prayN(u,todayStr()),y:prayN(u,lastDays(2)[0])},rd:couple?readiness():0});
  const look=p25Look(sm).map(([k,t,c])=>`<div><span>${k}</span><b>${esc(t||'')}</b>${c?`<i style="background:${c}"></i>`:''}</div>`).join('');
  $('avbody').innerHTML=`${v.svg}<h2>${nm}</h2><span class="dchip" style="display:inline-block">Lv ${sm.lv} · ${esc(sm.title)}</span>${sm.x!=null?`<span class="dxp" style="width:70%;height:8px"><i style="width:${Math.max(4,sm.xb||0)}%"></i></span>`:''}<small class="muted">${v.mood}</small><small class="muted">${v.sk?`🔥 ${v.sk} day streak`:'No streak yet'}${sm.x!=null?` · ${sm.x} XP`:''}</small><div class="avlook">${look}</div>${avSchedHTML(u,mine)}`;
  $('avbody').querySelectorAll('[data-avwk]').forEach(b=>b.onclick=()=>{ avWk=!avWk; renderAv(); });
  $('avact').innerHTML=(mine?'<button class="btn small" id="avgo">Open my space</button><button class="btn ghost small" id="avsch">My schedule</button>':'')+'<button class="btn ghost small" id="avclose">Close</button>';
  $('avclose').onclick=()=>$('avmodal').classList.add('hidden');
  if(mine){ $('avgo').onclick=()=>{ $('avmodal').classList.add('hidden'); goTab('p25'); }; $('avsch').onclick=()=>{ $('avmodal').classList.add('hidden'); planTab='sched'; schDay=''; schWk=0; renderPlan(); $('planmodal').classList.remove('hidden'); document.body.style.overflow='hidden'; $('planmodal').scrollTop=0; }; }
}
function updateBadge(){
  const d=$('duo'); if(!d||!couple||!me) return;
  const pid=partnerId(), p=p25Progress();
  const card=(sm,u,mine)=>{
    const nm=esc(nameOf(u));
    if(!sm) return mine
      ? `<button class="dcard me empty" data-setup="1" aria-label="Set up my avatar" title="Set up your avatar">＋</button>`
      : `<div class="dcard empty" aria-label="${nm} hasn’t shared an avatar yet" title="${nm} hasn’t shared an avatar yet">?</div>`;
    avSm[u]=sm;
    const v=p25View(sm,54,{pr:{t:prayN(u,todayStr()),y:prayN(u,lastDays(2)[0])},rd:couple?readiness():0,mini:true});
    return `<button class="dcard${mine?' me':''}" data-u="${esc(u)}" aria-label="Open ${nm}’s avatar, level ${sm.lv}, ${v.sk||0} day streak" title="${nm} · Lv ${sm.lv} · ${esc(sm.title)}"><span class="dface">${v.svg}<span class="dstk">🔥${v.sk||0}</span></span></button>`;
  };
  const mine=p25Summary(true), th=pid&&fun.find(f=>f.kind==='char'&&f.uid===pid);
  d.innerHTML=card(mine,me.uid,true)+(pid?card(th||null,pid,false):isApart()?'':`<div class="dcard empty" title="Your partner will show here once they join" aria-label="Partner will show here once they join">?</div>`);
  if(!$('avmodal').classList.contains('hidden')) renderAv();
}
function updateNav(){
  document.querySelectorAll('.tab').forEach(b => (b.dataset.tab===tab||(b.dataset.tab==='pray'&&prayRoom())) ? b.setAttribute('aria-current','page') : b.removeAttribute('aria-current'));
  const ri=RAIL_INFO[tab]; railBtn.classList.toggle('on',!!ri); $('railico').textContent=ri?ri[0]:'›';
  document.body.classList.toggle('in25',tab==='p25');
  $('duo').classList.toggle('hidden',tab!=='dash'); $('duapill').classList.toggle('hidden',tab!=='dash'); $('timebtn').classList.toggle('hidden',tab!=='dash'); applyT();
}

/* ---------- render ---------- */
/* Snapshot-driven renders are coalesced and skipped when the data didn't actually change
   (heartbeat timestamps are ignored), and skipped entirely while the tab is hidden. */
let snapT=0, snapSig='';
function snapSigOf(){
  try{
    let c=couple;
    if(c&&c.np){ c={...c,np:Object.fromEntries(Object.entries(c.np).map(([k,v])=>{ const {ts,...r}=v||{}; return [k,r]; }))}; }
    return JSON.stringify([c,habits,fun,goals,[...logs]]);
  }catch(e){ return String(Math.random()); }
}
function snapRender(){
  if(snapT) return;
  snapT=setTimeout(()=>{ snapT=0; if(document.hidden) return; const sg=snapSigOf(); if(sg===snapSig) return; snapSig=sg; render(); },300);
}
/* True while a text box, textarea or dropdown has focus ANYWHERE (including the planner, kitten and nickname screens). */
function isTyping(){
  if(window._drawing) return true;
  const a=document.activeElement; if(!a||a===document.body) return false; const t=a.tagName;
  return t==='TEXTAREA'||t==='SELECT'||!!a.isContentEditable||(t==='INPUT'&&!/^(checkbox|radio|range|button|submit|reset|file|color)$/i.test(a.type));
}
let pendingRender=false;
document.addEventListener('focusout',()=>{ if(pendingRender){ pendingRender=false; setTimeout(render,400); } });
function render(){ const sy=window.scrollY; try{ renderCore(); } finally { if(Math.abs(window.scrollY-sy)>2) window.scrollTo(0,sy); } }
function renderCore(){
  if(!couple || !me) return;
  applyAccents(); if(!$('accmodal').classList.contains('hidden')) renderAcc();
  const ae=document.activeElement;
  if(isTyping()){ pendingRender=true; return; }
  document.body.classList.toggle('solo',isApart());
  if(isApart()&&(tab==='fun'||tab==='jar')) tab='dash';
  { const tg=$('tge'); if(tg) tg.textContent=isApart()?'🌿':'💞'; }
  updateApartMenu();
  updateNav(); updateSickMenu();
  ['p25','dash','habits','goals','problems','pray','meals','sleep','fun','jar','study'].forEach(k => $('v-'+k).classList.toggle('hidden', k!==tab));
  const pid = partnerId();
  updateBell();
  { const hr=new Date().getHours(); $('today').textContent = (hr<5?'🌙':hr<12?'☀️':hr<18?'🌤️':'🌙')+' '+new Date().toLocaleDateString(undefined,{weekday:'long',day:'numeric',month:'long',year:'numeric'}); }
  $('title').textContent = pid ? `${nameOf(me.uid)} & ${nameOf(pid)}` : isApart() ? 'My road to ready' : 'Our road to ready';
  renderP25();
  if(tab==='p25'){ const w=p25Week(); $('title').textContent='Who I’m becoming'; $('today').textContent=`Week ${w.n} of ${w.total} · ${w.left} left`; }
  if(tab==='dash'){ const dr=draftsOf($('planbox')); renderDash(pid); renderPlanBox(); restoreDrafts($('planbox'),dr); }
  if(!$('planmodal').classList.contains('hidden')) renderPlan(); refreshMaster();
  if(tab==='habits') renderHabits(pid);
  if(tab==='goals') renderGoals();
  if(tab==='problems') renderProblems(pid);
  if(tab==='meals') renderMeals(pid);
  if(tab==='sleep') renderSleep(pid);
  if(topen&&tab==='dash'&&!isTyping()) renderToday();
  if(tab==='fun') renderFun(pid);
  if(tab==='jar') renderJar(pid);
  if(tab==='study') renderStudy(); else stopStudyAmb();
  if(prayRoom()){ renderPray(pid); const q=$('v-quran'),st=q.scrollTop; renderQuran(pid); q.scrollTop=st; }
  applyQ();
  renderKitBox();
  renderMoodChip(); renderPlanChip();
  if(!isApart()){ try{ renderBubble(); }catch(e){ console.warn(e); } }
  if(!$('moodmodal').classList.contains('hidden')&&MS.v==='home') renderMood();
  updateBadge();
  try{ checkCelebrations(); }catch(e){ console.warn(e); }
  if(!$('kitmodal').classList.contains('hidden')) renderKitten(pid);
}

function deltaBadge(uid){
  const a = rangeScore(uid, lastDays(7)), b = rangeScore(uid, lastDays(7,7));
  if(a===null || b===null) return '<span class="delta flat">New</span>';
  const d = Math.round((a-b)*100);
  if(d>0) return `<span class="delta up">▲ ${d} pts vs last week</span>`;
  if(d<0) return `<span class="delta down">▼ ${-d} pts vs last week</span>`;
  return '<span class="delta flat">Same as last week</span>';
}
function heat(uid, color){
  return `<div class="heat" aria-label="Last 14 days">` + lastDays(14).map(d => {
    const v = dayScore(uid,d);
    const style = isSick(uid,d) ? 'background:#9cc3e6;opacity:.55;border-color:transparent' : v===null ? '' : `background:${color};opacity:${(0.2+0.8*v).toFixed(2)};border-color:transparent`;
    return `<i title="${d}: ${isSick(uid,d)?'sick day 🤒':pct(v)}" style="${style}"></i>`;
  }).join('') + `</div>`;
}
function personPanel(uid, color, soft){
  const s30 = rangeScore(uid, lastDays(30));
  return `<div class="card person">
    <h3><span class="dot" style="background:${color}"></span>${esc(nameOf(uid))}${uid===me.uid?' <span class="tag">you</span>':''}</h3>
    <div class="stats">
      <div><span class="big" style="color:${color}">${pct(s30)}</span><small>last 30 days</small></div>
      <div><span class="big">${streak(uid)}</span><small>day streak</small></div>
    </div>
    ${deltaBadge(uid)}
    <p class="muted" style="margin:14px 0 0;font-size:14px">Last 14 days</p>
    ${heat(uid,color)}
  </div>`;
}

const prayN=(uid,d)=>{ const st=earliestLog(uid,id=>id.startsWith('prayer_')); return st&&d>=st ? cnt('prayer_',PRAYERS,uid,d) : -1; };
function quickHTML(){
  const d=todayStr(), w=waterCount(me.uid,d);
  const chip=(pre,id,label,ic)=>`<button class="chip qa ${has(pre,id,me.uid,d)?'on':''}" data-ql="${pre}|${id}" aria-pressed="${has(pre,id,me.uid,d)}">${ic} ${esc(label)}</button>`;
  const sl=sleepDoc(me.uid,d);
  return `<div class="card" style="margin-bottom:14px"><h3>Quick add</h3>
    <div class="chips" style="margin-top:8px"><button class="chip qa" id="qwat" aria-label="Add a glass of water">💧 +1 glass · ${w}/${WATER_N}</button>
      <button class="chip qa" id="qslp" aria-label="Add sleep">😴 Add sleep${sl?` · ${sl.hours}h`:''}</button></div>
    <div class="row" style="gap:6px;margin-top:10px;align-items:center;flex-wrap:wrap"><span class="muted">⚡ Energy</span>${[['😩','drained'],['😪','sluggish'],['🙂','okay'],['😃','alert'],['🤩','buzzing']].map(([e,l],i)=>`<button class="btn ghost small" data-qen="${i+1}" aria-label="Energy ${i+1}, ${l}" title="${i+1} · ${l}" style="font-size:20px;padding:4px 10px">${e}</button>`).join('')}</div>
    ${(()=>{ const L=enEntries(d).filter(f=>f.v).pop(); return L?`<small class="muted">Last: ${L.v} (${ENL[L.v]}) at ${tm(L.ts)}</small>`:''; })()}
    <div class="chips">${MEALS.map(([id,l])=>chip('meal_',id,l,'🍽️')).join('')}${TEA.map(([id,l])=>chip('tea_',id,l,'🍵')).join('')}</div></div>`;
}
function bindQuick(){
  const el=$('v-dash'); if(!$('qwat')) return;
  $('qwat').onclick=()=>setWater(waterCount(me.uid,todayStr())+1);
  el.querySelectorAll('[data-qen]').forEach(b=>b.onclick=async()=>{ await logEn(+b.dataset.qen,''); toast('Energy logged'); });
  $('qslp').onclick=()=>{ $('qsb').value=''; $('qsw').value=''; const p=!sleepDoc(me.uid,todayStr())&&prevSleep(); $('qssame').innerHTML=p?`<button class="btn ghost small" id="qssbtn">${sameSleepLabel(p)}</button>`:''; if(p) $('qssbtn').onclick=async()=>{ await addSameSleep(); $('qsmodal').classList.add('hidden'); }; $('qsmodal').classList.remove('hidden'); };
  el.querySelectorAll('[data-ql]').forEach(b=>b.onclick=()=>{ const [pre,id]=b.dataset.ql.split('|'); toggleLog(pre,id); });
}
/* ---------- side strip: sleep still to log + colour of the day, off the dashboard ---------- */
let topen=false;
const applyT=()=>{ const on=tab==='dash'&&topen; $('v-today').classList.toggle('open',on); $('tbg').classList.toggle('hidden',!on); $('tedge').classList.toggle('hidden',tab!=='dash'||on); };
const setT=o=>{ topen=o; if(o) renderToday(); applyT(); };

/* ---------- "I have N minutes": suggests what fits from tasks, habits, goal steps, chores and little things ---------- */
const TM={x:0,pick:null,skip:[]};
function timeItems(){
  const d=todayStr(), I=[], P=0;
  myTasks().filter(f=>!f.done&&(!f.date||f.date<=d)).forEach(f=>I.push({k:'task:'+f.id,o:0,ico:'📝',t:f.text,m:f.mins||null,done:()=>updateDoc(pRef(f.id),{done:true,doneOn:d})}));
  goals.forEach(g=>{ const i=stepsOf(g).findIndex(x=>!x.done); if(i>=0){ const x=g.steps[i]; I.push({k:'step:'+g.id+':'+i,o:1,ico:'🎯',t:g.title+': '+x.t,m:x.mins||null,done:()=>stepSet(g.id,i,true)}); } });
  hOf(me.uid).filter(h=>h.start<=d&&!logs.has(logKey(h.id,me.uid,d))).forEach(h=>I.push({k:'habit:'+h.id,o:2,ico:'✅',t:h.name,m:h.mins||10,est:!h.mins,done:()=>toggle(h.id)}));
  choresOn(null,d).filter(f=>!choreDone(f,d)).forEach(f=>I.push({k:'chore:'+f.id,o:3,ico:(AREA[f.area]||AREA.home)[0],t:f.title,m:f.mins||null,done:()=>updateDoc(pRef(f.id),{ld:[...new Set([...(f.ld||[]),d])].sort()})}));
  const w=waterCount(me.uid,d), q=quranDoc(me.uid,d);
  const L=[]; if(w<WATER_N) L.push(['water','💧','Drink a glass of water',1,()=>setWater(w+1)]);
  L.push(['breath','🌬️','Take 5 slow breaths',1],['phone','👀','Rest your eyes, phone down',2],['stretch','🧘','Stretch your body',2],['bed','🛏️','Make your bed',3],['tidy','🧹','Tidy one small spot',5],['walk','🚶','Walk around a little',5]);
  if(!q) L.push(['quran','📖','Read a few ayahs',5]);
  L.forEach(([k,ico,t,m,fn])=>I.push({k:'little:'+k,o:4,little:true,ico,t,m,done:fn||(()=>{})}));
  return I.filter(i=>!TM.skip.includes(i.k));
}
function timePickOne(){
  const x=TM.x, all=timeItems(), fits=all.filter(i=>i.m!=null&&i.m<=x&&!i.little), any=fits.length?fits:all.filter(i=>i.m!=null&&i.m<=x);
  const pool=any.length?any:all.filter(i=>i.m==null&&!i.little);
  if(!pool.length){ TM.pick=null; return; }
  const others=pool.filter(i=>i.k!==TM.pick); const c=(others.length?others:pool)[Math.floor(Math.random()*(others.length||pool.length))]; TM.pick=c.k;
}
function renderTime(){
  const x=TM.x, all=timeItems(), map={}; all.forEach(i=>map[i.k]=i);
  const fits=x?all.filter(i=>i.m!=null&&i.m<=x).sort((a,b)=>a.o-b.o||b.m-a.m):[];
  const unk=(x>=5)?all.filter(i=>i.m==null&&!i.little).slice(0,4):[];
  const row=i=>`<div class="ptask"><button class="pchk" data-tdone="${esc(i.k)}" aria-label="Done">☐</button><span class="ptxt">${i.ico} ${esc(i.t)} <small class="muted">· ${i.m!=null?(i.est?'~':'')+fmtMins(i.m):'no time set'}</small></span></div>`;
  const shown=fits.slice(0,9), pk=TM.pick&&map[TM.pick];
  $('timebody').innerHTML=`<h3>🕐 How much time do you have?</h3>
    <div class="chips" style="margin-top:10px">${[2,5,10,15,30,60].map(n=>`<button class="chip qa ${x===n?'on':''}" data-tm="${n}">${n<60?n+' min':'1 hour'}</button>`).join('')}</div>
    <div class="row" style="margin-top:8px"><input id="tmc" type="number" min="1" max="600" inputmode="numeric" placeholder="Other minutes" style="width:140px"><button class="btn ghost small" id="tmg">Go</button></div>
    ${x?`${pk?`<div class="card" style="margin-top:12px;border:2px solid var(--gold)"><small class="muted">Do this one 🎲</small><div style="font-size:18px;margin:4px 0">${pk.ico} ${esc(pk.t)} <small class="muted">· ${pk.m!=null?(pk.est?'~':'')+fmtMins(pk.m):'no time set'}</small></div><div class="row"><button class="btn small" data-tdone="${esc(pk.k)}">Done ✓</button><button class="btn ghost small" id="tmagain">Another one</button></div></div>`:`<div class="row" style="margin-top:12px"><button class="btn" id="tmpick">🎲 Pick one for me</button></div>`}
      <h4 style="margin:14px 0 2px">Fits in ${x} min</h4>${shown.map(row).join('')||'<p class="muted" style="margin:6px 0">Nothing with a time that short. Try a bit longer, or add times to your tasks with ⏱.</p>'}
      ${unk.length?`<h4 style="margin:14px 0 2px">No time set</h4>${unk.map(row).join('')}`:''}`:''}`;
  const B=$('timebody');
  B.querySelectorAll('[data-tm]').forEach(b=>b.onclick=()=>{ TM.x=Number(b.dataset.tm); TM.pick=null; renderTime(); });
  $('tmg').onclick=()=>{ const n=Math.round(Number($('tmc').value)); if(n>0){ TM.x=Math.min(600,n); TM.pick=null; renderTime(); } };
  $('tmc').onkeydown=e=>{ if(e.key==='Enter') $('tmg').click(); };
  if($('tmpick')) $('tmpick').onclick=()=>{ timePickOne(); renderTime(); };
  if($('tmagain')) $('tmagain').onclick=()=>{ timePickOne(); renderTime(); };
  B.querySelectorAll('[data-tdone]').forEach(b=>b.onclick=async()=>{ const it=map[b.dataset.tdone]; if(!it) return; TM.skip.push(it.k); if(TM.pick===it.k) TM.pick=null; try{ await it.done(); }catch(e){} toast('Nice, done ✓'); renderTime(); });
}
function openTime(){ TM.skip=[]; TM.pick=null; renderTime(); $('timemodal').classList.remove('hidden'); }
$('timebtn').onclick=openTime;
$('timeclose').onclick=()=>$('timemodal').classList.add('hidden');
$('timemodal').onclick=e=>{ if(e.target===$('timemodal')) $('timemodal').classList.add('hidden'); };

/* ---------- 📋 Master list: everything left to do today, from every place, in one list ---------- */
const ML={done:false,items:[]};
const ML_SEC=[['pray','🕌 Prayers'],['habit','✅ Habits'],['task','📝 To-do & errands'],['chore:home','🏠 Home maintenance'],['chore:care','🧴 Self-care'],['chore:grow','🌱 Self-improvement'],['class','🧑‍🏫 Classes & study'],['step','🎯 Goal steps'],['quest','⚔️ This week’s quests (private)'],['p25','🌟 Personal growth (private)']];
function masterItems(){
  const d=todayStr(), I=[], add=(sec,ico,t,done,sub,fn)=>I.push({sec,ico,t,done:!!done,sub:sub||'',fn});
  if(!isPeriod(me.uid,d)) PRAYERS.forEach(([id,l])=>add('pray','🕌',l,has('prayer_',id,me.uid,d),'',()=>toggleLog('prayer_',id)));
  hOf(me.uid).filter(x=>x.start<=d).forEach(x=>add('habit','✅',x.name,logs.has(logKey(x.id,me.uid,d)),'',()=>toggle(x.id)));
  myTasks().filter(f=>!f.date||f.date<=d).forEach(f=>{ if(f.done&&f.doneOn!==d) return; const od=f.date&&f.date<d;
    add('task','📝',f.text,f.done,od?'overdue · '+pShort(f.date):(f.mins?fmtMins(f.mins):''),()=>updateDoc(pRef(f.id),{done:!f.done,doneOn:f.done?null:d})); });
  choresOn(null,d).forEach(f=>add('chore:'+(AREA[f.area]?f.area:'home'),(AREA[f.area]||AREA.home)[0],f.title,choreDone(f,d),'',()=>{ const a=new Set(f.ld||[]); a.has(d)?a.delete(d):a.add(d); return updateDoc(pRef(f.id),{ld:[...a].sort().slice(-90)}); }));
  myDocs('class').filter(f=>f.date===d).sort((a,b)=>(a.time||'').localeCompare(b.time||'')).forEach(f=>add('class','🧑‍🏫',`${f.time?f.time+' ':''}${f.student||''}${f.title?' · '+f.title:''}`,f.done,'',()=>updateDoc(pRef(f.id),{done:!f.done})));
  myDocs('acad').forEach(g=>(g.topics||[]).forEach((t,i)=>{ if(t.d===d) add('class','📚',`${g.subject}: ${t.t}`,t.done,'',()=>{ const T=g.topics.map(x=>({...x})); T[i].done=!T[i].done; return updateDoc(pRef(g.id),{topics:T}); }); }));
  goals.forEach(g=>stepsOf(g).forEach((x,i)=>{ if(!x.done) add('step','🎯',x.t,false,g.title,()=>stepSet(g.id,i,true)); }));
  p25Quests().forEach(q=>add('quest',q.ic,q.t,q.done,q.sub,()=>p25QuestToggle(q.id)));
  p25Tasks().forEach(t=>add('p25',t.ic,t.t,t.done,t.cat,()=>p25Toggle(t.id)));
  return I;
}
function renderMaster(){
  if(!me||!couple) return;
  const all=masterItems(), left=all.filter(i=>!i.done).length, dn=all.length-left;
  ML.items=all;
  const row=(it,ix)=>`<div class="ptask${it.done?' done':''}"><button class="pchk" data-ml="${ix}" aria-label="${it.done?'Mark as not done':'Mark as done'}">${it.done?'☑':'☐'}</button><span class="ptxt">${it.ico} ${esc(it.t)}${it.sub?` <small class="muted">· ${esc(it.sub)}</small>`:''}</span></div>`;
  const body=ML_SEC.map(([k,label])=>{
    const L=all.map((it,ix)=>[it,ix]).filter(([it])=>it.sec===k&&(ML.done||!it.done)).sort((a,b)=>(a[0].done-b[0].done)||(a[1]-b[1]));
    if(!L.length) return '';
    const n=all.filter(it=>it.sec===k&&!it.done).length;
    return `<h4 style="margin:14px 0 2px">${label} <small class="muted">${n?n+' left':'all done ✓'}</small></h4>${L.map(([it,ix])=>row(it,ix)).join('')}`;
  }).join('');
  $('mlbody').innerHTML=`<h3>📋 Everything to do today</h3>
    <p class="muted" style="margin:4px 0 8px">${left?`${left} left`:'Nothing left'} · ${dn} of ${all.length} done</p>
    <div class="mlbar"><i style="width:${all.length?Math.round(dn/all.length*100):0}%"></i></div>
    <div class="chips" style="margin-top:10px"><button class="chip qa ${ML.done?'on':''}" id="mlshow" aria-pressed="${ML.done}">Show done ✓</button></div>
    ${body||(left?'':'<p style="margin:16px 0 0">🎉 Everything is done for today!</p>')}`;
  const B=$('mlbody');
  $('mlshow').onclick=()=>{ ML.done=!ML.done; renderMaster(); };
  B.querySelectorAll('[data-ml]').forEach(b=>b.onclick=async()=>{ const it=ML.items[+b.dataset.ml]; if(!it) return; try{ await it.fn(); }catch(e){ toast('Couldn’t update that. Try again.'); } renderMaster(); });
}
function refreshMaster(){ const m=$('masterlist'); if(m&&!m.classList.contains('hidden')) renderMaster(); }
$('mlbtn').onclick=()=>{ renderMaster(); $('masterlist').classList.remove('hidden'); };
$('mlclose').onclick=()=>$('masterlist').classList.add('hidden');
$('masterlist').onclick=e=>{ if(e.target===$('masterlist')) $('masterlist').classList.add('hidden'); };
const goodDoc=(uid,d)=>fun.find(f=>f.id===`good_${d}_${uid}`);
async function saveGood(t){ t=(t||'').trim().slice(0,160); const d=todayStr(), id=`good_${d}_${me.uid}`;
  if(!t){ await deleteDoc(doc(cref(),'fun',id)).catch(()=>{}); toast('Cleared'); return; }
  await setDoc(doc(cref(),'fun',id),{kind:'good',uid:me.uid,by:me.uid,date:d,text:t,at:Date.now()}); toast('Saved 🌟'); }
function enPatternLine(){
  const since=pdate(todayStr(),-30), E=myDocs('en').filter(f=>f.v&&f.ts&&f.date>=since); if(E.length<8) return '';
  const H=E.map(f=>({h:new Date(f.ts).getHours(),v:f.v})), avg=H.reduce((a,b)=>a+b.v,0)/H.length;
  const win=h=>{ const X=H.filter(x=>Math.abs(x.h-h)<=1); return X.length>=3?X.reduce((a,b)=>a+b.v,0)/X.length:null; };
  let best=null, low=null; for(let h=6;h<=22;h++){ const v=win(h); if(v===null) continue; if(!best||v>best.v) best={h,v}; if(!low||v<low.v) low={h,v}; }
  if(!best) return '';
  const f=h=>`${h%12||12} ${h<12?'am':'pm'}`;
  let t=best.v-avg>=0.3?`You’re usually most alert around ${f(best.h)}`:'Your energy is fairly steady through the day';
  if(low&&avg-low.v>=0.3&&Math.abs(low.h-best.h)>2) t+=` and dip around ${f(low.h)}`;
  return `<p style="margin:8px 0 0;font-size:14px">⚡ ${t}.</p>`; }
function renderToday(){
  if(!me||!couple) return;
  const d=todayStr(), w=waterCount(me.uid,d), sl=sleepDoc(me.uid,d), bl=sleepBlocks(sl), prev=!bl.length&&prevSleep(), [cname,chex]=colourOfDay(), n=findsOf(me.uid,d).length;
  const chip=(pre,id,label,ic)=>`<button class="chip qa ${has(pre,id,me.uid,d)?'on':''}" data-ql="${pre}|${id}" aria-pressed="${has(pre,id,me.uid,d)}">${ic} ${esc(label)}</button>`;
  const L=enEntries(d).filter(f=>f.v).pop();
  const tHtml=`<div class="qhead"><h2>Quick add</h2><button class="btn ghost small" id="tclose">Close ✕</button></div>
    <div class="card"><h3>💧 Water</h3>
      <div class="row" style="margin-top:8px"><button class="btn small" id="qwat">+1 glass</button><button class="btn ghost small" id="qwatm" aria-label="Remove a glass">− glass</button><span class="muted">${w}/${WATER_N} today</span></div></div>
    <div class="card" style="margin-top:12px"><h3>🍽️ Meals and tea</h3>
      <div class="chips" style="margin-top:8px">${MEALS.map(([id,l])=>chip('meal_',id,l,'🍽️')).join('')}${TEA.map(([id,l])=>chip('tea_',id,l,'🍵')).join('')}</div></div>
    <div class="card" style="margin-top:12px"><h3>⚡ Energy</h3>
      <div class="row" style="gap:6px;margin-top:8px">${[['😩','drained'],['😪','sluggish'],['🙂','okay'],['😃','alert'],['🤩','buzzing']].map(([e,l],i)=>`<button class="btn ghost small" data-qen="${i+1}" aria-label="Energy ${i+1}, ${l}" title="${i+1} · ${l}" style="font-size:20px;padding:4px 10px">${e}</button>`).join('')}</div>
      ${L?`<small class="muted">Last: ${L.v} (${ENL[L.v]}) at ${tm(L.ts)}</small>`:''}${enPatternLine()}</div>
    <div class="card" style="margin-top:12px"><h3>🌟 One good thing today</h3>
      <div class="row" style="margin-top:8px"><input id="tgin" maxlength="160" style="flex:1;min-width:150px" placeholder="Something that went well" value="${esc((goodDoc(me.uid,d)||{}).text||'')}"><button class="btn small" id="tgsave">Save</button></div>
      <button class="btn ghost small" id="tgall" style="margin-top:8px">See all good things ›</button>
      ${(()=>{ const pp=partnerId(), g2=pp&&goodDoc(pp,d); return g2?`<p class="muted" style="margin:8px 0 0">💗 ${esc(nameOf(pp))}: ${esc(g2.text)}</p>`:''; })()}</div>
    <div class="card" style="margin-top:12px"><h3>😴 Sleep ${bl.length?'<span class="tag">logged</span>':''}</h3>
      ${bl.length?`${bl.map(x=>`<div class="find" style="border-left:4px solid var(--me)">${t12s(x.bed)} → ${t12s(x.wake)} · ${x.hours}h</div>`).join('')}<p class="muted" style="margin:8px 0 0">Total today: <b>${sl.hours}h</b>. Add another below if you slept again.</p>`:'<p class="muted" style="margin:4px 0 0">Not logged yet today.</p>'}
      ${prev?`<div style="margin-top:10px"><button class="btn small" id="tsame">${sameSleepLabel(prev)}</button></div>`:''}
      <div class="row" style="margin-top:10px"><label>Bed <input type="time" id="tsb" style="width:130px"></label><label>Woke <input type="time" id="tsw" style="width:130px"></label><button class="btn small" id="tsadd">Add</button></div></div>
    <div class="card" style="margin-top:12px"><div class="row" style="gap:14px"><span class="swatch" style="background:${chex}"></span><div><h3>Colour of the day: ${cname}</h3><p class="muted" style="margin:4px 0 0">You’ve found ${n} today.</p></div></div>
      <div class="row" style="margin-top:12px"><input id="tcf" style="flex:1;min-width:150px" placeholder="e.g. a ${huntWord(cname)} door" value="${esc(findDraft)}"><label class="btn ghost small" style="cursor:pointer">📷 ${pendingPhoto?'Change':'Photo'}<input id="tcp" type="file" accept="image/*" class="hidden"></label><button class="btn small" id="tcadd">Add</button></div>
      ${pendingPhoto?`<div><img class="fimg" src="${pendingPhoto}" alt="Photo to add"><button class="btn ghost small" id="tcpx" style="margin-top:6px">Remove photo</button></div>`:''}</div>`;
  const P=$('v-today'); if(P.__h===tHtml) return; const psc=P.scrollTop; P.__h=tHtml; P.innerHTML=tHtml; P.scrollTop=psc;
  $('tclose').onclick=()=>setT(false);
  $('tgall').onclick=()=>{ setT(false); openPlanAt('good'); };
  $('qwat').onclick=()=>setWater(waterCount(me.uid,todayStr())+1);
  $('qwatm').onclick=()=>setWater(waterCount(me.uid,todayStr())-1);
  P.querySelectorAll('[data-ql]').forEach(b=>b.onclick=()=>{ const [pre,id]=b.dataset.ql.split('|'); toggleLog(pre,id); });
  P.querySelectorAll('[data-qen]').forEach(b=>b.onclick=async()=>{ await logEn(+b.dataset.qen,''); toast('Energy logged'); });
  if($('tsame')) $('tsame').onclick=async()=>{ await addSameSleep(); renderToday(); };
  $('tsadd').onclick=async()=>{ await saveSleep($('tsb').value,$('tsw').value); renderToday(); };
  $('tcadd').onclick=async()=>{ await addFind(cname,$('tcf').value); renderToday(); };
  $('tcf').oninput=e=>{ findDraft=e.target.value; };
  $('tcp').onchange=async e=>{ const f=e.target.files&&e.target.files[0]; if(!f) return;
    try{ pendingPhoto=await shrinkImage(f); }catch(err){ toast('Could not read that photo'); return; }
    findDraft=$('tcf').value; renderToday(); };
  if($('tcpx')) $('tcpx').onclick=()=>{ pendingPhoto=null; findDraft=$('tcf').value; renderToday(); };
  $('tgsave').onclick=()=>saveGood($('tgin').value);
  $('tgin').onkeydown=e=>{ if(e.key==='Enter') $('tgsave').click(); };
  $('tcf').onkeydown=e=>{ if(e.key==='Enter') $('tcadd').click(); };
}
$('tedge').onclick=()=>setT(true);
$('tbg').onclick=()=>setT(false);
/* swipe the quick add panel to the right to close it */
(()=>{ const P=$('v-today'); let sx=0, sy=0, ok=false;
  P.addEventListener('touchstart',e=>{ const t=e.touches[0]; sx=t.clientX; sy=t.clientY; ok=e.touches.length===1&&!(e.target.closest&&e.target.closest('input[type=range],input[type=time],input[type=date],select')); },{passive:true});
  P.addEventListener('touchend',e=>{ if(!ok||!topen) return; ok=false; const t=e.changedTouches[0], dx=t.clientX-sx, dy=t.clientY-sy; if(dx>70&&Math.abs(dy)<dx*0.6) setT(false); },{passive:true}); })();

/* ---------- today's load, plan my day, end-of-day kindness ----------
   Everything here is worked out on each phone from data that is already synced, so it adds NO Firebase writes.
   A write only happens when someone taps a button (tick an item, send a nudge, move tasks to tomorrow). */
let dpOpen=false;
function dayLoad(uid,ds){
  const rows=[];
  fun.forEach(f=>{ if(f.by!==uid) return;
    if(f.kind==='task'&&f.date&&(f.date===ds||(f.date<ds&&!f.done))) rows.push({id:f.id,k:'task',t:f.text,m:f.mins||0,done:!!f.done,over:f.date<ds,o:f.date<ds?0:1});
    else if(f.kind==='class'&&f.date===ds) rows.push({id:f.id,k:'class',t:(f.title||'Class')+(f.student?' ('+f.student+')':''),m:Number(f.mins)||60,done:!!f.done,time:f.time||'',o:3});
    else if(f.kind==='chore'&&(f.sched||[]).includes(ds)) rows.push({id:f.id,k:'chore',t:f.title,m:f.mins||0,done:(f.ld||[]).includes(ds),o:2,ico:(AREA[f.area]||AREA.home)[0]});
  });
  const left=rows.filter(r=>!r.done);
  return {rows,total:rows.length,done:rows.length-left.length,left:left.length,mins:left.reduce((a,r)=>a+r.m,0),unk:left.filter(r=>!r.m).length};
}
const clockM=m=>new Date(2000,0,1,Math.floor(m/60)%24,m%60).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'});
const hhmm=t=>{ const r=/^(\d{1,2}):(\d{2})/.exec(t||''); return r?(+r[1])*60+(+r[2]):null; };
function dayPlan(rows){
  const now=new Date(); let cur=Math.ceil((now.getHours()*60+now.getMinutes())/5)*5;
  const fixed=rows.filter(r=>!r.done&&r.k==='class'&&hhmm(r.time)!=null).sort((a,b)=>hhmm(a.time)-hhmm(b.time));
  const flex=rows.filter(r=>!r.done&&!fixed.includes(r)).sort((a,b)=>a.o-b.o), out=[];
  const place=r=>{ const len=r.m||15; out.push({...r,start:cur,len,est:!r.m}); cur+=len; };
  fixed.forEach(c=>{ const st=hhmm(c.time), len=c.m||60;
    while(flex.length){ const i=flex.findIndex(r=>(r.m||15)<=st-cur); if(i<0) break; place(flex.splice(i,1)[0]); }
    out.push({...c,start:st,len,est:false,fixed:true}); cur=Math.max(cur,st+len); });
  flex.forEach(place);
  return {items:out,end:cur};
}
/* one quiet line inside the nudge card: tap it to open the plan sheet */
function taskHeadHTML(pid){
  const L=pid?dayLoad(pid,todayStr()):null;
  return `<span style="display:flex;align-items:center;gap:8px;white-space:nowrap">${L&&L.total?`<small class="muted">📝 ${L.done}/${L.total} today</small>`:''}<button class="btn ghost small" data-dl="plan" aria-label="Plan my day" title="Plan my day" style="padding:2px 9px;font-size:18px;line-height:1.2">🗓️</button></span>`;
}
/* bottom sheet: both counts, plan my day, move to tomorrow. Lives outside the dashboard so it never clutters it. */
function syncPlanSheet(pid){
  let el=document.getElementById('plansheet');
  if(!dpOpen||!me||!couple){ if(el) el.remove(); return; }
  const ds=todayStr(), mine=dayLoad(me.uid,ds), theirs=pid?dayLoad(pid,ds):null, hr=new Date().getHours(), col=['var(--me)','var(--you)'];
  const line=(u,L,i)=>{ if(!L.total) return `<div style="margin:8px 0"><b>${esc(nameOf(u))}</b> <span class="muted">has nothing planned today</span></div>`;
    return `<div style="margin:10px 0"><div style="display:flex;justify-content:space-between;gap:8px"><b>${esc(nameOf(u))}${u===me.uid?' <span class="tag">you</span>':''}</b><span>${L.done} of ${L.total} done</span></div>
      <div class="bar" style="margin:4px 0"><span class="b" style="flex:1"><i style="width:${Math.round(L.done/L.total*100)}%;background:${col[i]}"></i></span></div>
      <small class="muted">${L.left?`${L.left} left${L.mins?` · about ${fmtMins(L.mins)}`:''}${L.unk?` (${L.unk} without a time)`:''}`:'All done 🎉'}</small></div>`; };
  let plan='';
  if(mine.left){ const P=dayPlan(mine.rows), over=P.end>23*60;
    plan=`<div style="margin-top:12px;border-top:1px solid var(--line);padding-top:10px"><b>🗓️ Plan for the rest of today</b>
      ${P.items.map(r=>`<div class="trow" style="grid-template-columns:78px 1fr auto;align-items:center"><small class="muted">${clockM(r.start)}</small><span>${r.k==='class'?'🎓':r.k==='chore'?(r.ico||'🏠'):'📝'} ${esc(r.t)} <small class="muted">· ${r.est?'~':''}${fmtMins(r.len)}${r.over?' · from earlier':''}</small></span><button class="tick" style="--c:var(--me)" data-dl="done" data-k="${r.k}" data-id="${r.id}" aria-label="Mark done: ${esc(r.t)}"></button></div>`).join('')}
      <p style="margin:8px 0 0;font-size:14px;color:${over?'#e5484d':'#1f9d8f'}">${over?`That would run until about ${clockM(P.end)}. Maybe move something to tomorrow.`:`Done by about ${clockM(P.end)} if you go in this order.`}</p><small class="muted">Items without a time are guessed at 15m (~). Set a time on them to make this accurate.</small>
      ${hr>=18&&mine.rows.some(r=>!r.done&&r.k==='task')?`<div style="margin-top:10px"><button class="btn ghost small" data-dl="move">🌙 Move my tasks to tomorrow</button></div>`:''}</div>`; }
  else if(mine.total) plan=`<p style="margin:12px 0 0">You’re all done for today 🎉</p>`;
  const old=el&&el.querySelector('[data-sheetpanel]'), keep=old?old.scrollTop:0;
  if(!el){ el=document.createElement('div'); el.id='plansheet'; el.style.cssText='position:fixed;inset:0;z-index:40'; document.body.appendChild(el);
    let sy=0; el.addEventListener('touchstart',e=>{ sy=e.touches[0].clientY; },{passive:true});
    el.addEventListener('touchend',e=>{ const pn=el.querySelector('[data-sheetpanel]'); if(e.changedTouches[0].clientY-sy>90&&pn&&pn.scrollTop<=0){ dpOpen=false; syncPlanSheet(); } },{passive:true}); }
  el.innerHTML=`<div data-dl="plan" style="position:absolute;inset:0;background:rgba(0,0,0,.4)"></div>
    <div data-sheetpanel role="dialog" aria-label="Today’s plan" style="position:absolute;left:0;right:0;bottom:0;max-height:80vh;overflow:auto;background:var(--card);color:var(--ink);border-radius:22px 22px 0 0;padding:10px 16px calc(22px + env(safe-area-inset-bottom,0px));box-shadow:0 -10px 40px rgba(0,0,0,.3)">
      <div style="width:42px;height:5px;border-radius:3px;background:var(--line);margin:0 auto 10px"></div>
      <div style="display:flex;justify-content:space-between;align-items:center"><h3 style="margin:0">Today’s tasks</h3><button class="btn ghost small" data-dl="plan">Close ✕</button></div>
      ${theirs?line(pid,theirs,1):''}${mine.left?`<p class="muted" style="margin:6px 0 0">${mine.left} left for you${mine.mins?` · about ${fmtMins(mine.mins)}`:''}</p>`:''}${plan}</div>`;
  const np=el.querySelector('[data-sheetpanel]'); if(np) np.scrollTop=keep;
}
async function dayAction(a,t){
  const ds=todayStr(), pid=partnerId();
  if(a==='plan'){ dpOpen=!dpOpen; syncPlanSheet(pid); return; }
  if(a==='easy'||a==='help'){ if(!pid) return; try{ localStorage.setItem('rr_dn_'+ds+a,'1'); }catch(e){}
    await sendNudge(pid, a==='easy'?'Take it easy today. The rest can wait until tomorrow 💗':'Need my help with anything today? 🤍'); render(); return; }
  if(a==='move'){ const rows=dayLoad(me.uid,ds).rows.filter(r=>!r.done&&r.k==='task'); if(!rows.length) return;
    await Promise.all(rows.map(r=>updateDoc(pRef(r.id),{date:pdate(ds,1)}))); toast('Moved to tomorrow 🌙 Rest well.'); syncPlanSheet(pid); return; }
  if(a==='done'){ const id=t.dataset.id, k=t.dataset.k, f=fun.find(x=>x.id===id); if(!f||f.by!==me.uid) return;
    if(k==='task') await updateDoc(pRef(id),{done:true,doneOn:ds});
    else if(k==='class') await updateDoc(pRef(id),{done:true});
    else if(k==='chore') await updateDoc(pRef(id),{ld:[...new Set([...(f.ld||[]),ds])].sort()});
    syncPlanSheet(pid); }
}
/* ---------- today's 5 wins (worked out on the phone from data already synced: no writes) ---------- */
/* self-care = the Self-care list in the Diary: what is planned for the day, and how many of those are ticked */
const careStat=(uid,d)=>{ const C=fun.filter(f=>f.kind==='chore'&&f.by===uid&&f.area==='care'&&((f.sched||[]).includes(d)||(f.ld||[]).includes(d))); const k=C.filter(f=>(f.ld||[]).includes(d)).length; return {n:C.length,k}; };
function winsOf(uid,d){
  const sl=sleepDoc(uid,d), hrs=sl&&Number(sl.hours)||0, m=cnt('meal_',MEALS,uid,d), pr=cnt('prayer_',PRAYERS,uid,d), L=dayLoad(uid,d), per=isPeriod(uid,d);
  return [
    {ic:'😴',t:'Sleep',v:hrs?`${Math.round(hrs*10)/10}h`:'–',ok:hrs>=7},
    {ic:'🍽️',t:'Meals',v:`${m}/${MEALS.length}`,ok:m>=MEALS.length},
    per?{ic:'🌸',t:'Prayers',v:'resting',ok:true,rest:true}:{ic:'🤲',t:'Prayers',v:`${pr}/${PRAYERS.length}`,ok:pr>=PRAYERS.length},
    (()=>{ const c=careStat(uid,d); return {ic:'🧴',t:'Self-care',v:c.n?`${c.k}/${c.n}`:'–',ok:c.n>0&&c.k===c.n}; })(),
    {ic:'✅',t:'Things done',v:L.total?`${L.done}/${L.total}`:'–',ok:L.total>0&&L.left===0}];
}
function winsHTML(pid){
  const d=todayStr(), row=u=>{ const W=winsOf(u,d), n=W.filter(w=>w.ok).length;
    return `<div style="margin:10px 0 0"><div style="display:flex;justify-content:space-between;gap:8px"><b>${esc(nickOf(u))}${u===me.uid?' <span class="tag">you</span>':''}</b><small class="muted">${n} of 5 wins</small></div>
      <div class="chips" style="margin-top:6px">${W.map(w=>`<span class="chip ${w.ok?'on':''}" style="cursor:default" title="${esc(w.t)}" aria-label="${esc(w.t)}: ${esc(w.v)}${w.ok?', done':''}">${w.ic} ${esc(w.v)}${w.ok&&!w.rest?' ✓':''}</span>`).join('')}</div></div>`; };
  return `<section class="card" style="margin-bottom:14px" aria-label="Today's five wins"><h3 style="margin:0">Today’s 5 wins</h3><small class="muted">Sleep 7h+ · all meals · all prayers · today’s Self-care list · everything on today’s list</small>${row(me.uid)}${pid?row(pid):''}</section>`;
}
function renderDash(pid){
  syncPlanSheet(pid);
  const r = readiness();
  const marks = MILESTONES.map(([p,l]) => `<div class="mile ${r>=p?'hit':''}" style="left:${p===100?99.5:p}%"><span style="${p===100?'transform:translateX(-90%)':''}">${l}</span></div>`).join('');
  const uids = pid ? [me.uid, pid] : [me.uid];
  const cats = CATS.filter(c => uids.some(u => catScore(u,c,lastDays(30))!==null));
  const catRows = cats.map(c => `<div class="bar"><span>${c}</span>` + [me.uid,pid].map((u,i) => {
    if(!u) return '<span class="b"></span>';
    const v = catScore(u,c,lastDays(30)); const col = i===0?'var(--me)':'var(--you)';
    return `<span class="b" title="${esc(nameOf(u))}: ${pct(v)}"><i style="width:${v===null?0:Math.round(v*100)}%;background:${col}"></i></span>`;
  }).join('') + `</div>`).join('');

  // weekly chart: 8 weeks
  let weeks='', labels='';
  for(let w=7; w>=0; w--){
    const ds = lastDays(7, w*7);
    const bars = uids.map((u,i) => { const v=rangeScore(u,ds); const h=v===null?0:Math.max(3,Math.round(v*100));
      return `<i title="${esc(nameOf(u))}: ${pct(v)}" style="height:${h}%;background:${i===0?'var(--me)':'var(--you)'}"></i>`; }).join('');
    weeks += `<div class="wk">${bars}</div>`;
    labels += `<span>${w===0?'now':'-'+w+'w'}</span>`;
  }

  const apartKey='rr_apart_seen_'+me.uid+'_'+((couple.apart&&couple.apart.at)||0);
  let apartSeen=false; try{ apartSeen=!!localStorage.getItem(apartKey); }catch(e){}
  const waiting = isApart() ? (apartSeen?'':`<div class="card" style="margin-bottom:14px"><b>Personal mode is on 🌿</b><p class="muted" style="margin:6px 0 10px">The shared space has ended. Everything you tracked is still here, and the couple features are switched off.</p><button class="btn small ghost" id="apartok">Got it</button></div>`) : pid ? '' : `<div class="card" style="margin-bottom:14px">Share your code <b>${esc(profile.coupleId)}</b> with your partner so they can join.</div>`;

  const dashHtml = `
    ${waiting}
    ${nudgeHTML(pid)}
    ${statusHTML(pid)}
    ${sickCardHTML(pid)}
    ${periodCardHTML(pid)}
    ${winsHTML(pid)}
    <section class="card road" aria-label="Getting ready for marriage progress">
      <div class="row" style="justify-content:space-between;align-items:flex-end">
        <h2>${isApart()?'My road to ready':'Getting ready for marriage'}</h2>
        <div class="pct">${r}%</div>
      </div>
      <p class="muted" style="margin:6px 0 0">Built from your habits, prayers and Quran, meals and tea, sleep, and your shared goals. Every steady day adds a little.</p>
      <div class="track" role="progressbar" aria-valuenow="${r}" aria-valuemin="0" aria-valuemax="100">
        <div class="fill" style="width:${r}%"></div>
        ${marks}
        <div class="heart" style="left:${Math.max(2,Math.min(98,r))}%">${isApart()?'🌱':'💞'}</div>
      </div>
    </section>
    ${pid ? `<div class="card together"><span class="big">${togetherStreak()}</span>
      <div><b>days in a row doing it together</b><div class="muted" style="font-size:14px">${
        (dayScore(me.uid,todayStr())===1 && dayScore(pid,todayStr())===1) ? 'You both finished everything today 💞' : 'Counts days when you both finish at least 60% of your habits'}</div></div></div>` : ''}
    <div class="grid2" style="margin-top:0">
      ${personPanel(me.uid,'var(--me)')}
      ${pid ? personPanel(pid,'var(--you)') : isApart() ? '' : '<div class="card muted">Your partner’s dashboard will show up here once they join.</div>'}
    </div>
    <div class="card" style="margin-top:14px"><h3>What counts toward ready</h3>
      <p class="muted" style="margin:4px 0 8px;font-size:14px">Last 30 days · ${esc(nameOf(me.uid))} on top, ${pid?esc(nameOf(pid)):'partner'} below</p>
      <div class="bars">${[...COMPS.map(([k,l,w])=>[k,l,w]),['goals',isApart()?'Goals':'Shared goals',20]].map(([k,l,w])=>{
        const bar=(u,col)=>{ if(!u) return '<span class="b"></span>';
          const v = k==='goals' ? goalsScore() : compScore(u,k);
          return `<span class="b" title="${esc(nameOf(u))}: ${pct(v)}"><i style="width:${v===null?0:Math.round(v*100)}%;background:${col}"></i></span>`; };
        return `<div class="bar" style="grid-template-columns:130px 1fr 1fr"><span>${l} <small class="muted">${w}%</small></span>${bar(me.uid,'var(--me)')}${k==='goals'?'<span class="b"></span>':bar(pid,'var(--you)')}</div>`;
      }).join('')}</div>
    </div>
    ${spiritChartHTML(pid)}
    <div class="grid2" style="margin-top:14px">
      <div class="card"><h3>Growth by area</h3><p class="muted" style="margin:4px 0 8px;font-size:14px">Last 30 days · ${esc(nameOf(me.uid))} on top, ${pid?esc(nameOf(pid)):'partner'} below</p>
        <div class="bars">${catRows || '<p class="muted">Add habits to see your areas.</p>'}</div></div>
      <div class="card"><h3>Weekly progress</h3><p class="muted" style="margin:4px 0 0;font-size:14px">Last 8 weeks · taller bars mean more habits done</p>
        <div class="weeks">${weeks}</div><div class="wl">${labels}</div></div>
    </div>`;
  const dEl=$('v-dash'); if(dEl.__h===dashHtml) return; const sc0=window.scrollY; dEl.__h=dashHtml; dEl.innerHTML=dashHtml; window.scrollTo(0,sc0);
  bindNudges(); bindStatus(); bindDua();
}

function itemHTML(h, uid, readonly, color){
  const done = logs.has(logKey(h.id, uid, todayStr()));
  const tag = h.owner==='both' ? 'both' : h.cat;
  return `<button class="item ${done?'done':''} ${readonly?'ro':''}" style="--c:${color}" ${readonly?'disabled':`data-t="${h.id}"`}>
    <span class="box">${done?'💗':''}</span><span class="t" style="flex:1">${esc(h.name)}</span><span class="tag">${esc(tag)}</span></button>`;
}

let hMonth=0, hWho='me';
function habitGridHTML(pid){
  const uid=(hWho==='partner'&&pid)?pid:me.uid, color=uid===me.uid?'var(--me)':'var(--you)';
  const now=new Date(), base=new Date(now.getFullYear(),now.getMonth()+hMonth,1), y=base.getFullYear(), m=base.getMonth();
  const dim=new Date(y,m+1,0).getDate(), t0=todayStr();
  const ds=Array.from({length:dim},(_,i)=>fmt(new Date(y,m,i+1)));
  const hs=hOf(uid);
  const head=ds.map((d,i)=>`<th class="d">${i+1}</th>`).join('');
  const rows=hs.map(h=>{
    let on=0, poss=0;
    const cells=ds.map(d=>{
      const done=logs.has(logKey(h.id,uid,d)), off=d<h.start||d>t0, sick=!off&&!done&&isSick(uid,d);
      if(!off&&!sick) poss++; if(done) on++;
      const cls=done?'on':(off?'na':(sick?'sk':''));
      const tap=(uid===me.uid&&d===t0)?` data-t="${h.id}" role="button" tabindex="0" aria-label="${esc(h.name)} today"`:'';
      return `<td class="${cls}${d===t0?' today':''}"${tap} title="${d}${done?' ✓':''}"></td>`;
    }).join('');
    return `<tr><th class="n" title="${esc(h.name)}">${esc(h.name)}</th>${cells}<td class="tot">${on}/${poss}</td></tr>`;
  }).join('');
  const label=base.toLocaleDateString(undefined,{month:'long',year:'numeric'});
  return `<div class="card" style="margin-top:14px"><div class="row" style="justify-content:space-between"><h3>Habit tracker</h3>
    <div class="row" style="gap:6px"><button class="btn ghost small" data-hm="-1" aria-label="Previous month">◀</button><b style="min-width:120px;text-align:center">${esc(label)}</b><button class="btn ghost small" data-hm="1" aria-label="Next month" ${hMonth>=0?'disabled':''}>▶</button></div></div>
    ${pid?`<div class="row" style="margin-top:8px"><button class="btn ${hWho==='me'?'':'ghost'} small" data-hw="me">${esc(nameOf(me.uid))}</button><button class="btn ${hWho==='partner'?'':'ghost'} small" data-hw="partner">${esc(nameOf(pid))}</button></div>`:''}
    <p class="muted" style="margin:6px 0 8px;font-size:14px">A box fills in when you do the habit. ${uid===me.uid?'Tap today’s box to tick it.':''}</p>
    ${hs.length?`<div class="hg" style="--c:${color}"><table><thead><tr><th class="n"></th>${head}<th></th></tr></thead><tbody>${rows}</tbody></table></div>`:'<p class="muted">Add a habit to start your tracker.</p>'}</div>`;
}
function renderHabits(pid){
  const mine = hOf(me.uid), theirs = pid ? hOf(pid) : [];
  const starter = habits.length===0 ? `<p class="muted" style="margin:10px 0 0">Tap to add a starter habit:</p><div class="chips">` +
    SUGGEST.map((s,i)=>`<button class="chip" data-s="${i}">${esc(s[0])}</button>`).join('') + `</div>` : '';
  $('v-habits').innerHTML = `
    <div class="card">
      <h3>Add a habit</h3>
      <div class="form">
        <input id="hn" placeholder="e.g. Workout">
        <select id="hc">${CATS.map(c=>`<option>${c}</option>`).join('')}</select>
        <select id="hw"><option value="1">Nice to have</option><option value="2" selected>Important</option><option value="3">Core</option></select>
        <select id="ho"><option value="${me.uid}">Just me</option>${pid?'<option value="both">Both of us</option>':''}</select>
        <button class="btn" id="ha">Add</button>
      </div>
      ${starter}
    </div>
    <div class="grid2" style="margin-top:14px">
      <div class="card"><h3>Today · ${esc(nameOf(me.uid))}</h3>
        ${mine.map(h=>itemHTML(h,me.uid,false,'var(--me)')).join('') || '<p class="muted">No habits yet.</p>'}</div>
      <div class="card"><h3>Today · ${pid?esc(nameOf(pid)):'Partner'}</h3>
        ${theirs.map(h=>itemHTML(h,pid,true,'var(--you)')).join('') || '<p class="muted">Nothing to show yet.</p>'}</div>
    </div>
    ${habitGridHTML(pid)}
    <div class="card" style="margin-top:14px"><h3>Manage habits</h3>
      ${habits.map(h=> editHabit===h.id ? `<div class="form" style="grid-template-columns:2fr 1.2fr 1.2fr auto auto" data-hform="${h.id}">
          <input data-hn value="${esc(h.name)}" aria-label="Habit name">
          <select data-hc>${CATS.map(c=>`<option ${c===h.cat?'selected':''}>${c}</option>`).join('')}</select>
          <select data-hw><option value="1" ${h.weight==1?'selected':''}>Nice to have</option><option value="2" ${h.weight==2?'selected':''}>Important</option><option value="3" ${h.weight==3?'selected':''}>Core</option></select>
          <button class="btn small" data-hsave="${h.id}">Save</button><button class="btn ghost small" data-hcancel>Cancel</button></div>`
        : `<div class="row" style="justify-content:space-between;margin-top:8px"><span>${esc(h.name)} <span class="tag">${h.owner==='both'?'both':esc(nameOf(h.owner))}</span> <span class="tag">${esc(h.cat)}</span></span>
          <span class="row"><button class="btn ghost small" data-hedit="${h.id}">Edit</button><button class="btn ghost small" data-del="${h.id}">Delete</button></span></div>`).join('') || '<p class="muted">Nothing here yet.</p>'}
    </div>`;
  $('ha').onclick = async () => { await addHabit($('hn').value,$('hc').value,$('hw').value,$('ho').value); };
  $('hn').onkeydown = e => { if(e.key==='Enter') $('ha').click(); };
  $('v-habits').querySelectorAll('[data-t]').forEach(b => { b.onclick = () => toggle(b.dataset.t); b.onkeydown=e=>{ if(e.key==='Enter'||e.key===' '){ e.preventDefault(); toggle(b.dataset.t); } }; });
  $('v-habits').querySelectorAll('[data-hm]').forEach(b => b.onclick = () => { hMonth=Math.min(0,hMonth+Number(b.dataset.hm)); render(); });
  $('v-habits').querySelectorAll('[data-hw]').forEach(b => b.onclick = () => { hWho=b.dataset.hw; render(); });
  $('v-habits').querySelectorAll('[data-del]').forEach(b => b.onclick = () => removeHabit(b.dataset.del));
  $('v-habits').querySelectorAll('[data-hedit]').forEach(b => b.onclick = () => { editHabit=b.dataset.hedit; render(); });
  $('v-habits').querySelectorAll('[data-hcancel]').forEach(b => b.onclick = () => { editHabit=null; render(); });
  $('v-habits').querySelectorAll('[data-hsave]').forEach(b => b.onclick = async () => {
    const f=b.closest('[data-hform]'); const name=f.querySelector('[data-hn]').value.trim(); if(!name) return;
    await updateDoc(doc(cref(),'habits',b.dataset.hsave),{name,cat:f.querySelector('[data-hc]').value,weight:Number(f.querySelector('[data-hw]').value)});
    editHabit=null; render(); toast('Habit updated');
  });
  $('v-habits').querySelectorAll('[data-s]').forEach(b => b.onclick = () => { const s=SUGGEST[b.dataset.s]; addHabit(s[0],s[1],s[2],me.uid); });
}

const stepsOf=g=>Array.isArray(g.steps)?g.steps:[];
function stepsHTML(g){ const S=stepsOf(g), dn=S.filter(x=>x.done).length;
  return `<div style="margin-top:12px"><small class="muted">Steps${S.length?` · ${dn}/${S.length} done`:''}</small>
    ${S.map((x,i)=>`<div class="ptask${x.done?' done':''}"><button class="pchk" data-gstep="${g.id}|${i}" aria-label="${x.done?'Mark as not done':'Mark as done'}">${x.done?'☑':'☐'}</button><span class="ptxt">${esc(x.t)}${x.mins?` <small class="muted">· ${fmtMins(x.mins)}</small>`:''}</span><button class="pdel" data-gsdel="${g.id}|${i}" aria-label="Delete step">✕</button></div>`).join('')}
    <div class="row" style="gap:6px;margin-top:6px"><input data-gsin="${g.id}" maxlength="120" placeholder="Add a small step…" aria-label="Add a small step" style="flex:1;min-width:0">${minSel('pmin','data-gsm')}<button class="btn small" data-gsadd="${g.id}">Add</button></div></div>`; }
async function stepSet(gid,i,done){ const g=goals.find(x=>x.id===gid); if(!g) return; const S=stepsOf(g).map(x=>({...x})); if(!S[i]) return; S[i].done=done; await updateDoc(doc(cref(),'goals',gid),{steps:S,touched:Date.now()}); }
function bindSteps(root){
  root.querySelectorAll('[data-gstep]').forEach(b=>b.onclick=()=>{ const [id,i]=b.dataset.gstep.split('|'), g=goals.find(x=>x.id===id); if(g) stepSet(id,Number(i),!stepsOf(g)[Number(i)].done); });
  root.querySelectorAll('[data-gsdel]').forEach(b=>b.onclick=()=>{ const [id,i]=b.dataset.gsdel.split('|'), g=goals.find(x=>x.id===id); if(!g) return; updateDoc(doc(cref(),'goals',id),{steps:stepsOf(g).filter((x,k)=>k!==Number(i)),touched:Date.now()}); });
  root.querySelectorAll('[data-gsadd]').forEach(b=>{ const id=b.dataset.gsadd, inp=root.querySelector(`[data-gsin="${id}"]`), sel=b.parentElement.querySelector('select'); const go=()=>{ const t=inp.value.trim(); if(!t) return; const g=goals.find(x=>x.id===id); if(!g) return; const mn=Number(sel.value)||0; inp.value=''; sel.value='0'; updateDoc(doc(cref(),'goals',id),{steps:[...stepsOf(g),{t:t.slice(0,120),done:false,...(mn?{mins:mn}:{})}],touched:Date.now()}); }; b.onclick=go; inp.onkeydown=e=>{ if(e.key==='Enter'){ e.preventDefault(); go(); } }; });
}
const AUTO={study:/stud|revis|learn/i,quran:/qur|recit|tilawa/i,water:/water|hydrat/i};
async function autoTick(kind){
  try{
    const re=AUTO[kind], d=todayStr(); if(!re||!me||!couple) return;
    const h=hOf(me.uid).find(x=>re.test(x.name)&&x.start<=d&&!logs.has(logKey(x.id,me.uid,d))); if(!h) return;
    await setDoc(doc(db,'couples',profile.coupleId,'logs',logKey(h.id,me.uid,d)),{habitId:h.id,uid:me.uid,date:d});
    toast('Ticked “'+h.name+'” for you ✓');
  }catch(e){}
}
function renderGoals(){
  const pid=partnerId();
  const goalCard=g=>{
    if(editGoal===g.id) return `<div class="card"><h3>Edit goal</h3><div class="form" style="grid-template-columns:2fr 1.2fr 1fr auto auto" data-gform="${g.id}">
      <input data-gn value="${esc(g.title)}" aria-label="Goal title">
      <select data-gc>${CATS.map(c=>`<option ${c===g.cat?'selected':''}>${c}</option>`).join('')}</select>
      <input data-gt type="number" min="1" value="${g.target}" aria-label="Target number">
      <button class="btn small" data-gsave="${g.id}">Save</button><button class="btn ghost small" data-gcancel>Cancel</button></div></div>`;
    const p=Math.round(goalProgress(g)*100), t=g.target;
    const btns=`<button class="btn ghost small" data-g="${g.id}" data-by="-1" aria-label="Minus one">−1</button>
      <button class="btn small" data-g="${g.id}" data-by="1" aria-label="Plus one">+1</button>`;
    let body;
    if(g.mode==='each'){
      const mine=(g.counts||{})[me.uid]||0, theirs=pid?((g.counts||{})[pid]||0):0;
      const line=(name,n,col,mineRow)=>`<div class="row" style="justify-content:space-between;margin-top:8px"><span><span class="dot" style="background:${col}"></span> ${esc(name)}: <b>${n} / ${t}</b></span>${mineRow?`<span class="row">${btns}</span>`:''}</div>
        <div class="gbar"><i style="width:${Math.round(Math.min(1,n/t)*100)}%;background:${col}"></i></div>`;
      body=line(nameOf(me.uid),mine,'var(--me)',true)+(pid?line(nameOf(pid),theirs,'var(--you)',false):'')+
        `<p class="muted" style="margin:10px 0 0;font-size:14px">Each of you taps your own. Together: <b>${p}%</b></p>`;
    }else{
      body=`<div class="row" style="justify-content:space-between;margin-top:8px"><b>${g.current||0} / ${t}</b><span class="row">${btns}</span></div>
        <div class="gbar" role="progressbar" aria-valuenow="${p}" aria-valuemin="0" aria-valuemax="100"><i style="width:${p}%"></i></div>`;
    }
    return `<div class="card"><div class="row" style="justify-content:space-between">
        <div><b>${esc(g.title)}</b> <span class="tag">${esc(g.cat)}</span> <span class="tag">${g.mode==='each'?'each of us':'together'}</span></div>
        <span class="row"><button class="btn ghost small" data-gedit="${g.id}">Edit</button><button class="btn ghost small" data-gd="${g.id}">Delete</button></span></div>${body}${stepsHTML(g)}</div>`;
  };
  $('v-goals').innerHTML = `
    <div class="card"><h3>Add a goal</h3>
      <p class="muted" style="margin:4px 0 0">Give it a number so you can see it fill up. <b>Together</b> means one tap counts for both of you (like “12 future talks”). <b>Each of us</b> means you both tap your own (like “pray on 30 days”).</p>
      <div class="form" style="grid-template-columns:2fr 1.2fr 1.2fr 1fr auto">
        <input id="gt" placeholder="e.g. Pray all five on 30 days">
        <select id="gc">${CATS.map(c=>`<option ${c==='Us'?'selected':''}>${c}</option>`).join('')}</select>
        <select id="gm" aria-label="Who taps"><option value="together">Together</option><option value="each">Each of us</option></select>
        <input id="gn" type="number" min="1" value="10" aria-label="Target number">
        <button class="btn" id="ga">Add</button>
      </div>
    </div>
    <div style="margin-top:14px;display:grid;gap:12px">
      ${goals.map(goalCard).join('') || '<div class="card muted">No goals yet. Add your first one above.</div>'}
    </div>`;
  $('ga').onclick = () => addGoal($('gt').value,$('gc').value,$('gn').value,$('gm').value);
  bindSteps($('v-goals'));
  $('v-goals').querySelectorAll('[data-g]').forEach(b => b.onclick = () => bumpGoal(goals.find(g=>g.id===b.dataset.g), Number(b.dataset.by)));
  $('v-goals').querySelectorAll('[data-gd]').forEach(b => b.onclick = () => removeGoal(b.dataset.gd));
  $('v-goals').querySelectorAll('[data-gedit]').forEach(b => b.onclick = () => { editGoal=b.dataset.gedit; render(); });
  $('v-goals').querySelectorAll('[data-gcancel]').forEach(b => b.onclick = () => { editGoal=null; render(); });
  $('v-goals').querySelectorAll('[data-gsave]').forEach(b => b.onclick = async () => {
    const f=b.closest('[data-gform]'); const title=f.querySelector('[data-gn]').value.trim(); if(!title) return;
    await updateDoc(doc(cref(),'goals',b.dataset.gsave),{title,cat:f.querySelector('[data-gc]').value,target:Math.max(1,Number(f.querySelector('[data-gt]').value)||1)});
    editGoal=null; render(); toast('Goal updated');
  });
}

initP25({apart:()=>isApart(),db,doc,getDoc,updateDoc,me:()=>me,habits:()=>hOf(me.uid),logs:()=>logs,goals:()=>goals,logKey,lastDays,todayStr,fmt,esc,toggle,bumpGoal,badge:updateBadge,prayers:d=>prayN(me.uid,d),ready:()=>couple?readiness():0,shareChar:sm=>{ if(!profile||!profile.coupleId||!me||(sm&&isApart())) return; const r=doc(cref(),'fun',`char_${me.uid}`); return sm ? setDoc(r,{kind:'char',uid:me.uid,...sm,at:Date.now()}) : deleteDoc(r); }});
initStudy({period:()=>isPeriod(me.uid,todayStr()),autoTick,apart:()=>isApart(),energyOf:energyNow,ENL:()=>ENL,openEnergy,huntHTML:p=>{ const [cname,chex]=colourOfDay(); return colourTodayHTML(p,cname,chex)+colourStatsHTML(p)+colourHistoryHTML(p)+colourCollageHTML(); }, huntBind:()=>{ bindColour(colourOfDay()[0]); loadPhotos(); }, isSick:()=>isSick(me.uid,todayStr()),setSick:on=>setSick(todayStr(),on),openQuran:m=>{ quranRead=m; setQ(true); render(); },db,doc,setDoc,updateDoc,deleteDoc,collection,onSnapshot,outbox:o=>outbox(o),status:u=>statusOf(u),todayStr,logged:id=>has('prayer_',id,me.uid,todayStr()),toast,me:()=>me,couple:()=>couple,cid:()=>profile&&profile.coupleId,pid:partnerId,nameOf,av:u=>avSm[u]&&avSm[u].av,esc,$,render,goTab,tab:()=>tab});
setInterval(()=>{ if(couple&&me&&!document.hidden) render(); },60000);
  { const orig=renderKitBox;
  renderKitBox=function(){
    try{ orig(); }
    catch(e){ const b=$('kitbtn'); if(b) b.textContent='🐱 '+(e&&e.message); console.error(e); }
  };
}
show('auth');
