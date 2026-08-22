// EMBER — CIZIM DURUMU / KATMAN SIRASI / ANIMASYON DENETIMI
//
// Canvas'ta durum GLOBALDIR: bir cizim globalAlpha'yi, fontu, textAlign'i ya da
// lineWidth'i geri vermezse ONDAN SONRAKI her sey yanlis cizilir — ve hicbir sey
// hata vermez. Bu sinif hatalar ekran goruntusunde bile gozden kacar (yazi biraz
// solgun, biraz kucuk, biraz kaymis). Burada olculenler:
//   · save/restore dengesi (bos yigin uzerinde restore = CAGIRANIN durumunu yer)
//   · kare sonu temizligi (alpha / composite / filter)
//   · MIRAS ALINAN durumla cizim: kendi fontunu/hizasini ayarlamadan cizilen yazi
//   · katman sirasi: arka plan -> dunya -> HUD
//   · animasyonlar SUREYLE mi kare sayisiyla mi ilerliyor (30/60/120 fps ayni faz)
//   · item aciklamalarindaki SAYILAR kodun uyguladigi katsayilarla ayni mi
//     (aciklama tek yerde, katsayi ALTI ayri yerde yaziyor — kayma buradan gelir)
//
//   node test/canvas.js
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

let pass = 0, fail = 0;
function check(ad, kosul, detay) {
  if (kosul) { pass++; console.log('PASS  ' + ad); }
  else { fail++; console.log('FAIL  ' + ad + (detay !== undefined ? '  -> ' + JSON.stringify(detay) : '')); }
}

const KOK = path.join(__dirname, '..');
const SRC = process.env.EMBER_SRC || 'main.js';
const KAYNAK = fs.readFileSync(path.join(KOK, SRC), 'utf8');

// ---------------------------------------------------------------- ortam
{ let t = 20260817; Math.random = () => { t = (t * 1103515245 + 12345) & 0x7fffffff; return t / 0x7fffffff; }; }
global.devicePixelRatio = 1; global.innerWidth = 1280; global.innerHeight = 720;
global.requestAnimationFrame = () => 0;
let saat = 0;
global.performance = { now: () => saat };
const storage = {};
global.localStorage = { getItem: k => (k in storage ? storage[k] : null), setItem: (k, v) => { storage[k] = String(v); }, removeItem: k => { delete storage[k]; } };

const VARSAYILAN = { globalAlpha: 1, globalCompositeOperation: 'source-over', filter: 'none', lineWidth: 1, textAlign: 'left', textBaseline: 'alphabetic' };
const d = {};
function tazele() {
  Object.assign(d, { derinlik: 0, negatif: 0, cizim: 0, yazi: 0,
    mirasFont: 0, mirasHiza: 0, mirasTaban: 0, mirasKalinlik: 0, ornek: [] });
  log.length = 0;
}
const log = [];
let izle = false;
const YAZI = new Set(['fillText', 'strokeText', 'hamMetin']);
const CIZGI = new Set(['stroke', 'strokeRect', 'strokeText']);

