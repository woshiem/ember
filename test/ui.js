// EMBER — TUS ALANLARI VE TIKLAMA YONLENDIRMESI
//
// Cizim testleri yaziya bakiyor; tusun KENDISI olculmuyordu. Ayrica yukseltme
// kartlari uiButtons'ta DEGIL, ayri bir listede (cardRects) ve tiklama once
// kartlara bakip sonra tuslara dusuyor — yani kartin uzerine denk gelen bir tus
// tiklamayi KAYBEDIYOR.
//
// BULUNAN HATA: kart sagustundeki '✕' (banish/surgun) tusu kart dikdortgeninin
// TAMAMEN icinde. Tiklayinca kart SECILIYORDU: oyuncu karti havuzdan atmak
// isterken tam tersini yapip karti aliyordu — ustelik seviye secimini de
// harciyordu. Oyun ekranda '✕ = banish this card (N)' yazdigi halde.
// Testler bunu goremiyordu cunku hepsi mantigi E.cheat.banish(i) kancasindan
// deniyordu; TUS yolu hic calistirilmamisti.
//
//   node test/ui.js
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
function makeCtx(c) {
  const t = { font: '13px system-ui', textAlign: 'left', textBaseline: 'alphabetic', globalAlpha: 1, globalCompositeOperation: 'source-over', filter: 'none', lineWidth: 1 };
  const yig = [];
  return new Proxy(t, {
    get(tg, p) {
      if (p === 'save') return () => { yig.push(Object.assign({}, tg)); };
      if (p === 'restore') return () => { const s = yig.pop(); if (s) Object.assign(tg, s); };
      if (Object.prototype.hasOwnProperty.call(tg, p)) return tg[p];
      if (p === 'measureText') return (s) => ({ width: String(s).length * 6 });
      if (p === 'createRadialGradient' || p === 'createLinearGradient') return () => ({ addColorStop() {} });
      if (p === 'canvas') return c;
      return () => {};
    },
    set(tg, p, v) { tg[p] = v; return true; }
  });
}
// GERCEK OLAY YOLU: tuvalin dinleyicileri yakalanir ki tiklama oyunun kendi
// yonlendirmesinden gecsin. Kanca (E.cheat.*) uzerinden test etmek tam da bu
// hatayi gizleyen seydi.
const dinleyici = {};
function makeCanvas() {
  const c = {
    width: 300, height: 150, style: {},
    addEventListener(t, f) { (dinleyici[t] = dinleyici[t] || []).push(f); },
    removeEventListener() {}, toDataURL: () => 'data:,'
  };
  c.getContext = () => makeCtx(c);
  return c;
}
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

function adim() { saat += 16.7; E.step(1, 1 / 60); }
function kur(w, h) { global.innerWidth = w; global.innerHeight = h; adim(); }
function ates(tip, x, y) { for (const f of (dinleyici[tip] || [])) f({ clientX: x, clientY: y, preventDefault() {} }); }
// Arayuz olcekliyken tus dikdortgenleri SANAL uzayda tutuluyor; fare ise ekran
// uzayinda geliyor. Tiklama once cizimle donusturuluyor, sonra gonderiliyor.
function tikla(u, kutu) {
  const sx = (kutu.x + kutu.w / 2) * (u.s || 1) + (u.ox || 0);
  const sy = (kutu.y + kutu.h / 2) * (u.s || 1) + (u.oy || 0);
  ates('mousemove', sx, sy);
  adim();                      // draw() fareyi aktif ekranin uzayina cevirir
  ates('click', sx, sy);
}

check('ARAC: tuval olay dinleyicileri yakalandi',
  !!(dinleyici.click && dinleyici.click.length && dinleyici.mousemove && dinleyici.mousemove.length),
  Object.keys(dinleyici));

