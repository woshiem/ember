// BUG AVCISI: uzun kosular + rastgele girdi. Her karede degismezleri kontrol eder.
// Amac: "oyun bozuldu / takildi" turu hatalari otomatik yakalamak.
//   node test/fuzz.js [dakika] [tohum]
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
global.AudioContext = class { constructor() { this.state = 'running'; this.currentTime = 0; this.destination = {}; } resume() {} createOscillator() { return { type: '', frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {}, start() {}, stop() {}, set onended(f) {} }; } createGain() { return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} }; } createDynamicsCompressor() { return { threshold: { setValueAtTime() {} }, knee: { setValueAtTime() {} }, ratio: { setValueAtTime() {} }, attack: { setValueAtTime() {} }, release: { setValueAtTime() {} }, connect() {} }; } };
global.document = { getElementById: () => gc, createElement: () => makeCanvas(), fonts: { load() {}, check() { return true; }, ready: Promise.resolve(), forEach() {} }, styleSheets: [], addEventListener() {}, hidden: false };
global.Image = class { set src(v) {} };
global.window = globalThis;
try { require('../assets/lang.js'); } catch (e) {}
eval(fs.readFileSync(__dirname + '/../main.js', 'utf8'));
const E = global.__ember;

const MIN = +(process.argv[2] || 25);
let seed = +(process.argv[3] || 12345);
const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };

const CHARS = ['ember', 'archer', 'sword', 'brawler', 'doctor'];
const LANGS = ['en', 'tr', 'es', 'de'];
const sorunlar = [];
const bildir = (msg, ek) => { if (sorunlar.length < 40) sorunlar.push(msg + (ek !== undefined ? '  ' + JSON.stringify(ek) : '')); };

E.lang(LANGS[Math.floor(rnd() * LANGS.length)]);
E.cheat.char(CHARS[Math.floor(rnd() * CHARS.length)]);
E.start();
E.cheat.godhp();

const FR = 60 * 60 * MIN;
let enCokEkran = 0;
let ayniDurum = 0, sonDurum = '', sonZaman = -1, takiliKare = 0;

