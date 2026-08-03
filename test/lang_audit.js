// EMBER dil denetimi — her ekranı gezip fillText'e giden HAM metinleri toplar,
// sonra "aktif dilde bu metin gerçekten değişiyor mu?" diye bakar.
// Kullanıcı şikâyeti buydu: "türkçe seçmeme rağmen dil uyumu SIFIR".
// Çıktı: çevrilmeden ekrana basılan her metin (koşu içi + tüm menüler).
const fs = require('fs');

global.devicePixelRatio = 1;
global.innerWidth = 1280;
global.innerHeight = 720;
global.requestAnimationFrame = () => 0;
if (typeof performance === 'undefined') global.performance = { now: () => Date.now() };

const storage = {};
global.localStorage = {
  getItem: k => (k in storage ? storage[k] : null),
  setItem: (k, v) => { storage[k] = String(v); },
  removeItem: k => { delete storage[k]; }
};

let CTX = null;
function makeCtx(canvas) {
  const t = {};
  return new Proxy(t, {
    get(tg, p) {
      if (p === 'measureText') return () => ({ width: 10 });
      if (p === 'createRadialGradient' || p === 'createLinearGradient') return () => ({ addColorStop() {} });
      if (p === 'canvas') return canvas;
      if (p in tg) return tg[p];
      return () => {};
    },
    set(tg, p, v) { tg[p] = v; return true; }
  });
}
function makeCanvas(main) {
  const c = { width: 300, height: 150, style: {}, addEventListener() {}, toDataURL: () => 'data:,' };
  c.getContext = () => { const x = makeCtx(c); if (main && !CTX) CTX = x; return x; };
  return c;
}
const gameCanvas = makeCanvas(true);

const winListeners = {};
global.addEventListener = (type, fn) => { (winListeners[type] = winListeners[type] || []).push(fn); };
global.removeEventListener = () => {};
global.dispatchEvent = ev => { (winListeners[ev.type] || []).forEach(f => f(ev)); return true; };
global.Event = class { constructor(type) { this.type = type; } preventDefault() {} };
global.KeyboardEvent = class { constructor(type, o = {}) { this.type = type; Object.assign(this, o); } preventDefault() {} };
global.AudioContext = class {
  constructor() { this.state = 'running'; this.currentTime = 0; this.destination = {}; }
  resume() {}
  createOscillator() { return { type: '', frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {}, start() {}, stop() {} }; }
  createGain() { return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} }; }
};
global.document = { getElementById: () => gameCanvas, createElement: () => makeCanvas(false) };
global.window = globalThis;
global.Image = class { constructor() { setTimeout(() => this.onerror && this.onerror(), 0); } };
global.fetch = () => Promise.reject(new Error('offline'));

eval(fs.readFileSync(__dirname + '/../assets/lang.js', 'utf8'));
eval(fs.readFileSync(__dirname + '/../main.js', 'utf8'));

const E = window.__ember;
const LANG = process.argv[2] || 'tr';
E.lang(LANG);

// fillText sarmalayıcısını bir kez daha sar: main.js'in tr()'sine giden HAM metni yakala
const seen = new Set();
const wrappedFill = CTX.fillText, wrappedStroke = CTX.strokeText;
CTX.fillText = function (t, x, y, mw) { if (typeof t === 'string') seen.add(t); return wrappedFill.call(this, t, x, y, mw); };
CTX.strokeText = function (t, x, y, mw) { if (typeof t === 'string') seen.add(t); return wrappedStroke.call(this, t, x, y, mw); };

// ---- her ekranı gez
// DIKKAT: ekran gecisi 'nav' aksiyonuyla yapilir. Duz ui('guide') hicbir sey yapmaz
// ve denetim sessizce SADECE menuyu gezer (bu tuzaga bir kere dusuldu).
const screens = ['charsel', 'skins', 'upgrades', 'board', 'settings', 'achievements', 'guide', 'abilities', 'profile'];
E.cheat.ui('menu'); E.step(3, 1 / 60);
for (const s of screens) {
  E.cheat.ui('nav', s);
  E.step(3, 1 / 60);
  if (E.state().state !== s) { console.log('EKRAN ACILMADI:', s, '->', E.state().state); process.exitCode = 1; }
  E.step(6, 1 / 60);
}
E.cheat.ui('menu'); E.step(3, 1 / 60);

