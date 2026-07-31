// FPS DUSUSU avcisi: uzun kosuda kare suresini ve HER dizinin boyutunu
// dakika dakika raporlar. "Oyun ilerledikce FPS dusuyor" sikayetinin
// hangi dizinin buyumesinden geldigini gostermek icin.
//   node test/perf_probe.js [dakika]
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
global.AudioContext = class { constructor() { this.state = 'running'; this.currentTime = 0; this.destination = {}; } resume() {} createOscillator() { return { type: '', frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {}, start() {}, stop() {} }; } createGain() { return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} }; } createDynamicsCompressor() { return { threshold: {}, knee: {}, ratio: {}, attack: {}, release: {}, connect() {} }; } };
global.document = { getElementById: () => gc, createElement: () => makeCanvas(), fonts: { load() {}, check() { return true; }, ready: Promise.resolve(), forEach() {} }, styleSheets: [], addEventListener() {}, hidden: false };
global.Image = class { set src(v) {} };
global.window = globalThis;
try { require('../assets/lang.js'); } catch (e) {}
eval(fs.readFileSync(__dirname + '/../main.js', 'utf8'));
const E = global.__ember;

const MIN = +(process.argv[2] || 20);
E.cheat.suppressMerchant(true);
E.start();
E.cheat.godhp();

const mb = () => Math.round(process.memoryUsage().heapUsed / 1048576);
const FR = 60 * 60 * MIN;
let bucket = [], lastMin = 0;

function snap() {
  const s = E.state(), d = E.peekDrops ? E.peekDrops() : {};
  const p = E.peekPerf ? E.peekPerf() : {};
  return Object.assign({
    dusman: s.enemies, parcacik: s.particles, hasarYazi: s.dmgNums,
    altin: (d.gold || []).length, item: (d.item || []).length, heap: mb()
  }, p);
}

console.log('dk |  ort ms | en kotu |  dusman parcacik hasarYazi  altin item | ' + 'ek diziler');
for (let f = 0; f < FR; f++) {
  const s = E.state();
  if (s.state === 'upgrade') { E.choose(0); continue; }
  if (s.state === 'itemswap') { E.cheat.skipSwap(); continue; }
  if (s.state === 'challenge') { E.cheat.ui('chaccept'); continue; }
  if (s.state === 'shop') { E.cheat.ui('shopclose'); continue; }
  if (s.state === 'over') { console.log('OLDU @', s.time.toFixed(0)); break; }
  E.cheat.godhp();
  const a = process.hrtime.bigint();
  E.step(1, 1 / 60);
  bucket.push(Number(process.hrtime.bigint() - a) / 1e6);

  const dk = Math.floor(E.state().time / 60);
  if (dk > lastMin) {
    lastMin = dk;
    bucket.sort((x, y) => x - y);
    const ort = bucket.reduce((x, y) => x + y, 0) / bucket.length;
    const kotu = bucket[bucket.length - 1];
    const v = snap();
    console.log(String(dk).padStart(2) + ' | ' + ort.toFixed(2).padStart(7) + ' | ' + kotu.toFixed(1).padStart(7) +
      ' | ' + String(v.dusman).padStart(7) + String(v.parcacik).padStart(10) + String(v.hasarYazi).padStart(11) +
      String(v.altin).padStart(7) + String(v.item).padStart(5) + ' | heap ' + v.heap + 'MB' +
      (v.ek ? '  ' + JSON.stringify(v.ek) : ''));
    bucket = [];
  }
}