function makeCtx(c) {
  const t = Object.assign({ font: '13px system-ui' }, VARSAYILAN);
  const yig = [];
  let set = { font: false, textAlign: false, textBaseline: false, lineWidth: false };
  return new Proxy(t, {
    get(tg, p) {
      if (p === 'save') return () => { yig.push([Object.assign({}, tg), Object.assign({}, set)]); d.derinlik++; };
      if (p === 'restore') return () => {
        d.derinlik--;
        // Bos yigin uzerinde restore: tarayicida sessiz, ama bir ust katmanin
        // durumunu geri almaya calisan kod demektir.
        if (d.derinlik < 0) { if (izle) d.negatif++; d.derinlik = 0; }
        const s = yig.pop(); if (s) { Object.assign(tg, s[0]); set = s[1]; }
      };
      if (p === 'drawImage') return function (im, ...a) {
        // Sprite olcek onbellegi kaynagi bir CANVAS'a kopyaliyor: ad tasinmazsa
        // ada gore yapilan her denetim sessizce bos gecer.
        if (im && im.__ad && c && !c.__ad) c.__ad = im.__ad;
        if (izle) { d.cizim++; log.push({ tip: 'img', ad: (im && im.__ad) || '?', x: a[0], y: a[1], w: a[2], h: a[3], alpha: tg.globalAlpha }); }
      };
      if (YAZI.has(p)) return function (s, x, y) {
        if (!izle) return;
        d.cizim++; d.yazi++;
        if (!set.font) { d.mirasFont++; if (d.ornek.length < 5) d.ornek.push('font:' + String(s).slice(0, 18) + '[' + tg.font + ']'); }
        if (!set.textAlign) { d.mirasHiza++; if (d.ornek.length < 5) d.ornek.push('hiza:' + String(s).slice(0, 18) + '[' + tg.textAlign + ']'); }
        if (!set.textBaseline && tg.textBaseline !== 'alphabetic') { d.mirasTaban++; if (d.ornek.length < 5) d.ornek.push('taban:' + String(s).slice(0, 18) + '[' + tg.textBaseline + ']'); }
        log.push({ tip: 'yazi', ad: String(s).slice(0, 24), x, y, alpha: tg.globalAlpha, font: String(tg.font) });
        const __px = +(String(tg.font).match(/(\d+(?:\.\d+)?)px/) || [0, 13])[1];
      };
      if (p === 'fillRect' || p === 'fill' || p === 'stroke' || p === 'strokeRect') return function () {
        if (!izle) return;
        d.cizim++;
        if (CIZGI.has(p) && !set.lineWidth) { d.mirasKalinlik++; if (d.ornek.length < 5) d.ornek.push('lw:' + p + '[' + tg.lineWidth + ']'); }
        log.push({ tip: p, alpha: tg.globalAlpha, comp: tg.globalCompositeOperation });
      };
      if (Object.prototype.hasOwnProperty.call(tg, p)) return tg[p];
      if (p === 'measureText') return (s) => ({ width: String(s).length * 6 });
      if (p === 'createRadialGradient' || p === 'createLinearGradient') return () => ({ addColorStop() {} });
      if (p === 'canvas') return c;
      return () => {};
    },
    set(tg, p, v) { tg[p] = v; if (p in set) set[p] = true; return true; }
  });
}
function makeCanvas() {
  const c = { width: 300, height: 150, style: {}, addEventListener() {}, removeEventListener() {}, toDataURL: () => 'data:,' };
  c.getContext = () => makeCtx(c);
  return c;
}
const gc = makeCanvas();
let anaCtx = null;
const asilGet = gc.getContext;
gc.getContext = function () { const x = asilGet.call(gc); if (!anaCtx) anaCtx = x; return x; };
global.addEventListener = () => {}; global.removeEventListener = () => {};
global.Event = class { constructor(t) { this.type = t; } preventDefault() {} };
global.AudioContext = class { constructor() { this.state = 'suspended'; this.currentTime = 0; this.destination = {}; } resume() {} createOscillator() { return { type: '', frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {}, start() {}, stop() {}, set onended(f) {} }; } createGain() { return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} }; } createDynamicsCompressor() { return { threshold: { setValueAtTime() {} }, knee: { setValueAtTime() {} }, ratio: { setValueAtTime() {} }, attack: { setValueAtTime() {} }, release: { setValueAtTime() {} }, connect() {} }; } };
global.document = { getElementById: () => gc, createElement: () => makeCanvas(), fonts: { load() {}, check() { return true; }, ready: Promise.resolve(), forEach() {} }, styleSheets: [], addEventListener() {}, hidden: false };
// onload SENKRON tetiklenir. setTimeout ile olay dongusu beklenirse IMG[] bos
// kalir, oyun VEKTOR yedegini cizer ve sprite yolu hic olculmez (bu tuzaga
// bir kez dusuldu: karede tek bir drawImage gorulup 'sira dogru' sanildi).
global.Image = class { constructor() { this.width = 300; this.height = 320; this.complete = true; } set src(v) { this.__src = v; this.__ad = String(v).split('/').pop().replace(/\.[a-z]+$/, ''); if (this.onload) this.onload(); } get src() { return this.__src; } };
global.window = global; global.navigator = { language: 'en', userAgent: 'node' };
global.fetch = () => Promise.reject(new Error('offline'));

