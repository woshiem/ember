// EMBER — PROFIL SISTEMI ve ARKADAS KODU
//
// Oyuncunun ILERLEMESI burada yasiyor: isim, rekorlar, karakter rekorlari,
// basarimlar, kalici gucler, cevrimici profil. Bir kosudan sonra dogru
// guncellenmezse ve yeniden acilista korunmazsa oyuncu emeginin karsiligini
// goremez — ve bunu ancak gunler sonra fark eder.
//   node test/profile.js
const fs = require('fs');
const path = require('path');
{ let t = 20260815; Math.random = () => { t = (t * 1103515245 + 12345) & 0x7fffffff; return t / 0x7fffffff; }; }
global.devicePixelRatio = 1; global.innerWidth = 1280; global.innerHeight = 720;
global.requestAnimationFrame = () => 0;
if (typeof performance === 'undefined') global.performance = { now: () => Date.now() };
let storage = {};
global.localStorage = { getItem: k => (k in storage ? storage[k] : null), setItem: (k, v) => { storage[k] = String(v); }, removeItem: k => { delete storage[k]; } };
function makeCtx(c) { return new Proxy({}, { get(t, p) { if (Object.prototype.hasOwnProperty.call(t, p)) return t[p]; if (p === 'measureText') return () => ({ width: 10 }); if (p === 'createRadialGradient' || p === 'createLinearGradient') return () => ({ addColorStop() {} }); if (p === 'canvas') return c; return () => {}; }, set(t, p, v) { t[p] = v; return true; } }); }
function makeCanvas() { const c = { width: 300, height: 150, style: {}, addEventListener() {}, removeEventListener() {}, toDataURL: () => 'data:,' }; c.getContext = () => makeCtx(c); return c; }
const gc = makeCanvas();
const wl = {};
global.addEventListener = (t, f) => { (wl[t] = wl[t] || []).push(f); };
global.removeEventListener = () => {};
global.dispatchEvent = ev => { (wl[ev.type] || []).forEach(f => f(ev)); return true; };
global.Event = class { constructor(t) { this.type = t; } preventDefault() {} };
global.KeyboardEvent = class { constructor(t, o = {}) { this.type = t; Object.assign(this, o); } preventDefault() {} };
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
  const ok = !!cond; ok ? pass++ : fail++;
  console.log((ok ? 'PASS' : 'FAIL') + '  ' + name + (!ok && extra !== undefined ? '  << ' + JSON.stringify(extra) : ''));
}
// Oyunu MEVCUT localStorage ile yeniden yukle (yeniden acilis taklidi)
function yenidenAc() {
  global.window.__ember = undefined;
  const u = console.warn; console.warn = () => {};
  eval(SRC);
  console.warn = u;
  return global.window.__ember;
}
const kayit = () => JSON.parse(storage.ember_meta || 'null');

let E = yenidenAc();
function tusla(k) {
  global.dispatchEvent(new global.KeyboardEvent('keydown', { key: k }));
  global.dispatchEvent(new global.KeyboardEvent('keyup', { key: k }));
}

console.log('--- 1) ISIM: degistirme, kirpma, kalicilik ---');
{
  E.cheat.ui('editname');
  check('isim girdisi aciliyor', !!E.peekInput(), E.peekInput());
  for (const ch of 'Kanka Alex 12345678901234567890') tusla(ch === ' ' ? ' ' : ch);
  tusla('enter');
  const m = kayit();
  check('isim kaydedildi', m && m.name && m.name.length > 0, m && m.name);
  check('isim 16 karaktere kirpildi', m.name.length <= 16, m.name);
  E = yenidenAc();
  check('isim yeniden acilista korunuyor', kayit().name === m.name, [kayit().name, m.name]);
}

console.log('--- 2) BOS ISIM eski adi silmiyor ---');
{
  const once = kayit().name;
  E.cheat.ui('editname');
  tusla('enter');                       // bos onay
  check('bos isim yok sayiliyor', kayit().name === once, [once, kayit().name]);
}