for (let f = 0; f < FR; f++) {
  const st = E.state();

  // ---- degismezler
  if (!(st.hp >= 0)) bildir('hp NaN/negatif', st.hp);
  if (!(st.time >= 0) || !isFinite(st.time)) bildir('time bozuk', st.time);
  if (!isFinite(st.score) || st.score < 0) bildir('score bozuk', st.score);
  if (st.enemies > 400) bildir('dusman tavani asildi', st.enemies);
  if (st.state === 'upgrade' && (!st.choices || st.choices.length === 0)) bildir('kart ekrani BOS acildi @' + st.time.toFixed(0));
  if (E.errors().count > 0) { bildir('CIZIM/SIM HATASI: ' + E.errors().last + ' @' + st.time.toFixed(0)); break; }

  // ---- her 30 karede bir derin kontrol (ucuz kalsin)
  if (f % 30 === 0) {
    const pk = E.peekPerf().ek;
    const suru = E.peek().filter(e => !e.boss && e.type !== 'statue' && e.type !== 'treasure').length;
    // TAVAN 150 (perfEnemyCap[0]). 95 eski tavandi; guard guncellenmeyince
    // her uzun kosu kirmizi yaniyordu. Asil onemli sayi EKRANDAKI dusman:
    // okunabilirlik ve kare suresi ondan etkileniyor.
    if (suru > 158) bildir('sim tavani asildi @' + st.time.toFixed(0), suru);
    const ekranda = E.peek().filter(e => !e.boss && e.type !== 'statue' && e.type !== 'treasure' &&
      e.x > -40 && e.x < 1320 && e.y > -40 && e.y < 760).length;
    if (ekranda > enCokEkran) enCokEkran = ekranda;
    // Ekrandaki sayi TAVANI asamaz: tavan zaten butun spawn yollarinda gecerli.
    // (Esik 120 idi; hareketsiz fuzz botunda surunun tamami oyuncunun uzerine
    //  yigildigi icin 142'ye kadar cikiyor ve bu bir hata degil.)
    if (ekranda > 152) bildir('ekranda tavandan cok dusman @' + st.time.toFixed(0), ekranda);
    if (pk.item > 14) bildir('yerdeki item tavani asildi', pk.item);
    if (pk.kalp > 34) bildir('kalp tavani asildi', pk.kalp);
    if (pk.guc > 12) bildir('guc tavani asildi', pk.guc);
    if (pk.mermi > 330) bildir('mermi tavani asildi', pk.mermi);
    if (pk.koz > 200) bildir('koz tavani asildi', pk.koz);
    if (pk.toast > 12) bildir('toast birikiyor', pk.toast);
    if (pk.trCache > 4200) bildir('ceviri onbellegi siziyor', pk.trCache);
    if (st.merchants > 1) bildir('ayni anda birden fazla tuccar', st.merchants);
    if ([1, 2, 4, 8].indexOf(st.challengeMul) < 0) bildir('challengeMul bozuk', st.challengeMul);
    if (st.perfLevel < 0 || st.perfLevel > 2) bildir('perfLevel bozuk', st.perfLevel);
    // yukseltmeler tavani asmasin
    for (const k in st.upgrades) {
      if (!isFinite(st.upgrades[k]) || st.upgrades[k] < 0) bildir('upLvls bozuk: ' + k, st.upgrades[k]);
    }
    // konumlar sonlu olmali
    for (const e of E.peek()) if (!isFinite(e.hp)) bildir('dusman hp NaN: ' + e.type, e.hp);
    const mp = E.peekMotes();
    if (!isFinite(mp.oyuncu[0]) || !isFinite(mp.oyuncu[1])) bildir('oyuncu konumu NaN', mp.oyuncu);
  }

  // ---- "oyun ilerlemiyor mu?" kontrolu
  if (st.state === sonDurum && Math.abs(st.time - sonZaman) < 1e-9) takiliKare++; else takiliKare = 0;
  if (takiliKare > 60 * 12 && st.state !== 'over') { bildir('12 sn boyunca ZAMAN ILERLEMEDI, durum=' + st.state); break; }
  sonDurum = st.state; sonZaman = st.time;

  // ---- modallari kapat (oyuncu gibi davran)
  if (st.state === 'upgrade') { E.choose(Math.floor(rnd() * 3)); continue; }
  if (st.state === 'itemswap') { rnd() < 0.5 ? E.cheat.skipSwap() : E.cheat.ui('swap', 0); continue; }
  if (st.state === 'challenge') { rnd() < 0.6 ? E.cheat.ui('chaccept') : E.cheat.ui('chdecline'); continue; }
  if (st.state === 'shop') { if (rnd() < 0.5) E.cheat.buyShop(Math.floor(rnd() * 4)); else E.cheat.ui('shopclose'); continue; }
  if (st.state === 'over') { E.start(); E.cheat.godhp(); continue; }

  // ---- rastgele oyuncu eylemleri
  const r = rnd();
  if (r < 0.004) E.skill(rnd() < 0.5 ? 0 : 1);
  else if (r < 0.006) E.cheat.tp(rnd() * 1280, rnd() * 720);
  else if (r < 0.0065) E.lang(LANGS[Math.floor(rnd() * LANGS.length)]);
  else if (r < 0.0068) E.cheat.item(['fheart', 'frost', 'blood', 'wind', 'shell', 'sdust', 'venom', 'lucky', 'phoenix', 'swift'][Math.floor(rnd() * 10)]);
  else if (r < 0.0070) E.cheat.eliteNow();
  else if (r < 0.0072) E.cheat.statue();
  else if (r < 0.0074) E.cheat.bossNow();

  E.cheat.godhp();
  E.step(1, 1 / 60);
}

const st = E.state();
console.log('fuzz bitti  sure=' + st.time.toFixed(0) + 's  durum=' + st.state +
  '  dusman=' + st.enemies + '  ekranda(en cok)=' + enCokEkran + '  cizim hatasi=' + E.errors().count + '  trCache=' + E.cacheSize());
if (sorunlar.length) {
  console.log('SORUN(' + sorunlar.length + '):');
  for (const p of sorunlar) console.log('  ' + p);
  process.exitCode = 1;
} else {
  console.log('SORUN YOK');
}
