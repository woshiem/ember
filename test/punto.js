// EMBER — CIZILEN YAZI PUNTOSU (okunabilirlik tabani)
// wrapFit metni kutuya sigdirmak icin puntoyu 9 px'e kadar kucultuyor. 9 px
// tabanina dayanan bir metin "sigdi" demek degil, "zor sigdi" demek: Steam Deck
// gibi kucuk ekranlarda okunmuyor. Hicbir test puntoya bakmiyor.
const fs = require('fs');
const path = require('path');

let pass = 0, fail = 0;
function check(ad, kosul, detay) {
  if (kosul) { pass++; console.log('PASS  ' + ad); }
  else { fail++; console.log('FAIL  ' + ad + (detay !== undefined ? '  -> ' + JSON.stringify(detay) : '')); }
}
{ let t = 20260821; Math.random = () => { t = (t * 1103515245 + 12345) & 0x7fffffff; return t / 0x7fffffff; }; }
global.devicePixelRatio = 1; global.innerWidth = 1280; global.innerHeight = 720;
global.requestAnimationFrame = () => 0;
if (typeof performance === 'undefined') global.performance = { now: () => Date.now() };
const storage = {};
global.localStorage = { getItem: k => (k in storage ? storage[k] : null), setItem: (k, v) => { storage[k] = String(v); }, removeItem: k => { delete storage[k]; } };
function genislik(s, font) {
  const px = +(String(font).match(/(\d+(?:\.\d+)?)px/) || [0, 13])[1];
  let w = 0;
  for (const ch of String(s)) {
    const c = ch.codePointAt(0);
    const gen = c >= 0x1100 && (c <= 0x115f || (c >= 0x2e80 && c <= 0xa4cf) ||
      (c >= 0xac00 && c <= 0xd7a3) || (c >= 0xff00 && c <= 0xff60));
    w += gen ? px : px * 0.52;
  }
  return w;
}
let izle = false; const log = [];
function makeCtx(c) {
  const t = { font: '13px system-ui', textAlign: 'left', textBaseline: 'alphabetic', globalAlpha: 1, globalCompositeOperation: 'source-over', filter: 'none', lineWidth: 1 };
  const yig = [];
  return new Proxy(t, {
    get(tg, p) {
      if (p === 'save') return () => { yig.push(Object.assign({}, tg)); };
      if (p === 'restore') return () => { const s = yig.pop(); if (s) Object.assign(tg, s); };
      if (p === 'fillText' || p === 'strokeText' || p === 'hamMetin') return function (s) {
        if (!izle) return;
        const px = +(String(tg.font).match(/(\d+(?:\.\d+)?)px/) || [0, 13])[1];
        log.push({ s: String(s), px });
      };
      if (Object.prototype.hasOwnProperty.call(tg, p)) return tg[p];
      if (p === 'measureText') return (s) => ({ width: genislik(s, tg.font) });
      if (p === 'createRadialGradient' || p === 'createLinearGradient') return () => ({ addColorStop() {} });
      if (p === 'canvas') return c;
      return () => {};
    },
    set(tg, p, v) { tg[p] = v; return true; }
  });
}
function makeCanvas() { const c = { width: 300, height: 150, style: {}, addEventListener() {}, removeEventListener() {}, toDataURL: () => 'data:,' }; c.getContext = () => makeCtx(c); return c; }
const gc = makeCanvas();
const dinleyici = {};
global.addEventListener = (t, f) => { (dinleyici[t] = dinleyici[t] || []).push(f); };
global.removeEventListener = () => {};
global.Event = class { constructor(t) { this.type = t; } preventDefault() {} };
global.KeyboardEvent = class { constructor(t, o) { this.type = t; Object.assign(this, o || {}); } preventDefault() {} };
global.AudioContext = class { constructor() { this.state = 'suspended'; this.currentTime = 0; this.destination = {}; } resume() {} createOscillator() { return { type: '', frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {}, start() {}, stop() {}, set onended(f) {} }; } createGain() { return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} }; } createDynamicsCompressor() { return { threshold: { setValueAtTime() {} }, knee: { setValueAtTime() {} }, ratio: { setValueAtTime() {} }, attack: { setValueAtTime() {} }, release: { setValueAtTime() {} }, connect() {} }; } };
global.document = { getElementById: () => gc, createElement: () => makeCanvas(), fonts: { load() {}, check() { return true; }, ready: Promise.resolve(), forEach() {} }, styleSheets: [], addEventListener() {}, hidden: false };
global.Image = class { constructor() { this.width = 64; this.height = 64; this.complete = true; } set src(v) { this.__src = v; if (this.onload) this.onload(); } get src() { return this.__src; } };
global.window = global; global.navigator = { language: 'en', userAgent: 'node' };
global.fetch = () => Promise.reject(new Error('offline'));
const KOK = path.join(__dirname, '..');
eval(fs.readFileSync(path.join(KOK, 'assets/lang.js'), 'utf8'));
eval(fs.readFileSync(path.join(KOK, process.env.EMBER_SRC || 'main.js'), 'utf8'));
const E = global.__ember;

