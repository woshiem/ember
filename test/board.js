// EMBER — SIRALAMA / PROFIL SATIRLARI: DUSMANCA AMA YASAL VERI
//
// Bu ekranlar BOS listeyle her zaman temiz gorunuyor. Cevrimdisi bir testte
// sunucudan satir gelmez, taze bir kayitta yerel sıralama da bostur — yani
// satirlar bugune dek yalnizca kisa ASCII adlarla ('Oyuncu1') cizilmisti.
// Asil yerlesim baskisi verinin kendisinden geliyor:
//   · sunucu ada 32 karaktere kadar izin veriyor (yerel sinir 16)
//   · yerel kayit 'ad · karakter' birlestiriyor
//   · CJK harfleri Latin harfin iki kati genis
//   · skor 7 haneli, sure 59:59, seviye 99 olabiliyor
//   · sutun basliklari CEVRILIYOR (Almanca baslik Ingilizcenin iki kati)
//
// OLCULEN HATA: 16 harflik Japonca bir ad yerel siralamada skor sutununun
// 35.9 px ICINE giriyordu — dort cozunurlukte de, 10 satirin 10'unda.
//
//   node test/board.js
const fs = require('fs');
const path = require('path');

let pass = 0, fail = 0;
function check(ad, kosul, detay) {
  if (kosul) { pass++; console.log('PASS  ' + ad); }
  else { fail++; console.log('FAIL  ' + ad + (detay !== undefined ? '  -> ' + JSON.stringify(detay) : '')); }
}

{ let t = 20260818; Math.random = () => { t = (t * 1103515245 + 12345) & 0x7fffffff; return t / 0x7fffffff; }; }
global.devicePixelRatio = 1; global.innerWidth = 1280; global.innerHeight = 720;
global.requestAnimationFrame = () => 0;
let saat = 0;
global.performance = { now: () => saat };
const storage = {};
global.localStorage = { getItem: k => (k in storage ? storage[k] : null), setItem: (k, v) => { storage[k] = String(v); }, removeItem: k => { delete storage[k]; } };

