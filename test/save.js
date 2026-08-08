// EMBER — KAYIT DAYANIKLILIGI (bozuk/eksik/eski kayitla acilis)
//
// NEDEN VAR: harness.js'te "bozuk JSON cokme yapmaz" diye bir satir vardi ve
// kosulu KOSULSUZ `true` idi — hicbir sey olcmuyordu. Kayit onarimi (onar())
// gercekten calisiyor mu, ancak main.js'i BOZUK localStorage ile YENIDEN
// yukleyerek anlasilir. Burada her senaryo icin main.js bastan degerlendiriliyor.
//   node test/save.js
const fs = require('fs');
const path = require('path');
{ let t = 20260808; Math.random = () => { t = (t * 1103515245 + 12345) & 0x7fffffff; return t / 0x7fffffff; }; }
global.devicePixelRatio = 1; global.innerWidth = 1280; global.innerHeight = 720;
global.requestAnimationFrame = () => 0;
if (typeof performance === 'undefined') global.performance = { now: () => Date.now() };
let storage = {};
global.localStorage = { getItem: k => (k in storage ? storage[k] : null), setItem: (k, v) => { storage[k] = String(v); }, removeItem: k => { delete storage[k]; } };
function makeCtx(c) {
  return new Proxy({}, {
    get(t, p) {
      if (Object.prototype.hasOwnProperty.call(t, p)) return t[p];
      if (p === 'measureText') return () => ({ width: 10 });
      if (p === 'createRadialGradient' || p === 'createLinearGradient') return () => ({ addColorStop() {} });
      if (p === 'canvas') return c;
      return () => {};
    },
    set(t, p, v) { t[p] = v; return true; }
  });
}
function makeCanvas() {
  const c = { width: 300, height: 150, style: {}, addEventListener() {}, removeEventListener() {}, toDataURL: () => 'data:,' };
  c.getContext = () => makeCtx(c);
  return c;
}
const gc = makeCanvas();
global.addEventListener = () => {}; global.removeEventListener = () => {};
global.Event = class { constructor(t) { this.type = t; } preventDefault() {} };
global.AudioContext = class { constructor() { this.state = 'suspended'; this.currentTime = 0; this.destination = {}; } resume() {} createOscillator() { return { type: '', frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {}, start() {}, stop() {}, set onended(f) {} }; } createGain() { return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} }; } createDynamicsCompressor() { return { threshold: { setValueAtTime() {} }, knee: { setValueAtTime() {} }, ratio: { setValueAtTime() {} }, attack: { setValueAtTime() {} }, release: { setValueAtTime() {} }, connect() {} }; } };
global.document = { getElementById: () => gc, createElement: () => makeCanvas(), fonts: { load() {}, check() { return true; }, ready: Promise.resolve(), forEach() {} }, styleSheets: [], addEventListener() {}, hidden: false };
global.Image = class { set src(v) {} };
global.window = globalThis;

const KOK = path.join(__dirname, '..');
const LANG = fs.readFileSync(path.join(KOK, 'assets/lang.js'), 'utf8');
const SRC = fs.readFileSync(process.env.EMBER_SRC || path.join(KOK, 'main.js'), 'utf8');
eval(LANG);

let pass = 0, fail = 0;
function check(name, cond, extra) {
  const ok = !!cond;
  ok ? pass++ : fail++;
  console.log((ok ? 'PASS' : 'FAIL') + '  ' + name + (extra !== undefined && !ok ? '  << ' + JSON.stringify(extra) : ''));
}
// Verilen localStorage icerigiyle oyunu SIFIRDAN yukle. Cokerse hata doner.
function yukle(kayit) {
  storage = Object.assign({}, kayit);
  global.window.__ember = undefined;
  const uyari = console.warn; console.warn = () => {};
  try { eval(SRC); } catch (e) { console.warn = uyari; return { hata: String(e && e.message || e) }; }
  console.warn = uyari;
  const E = global.window.__ember;
  if (!E) return { hata: '__ember tanimlanmadi' };
  // Bir kare ciz: cizim yolunda da patlamamali
  E.step(2, 1 / 60);
  return { E, s: E.state(), kayit: JSON.parse(storage.ember_meta || 'null') };
}
// Oyun ACILDIKTAN sonra kaydi diske yazdir (onarilmis hali gorunsun)
function yaz(E) { E.cheat.gold(0); return JSON.parse(storage.ember_meta || 'null'); }

