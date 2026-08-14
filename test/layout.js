// EMBER — YERLESIM DENETIMI (metin metnin ustune binmesin)
//
// Mevcut testler metnin PANEL ya da EKRAN disina tasip tasmadigina bakiyor.
// Yakalayamadiklari sinif: iki yazi ekranin ICINDE ama BIRBIRININ ustunde.
// Ceviriler Ingilizceden %30-50 uzun oldugu icin bu tam olarak Rusca/Almanca/
// Portekizcede oluyor: sol baslik saga uzaniyor ve sagdaki ipucuyla cakisiyor.
//
// Yontem: ctx.fillText sarilir, her yazinin GERCEK kutusu (measureText + font +
// textAlign + textBaseline) kaydedilir; ayni ekranda kutular kesisiyorsa rapor edilir.
//   node test/layout.js
const fs = require('fs');
const path = require('path');

// TEKRARLANABILIRLIK: canli HUD sahnesi boss/dusman konumlarini rastgele
// seciyordu ve test ~10 kosuda bir farkli sonuc veriyordu. Yayin kapisi olan
// bir testin kararsiz olmasi kabul edilemez; Math.random tohumlaniyor.
{
  let tohum = Number(process.argv[2]) || 20260806;   // node test/layout.js <tohum>
  Math.random = () => { tohum = (tohum * 1103515245 + 12345) & 0x7fffffff; return tohum / 0x7fffffff; };
}
global.devicePixelRatio = 1; global.innerWidth = 1280; global.innerHeight = 720;
global.requestAnimationFrame = () => 0;
if (typeof performance === 'undefined') global.performance = { now: () => Date.now() };
const storage = {};
global.localStorage = { getItem: k => (k in storage ? storage[k] : null), setItem: (k, v) => { storage[k] = String(v); }, removeItem: k => { delete storage[k]; } };

// measureText: harness ile AYNI gercekci tahmin (CJK tam genislik, BUYUK harf 0.62em, kucuk 0.50em)
function olcu(font, s) {
  const punto = (/(\d+(?:\.\d+)?)px/.exec(String(font || '13px')) || [0, 13])[1];
  let w = 0;
  for (const ch of String(s)) {
    const c = ch.codePointAt(0);
    if (ch === ' ') w += 0.28;
    else if ((c >= 0x1100 && c <= 0x11ff) || (c >= 0x2e80 && c <= 0xa4cf) ||
             (c >= 0xac00 && c <= 0xd7a3) || (c >= 0xf900 && c <= 0xfaff) ||
             (c >= 0xfe30 && c <= 0xfe4f) || (c >= 0xff00 && c <= 0xff60)) w += 1.0;
    // BUYUK HARF DAHA GENIS. Duz 0.52 ortalamasi Rusca BUYUK HARFLI etiketleri
    // dar olculuyordu: 'СКОРОСТРЕЛЬНОСТЬ' testte 83 px cikiyor, tarayicida
    // ~100 px ciziliyordu; gercek bir tasma testten kaciyordu.
    else if (ch !== ch.toLowerCase() && ch === ch.toUpperCase()) w += 0.62;
    else if (c > 0x2000 && c < 0x2c00) w += 0.62;
    else if (c >= 0x400 && c <= 0x4ff) w += 0.56;   // Kiril kucuk harf Latinden genis
    else if (c >= 0x30 && c <= 0x39) w += 0.56;
    else w += 0.50;
  }
  return w * Number(punto);
}
function makeCtx(canvas) {
  const t = {};
  return new Proxy(t, {
    get(tg, p) {
      if (Object.prototype.hasOwnProperty.call(tg, p)) return tg[p];
      if (p === 'measureText') return (s) => ({ width: olcu(tg.font, s) });
      if (p === 'createRadialGradient' || p === 'createLinearGradient') return () => ({ addColorStop() {} });
      if (p === 'canvas') return canvas;
      return () => {};
    },
    set(tg, p, v) { tg[p] = v; return true; }
  });
}
function makeCanvas() {
  const ls = {};
  const c = { width: 300, height: 150, style: {}, addEventListener(t, f) { (ls[t] = ls[t] || []).push(f); },
    removeEventListener() {}, dispatchEvent(ev) { (ls[ev.type] || []).forEach(f => f(ev)); return true; },
    getBoundingClientRect: () => ({ left: 0, top: 0, width: c.width, height: c.height }), toDataURL: () => 'data:,' };
  c.getContext = () => makeCtx(c);
  return c;
}
const gameCanvas = makeCanvas();
let CTX = null;
{ const asil = gameCanvas.getContext; gameCanvas.getContext = function () { const x = asil.call(this); if (!CTX) CTX = x; return x; }; }
const wl = {};
global.addEventListener = (t, f) => { (wl[t] = wl[t] || []).push(f); };
global.removeEventListener = () => {};
global.dispatchEvent = ev => { (wl[ev.type] || []).forEach(f => f(ev)); return true; };
global.Event = class { constructor(t) { this.type = t; } preventDefault() {} };
global.KeyboardEvent = class { constructor(t, o = {}) { this.type = t; Object.assign(this, o); } preventDefault() {} };
global.MouseEvent = class { constructor(t, o = {}) { this.type = t; Object.assign(this, o); } preventDefault() {} };
global.AudioContext = class { constructor() { this.state = 'running'; this.currentTime = 0; this.destination = {}; } resume() {} createOscillator() { return { type: '', frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {}, start() {}, stop() {}, set onended(f) {} }; } createGain() { return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} }; } createDynamicsCompressor() { return { threshold: { setValueAtTime() {} }, knee: { setValueAtTime() {} }, ratio: { setValueAtTime() {} }, attack: { setValueAtTime() {} }, release: { setValueAtTime() {} }, connect() {} }; } };
global.document = { getElementById: () => gameCanvas, createElement: () => makeCanvas(), fonts: { load() {}, check() { return true; }, ready: Promise.resolve(), forEach() {} }, styleSheets: [], addEventListener() {}, hidden: false };
global.Image = class { set src(v) {} get src() { return ''; } };
global.window = globalThis;
const KOK = path.join(__dirname, '..');
eval(fs.readFileSync(path.join(KOK, 'assets', 'lang.js'), 'utf8'));
eval(fs.readFileSync(path.join(KOK, process.env.EMBER_SRC || 'main.js'), 'utf8'));
const E = global.__ember;
E.cheat.suppressMerchant(true);