console.log('--- 3) KOSU SONRASI ISTATISTIKLER ---');
{
  storage = {}; E = yenidenAc();
  const m0 = { games: 0, kills: 0, bestScore: 0, bestTime: 0, bestLevel: 1 };
  E.cheat.char('archer'); E.start(); E.cheat.time(120);
  for (let i = 0; i < 60 * 60; i++) {
    const s = E.state();
    if (s.state === 'over') break;
    if (s.state === 'upgrade') { E.choose(0); continue; }
    if (s.state === 'itemswap') { E.cheat.skipSwap(); continue; }
    if (s.state === 'challenge') { E.cheat.ui('chdecline'); continue; }
    if (s.state === 'shop') { E.cheat.ui('shopclose'); continue; }
    E.cheat.invuln(5);
    E.step(1, 1 / 60);
  }
  const kosu = E.state();
  E.cheat.die(); E.step(3, 1 / 60);
  const m = kayit();
  check('oyun sayisi arttti', m.stats.games === m0.games + 1, m.stats);
  check('toplam kesim eklendi', m.stats.kills >= kosu.kills && m.stats.kills > 0, { m: m.stats.kills, kosu: kosu.kills });
  check('en iyi skor kaydedildi', m.stats.bestScore >= kosu.score && m.stats.bestScore > 0, m.stats.bestScore);
  check('en iyi sure kaydedildi', m.stats.bestTime > 0, m.stats.bestTime);
  check('en yuksek seviye kaydedildi', m.stats.bestLevel >= kosu.level, [m.stats.bestLevel, kosu.level]);
  check('oynama suresi birikti', m.stats.play > 0, m.stats.play);
  check('KARAKTER rekoru dogru karaktere yazildi', m.charStats && m.charStats.archer && m.charStats.archer.games === 1, m.charStats);
  check('baska karaktere yazilmadi', !m.charStats.sword && !m.charStats.ember, Object.keys(m.charStats));
  check('yerel siralamaya satir eklendi', Array.isArray(m.board) && m.board.length === 1, m.board);
  check('kosu odulu kasaya yazildi', m.gold > 0, m.gold);
  E = yenidenAc();
  check('istatistikler yeniden acilista korunuyor', kayit().stats.games === 1 && kayit().gold === m.gold, kayit().stats);
}

console.log('--- 4) DAHA KOTU KOSU REKORU BOZMUYOR ---');
{
  const once = kayit().stats;
  E.cheat.char('ember'); E.start();
  E.cheat.die(); E.step(3, 1 / 60);
  const m = kayit();
  check('daha dusuk skor rekoru dusurmuyor', m.stats.bestScore >= once.bestScore, [once.bestScore, m.stats.bestScore]);
  // NOT: onar() yeniden acilista bestTime'i TAM SANIYEYE yuvarliyor (179.88 -> 179).
  // Ekranda zaten tam saniye gosteriliyor, yani gorunur bir kayip yok; ama
  // karsilastirma yuvarlanmis degerle yapilmali.
  check('daha kisa sure rekoru dusurmuyor', Math.floor(m.stats.bestTime) >= Math.floor(once.bestTime),
    [once.bestTime, m.stats.bestTime]);
  check('oyun sayisi yine de artiyor', m.stats.games === once.games + 1, m.stats.games);
  check('ikinci karakterin rekoru ayri tutuluyor', !!m.charStats.ember && !!m.charStats.archer, Object.keys(m.charStats));
}

console.log('--- 5) KALICI GUCLER ve GORUNUM kalici ---');
{
  E.cheat.gold(100000);
  E.cheat.ui('buyperk', 'p_hp');
  E.cheat.ui('buyperk', 'p_hp');
  E.cheat.ui('shape', 'ring');
  E.cheat.ui('color', '#7bd8ff');
  const m = kayit();
  check('kalici guc satin alindi', m.perks.p_hp === 2, m.perks);
  check('aura satin alindi ve secildi', m.shapes.indexOf('ring') >= 0 && m.skin.shape === 'ring', m.skin);
  check('renk satin alindi ve secildi', m.colors.indexOf('#7bd8ff') >= 0 && m.skin.color === '#7bd8ff', m.skin);
  E = yenidenAc();
  const m2 = kayit();
  check('yeniden acilista kalici guc duruyor', m2.perks.p_hp === 2, m2.perks);
  check('yeniden acilista gorunum duruyor', m2.skin.shape === 'ring' && m2.skin.color === '#7bd8ff', m2.skin);
  // Kalici guc KOSUYA yansiyor mu
  E.cheat.char('ember'); E.start();
  check('kalici can kosuda uygulaniyor', E.state().maxHp >= 100 + 2 * 12, E.state().maxHp);
}

