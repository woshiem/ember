// Yeni zaman-bazli dengeyi olcer: bot gercekci oynar (godhp YOK), ne kadar dayaniyor?
const fs=require('fs');
global.devicePixelRatio=1; global.innerWidth=1280; global.innerHeight=720;
global.requestAnimationFrame=()=>0;
if(typeof performance==='undefined') global.performance={now:()=>Date.now()};
const storage={};
global.localStorage={getItem:k=>(k in storage?storage[k]:null),setItem:(k,v)=>{storage[k]=String(v);},removeItem:k=>{delete storage[k];}};
function makeCtx(c){return new Proxy({},{get(t,p){if(p==='measureText')return()=>({width:10});if(p==='createRadialGradient'||p==='createLinearGradient')return()=>({addColorStop(){}});if(p==='canvas')return c;if(p in t)return t[p];return()=>{};},set(t,p,v){t[p]=v;return true;}});}
function makeCanvas(){const c={width:300,height:150,style:{},addEventListener(){},toDataURL:()=>'data:,'};c.getContext=()=>makeCtx(c);return c;}
const gc=makeCanvas(); const wl={};
global.addEventListener=(t,f)=>{(wl[t]=wl[t]||[]).push(f);};
global.removeEventListener=()=>{};
global.dispatchEvent=ev=>{(wl[ev.type]||[]).forEach(f=>f(ev));return true;};
global.Event=class{constructor(t){this.type=t;}preventDefault(){}};
global.KeyboardEvent=class{constructor(t,o={}){this.type=t;Object.assign(this,o);}preventDefault(){}};
global.AudioContext=class{constructor(){this.state='running';this.currentTime=0;this.destination={};}resume(){}createOscillator(){return{type:'',frequency:{setValueAtTime(){},exponentialRampToValueAtTime(){}},connect(){},start(){},stop(){}};}createGain(){return{gain:{setValueAtTime(){},exponentialRampToValueAtTime(){}},connect(){}};}};
global.document={getElementById:()=>gc,createElement:()=>makeCanvas(),fonts:{load(){},check(){return true;},ready:Promise.resolve(),forEach(){}},styleSheets:[],addEventListener(){},hidden:false};
global.Image=class{set src(v){}};
global.window=globalThis;
eval(fs.readFileSync(__dirname + '/../assets/lang.js', 'utf8'));
eval(fs.readFileSync(__dirname+'/../main.js','utf8'));
const E=global.__ember;
E.cheat.suppressMerchant(true);
const PRIORITY=['damage','firerate','maxhp','crit','orbit','nova','regen','lifesteal','multishot','speed','magnet','wisdom'];
function pickBest(ch){ for(const w of PRIORITY){const i=ch.findIndex(c=>c.toLowerCase().includes(w));if(i>=0)return i;} return 0; }
for (const ch of ['ember','archer','sword','brawler','doctor']) {
  E.cheat.char(ch); E.start();
  let f=0;
  for (; f<60*60*22; f++) {
    const s=E.state();
    if(s.state==='over') break;
    if(s.state==='upgrade'){E.choose(pickBest(s.choices));continue;}
    if(s.state==='challenge'){global.dispatchEvent(new KeyboardEvent('keydown',{key:'1'}));global.dispatchEvent(new KeyboardEvent('keyup',{key:'1'}));continue;}   // meydan okumayi KABUL et
    if(s.state==='itemswap'){global.dispatchEvent(new KeyboardEvent('keydown',{key:'1'}));global.dispatchEvent(new KeyboardEvent('keyup',{key:'1'}));continue;}
    if(s.state==='shop'){global.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}));global.dispatchEvent(new KeyboardEvent('keyup',{key:'Escape'}));continue;}
    // kacinma: dairesel hareket
    const t=f/60;
    const dirs={d:Math.sin(t*0.9)>0,a:Math.sin(t*0.9)<=0,w:Math.cos(t*0.75)>0,s:Math.cos(t*0.75)<=0};
    for(const k of ['w','a','s','d']) global.dispatchEvent(new KeyboardEvent(dirs[k]?'keydown':'keyup',{key:k}));
    E.step(1,1/60);
  }
  const s=E.state();
  const mm=Math.floor(s.time/60), ss=Math.floor(s.time%60);
  console.log(`${ch.padEnd(8)} → ${mm}:${String(ss).padStart(2,'0')}  seviye ${s.level}  skor ${s.score}  ${s.kills} kesim  ${s.bossesKilled} boss  ${s.state==='over'?'öldü':'sim limiti'}`);
}
process.exit(0);