let pass = 0, fail = 0;
const bildir = (ad, ok, ek) => {
  ok ? pass++ : fail++;
  console.log((ok ? 'PASS' : 'FAIL') + '  ' + ad + (!ok && ek !== undefined ? '  << ' + JSON.stringify(ek, null, 1) : ''));
};

// ---- fillText yakalayici -----------------------------------------------------
// DIKKAT: oyun acilista fillText'i tr() ile sariyor. Sarmalayiciyi DEGISTIRMEK
// yerine ustune biniyoruz; boylece cizilen metin GERCEKTEN ne ise onu olcuyoruz.
let yakala = null;
// DONUSUM TAKIBI. Menu/panel ekranlari withUi() icinde SANAL 1024x700 uzayinda
// ciziliyor (translate + scale); HUD ve bildirimler GERCEK ekran uzayinda.
// Ikisini ayni listede karsilastirmak icin her kutu gercek piksele cevrilir —
// yoksa 900x600 gibi olcekli pencerelerde olmayan cakismalar raporlaniyor.
const D = { ox: 0, oy: 0, s: 1 };
let yigin = [];
{
  const eskiSave = CTX.save, eskiRestore = CTX.restore;
  const eskiTranslate = CTX.translate, eskiScale = CTX.scale, eskiSet = CTX.setTransform;
  CTX.save = function () { yigin.push({ ox: D.ox, oy: D.oy, s: D.s }); return eskiSave && eskiSave.apply(this, arguments); };
  CTX.restore = function () { const p = yigin.pop(); if (p) { D.ox = p.ox; D.oy = p.oy; D.s = p.s; } return eskiRestore && eskiRestore.apply(this, arguments); };
  CTX.translate = function (x, y) { D.ox += x * D.s; D.oy += y * D.s; return eskiTranslate && eskiTranslate.apply(this, arguments); };
  CTX.scale = function (a) { D.s *= a; return eskiScale && eskiScale.apply(this, arguments); };
  CTX.setTransform = function (a, b, c, d, e, f) { D.ox = e || 0; D.oy = f || 0; D.s = a === undefined ? 1 : a; yigin = []; return eskiSet && eskiSet.apply(this, arguments); };

  const onceki = CTX.fillText;
  CTX.fillText = function (s, x, y, mw) {
    if (yakala) {
      const metin = E.tr(String(s));                    // tr idempotent
      const font = String(this.font || '13px system-ui');
      const punto = Number((/(\d+(?:\.\d+)?)px/.exec(font) || [0, 13])[1]);
      const w = Math.min(olcu(font, metin), mw === undefined ? Infinity : mw);
      const hiza = this.textAlign || 'left';
      const taban = this.textBaseline || 'alphabetic';
      const x0 = hiza === 'center' ? x - w / 2 : hiza === 'right' ? x - w : x;
      const y0 = taban === 'middle' ? y - punto * 0.5 : taban === 'top' ? y : y - punto * 0.78;
      const olc = Math.abs(D.s) || 1;
      yakala.push({ s: metin, x: D.ox + x0 * olc, y: D.oy + y0 * olc, w: w * olc,
        h: punto * (taban === 'middle' ? 1 : 0.98) * olc, punto: punto * olc, ham: String(s) });
    }
    return onceki.call(this, s, x, y, mw);
  };
  // HAM CIZIM YOLU DA YAKALANMALI. Oyuncu/arkadas adlari bilerek tr()'den
  // gecmiyor (ctx.hamMetin); kanca yalnizca fillText'e takiliyken bu yazilar
  // TESTIN GORUS ALANINDAN CIKTI ve "arkadas listesi doldu" on kosulu 0 okudu.
  // Ad da bir yazidir: cakisma denetimine dahil.
  const oncekiHam = CTX.hamMetin;
  if (oncekiHam) {
    CTX.hamMetin = function (s, x, y) {
      if (yakala) {
        const metin = String(s);                          // HAM: ceviri uygulanmaz
        const font = String(this.font || '13px system-ui');
        const punto = Number((/(\d+(?:\.\d+)?)px/.exec(font) || [0, 13])[1]);
        const w = olcu(font, metin);
        const hiza = this.textAlign || 'left';
        const taban = this.textBaseline || 'alphabetic';
        const x0 = hiza === 'center' ? x - w / 2 : hiza === 'right' ? x - w : x;
        const y0 = taban === 'middle' ? y - punto * 0.5 : taban === 'top' ? y : y - punto * 0.78;
        const olc = Math.abs(D.s) || 1;
        yakala.push({ s: metin, x: D.ox + x0 * olc, y: D.oy + y0 * olc, w: w * olc,
          h: punto * (taban === 'middle' ? 1 : 0.98) * olc, punto: punto * olc, ham: metin });
      }
      return oncekiHam.call(this, s, x, y);
    };
  }
}

