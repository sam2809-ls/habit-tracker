// Personal room: a customizable cosy room (bed, sofa, tea table, L-desk, long shelf, balcony) for the personal space.
const WALLS=[['Cream','#f3e6d8'],['Blush','#f6d7d7'],['Lilac','#e4d6ee'],['Sky','#d6e6f2'],['Sage','#dcebd9'],['Sand','#e9e2d0'],['Butter','#f1e0b8'],['Mist','#cfd8e3'],['Moss','#b8c9b2'],['Midnight','#3b3a52']];
const FLOORS=[['Oak','#c8a27a'],['Walnut','#a47c55'],['Birch','#e3d3b8'],['Dark wood','#7c5a42'],['Grey tile','#d3d0ca'],['Stone','#b9a89a']];
const FURN=[['Rose','#e0457b'],['Burgundy','#800020'],['Red','#d62839'],['Coral','#e8604c'],['Peach','#f5b08c'],['Gold','#e3a82b'],['Olive','#8a9a4b'],['Green','#2a9d4a'],['Teal','#1f9d8f'],['Sky','#5aa9e6'],['Blue','#2563eb'],['Navy','#1d2f6f'],['Purple','#7a5cff'],['Lavender','#b39ddb'],['Cream','#f3ede4'],['Grey','#8e8e93'],['Charcoal','#3a3a42']];
const WOODS=[['Oak','#c8a27a'],['Walnut','#8a5d3b'],['Birch','#e6d7bc'],['Ebony','#3b2f2a'],['White','#f4f1ec'],['Sage','#a9bfa0']];
const PLANTS=[['monstera','Monstera'],['pothos','Pothos'],['syngonium','Syngonium'],['snake','Snake plant'],['fiddle','Fiddle leaf fig'],['rubber','Rubber plant'],['lily','Peace lily'],['zz','ZZ plant'],['aloe','Aloe'],['saguaro','Tall cactus'],['barrel','Round cactus'],['succulent','Succulent'],['pearls','String of pearls'],['fern','Fern']];
const SLOTS=[['floorA','Floor, by the bed'],['floorB','Floor, by the sofa'],['floorC','Floor, corner by the desk'],['shelf','On the shelf'],['desk','On the desk'],['hang','Hanging from the ceiling'],['bal1','Balcony, far left'],['bal2','Balcony, left'],['bal3','Balcony, right']];
const EXTRAS=[['lights','✨ Fairy lights'],['poster','🖼️ Wall art'],['lamp','🛋️ Floor lamp'],['clock','🕰️ Wall clock'],['kitten','🐱 Kitten on the sofa'],['curtain','🪟 Balcony curtains']];
export function defaultRoom(){return{made:false,step:1,editing:true,name:'My room',wall:'#f3e6d8',floor:'#c8a27a',rug:'#b39ddb',bed:'#e0457b',sofa:'#8a9a4b',desk:'#c8a27a',acc:'#e3a82b',time:'day',pl:{floorB:'monstera',bal1:'pothos',desk:'succulent'},ex:{lights:true,poster:true,lamp:true,clock:false,kitten:false,curtain:true}}}
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
function rgb(h){return[1,3,5].map(i=>parseInt(h.slice(i,i+2),16))}
function mix(a,b,t){const A=rgb(a),B=rgb(b);return'#'+A.map((v,i)=>Math.round(v*(1-t)+B[i]*t).toString(16).padStart(2,'0')).join('')}
const shade=(h,t)=>t<0?mix(h,'#000000',-t):mix(h,'#ffffff',t);
const okHex=c=>/^#[0-9a-f]{6}$/i.test(c||'');
function pot(x,y,w,h,c){return`<path d="M${x-w} ${y-h} h${w*2} l-${w*.28} ${h} h-${w*1.44}z" fill="${c}"/><rect x="${x-w-2}" y="${y-h-4}" width="${w*2+4}" height="6" rx="2" fill="${shade(c,-.12)}"/>`}
function leaf(x,y,rx,ry,rot,c){return`<g transform="translate(${x} ${y}) rotate(${rot})"><ellipse cx="0" cy="${-ry}" rx="${rx}" ry="${ry}" fill="${c}"/><path d="M0 0 L0 ${-ry*1.9}" stroke="${shade(c,-.25)}" stroke-width="1.2" fill="none"/></g>`}
function plant(t,x,y,s,hang){
  const G='#3f8f4a',D='#2c6e3a',L='#6fb86a',T='#c4673f';let o='';
  if(t==='monstera'){o=pot(0,0,13,22,T)+[[-18,-30,14,10,-65],[16,-32,14,10,65],[0,-40,13,10,0],[-9,-56,13,10,-28],[10,-58,13,10,30]].map(a=>leaf(0,-24,a[2]+2,a[3]+5,a[4],G)).join('')+leaf(0,-24,14,16,-110,D)+leaf(0,-24,14,16,110,D);o+=[[-12,-44],[12,-46],[0,-60],[-4,-34],[5,-36]].map(p=>`<path d="M${p[0]} ${p[1]} l3 4" stroke="#00000030" stroke-width="2"/>`).join('')}
  else if(t==='pothos'){o=pot(0,0,13,22,'#d9cbb8')+leaf(-6,-22,6,9,-40,L)+leaf(6,-22,6,9,40,L)+leaf(0,-22,6,10,0,G)+`<path d="M-12 -18 Q-26 0 -22 ${hang?44:30}" stroke="${G}" stroke-width="2" fill="none"/><path d="M12 -18 Q28 0 22 ${hang?52:34}" stroke="${G}" stroke-width="2" fill="none"/>`+[[-22,6],[-21,18],[-22,28],[23,8],[24,22],[22,32]].map(p=>leaf(p[0],p[1],4,6,p[0]<0?-140:140,L)).join('')}
  else if(t==='syngonium'){o=pot(0,0,13,22,'#e8e1d6')+[[-30,-26],[30,26],[0,0],[-60,-30],[60,30],[-12,-14],[14,16]].map((a,i)=>`<path transform="translate(0 -22) rotate(${a[0]})" d="M0 0 L8 -12 L0 -30 L-8 -12Z" fill="${i%2?'#9ccf8a':'#e9a3b3'}" stroke="#00000015"/>`).join('')}
  else if(t==='snake'){o=pot(0,0,13,22,'#6b6f7a')+[[-14,-52,-12],[-5,-64,-4],[5,-60,5],[14,-48,13],[0,-44,0]].map(a=>`<path transform="translate(${a[0]*0.4} -22) rotate(${a[2]})" d="M-4 0 Q-7 ${a[1]/2} 0 ${a[1]} Q7 ${a[1]/2} 4 0Z" fill="${D}" stroke="#d8c44a" stroke-width="1.4"/>`).join('')}
  else if(t==='fiddle'){o=pot(0,0,15,24,'#d9cbb8')+`<path d="M0 -24 L0 -86" stroke="#7a5a3a" stroke-width="3"/>`+[[-14,-46,-50],[14,-56,55],[-13,-68,-45],[13,-78,50],[0,-92,0]].map(a=>leaf(a[0]*0.3,a[1],10,15,a[2],G)).join('')}
  else if(t==='rubber'){o=pot(0,0,14,24,'#3a3a42')+`<path d="M0 -24 L0 -70" stroke="#6b4a3a" stroke-width="3"/>`+[[-12,-40,-60],[12,-48,60],[-10,-60,-40],[10,-66,40],[0,-76,0]].map(a=>leaf(0,a[1]+10,9,14,a[2],'#2f6a3e')).join('')}
  else if(t==='lily'){o=pot(0,0,13,22,'#e8e1d6')+[[-50],[-25],[0],[25],[50]].map(a=>leaf(0,-22,7,20,a[0],D)).join('')+[[-8,-48],[9,-52]].map(p=>`<path d="M${p[0]} ${p[1]} q-5 -9 0 -16 q5 7 0 16z" fill="#fbfbf6" stroke="#00000018"/>`).join('')}
  else if(t==='zz'){o=pot(0,0,13,22,'#b9a99a')+[[-24],[-10],[8],[24]].map(a=>`<g transform="translate(0 -22) rotate(${a[0]})"><path d="M0 0 L0 -44" stroke="#4f7a4a" stroke-width="2"/>${[-12,-22,-32,-42].map(h=>`<ellipse cx="-4" cy="${h}" rx="4" ry="6" fill="#2d6a3a"/><ellipse cx="4" cy="${h-4}" rx="4" ry="6" fill="#2d6a3a"/>`).join('')}</g>`).join('')}
  else if(t==='aloe'){o=pot(0,0,13,20,T)+[[-55],[-32],[-10],[10],[32],[55]].map(a=>`<path transform="translate(0 -20) rotate(${a[0]})" d="M-4 0 Q-6 -20 0 -34 Q6 -20 4 0Z" fill="#7fb06a" stroke="#4d8a48"/>`).join('')}
  else if(t==='saguaro'){o=pot(0,0,13,18,T)+`<rect x="-7" y="-70" width="14" height="52" rx="7" fill="#4f9a5a"/><path d="M-7 -44 h-8 q-6 0 -6 -6 v-12 q0 -6 6 -6 q6 0 6 6 v8 h8z" fill="#4f9a5a"/><path d="M7 -34 h8 q6 0 6 -6 v-12 q0 -6 -6 -6 q-6 0 -6 6 v8 h-8z" fill="#4f9a5a"/><path d="M0 -68 v48 M-3 -68 v48 M3 -68 v48" stroke="#3a7a46" stroke-width=".8"/>`}
  else if(t==='barrel'){o=pot(0,0,13,16,'#e8e1d6')+`<ellipse cx="0" cy="-26" rx="16" ry="15" fill="#5aa860"/><path d="M0 -41 v30 M-8 -39 q-6 14 0 28 M8 -39 q6 14 0 28" stroke="#3f8a4a" fill="none"/><circle cx="0" cy="-42" r="4" fill="#f27aa8"/>`}
  else if(t==='succulent'){o=pot(0,0,12,14,'#f1e6d3')+[[-60],[-30],[0],[30],[60]].map((a,i)=>`<ellipse transform="translate(0 -14) rotate(${a[0]})" cx="0" cy="-8" rx="4" ry="9" fill="${i%2?'#8cc8a8':'#a6d6b8'}"/>`).join('')+`<ellipse cx="0" cy="-18" rx="4" ry="7" fill="#c0e6cc"/>`}
  else if(t==='pearls'){o=pot(0,0,12,16,'#d9cbb8')+[-8,-2,5,10].map((dx,i)=>{const len=hang?[40,52,36,46][i]:[22,30,18,26][i];let d='';for(let k=0;k<len;k+=6)d+=`<circle cx="${dx*1.3+(i%2?1:-1)*Math.sin(k/9)*2}" cy="${-8+k}" r="2.4" fill="#8dc47a"/>`;return`<path d="M${dx} -14 L${dx*1.3} ${-8+len}" stroke="#6fa860" stroke-width=".8"/>`+d}).join('')}
  else if(t==='fern'){o=pot(0,0,13,20,'#7a5a3a')+[[-70],[-45],[-20],[0],[20],[45],[70]].map(a=>`<g transform="translate(0 -20) rotate(${a[0]})"><path d="M0 0 Q0 -22 0 -40" stroke="#3f8f4a" stroke-width="1.5" fill="none"/>${[-8,-16,-24,-32].map((h,i)=>`<path d="M0 ${h} l-${8-i} -4 M0 ${h} l${8-i} -4" stroke="#4fa85a" stroke-width="2.2"/>`).join('')}</g>`).join('')}
  else return'';
  const rope=hang?`<path d="M0 -${y-30} L0 -26" stroke="#8b7355" stroke-width="1.2" fill="none"/>`:'';
  return`<g transform="translate(${x} ${y}) scale(${s})">${rope}${o}</g>`}
