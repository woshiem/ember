// EMBER — SES
//
// Hicbir testte calistirilmayan tek buyuk yuzeydi. Aranan hata sinifi SESSIZ:
// ses cikmamasi oyunu durdurmuyor, kimse hata gormuyor, oyuncu sadece "sesi yok"
// diyor.
//
// EN ONEMLI DEGISMEZ — SES SAYACI BOSALMALI. beep() es zamanli ses sayisini
// (voices) 10 ile siniriyor ve sayaci `onended` ile dusuruyor; onended bazi
// durumlarda hic tetiklenmedigi icin bir de setTimeout yedegi var. Bu iki yol da
// koparsa sayac tavanda takilir ve oyun ONUNCU SESTEN SONRA KALICI OLARAK SUSAR.
// (Bu testi yazarken taklit osilator onended'i cope attigi icin tam bu tablo
//  goruldu: 1. kosu 10 ses, sonraki kosular 0. Once ARAC dogrulandi.)
//
//   node test/ses.js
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
// SAAT SIMULASYONA BAGLI: gercek saat kullanilirsa ses kisici (throttle) hemen
// her sesi engelliyor — simulasyon gercek zamandan cok daha hizli kosuyor.
let saat = 0;
global.performance = { now: () => saat };
const storage = {};
global.localStorage = { getItem: k => (k in storage ? storage[k] : null), setItem: (k, v) => { storage[k] = String(v); }, removeItem: k => { delete storage[k]; } };
function makeCtx(c) { return new Proxy({}, { get(t, p) { if (Object.prototype.hasOwnProperty.call(t, p)) return t[p]; if (p === 'measureText') return () => ({ width: 10 }); if (p === 'createRadialGradient' || p === 'createLinearGradient') return () => ({ addColorStop() {} }); if (p === 'canvas') return c; return () => {}; }, set(t, p, v) { t[p] = v; return true; } }); }
function makeCanvas() { const c = { width: 300, height: 150, style: {}, addEventListener() {}, removeEventListener() {}, toDataURL: () => 'data:,' }; c.getContext = () => makeCtx(c); return c; }
const gc = makeCanvas();
const dinleyici = {};
global.addEventListener = (t, f) => { (dinleyici[t] = dinleyici[t] || []).push(f); };
global.removeEventListener = () => {};
global.Event = class { constructor(t) { this.type = t; } preventDefault() {} };
global.KeyboardEvent = class { constructor(t, o) { this.type = t; Object.assign(this, o || {}); } preventDefault() {} };

// TAKLIT SES DONANIMI. onended GERCEKTEN cagrilir (stop() ile): gercek tarayicida
// da oyle. Cagrilmazsa oyunun ses sayaci bosalmaz ve test SAHTE bir hata bulur.
const ses = { adet: 0 };
global.AudioContext = class {
  constructor() { this.state = 'running'; this.currentTime = 0; this.destination = {}; }
  resume() { this.state = 'running'; }
  createOscillator() {
    ses.adet++;
    const o = { type: '', frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} },
      connect() {}, start() {}, stop() { if (o.__bitti) o.__bitti(); } };
    Object.defineProperty(o, 'onended', { set(f) { o.__bitti = f; }, get() { return o.__bitti; } });
    return o;
  }
  createGain() { return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} }; }
  createDynamicsCompressor() { return { threshold: { setValueAtTime() {} }, knee: { setValueAtTime() {} }, ratio: { setValueAtTime() {} }, attack: { setValueAtTime() {} }, release: { setValueAtTime() {} }, connect() {} }; }
};
global.document = { getElementById: () => gc, createElement: () => makeCanvas(), fonts: { load() {}, check() { return true; }, ready: Promise.resolve(), forEach() {} }, styleSheets: [], addEventListener() {}, hidden: false };
global.Image = class { constructor() { this.width = 64; this.height = 64; this.complete = true; } set src(v) { this.__src = v; if (this.onload) this.onload(); } get src() { return this.__src; } };
global.window = global; global.navigator = { language: 'en', userAgent: 'node' };
global.fetch = () => Promise.reject(new Error('offline'));
const KOK = path.join(__dirname, '..');
const KAYNAK = fs.readFileSync(path.join(KOK, process.env.EMBER_SRC || 'main.js'), 'utf8');
eval(fs.readFileSync(path.join(KOK, 'assets/lang.js'), 'utf8'));
eval(KAYNAK);
const E = global.__ember;

function tus(k) { for (const f of (dinleyici.keydown || [])) f({ key: k, preventDefault() {} }); }
function drenaj() {
  let st = E.state(), k = 0;
  while (st.state !== 'play' && st.state !== 'over' && k++ < 40) {
    if (st.state === 'upgrade') E.choose(0);
    else if (st.state === 'itemswap') E.cheat.skipSwap();
    else if (st.state === 'challenge') E.cheat.ui('chdecline');
    else if (st.state === 'shop') E.cheat.ui('shopclose');
    else { saat += 1000 / 60; E.cheat.invuln(9); E.step(1, 1 / 60); }
    st = E.state();
  }
}
function kosuOynat(kare) {
  for (let i = 0; i < kare; i++) {
    drenaj();
    if (E.state().state === 'over') break;
    saat += 1000 / 60;
    E.cheat.invuln(9);
    E.step(1, 1 / 60);
  }
}