// ---- METIN x TUS KUTUSU
// Yazi yazinin ustune binmiyor olabilir ama bir TUSUN altinda kalabilir: Rusca
// Ayarlar ekraninda 'Изменить адрес сервера' tusu, altindaki aciklama satirinin
// ustunu kapatiyordu (tus yuksekligi 36, ilerleme 42 -> yazinin ust kenari
// tusun icinde kaliyor). Tus dikdortgenleri E.peekUi()'den GERCEK olcularla
// aliniyor; bir yazinin merkezi tusun ICINDE ise o yazi tusun kendi etiketidir.
function tusCakismasi(kutular) {
  const ui = E.peekUi();
  const s = ui.s || 1, ox = ui.ox || 0, oy = ui.oy || 0;
  const olcekli = s !== 1;
  const tuslar = (ui.buttons || []).map(b => ({
    id: b.id,
    x: olcekli ? ox + b.x * s : b.x, y: olcekli ? oy + b.y * s : b.y,
    w: b.w * (olcekli ? s : 1), h: b.h * (olcekli ? s : 1)
  }));
  const out = [];
  for (const t of kutular) {
    if (!t.s.trim()) continue;
    const mx2 = t.x + t.w / 2, my2 = t.y + t.h / 2;
    for (const b of tuslar) {
      if (mx2 >= b.x && mx2 <= b.x + b.w && my2 >= b.y && my2 <= b.y + b.h) continue;   // kendi etiketi
      const yatay = Math.min(t.x + t.w, b.x + b.w) - Math.max(t.x, b.x);
      const dikey = Math.min(t.y + t.h, b.y + b.h) - Math.max(t.y, b.y);
      if (yatay <= 3 || dikey <= 0) continue;
      if (dikey < t.h * 0.35) continue;
      out.push({ yazi: t.s.slice(0, 30), tus: b.id, yatay: Math.round(yatay), dikey: Math.round(dikey) });
      break;
    }
  }
  return out;
}