const BOOKCOL=['#c0504d','#4f81bd','#e3a82b','#6aa84f','#8e7cc3','#e69138','#3d7f8f','#b45f8f','#555','#d9c9a8'];
export function roomSvg(cfg,o={}){
  const r=Object.assign(defaultRoom(),cfg||{});const W=okHex(r.wall)?r.wall:'#f3e6d8',F=okHex(r.floor)?r.floor:'#c8a27a',RG=okHex(r.rug)?r.rug:'#b39ddb',BD=okHex(r.bed)?r.bed:'#e0457b',SF=okHex(r.sofa)?r.sofa:'#8a9a4b',DK=okHex(r.desk)?r.desk:'#c8a27a',AC=okHex(r.acc)?r.acc:'#e3a82b';
  const t=['day','dusk','night'].includes(r.time)?r.time:'day',ex=r.ex||{},pl=r.pl||{};
  const skyA=t==='day'?'#bfe3ff':t==='dusk'?'#f7a98f':'#0f1638',skyB=t==='day'?'#f4fbff':t==='dusk'?'#5d4a8f':'#2b2f66';
  let s=`<svg width="100%" viewBox="0 0 560 360" role="img" aria-label="${esc(r.name)}" style="display:block;max-width:680px;margin:0 auto;border-radius:16px;overflow:hidden"><defs><linearGradient id="rmsky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${skyA}"/><stop offset="1" stop-color="${skyB}"/></linearGradient><radialGradient id="rmglow"><stop offset="0" stop-color="#ffd98a" stop-opacity=".75"/><stop offset="1" stop-color="#ffd98a" stop-opacity="0"/></radialGradient></defs>`;
  s+=`<rect width="560" height="252" fill="${W}"/><rect y="244" width="560" height="10" fill="${shade(W,-.14)}"/><rect y="252" width="560" height="108" fill="${F}"/>`;
  for(let i=0;i<9;i++)s+=`<path d="M0 ${258+i*12} H560" stroke="${shade(F,-.1)}" stroke-width="1" opacity=".5"/>`;
  // balcony doors (right half)
  s+=`<rect x="328" y="34" width="224" height="212" rx="4" fill="${shade(W,-.3)}"/><rect x="334" y="40" width="212" height="206" fill="url(#rmsky)"/>`;
  if(t==='night')for(let i=0;i<14;i++)s+=`<circle cx="${340+(i*47)%200}" cy="${48+(i*29)%90}" r="1.2" fill="#fff" opacity=".8"/>`;
  if(t==='day')s+=`<ellipse cx="400" cy="80" rx="26" ry="9" fill="#fff" opacity=".8"/><ellipse cx="500" cy="64" rx="20" ry="7" fill="#fff" opacity=".7"/>`;
  if(t==='dusk')s+=`<circle cx="470" cy="150" r="22" fill="#ffd9a8" opacity=".85"/>`;
  s+=`<path d="M334 168 h18 v-26 h14 v18 h10 v-40 h16 v30 h12 v-20 h14 v36 h12 v-14 h18 v26 h14 v-30 h18 v24 h12 v18 h-158z" fill="${t==='night'?'#1a1f4a':'#9db4c8'}" opacity=".55"/>`;
  s+=`<rect x="334" y="194" width="212" height="52" fill="${shade(F,-.05)}"/><rect x="334" y="190" width="212" height="6" fill="${shade(W,-.4)}"/>`;
  for(let x=340;x<546;x+=11)s+=`<rect x="${x}" y="196" width="2.4" height="44" fill="${shade(W,-.4)}" opacity=".8"/>`;
  s+=`<rect x="334" y="238" width="212" height="8" fill="${shade(F,-.2)}"/>`;
  s+=`<path d="M440 40 V246 M334 118 H546" stroke="${shade(W,-.3)}" stroke-width="4"/>`;
  s+=`<rect x="334" y="196" width="212" height="5" fill="${shade(W,-.45)}"/>`;[['bal1',358],['bal2',392],['bal3',514]].forEach(([k,x])=>{if(pl[k])s+=plant(pl[k],x,197,.8)});
  s+=`<rect x="334" y="40" width="212" height="206" fill="#fff" opacity=".06"/>`;
  if(ex.curtain){const cc=shade(AC,.25);s+=`<path d="M322 30 h26 v220 h-26z M536 30 h26 v220 h-26z" fill="${cc}" opacity=".92"/><path d="M330 30 v220 M338 30 v220 M544 30 v220 M552 30 v220" stroke="${shade(cc,-.18)}" stroke-width="1.2"/><rect x="318" y="26" width="248" height="5" rx="2" fill="${shade(W,-.4)}"/>`}
  // left wall: shelf, poster, clock
  const shelfY=[96,142];shelfY.forEach((y,ri)=>{s+=`<rect x="150" y="${y}" width="170" height="5" rx="1" fill="${shade(DK,-.15)}"/>`;let x=154;for(let i=0;i<22&&x<312;i++){const w=4+((i*7+ri*3)%5),h=18+((i*11+ri*5)%14);if(i%7===5){s+=`<rect x="${x}" y="${y-8}" width="14" height="8" fill="#fbfbf6" stroke="#00000020"/><rect x="${x+2}" y="${y-13}" width="14" height="6" fill="#fff7e0" stroke="#00000020"/>`;x+=18;continue}s+=`<rect x="${x}" y="${y-h}" width="${w}" height="${h}" rx="1" fill="${BOOKCOL[(i+ri*3)%BOOKCOL.length]}"/>`;x+=w+1}});
  if(ex.poster)s+=`<rect x="40" y="44" width="76" height="98" rx="3" fill="${shade(DK,-.3)}"/><rect x="46" y="50" width="64" height="86" fill="${shade(W,.4)}"/><circle cx="78" cy="84" r="16" fill="${AC}"/><path d="M46 136 q20 -34 32 -18 q16 -28 32 18z" fill="${shade(AC,-.25)}" opacity=".85"/>`;
  if(ex.clock)s+=`<circle cx="130" cy="188" r="0" fill="none"/><circle cx="212" cy="60" r="0"/>`;
  if(ex.clock)s+=`<circle cx="236" cy="46" r="16" fill="#fff" stroke="${shade(DK,-.3)}" stroke-width="3"/><path d="M236 46 V36 M236 46 L244 50" stroke="#333" stroke-width="2" stroke-linecap="round"/>`;
  if(ex.lights){let d='';for(let x=0;x<=560;x+=28)d+=`<circle cx="${x}" cy="${16+Math.sin(x/28*1.2)*7+8}" r="3.2" fill="${[AC,'#fff2b0','#ffd1e0'][(x/28)%3|0]}"/>`;s+=`<path d="M0 14 ${Array.from({length:21},(_,i)=>`Q${i*28+14} ${34-((i%2)*0)} ${(i+1)*28} 16`).join(' ')}" stroke="#7a6a5a" stroke-width="1" fill="none"/>`+d}
  // bed (left) with privacy canopy
  s+=`<rect x="8" y="164" width="14" height="86" rx="4" fill="${shade(DK,-.25)}"/><rect x="14" y="196" width="146" height="54" rx="8" fill="${shade(DK,-.15)}"/><rect x="18" y="186" width="138" height="38" rx="10" fill="${shade(BD,.5)}"/><rect x="18" y="204" width="138" height="30" rx="8" fill="${BD}"/><path d="M60 204 v30 M98 204 v30 M136 204 v30" stroke="${shade(BD,-.15)}" stroke-width="1.5"/><rect x="26" y="180" width="34" height="18" rx="8" fill="#fbf4ea" stroke="#00000014"/><rect x="64" y="182" width="30" height="16" rx="8" fill="${shade(AC,.55)}"/><rect x="14" y="248" width="8" height="8" fill="${shade(DK,-.3)}"/><rect x="152" y="248" width="8" height="8" fill="${shade(DK,-.3)}"/>`;
  s+=`<path d="M4 30 H164" stroke="${shade(DK,-.3)}" stroke-width="3"/><path d="M4 30 q14 90 8 214 h-12z M164 30 q-14 90 -8 214 h12z" fill="#ffffff" opacity=".42"/><path d="M8 30 q8 80 6 200 M160 30 q-8 80 -6 200" stroke="${shade(AC,.2)}" stroke-width="3" opacity=".5" fill="none"/>`;
  // rug, sofa, tea table
  s+=`<ellipse cx="248" cy="306" rx="106" ry="36" fill="${RG}" opacity=".95"/><ellipse cx="248" cy="306" rx="86" ry="26" fill="none" stroke="${shade(RG,.5)}" stroke-width="2" stroke-dasharray="6 5"/>`;
  s+=`<rect x="172" y="188" width="150" height="56" rx="14" fill="${shade(SF,-.12)}"/><rect x="166" y="212" width="26" height="46" rx="10" fill="${shade(SF,-.05)}"/><rect x="302" y="212" width="26" height="46" rx="10" fill="${shade(SF,-.05)}"/><rect x="190" y="220" width="114" height="34" rx="8" fill="${SF}"/><path d="M247 222 v30" stroke="${shade(SF,-.15)}" stroke-width="1.5"/><rect x="198" y="198" width="30" height="26" rx="9" fill="${AC}"/><rect x="268" y="200" width="28" height="24" rx="9" fill="${shade(AC,-.2)}"/><rect x="174" y="254" width="5" height="8" fill="${shade(DK,-.3)}"/><rect x="316" y="254" width="5" height="8" fill="${shade(DK,-.3)}"/>`;
  if(ex.kitten)s+=`<g transform="translate(250 222)"><ellipse cx="0" cy="2" rx="17" ry="8" fill="#f58a1f"/><circle cx="-14" cy="-2" r="8" fill="#f58a1f"/><path d="M-20 -8 l3 -7 l5 6z M-12 -9 l5 -6 l3 7z" fill="#f58a1f"/><path d="M17 3 q10 -2 8 -9" stroke="#f58a1f" stroke-width="4" fill="none" stroke-linecap="round"/><path d="M-17 -2 q2 2 4 0" stroke="#5b3a1a" stroke-width="1.2" fill="none"/></g>`;
  s+=`<ellipse cx="248" cy="296" rx="44" ry="11" fill="${shade(DK,-.1)}"/><rect x="238" y="298" width="4" height="22" fill="${shade(DK,-.3)}"/><rect x="254" y="298" width="4" height="22" fill="${shade(DK,-.3)}"/><ellipse cx="248" cy="296" rx="42" ry="9" fill="${shade(DK,.1)}"/><rect x="232" y="284" width="12" height="10" rx="2" fill="#fff"/><path d="M244 287 q5 0 0 5" stroke="#fff" fill="none"/><ellipse cx="262" cy="293" rx="9" ry="3" fill="#fff"/>`;
  // desk (right, L-shaped), computer, chair
  s+=`<rect x="344" y="214" width="206" height="9" rx="2" fill="${shade(DK,.12)}"/><rect x="348" y="223" width="6" height="38" fill="${shade(DK,-.3)}"/><rect x="536" y="223" width="6" height="38" fill="${shade(DK,-.3)}"/><path d="M500 223 h52 v76 h-52z" fill="${shade(DK,-.05)}"/><rect x="500" y="223" width="52" height="8" fill="${shade(DK,.14)}"/><rect x="504" y="299" width="6" height="30" fill="${shade(DK,-.3)}"/><rect x="542" y="299" width="6" height="30" fill="${shade(DK,-.3)}"/>`;
  s+=`<rect x="404" y="154" width="86" height="54" rx="4" fill="#23232e"/><rect x="408" y="158" width="78" height="44" rx="2" fill="${t==='night'?'#5a7fd8':'#8fb6f0'}"/>${[0,1,2,3].map(i=>`<rect x="414" y="${164+i*9}" width="${[40,56,32,48][i]}" height="3" rx="1.5" fill="#fff" opacity=".75"/>`).join('')}<rect x="441" y="208" width="8" height="6" fill="#23232e"/><rect x="424" y="212" width="42" height="3" rx="1.5" fill="#23232e"/><rect x="416" y="205" width="40" height="5" rx="2" fill="#2d2d38"/><rect x="360" y="200" width="22" height="14" fill="#fbfbf6" stroke="#00000020"/><rect x="363" y="196" width="22" height="6" fill="#fff7e0" stroke="#00000020"/><rect x="474" y="200" width="10" height="13" rx="2" fill="${AC}"/>`;
  if(pl.desk)s+=plant(pl.desk,516,222,.5);
  s+=`<rect x="432" y="236" width="50" height="9" rx="4" fill="${shade(AC,-.15)}"/><rect x="438" y="245" width="38" height="46" rx="10" fill="${AC}"/><rect x="454" y="291" width="5" height="22" fill="#444"/><path d="M438 316 h38 M446 312 l-8 8 M468 312 l8 8" stroke="#444" stroke-width="3" stroke-linecap="round"/>`;
  // floor lamp
  if(ex.lamp){const lx=338;s+=(t!=='day'?`<ellipse cx="${lx}" cy="170" rx="70" ry="80" fill="url(#rmglow)"/>`:'')+`<rect x="${lx-1.5}" y="170" width="3" height="84" fill="#555"/><ellipse cx="${lx}" cy="256" rx="12" ry="4" fill="#555"/><path d="M${lx-14} 172 l5 -22 h18 l5 22z" fill="${shade(AC,.3)}"/>`}
  if(t!=='day')s+=`<ellipse cx="248" cy="200" rx="90" ry="70" fill="url(#rmglow)" opacity=".35"/>`;
  // plants
  if(pl.floorA)s+=plant(pl.floorA,174,262,.95);
  if(pl.floorB)s+=plant(pl.floorB,336,270,1.15);
  if(pl.floorC)s+=plant(pl.floorC,510,334,1.15);
  if(pl.shelf)s+=plant(pl.shelf,296,96,.6);
  if(pl.hang)s+=plant(pl.hang,130,104,.85,true);
  if(t!=='day')s+=`<rect width="560" height="360" fill="#1a1440" opacity="${t==='night'?.28:.12}" pointer-events="none"/>`;
  return s+`</svg>`}