// Genislik modeli: CJK/Hangul/Kana tam em, Latin ~0.52 em. Gercek tarayicidaki
// measureText'e yaklasim; kesin olcum canli sayfada ayrica yapiliyor.
function genislik(s, font) {
  const px = +(String(font).match(/(\d+(?:\.\d+)?)px/) || [0, 13])[1];
  let w = 0;
  for (const ch of String(s)) {
    const c = ch.codePointAt(0);
    const genisMi = c >= 0x1100 && (c <= 0x115f || (c >= 0x2e80 && c <= 0xa4cf) ||
      (c >= 0xac00 && c <= 0xd7a3) || (c >= 0xf900 && c <= 0xfaff) ||
      (c >= 0xfe30 && c <= 0xfe6f) || (c >= 0xff00 && c <= 0xff60));
    w += genisMi ? px : px * 0.52;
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
      // hamMetin de yakalanir: oyuncu adlari BU yoldan ciziliyor ve sadece
      // fillText dinlenirse satirlar analizde HIC gorunmez (bir kez oldu).
      if (p === 'fillText' || p === 'strokeText' || p === 'hamMetin') return function (s, x, y) {
        if (!izle) return;
        const w = genislik(s, tg.font);
        const x0 = tg.textAlign === 'center' ? x - w / 2 : tg.textAlign === 'right' ? x - w : x;
        log.push({ s: String(s), x0, x1: x0 + w, y, ham: p === 'hamMetin' });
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

function kur(w, h) { global.innerWidth = w; global.innerHeight = h; try { window.dispatchEvent(new Event('resize')); } catch (e) {} saat += 16.7; E.step(1, 1 / 60); }
function ciz() { izle = true; log.length = 0; saat += 16.7; E.step(1, 1 / 60); izle = false; return log.slice(); }
// Ayni satirda yatay olarak ust uste binen yazi ciftleri
function cakisma(kutular) {
  const kotu = [];
  for (let i = 0; i < kutular.length; i++) {
    for (let j = i + 1; j < kutular.length; j++) {
      const a = kutular[i], b = kutular[j];
      if (Math.abs(a.y - b.y) > 9) continue;
      const ort = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0);
      if (ort > 1.5) kotu.push({ a: a.s.slice(0, 16), b: b.s.slice(0, 16), ust: +ort.toFixed(1) });
    }
  }
  return kotu;
}

const ADLAR = {
  'kisa': 'Alex',
  'ascii-16': 'WWWWWWWWWWWWWWWW',
  'ascii-32': 'WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW',
  'cjk-16': '日本語日本語日本語日本語日本語日',
  'kore-16': '한국어한국어한국어한국어한국어한',
  // SUNUCU SINIRI 32 KARAKTER (yerel sinir 16). Yani bir ARKADAS ya da kuresel
  // siralamadaki bir oyuncu 32 CJK harfi tasiyabiliyor: 16 harflik ornek bu
  // sutunlara sigdigi icin ilk olcumde 'sorun yok' gorunuyordu.
  'cjk-32': '日本語日本語日本語日本語日本語日日本語日本語日本語日本語日本語日',
  'kore-32': '한국어한국어한국어한국어한국어한한국어한국어한국어한국어한국어한',
  'yerel-birlesik': 'WWWWWWWWWWWWWWWW · Blademaster',
  'yerel-cjk': '日本語日本語日本語日本語日本語日 · Blademaster'
};
const DILLER = ['en', 'tr', 'es', 'de', 'zh', 'ru', 'pt', 'fr', 'ja', 'ko'];
const OLCU = [[1280, 720], [1920, 1080], [1024, 700], [900, 600], [800, 600]];

// ARAC DOGRULAMASI: satirlar gercekten ciziliyor mu? Bos liste her zaman temiz
// gorunur; onu 'gecti' saymak bu dosyanin varlik sebebini yok eder.
E.cheat.fakeRows('local', 10, ADLAR['kisa'], 9999999, 3599, 99);
E.goto('board'); E.cheat.ui('btab', 'local'); kur(1280, 720);
const arac = ciz();
check('ARAC: yerel siralama satirlari ciziliyor', arac.filter(x => x.s === 'Alex').length >= 9,
  arac.filter(x => x.s === 'Alex').length);
E.cheat.fakeRows('friends', 10, ADLAR['kisa'], 9999999, 3599, 99);
E.cheat.ui('btab', 'friends'); kur(1280, 720);
check('ARAC: arkadas satirlari ciziliyor', ciz().filter(x => x.s === 'Alex').length >= 9);
E.cheat.fakeRows('global', 10, ADLAR['kisa'], 9999999, 3599, 99);
E.cheat.ui('btab', 'global'); kur(1280, 720);
check('ARAC: kuresel siralama satirlari ciziliyor', ciz().filter(x => x.s === 'Alex').length >= 9);

// ---- her mod x her ad x her dil x her cozunurluk
for (const mod of ['local', 'friends', 'global']) {
  // Yerel kayit adi meta.name (16) + ' · ' + karakter adi; 32'lik ornekler
  // yalnizca sunucudan gelen listeler icin gecerli.
  const adlar = Object.keys(ADLAR).filter(a =>
    mod === 'local' ? a.indexOf('32') < 0 : a.indexOf('yerel') !== 0);
  for (const ak of adlar) {
    const kotu = [];
    let satirGorulen = 0;
    for (const dil of DILLER) {
      for (const [w, h] of OLCU) {
        E.cheat.fakeRows(mod, 10, ADLAR[ak], 9999999, 3599, 99);
        E.lang(dil); E.goto('board'); E.cheat.ui('btab', mod);
        kur(w, h);
        const k = ciz();
        // Kirpilmis ad artik tam esitlikle bulunmaz: ilk uc harfle ara.
        const bas = Array.from(ADLAR[ak]).slice(0, 3).join('');
        satirGorulen += k.filter(x => x.ham && x.s.indexOf(bas) === 0).length;
        for (const c of cakisma(k)) kotu.push(Object.assign({ dil, olcu: w + 'x' + h }, c));
      }
    }
    check(mod + ' / ' + ak + ': 10 dil x 4 cozunurlukte cakisma yok', kotu.length === 0, kotu.slice(0, 3));
    check(mod + ' / ' + ak + ': satirlar gercekten cizildi (bos denetim degil)', satirGorulen >= 40 * 9, satirGorulen);
  }
}

// ---- profil ekrani: dolu arkadas listesi + uzun adlar
// 32'likler BURADA da denenmeli: profil satirinda adlar YAN YANA diziliyor ve
// hicbiri sigmazsa kod 'en az bir ad gorunsun' diye tek adi zorluyor. O ad
// kutudan tasip '+N — Siralamayi gor' etiketinin ustune biniyordu (canli
// tarayicida 800x600'de alti dilde 23-59 px olculdu).
for (const ak of ['ascii-16', 'cjk-16', 'kore-16', 'ascii-32', 'cjk-32', 'kore-32']) {
  const kotu = [];
  let cizim = 0;
  for (const dil of DILLER) {
    for (const [w, h] of OLCU) {
      E.cheat.fakeRows('friends', 10, ADLAR[ak], 9999999, 3599, 99);
      E.lang(dil); E.goto('profile'); kur(w, h);
      const k = ciz();
      cizim += k.length;
      for (const c of cakisma(k)) kotu.push(Object.assign({ dil, olcu: w + 'x' + h }, c));
    }
  }
  check('profil / ' + ak + ': 10 dil x 4 cozunurlukte cakisma yok', kotu.length === 0, kotu.slice(0, 3));
  check('profil / ' + ak + ': ekran gercekten cizildi', cizim >= 40 * 10, cizim);
}

// ---- kirpma davranisi: kirpilan ad UC NOKTA ile bitmeli ve sinira uymali
{
  E.cheat.fakeRows('local', 10, ADLAR['yerel-cjk'], 9999999, 3599, 99);
  E.lang('ja'); E.goto('board'); E.cheat.ui('btab', 'local'); kur(900, 600);
  const k = ciz();
  const ad = k.filter(x => x.ham && x.s.indexOf('日本語') === 0);
  check('uzun ad kirpiliyor (uc nokta ile bitiyor)', ad.length >= 9 && ad.every(x => /…$/.test(x.s)),
    ad.slice(0, 1).map(x => x.s));
  check('kirpilan ad orijinalden kisa', ad.length > 0 && ad[0].s.length < ADLAR['yerel-cjk'].length,
    ad[0] && ad[0].s);
  // Sigan ad KIRPILMAMALI: kirpici her seye uc nokta koymamali.
  E.cheat.fakeRows('local', 10, 'Alex', 9999999, 3599, 99);
  kur(900, 600);
  const k2 = ciz().filter(x => x.ham && x.s.indexOf('Alex') === 0);
  check('sigan ad kirpilmiyor', k2.length >= 9 && k2.every(x => x.s === 'Alex'), k2.slice(0, 1).map(x => x.s));
}

// ---- KIRPMA NOKTASI: mumkun oldugu kadar cok harf kalmali.
// Sinir HAM metinle olculmezse (ornegin tr()'den gecmis bir metinle) kesme
// noktasi kayar: ad ya sutuna TASAR ya da gereksiz yere KISALIR. Ikisi de
// cakisma testine takilmayabilir, cunku fazla kirpma cakisma uretmez.
// Butce ekrandan okunur: ayni satirdaki skor sutununun baslangici.
{
  const olculer = [];
  // Son satir KASITLI: 'Gold Hunter...' Japoncada 'ゴールド Hunter ゴールド'
  // oluyor — harf sayisi ayni ama CJK glifleri IKI KAT genis. Sinir ham metinle
  // degil de ceviriyle olculurse ad %46 daha genis sanilir ve gereginden cok
  // kirpilir. Bu satir olmadan o hata SESSIZ kalir (mutasyonla dogrulandi).
  const VAKA = [
    ['local', ADLAR['yerel-cjk'], [[1280, 720], [900, 600]], 'ja'],
    ['friends', ADLAR['cjk-32'], [[1280, 720], [900, 600]], 'ja'],
    ['global', ADLAR['kore-32'], [[1280, 720], [900, 600]], 'ja'],
    ['global', 'Gold Hunter Gold Hunter Gold Hunt', [[800, 600]], 'ja']
  ];
  for (const [mod, ad, olcuListe, dil] of VAKA) {
    for (const [w, h] of olcuListe) {
      E.cheat.fakeRows(mod, 10, ad, 9999999, 3599, 99);
      E.lang(dil); E.goto('board'); E.cheat.ui('btab', mod);
      kur(w, h);
      const k = ciz();
      const bas = Array.from(ad).slice(0, 3).join('');
      const adlar = k.filter(x => x.ham && x.s.indexOf(bas) === 0);
      if (!adlar.length) { olculer.push({ mod, olcu: w + 'x' + h, hata: 'ad cizilmedi' }); continue; }
      const a = adlar[0];
      const skor = k.filter(x => x.s === '9999999' && Math.abs(x.y - a.y) < 4)[0];
      if (!skor) { olculer.push({ mod, olcu: w + 'x' + h, hata: 'skor sutunu bulunamadi' }); continue; }
      const butce = skor.x0 - a.x0;
      const cizilen = a.x1 - a.x0;
      // Bir harf daha eklenince butce ASILMALI (yoksa gereksiz kisaltilmis).
      const harf = Array.from(a.s.replace(/…$/, ''));
      const fazla = harf.concat(Array.from(ad)[harf.length] || '').join('') + '…';
      const fazlaW = genislik(fazla, '600 14px system-ui');
      // OLUK: kirpma bilerek 12 px bosluk birakiyor — yazinin komsu sutuna
      // yapismasi kotu gorunur. Yani 'bir harf daha sigardi' derken bu olugu da
      // hesaba katmak gerekir; yoksa dogru davranisi hata sayariz.
      const OLUK = 12;
      olculer.push({ mod, olcu: w + 'x' + h, butce: +butce.toFixed(1), cizilen: +cizilen.toFixed(1),
        tasti: cizilen > butce, azKaldi: fazlaW <= butce - OLUK - 2 });
    }
  }
  check('kirpilan ad sutun butcesini asmiyor', olculer.every(o => !o.hata && !o.tasti), olculer.filter(o => o.hata || o.tasti));
  check('kirpilan ad gereksiz yere kisaltilmiyor', olculer.every(o => !o.hata && !o.azKaldi), olculer.filter(o => o.hata || o.azKaldi));
}

console.log('\n==== SIRALAMA/PROFIL BASKISI: ' + pass + ' PASS, ' + fail + ' FAIL ====');
process.exit(fail ? 1 : 0);