// Bir ekranin BUTUN yerlesim hatalari: yazi-yazi + yazi-tus.
const hepsi = k => cakisanlar(k)
  .concat(tusCakismasi(k).map(x => Object.assign({ tip: 'tus' }, x)))
  // wrapFit metni kutusuna sigdiramadiysa (9 px tabaninda bile) yazi TASAR.
  .concat(sonTasma > 0 ? [{ tip: 'wrapFit tasmasi', adet: sonTasma }] : [])  .concat(panelTasmasi(k));

// ---- METIN x PANEL KENARI
// Panelin ICINDE duran bir yazi panelin SAG/SOL kenarindan tasabiliyor:
// Profil ekranindaki '+6 — Siralamaya bak' satiri Ruscada panelin 86 px
// disina cikiyordu. Yalnizca YATAY kenar denetlenir; bildirimler ve surum
// yazisi panelin ALTINDA cizildigi icin dikey denetim yanlis alarm uretirdi.
function panelTasmasi(kutular) {
  const ui = E.peekUi();
  const p = ui.panel;
  if (!p) return [];
  const s = ui.s || 1, ox = ui.ox || 0, oy = ui.oy || 0, olcekli = s !== 1;
  const px = olcekli ? ox + p.x * s : p.x, py = olcekli ? oy + p.y * s : p.y;
  const pw = p.w * (olcekli ? s : 1), ph = p.h * (olcekli ? s : 1);
  const out = [];
  for (const t of kutular) {
    if (!t.s.trim()) continue;
    const my2 = t.y + t.h / 2;
    if (my2 < py || my2 > py + ph) continue;             // panel disindaki katmanlar
    if (t.x < px - 2 || t.x + t.w > px + pw + 2)
      out.push({ tip: 'panel disina tasma', yazi: t.s.slice(0, 30),
        sol: Math.round(t.x - px), sag: Math.round(t.x + t.w - (px + pw)) });
  }
  return out;
}

// Kutu kesisimi. Ayni metin ayni yerde = golge/kontur gecisi, sorun degil.
function cakisanlar(kutular) {
  const out = [];
  for (let i = 0; i < kutular.length; i++) {
    for (let j = i + 1; j < kutular.length; j++) {
      const a = kutular[i], b = kutular[j];
      if (a.s === b.s && Math.abs(a.x - b.x) < 4 && Math.abs(a.y - b.y) < 4) continue;   // golge/kontur
      if (!a.s.trim() || !b.s.trim()) continue;
      const yatay = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
      const dikey = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
      if (yatay <= 3 || dikey <= 0) continue;
      // Ayni satirda sayilmasi icin dikey ortusme kucuk kutunun en az %45'i olmali.
      if (dikey < Math.min(a.h, b.h) * 0.45) continue;
      out.push({ a: a.s.slice(0, 34), b: b.s.slice(0, 34), yatay: Math.round(yatay),
        aX: Math.round(a.x), bX: Math.round(b.x), y: Math.round(a.y) });
    }
  }
  return out;
}

// ---- ekranlari gez -----------------------------------------------------------
const DILLER = window.EMBER_LANGS.map(l => l.id);
// Steam donanim anketindeki yaygin olculer + kenar durumlar:
// 1024x700 tam sanal olcu (olcek 1), 900x600 olcekli, 2560x1080 ultra genis,
// 1280x800 Steam Deck, 1024x1280 dikey pencere.
const OLCU = [[1280, 720], [1920, 1080], [1366, 768], [1024, 700],
              [900, 600], [2560, 1080], [1280, 800], [1024, 1280]];
const EKRAN = ['menu', 'charsel', 'guide', 'ach', 'profile', 'skills', 'skins', 'board', 'settings', 'perks', 'lang'];

// dmgnum ayari acik mi? (E.state() dondurmuyor; cizilen sayilardan anlasilir)
let dmgnumAcik = true;
const meta_dmgnum_acik = () => { const v = dmgnumAcik; dmgnumAcik = false; return v; };