function swatches(k,list,cur){return`<div class="rmsw">${list.map(([n,c])=>`<button data-ra="pick" data-k="${k}" data-v="${c}" class="${String(cur).toLowerCase()===c?'on':''}" style="background:${c}" aria-label="${n}" title="${n}"></button>`).join('')}</div>`}
function section(label,k,list,cur){return`<div class="rmrow"><b>${label}</b>${swatches(k,list,cur)}</div>`}
const STEPS=[['1','Walls & floor'],['2','Furniture'],['3','Plants'],['4','Extras & light']];
function editor(r){
  const st=r.step||1;let b='';
  if(st===1)b=`<div class="rmrow"><b>Room name</b><input data-rf="name" maxlength="28" value="${esc(r.name)}" placeholder="My room"></div>`+section('Walls','wall',WALLS,r.wall)+section('Floor','floor',FLOORS,r.floor)+section('Rug','rug',FURN,r.rug);
  else if(st===2)b=section('Bed covers','bed',FURN,r.bed)+section('Sofa','sofa',FURN,r.sofa)+section('Desk & shelves wood','desk',WOODS,r.desk)+section('Cushions, chair & curtains','acc',FURN,r.acc);
  else if(st===3)b=`<p class="muted" style="margin:0 0 6px">Pick a plant for each spot, or leave it empty.</p>`+SLOTS.map(([k,l])=>`<label class="rmrow"><b>${l}</b><select data-rs="${k}"><option value="">Nothing</option>${PLANTS.map(([v,n])=>`<option value="${v}" ${(r.pl||{})[k]===v?'selected':''}>${n}</option>`).join('')}</select></label>`).join('');
  else b=`<div class="rmrow"><b>Time of day</b><div class="rmchips">${[['day','☀️ Day'],['dusk','🌅 Dusk'],['night','🌙 Night']].map(([v,l])=>`<button data-ra="time" data-v="${v}" class="${r.time===v?'on':''}">${l}</button>`).join('')}</div></div><div class="rmrow"><b>Extras</b><div class="rmchips">${EXTRAS.map(([k,l])=>`<button data-ra="ex" data-k="${k}" class="${(r.ex||{})[k]?'on':''}">${l}</button>`).join('')}</div></div>`;
  const first=!r.made;
  return`<div class="rmcard">${first?`<h3 style="margin:0 0 4px">Create your room 🏠</h3><p class="muted" style="margin:0 0 10px">Step ${st} of 4. You can change everything later.</p>`:`<h3 style="margin:0 0 8px">Edit your room ✏️</h3>`}
  ${roomSvg(r)}<div class="rmchips" style="margin-top:10px">${STEPS.map(([i,l])=>`<button data-ra="step" data-v="${i}" class="${st==i?'on':''}">${i}. ${l}</button>`).join('')}</div>
  <div class="rmbody">${b}</div>
  <div class="row" style="justify-content:space-between;margin-top:12px">${st>1?`<button class="btn ghost small" data-ra="step" data-v="${st-1}">Back</button>`:'<span></span>'}${st<4?`<button class="btn small" data-ra="step" data-v="${st+1}">Next</button>`:`<button class="btn small" data-ra="finish">${first?'Move in 🏡':'Done ✓'}</button>`}</div>
  ${first?'':`<div style="margin-top:8px;text-align:right"><button class="btn ghost small" data-ra="finish">Save and close</button></div>`}</div>`}