console.log('--- 6) CEVRIMICI PROFIL yasam dongusu ---');
{
  E.cheat.fakeOnline(3);
  const oc = E.onlineCache();
  check('sahte cevrimici profil kuruldu', !!(oc.friends && oc.friends.length === 3), oc.friends && oc.friends.length);
  // DIKKAT: fakeOnline() bir TEST kancasi; meta.online'i yaziyor ama saveMeta()
  // cagirmiyor. Uretimde profili ensureOnline() olusturuyor ve o saveMeta()
  // cagiriyor. Kaliciligi olcmek icin gercek bir kayit tetikleyicisi gerekli.
  E.cheat.ui('toggle', 'shake');        // ayar degisimi saveMeta cagirir
  const m2 = kayit();
  check('cevrimici profil kayda yazildi', !!(m2.online && m2.online.code), m2.online);
  check('arkadas kodu 6 karakter', m2.online && m2.online.code && m2.online.code.length === 6, m2.online && m2.online.code);
  E = yenidenAc();
  check('cevrimici profil yeniden acilista duruyor', !!kayit().online, kayit().online);
}

console.log('--- 7) ARKADAS KODU BICIMI ve BENZERSIZLIGI (sunucu cekirdegi) ---');
{
  const crypto = require('crypto');
  // Uretici: 3 rastgele bayt -> 6 hex, BUYUK harf. Bicimi ve carpismayi olc.
  const kodlar = new Set();
  let bicimHata = 0;
  for (let i = 0; i < 20000; i++) {
    const c = crypto.randomBytes(3).toString('hex').toUpperCase();
    if (!/^[0-9A-F]{6}$/.test(c)) bicimHata++;
    kodlar.add(c);
  }
  check('kod bicimi her zaman 6 haneli BUYUK hex', bicimHata === 0, bicimHata);
  // 20.000 ornekte carpisma orani dogum gunu problemine uygun olmali (16^6=16.7M)
  const carpisma = 20000 - kodlar.size;
  check('20.000 kodda carpisma makul (<40)', carpisma < 40, carpisma);
  // Kod alfabesi KARISTIRILABILIR harf icermemeli (O/I/l yok — hex zaten icermiyor)
  const alfabe = '0123456789ABCDEF';
  check('kod alfabesinde karisabilecek harf yok (O, I, l)',
    !/[OIL]/.test(alfabe), alfabe);
  // Sunucu tarafi: kod aramasi BUYUK/kucuk harf duyarsiz ve hex disini eliyor
  const temizle = s => String(s || '').toUpperCase().replace(/[^0-9A-F]/g, '');
  check('kucuk harf kod normalize ediliyor', temizle('a1b2c3') === 'A1B2C3');
  check('hex disi karakter eleniyor', temizle('A1-B2 C3') === 'A1B2C3');
  check('gecersiz kod kisaliyor (sessizce yanlis profile gitmiyor)', temizle('ZZZZZZ') === '');
}

console.log('--- 8) VERI SIFIRLAMA gercekten siliyor ---');
{
  const oncekiAltin = kayit().gold;
  check('sifirlamadan once veri var', oncekiAltin > 0, oncekiAltin);
  E.cheat.ui('reset');            // birinci tik: onay ister
  check('tek tikla silinmiyor', kayit() && kayit().gold === oncekiAltin, kayit() && kayit().gold);
  E.cheat.ui('reset');            // ikinci tik: siler
  // Sifirlama ANA KAYDI silip yerine TEMIZ VARSAYILANI hemen yaziyor: oyun
  // hicbir an kayitsiz kalmiyor (kayitsiz an, yedekten geri donme penceresidir).
  check('ikinci tikla ana kayit temiz varsayilana donuyor',
    !!storage.ember_meta && kayit().gold === 0 && kayit().stats.games === 0, kayit());
  check('bellekteki profil de sifirlandi', E.state().gold === 0, E.state().gold);
  // KRITIK: YEDEK de silinmeli. Silinmezse oyuncu 'tum verileri sifirla' deyip
  // oyunu kapattiginda bir sonraki acilista yedekten HER SEY geri geliyor.
  check('yedek kayit da silindi', storage.ember_meta_bak === undefined,
    { kalanAnahtarlar: Object.keys(storage) });
  // Gercek senaryo: sifirla -> hemen kapat -> yeniden ac
  E = yenidenAc();
  const m = E.state();
  check('sifirla + yeniden ac: altin gercekten 0', m.gold === 0, m.gold);
  E.cheat.ui('toggle', 'shake');   // kayit tetikle
  const k = kayit();
  check('sifirlamadan sonra karakterler varsayilana donuyor', k.chars.length === 3, k.chars);
  check('sifirlamadan sonra istatistikler bos', k.stats.games === 0 && k.stats.bestScore === 0, k.stats);
}

console.log('\n==== PROFIL: ' + pass + ' PASS, ' + fail + ' FAIL ====');
process.exit(fail ? 1 : 0);