console.log('--- 1) tamamen bos localStorage ---');
{
  const r = yukle({});
  check('bos kayitla aciliyor', !r.hata, r.hata);
  check('varsayilan altin 0', r.E && r.E.state().gold === 0, r.s && r.s.gold);
  check('varsayilan karakterler acik', r.E && r.E.state().char === 'ember', r.s && r.s.char);
}

console.log('--- 2) BOZUK JSON (yedek de yok) ---');
{
  const r = yukle({ ember_meta: '{bu gecerli json degil' });
  check('bozuk JSON ile aciliyor (cokme yok)', !r.hata, r.hata);
  check('varsayilana donuldu', r.E && r.E.state().gold === 0, r.s && r.s.gold);
}

console.log('--- 3) ANA kayit bozuk, YEDEK saglam -> yedekten donus ---');
{
  const yedek = JSON.stringify({ gold: 12345, name: 'Yedekli', chars: ['ember'], selChar: 'ember', v: 2 });
  const r = yukle({ ember_meta: '@@@bozuk@@@', ember_meta_bak: yedek });
  check('yedekten donuldu (altin korundu)', r.E && r.E.state().gold === 12345, r.s && r.s.gold);
  check('yedekten donuldu (isim korundu)', r.E && yaz(r.E).name === 'Yedekli', r.E && yaz(r.E).name);
}

console.log('--- 4) TIPLERI YANLIS alanlar onarilir ---');
{
  const kotu = JSON.stringify({
    gold: 'çok para', name: 42, chars: 'hepsi', selChar: 'olmayan_karakter',
    stats: 'yok', perks: { p_hp: 9999, olmayan_perk: 3 }, board: 'liste degil',
    skills: null, loadout: { a: 1 }, shapes: 5, colors: 'mavi',
    settings: 'ayar yok', skin: null, v: 2
  });
  const r = yukle({ ember_meta: kotu });
  check('tip bozuklugu ile aciliyor', !r.hata, r.hata);
  const m = r.E && yaz(r.E);
  check('altin sayiya donduruldu', m && m.gold === 0, m && m.gold);
  check('isim varsayilana dondu', m && typeof m.name === 'string' && m.name.length > 0, m && m.name);
  check('karakter listesi onarildi', m && Array.isArray(m.chars) && m.chars.length >= 1, m && m.chars);
  check('secili karakter gecerli', m && m.chars.indexOf(m.selChar) >= 0, m && [m.selChar, m.chars]);
  check('perk tavani asilamiyor (p_hp<=8)', m && m.perks.p_hp <= 8, m && m.perks);
  check('bilinmeyen perk silindi', m && m.perks.olmayan_perk === undefined, m && m.perks);
  check('istatistikler nesneye donduruldu', m && m.stats && typeof m.stats.games === 'number', m && m.stats);
  check('sıralama listesi diziye donduruldu', m && Array.isArray(m.board), m && m.board);
  check('ayarlar nesneye donduruldu', m && m.settings && typeof m.settings.master === 'number', m && m.settings);
  check('yetenek yuvasi diziye donduruldu', m && Array.isArray(m.loadout), m && m.loadout);
  // Cizim de patlamamali (bozuk skin/settings ile HUD ve menu)
  check('bozuk kayitla cizim hatasi yok', r.E && r.E.errors().count === 0, r.E && r.E.errors());
}