function visitors(r,v){
  if(!v||!v.pid) return'';
  let h='<div class="rmcard" style="margin-top:12px"><h4 style="margin:0 0 6px">🚪 Visitors</h4>';
  if(v.knockIn)h+=`<div class="rmnote"><b>${esc(v.pname)}</b> is knocking on your door 🚪<div class="row" style="margin-top:8px"><button class="btn small" data-ra="let">Let in</button><button class="btn ghost small" data-ra="notnow">Not now</button></div></div>`;
  if(v.doorOpen)h+=`<p style="margin:6px 0">Your door is open for ${esc(v.pname)} 🚪✨</p><button class="btn ghost small" data-ra="close">Close the door</button>`;
  else if(!v.knockIn)h+=`<p class="muted" style="margin:0">Your room is private. ${esc(v.pname)} can only come in when you let them.</p>`;
  if(v.theirShare)h+=`<div style="margin-top:10px"><button class="btn small" data-ra="visit">Visit ${esc(v.pname)}’s room 🚪</button></div>`;
  else if(v.knockOut)h+=`<p class="muted" style="margin:10px 0 0">You knocked on ${esc(v.pname)}’s door. Waiting for them to open…</p>`;
  else h+=`<div style="margin-top:10px"><button class="btn ghost small" data-ra="knock">Knock on ${esc(v.pname)}’s door</button></div>`;
  return h+'</div>'}