function kur(w, h) {
  global.innerWidth = w; global.innerHeight = h;
  for (const f of (dinleyici.resize || [])) f(new Event('resize'));
  E.step(1, 1 / 60);
  const u = E.peekUi();
  if (u.ekranW !== w) throw new Error('ARAC BOZUK: oyun ' + u.ekranW + ' sanıyor, istenen ' + w);
}
function ciz() { izle = true; log.length = 0; E.step(1, 1 / 60); izle = false; return log.slice(); }

const EKRAN = ['menu', 'charsel', 'shop', 'skills', 'ach', 'perks', 'settings', 'board', 'profile', 'lang', 'guide', 'skins'];
const DILLER = ['en', 'tr', 'es', 'de', 'zh', 'ru', 'pt', 'fr', 'ja', 'ko'];
const OLCU = [[1280, 720], [1024, 700], [900, 600], [800, 600]];

const dagilim = {};
const kucukler = [];
let toplam = 0;
for (const [w, h] of OLCU) {
  for (const dil of DILLER) {
    E.lang(dil);
    for (const ek of EKRAN) {
      E.goto(ek); kur(w, h);
      for (const x of ciz()) {
        toplam++;
        const k = Math.round(x.px);
        dagilim[k] = (dagilim[k] || 0) + 1;
        if (x.px < 10) kucukler.push({ dil, ek, olcu: w + 'x' + h, px: x.px, s: x.s.slice(0, 40) });
      }
    }
  }
}
console.log('toplam cizilen yazi: ' + toplam);
const siralı = Object.keys(dagilim).map(Number).sort((a, b) => a - b);
console.log('punto dagilimi: ' + siralı.map(k => k + 'px:' + dagilim[k]).join('  '));

check('ARAC: gercekten yazi cizildi (bos denetim degil)', toplam > 10000, toplam);
check('ARAC: birden fazla punto olculdu', siralı.length >= 5, siralı);
// wrapFit metni sigdirmak icin puntoyu 9 px TABANINA kadar kuculuyor. Tabana
// dayanmis bir yazi 'sigdi' demek degil, 'zor sigdi' demek — kucuk ekranda
// okunmuyor. OLCULDU: basarim ekraninda 52 yazi (es/de/pt/fr, 1280x720 dahil)
// bu tabandaydi; kart yuksekligi 68 -> 76 ve aciklama kutusu 23 -> 30 olunca 0.
check('hicbir ekranda 10 px altinda yazi cizilmiyor', kucukler.length === 0,
  kucukler.slice(0, 8));

console.log('');
console.log('==== PUNTO: ' + pass + ' PASS, ' + fail + ' FAIL ====');
process.exit(fail ? 1 : 0);