function kur(w, h) {
  global.innerWidth = w; global.innerHeight = h;
  dispatchEvent(new Event('resize'));
}
// Dunya katmani KAPALI cizilir (maske: 1=arkaplan, 8=HUD). Hasar sayilari ve
// dusman etiketleri bu testin konusu degil — modal zaten uzerlerine karartma
// koyuyor; listede kalsalar sahte cakisma uretirlerdi.
let tasmaOnce = 0, sonTasma = 0;
function ciz(ekran) {
  E.cheat.drawMask(1 | 8);
  tasmaOnce = E.wrapOverflow();
  E.goto(ekran);
  yakala = [];
  E.step(1, 1 / 60);
  const k = yakala; yakala = null;
  E.cheat.drawMask();
  sonTasma = E.wrapOverflow() - tasmaOnce;
  tasmaOnce = E.wrapOverflow();
  return k;
}

// BOSA GECMEYE KARSI: her ekranda gercekten yazi yakalandigini dogrula.
// (drawMask ya da donusum takibi sessizce her seyi elerse test hep gecerdi.)
{
  kur(1280, 720); E.lang('en');
  const sayim = {};
  let enAz = Infinity;
  for (const ek of ['menu', 'charsel', 'guide', 'ach', 'profile', 'skills', 'skins', 'board', 'settings', 'perks', 'lang']) {
    sayim[ek] = ciz(ek).length;
    enAz = Math.min(enAz, sayim[ek]);
  }
  bildir('her ekranda yazi yakalandi (en az ' + enAz + ')', enAz >= 6, sayim);
}

let toplam = 0;
for (const [w, h] of OLCU) {
  kur(w, h);
  for (const d of DILLER) {
    E.lang(d);
    const kotu = [];
    for (const ek of EKRAN) {
      const kk = ciz(ek);
      for (const x of cakisanlar(kk)) kotu.push(Object.assign({ ekran: ek }, x));
      for (const x of tusCakismasi(kk)) kotu.push(Object.assign({ ekran: ek, tip: "tus" }, x));
      toplam++;
    }
    bildir(w + 'x' + h + ' ' + d + ': menu ekranlarinda yazi cakismasi yok', kotu.length === 0, kotu.slice(0, 5));
  }
}

// ---- EN UZUN ICERIK: cevrimici profil + DOLU arkadas listesi
// Bu ekranlar bos listeyle "temiz" gorunuyor; asil yerlesim baskisi profil
// varken ve 10 arkadas listelenirken olusuyor.
{
  E.cheat.fakeOnline(10);
  // BOSA GECMEYE KARSI: arkadas satirlari GERCEKTEN ciziliyor mu?
  kur(1280, 720); E.lang('en'); E.cheat.ui('btab', 'friends');
  {
    const k = ciz('board');
    bildir('arkadas listesi doldu (10 satir)', k.filter(b => /Oyuncu/.test(b.s)).length >= 9,
      k.filter(b => /Oyuncu/.test(b.s)).length);
    const p = ciz('profile');
    bildir('profilde arkadas kodu ciziliyor', p.some(b => /5A9F2C/.test(b.s)), p.length);
    const a = ciz('settings');
    bildir('ayarlarda cevrimici profil blogu ciziliyor', a.some(b => /online|çevrim|在线|オンライン|온라인|онлайн|línea|ligne|Online/i.test(b.s)), a.length);
  }
  E.cheat.ui('btab', 'local');
  for (const [w, h] of [[1280, 720], [1920, 1080], [1024, 700], [900, 600]]) {
    kur(w, h);
    for (const d of DILLER) {
      E.lang(d);
      const kotu = [];
      for (const ek of ['profile', 'settings', 'board']) {
        for (const x of hepsi(ciz(ek))) kotu.push(Object.assign({ ekran: ek }, x));
      }
      // arkadas sekmesi
      E.cheat.ui('btab', 'friends');
      for (const x of hepsi(ciz('board'))) kotu.push(Object.assign({ ekran: 'board/friends' }, x));
      E.cheat.ui('btab', 'local');
      bildir(w + 'x' + h + ' ' + d + ': cevrimici dolu ekranlarda cakisma yok', kotu.length === 0, kotu.slice(0, 5));
    }
  }
}