export function roomTab(P){
  const r=P.room,api=window.rrRoomApi,v=api&&api.state?api.state():null;
  if(P.visiting&&v&&v.theirShare){let c={};try{c=JSON.parse(v.theirShare.room)}catch(e){}
    return`<div class="rmcard"><h3 style="margin:0 0 8px">${esc(c.name||v.pname+'’s room')} 🏡</h3>${roomSvg(c)}<p class="muted" style="margin:8px 0">You’re visiting ${esc(v.pname)}. Look around, but don’t touch anything 😉</p><button class="btn ghost small" data-ra="leave">Leave the room</button></div>`}
  if(P.visiting)P.visiting=false;
  if(!r||!r.made||r.editing)return editor(r||defaultRoom())+visitors(r,v);
  return`<div class="rmcard"><h3 style="margin:0 0 8px">${esc(r.name)} 🏡</h3>${roomSvg(r)}<div class="rmchips" style="margin-top:10px">${[['day','☀️ Day'],['dusk','🌅 Dusk'],['night','🌙 Night']].map(([k,l])=>`<button data-ra="time" data-v="${k}" class="${r.time===k?'on':''}">${l}</button>`).join('')}<button data-ra="edit">✏️ Decorate</button></div></div>`+visitors(r,v)}
const CSS=`.rmcard{background:var(--card,#fff);border:1px solid var(--line);border-radius:18px;padding:14px;margin-top:12px}.rmrow{display:block;margin-top:12px}.rmrow>b{display:block;font-size:14px;margin-bottom:6px}.rmrow input,.rmrow select{width:100%;box-sizing:border-box}.rmsw{display:flex;flex-wrap:wrap;gap:8px}.rmsw button{width:32px;height:32px;border-radius:50%;border:2px solid var(--line);padding:0;cursor:pointer}.rmsw button.on{outline:3px solid var(--ink);outline-offset:2px}.rmchips{display:flex;flex-wrap:wrap;gap:8px}.rmchips button{border:1.5px solid var(--line);background:transparent;color:var(--ink);border-radius:99px;padding:7px 12px;font-size:14px;font-weight:600;cursor:pointer}.rmchips button.on{border-color:var(--me);background:var(--me-soft);}.rmnote{background:var(--me-soft);border-radius:14px;padding:10px 12px;margin:6px 0}`;
export function bindRoom(el,getP,save,draw){
  if(!document.getElementById('rmcss')){const s=document.createElement('style');s.id='rmcss';s.textContent=CSS;document.head.appendChild(s)}
  const R=()=>{const P=getP();if(!P.room)P.room=defaultRoom();P.room.pl=P.room.pl||{};P.room.ex=P.room.ex||{};return P.room};
  el.addEventListener('input',e=>{const t=e.target;if(t.dataset&&t.dataset.rf==='name'){R().name=t.value.slice(0,28);save()}});
  el.addEventListener('change',e=>{const t=e.target;if(t.dataset&&t.dataset.rs!==undefined){const r=R();if(t.value)r.pl[t.dataset.rs]=t.value;else delete r.pl[t.dataset.rs];save();draw()}});
  el.addEventListener('click',e=>{const b=e.target.closest('button');if(!b||!b.dataset.ra)return;const d=b.dataset,a=d.ra,P=getP(),api=window.rrRoomApi,r=R();
    if(a==='pick'){r[d.k]=d.v}
    else if(a==='step'){r.step=+d.v;r.editing=true}
    else if(a==='time'){r.time=d.v}
    else if(a==='ex'){r.ex[d.k]=!r.ex[d.k]}
    else if(a==='finish'){r.made=true;r.editing=false;r.step=1;if(api&&api.refresh)api.refresh(r)}
    else if(a==='edit'){r.editing=true;r.step=1}
    else if(a==='knock'){if(api)api.knock()}
    else if(a==='let'){if(api)api.letIn(r)}
    else if(a==='notnow'){if(api)api.notNow()}
    else if(a==='close'){if(api)api.close()}
    else if(a==='visit'){P.visiting=true}
    else if(a==='leave'){P.visiting=false}
    else return;
    save();draw()});
}
