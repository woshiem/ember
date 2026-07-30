// Donma avcisi: uzun kosuda hangi karede ne oldugunu bellek + dizi boyutlariyla raporlar.
// Kullanim: node freeze_probe.js [dakika]
const fs = require('fs');
global.devicePixelRatio = 1; global.innerWidth = 1280; global.innerHeight = 720;
global.requestAnimationFrame = () => 0;
if (typeof performance === 'undefined') global.performance = { now: () => Date.now() };
const storage = {};
global.localStorage = { getItem: k => (k in storage ? storage[k] : null), setItem: (k, v) => { storage[k] = String(v); }, removeItem: k => { delete storage[k]; } };
function makeCtx(c) { return new Proxy({}, { get(t, p) { if (p === 'measureText') return () => ({ width: 10 }); if (p === 'createRadialGradient' || p === 'createLinearGradient') return () => ({ addColorStop() {} }); if (p === 'canvas') return c; if (p in t) return t[p]; return () => {}; }, set(t, p, v) { t[p] = v; return true; } }); }
function makeCanvas() { const c = { width: 300, height: 150, style: {}, addEventListener() {}, toDataURL: () => 'data:,' }; c.getContext = () => makeCtx(c); return c; }
const gc = makeCanvas(); const wl = {};
global.addEventListener = (t, f) => { (wl[t] = wl[t] || []).push(f); };
global.removeEventListener = () => {};
global.dispatchEvent = ev => { (wl[ev.type] || []).forEach(f => f(ev)); return true; };
global.Event = class { constructor(t) { this.type = t; } preventDefault() {} };
global.KeyboardEvent = class { constructor(t, o = {}) { this.type = t; Object.assign(this, o); } preventDefault() {} };
global.AudioContext = class { constructor() { this.state = 'running'; this.currentTime = 0; this.destination = {}; } resume() {} createOscillator() { return { type: '', frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {}, start() {}, stop() {} }; } createGain() { return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} }; } };
global.document = { getElementById: () => gc, createElement: () => makeCanvas(), fonts: { load() {}, check() { return true; }, ready: Promise.resolve(), forEach() {} }, styleSheets: [], addEventListener() {}, hidden: false };
global.Image = class { set src(v) {} };
global.window = globalThis;
try { require('../assets/lang.js'); } catch (e) {}
eval(fs.readFileSync(__dirname + '/../main.js', 'utf8'));
const E = global.__ember;

const MIN = +(process.argv[2] || 20);
// TURKCE ile kos: ceviri onbellegi sizintisi bu dilde ortaya cikar
storage.ember_meta = JSON.stringify({ lang: 'tr' });
E.lang('tr');
E.cheat.suppressMerchant(true);
E.start();
E.cheat.godhp();
for (let k = 0; k < 6; k++) E.cheat.applyUp('nova');
E.cheat.evo('evo_super');
for (let k = 0; k < 6; k++) E.cheat.applyUp('orbit');
E.cheat.evo('evo_sun');
for (let k = 0; k < 5; k++) E.cheat.applyUp('multishot');
E.cheat.evo('evo_storm');
for (let k = 0; k < 8; k++) E.cheat.applyUp('damage');

const mb = () => Math.round(process.memoryUsage().heapUsed / 1048576);
let worst = 0, worstAt = 0, worstInfo = null;
const FR = 60 * 60 * MIN;
console.log('probe basliyor:', MIN, 'dk   (donma esigi 200ms)');
for (let f = 0; f < FR; f++) {
  const s = E.state();
  if (s.state === 'upgrade') { E.choose(0); continue; }
  if (s.state === 'itemswap') { E.cheat.skipSwap(); continue; }
  if (s.state === 'challenge') { E.cheat.ui('chdecline'); continue; }
  if (s.state === 'shop') { E.cheat.ui('shopclose'); continue; }
  if (s.state === 'over') { console.log('OLDU @', s.time.toFixed(0)); break; }
  E.cheat.godhp();
  const a = Date.now();
  E.step(1, 1 / 60);
  const ms = Date.now() - a;
  if (ms > worst) {
    worst = ms; worstAt = E.state().time;
    const st = E.state();
    worstInfo = { enemies: st.enemies, particles: st.particles, dmgNums: st.dmgNums, motes: st.orbs, heap: mb(), trCache: E.cacheSize ? E.cacheSize() : '?' };
  }
  if (ms > 200) {
    const st = E.state();
    console.log('!! ' + ms + 'ms @ ' + st.time.toFixed(0) + 's  heap=' + mb() + 'MB  ' +
      'enemies=' + st.enemies + ' particles=' + st.particles + ' trCache=' + (E.cacheSize ? E.cacheSize() : '?'));
  }
  if (f % 3600 === 0) {
    const st = E.state();
    console.log('t=' + st.time.toFixed(0) + 's lvl=' + st.level + ' heap=' + mb() + 'MB enemies=' + st.enemies +
      ' particles=' + st.particles + ' trCache=' + (E.cacheSize ? E.cacheSize() : '?') + ' | worst=' + worst + 'ms');
  }
}
console.log('\nEN KOTU KARE: ' + worst + 'ms @ ' + worstAt.toFixed(0) + 's');
console.log('durum:', JSON.stringify(worstInfo));
console.log('bitis heap:', mb() + 'MB');