eval(fs.readFileSync(path.join(KOK, 'assets/lang.js'), 'utf8'));
eval(KAYNAK);
const E = global.__ember;

// ARAC DOGRULAMASI: sprite yolu gercekten calisiyor mu? Vektor yedegine
// dusulduyse asagidaki katman/animasyon denetimlerinin hepsi bos gecer.
function kare() { saat += 16.7; izle = true; E.step(1, 1 / 60); izle = false; }
E.goto('menu'); tazele(); kare();
const menuSprite = log.filter(x => x.tip === 'img').length;
check('ARAC: sprite yolu calisiyor (vektor yedegine dusulmedi)', menuSprite >= 3, { menuSprite });
check('ARAC: cizim yakalayici calisiyor', d.cizim > 50, { cizim: d.cizim });

// ------------------------------------------------- 1) her ekranda durum temizligi
const EKRAN = ['menu', 'charsel', 'shop', 'skills', 'ach', 'perks', 'settings', 'board', 'profile', 'lang', 'guide', 'skins'];
const kirli = [];
for (const ek of EKRAN) {
  E.goto(ek); tazele(); kare();
  const s = anaCtx;
  const sorun = [];
  if (d.derinlik !== 0) sorun.push('save/restore dengesiz: ' + d.derinlik);
  if (d.negatif > 0) sorun.push('bos yiginda restore: ' + d.negatif);
  if (s.globalAlpha !== 1) sorun.push('alpha=' + s.globalAlpha);
  if (s.globalCompositeOperation !== 'source-over') sorun.push('comp=' + s.globalCompositeOperation);
  if (s.filter !== 'none') sorun.push('filter=' + s.filter);
  if (d.mirasFont) sorun.push('fontsuz yazi: ' + d.mirasFont);
  if (d.mirasHiza) sorun.push('hizasiz yazi: ' + d.mirasHiza);
  if (d.mirasTaban) sorun.push('tabani sizmis yazi: ' + d.mirasTaban);
  if (d.mirasKalinlik) sorun.push('kalinliksiz cizgi: ' + d.mirasKalinlik);
  if (d.yazi < 5) sorun.push('BOS DENETIM: ekranda yazi yok (' + d.yazi + ')');
  if (sorun.length) kirli.push(ek + ': ' + sorun.join(', ') + ' | ' + d.ornek.join(' '));
}
check('menu ekranlarinda cizim durumu temiz kaliyor', kirli.length === 0, kirli);

// NOT: punto tabani denetimi BURADA DEGIL test/punto.js icinde.
// Buradaki measureText taklidi kaba (karakter x 6 px) ve wrapFit in kucultme
// kararlarini yanlis tetikliyor: gercekte 10 px cizilen metinleri 9 px sanip
// SAHTE hata veriyordu. O denetim gercekci genislik modeliyle ayri dosyada.