// ---------------------------------------------------------------- 1) geometri
const EKRAN = ['menu', 'charsel', 'shop', 'skills', 'ach', 'perks', 'settings', 'board', 'profile', 'lang', 'guide', 'skins'];
const DILLER = ['en', 'tr', 'es', 'de', 'zh', 'ru', 'pt', 'fr', 'ja', 'ko'];
const OLCU = [[1280, 720], [1920, 1080], [1024, 700], [900, 600], [800, 600]];
{
  const ustuste = [], disarda = [], kucuk = [], ikiz = [];
  let vaka = 0, tus = 0;
  // KAPSAM: yalnizca menu ekranlarini gezmek YETMIYOR. Ilk yazimda oyle idi ve
  // iki mutasyon bu yuzden kacti — 'Add Friend' tusunu 4000 px asagi kaydiran
  // mutasyon hic calismadi (arkadas sekmesine hic ugranmiyordu), surgun tusunu
  // ikizleyen mutasyon da kosu ici ekranda kaldi. Liste artik sekmeleri ve
  // kosu ici durumlari da geziyor.
  const vakalar = [];
  for (const [w, h] of OLCU) for (const dil of DILLER) for (const ek of EKRAN)
    vakalar.push({ etiket: ek, dil, w, h, hazir: () => { E.lang(dil); E.goto(ek); kur(w, h); } });
  // Siralama sekmeleri: dolu listeyle (bos liste tus bile cizmiyor)
  for (const [w, h] of OLCU) for (const dil of DILLER) for (const sekme of ['local', 'global', 'friends'])
    vakalar.push({ etiket: 'board/' + sekme, dil, w, h, hazir: () => {
      E.cheat.fakeRows(sekme, 10, 'Oyuncu', 90000, 900, 40);
      E.lang(dil); E.goto('board'); E.cheat.ui('btab', sekme); kur(w, h);
    } });
  // Kosu ici durumlar (modal ekranlar dunyanin uzerine ciziliyor)
  for (const [w, h] of [[1280, 720], [1024, 700], [800, 600]]) for (const dil of ['en', 'de', 'ja'])
    for (const st of ['play', 'upgrade', 'build', 'shop', 'itemswap', 'challenge', 'over'])
      vakalar.push({ etiket: 'kosu/' + st, dil, w, h, hazir: () => {
        E.lang(dil); E.goto('menu'); E.start(); kur(w, h);
        E.cheat.time(300);
        for (let i = 0; i < 90; i++) { E.cheat.invuln(9); adim(); }
        if (st === 'upgrade') { E.cheat.xp(100000); adim(); }
        else if (st !== 'play') { E.goto(st); adim(); }
      } });

  for (const v of vakalar) {
    v.hazir();
    const u = E.peekUi(); vaka++; tus += u.buttons.length;
    const b = u.buttons;
    const ek = v.etiket, dil = v.dil, w = v.w, h = v.h;
    for (let i = 0; i < b.length; i++) for (let j = i + 1; j < b.length; j++) {
      const a = b[i], c = b[j];
      const ox = Math.min(a.x + a.w, c.x + c.w) - Math.max(a.x, c.x);
      const oy = Math.min(a.y + a.h, c.y + c.h) - Math.max(a.y, c.y);
      if (ox > 1 && oy > 1) ustuste.push({ ek, dil, olcu: w + 'x' + h, a: a.id + '/' + a.data, c: c.id + '/' + c.data });
    }
    const g = new Set();
    for (const t of b) {
      if (t.x < -1 || t.y < -1 || t.x + t.w > u.W + 1 || t.y + t.h > u.H + 1)
        disarda.push({ ek, dil, olcu: w + 'x' + h, id: t.id + '/' + t.data, kutu: [t.x, t.y, t.w, t.h], alan: [u.W, u.H] });
      // Steam Deck / dokunmatik: gercek ekranda 20 px altina inen tus zor tiklanir
      if (t.h * (u.s || 1) < 20) kucuk.push({ ek, dil, olcu: w + 'x' + h, id: t.id + '/' + t.data, h: +(t.h * (u.s || 1)).toFixed(1) });
      const k = t.id + '|' + t.data;
      if (g.has(k)) ikiz.push({ ek, dil, olcu: w + 'x' + h, k });
      g.add(k);
    }
  }
  check('ARAC: tuslar gercekten toplandi (bos denetim degil)', vaka >= 800 && tus > 4000, { vaka, tus });
  check('iki tusun alani ust uste binmiyor', ustuste.length === 0, ustuste.slice(0, 4));
  check('tuslar cizim alaninin disina tasmiyor', disarda.length === 0, disarda.slice(0, 4));
  check('tuslar tiklanabilir buyuklukte (>= 20 px)', kucuk.length === 0, kucuk.slice(0, 4));
  check('ayni kimlik+veri iki kez kaydedilmiyor', ikiz.length === 0, ikiz.slice(0, 4));
}