console.log('--- 5) SACMA sayilar kirpilir ---');
{
  const r = yukle({ ember_meta: JSON.stringify({
    gold: -999999, stats: { play: -5, games: 1e30, bestScore: NaN, bestLevel: -3, kills: 'cok' },
    chars: ['ember'], selChar: 'ember', v: 2 }) });
  const m = r.E && yaz(r.E);
  check('negatif altin 0lanir', m && m.gold >= 0, m && m.gold);
  check('negatif sure 0lanir', m && m.stats.play >= 0, m && m.stats);
  check('bestLevel en az 1', m && m.stats.bestLevel >= 1, m && m.stats);
  check('NaN skor 0lanir', m && m.stats.bestScore === 0, m && m.stats);
  check('metin kesim 0lanir', m && m.stats.kills === 0, m && m.stats);
}

console.log('--- 6) ESKI SURUM gecisleri ---');
{
  // eski para birimi 'kor' + eski sekil skinleri (star/crystal)
  const r = yukle({ ember_meta: JSON.stringify({
    kor: 4000, shapes: ['ember', 'star', 'crystal'], skin: { shape: 'star', color: '#ffb347' },
    chars: ['ember'], selChar: 'ember' }) });
  const m = r.E && yaz(r.E);
  check('kor -> gold gecisi', r.E && r.E.state().gold === 4000, r.E && r.E.state().gold);
  check('star -> ring gecisi', m && m.shapes.indexOf('ring') >= 0, m && m.shapes);
  check('crystal -> runes gecisi', m && m.shapes.indexOf('runes') >= 0, m && m.shapes);
  check('secili sekil gecerli', m && ['ember', 'ring', 'comet', 'runes'].indexOf(m.skin.shape) >= 0, m && m.skin);
}

console.log('--- 7) COK BUYUK sıralama listesi kirpilir ---');
{
  const board = [];
  for (let i = 0; i < 500; i++) board.push({ n: 'x', s: i, t: i, l: 1, k: 0, d: 0 });
  const r = yukle({ ember_meta: JSON.stringify({ board, chars: ['ember'], selChar: 'ember', v: 2 }) });
  const m = r.E && yaz(r.E);
  check('sıralama listesi 50 ile sinirli', m && m.board.length <= 50, m && m.board.length);
}

console.log('--- 8) SAHIP OLUNMAYAN karakter secili ---');
{
  const r = yukle({ ember_meta: JSON.stringify({ chars: ['ember'], selChar: 'doctor', gold: 10, v: 2 }) });
  const m = r.E && yaz(r.E);
  check('kilitli karakter secili kalamaz', m && m.chars.indexOf(m.selChar) >= 0, m && [m.selChar, m.chars]);
}

console.log('--- 9) kayit yazma KESILSE bile bir sonraki acilis calisir ---');
{
  // Yarim yazilmis JSON: gercek hayatta sekme kapanirken oluyor
  const r = yukle({ ember_meta: '{"gold":500,"name":"Yar', ember_meta_bak: JSON.stringify({ gold: 500, name: 'Saglam', chars: ['ember'], selChar: 'ember', v: 2 }) });
  check('yarim yazim yedekle kurtariliyor', r.E && r.E.state().gold === 500, r.E && r.E.state().gold);
}

console.log('--- 10) onarilmis kayit TEKRAR yuklenebilir (dongu kararli) ---');
{
  const r1 = yukle({ ember_meta: JSON.stringify({ gold: 'x', perks: { p_hp: 99 }, chars: 3, v: 2 }) });
  const onarilmis = r1.E && yaz(r1.E);
  const r2 = yukle({ ember_meta: JSON.stringify(onarilmis) });
  const m2 = r2.E && yaz(r2.E);
  check('onarilmis kayit ikinci acilista degismiyor',
    JSON.stringify(onarilmis) === JSON.stringify(m2),
    { bir: onarilmis && onarilmis.perks, iki: m2 && m2.perks });
}

console.log('\n==== KAYIT: ' + pass + ' PASS, ' + fail + ' FAIL ====');
process.exit(fail ? 1 : 0);