// ------------------------------------------------- 2) kosu ici durumlar
E.goto('menu'); E.start();
E.cheat.time(420);
for (let i = 0; i < 240; i++) { E.cheat.invuln(9); saat += 16.7; E.step(1, 1 / 60); }
const kosuKirli = [];
function kosuOlc(ad) {
  tazele(); kare();
  const s = anaCtx;
  const sorun = [];
  if (d.derinlik !== 0) sorun.push('dengesiz:' + d.derinlik);
  if (d.negatif > 0) sorun.push('negatif:' + d.negatif);
  if (s.globalAlpha !== 1) sorun.push('alpha=' + s.globalAlpha);
  if (s.globalCompositeOperation !== 'source-over') sorun.push('comp=' + s.globalCompositeOperation);
  if (d.mirasFont || d.mirasHiza || d.mirasKalinlik) sorun.push('miras f/h/k:' + d.mirasFont + '/' + d.mirasHiza + '/' + d.mirasKalinlik);
  if (d.cizim < 30) sorun.push('BOS DENETIM: cizim=' + d.cizim);
  if (sorun.length) kosuKirli.push(ad + ': ' + sorun.join(', ') + ' | ' + d.ornek.join(' '));
  return log.slice();
}
const kosuLog = kosuOlc('play');
E.cheat.xp(100000); kosuOlc('upgrade');
E.goto('build'); kosuOlc('build');
E.goto('over'); kosuOlc('over');
check('kosu ici durumlarda cizim durumu temiz kaliyor', kosuKirli.length === 0, kosuKirli);
check('kosuda cizim hatasi olusmadi', E.errors().count === 0, E.errors());

// ------------------------------------------------- 3) katman sirasi
// Arka plan EN ONCE; dunya spriteleri HUD yazisindan ONCE. Ters olursa
// dusmanlar HUD'un uzerine biner (ya da HUD dunyanin altinda kalir).
const ilkImg = kosuLog.findIndex(x => x.tip === 'img');
const dunya = kosuLog.map((x, i) => (x.tip === 'img' && ['ember', 'chaser', 'dart', 'brute', 'spitter', 'wraith', 'reaper', 'swarm'].indexOf(x.ad) >= 0) ? i : -1).filter(i => i >= 0);
const hudYazi = kosuLog.map((x, i) => (x.tip === 'yazi' && /KILLS|SCORE|LEVEL|\d:\d\d/.test(x.ad)) ? i : -1).filter(i => i >= 0);
check('arka plan karenin ILK cizimi', ilkImg === 0 && kosuLog[0].ad === 'bg', { ilkImg, ad: kosuLog[0] && kosuLog[0].ad });
check('dunya spriteleri bulundu (bos denetim degil)', dunya.length >= 2, { dunya: dunya.length });
check('HUD yazilari bulundu (bos denetim degil)', hudYazi.length >= 3, { hud: hudYazi.length });
check('dunya spriteleri HUD yazisindan ONCE ciziliyor',
  dunya.length && hudYazi.length && Math.max(...dunya) < Math.min(...hudYazi),
  { sonDunya: Math.max(...dunya), ilkHud: Math.min(...hudYazi) });

// ------------------------------------------------- 4) animasyon: sure mi, kare mi
// Ayni SIM SURESINDE ayni faz gelmeli. Kare sayisina bagli bir animasyon
// 30 fps'de yari hizda oynar: oyuncunun donanimina gore oyun BASKA gorunur.
function faz(payda, saniye) {
  const cikti = execFileSync(process.execPath, [path.join(__dirname, 'anim_faz.js'), String(payda), String(saniye)],
    { cwd: __dirname, encoding: 'utf8', env: Object.assign({}, process.env, { EMBER_SRC: SRC }) });
  return JSON.parse(cikti.trim().split('\n').pop());
}
const f30 = faz(30, 2), f60 = faz(60, 2), f120 = faz(120, 2);
check('menude karakter animasyonu GERCEKTEN oynuyor', f60.genlikY > 3 && f60.genlikH > 3, { y: f60.genlikY, h: f60.genlikH });
const sap = (a, b) => Math.max(...a.orn.map((v, i) => Math.abs(v - b.orn[i])));
check('animasyon fazi 30 fps ile ayni (kare sayisina bagli degil)', sap(f60, f30) < 0.6, { fark: +sap(f60, f30).toFixed(3), f60: f60.orn, f30: f30.orn });
check('animasyon fazi 120 fps ile ayni', sap(f60, f120) < 0.6, { fark: +sap(f60, f120).toFixed(3) });