// ---- gerçek bir koşu: kart ekranı, item, tüccar, meydan okuma, boss, ölüm
E.start('ember');
E.cheat.godhp();
for (let i = 0; i < 40; i++) { E.step(6, 1 / 60); if (E.state().state === 'upgrade') E.choose(0); E.cheat.godhp(); }
E.cheat.time(88); E.step(60, 1 / 60);
try { E.cheat.challengeAccept(); } catch (e) {}
E.cheat.bossNow();
for (let i = 0; i < 200; i++) { E.step(4, 1 / 60); if (E.state().state === 'upgrade') E.choose(0); E.cheat.godhp(); }
// DIKKAT: 'shop' bir uiAction DEGIL — ui('shop') sessizce hicbir sey yapiyordu
// ve magaza ekrani denetimden tamamen kaciyordu.
try { E.cheat.setgoldRun(400); E.cheat.shop(); } catch (e) {}
for (let i = 0; i < 20; i++) E.step(2, 1 / 60);
try { E.cheat.ui('shopclose'); } catch (e) {}
for (let i = 0; i < 60; i++) { E.step(4, 1 / 60); if (E.state().state === 'upgrade') E.choose(0); E.cheat.godhp(); }
E.cheat.time(605);
for (let i = 0; i < 120; i++) { E.step(6, 1 / 60); if (E.state().state === 'upgrade') E.choose(0); E.cheat.godhp(); }
// Toast/banner yollari: isimler eskiden cevrilmeden onekle birlestiriliyordu
// ("Achievement: First Spark" gibi). Hepsini tetikleyip fillText'e dusur.
const dene = fn => { try { fn(); } catch (e) {} for (let i = 0; i < 40; i++) E.step(2, 1 / 60); };
dene(() => E.cheat.item('venom'));
dene(() => E.cheat.item('venom'));
dene(() => E.cheat.spawn('elite'));
dene(() => E.cheat.statue());
dene(() => { E.cheat.bossNow(); for (let i = 0; i < 300 && !E.state().boss; i++) { E.cheat.godhp(); E.step(2, 1 / 60); } E.cheat.killAllBosses(); });
dene(() => { E.cheat.time(605); });
dene(() => { E.cheat.time(785); });
dene(() => { E.cheat.time(965); });
dene(() => { E.cheat.time(1145); });
dene(() => E.cheat.banish(0));

try { E.cheat.die(); } catch (e) {}
for (let i = 0; i < 60; i++) E.step(4, 1 / 60);

// ---- hangi metinler çevrilmedi?
const table = window.EMBER_L[LANG] || {};
const ci = {};
for (const k in table) ci[k.toLowerCase()] = table[k];
const words = window.EMBER_WORDS[LANG] || [];

// main.js'teki tr() ile AYNI mantik. `hit`: bir kural eslesti mi? (Bazi dillerde
// ceviri kaynakla ayni olabilir - 'COMBO' -> 'COMBO'. Eslesme varsa metin
// "unutulmus" degildir.)
function translate(v) {
  if (table[v] !== undefined) return { out: table[v], hit: true };
  const c = ci[v.toLowerCase()];
  if (c !== undefined) return { out: c, hit: true };
  let out = v, hit = false;
  if (v.split(' ').length <= 6 || /\d/.test(v)) {
    for (const w of words) if (out.indexOf(w[0]) >= 0) { out = out.split(w[0]).join(w[1]); hit = true; }
  }
  return { out, hit };
}

// Bazı çizim yolları metni fillText'e vermeden ÖNCE tr()'den geçiriyor (kart
// açıklamaları, günlük görev satırları). Onlar zaten çevrilmiş geldiği için
// "değişmedi" görünür — tablo DEĞERLERİNDE geçen her metni çevrilmiş sayıyoruz.
const KEEP = new Set((window.EMBER_KEEP_EN || []).map(x => x.toLowerCase()));
const values = new Set(Object.keys(table).map(k => table[k]));
const isTranslated = v => {
  if (values.has(v)) return true;
  for (const val of values) if (val.length > 6 && v.indexOf(val) >= 0) return true;   // '... 1/2' gibi ekli hâller
  // SAYI + ÇEVRİLMİŞ BİRİM: '0 min', '2sa 15dk' gibi diziler birimi zaten tablodan
  // alıyor. İspanyolcada 'min' → 'min' olduğu için dize İngilizce hâliyle AYNI
  // kalıyor ve yanlışlıkla "çevrilmemiş" sayılıyordu.
  const cip = v.replace(/[\d\s]/g, '');
  if (cip && values.has(cip)) return true;
  return false;
};

const bad = [];
for (const v of seen) {
  if (!/[A-Za-z]{3}/.test(v)) continue;              // saf sayı/simge — çeviri gerekmez
  if (/^\d+ fps$/.test(v)) continue;
  if (/^EMBER v[\d.]+$/.test(v)) continue;            // marka adı + sürüm — çevrilmez
  if (window.EMBER_LANGS.some(l => l.name === v)) continue;   // dil adları kendi dillerinde kalır
  // Özel isimler bilerek İngilizce. Boss barı gibi ek alan hâlleri de sayılır
  // ('AMETHYST GOLEM  1/2').
  if (KEEP.has(v.toLowerCase())) continue;
  if ([...KEEP].some(k => v.toLowerCase().startsWith(k))) continue;
  const r = translate(v);
  if (r.hit || r.out !== v) continue;
  if (isTranslated(v)) continue;
  bad.push(v);
}
bad.sort();
console.log('[' + LANG + '] toplam cizilen metin :', seen.size);
console.log('[' + LANG + '] CEVRILMEYEN          :', bad.length);
for (const b of bad) console.log('  ' + JSON.stringify(b));
if (bad.length) process.exitCode = 1;