// ------------------------------------------- 1) HER SFX UYESI TANIMLI MI
// SFX.foo() cagrisi tanimsizsa oyun O ANDA coker (ornegin boss olurken).
{
  const cagrilan = [...new Set((KAYNAK.match(/SFX\.[a-zA-Z]+/g) || []).map(x => x.slice(4)))].sort();
  // unlockAudio, SFX'ten ONCE tanimli: slice'i ona gore kesmek TERS donup bos
  // sonuc veriyordu ('hicbir SFX tanimli degil' gibi sahte bir tablo).
  const bas = KAYNAK.indexOf('const SFX = {');
  const govde = KAYNAK.slice(bas, KAYNAK.indexOf(String.fromCharCode(10) + '  };', bas));
  const tanimli = [...new Set((govde.match(/^\s{4}([a-zA-Z]+)\(\)/gm) || []).map(x => x.trim().replace('()', '')))].sort();
  check('ARAC: SFX govdesi okundu (bos denetim degil)', tanimli.length >= 15, tanimli.length);
  const eksik = cagrilan.filter(x => tanimli.indexOf(x) < 0);
  check('kaynaktaki her SFX cagrisinin karsiligi tanimli', eksik.length === 0,
    { cagrilan: cagrilan.length, tanimli: tanimli.length, eksik });
}

// ------------------------------------------- 2) KOSUDA SES URETILIYOR MU
// Ses ilk KULLANICI GIRDISINE kadar kapali (tarayici kurali: unlockAudio bir
// tusa/tiklamaya bagli). Girdi gonderilmezse olcum HER ZAMAN 0 okur.
let ilkKosu = 0;
{
  E.cheat.char('sword'); E.start();
  ses.adet = 0;
  kosuOynat(300);
  check('girdi gelmeden ses URETILMIYOR (tarayici kurali)', ses.adet === 0, ses.adet);
  tus('w');
  ses.adet = 0;
  kosuOynat(900);
  ilkKosu = ses.adet;
  check('kosuda ses uretiliyor', ilkKosu > 10, ilkKosu);
}

// ------------------------------------------- 3) SES SAYACI BOSALIYOR MU
// ASIL DEGISMEZ: voices tavani 10. Sayac bosalmazsa oyun onuncu sesten sonra
// KALICI olarak susar — ve bu hicbir hata uretmez.
{
  const kosular = [];
  for (let n = 0; n < 3; n++) {
    E.cheat.char('sword'); E.start();
    tus('w');
    ses.adet = 0;
    kosuOynat(900);
    kosular.push(ses.adet);
  }
  check('ARAC: art arda kosular gercekten oynandi', kosular.length === 3, kosular);
  check('ses ard arda kosularda kesilmiyor (voices sayaci bosaliyor)',
    kosular.every(x => x > 10), { ilkKosu, kosular });
  const enAz = Math.min(...kosular), enCok = Math.max(...kosular);
  check('kosular arasi ses miktari benzer (tavanda takilma yok)', enAz > enCok * 0.4,
    { enAz, enCok, kosular });
}

// ------------------------------------------- 4) SUSTURMA
{
  E.cheat.char('sword'); E.start();
  tus('w');
  tus('m');                                  // sustur
  ses.adet = 0;
  kosuOynat(900);
  const susuk = ses.adet;
  tus('m');                                  // geri ac
  ses.adet = 0;
  kosuOynat(900);
  const acik = ses.adet;
  check('M ile susturunca ses URETILMIYOR', susuk === 0, susuk);
  check('M ile tekrar acilinca ses GERI GELIYOR', acik > 10, { susuk, acik });
}

// ------------------------------------------- 5) SAYAC KAYNAKTA KORUNUYOR MU
// Iki yol da (onended + setTimeout yedegi) yerinde olmali; biri silinirse
// belirli durumlarda ses kalici olarak susar.
{
  const i = KAYNAK.indexOf('function beep(');
  const govde = KAYNAK.slice(i, KAYNAK.indexOf(String.fromCharCode(10) + '  }', i));
  check('ses sayaci onended ile dusuruluyor', /o\.onended = dus;/.test(govde), null);
  check('ses sayaci icin setTimeout YEDEGI var', /setTimeout\(dus,/.test(govde), null);
  check('ses sayaci tavani tanimli', /voices >= VOICE_CAP/.test(KAYNAK), null);
}

console.log('\n==== SES: ' + pass + ' PASS, ' + fail + ' FAIL ====');
process.exit(fail ? 1 : 0);