// ------------------------------------------- 2) kart/tus yonlendirmesi (GERCEK TIK)
// Kartlar uiButtons'ta degil; tiklama once kartlara bakiyor. Kartin uzerindeki
// bir tus bu yuzden hic calismayabilir — ve bu SESSIZDIR.
{
  E.goto('menu'); E.start(); kur(1280, 720);
  E.cheat.time(60);
  for (let i = 0; i < 60; i++) { E.cheat.invuln(9); adim(); }
  E.cheat.xp(100000); adim();
  const u = E.peekUi();
  check('ARAC: yukseltme ekrani acildi', E.state().state === 'upgrade', E.state().state);
  check('ARAC: kart dikdortgenleri okunabiliyor', (u.kartlar || []).length === 3, (u.kartlar || []).length);
  const ban = u.buttons.filter(b => b.id === 'banish');
  check('ARAC: surgun tuslari cizildi', ban.length === 3, ban.length);

  // Her surgun tusunun MERKEZI bir kartin icinde mi? (yonlendirme riski)
  const yutulan = ban.filter(b => (u.kartlar || []).some(k => {
    const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
    return cx >= k.x && cx <= k.x + k.w && cy >= k.y && cy <= k.y + k.h;
  }));

  // AYIRT EDICI OLCUT: 'state' DEGIL, 'level'.
  // Ilk yazimda "ekran hala upgrade mi" diye bakiliyordu — o kontrol BOS
  // GECIYORDU: cheat.xp(100000) birkac seviye birden veriyor, yani kart secilse
  // bile hemen bir sonraki secim ekrani aciliyor ve durum yine 'upgrade' kaliyor.
  // Kart secildiginde SEVIYE artar; surgun edildiginde artmaz.
  const once = E.state();
  tikla(u, ban[0]);
  const sonra = E.state();
  check('surgun (✕) tusuna tiklamak KARTI SECMIYOR', sonra.level === once.level,
    { onceSv: once.level, sonraSv: sonra.level, kartinIcindekiTus: yutulan.length });
  check('surgun (✕) tusuna tiklamak surgun hakkini harciyor', sonra.banishLeft === once.banishLeft - 1,
    { once: once.banishLeft, sonra: sonra.banishLeft });

  // TERS YON: duzeltme tuslari kartlarin ONUNE aldi. Kartin KENDISI hala
  // secilebilmeli — yoksa daha kotu bir hata yapilmis olur.
  {
    const u2 = E.peekUi();
    const k = u2.kartlar[1];
    // Kartin ALT ORTASI: surgun tusu sagustte, oraya denk gelmesin.
    const hedef = { x: k.x, y: k.y + k.h * 0.7, w: k.w, h: k.h * 0.25 };
    const o2 = E.state();
    tikla(u2, hedef);
    const s2 = E.state();
    check('kartin kendisine tiklamak KARTI SECIYOR', s2.level === o2.level + 1,
      { onceSv: o2.level, sonraSv: s2.level });
    check('kart secmek surgun hakkini harcamiyor', s2.banishLeft === o2.banishLeft,
      { once: o2.banishLeft, sonra: s2.banishLeft });
  }
}

// --------------------------------------------- 3) her tus kendi eylemine ulasiyor
// Menu ekranlarinda her tusun merkezine tiklanir; hicbiri sessizce yutulmamali.
{
  const yutulan = [];
  for (const ek of ['menu', 'charsel', 'settings', 'profile', 'board', 'skins']) {
    E.lang('en'); E.goto(ek); kur(1280, 720);
    const u = E.peekUi();
    for (const b of u.buttons) {
      // Yalnizca gezinme disi, durum degistirmeyen tuslar denenirse test dar
      // kalir; onun yerine HER tusa tiklanip ekranin geri donmesi saglanir.
      E.goto(ek); adim();
      const u2 = E.peekUi();
      const t = u2.buttons.find(x => x.id === b.id && String(x.data) === String(b.data));
      if (!t) continue;
      const onceki = JSON.stringify(E.peekUi().buttons.length) + '|' + E.state().state;
      tikla(u2, t);
      const sonraki = JSON.stringify(E.peekUi().buttons.length) + '|' + E.state().state;
      // Bir tusun 'hicbir sey yapmamasi' mesru olabilir (kilitli urun, yetersiz
      // altin). Burada aranan sey COKME ve cizim hatasi.
      if (E.errors().count > 0) yutulan.push({ ek, id: b.id + '/' + b.data, hata: E.errors().last });
      void onceki; void sonraki;
    }
  }
  check('her tusa tiklamak cizim/mantik hatasi uretmiyor', yutulan.length === 0, yutulan.slice(0, 4));
}

console.log('\n==== TUS/TIKLAMA: ' + pass + ' PASS, ' + fail + ' FAIL ====');
process.exit(fail ? 1 : 0);