// ---- KOSU ICI EKRANLAR (kart, item takasi, magaza, meydan okuma, build, olum)
for (const [w, h] of [[1280, 720], [1920, 1080], [1024, 700], [1280, 800], [900, 600]]) {
  kur(w, h);
  for (const d of DILLER) {
    E.lang(d);
    const kotu = [];
    E.cheat.char('archer'); E.start(); E.cheat.godhp();
    E.cheat.time(700);
    E.cheat.item('fheart'); E.cheat.item('frost'); E.cheat.item('blood');
    E.cheat.xp(500);                                    // kart ekrani
    for (const ek of ['upgrade', 'build']) {
      const c = hepsi(ciz(ek));
      for (const x of c) kotu.push(Object.assign({ ekran: ek }, x));
    }
    // magaza GERCEK urunlerle acilsin (bos raf hicbir seyi test etmez)
    E.cheat.shop();
    for (const x of hepsi(ciz('shop'))) kotu.push(Object.assign({ ekran: 'shop' }, x));
    for (const x of hepsi(ciz('challenge'))) kotu.push(Object.assign({ ekran: 'challenge' }, x));
    E.cheat.item('wind');                               // 4. item -> takas ekrani verisi
    for (const x of hepsi(ciz('itemswap'))) kotu.push(Object.assign({ ekran: 'itemswap' }, x));
    for (const x of hepsi(ciz('over'))) kotu.push(Object.assign({ ekran: 'over' }, x));
    bildir(w + 'x' + h + ' ' + d + ': kosu ici ekranlarda yazi cakismasi yok', kotu.length === 0, kotu.slice(0, 5));
  }
}

// ---- CANLI HUD: en kalabalik hali (olumcul evre + boss barlari + kombo + seri)
// Sag sutunda SCORE / KILLS / THREAT / GOLD / COMBO / NO DAMAGE alt alta diziliyor;
// ustte buyuyen sure panosu ve boss barlari var. Uzun cevirilerde bunlarin
// birbirine girmedigi hicbir yerde denetlenmiyordu.
for (const [w, h] of [[1280, 720], [1920, 1080], [1024, 700], [1280, 800]]) {
  kur(w, h);
  for (const d of DILLER) {
    E.lang(d);
    E.cheat.char('sword'); E.start(); E.cheat.godhp();
    E.cheat.time(760);
    E.cheat.nohit(40);                                   // 'NO DAMAGE +45%' satiri
    E.cheat.bossNow();
    for (let i = 0; i < 400 && !E.cheat.bossCount(); i++) { E.cheat.godhp(); E.step(1, 1 / 60); }
    // DUNYA METNI ELENIR: ucusan hasar sayilari birbirinin ustunden gecer, bu
    // normaldir ve bu testin konusu degil. Ayari kapatip mevcutlarin sonmesini
    // bekliyoruz; yerdeki ganimet etiketleri de temizleniyor.
    if (meta_dmgnum_acik()) E.cheat.ui('toggle', 'dmgnum');
    for (let i = 0; i < 50; i++) { E.cheat.godhp(); E.cheat.clearDrops(); E.step(1, 1 / 60); }
    E.cheat.clearDrops();
    // Boss ve oyuncu birbirinden uzak: temas noHitT'yi sifirliyor ve
    // 'NO DAMAGE +45%' satiri hic cizilmiyordu.
    E.cheat.tp(w * 0.25, h * 0.75); E.cheat.bossTp(w * 0.8, h * 0.2);
    E.cheat.nohit(40);
    const k = ciz('play');
    if (w === 1280 && h === 720 && d === 'en') {
      // BOSA GECMEYE KARSI: HUD'un EN KALABALIK hali gercekten cizildi mi?
      const var_ = t => k.some(b => b.s.indexOf(t) >= 0);
      bildir('canli HUD sahnesi kuruldu (boss + tehdit + seri)',
        var_('GOLEM') && var_('THREAT') && var_('NO DAMAGE') && var_('LEVEL') && var_('GOLD'),
        k.map(b => b.s));
    }
    bildir(w + 'x' + h + ' ' + d + ': canli HUD cakismasiz (' + k.length + ' yazi)',
      hepsi(k).length === 0, hepsi(k).slice(0, 5));
  }
}

console.log('');
console.log('==== YERLESIM: ' + pass + ' PASS, ' + fail + ' FAIL ====');
if (fail) process.exitCode = 1;
