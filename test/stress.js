// EMBER stres testi: uzun kosu + supernova/evrimler ile cokme/donma avi.
// Her 10 saniyede kare suresini ve dizi boyutlarini raporlar; anormal buyume/yavaslama yakalar.
const fs = require('fs');
global.devicePixelRatio = 1; global.innerWidth = 1280; global.innerHeight = 720;
global.requestAnimationFrame = () => 0;
if (typeof performance === 'undefined') global.performance = { now: () => Date.now() };
const storage = {};
global.localStorage = { getItem: k => (k in storage ? storage[k] : null), setItem: (k, v) => { storage[k] = String(v); }, removeItem: k => { delete storage[k]; } };
function makeCtx(c) { return new Proxy({}, { get(t, p) { if (p === 'measureText') return () => ({ width: 10 }); if (p === 'createRadialGradient' || p === 'createLinearGradient') return () => ({ addColorStop() {} }); if (p === 'canvas') return c; if (p in t) return t[p]; return () => {}; }, set(t, p, v) { t[p] = v; return true; } }); }
function makeCanvas() { const c = { width: 300, height: 150, style: {}, addEventListener() {}, toDataURL: () => 'data:,' }; c.getContext = () => makeCtx(c); return c; }
const gc = makeCanvas();
const wl = {};
global.addEventListener = (t, f) => { (wl[t] = wl[t] || []).push(f); };
global.removeEventListener = () => {};
global.dispatchEvent = ev => { (wl[ev.type] || []).forEach(f => f(ev)); return true; };
global.Event = class { constructor(t) { this.type = t; } preventDefault() {} };
global.KeyboardEvent = class { constructor(t, o = {}) { this.type = t; Object.assign(this, o); } preventDefault() {} };
global.AudioContext = class { constructor() { this.state = 'running'; this.currentTime = 0; this.destination = {}; } resume() {} createOscillator() { return { type: '', frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {}, start() {}, stop() {} }; } createGain() { return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} }; } };
global.document = { getElementById: () => gc, createElement: () => makeCanvas(), fonts: { load() {}, check() { return true; }, ready: Promise.resolve(), forEach() {} }, styleSheets: [], addEventListener() {}, hidden: false };
global.Image = class { set src(v) {} };
global.window = globalThis;
eval(fs.readFileSync(__dirname + '/../assets/lang.js', 'utf8'));
eval(fs.readFileSync(__dirname + '/../main.js', 'utf8'));
const E = global.__ember;

const MIN = +(process.argv[2] || 15);      // kac dakika simule edilecek
E.cheat.suppressMerchant(true);
E.cheat.char(process.argv[3] || 'ember');
E.start();
E.cheat.godhp();
// supernova + tum evrimleri ac (kullanicinin sikayet ettigi senaryo)
for (let k = 0; k < 6; k++) E.cheat.applyUp('nova');
E.cheat.evo('evo_super');
for (let k = 0; k < 6; k++) E.cheat.applyUp('orbit');
E.cheat.evo('evo_sun');
for (let k = 0; k < 5; k++) E.cheat.applyUp('multishot');
E.cheat.evo('evo_storm');
for (let k = 0; k < 8; k++) E.cheat.applyUp('damage');
for (let k = 0; k < 7; k++) E.cheat.applyUp('firerate');

console.log('stres basliyor:', MIN, 'dk, karakter:', process.argv[3] || 'ember');
let worst = 0, worstAt = 0;
const FR = 60 * 60 * MIN;
const t0 = Date.now();
for (let f = 0; f < FR; f++) {
  const s = E.state();
  if (s.state === 'upgrade') { E.choose(0); continue; }
  if (s.state === 'challenge') { global.dispatchEvent(new KeyboardEvent('keydown', { key: '2' })); global.dispatchEvent(new KeyboardEvent('keyup', { key: '2' })); continue; }
  if (s.state === 'itemswap') { global.dispatchEvent(new KeyboardEvent('keydown', { key: '1' })); global.dispatchEvent(new KeyboardEvent('keyup', { key: '1' })); continue; }
  if (s.state === 'shop') { global.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); global.dispatchEvent(new KeyboardEvent('keyup', { key: 'Escape' })); continue; }
  if (s.state === 'over') { console.log('OLDU @', s.time.toFixed(0), 'sn'); break; }
  E.cheat.godhp();
  const a = Date.now();
  E.step(1, 1 / 60);
  const ms = Date.now() - a;
  if (ms > worst) { worst = ms; worstAt = E.state().time; }
  if (f % 600 === 0) {
    const st = E.state();
    console.log(`t=${st.time.toFixed(0)}s lvl=${st.level} dusman=${st.enemies} mermi=? parcacik=${st.particles} menace=${st.menace} | kare_max=${worst}ms`);
  }
  if (ms > 500) { console.log('!!! DONMA: tek kare', ms, 'ms @', E.state().time.toFixed(0), 'sn'); break; }
}
console.log('bitti. gercek sure:', ((Date.now() - t0) / 1000).toFixed(1), 'sn | en kotu kare:', worst, 'ms @', worstAt.toFixed(0), 'sn');
process.exit(0);