// ------------------------------------------------- 5) item aciklamasi = kodun katsayisi
// Aciklama TEK yerde, katsayi ise dovus + BUILD ekrani + hata ayiklama olmak
// uzere ALTI ayri yerde yaziyor. Biri degisip digeri kalirsa oyuncuya gosterilen
// sayi yalan olur ve hicbir sey kirilmaz.
const items = {};
{
  const blok = KAYNAK.slice(KAYNAK.indexOf('const ITEM_DEFS'), KAYNAK.indexOf('const itemLvl'));
  const re = /(\w+)\s*:\s*\{[^}]*desc:\s*'([^']+)'/g;
  let m;
  while ((m = re.exec(blok))) items[m[1]] = m[2];
}
check('ITEM_DEFS aciklamalari okundu (bos denetim degil)', Object.keys(items).length >= 10, Object.keys(items).length);
const uyusmaz = [];
for (const id of Object.keys(items)) {
  const desc = items[id];
  const sy = desc.match(/([\d.]+)\s*%/) || desc.match(/([\d.]+)\s*health/);
  if (!sy) { uyusmaz.push(id + ': aciklamada sayi yok -> ' + desc); continue; }
  const beklenen = desc.indexOf('%') >= 0 ? +sy[1] / 100 : +sy[1];
  const kre = new RegExp('([\\d.]+)\\s*\\*\\s*itemLvl\\(\'' + id + '\'\\)', 'g');
  const bulunan = [];
  let k;
  while ((k = kre.exec(KAYNAK))) bulunan.push(+k[1]);
  if (!bulunan.length) { uyusmaz.push(id + ': kodda katsayi bulunamadi'); continue; }
  const kotu = bulunan.filter(v => Math.abs(v - beklenen) > 1e-9);
  if (kotu.length) uyusmaz.push(id + ': aciklama ' + beklenen + ' ama kodda ' + JSON.stringify([...new Set(bulunan)]));
}
check('her item aciklamasindaki sayi kodun katsayisiyla ayni', uyusmaz.length === 0, uyusmaz);

// Ayni item icin farkli yerlerde FARKLI katsayi yazilmasin (BUILD ekrani ile
// dovus hesabi ayrisirsa oyuncu 'etkin hasar'i yanlis gorur).
const catlak = [];
for (const id of Object.keys(items)) {
  const kre = new RegExp('([\\d.]+)\\s*\\*\\s*itemLvl\\(\'' + id + '\'\\)', 'g');
  const s = new Set(); let k;
  while ((k = kre.exec(KAYNAK))) s.add(+k[1]);
  if (s.size > 1) catlak.push(id + ' -> ' + JSON.stringify([...s]));
}
check('bir itemin katsayisi her yerde ayni', catlak.length === 0, catlak);

// ------------------------------------------------- 6) wrapFit fontu geri veriyor
// Metni sigdirmak icin ctx.font kucultuluyor; geri konmazsa SONRAKI yazi kendi
// fontunu ayarlamadigi anda o kucuk puntoyla cizilir.
{
  const i = KAYNAK.indexOf('function wrapFit');
  const govde = KAYNAK.slice(i, KAYNAK.indexOf('\n  }', i));
  check('wrapFit girdigi fontu geri veriyor',
    /const\s+oncekiFont\s*=\s*ctx\.font/.test(govde) && /ctx\.font\s*=\s*oncekiFont/.test(govde),
    govde.slice(0, 120));
}

console.log('\n==== CIZIM/ANIMASYON: ' + pass + ' PASS, ' + fail + ' FAIL ====');
process.exit(fail ? 1 : 0);
