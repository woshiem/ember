// Yardimci: menu animasyonunun fazini olcup JSON basar.  node anim_faz.js <payda> <saniye>
// OLCUM: menu/karakter ekranindaki animasyonlar (oyun mantigi karismadan).
//   node _probe_anim.js <dt-payda> <saniye>
// Ayni SIM SURESINDE ayni faz gelmeli. Kare sayisina bagliysa 30 fps'de yarisi.
const fs = require('fs');
const path = require('path');
const PAYDA = +(process.argv[2] || 60), SANIYE = +(process.argv[3] || 2);
{ let t = 20260817; Math.random = () => { t = (t * 1103515245 + 12345) & 0x7fffffff; return t / 0x7fffffff; }; }
global.devicePixelRatio = 1; global.innerWidth = 1280; global.innerHeight = 720;
global.requestAnimationFrame = () => 0;
let saat = 0;
global.performance = { now: () => saat };
const storage = {};
global.localStorage = { getItem: k => (k in storage ? storage[k] : null), setItem: (k, v) => { storage[k] = String(v); }, removeItem: k => { delete storage[k]; } };
let izle = false; const log = [];
function makeCtx(c) {
  const t = { font: '13px system-ui', textAlign: 'left', textBaseline: 'alphabetic', globalAlpha: 1, globalCompositeOperation: 'source-over', filter: 'none', lineWidth: 1 };
  const yig = [];
  return new Proxy(t, {
    get(tg, p) {
      if (p === 'save') return () => { yig.push(Object.assign({}, tg)); };
      if (p === 'restore') return () => { const s = yig.pop(); if (s) Object.assign(tg, s); };
      if (p === 'drawImage') return function (im, ...a) {
        if (im && im.__ad && c && !c.__ad) c.__ad = im.__ad;
        if (izle) log.push({ ad: (im && im.__ad) || '?', x: a[0], y: a[1], w: a[2], h: a[3], a: tg.globalAlpha });
      };
      if (Object.prototype.hasOwnProperty.call(tg, p)) return tg[p];
      if (p === 'measureText') return (s) => ({ width: String(s).length * 6 });
      if (p === 'createRadialGradient' || p === 'createLinearGradient') return () => ({ addColorStop() {} });
      if (p === 'canvas') return c;
      return () => {};
    },
    set(tg, p, v) { tg[p] = v; return true; }
  });
}
function makeCanvas() { const c = { width: 300, height: 150, style: {}, addEventListener() {}, removeEventListener() {}, toDataURL: () => 'data:,' }; c.getContext = () => makeCtx(c); return c; }
const gc = makeCanvas();
global.addEventListener = () => {}; global.removeEventListener = () => {};
global.Event = class { constructor(t) { this.type = t; } preventDefault() {} };
global.AudioContext = class { constructor() { this.state = 'suspended'; this.currentTime = 0; this.destination = {}; } resume() {} createOscillator() { return { type: '', frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {}, start() {}, stop() {}, set onended(f) {} }; } createGain() { return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} }; } createDynamicsCompressor() { return { threshold: { setValueAtTime() {} }, knee: { setValueAtTime() {} }, ratio: { setValueAtTime() {} }, attack: { setValueAtTime() {} }, release: { setValueAtTime() {} }, connect() {} }; } };
global.document = { getElementById: () => gc, createElement: () => makeCanvas(), fonts: { load() {}, check() { return true; }, ready: Promise.resolve(), forEach() {} }, styleSheets: [], addEventListener() {}, hidden: false };
global.Image = class { constructor() { this.width = 300; this.height = 320; this.complete = true; } set src(v) { this.__src = v; this.__ad = String(v).split('/').pop().replace(/\.[a-z]+$/, ''); if (this.onload) this.onload(); } get src() { return this.__src; } };
global.window = global; global.navigator = { language: 'en', userAgent: 'node' };
global.fetch = () => Promise.reject(new Error('offline'));
const KOK = path.join(__dirname, '..');
eval(fs.readFileSync(path.join(KOK, 'assets/lang.js'), 'utf8'));
eval(fs.readFileSync(path.join(KOK, process.env.EMBER_SRC || 'main.js'), 'utf8'));
const E = global.__ember;

const dt = 1 / PAYDA, n = Math.round(SANIYE / dt);
function seri(ekran, ad) {
  E.goto(ekran);
  const cikti = [];
  for (let i = 0; i < n; i++) {
    izle = true; log.length = 0; saat += dt * 1000; E.step(1, dt); izle = false;
    const d = log.find(x => x.ad === ad);
    cikti.push(d ? { t: +((i + 1) * dt).toFixed(4), y: +d.y.toFixed(3), h: +d.h.toFixed(3), a: +(d.a || 1).toFixed(3) } : null);
  }
  return cikti;
}
function ozet(ad, s) {
  const iyi = s.filter(Boolean);
  if (!iyi.length) { console.log(ad, 'CIZILMIYOR'); return; }
  const yl = iyi.map(o => o.y), hl = iyi.map(o => o.h), al = iyi.map(o => o.a);
  const f = (a) => ({ min: Math.min(...a), max: Math.max(...a), genlik: +(Math.max(...a) - Math.min(...a)).toFixed(3) });
  console.log(ad.padEnd(22), 'kare=' + iyi.length, 'y', JSON.stringify(f(yl)), 'h', JSON.stringify(f(hl)), 'alpha', JSON.stringify(f(al)));
  // Yarim sim saniyedeki ornekler (fazi karsilastirmak icin)
  const isaret = [0.25, 0.5, 0.75, 1.0, 1.5, 2.0].map(t => { const o = iyi.find(x => Math.abs(x.t - t) < dt * 0.6); return o ? t + ':y=' + o.y.toFixed(2) : null; }).filter(Boolean);
  console.log('  faz'.padEnd(22), isaret.join('  '));
}





const s = seri('menu', 'ember').filter(Boolean);
const yl = s.map(o => o.y), hl = s.map(o => o.h);
const orn = [0.25, 0.5, 0.75, 1.0, 1.25, 1.5, 1.75, 2.0].map(t => { const o = s.find(x => Math.abs(x.t - t) < dt * 0.6); return o ? o.y : NaN; });
console.log(JSON.stringify({ payda: PAYDA, kare: s.length, genlikY: +(Math.max(...yl) - Math.min(...yl)).toFixed(3), genlikH: +(Math.max(...hl) - Math.min(...hl)).toFixed(3), orn }));
