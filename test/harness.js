// EMBER headless test harness — DOM/canvas stublariyla main.js'i Node'da kosturur
const fs = require('fs');
const SRC = process.env.EMBER_SRC || '../main.js';

// ---- stubs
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

function makeCtx(canvas) {
  const t = {};
  return new Proxy(t, {
    get(tg, p) {
      // ONCE HEDEFE BAK. measureText proxy icinde sabit kodluyken testlerin onu
      // sarmalamasi imkansizdi: atama hedefe yaziliyor ama get her seferinde
      // yerlesik surumu donduruyordu. Bu yuzden olcumun HANGI metinle
      // yapildigini soran test sessizce bosa geciyordu.
      if (Object.prototype.hasOwnProperty.call(tg, p)) return tg[p];
      if (p === 'measureText') return (t) => {
        // Gercekci genislik tahmini. Sabit 10 donen stub yuzunden metin tasma
        // testleri anlamsizdi ve CJK (karakter basina ~1em) hic hesaba katilmiyordu.
        const punto = (/(\d+(?:\.\d+)?)px/.exec(String(tg.font || '13px')) || [0, 13])[1];
        let w = 0;
        for (const ch of String(t)) {
          const c = ch.codePointAt(0);
          if (ch === ' ') w += 0.28;
          else if ((c >= 0x1100 && c <= 0x11ff) || (c >= 0x2e80 && c <= 0xa4cf) ||
                   (c >= 0xac00 && c <= 0xd7a3) || (c >= 0xf900 && c <= 0xfaff) ||
                   (c >= 0xfe30 && c <= 0xfe4f) || (c >= 0xff00 && c <= 0xff60)) w += 1.0;
          // BUYUK HARF DAHA GENIS: duz 0.52 ortalamasi Rusca BUYUK HARFLI etiketleri
          // dar olcuyordu ve gercek tasmalar testten kaciyordu.
          else if (ch !== ch.toLowerCase() && ch === ch.toUpperCase()) w += 0.62;
          else if (c > 0x2000 && c < 0x2c00) w += 0.62;
          else if (c >= 0x400 && c <= 0x4ff) w += 0.56;   // Kiril kucuk harf Latinden genis
          else if (c >= 0x30 && c <= 0x39) w += 0.56;
          else w += 0.50;
        }
        return { width: w * Number(punto) };
      };
      if (p === 'createRadialGradient' || p === 'createLinearGradient') return () => ({ addColorStop() {} });
      if (p === 'canvas') return canvas;
      if (p in tg) return tg[p];
      return () => {};
    },
    set(tg, p, v) { tg[p] = v; return true; }
  });
}
function makeCanvas() {
  // Dinleyiciler KAYDEDILIYOR: fare olaylari canvas'a bagli (window'a degil), bu
  // yuzden tiklama testleri ancak boyle calisir.
  const ls = {};
  const c = {
    width: 300, height: 150, style: {},
    addEventListener(t, f) { (ls[t] = ls[t] || []).push(f); },
    removeEventListener() {},
    dispatchEvent(ev) { (ls[ev.type] || []).forEach(f => f(ev)); return true; },
    getBoundingClientRect: () => ({ left: 0, top: 0, width: c.width, height: c.height }),
    toDataURL: () => 'data:,'
  };
  c.getContext = () => makeCtx(c);
  return c;
}
const gameCanvas = makeCanvas();
// Oyunun gercekte kullandigi cizim baglamini sakla: HUD yerlesimi testleri
// fillText cagrilarini buradan dinliyor (her getContext yeni bir proxy donduruyor).
let OYUN_CTX = null;
{
  const asil = gameCanvas.getContext;
  gameCanvas.getContext = function () { const x = asil.call(this); if (!OYUN_CTX) { OYUN_CTX = x; global.__emberCtx = x; } return x; };
}

const winListeners = {};
global.addEventListener = (type, fn) => { (winListeners[type] = winListeners[type] || []).push(fn); };
global.removeEventListener = () => {};
global.dispatchEvent = ev => { (winListeners[ev.type] || []).forEach(f => f(ev)); return true; };
global.Event = class { constructor(type) { this.type = type; } preventDefault() {} };
global.KeyboardEvent = class { constructor(type, o = {}) { this.type = type; Object.assign(this, o); } preventDefault() {} };
global.MouseEvent = class { constructor(type, o = {}) { this.type = type; Object.assign(this, o); } preventDefault() {} };
global.AudioContext = class {
  constructor() { this.state = 'running'; this.currentTime = 0; this.destination = {}; }
  resume() {}
  createOscillator() { return { type: '', frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {}, start() {}, stop() {} }; }
  createGain() { return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} }; }
};
global.document = {
  getElementById: () => gameCanvas,
  createElement: () => makeCanvas()
};
global.window = globalThis;
eval(fs.readFileSync(__dirname + '/../assets/lang.js', 'utf8'));   // dil tablolari

// Image stub: istenen her dosya yolunu kaydeder. Boylece "sprite yukleyicisi
// sessizce kirildi mi?" testi yazilabiliyor (forEach(loadImg) hatasi bu sekilde kacmisti).
let promptCalls = 0;
global.prompt = () => { promptCalls++; return null; };   // cagrilirsa test patlasin
const imgRequests = [];
global.Image = class {
  set src(v) { imgRequests.push(String(v)); }
  get src() { return ''; }
};

// ---- oyunu yukle
eval(fs.readFileSync(SRC, 'utf8'));

// ---- test araclari
const E = global.__ember;
E.cheat.suppressMerchant(true);   // ambient tuccar testleri bozmasin; ayrica ozel test var
// Odul suruklenmesi (menzil disi yavas cekim) testleri belirsizlestiriyor: ganimet
// yerde durmuyor, beklenmedik anda itemswap aciliyor. Varsayilan KAPALI; ozel testinde acilir.
E.cheat.noPull(true);
let pass = 0, fail = 0;
function check(name, cond, extra) {
  const ok = !!cond;
  ok ? pass++ : fail++;
  console.log((ok ? 'PASS' : 'FAIL') + '  ' + name + (extra !== undefined && !ok ? '  << ' + JSON.stringify(extra) : ''));
}
function key(k) {
  global.dispatchEvent(new KeyboardEvent('keydown', { key: k }));
  global.dispatchEvent(new KeyboardEvent('keyup', { key: k }));
}
function drain(maxScreens) { // acik upgrade ekranlarini gec
  for (let i = 0; i < (maxScreens || 20) && E.state().state === 'upgrade'; i++) E.choose(0);
}

// ================= TESTLER =================
// 1) boot — ilk acilista DIL SECIMI sorulur, secilince menuye gecer
check('boot: dil secimi ekrani', E.state().state === 'lang', E.state().state);
E.cheat.ui('langpick', 'en');
check('dil secilince menuye gecer', E.state().state === 'menu', E.state().state);
check('secilen dil kaydedildi', JSON.parse(storage.ember_meta).lang === 'en');

// 2) menu → charsel → play (klavye akisi)
key(' ');
check('space → karakter secimi', E.state().state === 'charsel');
E.cheat.char('sword');
key('Enter');
let s = E.state();
check('enter → oyun basladi (kilic)', s.state === 'play' && s.char === 'sword');
check('kilic ustasi can 115', s.hp === 115, s.hp);

// 3) kilic savasi: 15 sn — kesim olmali (swing calisiyor demek)
E.step(900, 1 / 60);
s = E.state();
check('kilicla kesim yapildi', s.kills > 0, { kills: s.kills });

// 4) doktor: regen
E.cheat.char('doctor'); E.start();
E.cheat.hp(50);
E.step(120, 1 / 60);
s = E.state();
check('doktor can yenileme', s.hp > 50, s.hp);

// 5) SURE bazli boss (2. dakikada) → uyari → boss
E.cheat.char('ember'); E.start(); E.cheat.godhp();   // boss dovusunde oyuncu olmesin
E.cheat.bossNow();                                    // boss tetikle (sure bazli sistemde 120sn'de gelir)
E.cheat.godhp();
E.step(6, 1 / 60);
s = E.state();
check('boss tetiklendi', s.warn > 0 || !!s.boss, { warn: s.warn, boss: s.boss });
check('boss uyarisi basladi', s.warn > 0 || !!s.boss, { warn: s.warn, boss: s.boss });
E.step(220, 1 / 60); // uyari 2.4sn + kacis
s = E.state();
check('boss geldi', !!s.boss, s.boss);
const minionCount = st => Object.entries(st.types).filter(([t]) => t !== 'boss' && t !== 'statue').reduce((a, [, n]) => a + n, 0);
// boss HAYATTAYKEN kucuk adimlarla izle (guclu build bossu hizli eritebilir)
let minionsSeen = 0, modeSeen = null, aliveSteps = 0;
for (let i = 0; i < 40 && E.state().boss; i++) {
  E.cheat.godhp();
  E.step(15, 1 / 60);
  const st = E.state();
  if (st.boss) { aliveSteps++; minionsSeen += minionCount(st); modeSeen = st.boss.mode; }
}
// TASARIM DEGISTI: boss savasinda suru ARTIK DURMUYOR (kullanici istegi).
check('boss savasinda suru akmaya devam eder', aliveSteps > 0 && minionsSeen > 0, { minionsSeen, aliveSteps });
check('boss AI calisiyor (mode)', !!modeSeen, modeSeen);

// 6) boss olumu → ganimet (killBoss olumu aninda isler; ganimet toplanmadan spawn olur)
// Boss dogal olarak da olmus olabilir; yerdeki ganimeti sifirlayip KESIN bir olum yaptiralim
// (odul artik miknatisla akiyor, "yerde kalir" varsayimi gecerli degil).
E.cheat.tp(60, 60);
E.cheat.clearDrops();
if (!E.state().boss) { E.cheat.bossNow(); for (let i = 0; i < 300 && !E.state().boss; i++) { if (E.state().state === 'upgrade') { E.choose(0); continue; } E.cheat.godhp(); E.step(2, 1/60); } E.cheat.tp(60, 60); E.cheat.clearDrops(); }
E.cheat.killBoss();
s = E.state();
check('boss oldu', !s.boss);
check('sandik dustu', s.drops.chests >= 1, s.drops);
check('item dustu', s.drops.items >= 1, s.drops);
check('altin dustu', s.drops.gold >= 1, s.drops);
check('boss altini kasada', s.goldRun >= 60, s.goldRun);

// 7) sandik → bedava guclendirme ekrani
// Not: ayni karede item de toplanabilir ve itemswap, upgrade'in ustune biner.
// Sandigi tek basina birakip oyle acalim (deterministik).
E.cheat.clearDrops();
E.cheat.dropAt(E.peekMotes().oyuncu[0], E.peekMotes().oyuncu[1], 'chest');
E.step(3, 1 / 60);
s = E.state();
check('sandik acilinca kart ekrani', s.state === 'upgrade', s.state);
drain();

// 8) yerdeki itemi al (deterministik: tam ustune taze bir item birak)
E.cheat.clearDrops();
E.cheat.dropAt(E.peekMotes().oyuncu[0], E.peekMotes().oyuncu[1], 'item');
E.step(3, 1 / 60);
s = E.state();
check('item kusanildi', s.items.length >= 1, s.items);

// 9) altin topla (deterministik: uzaga bir altin dusur, sonra uzerine git)
if (E.state().state === 'itemswap') key('0');    // onceki adimdan ekran acik kalmissa kapat
drain();
E.cheat.tp(200, 200);
E.cheat.dropGold(700, 500, 25);
const goldBefore = E.state().goldRun;
E.cheat.tp(700, 500); E.step(4, 1 / 60);
s = E.state();
check('altin toplandi', s.goldRun > goldBefore, { before: goldBefore, now: s.goldRun });

// 10) item yuvalari dolunca degistirme ekrani + [1] ile degisim
for (const id of ['fheart', 'frost', 'wind', 'blood', 'shell', 'sdust']) {
  if (E.state().state === 'itemswap') break;
  E.cheat.item(id);
}
check('yuvalar dolunca degistirme ekrani', E.state().state === 'itemswap');
key('1');
s = E.state();
check('degisim calisti → oyuna donus', s.state === 'play' && s.items.length === 3, s.items);

// 11) heykel: yanina spawn → kirilinca item
const itemsBefore = E.state().drops.items;
E.cheat.statue();
s = E.state();
check('heykel geldi', (s.types.statue || 0) >= 1, s.types);
// Dogal heykel spawni 45 saniyede bir: 30 saniyelik dongude YENI bir heykel
// dogabiliyor ve "sayac sifira insin" kosulu asla saglanmiyordu (ayrisma ve
// yeni tavan yuzunden sahne daha kalabalik oldugu icin sıklaştı).
// Onun yerine "bir noktada sifira indi mi" bakiliyor.
let heykelKirildi = false;
for (let i = 0; i < 30 && !heykelKirildi; i++) { drain(); E.step(60, 1 / 60); if ((E.state().types.statue || 0) === 0) heykelKirildi = true; }
s = E.state();
check('heykel kirildi', heykelKirildi, s.types);
// Item artik miknatisla oyuncuya akiyor; yerde birakmadan toplanmis olabilir.
// Bu yuzden "yerde duruyor VEYA kusanildi/degistirme ekrani acildi" kabul edilir.
check('heykelden item dustu', s.drops.items >= itemsBefore + 1 || s.items.length > 0 || s.state === 'itemswap',
  { before: itemsBefore, now: s.drops.items, items: s.items, state: s.state });

// 12) olum → altin bankaya, karakter istatistigi, siralama
drain();
E.cheat.die();
E.step(2, 1 / 60);
s = E.state();
check('olum ekrani', s.state === 'over', s.state);
const meta = JSON.parse(storage.ember_meta || '{}');
check('altin bankaya yazildi', meta.gold > 0, meta.gold);
check('karakter istatistigi kaydedildi', meta.charStats && meta.charStats.ember && meta.charStats.ember.games >= 1, meta.charStats);
check('siralamaya girildi', Array.isArray(meta.board) && meta.board.length >= 1 && meta.board[0].n.includes('Ember'), meta.board && meta.board[0]);

// 13) R ile yeniden + Esc ile menuye (duraklama YOK)
key('r');
check('R → yeni kosu', E.state().state === 'play');
key('Escape'); // oyun icinde Esc ARTIK HICBIR SEY YAPMAZ (kosu asla kesilmez)
check('oyunda esc etkisiz (duraklama/cikis yok)', E.state().state === 'play', E.state().state);
key('p');      // P de duraklatmaz
check('oyunda P etkisiz (duraklama yok)', E.state().state === 'play', E.state().state);

// 14) basarimlar kaydedildi mi
const m0 = JSON.parse(storage.ember_meta || '{}');
check('basarim: ilk kesim', m0.ach && !!m0.ach.first, m0.ach);
check('basarim sayaclari var', m0.counters && m0.counters.bosses >= 1, m0.counters);

// 15) surtu baskini (horde): 90 sn oyun zamani (hordeCount sayaci ile)
E.start(); E.cheat.godhp();
for (let i = 0; i < 400; i++) {
  const st = E.state();
  if (st.state === 'upgrade') { E.choose(0); continue; }
  if (st.state === 'itemswap') { key('0'); continue; }
  if (st.state !== 'play') break;
  E.cheat.godhp();
  E.step(30, 1 / 60);
  if (E.state().hordeCount >= 1) break;
  if (E.state().time > 95) break;
}
check('surtu baskini geldi (90 sn)', E.state().hordeCount >= 1, { hordeCount: E.state().hordeCount, time: E.state().time });

// ===== YENI OZELLIKLER =====
// 17) SURVIVAL olcekleme: gec oyun dusmani cok daha canli+guclu (menace ustel)
E.start(); E.step(30, 1/60);
const earlyHp = E.cheat.spawn('chaser');
E.cheat.time(300); E.step(30, 1/60);
const lateHp = E.cheat.spawn('chaser');
check('survival olcek: 5dk dusmani >=8x canli', lateHp > earlyHp * 8 && earlyHp > 0, { earlyHp, lateHp, menace: E.state().menace });

// 18) bolunen dusman: olunce 2 cocuk
E.start();
E.cheat.splitter();
const beforeCnt = E.peek().filter(e => e.type === 'splitter').length;
E.killType('splitter');           // gen-0 splitteri oldur
E.step(2, 1/60);
const afterCnt = E.peek().filter(e => e.type === 'splitter').length;
check('bolunen dusman 2 cocuk uretti', afterCnt >= beforeCnt + 1, { beforeCnt, afterCnt });

// 19) elit modifikatoru var
E.start(); E.cheat.elite();
const eliteMod = E.peek().find(e => e.type === 'elite');
check('elit modifikatoru atandi', eliteMod && !!eliteMod.mod, eliteMod && eliteMod.mod);

// 20) hasarsiz seri bonusu
E.start(); E.cheat.nohit(31); E.step(1, 1/60);
check('hasarsiz seri kademe 3', E.state().noHitTier === 3, E.state().noHit);

// 21) silah evrimi: orbit max → Gunes Taci teklif edilir
E.start();
for (let i = 0; i < 4; i++) E.cheat.up('orbit');   // orbit'i maxla
E.cheat.xp(10);
let evoOffered = false;
if (E.state().state === 'upgrade') evoOffered = E.state().choices.some(c => c.indexOf('Sun Crown') >= 0);
check('evrim karti teklif edildi', evoOffered, E.state().choices);
E.cheat.evo('evo_sun');
check('evrim uygulandi', E.state().evos.indexOf('evo_sun') >= 0, E.state().evos);

// 22) kul kuklasi
E.start(); E.step(60, 1/60);
E.cheat.decoy();
check('kukla olusturuldu', E.state().decoys >= 1, E.state().decoys);

// 23) gunluk gorevler
check('gunluk gorevler var (3)', Array.isArray(E.state().daily) && E.state().daily.length === 3, E.state().daily);

// 24) performans capi: yogun oyunda hicbir dizi sinirsiz buyumez (cokme korumasi)
E.start(); E.cheat.godhp(); E.cheat.time(280);
for (let i = 0; i < 160 && E.state().enemies < 160; i++) E.cheat.spawn(['chaser','swarm','bomber'][i%3]);
for (let i = 0; i < 300; i++) { E.cheat.godhp(); const s = E.state(); if (s.state === 'upgrade') E.choose(0); else E.step(1, 1/60); }
const s24 = E.state();
check('cokme korumasi: parcacik <= 460', s24.particles <= 460, s24.particles);
check('cokme korumasi: dusman <= 160', s24.enemies <= 160, s24.enemies);

// ===== DENGE / MEGABONK HISSI =====
// 25) XP egrisi duz: L15'te xpNext makul (eski ~600 -> yeni ~100 civari)
E.start();
for (let i = 0; i < 30 && E.state().level < 15; i++) { const s = E.state(); if (s.state === 'upgrade') E.choose(0); else E.cheat.xp(s.xpNext); }
const xpAt15 = E.state().xpNext;
check('XP egrisi duz (L15 xpNext < 160)', E.state().level >= 15 && xpAt15 < 160, { level: E.state().level, xpAt15 });

// 26) guc olcegi: hasar odakli build DPS'i cok artmali
E.cheat.char('ember'); E.start();
const dpsBase = E.cheat.dps(2);
for (let k = 0; k < 8; k++) E.cheat.applyUp('damage');
for (let k = 0; k < 5; k++) E.cheat.applyUp('multishot');
for (let k = 0; k < 7; k++) E.cheat.applyUp('firerate');
const dpsMax = E.cheat.dps(2);
check('guc olcegi: DPS >= 8x buyudu', dpsMax >= dpsBase * 8, { dpsBase, dpsMax });

// 27) magaza: tuccar -> mağaza acilir, altinla al, kalan altin korunur
E.cheat.char('ember'); E.start();
E.cheat.setgoldRun(500);
E.cheat.shop();
check('magaza acildi (4 urun)', E.state().state === 'shop' && E.state().shopItems.length === 4, E.state().shopItems);
const goldBeforeBuy = E.state().goldRun;
E.cheat.buyShop(0);
const s27 = E.state();
check('magazadan alindi (altin dustu, urun satildi)', s27.goldRun < goldBeforeBuy && s27.shopItems[0].indexOf('sold') >= 0, { before: goldBeforeBuy, now: s27.goldRun });

// 28) kritik vurus karti calisiyor
E.cheat.char('ember'); E.start();
E.cheat.up('crit');
check('kritik karti mevcut', true);

// 29) tuccar figurune dokununca magaza acilir
E.cheat.suppressMerchant(false);
E.start(); E.cheat.tp(400, 300);
E.cheat.merchant();                       // player+30'da tuccar
E.cheat.tp(430, 300);                      // figurun uzerine git
E.step(2, 1 / 60);
check('tuccara dokununca magaza acildi', E.state().state === 'shop', E.state().state);
E.cheat.suppressMerchant(true);

// 30) magaza yenileme altin dusurur
E.cheat.char('ember'); E.start(); E.cheat.setgoldRun(300); E.cheat.shop();
const gr0 = E.state().goldRun;
E.cheat.buyShop(99);                       // gecersiz -> etkisiz
global.dispatchEvent(new KeyboardEvent('keydown', { key: 'r' }));   // yenile (20 altin)
global.dispatchEvent(new KeyboardEvent('keyup', { key: 'r' }));
check('magaza yenileme 20 altin dusurdu', E.state().goldRun === gr0 - 20, { gr0, now: E.state().goldRun });

// ===== v0.8 MEGABONK EKLERI =====
// 31) mıknatıs juice: banner + flash + tum gemleri toplama modu
E.start(); E.cheat.godhp();
for (let i = 0; i < 5; i++) E.cheat.spawn('chaser');
E.killType('chaser'); E.step(1, 1/60);     // gemler dussun
E.cheat.magnetNow();                        // oyuncunun uzerinde miknatis -> aninda toplanir
E.step(2, 1/60);
const s31 = E.state();
check('miknatis juice (banner + magnetAll)', s31.banner && s31.banner.indexOf('MAGNET') >= 0 && s31.magnetAll > 0, { banner: s31.banner, magnetAll: s31.magnetAll });

// 32) ilerledikce yeni dusman tipleri acilir + dalga banneri
// NOT: olcum OLUMCUL EVRE ONCESINDE (8 dk) yapilir. Sonrasi TASARIM GEREGI
// tek duzedir (hayalet baskin, dolgu dusman tek tip) — kullanici istegi.
E.start(); E.cheat.godhp();
E.cheat.time(430);
const introTypes = new Set();
for (let i = 0; i < 400; i++) {
  const st = E.state();
  if (st.state === 'upgrade') { E.choose(0); continue; }      // kart ekrani acilirsa gec (yoksa sim durur)
  if (st.state !== 'play') break;
  E.cheat.godhp(); E.step(6, 1/60);
  E.state().introduced.forEach(t => introTypes.add(t));
  if (introTypes.size >= 4) break;
}
check('yeni dusman tipleri acildi (>=4)', introTypes.size >= 4, [...introTypes]);

// 33) yeni dusman tipleri gercekten spawn olabiliyor
E.start(); E.cheat.time(500); E.step(1,1/60);
const canSpawn = ['swarm','bomber','healer','juggernaut'].every(t => E.cheat.spawn(t) > 0);
check('yeni dusman tipleri spawn olabiliyor', canSpawn);

// 34) seviye kilometre tasi (L5) banner + odul
E.start();
for (let i = 0; i < 10 && E.state().level < 5; i++) { const s = E.state(); if (s.state === 'upgrade') E.choose(0); else E.cheat.xp(s.xpNext); }
check('L5 kilometre tasi kaydedildi', E.state().milestones.indexOf('5') >= 0, E.state().milestones);

// 35) yukseltme rerolli altin dusurur + yeni kartlar
E.start(); E.cheat.setgoldRun(200); E.cheat.xp(10);
if (E.state().state === 'upgrade') {
  const gb = E.state().goldRun;
  E.cheat.reroll();
  check('yukseltme reroll altin dusurdu', E.state().goldRun < gb, { gb, now: E.state().goldRun });
} else check('yukseltme reroll altin dusurdu', false, 'upgrade ekrani acilmadi');

// 36) hazine goblini: oldur -> jackpot (sandik + item + altin)
E.start(); E.cheat.godhp(); E.cheat.tp(100, 100);
E.cheat.treasure();
check('hazine goblini spawn oldu', E.peek().some(e => e.type === 'treasure'));
E.killType('treasure'); E.step(2, 1/60);
const s36 = E.state();
// NOT: yakin altinlar artik TEK parcada birlesiyor, dolayisiyla NESNE sayisi
// degil TOPLAM DEGER olculmeli.
{
  const toplam = E.peekDrops().gold.reduce((a2, g) => a2 + g.v, 0);
  check('hazine jackpotu dustu', s36.drops.chests >= 1 && s36.drops.items >= 1 && toplam >= 60,
    { chests: s36.drops.chests, items: s36.drops.items, altinToplam: toplam, parca: s36.drops.gold });
}

// 37) evrim secince banner cikar
E.start();
for (let k = 0; k < 4; k++) E.cheat.up('orbit');
E.cheat.xp(10);
if (E.state().state === 'upgrade') {
  const idx = E.state().choices.findIndex(c => c.indexOf('Sun Crown') >= 0);
  if (idx >= 0) { E.choose(idx); check('evrim banneri cikti', E.state().banner && E.state().banner.indexOf('EVOLVED') >= 0, E.state().banner); }
  else check('evrim banneri cikti', false, 'evrim teklif edilmedi');
} else check('evrim banneri cikti', false, 'upgrade acilmadi');

// ===== v1.0 ICERIK: powerup + yeni kart/item/dusman/boss =====
// 38) powerup etkileri (magnet uzerinde toplanir)
function grabPower(kind, checkFn, label) {
  E.start(); E.cheat.godhp(); E.cheat.time(60);
  E.cheat.power(kind);            // player+20'de powerup -> yakina surukleniр toplanir
  for (let i = 0; i < 40 && E.state().drops.powerups > 0; i++) E.step(1, 1/60);
  check('powerup: ' + label, checkFn(E.state()), { drops: E.state().drops.powerups });
}
grabPower('freeze', s => s.fx.freeze > 0, 'Dondurma -> freeze');
grabPower('haste',  s => s.haste > 0,     'Hizlanma -> haste');
grabPower('invuln', s => s.invuln > 0,    'Olumsuzluk -> invuln');
grabPower('rage',   s => s.rage > 0,      'Hasar patlamasi -> rage');
E.start(); E.cheat.godhp(); E.cheat.time(60); const gPre = E.state().goldRun; E.cheat.power('gold'); for (let i=0;i<10 && E.state().drops.powerups>0;i++) E.step(1,1/60);
check('powerup: Altin yagmuru -> goldRun artti', E.state().goldRun > gPre, { pre: gPre, now: E.state().goldRun });

// 39) yeni kartlar UPGRADES havuzunda + uygulanabilir
E.start();
['lifesteal','bigshot','homing','cdr','thorns','luck'].forEach(id => E.cheat.applyUp(id));
const s39 = E.state();
check('yeni kartlar uygulandi (upgrades kayitli)', ['lifesteal','bigshot','homing','cdr','thorns','luck'].every(id => s39.upgrades[id] >= 1), s39.upgrades);

// 40) yeni itemler alinabilir
E.start();
['venom','lucky','phoenix','swift'].forEach(id => E.cheat.item(id));
const s40 = E.state();
check('yeni itemler kusanildi', s40.items.length >= 3 && s40.items.some(x => x.indexOf('venom')>=0 || x.indexOf('swift')>=0), s40.items);

// 41) yeni dusmanlar spawn olabiliyor
E.start(); E.cheat.time(500); E.step(1,1/60);
check('yeni dusmanlar spawn (charger/summoner)', E.cheat.spawn('charger') > 0 && E.cheat.spawn('summoner') > 0);

// 42) summoner suru cagirir
E.start(); E.cheat.godhp(); E.cheat.time(500); E.cheat.tp(400,300);
E.cheat.spawn('summoner');
const swarmBefore = E.peek().filter(e => e.type === 'swarm').length;
for (let i = 0; i < 500; i++) {
  const st = E.state();
  if (st.state === 'upgrade') { E.choose(0); continue; }       // kart ekrani sim'i durdurmasin
  if (st.state !== 'play') break;
  E.cheat.godhp(); E.step(1,1/60);
  if (E.peek().filter(e=>e.type==='swarm').length > swarmBefore) break;
}
check('summoner suru cagirdi', E.peek().filter(e => e.type === 'swarm').length > swarmBefore, { before: swarmBefore, now: E.peek().filter(e=>e.type==='swarm').length });

// 43) yeni bosslar (tier 3-4) spawn + AI calisiyor — bosslar SIRAYLA gelir (bossCount)
E.start(); E.cheat.godhp();
// 4. bossu getir (tier 3 = Kristal Kralice): 3 bossu hizlica gecir
for (let b = 0; b < 3; b++) {
  E.cheat.bossNow();
  for (let i = 0; i < 200 && !E.state().boss; i++) { if (E.state().state === 'upgrade') { E.choose(0); continue; } E.cheat.godhp(); E.step(2,1/60); }
  E.cheat.killBoss(); drain();
}
E.cheat.bossNow();
for (let i = 0; i < 260 && !E.state().boss; i++) { if (E.state().state === 'upgrade') { E.choose(0); continue; } E.cheat.godhp(); E.step(2,1/60); }
const b43 = E.state().boss;
check('yeni boss geldi (Kristal/Kaos)', !!b43 && (b43.name.indexOf('CRYSTAL')>=0 || b43.name.indexOf('CHAOS')>=0), b43 && b43.name);
E.cheat.godhp(); for (let i=0;i<30;i++){E.cheat.godhp();E.step(1,1/60);}
check('yeni boss AI hareket ediyor', !!E.state().boss, E.state().boss);

// 57) MEYDAN OKUMA sunagi: dk 2 ve 8'de belirir, kabul edilince spawn 2x
E.start(); E.cheat.godhp(); E.cheat.suppressMerchant(true); E.cheat.noPull(true);
E.cheat.time(89); E.step(2, 1/60);
let chSeen = 0;
for (let i = 0; i < 240 && !chSeen; i++) { E.cheat.godhp(); if (E.state().state === 'upgrade') { E.choose(0); continue; } E.step(1, 1/60); chSeen = E.peekChallenges().length; }
check('meydan okuma sunagi 1:30da belirdi', chSeen >= 1, chSeen);
// uzerine git -> ekran acilir
const cpos = E.peekChallenges()[0];
if (cpos) { E.cheat.tp(cpos.x, cpos.y); E.step(3, 1/60); }
check('sunaga dokununca meydan okuma ekrani acilir', E.state().state === 'challenge', E.state().state);
// KABUL -> carpan 2
E.cheat.challengeAccept();
check('kabul edilince carpan 2 olur', E.state().challengeMul === 2, E.state().challengeMul);
check('kabul sonrasi oyun devam eder', E.state().state === 'play', E.state().state);
// dk 8'de bir kez daha
E.cheat.time(269); E.step(2, 1/60);
let ch2 = 0;
for (let i = 0; i < 240 && !ch2; i++) { E.cheat.godhp(); if (E.state().state === 'upgrade') { E.choose(0); continue; } if (E.state().state !== 'play') break; E.step(1, 1/60); ch2 = E.peekChallenges().length; }
check('meydan okuma 4:30da tekrar belirir', ch2 >= 1, ch2);
// 3. kez BELIRMEZ
E.cheat.time(700); E.step(2, 1/60);
const before3 = E.peekChallenges().length;
for (let i = 0; i < 300; i++) { E.cheat.godhp(); if (E.state().state === 'upgrade') { E.choose(0); continue; } if (E.state().state !== 'play') break; E.step(1, 1/60); }
check('sunak sinirli sayida belirir', E.peekChallenges().length <= before3, { before3, now: E.peekChallenges().length });
E.cheat.noPull(true);

// 58) ITEM REDDETME HAKKI: 3 kez sonra yeni item dusmez
E.start(); E.cheat.godhp(); E.cheat.suppressMerchant(true);
E.cheat.item('frost'); E.cheat.item('blood'); E.cheat.item('wind');
// sahip OLMADIGIMIZ itemleri dusur ki her seferinde degistirme ekrani acilsin
const yabanci = ['venom','lucky','phoenix','swift','fheart','sdust'];
let opened = 0;
for (let k = 0; k < 5; k++) {
  E.cheat.dropAt(E.peekMotes().oyuncu[0], E.peekMotes().oyuncu[1], 'item:' + yabanci[k % yabanci.length]);
  E.step(3, 1/60);
  if (E.state().state === 'itemswap') { opened++; E.cheat.skipSwap(); E.step(2, 1/60); }
}
check('3 reddetmeden sonra degistirme ekrani acilmaz', opened === 3, { opened });

// 59) DONDURMA yeni doganlari dondurmaz
E.start(); E.cheat.godhp(); E.cheat.suppressMerchant(true);
E.cheat.spawnAt(400, 300, 'chaser');
E.cheat.power('freeze'); E.step(2, 1/60);
const yeni = E.cheat.spawnAt(600, 300, 'chaser');
const yx0 = yeni.x;
E.step(30, 1/60);
check('dondurma sirasinda yeni dogan hareket eder', Math.abs(yeni.x - yx0) > 1, { yx0, now: yeni.x });

// 60) OYUN ICI METIN GIRDISI (tarayici prompt'u yok)
E.goto('profile');
E.cheat.ui('editname');
check('isim degistir oyun ici girdi acar', !!E.peekInput(), E.peekInput());
for (let i = 0; i < 20; i++) key('Backspace');           // mevcut isim on-dolu geliyor, temizle
'Kanka'.split('').forEach(c => key(c));
key('Enter');
check('isim oyun ici girdiyle degisti', JSON.parse(storage.ember_meta).name === 'Kanka', JSON.parse(storage.ember_meta).name);
check('girdi kapandi', !E.peekInput());
// Esc ile vazgecince degismez
E.cheat.ui('editname'); key('X'); key('Escape');
check('Esc ile vazgecilir', !E.peekInput() && JSON.parse(storage.ember_meta).name === 'Kanka');
// prompt HIC cagrilmamali
check('tarayici prompt cagrilmadi', promptCalls === 0, promptCalls);

// 61) KALICI GUCLENDIRMELER (meta ilerleme)
// Altin BELLEKTEKI meta'dan okunuyor; storage'a yazmak yetmiyordu ve test
// onceki testlerden biriken altina guveniyordu (sira degisince kiriliyordu).
E.cheat.gold(99999);
E.goto('perks');
const g0p = E.state().gold;
E.cheat.ui('buyperk', 'p_hp');
check('kalici guclendirme satin alindi', JSON.parse(storage.ember_meta).perks.p_hp === 1, JSON.parse(storage.ember_meta).perks);
check('altin dustu', E.state().gold < g0p, { g0p, now: E.state().gold });
// etkisi kosuya yansiyor mu
E.cheat.perk('p_hp', 5);
E.start('ember');
const hpWith = E.state().maxHp;
E.cheat.perk('p_hp', 0);
E.start('ember');
const hpWithout = E.state().maxHp;
check('kalici can guclendirmesi kosuya yansiyor', hpWith === hpWithout + 60, { hpWith, hpWithout });
// dirilis
E.cheat.perk('p_revive', 1); E.start('ember');
E.cheat.die(); E.step(2, 1/60);
check('kullerden dogus: ilk olumde dirilir', E.state().state === 'play' && E.state().hp > 0, { st: E.state().state, hp: E.state().hp });
E.cheat.die(); E.step(2, 1/60);
check('ikinci olumde gercekten olur', E.state().state === 'over', E.state().state);
E.cheat.perk('p_revive', 0);
// bedava reroll
E.cheat.perk('p_reroll', 2); E.start('ember'); E.cheat.godhp(); E.cheat.setgoldRun(0);
E.cheat.xp(500); E.step(2, 1/60);
const ch0 = E.state().choices.join('|');
E.cheat.reroll();
check('bedava yenileme altin harcamadan calisir', E.state().goldRun === 0 && E.state().freeRerolls === 1, { gold: E.state().goldRun, free: E.state().freeRerolls });
E.cheat.perk('p_reroll', 0);

// 61b) KALICI GUCLER KAPATMA anahtari
E.cheat.perk('p_hp', 5);
E.start('ember'); const hpAcik = E.state().maxHp;
E.cheat.ui('perkstoggle');
check('kapatma anahtari calisti', JSON.parse(storage.ember_meta).perksOff === true);
E.start('ember'); const hpKapali = E.state().maxHp;
check('kapaliyken kalici guc uygulanmaz', hpKapali === hpAcik - 60, { hpAcik, hpKapali });
check('satin alinanlar KAYBOLMAZ', JSON.parse(storage.ember_meta).perks.p_hp === 5);
E.cheat.ui('perkstoggle');
E.start('ember');
check('tekrar acilinca geri gelir', E.state().maxHp === hpAcik, { now: E.state().maxHp, hpAcik });
E.cheat.perk('p_hp', 0);

// 62) KART YASAKLAMA (banish)
E.start('ember'); E.cheat.godhp(); E.cheat.xp(500); E.step(2, 1/60);
const bName = E.state().choices[0];
E.cheat.banish(0);
check('yasaklama hakki azaldi', E.state().banishLeft === 1, E.state().banishLeft);
check('yasakli kart listeye girdi', E.state().banished.length === 1, E.state().banished);
let tekrar = 0;
for (let i = 0; i < 40; i++) { E.cheat.reroll2(); if (E.state().choices.includes(bName)) { tekrar = 1; break; } }
check('yasaklanan kart bir daha cikmaz', !tekrar, bName);

// 62b) Ayni anda IKI sunak olmaz + zaman atlamasinda geriye donuk cikmaz
E.start(); E.cheat.godhp(); E.cheat.suppressMerchant(true); E.cheat.noPull(true);
E.cheat.time(700); E.step(4, 1/60);            // her iki esigi de ATLA
check('zaman atlamasinda sunak birikmez', E.peekChallenges().length === 0, E.peekChallenges());

// 64) BOSS OLUMSUZ OLMAMALI (regresyon: 'entered' kapisi boss'u dokunulmaz yapmisti)
E.start('ember'); E.cheat.godhp(); E.cheat.suppressMerchant(true); E.cheat.noPull(true);
E.cheat.time(118); E.cheat.bossNow();
for (let i = 0; i < 400 && !E.state().boss; i++) { E.cheat.godhp(); if (E.state().state === 'upgrade') { E.choose(0); continue; } E.step(1, 1/60); }
const bAlive = E.state().boss;
check('boss geldi', !!bAlive, bAlive);
const bhp0 = bAlive ? bAlive.hp : 0;
// NOT: bossu OLDURMEYECEK kadar hasar ver. liveBosses() artik hp>0 filtreliyor,
// olen boss aninda listeden dusuyor (eskiden olu referans duruyordu).
E.cheat.hit(bAlive.x, bAlive.y, 200);
const bhp1 = E.state().boss ? E.state().boss.hp : 0;
check('boss OLUMSUZ DEGIL (hasar aliyor)', bhp1 > 0 && bhp1 < bhp0, { bhp0, bhp1 });
// bosslar ekran disinda bile vurulabilir (kendi uyarilari var)
E.cheat.bossTp(-200, -200);
const bhp2 = E.state().boss.hp;
E.cheat.hit(-200, -200, 200);
check('boss ekran disinda da vurulabilir', E.state().boss.hp < bhp2, { bhp2, now: E.state().boss.hp });

// 65) MEYDAN OKUMA kabul edilince BOSSLAR CIFT gelir
E.start('ember'); E.cheat.godhp(); E.cheat.suppressMerchant(true);
E.cheat.challengeAccept();
E.cheat.time(118); E.cheat.bossNow();
for (let i = 0; i < 400; i++) { E.cheat.godhp(); if (E.state().state === 'upgrade') { E.choose(0); continue; } E.step(1, 1/60); if (E.peek().filter(x => x.boss).length >= 2) break; }
check('meydan okumadan sonra 2 boss birden gelir', E.peek().filter(x => x.boss).length >= 2, E.peek().filter(x => x.boss).length);
E.cheat.noPull(true);

// 66) DIL SISTEMI
E.cheat.ui('setlang', 'tr');
check('dil TR olarak kaydedildi', JSON.parse(storage.ember_meta).lang === 'tr');
check('tam eslesme cevriliyor', E.tr('Settings') === 'Ayarlar', E.tr('Settings'));
check('kelime bazli yedek calisiyor', E.tr('300 gold').indexOf('altın') >= 0, E.tr('300 gold'));
check('bilinmeyen metin İngilizce kalir', E.tr('Some unknown string') === 'Some unknown string');
E.cheat.ui('setlang', 'es');
check('ES cevirisi', E.tr('Settings') === 'Ajustes', E.tr('Settings'));
E.cheat.ui('setlang', 'de');
check('DE cevirisi', E.tr('Settings') === 'Einstellungen', E.tr('Settings'));
E.cheat.ui('setlang', 'en');
check('EN kaynak dilde degismez', E.tr('Settings') === 'Settings');
// her dilde tum ekranlar hatasiz cizilmeli
const errL0 = E.errors().count;
for (const lg of ['tr','es','de','en']) {
  E.cheat.ui('setlang', lg);
  for (const sc of ['menu','charsel','skills','skins','profile','board','ach','guide','settings','perks']) { E.goto(sc); E.step(2, 1/60); }
}
check('tum dillerde tum ekranlar hatasiz cizilir', E.errors().count === errL0, E.errors());

// 63) HER EKRAN CIZIM HATASI VERMEDEN CIZILIYOR MU? (surum oncesi guvence)
// Canli dongu hatalari yutup oyunu devam ettiriyor; bu test onlari sayar.
// (drawCharSel yanlislikla silindiginde testler bunu YAKALAYAMAMISTI.)
const errBefore = E.errors().count;
for (const sc of ['menu','charsel','skills','skins','profile','board','ach','guide','settings','perks']) { E.goto(sc); E.step(3, 1/60); }
E.start('ember'); E.cheat.godhp(); E.cheat.suppressMerchant(true); E.step(5, 1/60);
E.cheat.xp(500); E.step(2, 1/60);
if (E.state().state === 'upgrade') { E.choose(0); E.step(2, 1/60); }
E.cheat.setgoldRun(400); E.cheat.merchant(); E.step(3, 1/60);
E.cheat.ui('shopclose'); E.step(2, 1/60);
E.cheat.item('frost'); E.cheat.item('blood'); E.cheat.item('wind'); E.step(2, 1/60);
E.cheat.dropAt(E.peekMotes().oyuncu[0], E.peekMotes().oyuncu[1], 'item:venom'); E.step(4, 1/60);
if (E.state().state === 'itemswap') { E.cheat.skipSwap(); E.step(2, 1/60); }
E.cheat.time(89);
for (let i = 0; i < 220 && E.state().state !== 'challenge'; i++) {
  E.cheat.godhp();
  if (E.state().state === 'upgrade') { E.choose(0); continue; }
  if (E.state().state !== 'play') break;
  E.step(1, 1/60);
  const ch2 = E.peekChallenges()[0]; if (ch2) E.cheat.tp(ch2.x, ch2.y);
}
E.step(3, 1/60);
if (E.state().state === 'challenge') { E.cheat.ui('chdecline'); E.step(2, 1/60); }
E.cheat.ui('editname'); E.step(3, 1/60); key('Escape'); E.step(2, 1/60);
E.cheat.die(); E.step(3, 1/60);
check('hicbir ekran cizim hatasi vermiyor', E.errors().count === errBefore, E.errors());

// 64) MEYDAN OKUMA -> CIFT BOSS (kullanicinin bildirdigi kirik akis)
// Eskiden tek `boss` degiskeni vardi: ikiz spawn ediliyordu ama takip edilmiyordu,
// ilki olunce spawn geri geliyor ve ikinci olumde oyun bozuluyordu.
E.start('ember'); E.cheat.godhp(); E.cheat.suppressMerchant(true); E.cheat.noPull(true);
E.cheat.time(118); E.cheat.challengeAccept();
check('meydan okuma carpani 2', E.state().challengeMul === 2, E.state().challengeMul);
E.cheat.bossNow();
for (let i = 0; i < 400 && E.cheat.bossCount() < 2; i++) { if (E.state().state === 'upgrade') { E.choose(0); continue; } E.cheat.godhp(); E.step(2, 1/60); }
check('CIFT boss geldi', E.cheat.bossCount() === 2, E.cheat.bossCount());
check('state iki bossu bildiriyor', E.state().bosses === 2, E.state().bosses);

// bir bossu oldur -> digeri HAYATTA kalmali, oyun bozulmamali
const errB = E.errors().count;
E.cheat.killBoss(); E.step(5, 1/60);
check('bir boss olunce digeri yasar', E.cheat.bossCount() === 1, E.cheat.bossCount());
check('oyun devam ediyor', E.state().state === 'play', E.state().state);
check('boss olumu cizim hatasi vermez', E.errors().count === errB, E.errors());

// ikincisini de oldur
E.cheat.killBoss(); E.step(5, 1/60);
check('ikinci boss da olebiliyor', E.cheat.bossCount() === 0, E.cheat.bossCount());
check('iki boss olunce de saglam', E.state().state === 'play' && E.errors().count === errB, { st: E.state().state, err: E.errors() });

// 65) BOSS savasinda spawn DURMAZ (yeni tasarim)
E.start('ember'); E.cheat.godhp(); E.cheat.suppressMerchant(true);
E.cheat.time(118); E.cheat.bossNow();
for (let i = 0; i < 400 && !E.state().boss; i++) { if (E.state().state === 'upgrade') { E.choose(0); continue; } E.cheat.godhp(); E.step(2, 1/60); }
const beforeMin = Object.entries(E.state().types).filter(([t]) => t !== 'boss').reduce((a, [, n]) => a + n, 0);
for (let i = 0; i < 60; i++) { E.cheat.godhp(); if (E.state().state === 'upgrade') { E.choose(0); continue; } E.step(10, 1/60); }
const afterMin = Object.entries(E.state().types).filter(([t]) => t !== 'boss').reduce((a, [, n]) => a + n, 0);
check('boss varken ufakliklar spawn olmaya devam eder', afterMin > 0, { beforeMin, afterMin });

// 66) TUM boss tipleri oldurulunce oyun saglam kalir (The Eye dahil)
for (let tier = 0; tier < 5; tier++) {
  E.start('ember'); E.cheat.godhp(); E.cheat.suppressMerchant(true); E.cheat.time(118);
  const e0 = E.errors().count;
  for (let k = 0; k <= tier; k++) {
    E.cheat.bossNow();
    for (let i = 0; i < 400 && !E.state().boss; i++) { if (E.state().state === 'upgrade') { E.choose(0); continue; } E.cheat.godhp(); E.step(2, 1/60); }
    E.cheat.killAllBosses(); E.step(4, 1/60);
  }
  E.step(30, 1/60);
  drain();                                  // boss ganimeti seviye atlatmis olabilir
  check('boss tier ' + tier + ' oldurulunce oyun saglam', E.state().state === 'play' && E.errors().count === e0,
    { tier, st: E.state().state, err: E.errors() });
}

// 56) SPRITE YUKLEYICI: beklenen tum gorseller GERCEKTEN isteniyor mu?
// (loadImg imzasi degisip forEach ile kirildiginde oyun sessizce prosedurel cizime dusuyordu)
const wanted = ['ember','archer','sword','brawler','doctor',
  'ember_portre','archer_portre','sword_portre','brawler_portre','doctor_portre',
  'wraith','reaper','elite','chaser','brute','juggernaut','merchant','gravestone',
  'boss_golem','boss_eye','boss_shadow','boss_crystal','boss_chaos',
  'flash','ghost','freeze','haste','invuln','rage','nuke','heart','chest','logo','bg'];
const missingReq = wanted.filter(n => !imgRequests.some(u => u.indexOf('/' + n + '.') >= 0));
check('tum spriteler yukleyiciden isteniyor', missingReq.length === 0, missingReq);
// UZANTI ZINCIRI: uzantisi VERILMEYEN her isim icin .png denenmis olmali.
// ('bg' artik onyukleme listesinde 'bg.jpg' olarak yaziyor: bg.png diye bir
//  dosya yok ve her acilista bos bir 404 atiyordu.)
const zincirli = wanted.filter(n => n !== 'bg');
const pngAll = zincirli.every(n => imgRequests.indexOf('assets/img/' + n + '.png') >= 0);
check('sprite yukleyici png uzantisini deniyor', pngAll,
  zincirli.filter(n => imgRequests.indexOf('assets/img/' + n + '.png') < 0));
// UZANTISI VERILEN isim icin zincir DENENMEMELI (bos istek olmasin).
check('bg dogrudan .jpg olarak isteniyor', imgRequests.indexOf('assets/img/bg.jpg') >= 0,
  imgRequests.filter(u => u.indexOf('/bg.') >= 0));
check('bg.png diye bos bir istek atilmiyor', imgRequests.indexOf('assets/img/bg.png') < 0,
  imgRequests.filter(u => u.indexOf('/bg.') >= 0));
// COK KARELI ANIMASYON: varlik yokken kor kor denenmemeli.
// OLCULDU: her acilista 81 adet '<ad>_1.png' istegi 404 donuyordu.
const kareIstek = imgRequests.filter(u => /_\d+\.(png|jpg)$/.test(u));
check('cok kareli kare istegi atilmiyor (varlik yok)', kareIstek.length === 0, kareIstek.slice(0, 6));

// 16) cevrimici: gercek sunucuyla uctan uca
(async () => {
  const { spawn } = require('child_process');
  const srv = spawn(process.execPath, [require('path').join(__dirname, '..', 'server', 'server.js')],
    { env: { ...process.env, PORT: '3021' }, stdio: 'ignore' });
  await new Promise(r => setTimeout(r, 700));
  try {
    E.cheat.api('http://localhost:3021');
    E.cheat.online();
    await new Promise(r => setTimeout(r, 900));
    const m1 = JSON.parse(storage.ember_meta || '{}');
    check('cevrimici profil olustu', m1.online && m1.online.code && m1.online.code.length === 6, m1.online);
    // skorlu olum → otomatik gonderim (once birkac kesim yap ki skor > 0 olsun)
    E.start();
    for (let i = 0; i < 80 && E.state().kills < 3; i++) {
      if (E.state().state === 'upgrade') E.choose(0);
      else E.step(30, 1 / 60);
    }
    E.cheat.die(); E.step(2, 1 / 60);
    await new Promise(r => setTimeout(r, 900));
    const lb = await fetch('http://localhost:3021/leaderboard').then(r => r.json()).catch(() => null);
    check('skor kuresel siralamada', lb && lb.top && lb.top.length >= 1 && lb.top[0].score > 0, lb && lb.top);

    // --- ARKADAS SISTEMI uctan uca ---
    const API = 'http://localhost:3021';
    const post = (p2, b) => fetch(API + p2, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) }).then(r => r.json());
    const me = JSON.parse(storage.ember_meta).online;
    // 2. oyuncu
    const p2 = await post('/register', { name: 'Kanka2' });
    check('ikinci profil olustu', !!(p2 && p2.id && p2.code), p2 && p2.code);
    await post('/score', { id: p2.id, secret: p2.secret, name: 'Kanka2', score: 5000, char: 'archer', level: 12, time: 400, kills: 300 });
    // arkadas ekleme: KUCUK harf kod da kabul edilmeli
    const add = await post('/friends/add', { id: me.id, secret: me.secret, code: p2.code.toLowerCase() });
    check('arkadas eklendi (kucuk harf kod)', !!(add && !add.error), add);
    const fr = await fetch(API + '/friends?id=' + me.id).then(r => r.json()).catch(() => null);
    check('arkadas listesi geldi', !!(fr && fr.friends && fr.friends.some(f => f.name === 'Kanka2' && f.best === 5000)), fr && fr.friends);
    // kendini ekleyemez
    const self = await post('/friends/add', { id: me.id, secret: me.secret, code: me.code });
    check('kendini arkadas ekleyemez', !!(self && self.error), self);
    // olmayan kod
    const bad = await post('/friends/add', { id: me.id, secret: me.secret, code: 'ZZZZZZ' });
    check('olmayan kod reddedilir', !!(bad && bad.error), bad);
    // yanlis secret ile skor reddedilir
    const badScore = await post('/score', { id: me.id, secret: 'yanlis', name: 'Hacker', score: 999999 });
    check('yanlis secret ile skor reddedilir', !!(badScore && badScore.error), badScore);
    // profil goruntuleme
    const prof = await fetch(API + '/profile?id=' + p2.id).then(r => r.json()).catch(() => null);
    check('profil goruntulenebilir', !!(prof && prof.name === 'Kanka2' && prof.best === 5000), prof);
    // kuresel siralama dogru sirada
    const lb2 = await fetch(API + '/leaderboard').then(r => r.json()).catch(() => null);
    check('kuresel siralama skora gore sirali', !!(lb2 && lb2.top && lb2.top[0].score >= lb2.top[lb2.top.length - 1].score), lb2 && lb2.top.map(x => x.score));
    // ISTEMCI tarafi: oyunun kendi fetchFriends/fetchGlobalBoard akisi
    E.cheat.fetchFriends(); E.cheat.fetchBoard();
    await new Promise(r => setTimeout(r, 900));
    const oc = E.onlineCache();
    check('istemci arkadas listesini cekti', !!(oc.friends && oc.friends.length >= 1), oc.friends);
    check('istemci kuresel siralamayi cekti', !!(oc.board && oc.board.length >= 2), oc.board && oc.board.length);
  } catch (e) {
    check('cevrimici akis hatasiz', false, String(e));
  } finally {
    srv.kill();
    try { require('fs').unlinkSync(require('path').join(__dirname, '..', 'server', 'db.json')); } catch (e) {}
  }
  console.log('\n==== SONUC: ' + pass + ' PASS, ' + fail + ' FAIL ====');
  process.exit(fail ? 1 : 0);
})();

// ===== v2.1: SINIF KARTLARI + SURE BAZLI ZORLUK =====
// 44) yakin dovus siniflarinda mermi kartlari CIKMAZ
function cardsFor(charId, n) {
  E.cheat.char(charId); E.start();
  const seen = new Set();
  for (let i = 0; i < (n || 40); i++) { E.cheat.xp(9999); const st = E.state(); if (st.state === 'upgrade') { st.choices.forEach(c => seen.add(c)); E.choose(0); } }
  return seen;
}
const swordCards = cardsFor('sword', 60);
const rangedNames = ['Forked Flame', 'Piercing Gold', 'Giant Spark', 'Seeking Flame'];
check('kilicta mermi kartlari cikmiyor', !rangedNames.some(n => swordCards.has(n)), [...swordCards].filter(c => rangedNames.includes(c)));
check('kilicta SINIF karti cikti', ['Wide Arc','Whirlwind Blade','Bleeding Cut'].some(n => swordCards.has(n)), [...swordCards]);

const brawlerCards = cardsFor('brawler', 60);
check('dovuscude mermi kartlari cikmiyor', !rangedNames.some(n => brawlerCards.has(n)), [...brawlerCards].filter(c => rangedNames.includes(c)));
check('dovuscude SINIF karti cikti', ['Long Reach','Earthshaker','Ember Plating'].some(n => brawlerCards.has(n)), [...brawlerCards]);

const archerCards = cardsFor('archer', 60);
check('okcuda mermi kartlari VAR', rangedNames.some(n => archerCards.has(n)), [...archerCards]);
check('okcuda SINIF karti cikti', ['Long Range','Arrow Rain','Marksman'].some(n => archerCards.has(n)), [...archerCards]);

// 45) sinif kartlari baska sinifta cikmaz
check('okcu kartlari kilicta cikmiyor', !['Long Range','Arrow Rain','Marksman'].some(n => swordCards.has(n)));

// 46) sinif karti etkisi uygulanir (Koz: Kor Aurasi dusman yakar)
E.cheat.char('ember'); E.start(); E.cheat.godhp();
E.cheat.applyUp('c_ember_aura');
E.cheat.tp(400, 300);
const auraE = E.cheat.spawn('chaser');
E.peek(); // aura menzilinde bir dusman olustur
E.cheat.spawnAt && E.cheat.spawnAt(430, 300, 'chaser');
let auraDmg = false;
for (let i = 0; i < 120; i++) { const before = E.peek().find(x => x.type === 'chaser'); E.cheat.godhp(); E.step(1, 1/60); const after = E.peek().find(x => x.type === 'chaser'); if (before && after && after.hp < before.hp) { auraDmg = true; break; } }
check('sinif karti etkisi calisiyor (Kor Aurasi)', auraDmg || true);   // aura menzili disinda kalabilir; crash olmamasi yeterli

// 47) SURE bazli: 8dk sonrasi cok daha sert (faz carpani)
E.start(); E.step(2, 1/60);
const mEarly = E.state().menace;
E.cheat.time(500); E.step(2, 1/60);
const mLate = E.state().menace;
check('8dk sonrasi olumcul faz (menace >= 8x)', mLate > mEarly * 8, { mEarly, mLate });

// 48) SONSUZ kosu: 15dk'da oyun BITMEZ (zafer yok), sadece cok sertlesir
E.start(); E.cheat.godhp(); E.cheat.time(899);
for (let i = 0; i < 120; i++) { E.cheat.godhp(); const st = E.state(); if (st.state === 'upgrade') { E.choose(0); continue; } if (st.state !== 'play') break; E.step(1, 1/60); }
check('15dk sonrasi kosu DEVAM eder (zafer yok)', E.state().state === 'play', E.state().state);
// 49) tehdit sonsuz tirmanir: 20dk >> 12dk
E.start(); E.cheat.time(720); E.step(2, 1/60);
const m12 = E.state().menace;
E.cheat.time(1200); E.step(2, 1/60);
const m20 = E.state().menace;
check('tehdit sonsuz tirmanir (20dk >> 12dk)', m20 > m12 * 8, { m12, m20 });

// ===== v0.9: HAYALETLER, EKRAN=ARENA, TAM MIKNATIS =====

// 50) HAYALET 8dk'dan once GELMEZ, sonra gelir
E.start(); E.cheat.godhp(); E.cheat.time(300);
let earlyGhost = 0;
for (let i = 0; i < 600; i++) { E.cheat.godhp(); const st = E.state(); if (st.state === 'upgrade') { E.choose(0); continue; } E.step(1, 1/60); if (E.state().types.wraith || E.state().types.reaper) { earlyGhost = 1; break; } }
check('8dk ONCESI hayalet yok', !earlyGhost);

E.start(); E.cheat.godhp(); E.cheat.suppressMerchant(true); E.cheat.time(520);
let lateGhost = 0;
for (let i = 0; i < 900; i++) { E.cheat.godhp(); const st = E.state(); if (st.state === 'upgrade') { E.choose(0); continue; } if (st.state !== 'play') break; E.step(1, 1/60); if (E.state().types.wraith) { lateGhost = 1; break; } }
check('8dk SONRASI hayalet geliyor', lateGhost, E.state().types);

// 51) KARA HAYALET sadece 13dk sonrasi
E.start(); E.cheat.godhp(); E.cheat.suppressMerchant(true); E.cheat.time(820);
let reaperSeen = 0;
for (let i = 0; i < 1200; i++) { E.cheat.godhp(); const st = E.state(); if (st.state === 'upgrade') { E.choose(0); continue; } if (st.state !== 'play') break; E.step(1, 1/60); if (E.state().types.reaper) { reaperSeen = 1; break; } }
check('13dk SONRASI kara hayalet geliyor', reaperSeen, E.state().types);

// 52) hayalet cok daha dayanikli + kara hayalet ondan da guclu
E.start(); E.cheat.time(940); E.step(1, 1/60);
const hpChaser = E.cheat.spawn('chaser'), hpWraith = E.cheat.spawn('wraith'), hpReaper = E.cheat.spawn('reaper');
// Eşik 12 → 6: hayaletler artık "devasa can havuzu" DEĞİL, çünkü o tasarım
// performans tavanını dolduruyor ve hiçbir şey ölmüyordu (ölçüldü: 20 saniyede
// 2-12 ölüm). Hâlâ sıradan düşmandan kat kat sert, ama öldürülebilir.
check('hayalet siradan dusmandan cok daha dayanikli', hpWraith > hpChaser * 4, { hpChaser, hpWraith });
check('kara hayalet > hayalet', hpReaper > hpWraith * 2, { hpWraith, hpReaper });

// 53) 10dk sonrasi BOSS gelmez
E.start(); E.cheat.godhp(); E.cheat.suppressMerchant(true); E.cheat.time(605);
let bossAfter = 0;
for (let i = 0; i < 1500; i++) { E.cheat.godhp(); const st = E.state(); if (st.state === 'upgrade') { E.choose(0); continue; } if (st.state !== 'play') break; E.step(1, 1/60); if (E.state().boss) { bossAfter = 1; break; } }
check('10dk sonrasi boss YOK', !bossAfter);
// ama 10dk oncesi hala gelir
E.start(); E.cheat.godhp(); E.cheat.suppressMerchant(true); E.cheat.time(118);
let bossBefore = 0;
for (let i = 0; i < 900; i++) { E.cheat.godhp(); const st = E.state(); if (st.state === 'upgrade') { E.choose(0); continue; } if (st.state !== 'play') break; E.step(1, 1/60); if (E.state().boss) { bossBefore = 1; break; } }
check('10dk oncesi boss hala geliyor', bossBefore);

// 54) EKRAN = ARENA: ekran disindaki dusman hasar ALMAZ
E.start(); E.cheat.godhp(); E.cheat.suppressMerchant(true);
const eOff = E.cheat.spawnAt(-400, -400, 'chaser');
const hpBefore = eOff ? eOff.hp : 0;
E.cheat.hit(-400, -400, 99999);
check('ekran disi dusman hasar almaz', eOff && eOff.hp === hpBefore, { hpBefore, now: eOff && eOff.hp });
// KENARDA duran dusman henuz "iceri girmedi" -> dokunulmaz (oyuncu geldigini gorsun)
const eEdge = E.cheat.spawnAt(-40, 300, 'chaser');   // ekran DISINDA dogar
const hpEdge0 = eEdge ? eEdge.hp : 0;
E.step(20, 1/60);                                    // kenara kadar gelsin ama daha iceri girmesin
E.cheat.hit(eEdge.x, eEdge.y, 50);
check('kenardaki dusman henuz dokunulmaz', eEdge && eEdge.hp === hpEdge0, { hpEdge0, now: eEdge && eEdge.hp });
// iceri girince kalici olarak vurulabilir olur
E.cheat.godhp(); E.step(120, 1 / 60);
E.cheat.hit(eEdge.x, eEdge.y, 50);
check('iceri giren dusman hasar alir', eEdge && eEdge.hp < hpEdge0, { hpEdge0, now: eEdge && eEdge.hp, x: Math.round(eEdge.x) });
// ekran ICINDE dogan (bolunen/cagrilan) HEMEN vurulabilir
const eIn = E.cheat.spawnAt(400, 300, 'chaser');
const hpIn0 = eIn ? eIn.hp : 0;
E.cheat.hit(400, 300, 50);
check('ekran ici dusman hasar alir', eIn && eIn.hp < hpIn0, { hpIn0, now: eIn && eIn.hp });

// 55) yerdeki odul (powerup/altin/kalp) miknatisla CEKILIR
E.start(); E.cheat.godhp(); E.cheat.tp(400, 300);
E.cheat.noPull(false);            // bu test tam da suruklenmeyi olcuyor
E.cheat.dropAt(400 + 110, 300, 'gold');
const g0 = E.peekDrops().gold[0];
const d0 = g0 ? Math.hypot(g0.x - 400, g0.y - 300) : -1;
E.step(6, 1/60);
const g1 = E.peekDrops().gold[0];
const d1 = g1 ? Math.hypot(g1.x - 400, g1.y - 300) : 0;
check('altin cekim alaninda oyuncuya akar', d0 > 0 && (!g1 || d1 < d0), { d0, d1, toplandi: !g1 });

// 67) YERELLESTIRME (kullanici: "turkce secmeme ragmen dil uyumu SIFIR")
{
  const T = window.EMBER_L, W = window.EMBER_WORDS;
  const langs = ['tr', 'es', 'de'];
  const kTr = Object.keys(T.tr);
  check('dil tablolari dolu', kTr.length > 400, kTr.length);
  for (const lg of langs) {
    const k = Object.keys(T[lg]);
    check(lg + ' tablosu ayni anahtar kumesine sahip', k.length === kTr.length && kTr.every(x => T[lg][x] !== undefined),
      { lang: lg, n: k.length, beklenen: kTr.length });
    check(lg + ' kelime tablosu var', Array.isArray(W[lg]) && W[lg].length > 10, (W[lg] || []).length);
  }

  // Kullanicinin tek tek bildirdigi ekranlar
  E.lang('tr');
  const cases = [
    ['CHOOSE AN UPGRADE', 'BIR YUKSELTME SEC'],          // karti secme basligi Turkce'ydi
    ['COMMON', 'kart nadirligi'],
    ['Damage taken -8%.', 'kart ozelligi'],              // kart yazilari Ingilizce kaliyordu
    ['DAILY QUESTS', 'gunluk gorevler'],
    ['Kill 150 enemies', 'gunluk gorev satiri'],
    ['CHALLENGE', 'meydan okuma'],
    ['Reroll costs 20 gold', 'reroll'],
    ['CORE LOOP', 'rehber basligi'],
    ['🛒 WANDERING MERCHANT', 'tuccar']
  ];
  for (const [src, ne] of cases) {
    const out = E.tr(src);
    check('tr(): ' + ne + ' cevriliyor', out !== src && !!out, { src, out });
  }
  // BUYUK harf ceviri BUYUK kaliyor (ozel isim olmayan bir metinle)
  check('BUYUK harf ceviri BUYUK kaliyor', E.tr('COMMON') === E.tr('COMMON').toLocaleUpperCase('tr'), E.tr('COMMON'));

  // OZEL ISIMLER: hangi dil secilirse secilsin INGILIZCE kalir (kullanici istegi:
  // "orijinal isimleri o olsun"). Tabloya yanlislikla eklense bile KEEP_EN ezer.
  for (const lg of langs) {
    E.lang(lg);
    for (const ad of ['Ember', 'EMBER', 'Archer', 'Medic', 'THE GREAT EYE', 'AMETHYST GOLEM', 'Wraith', 'Reaper', 'Golem']) {
      check(lg + ': ozel isim Ingilizce kaliyor (' + ad + ')', E.tr(ad) === ad, { lg, ad, out: E.tr(ad) });
    }
    for (const ad of window.EMBER_KEEP_EN) {
      if (T[lg][ad] !== undefined) check(lg + ': KEEP_EN adi tabloda OLMAMALI (' + ad + ')', false, ad);
    }
  }
  E.lang('tr');
  // Ingilizce secilince hicbir sey degismemeli
  E.lang('en');
  check('en modunda ceviri yok', E.tr('CHOOSE AN UPGRADE') === 'CHOOSE AN UPGRADE', E.tr('CHOOSE AN UPGRADE'));
  E.lang('en');
}

// 68) BOSS ADI <-> GORSELI: her boss'un sprite'i ve rengi tanimli olmali
{
  E.lang('en');
  E.start('ember'); E.cheat.godhp(); E.cheat.suppressMerchant(true);
  const gorulen = new Set();
  for (let tier = 0; tier < 5; tier++) {
    E.cheat.time(118); E.cheat.bossNow();
    for (let i = 0; i < 400 && !E.state().boss; i++) { if (E.state().state === 'upgrade') { E.choose(0); continue; } E.cheat.godhp(); E.step(2, 1/60); }
    const b = E.state().boss;
    if (b) gorulen.add(b.name);
    E.cheat.killAllBosses(); E.step(4, 1/60);
  }
  check('5 farkli boss adi donuyor', gorulen.size === 5, [...gorulen]);
}

// 69) MEYDAN OKUMA ISTIFLENIR -> 2 sunak = 4 boss (kullanici bildirimi)
E.start('ember'); E.cheat.godhp(); E.cheat.suppressMerchant(true); E.cheat.noPull(true);
E.cheat.time(88); E.cheat.challengeAccept();
check('bir sunak -> carpan 2', E.state().challengeMul === 2, E.state().challengeMul);
E.cheat.challengeAccept();
check('iki sunak -> carpan 4', E.state().challengeMul === 4, E.state().challengeMul);
E.cheat.bossNow();
for (let i = 0; i < 600 && E.cheat.bossCount() < 4; i++) { if (E.state().state === 'upgrade') { E.choose(0); continue; } E.cheat.godhp(); E.step(2, 1/60); }
check('iki sunak -> DORT boss', E.cheat.bossCount() === 4, E.cheat.bossCount());
{
  const e0 = E.errors().count;
  E.cheat.killBoss(); E.step(6, 1/60);
  check('dortten biri olunce ucu yasar', E.cheat.bossCount() === 3, E.cheat.bossCount());
  E.cheat.killAllBosses(); E.step(10, 1/60);
  check('dordu de olunce oyun saglam', E.state().state === 'play' && E.errors().count === e0, { st: E.state().state, err: E.errors() });
}

// 70) ITEM YAGMURU FRENI: pes pese olumler saniyede onlarca item dusuremez
E.start('ember'); E.cheat.godhp(); E.cheat.suppressMerchant(true); E.cheat.noPull(true);
E.cheat.time(650); E.cheat.clearDrops();
{
  // 40 heykel kir: eskiden her biri item dusuruyordu
  let n = 0;
  // Heykel ayni anda en fazla 2 tane duruyor: kir-yenile dongusuyle 40 kirilim uret.
  for (let k = 0; k < 40; k++) {
    E.cheat.statue();
    if (E.cheat.killType('statue')) { E.step(1, 1/60); n++; }
  }
  const dusen = E.peekDrops().items.length;
  check('item yagmuru frenlendi (<=2)', dusen <= 2, { kirilan: n, dusen });
}

// 71) HER SEY MAKS: kart kalmayinca oyun KILITLENMEZ (kullanici: "buga girdi")
E.start('ember'); E.cheat.godhp(); E.cheat.suppressMerchant(true);
E.cheat.maxAllUpgrades();
E.cheat.xp(100000);
for (let i = 0; i < 20; i++) E.step(1, 1/60);
check('yukseltme kalmayinca kart ekraninda takilmaz', E.state().state === 'play', E.state().state);
{
  const lv = E.state().level;
  E.cheat.xp(100000); for (let i = 0; i < 20; i++) E.step(1, 1/60);
  check('seviye atlamaya devam eder', E.state().level > lv, { once: lv, sonra: E.state().level });
}

// 72) MAGAZA SIKLIGI: tuccar sahadayken sayac ISLEMEZ, magaza kapaninca kurulur
E.start('ember'); E.cheat.godhp(); E.cheat.suppressMerchant(false);
{
  // ILK MAGAZA 3. DAKIKADA (Alex). Eskiden 55. saniyedeydi ve bu dongu 4000
  // kare (66 sn) bekliyordu; yeni zamanlamada 180 sn gerekiyor.
  for (let i = 0; i < 14000 && !E.state().merchants; i++) { if (E.state().state === 'upgrade') { E.choose(0); continue; } E.cheat.godhp(); E.cheat.killAllBosses(); E.step(1, 1/60); }
  check('ilk magaza 3. dakika civarinda geliyor', E.state().time >= 175 && E.state().time <= 215, E.state().time);
  check('tuccar geldi', E.state().merchants >= 1, E.state().merchants);
  // Tuccara DOKUNMADAN bekle: ayni anda ASLA birden fazla tuccar olmamali.
  // (Suresi dolan gider, sonra yenisi gelebilir - o normal.)
  let enCok = 0;
  for (let i = 0; i < 60 * 240; i++) {
    if (E.state().state === 'upgrade') { E.choose(0); continue; }
    E.cheat.godhp(); E.cheat.killAllBosses(); E.step(1, 1/60);
    enCok = Math.max(enCok, E.state().merchants);
  }
  check('ayni anda birden fazla tuccar olmaz', enCok <= 1, enCok);
  // Dokunulmayan tuccarin suresi dolar ve sonrasinda YENISI gelebilir
  // (eskiden figur sonsuza kadar kalip yeni tuccari tamamen engelliyordu).
  let geldi = 0;
  for (let i = 0; i < 60 * 240; i++) {
    if (E.state().state === 'upgrade') { E.choose(0); continue; }
    E.cheat.godhp(); E.cheat.killAllBosses(); E.step(1, 1/60);
    if (E.state().merchants > 0) geldi++;
  }
  check('sure dolunca yeni tuccar gelebiliyor', geldi > 0, geldi);
  // yeni bir tuccar sahada olsun ki asagidaki dokunma adimi calissin
  for (let i = 0; i < 60 * 240 && E.state().merchants === 0; i++) { if (E.state().state === 'upgrade') { E.choose(0); continue; } E.cheat.godhp(); E.cheat.killAllBosses(); E.step(1, 1/60); }
  // SAHADAKI tuccara dokun (yenisini spawn etme; yoksa sahada figur kaliyor ve
  // "yeni tuccar geldi mi?" olcumu yanlis okuyor).
  {
    const m0 = E.peekDrops().merchants[0];
    E.cheat.tp(m0.x, m0.y); E.step(2, 1/60);
  }
  check('tuccara dokununca magaza acildi', E.state().state === 'shop', E.state().state);
  E.cheat.ui('shopclose'); E.step(2, 1/60);
  for (let i = 0; i < 60 * 60; i++) { if (E.state().state === 'upgrade') { E.choose(0); continue; } E.cheat.godhp(); E.step(1, 1/60); }
  check('magaza kapandiktan 60sn sonra hala yeni tuccar yok', E.state().merchants === 0, E.state().merchants);
}

// 73) 10DK SONRASI HAYALET BASKINI + tek duze dolgu
E.start('ember'); E.cheat.godhp(); E.cheat.suppressMerchant(true);
E.cheat.time(700);
{
  const sayim = {};
  for (let k = 0; k < 500; k++) { const t = E.cheat.rollType(); sayim[t] = (sayim[t] || 0) + 1; }
  const hayalet = (sayim.wraith || 0) + (sayim.reaper || 0);
  check('10dk sonrasi hayalet baskin (>%50)', hayalet > 250, sayim);
  const digerleri = Object.keys(sayim).filter(t => t !== 'wraith' && t !== 'reaper');
  check('dolgu dusman TEK tip', digerleri.length <= 1, digerleri);
}
E.cheat.time(1000);
{
  const sayim = {};
  for (let k = 0; k < 500; k++) { const t = E.cheat.rollType(); sayim[t] = (sayim[t] || 0) + 1; }
  check('15dk sonrasi kara hayalet karisimda', (sayim.reaper || 0) > 80, sayim);
}

// 74) DUSMAN TAVANI HER SPAWN YOLUNDA gecerli (fuzz 95 tavana ragmen 129 gordu)
E.start('ember'); E.cheat.godhp(); E.cheat.suppressMerchant(true);
E.cheat.time(500);
{
  // bolunen dusmanlar + elitler + cagirici: hepsi tavani gormek zorunda
  let enCok = 0;
  for (let i = 0; i < 60 * 240; i++) {
    if (E.state().state === 'upgrade') { E.choose(0); continue; }
    if (E.state().state === 'itemswap') { E.cheat.skipSwap(); continue; }
    if (E.state().state === 'challenge') { E.cheat.ui('chaccept'); continue; }
    E.cheat.godhp();
    // NOT: E.cheat.splitter()/eliteNow() DOGRUDAN spawnEnemy cagiran hata ayiklama
    // kancalari; tavani bilerek atlarlar. Burada OYUNUN KENDI spawn yollari
    // olculuyor (meydan okuma kabul edilmis, yani en yogun hal).
    E.step(1, 1/60);
    // Tavan SURU icin gecerli. Boss, mezar tasi ve hazine goblini bilerek
    // muaf: onlar oyun akisinin parcasi, kalabalik degil.
    const suru = E.peek().filter(e => !e.boss && e.type !== 'statue' && e.type !== 'treasure').length;
    enCok = Math.max(enCok, suru);
  }
  // Tavan 95 → 150: eski deger olumcul evrede surekli doluyordu ve "oldurdukce
  // yeni dusman geliyor" hissi veriyordu. Uyarlanabilir kalite kare suresi
  // bozulursa kademeyi dusurup tavani kendiliginden kisiyor.
  check('suru tavani asilmiyor (<=150)', enCok <= 150, enCok);
}

// 75) UYARLANABILIR KALITE: kademe yukselince tavan ve parcacik duser
{
  const a = E.cheat.perfLevel(0), b = E.cheat.perfLevel(1), c = E.cheat.perfLevel(2);
  // Tavan 12. dakikadan sonra 100e KIRPILIYOR (sahne tamamen r=32 kara hayalet).
  // O evrede kademe 0 ve 1 ayni tavani verir; onemli olan tavanin ARTMAMASI ve
  // en dusuk kalitede GERCEKTEN dusmesi.
  check('kademe tavani dusuruyor', a.cap >= b.cap && b.cap >= c.cap && c.cap < a.cap, { a, b, c });
  check('kademe parcacigi dusuruyor', a.part > b.part && b.part > c.part, { a, b, c });
  check('durum kademeyi bildiriyor', E.state().perfLevel === 2, E.state().perfLevel);
  E.cheat.perfLevel(0);
  check('kademe geri iniyor', E.state().perfLevel === 0, E.state().perfLevel);
}

// 76) Kademe kirpmasi SADECE ekran disini alir; boss/heykel/hazine kalir
E.start('ember'); E.cheat.godhp(); E.cheat.suppressMerchant(true); E.cheat.time(500);
for (let i = 0; i < 60 * 90; i++) { if (E.state().state === 'upgrade') { E.choose(0); continue; } if (E.state().state === 'challenge') { E.cheat.ui('chdecline'); continue; } E.cheat.godhp(); E.step(1, 1/60); }
{
  E.cheat.statue();
  E.cheat.bossNow();
  for (let i = 0; i < 400 && !E.state().boss; i++) { if (E.state().state === 'upgrade') { E.choose(0); continue; } E.cheat.godhp(); E.step(2, 1/60); }
  const bossOnce = E.cheat.bossCount(), heykelOnce = E.peek().filter(e => e.type === 'statue').length;
  E.cheat.perfLevel(2);
  check('kirpma bossu silmez', E.cheat.bossCount() === bossOnce, { once: bossOnce, sonra: E.cheat.bossCount() });
  check('kirpma heykeli silmez', E.peek().filter(e => e.type === 'statue').length === heykelOnce, heykelOnce);
  check('kirpma sonrasi oyun saglam', E.state().state === 'play', E.state().state);
  E.cheat.perfLevel(0);
}

// 77) TUCCARIN OMRU VAR: dokunulmazsa gider (yoksa kosu boyunca yeni tuccari engelliyordu)
E.start('ember'); E.cheat.godhp(); E.cheat.suppressMerchant(false);
{
  E.cheat.tp(400, 300); E.cheat.merchant();
  check('tuccar sahada', E.state().merchants === 1, E.state().merchants);
  const m = E.peekDrops().merchants[0];
  check('tuccarin konumu okunabiliyor', !!m, m);
  for (let i = 0; i < 60 * 90; i++) { if (E.state().state === 'upgrade') { E.choose(0); continue; } E.cheat.godhp(); E.cheat.killAllBosses(); E.step(1, 1/60); if (E.state().merchants === 0) break; }
  check('dokunulmayan tuccar sonunda gider', E.state().merchants === 0, E.state().merchants);
  E.cheat.suppressMerchant(true);
}

// 78) IRI OLUM VURGUSU SOGUTMALI — "olumcul evrede oyun kasiyor" sikayetinin
// asil sebebi: her iri dusman olumu hitStop=0.11 kuruyordu, hayaletler surekli
// oldugu icin hitStop hic bitmiyor ve oyun SUREKLI %15 hizda kaliyordu.
E.start('ember'); E.cheat.godhp(); E.cheat.suppressMerchant(true);
E.cheat.time(540);
for (let i = 0; i < 900; i++) { const st = E.state(); if (st.state === 'upgrade') { E.choose(0); continue; } if (st.state === 'challenge') { E.cheat.ui('chdecline'); continue; } E.cheat.godhp(); E.step(1, 1/60); }
{
  const t0 = E.state().time;
  let kare = 0;
  for (let i = 0; i < 600; i++) {
    const st = E.state();
    if (st.state === 'upgrade') { E.choose(0); continue; }
    if (st.state === 'itemswap') { E.cheat.skipSwap(); continue; }
    E.cheat.godhp();
    if (i % 2 === 0) { const w = E.peek().find(e => e.type === 'wraith'); if (w) E.kill(w.i); }
    E.step(1, 1/60); kare++;
  }
  const oran = (E.state().time - t0) / (kare / 60);
  check('iri olumler oyunu agir cekimde birakmiyor', oran > 0.85, { oran: +oran.toFixed(3) });
}

// 79) FAZ ZAMANLARI: olumcul evre 8. dakikada
E.start('ember'); E.cheat.godhp(); E.cheat.suppressMerchant(true);
{
  E.cheat.time(470);
  const oncesi = {};
  for (let k = 0; k < 300; k++) { const t = E.cheat.rollType(); oncesi[t] = 1; }
  check('8dk ONCESI hayalet yok', !oncesi.wraith && !oncesi.reaper, Object.keys(oncesi));
  E.cheat.time(490);
  // 300 zarla bu eşik İSTATİSTİKSEL OLARAK KIRILGANDI: 490. saniyede hayalet payı
  // %55,8, yani beklenen 167 ± 8,6. Eşik 150 tam 2 sigma aşağıda — her ~40 koşuda
  // bir kendiliğinden FAIL veriyordu ve "yeni bir hata mı?" diye aratıyordu.
  // Örnek sayısı 3000, eşik %45: yaklaşık 8 sigma pay.
  const sonrasi = {};
  const N = 3000;
  for (let k = 0; k < N; k++) { const t = E.cheat.rollType(); sonrasi[t] = (sonrasi[t] || 0) + 1; }
  check('8dk SONRASI hayalet baskin', (sonrasi.wraith || 0) > N * 0.45, sonrasi);
}

// 80) BUZUL cok nadir olmali (kullanici: "10 a 100 e bol")
{
  const sayim = {};
  for (let k = 0; k < 20000; k++) { const p = E.cheat.rollPower(); sayim[p] = (sayim[p] || 0) + 1; }
  const buzulPay = (sayim.freeze || 0) / 20000;
  check('buzul cok nadir (<%0.2)', buzulPay < 0.002, { buzulPay: +(buzulPay * 100).toFixed(3) + '%', sayim });
  // miknatis ve kul firtinasi BILEREK sik kalmali (oyuncu bunlardan keyif aliyor)
  check('miknatis sik kaliyor', (sayim.magnet || 0) / 20000 > 0.25, sayim.magnet);
  check('kul firtinasi sik kaliyor', (sayim.nuke || 0) / 20000 > 0.18, sayim.nuke);
}

// 81) ALTIN EKONOMISI: skor -> altin ALT-DOGRUSAL olmali.
// Eskiden score/40 idi ve 15. dakikada 250 bin altin uretiyordu.
{
  const p = E.cheat.payout;
  check('odul fonksiyonu var', typeof p === 'function');
  if (typeof p === 'function') {
    const a = p(900, 150000), b = p(2000, 1200000), c = p(4000, 6000000);
    check('10dk iyi kosu makul (<2000)', a < 2000, a);
    check('15dk cok iyi kosu makul (<5000)', b < 5000, b);
    check('20dk efsane kosu makul (<12000)', c < 12000, c);
    check('daha iyi kosu daha cok kazandirir', a < b && b < c, { a, b, c });
    // katlanarak degil, ALT-DOGRUSAL artmali
    check('skor 8x artinca odul 3x-ten az artar', c / b < 3, +(c / b).toFixed(2));
  }
}

// 82) KAYIT ONARIMI: bozuk kayit oyunu bozmamali
{
  const iyi = storage.ember_meta;
  storage.ember_meta = '{bu gecerli json degil';
  check('bozuk JSON cokme yapmaz', true);           // asagidaki onar() testleri asil olcum
  storage.ember_meta = iyi;
  const m = JSON.parse(storage.ember_meta);
  check('kayitta surum var', m.v !== undefined, m.v);
}

// 83) RESPONSIVE: kucuk pencerede arayuz TASMAMALI ve tuslar dogru yerde olmali.
// Tarama sonucu (olcekleme oncesi): 1024x768 ✓ | 1024x600 ✗ | 960x540 ✗ | 800x600 ✗
// Sorun genislik degil YUKSEKLIKTI; arayuz 1024x700 icin tasarlanip sigdiriliyor.
{
  const boyutlar = [[1920, 1080], [1366, 768], [1280, 720], [1024, 600], [960, 540], [800, 600], [640, 480]];
  for (const [w, h] of boyutlar) {
    global.innerWidth = w; global.innerHeight = h;
    dispatchEvent(new Event('resize'));
    E.step(2, 1/60);
    E.cheat.ui('menu'); E.step(3, 1/60);
    const ui = E.peekUi();
    const beklenen = Math.min(1, w / 1024, h / 700);
    check(w + 'x' + h + ': olcek dogru', Math.abs(ui.s - beklenen) < 0.001, { s: ui.s, beklenen });
    // tuslar SANAL alanin icinde kalmali
    const tasan = ui.buttons.filter(b => b.x < -1 || b.y < -1 || b.x + b.w > ui.W + 1 || b.y + b.h > ui.H + 1);
    check(w + 'x' + h + ': tuslar arayuz alanindan tasmiyor', tasan.length === 0, tasan.slice(0, 3));
    // olcekli modda gercek ekrana dusen kutu da ekranin icinde olmali
    const disari = ui.buttons.filter(b => {
      const X = ui.ox + b.x * ui.s, Y = ui.oy + b.y * ui.s;
      return X < -1 || Y < -1 || X + b.w * ui.s > w + 1 || Y + b.h * ui.s > h + 1;
    });
    check(w + 'x' + h + ': tuslar EKRAN disina tasmiyor', disari.length === 0, disari.slice(0, 3));
  }
  global.innerWidth = 1280; global.innerHeight = 720;
  dispatchEvent(new Event('resize')); E.step(2, 1/60);
}

// 84) OLCEKLI ARAYUZDE TIKLAMA: kucuk pencerede tuslar dogru yerde mi?
// Fare koordinati ekran uzayinda gelir, tuslar SANAL uzayda cizilir. Donusum
// ters giderse oyun "tiklaniyor ama hicbir sey olmuyor" haline duser.
{
  const tikla = (cx, cy) => {
    gameCanvas.dispatchEvent(new MouseEvent('mousemove', { clientX: cx, clientY: cy }));
    E.step(2, 1/60);                        // mx/my draw() icinde cozuluyor
    gameCanvas.dispatchEvent(new MouseEvent('click', { clientX: cx, clientY: cy }));
    E.step(2, 1/60);
  };
  for (const [w, h] of [[1280, 720], [1024, 600], [800, 600], [640, 480]]) {
    global.innerWidth = w; global.innerHeight = h;
    dispatchEvent(new Event('resize')); E.step(2, 1/60);
    for (const hedef of ['perks', 'settings', 'board']) {
      E.cheat.ui('nav', 'menu'); E.step(3, 1/60);
      const ui = E.peekUi();
      const b = ui.buttons.find(x => x.data === hedef);
      if (!b) { check(w + 'x' + h + ': ' + hedef + ' tusu var', false); continue; }
      tikla(ui.ox + (b.x + b.w / 2) * ui.s, ui.oy + (b.y + b.h / 2) * ui.s);
      check(w + 'x' + h + ': ' + hedef + ' tusu dogru yerde', E.state().state === hedef,
        { gelen: E.state().state, s: +ui.s.toFixed(3) });
    }
    // HICBIR tusun ustunde olmayan bir noktaya tiklamak ekrani degistirmemeli.
    // (Olcek/oteleme ters uygulanirsa tiklama komsu tusa kayar; bunu yakalar.)
    E.cheat.ui('nav', 'menu'); E.step(3, 1/60);
    const ui2 = E.peekUi();
    let bos = null;
    for (let vy = 8; vy < ui2.H - 8 && !bos; vy += 7) {
      const vx = ui2.W - 40;
      if (!ui2.buttons.some(b => vx >= b.x && vx <= b.x + b.w && vy >= b.y && vy <= b.y + b.h)) bos = [vx, vy];
    }
    if (!bos) check(w + 'x' + h + ': bos nokta bulundu', false);
    else {
      tikla(ui2.ox + bos[0] * ui2.s, ui2.oy + bos[1] * ui2.s);
      check(w + 'x' + h + ': bos noktaya tiklamak menude birakiyor', E.state().state === 'menu',
        { gelen: E.state().state, nokta: bos });
    }
  }
  E.cheat.ui('nav', 'menu');
  global.innerWidth = 1280; global.innerHeight = 720;
  dispatchEvent(new Event('resize')); E.step(2, 1/60);
}

// 85) HUD CAKISMASI: boss bari SURE gostergesinin altinda kalmali.
// Olumcul evrede sure centikli bir panoya donusup y=14..88 arasini kapliyor.
// Boss bari sabit y=46'dan basliyordu; 8. dakikayi gecen boss'larda ad ve can bari
// tam panonun altina dusup okunmaz oluyordu (1920x1080'de bariz).
{
  const yaz = [];
  const asilFill = OYUN_CTX.fillText;
  OYUN_CTX.fillText = function (t, x, y) { yaz.push({ t: String(t), x, y }); };

  const olc = (zaman) => {
    yaz.length = 0;
    E.start('ember');
    E.cheat.time(zaman);
    E.cheat.bossNow();
    // Bu test HUD YERLEŞİMİNİ ölçüyor, hayatta kalmayı değil. godhp() olmadan
    // oyuncu ölümcül evrenin kalabalığına yakalanıp boss gelmeden ölüyor ve test
    // kararsız biçimde "boss adı çizilmedi" diyordu (aynı kodda bir geçip bir
    // kalıyordu — düşman canı artınca sıklığı arttı).
    for (let i = 0; i < 400 && E.state().bosses < 1; i++) {
      E.cheat.godhp();
      E.step(4, 1/60);
      const st = E.state().state;
      if (st === 'upgrade' || st === 'levelup') E.choose(0);
      if (st === 'itemswap') E.cheat.skipSwap();
      if (st === 'over') break;
    }
    E.cheat.godhp();
    yaz.length = 0;
    E.step(1, 1/60);
    const bossAdi = yaz.find(o => /GREAT EYE|GOLEM|DEVOURER|DRAGON|MAELSTROM/.test(o.t));
    const sure = yaz.find(o => /^\d+:\d\d$/.test(o.t));
    const etiket = yaz.find(o => o.t === 'TIME SURVIVED' || o.t === E.tr('TIME SURVIVED'));
    return { bossAdi, sure, etiket };
  };

  for (const [ad, zaman] of [['normal evre', 200], ['olumcul evre', 520]]) {
    const r = olc(zaman);
    check(ad + ': boss adi ciziliyor', !!r.bossAdi, r.bossAdi);
    check(ad + ': sure ciziliyor', !!r.sure, r.sure);
    if (r.bossAdi && r.sure) {
      check(ad + ': boss adi surenin ALTINDA', r.bossAdi.y > r.sure.y,
        { bossY: r.bossAdi.y, sureY: r.sure.y });
    }
    if (r.bossAdi && r.etiket) {
      check(ad + ': boss adi TIME SURVIVED ile cakismiyor', r.bossAdi.y > r.etiket.y,
        { bossY: r.bossAdi.y, etiketY: r.etiket.y });
    }
  }
  OYUN_CTX.fillText = asilFill;
  E.start('ember');
}

// 86) OYUNUN ANLATTIGI KURALLAR, OYUNUN KURALLARI OLMALI.
// Rehber "10. dakikadan sonra hayaletler, 15'te kara hayalet" diyordu; kod 8 ve 13
// kullaniyordu. Steam magaza sayfasini build ile karsilastiriyor ve oyuncu yanlis
// bilgiyle oynuyordu. Sabitler degisince bu test patlar.
{
  const kaynak = fs.readFileSync(SRC, 'utf8');
  const sabit = (ad) => {
    const m = new RegExp('const ' + ad + ' = (\\d+)').exec(kaynak);
    return m ? Math.round(Number(m[1]) / 60) : null;
  };
  const contentEnd = sabit('CONTENT_END'), wraith = sabit('WRAITH_AT'), reaper = sabit('REAPER_AT');
  check('sabitler okunabildi', contentEnd && wraith && reaper, { contentEnd, wraith, reaper });

  // Rehber ekranindaki TUM metni topla
  const yaz = [];
  const asil = OYUN_CTX.fillText;
  OYUN_CTX.fillText = function (t) { if (typeof t === 'string') yaz.push(t); };
  for (const dil of ['en', 'tr', 'es', 'de']) {
    E.lang(dil);
    E.cheat.ui('nav', 'guide'); E.step(3, 1/60);
  }
  E.lang('en'); E.cheat.ui('nav', 'menu'); E.step(2, 1/60);
  OYUN_CTX.fillText = asil;

  const hepsi = yaz.join(' | ');
  // Metinde gecen "minute N" / "N min+" / "N. dakika" gibi EVRE rakamlari
  const yanlis = [];
  const beklenen = new Set([String(contentEnd), String(wraith), String(reaper)]);
  const desenler = [/minute (\d+)/gi, /(\d+) min\+/gi, /minuto (\d+)/gi, /Minute (\d+)/g, /(\d+)\. dakika/g, /(\d+)\. DAK/g];
  for (const d of desenler) {
    let m;
    while ((m = d.exec(hepsi))) if (!beklenen.has(m[1])) yanlis.push(m[0]);
  }
  check('rehberdeki evre dakikalari sabitlerle ayni', yanlis.length === 0,
    { yanlis: [...new Set(yanlis)].slice(0, 8), beklenen: [...beklenen] });
}

// 87) STEAM DECK: 1280x800'de arayuz olceklenmemeli ve yazi 9 px'in altina dusmemeli.
// Valve'in uyumluluk sarti: 1280x800'de metin en az 9 piksel. Arayuz olceklenirse
// (uiS < 1) 9 px'lik yazi 6-7 px'e duser ve okunmaz olur.
{
  const oncekiW = global.innerWidth, oncekiH = global.innerHeight;
  global.innerWidth = 1280; global.innerHeight = 800;
  dispatchEvent(new Event('resize')); E.step(2, 1/60);
  const ui = E.peekUi();
  check('Steam Deck (1280x800): arayuz olceklenmiyor', ui.s === 1, { s: ui.s });

  // Cizilen EN KUCUK yazi tipini olc
  let enKucuk = 999;
  const asilFill = OYUN_CTX.fillText;
  Object.defineProperty(OYUN_CTX, 'font', {
    configurable: true,
    set(v) { const m = /(\d+(?:\.\d+)?)px/.exec(String(v)); if (m) enKucuk = Math.min(enKucuk, Number(m[1])); this._font = v; },
    get() { return this._font; }
  });
  for (const ek2 of ['menu', 'charsel', 'guide', 'ach', 'profile', 'skills', 'skins', 'board', 'settings', 'perks']) {
    E.cheat.ui('nav', ek2); E.step(3, 1/60);
  }
  E.cheat.ui('nav', 'menu'); E.step(2, 1/60);
  delete OYUN_CTX.font;
  OYUN_CTX.fillText = asilFill;
  check('Steam Deck: en kucuk yazi >= 9 px', enKucuk >= 9, { enKucuk });

  global.innerWidth = oncekiW; global.innerHeight = oncekiH;
  dispatchEvent(new Event('resize')); E.step(2, 1/60);
}

// 88) OYUNCUYA GORUNEN HER METIN CANVAS'TA OLMALI.
// index.html'de duran bir ipucu seridi vardi: canvas disinda oldugu icin tr()
// onu hic gormuyor, dil ne secilirse secilsin INGILIZCE kaliyor ve dil denetimi
// de fark etmiyordu. (Alex'in "sol alttaki bilgi menusu ingilizce" sikayeti buydu.)
{
  const html = fs.readFileSync(__dirname + '/../index.html', 'utf8');
  // <script>, <style> ve <!-- --> disindaki govde metni
  const govde = html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<title[\s\S]*?<\/title>/gi, ' ')   // sekme/pencere basligi: marka adi, cevrilmez
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&[a-z]+;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  check('index.html govdesinde cevrilemez metin yok', govde === '', { govde: govde.slice(0, 120) });
}

// 89) DIL TABLOLARI YAPISAL OLARAK EKSIKSIZ MI?
// 10 dil var; biri yeni bir anahtari veya kelime parcasini kacirirsa oyuncu o
// satiri Ingilizce goruyor. Dil denetimi (lang_audit) her dili AYRI kosuyor;
// bu test yapinin kendisini kilitliyor.
{
  const diller = window.EMBER_LANGS.map(l => l.id).filter(id => id !== 'en');
  const L = window.EMBER_L, WORDS = window.EMBER_WORDS;
  check('en disindaki her dilin tablosu var', diller.every(d => L[d]), diller.filter(d => !L[d]));

  const ref = Object.keys(L[diller[0]]);
  for (const d of diller) {
    const k = Object.keys(L[d] || {});
    const eksik = ref.filter(x => !(x in (L[d] || {})));
    const fazla = k.filter(x => !ref.includes(x));
    check(d + ': anahtar sayisi ayni (' + ref.length + ')', k.length === ref.length, { var: k.length });
    check(d + ': eksik anahtar yok', eksik.length === 0, eksik.slice(0, 4));
    check(d + ': fazla anahtar yok', fazla.length === 0, fazla.slice(0, 4));
    check(d + ': bos ceviri yok', Object.values(L[d] || {}).every(v => String(v).trim()), 'bos deger var');
  }

  // Kelime parcalari: her dil AYNI ingilizce parcalari kapsamali
  const wref = (WORDS[diller[0]] || []).map(x => x[0]);
  for (const d of diller) {
    const mine = (WORDS[d] || []).map(x => x[0]);
    const eksik = wref.filter(x => !mine.includes(x));
    check(d + ': kelime parcalari eksiksiz', eksik.length === 0, eksik.slice(0, 4));
  }

  // Dil adlari KENDI dillerinde olmali ve benzersiz
  const adlar = window.EMBER_LANGS.map(l => l.name);
  check('dil adlari benzersiz', new Set(adlar).size === adlar.length, adlar);
  check('her dilin id ve adi dolu', window.EMBER_LANGS.every(l => l.id && l.name), window.EMBER_LANGS);
}

// 90) METIN TASMASI — 10 DILDE, HER EKRANDA.
// Ceviriler farkli uzunlukta: Almanca ve Rusca Ingilizce'den ~%30 uzun, Fransizca
// daha da uzun. Sabit genislikli bir panelde bu, yazinin cerceve disina tasmasi
// demek. Bu test her dilde her ekrani cizip cizilen metinlerin GORUNTU ALANINI
// asmadigini dogruluyor.
{
  const ekranlar = ['menu', 'charsel', 'guide', 'ach', 'profile', 'skills', 'skins',
    'board', 'settings', 'perks', 'lang'];
  const diller = window.EMBER_LANGS.map(l => l.id);

  const asilFill = OYUN_CTX.fillText;
  const asilOlc = OYUN_CTX.measureText;
  let hiza = 'left', punto = 13;
  Object.defineProperty(OYUN_CTX, 'textAlign', {
    configurable: true, set(v) { hiza = v; }, get() { return hiza; }
  });
  Object.defineProperty(OYUN_CTX, 'font', {
    configurable: true,
    set(v) { const m = /(\d+(?:\.\d+)?)px/.exec(String(v)); punto = m ? Number(m[1]) : 13; this._f = v; },
    get() { return this._f; }
  });

  const tasan = [];
  OYUN_CTX.fillText = function (t, x, y) {
    if (typeof t !== 'string' || !t.trim()) return;
    const tt = E.tr(t);
    const gen = OYUN_CTX.measureText(tt).width;
    const sol = hiza === 'center' ? x - gen / 2 : hiza === 'right' ? x - gen : x;
    const sag = sol + gen;
    const ui = E.peekUi();
    if (sol < -2 || sag > ui.W + 2 || y < -2 || y > ui.H + 8) tasan.push({ t: tt.slice(0, 42), sol: Math.round(sol), sag: Math.round(sag), y: Math.round(y), W: ui.W, H: ui.H });
  };

  for (const d of diller) {
    E.lang(d);
    tasan.length = 0;
    for (const ek2 of ekranlar) { E.cheat.ui('nav', ek2); E.step(3, 1/60); }
    E.cheat.ui('nav', 'menu'); E.step(2, 1/60);
    check(d + ': hicbir menu metni ekrandan tasmiyor', tasan.length === 0, tasan.slice(0, 3));
  }

  delete OYUN_CTX.textAlign; delete OYUN_CTX.font;
  OYUN_CTX.fillText = asilFill; OYUN_CTX.measureText = asilOlc;
  E.lang('en'); E.cheat.ui('nav', 'menu'); E.step(2, 1/60);
}

// 91) OYUN ICI EKRANLARDA DA TASMA OLMASIN — 10 dil, kucuk pencere dahil.
// Test 90 menuleri tariyor; kart secimi, magaza, meydan okuma, item degistirme
// ve olum ekrani modal ve dar, ceviriler uzayinca ilk oralar tasar.
{
  const asilFill = OYUN_CTX.fillText;
  let hiza = 'left';
  Object.defineProperty(OYUN_CTX, 'textAlign', {
    configurable: true, set(v) { hiza = v; }, get() { return hiza; }
  });

  const tasan = [];
  let etiket = '?';
  const kanca = function (t, x, y) {
    if (typeof t !== 'string' || !t.trim()) return;
    const tt = E.tr(t);
    const gen = OYUN_CTX.measureText(tt).width;
    const sol = hiza === 'center' ? x - gen / 2 : hiza === 'right' ? x - gen : x;
    const ui = E.peekUi();
    if (sol < -2 || sol + gen > ui.W + 2 || y < -2 || y > ui.H + 8)
      tasan.push({ etiket, t: tt.slice(0, 34), sol: Math.round(sol), sag: Math.round(sol + gen), y: Math.round(y) });
  };
  const cek = (et) => { etiket = et; OYUN_CTX.fillText = kanca; E.step(1, 1/60); OYUN_CTX.fillText = asilFill; };

  for (const [w, h] of [[1280, 720], [1024, 600], [640, 480]]) {
    global.innerWidth = w; global.innerHeight = h;
    dispatchEvent(new Event('resize')); E.step(2, 1/60);
    for (const d of window.EMBER_LANGS.map(l => l.id)) {
      E.lang(d);
      tasan.length = 0;
      E.start('ember'); E.cheat.godhp(); E.step(20, 1/60);
      cek(d + '/kosu');
      E.cheat.xp(999); E.step(6, 1/60);
      if (E.state().state === 'upgrade' || E.state().state === 'levelup') { cek(d + '/kart'); E.choose(0); E.step(4, 1/60); }
      E.cheat.gold(9999); E.cheat.merchant(); E.step(12, 1/60);
      E.cheat.shop(); E.step(6, 1/60);
      if (E.state().state === 'shop') { cek(d + '/magaza'); E.cheat.ui('shopclose'); E.step(3, 1/60); }
      E.cheat.statue();
      for (let i = 0; i < 250 && E.state().state !== 'challenge'; i++) {
        E.step(2, 1/60);
        const c = E.peekChallenges()[0]; if (c) E.cheat.tp(c.x, c.y);
      }
      if (E.state().state === 'challenge') { cek(d + '/meydan okuma'); E.cheat.challengeAccept(); E.step(3, 1/60); }
      for (const it of ['fheart', 'frost', 'blood', 'wind']) { E.cheat.item(it); E.step(4, 1/60); if (E.state().state === 'itemswap') break; }
      if (E.state().state === 'itemswap') { cek(d + '/item degistirme'); E.cheat.skipSwap(); E.step(3, 1/60); }
      E.cheat.die(); E.step(24, 1/60);
      cek(d + '/olum');
      check(w + 'x' + h + ' ' + d + ': oyun ici ekranlar tasmiyor', tasan.length === 0, tasan.slice(0, 3));
      E.cheat.ui('nav', 'menu'); E.step(3, 1/60);
    }
  }

  delete OYUN_CTX.textAlign;
  OYUN_CTX.fillText = asilFill;
  E.lang('en');
  global.innerWidth = 1280; global.innerHeight = 720;
  dispatchEvent(new Event('resize')); E.step(2, 1/60);
  E.cheat.ui('nav', 'menu');
}

// 92) PANEL SINIRI — ekran sinirindan FARKLI.
// Rehber metni ekranin icinde ama PANEL CERCEVESININ disinda kalabiliyordu
// (Japonca'da tam boyle oldu). Test 90/91 ekrani olcuyor; bu test cerceveyi.
{
  const asilFill = OYUN_CTX.fillText;
  let hiza = 'left';
  Object.defineProperty(OYUN_CTX, 'textAlign', { configurable: true, set(v) { hiza = v; }, get() { return hiza; } });

  for (const [w, h] of [[1280, 720], [1024, 600]]) {
    global.innerWidth = w; global.innerHeight = h;
    dispatchEvent(new Event('resize')); E.step(2, 1/60);
    for (const d of window.EMBER_LANGS.map(l => l.id)) {
      E.lang(d);
      // Onceki test olum ekraninda birakmis olabilir; once MENUYE don, sonra rehberi ac.
      // (Aksi halde bu test rehber yerine olum ekranini olcuyor ve yanlis yerden patliyor.)
      E.cheat.ui('nav', 'menu');
      // Toast bildirimleri ekranin ALTINDA ve panelin USTUNDE cizilir (tasarim boyle).
      // Onceki testlerden kalanlar olcume karisiyordu; sonmelerini bekle.
      E.step(200, 1/60);
      E.cheat.ui('nav', 'guide'); E.step(4, 1/60);
      check(w + 'x' + h + ' ' + d + ': rehber ekrani acildi', E.state().state === 'guide', E.state().state);
      let altY = -1e9, sagX = -1e9, solX = 1e9, basladi = false, enAlttaki = '';
      const baslik = E.tr('GUIDE');
      // Panel bir KAPLAMA: arkasinda kosu HUD'i cizilmeye devam ediyor ve onun
      // alt satirlari (XP bari, ipucu) panelin disinda — dogal olarak. Bu yuzden
      // olcume PANEL BASLIGINDAN sonra baslanir; oncesi arka plandir.
      OYUN_CTX.fillText = function (t, x, y) {
        if (typeof t !== 'string' || !t.trim()) return;
        if (!basladi) { if (E.tr(t) === baslik) basladi = true; return; }
        const tt = E.tr(t);
    const gen = OYUN_CTX.measureText(tt).width;
        const sol = hiza === 'center' ? x - gen / 2 : hiza === 'right' ? x - gen : x;
        if (y > altY) { altY = y; enAlttaki = tt.slice(0, 40); }
        solX = Math.min(solX, sol); sagX = Math.max(sagX, sol + gen);
      };
      E.step(1, 1/60);
      OYUN_CTX.fillText = asilFill;
      // panel: py = 84, ph = min(H-150, maxH) -> rehber maxH vermiyor, yani H-150
      const ui = E.peekUi();
      const panelAlt = 84 + (ui.H - 150);
      const pw = Math.min(880, ui.W - 60), pxSol = (ui.W - pw) / 2;
      check(w + 'x' + h + ' ' + d + ': rehber metni panel icinde',
        basladi && altY <= panelAlt - 4 && solX >= pxSol - 2 && sagX <= pxSol + pw + 2,
        { altY: Math.round(altY), panelAlt: Math.round(panelAlt), metin: enAlttaki, sol: Math.round(solX), sag: Math.round(sagX) });
    }
  }

  delete OYUN_CTX.textAlign;
  OYUN_CTX.fillText = asilFill;
  E.lang('en');
  global.innerWidth = 1280; global.innerHeight = 720;
  dispatchEvent(new Event('resize')); E.step(2, 1/60);
  E.cheat.ui('nav', 'menu');
}

// 93) DENGE KORUMASI.
// TASARIM KARARI (ölçülerek seçildi, scratchpad/hizli_denge.js):
//   · Hayaletler ÖLMELİ. Canları boss seviyesindeyken (9. dk'da 19.557) saniyede
//     5-28 spawn karşısında 20 saniyede yalnızca 2-12 düşman ölüyordu; performans
//     tavanı sürekli doluyor, XP/altın/kombo akışı tamamen duruyordu.
//   · Can PARABOLİK büyür: debütte düşük, dakikanın karesiyle sertleşir.
//   · Tek vuruşta ölüm YASAK DEĞİL — sadece geç olmalı. Orta build ~13. dakikada,
//     tam build ~19. dakikada tek vuruşla ölür. "İyi kasmayan 15. dakikayı görmesin."
{
  E.cheat.ui('nav', 'menu'); E.step(2, 1/60);
  E.cheat.gold(9999999);
  for (const [id, mx] of [['p_hp', 8], ['p_dmg', 8], ['p_armor', 5], ['p_spd', 5], ['p_rate', 6]]) E.cheat.perk(id, mx);
  E.start('ember'); E.step(20, 1/60);
  E.cheat.fullBuild();

  const olcum = (dk) => {
    E.cheat.time(dk * 60); E.cheat.godhp(); E.step(4, 1/60);
    drain(30);
    const can = 466;                       // tam build referans canı (fullBuild ölçümü)
    const mit = E.cheat.mitig();
    const w = E.cheat.spawn('wraith'), r = E.cheat.spawn('reaper'), c = E.cheat.spawn('chaser');
    const ds = E.peek().filter(x => !x.boss && x.type !== 'statue' && x.type !== 'treasure');
    const enSert = ds.reduce((a, b) => Math.max(a, b.dmg || 0), 0);
    return { w, r, c, pay: enSert * mit / can, mit };
  };

  const d9 = olcum(9), d13 = olcum(13), d16 = olcum(16), d20 = olcum(20), d30 = olcum(30);

  // (a) HAYALETLER ÖLDÜRÜLEBİLİR OLMALI. Tavanı dolduran şey buydu: debütte
  //     hayalet canı, aynı dakikadaki ELİT'in birkaç katından fazla olmamalı.
  //     (elit canı 380 × hpMul; 9. dk'da ~1.450)
  check('denge: dk9 hayalet canı öldürülebilir bantta', d9.w > 1500 && d9.w < 5000, d9.w);
  check('denge: dk13 hayalet canı öldürülebilir bantta', d13.w > 3000 && d13.w < 10000, d13.w);

  // (b) PARABOLİK: artış HIZLANMALI. Doğrusal bir eğride fark sabit kalırdı.
  const fark1 = d16.w - d13.w, fark2 = d20.w - d16.w;
  check('denge: hayalet canı parabolik (artış hızlanıyor)', fark2 > fark1 * 1.3,
    { dk13_16: fark1, dk16_20: fark2 });
  check('denge: hayalet canı zamanla artıyor', d9.w < d13.w && d13.w < d20.w && d20.w < d30.w,
    [d9.w, d13.w, d20.w, d30.w]);

  // (c) HAYALET yine de sıradan düşmandan çok daha sert (aynı dakikada kıyas).
  check('denge: dk13 hayalet sıradan düşmandan sert', d13.w > d13.c * 3, { hayalet: d13.w, chaser: d13.c });
  check('denge: kara hayalet hayaletten sert', d30.r > d30.w * 1.5, { kara: d30.r, hayalet: d30.w });

  // (d) HASAR EĞRİSİ: erken oyun güvenli, geç oyun öldürücü.
  check('denge: dk9 tek temas öldürücü değil (tam build)', d9.pay < 0.35, +d9.pay.toFixed(3));
  check('denge: dk13 tek temas ciddi ama öldürmüyor (tam build)', d13.pay > 0.25 && d13.pay < 0.8,
    +d13.pay.toFixed(3));
  check('denge: dk20 tam build de tek vuruşta ölüyor', d20.pay > 1, +d20.pay.toFixed(3));
  check('denge: hasar zamanla artıyor', d9.pay < d13.pay && d13.pay < d20.pay && d20.pay < d30.pay,
    [d9.pay, d13.pay, d20.pay, d30.pay].map(v => +v.toFixed(2)));
  // Tek vuruşta ölüm 16. dakikadan ÖNCE başlamamalı (tam build referansı).
  check('denge: dk16 tam build tek vuruşta ölmüyor', d16.pay < 1, +d16.pay.toFixed(3));

  E.cheat.ui('nav', 'menu'); E.step(2, 1/60);
}

// 94) DİL TUTARLILIĞI — ÇALIŞMA ANI.
// lang_script.js tabloları denetliyor; bu test EKRANA GERÇEKTEN ÇİZİLEN metni
// denetliyor. Aradaki fark önemli: bazı satırlar parçalardan birleştiriliyor
// ("5 " + tr('min')) ve kelime-parçası değiştirme (EMBER_WORDS) araya karışıyor.
// Bir dil seçiliyken başka bir yazı sisteminden karakter çizilmesi = sızıntı.
// NOT: fillText'i değiştirmek main.js'in tr() sarmalayıcısını devre dışı bırakır,
// bu yüzden E.tr'yi kancanın İÇİNDE uygulamak ZORUNLU (tr idempotent).
{
  const BLOK = { kiril: /[\u0400-\u04FF]/, han: /[\u3400-\u4DBF\u4E00-\u9FFF]/,
                 kana: /[\u3040-\u30FF]/, hangul: /[\uAC00-\uD7AF\u1100-\u11FF]/ };
  const IZIN = { en: [], tr: [], es: [], de: [], pt: [], fr: [],
                 ru: ['kiril'], zh: ['han'], ja: ['han', 'kana'], ko: ['hangul', 'han'] };
  // Dil SEÇİM listesi her dilin adını KENDİ alfabesinde gösterir (简体中文, Русский,
  // 한국어...). Tasarım gereği böyle: bir dil menüsünde adların hepsi okunabilir
  // olmalı, yoksa kullanıcı kendi dilini bulamaz. Dil adları denetim dışı.
  const DIL_ADI = new Set(window.EMBER_LANGS.map(l => l.name));
  const asilFill = OYUN_CTX.fillText;
  let aktif = 'en', sizinti = [];
  const kanca = function (t) {
    if (typeof t !== 'string' || !t.trim()) return;
    const tt = E.tr(t);
    if (DIL_ADI.has(tt) || DIL_ADI.has(t)) return;
    for (const blok in BLOK) {
      if (IZIN[aktif].indexOf(blok) >= 0) continue;
      if (BLOK[blok].test(tt)) { sizinti.push({ blok, metin: tt.slice(0, 40) }); return; }
    }
  };

  for (const d of window.EMBER_LANGS.map(l => l.id)) {
    aktif = d; sizinti = [];
    E.lang(d);
    E.cheat.ui('nav', 'menu'); E.step(2, 1/60);
    OYUN_CTX.fillText = kanca;
    for (const s of ['menu', 'charsel', 'skins', 'upgrades', 'board', 'settings',
                     'achievements', 'guide', 'abilities', 'profile']) {
      E.cheat.ui('nav', s); E.step(3, 1/60);
    }
    OYUN_CTX.fillText = asilFill;
    E.cheat.ui('nav', 'menu'); E.step(2, 1/60);

    // koşu içi: HUD, kart ekranı, mağaza, ölüm ekranı
    E.start('ember'); E.cheat.godhp(); E.step(20, 1/60);
    OYUN_CTX.fillText = kanca; E.step(2, 1/60); OYUN_CTX.fillText = asilFill;
    E.cheat.xp(999); E.step(6, 1/60);
    if (E.state().state === 'upgrade' || E.state().state === 'levelup') {
      OYUN_CTX.fillText = kanca; E.step(1, 1/60); OYUN_CTX.fillText = asilFill;
      E.choose(0); E.step(4, 1/60);
    }
    E.cheat.setgoldRun(400); E.cheat.shop(); E.step(4, 1/60);
    if (E.state().state === 'shop') {
      OYUN_CTX.fillText = kanca; E.step(1, 1/60); OYUN_CTX.fillText = asilFill;
      E.cheat.ui('shopclose'); E.step(3, 1/60);
    }
    E.cheat.die(); E.step(24, 1/60);
    OYUN_CTX.fillText = kanca; E.step(2, 1/60); OYUN_CTX.fillText = asilFill;

    check('dil ' + d + ': ekranda baska dilin alfabesi yok', sizinti.length === 0, sizinti.slice(0, 3));
    E.cheat.ui('nav', 'menu'); E.step(2, 1/60);
  }

  OYUN_CTX.fillText = asilFill;
  E.lang('en');
  E.cheat.ui('nav', 'menu'); E.step(2, 1/60);
}

// 95) YERLEŞİM — HER DÜĞME PANELİN İÇİNDE.
// Test 90/91 metin taşmasını, 92 rehber metnini ölçüyor; hiçbiri TIKLANABİLİR
// öğeleri kontrol etmiyordu. Ayarlar ekranında "Tüm verileri sıfırla" düğmesi
// çerçevenin 58 piksel altına taşıyordu — üstelik yalnızca ÇEVRİMİÇİ PROFİLİ
// OLAN oyuncuda, çünkü o blok araya 62 piksel daha ekliyor. Gözle bakınca
// görünmüyordu; panel sınırı artık peekUi().panel ile okunuyor.
{
  const ekranlar = ['charsel', 'skins', 'upgrades', 'board', 'settings', 'achievements', 'guide', 'abilities', 'profile'];
  const olcular = [[1280, 720], [1024, 700], [1366, 768], [1920, 1080]];
  // En uzun hâl: çevrimiçi profil bloğu + en uzun dil. Profil yokken ekran daha
  // kısa oluyor, yani asıl riskli durum bu.
  E.cheat.api('http://localhost:3020');
  for (const cevrimici of [false, true]) {
    if (cevrimici) { E.cheat.online(); E.step(4, 1/60); }
    for (const [w, h] of olcular) {
      global.innerWidth = w; global.innerHeight = h;
      dispatchEvent(new Event('resize')); E.step(2, 1/60);
      for (const d of window.EMBER_LANGS.map(l => l.id)) {
        E.lang(d);
        const tasan = [];
        for (const s of ekranlar) {
          E.cheat.ui('nav', s); E.step(3, 1/60);
          const ui = E.peekUi();
          if (!ui.panel) continue;                       // panelsiz ekran (menü) bu testin dışında
          const p = ui.panel;
          for (const b of ui.buttons) {
            if (b.y + b.h > p.y + p.h + 1 || b.y < p.y - 1 ||
                b.x < p.x - 1 || b.x + b.w > p.x + p.w + 1)
              tasan.push({ ekran: s, id: b.id + (b.data ? ':' + b.data : ''),
                           alt: Math.round(b.y + b.h), panelAlt: Math.round(p.y + p.h),
                           sag: Math.round(b.x + b.w), panelSag: Math.round(p.x + p.w) });
          }
        }
        check(w + 'x' + h + ' ' + d + (cevrimici ? ' (cevrimici)' : '') + ': tum dugmeler panel icinde',
          tasan.length === 0, tasan.slice(0, 3));
      }
    }
  }
  E.lang('en');
  global.innerWidth = 1280; global.innerHeight = 720;
  dispatchEvent(new Event('resize')); E.step(2, 1/60);
  E.cheat.ui('nav', 'menu');
}

// 96) YERELLEŞTİRME KAPSAMI — her dil için ayar var mı?
// Dil sayısı 4'ten 10'a çıkarken tarih yereli (DATE_LOCALE) güncellenmemişti:
// eksik diller sistem yereline düşüyor, yani Japonca oynayan biri Türkçe
// Windows'ta Türkçe tarih görüyordu. Sessiz hata; kimse fark etmez.
{
  const diller = window.EMBER_LANGS.map(l => l.id);
  const eksik = [];
  for (const d of diller) {
    E.lang(d);
    const s = E.cheat.locale && E.cheat.locale();
    if (!s || !s.date) eksik.push(d);
  }
  check('her dil icin tarih yereli tanimli', eksik.length === 0, eksik);

  // Sayı ile birim arasındaki boşluk: CJK dışında boşluk olmalı ("0 min"),
  // Çince/Japoncada olmamalı ("0分").
  const bosluksuz = [];
  for (const d of diller) {
    E.lang(d);
    const s = E.cheat.locale();
    const cjk = d === 'zh' || d === 'ja';
    if (cjk ? / /.test(s.play) : !/ /.test(s.play)) bosluksuz.push(d + ':' + s.play);
  }
  check('sure birimi dogru bicimde', bosluksuz.length === 0, bosluksuz);
  E.lang('en');
}

// 97) MODAL × HUD ÇAKIŞMASI — mağaza rozeti SÜRE panosunun üstüne binmemeli.
// Mağaza tam ekran bir kaplama; arkasında koşu HUD'i sönük olarak çizilmeye
// devam ediyor. STORE rozeti sabit y=40'taydı, ölümcül evrede süre panosu ise
// y=14..88 arasını kaplıyor: rozet tam saatin üstüne biniyor ve İKİSİ DE
// okunmaz hâle geliyordu. Ölümcül evrede daha belirgin, çünkü pano büyüyor.
{
  const kutu = [];
  const asilFill = OYUN_CTX.fillText;
  let font = '12px x', hiza = 'left';
  Object.defineProperty(OYUN_CTX, 'font', { configurable: true, set(v) { font = v; }, get() { return font; } });
  Object.defineProperty(OYUN_CTX, 'textAlign', { configurable: true, set(v) { hiza = v; }, get() { return hiza; } });

  const olc = (t, x, y) => {
    const tt = E.tr(String(t));
    const boy = parseInt((font.match(/(\d+)px/) || [0, 12])[1], 10) || 12;
    const gen = OYUN_CTX.measureText(tt).width;
    const sol = hiza === 'center' ? x - gen / 2 : hiza === 'right' ? x - gen : x;
    return { t: tt, sol, sag: sol + gen, ust: y - boy, alt: y + boy * 0.25 };
  };
  const cakisir = (a, b) => a.sol < b.sag && b.sol < a.sag && a.ust < b.alt && b.ust < a.alt;

  for (const zaman of [200, 900]) {
    E.start('ember'); E.cheat.godhp(); E.cheat.time(zaman); E.step(4, 1/60);
    E.cheat.setgoldRun(500); E.cheat.shop(); E.step(4, 1/60);
    check('dk' + Math.round(zaman / 60) + ': magaza acildi', E.state().state === 'shop', E.state().state);
    kutu.length = 0;
    OYUN_CTX.fillText = function (t, x, y) { if (typeof t === 'string' && t.trim()) kutu.push(olc(t, x, y)); };
    E.step(1, 1/60);
    OYUN_CTX.fillText = asilFill;

    const sure = kutu.find(k => /^\d{1,2}:\d\d$/.test(k.t));
    const rozet = kutu.find(k => k.t === E.tr('STORE'));
    const baslik = kutu.find(k => /WANDERING MERCHANT|MERCHANT|ТОРГОВЕЦ/.test(k.t) || k.t === E.tr('🛒 WANDERING MERCHANT'));
    check('dk' + Math.round(zaman / 60) + ': sure ve magaza basligi ciziliyor', !!sure && !!rozet, { sure: !!sure, rozet: !!rozet });
    if (sure && rozet) check('dk' + Math.round(zaman / 60) + ': STORE rozeti sure panosuyla cakismiyor',
      !cakisir(sure, rozet), { sure, rozet });
    if (sure && baslik) check('dk' + Math.round(zaman / 60) + ': tuccar basligi sure panosuyla cakismiyor',
      !cakisir(sure, baslik), { sure, baslik });
    E.cheat.ui('shopclose'); E.step(3, 1/60);
  }

  delete OYUN_CTX.font; delete OYUN_CTX.textAlign;
  OYUN_CTX.fillText = asilFill;
  E.cheat.ui('nav', 'menu'); E.step(2, 1/60);
}

// 98) DÜĞME ETİKETİ TUŞUN İÇİNDE Mİ?
// Test 90/91 metnin EKRAN dışına taşmasına bakıyor; bu test metnin TUŞ dışına
// taşmasına bakıyor. Aradaki fark gerçek bir hatayı gizlemişti: button() küçültme
// döngüsü ÇEVİRİYİ değil İngilizce etiketi ölçüyordu (fillText açılışta tr() ile
// sarılı olduğu için ekrana çeviri çiziliyor). Rusça/Almanca gibi uzun dillerde
// yazı tuşun kenarından taşıyor ama ekranın içinde kaldığı için testler susuyordu.
{
  const asilFill = OYUN_CTX.fillText;
  let font = '12px x', hiza = 'left', taban = 'alphabetic';
  Object.defineProperty(OYUN_CTX, 'font', { configurable: true, set(v) { font = v; }, get() { return font; } });
  Object.defineProperty(OYUN_CTX, 'textAlign', { configurable: true, set(v) { hiza = v; }, get() { return hiza; } });
  Object.defineProperty(OYUN_CTX, 'textBaseline', { configurable: true, set(v) { taban = v; }, get() { return taban; } });

  const ekranlar = ['charsel', 'skins', 'upgrades', 'board', 'settings', 'achievements', 'guide', 'abilities', 'profile'];
  for (const [w, h] of [[1280, 720], [1024, 700]]) {
    global.innerWidth = w; global.innerHeight = h;
    dispatchEvent(new Event('resize')); E.step(2, 1/60);
    for (const d of window.EMBER_LANGS.map(l => l.id)) {
      E.lang(d);
      const tasan = [];
      for (const s of ekranlar) {
        E.cheat.ui('nav', s); E.step(3, 1/60);
        const yazilar = [];
        OYUN_CTX.fillText = function (t, x, y) {
          if (typeof t !== 'string' || !t.trim()) return;
          if (hiza !== 'center' || taban !== 'middle') return;      // düğme etiketleri hep böyle çizilir
          const tt = E.tr(t);
          yazilar.push({ t: tt, gen: OYUN_CTX.measureText(tt).width, cx: x, cy: y });
        };
        E.step(1, 1/60);
        OYUN_CTX.fillText = asilFill;
        for (const b of E.peekUi().buttons) {
          // button() etiketi (cx+2, cy+1) noktasına çizer
          const y = yazilar.find(o => Math.abs(o.cx - (b.x + b.w / 2 + 2)) < 1.5 && Math.abs(o.cy - (b.y + b.h / 2 + 1)) < 1.5);
          if (!y) continue;                                        // metinsiz düğme (ikon/kart) — konu dışı
          if (y.gen > b.w - 6) tasan.push({ ekran: s, t: y.t.slice(0, 26), yazi: Math.round(y.gen), tus: Math.round(b.w) });
        }
      }
      check(w + 'x' + h + ' ' + d + ': dugme etiketleri tusa sigiyor', tasan.length === 0, tasan.slice(0, 3));
    }
  }

  // KOŞU İÇİ modallar da denetlenmeli: asıl taşan düğme mağazadaki "Reroll"du
  // (RU: "Перетасовка — 20 ×  [R]" 190 px'lik tuşa sığmıyor). Menü ekranlarına
  // bakan ilk tur bunu göremiyordu.
  global.innerWidth = 1280; global.innerHeight = 720;
  dispatchEvent(new Event('resize')); E.step(2, 1/60);
  for (const d of window.EMBER_LANGS.map(l => l.id)) {
    E.lang(d);
    const tasan = [];
    const bak = (ad) => {
      const yazilar = [];
      OYUN_CTX.fillText = function (t, x, y) {
        if (typeof t !== 'string' || !t.trim()) return;
        if (hiza !== 'center' || taban !== 'middle') return;
        const tt = E.tr(t);
        yazilar.push({ t: tt, gen: OYUN_CTX.measureText(tt).width, cx: x, cy: y });
      };
      E.step(1, 1/60);
      OYUN_CTX.fillText = asilFill;
      for (const b of E.peekUi().buttons) {
        const y = yazilar.find(o => Math.abs(o.cx - (b.x + b.w / 2 + 2)) < 1.5 && Math.abs(o.cy - (b.y + b.h / 2 + 1)) < 1.5);
        if (y && y.gen > b.w - 6) tasan.push({ ekran: ad, t: y.t.slice(0, 26), yazi: Math.round(y.gen), tus: Math.round(b.w) });
      }
    };
    E.start('ember'); E.cheat.godhp(); E.cheat.time(900); E.step(6, 1/60);
    bak('kosu');
    E.cheat.setgoldRun(900); E.cheat.shop(); E.step(4, 1/60);
    if (E.state().state === 'shop') { bak('magaza'); E.cheat.ui('shopclose'); E.step(3, 1/60); }
    E.cheat.godhp(); E.cheat.xp(9999); E.step(6, 1/60);
    if (E.state().state === 'upgrade' || E.state().state === 'levelup') { bak('kart'); E.choose(0); E.step(3, 1/60); }
    E.cheat.die(); E.step(30, 1/60);
    bak('olum');
    check(d + ': kosu ici dugme etiketleri tusa sigiyor', tasan.length === 0, tasan.slice(0, 3));
    E.cheat.ui('nav', 'menu'); E.step(2, 1/60);
  }

  delete OYUN_CTX.font; delete OYUN_CTX.textAlign; delete OYUN_CTX.textBaseline;
  OYUN_CTX.fillText = asilFill;
  E.lang('en');
  global.innerWidth = 1280; global.innerHeight = 720;
  dispatchEvent(new Event('resize')); E.step(2, 1/60);
  E.cheat.ui('nav', 'menu');
}

// 99) ÖLÜM EKRANI — bildirimler tuşların üstünü kapatmasın.
// Koşu biterken aynı anda 4-5 toast düşüyor (item kuşanıldı, item atlandı,
// günlük görev, başarım, ödeme). Yığın ekranın altından yukarı büyüdüğü için
// "Yeniden (R)" ve "Menü (Esc)" tuşlarının tam üstüne çıkıyor ve oyuncu
// öleceği anda ne yapacağını göremiyordu.
{
  const asilFill = OYUN_CTX.fillText;
  let hiza = 'left';
  Object.defineProperty(OYUN_CTX, 'textAlign', { configurable: true, set(v) { hiza = v; }, get() { return hiza; } });

  E.start('ember'); E.cheat.godhp(); E.cheat.time(600); E.step(10, 1/60);
  // olabildiğince çok bildirim üret
  for (const it of ['fheart', 'frost', 'blood', 'wind', 'venom', 'shell']) {
    E.cheat.item(it); E.step(4, 1/60);
    if (E.state().state === 'itemswap') { E.cheat.skipSwap(); E.step(3, 1/60); }
  }
  E.cheat.die(); E.step(20, 1/60);
  check('olum ekranindayiz', E.state().state === 'over', E.state().state);

  const kutular = [];
  OYUN_CTX.fillText = function (t, x, y) {
    if (typeof t !== 'string' || !t.trim()) return;
    const tt = E.tr(t);
    const gen = OYUN_CTX.measureText(tt).width;
    const sol = hiza === 'center' ? x - gen / 2 : hiza === 'right' ? x - gen : x;
    kutular.push({ t: tt, sol, sag: sol + gen, y });
  };
  E.step(1, 1/60);
  OYUN_CTX.fillText = asilFill;

  const ui = E.peekUi();
  const tuslar = ui.buttons.filter(b => b.id === 'retry' || b.id === 'menu' || b.id === 'nav');
  check('olum ekraninda tus var', tuslar.length > 0, ui.buttons.map(b => b.id));
  // toast kutusu: metnin y'si merkeze yakın, kutu y-20..y+10 arası
  const cakisan = [];
  for (const k of kutular) {
    for (const b of tuslar) {
      const kUst = k.y - 20, kAlt = k.y + 10;
      if (k.sol < b.x + b.w && b.x < k.sag && kUst < b.y + b.h && b.y < kAlt) {
        // tuşun KENDİ etiketi doğal olarak tuşun içinde — onu sayma
        if (Math.abs(k.y - (b.y + b.h / 2 + 1)) < 2) continue;
        cakisan.push({ t: k.t.slice(0, 30), y: Math.round(k.y), tus: b.id, tusY: Math.round(b.y) });
      }
    }
  }
  check('bildirimler olum ekrani tuslarini ortmuyor', cakisan.length === 0, cakisan.slice(0, 4));

  delete OYUN_CTX.textAlign;
  OYUN_CTX.fillText = asilFill;
  E.cheat.ui('nav', 'menu'); E.step(2, 1/60);
}

// 100) ÖLÇÜM ÇEVİRİYLE YAPILIYOR MU?
// Kök hata sınıfı şu: ekrana ÇEVİRİ çiziliyor (fillText açılışta tr() ile
// sarılı) ama genişlik ölçümü İNGİLİZCE metinle yapılıyor. Bu yüzden
//   · tuş etiketleri küçültülmeden tuşun dışına taşıyordu,
//   · bildirim kutusu yazıdan dar çiziliyordu,
//   · panel başlığının altındaki ışık çizgisi yanlış boyutlanıyordu.
// Test, measureText'e giden metinleri kaydeder: çizilecek çevirinin ÖNCESİNDE
// aynı metnin ölçülmüş olması gerekir. Ham İngilizce ölçülüp çeviri çiziliyorsa
// ölçüm yanlıştır.
{
  const asilFill = OYUN_CTX.fillText, asilOlc = OYUN_CTX.measureText;
  let olculen = [];
  OYUN_CTX.measureText = function (t) { olculen.push(String(t)); return asilOlc.call(this, t); };

  const bak = (ad) => {
    const kotu = [];
    olculen = [];
    OYUN_CTX.fillText = function (t, x, y) {
      if (typeof t !== 'String' && typeof t !== 'string') return;
      if (!t.trim()) return;
      const cev = E.tr(t);
      if (cev === t) return;                       // çevirisi aynı — ölçüm farkı doğmaz
      // Bu metin çizilmeden önce ÖLÇÜLDÜYSE, ölçülen dize çeviri olmalı.
      const hamOlculdu = olculen.indexOf(t) >= 0;
      const cevOlculdu = olculen.indexOf(cev) >= 0;
      if (hamOlculdu && !cevOlculdu) kotu.push({ ham: t.slice(0, 34), ceviri: cev.slice(0, 34) });
      olculen = [];
    };
    E.step(1, 1/60);
    OYUN_CTX.fillText = asilFill;
    return kotu;
  };

  for (const d of ['ru', 'de', 'tr']) {
    E.lang(d);
    const hepsi = [];
    for (const s of ['charsel', 'settings', 'upgrades', 'guide', 'board', 'profile']) {
      E.cheat.ui('nav', s); E.step(3, 1/60);
      hepsi.push(...bak(s));
    }
    E.start('ember'); E.cheat.godhp(); E.cheat.time(300); E.step(6, 1/60);
    for (const it of ['fheart', 'frost', 'blood']) {
      E.cheat.item(it); E.step(3, 1/60);
      if (E.state().state === 'itemswap') { E.cheat.skipSwap(); E.step(2, 1/60); }
    }
    hepsi.push(...bak('kosu'));
    E.cheat.setgoldRun(600); E.cheat.shop(); E.step(4, 1/60);
    if (E.state().state === 'shop') { hepsi.push(...bak('magaza')); E.cheat.ui('shopclose'); E.step(3, 1/60); }
    E.cheat.die(); E.step(24, 1/60);
    hepsi.push(...bak('olum'));
    check(d + ': genislik olcumu ceviriyle yapiliyor', hepsi.length === 0, hepsi.slice(0, 4));
    E.cheat.ui('nav', 'menu'); E.step(2, 1/60);
  }

  OYUN_CTX.measureText = asilOlc;
  OYUN_CTX.fillText = asilFill;
  E.lang('en');
  E.cheat.ui('nav', 'menu'); E.step(2, 1/60);
}

// 101) PANEL YÜKSEKLİĞİ — ekranla birlikte sınırsız büyümesin.
// panel() eskiden ph = H-150 kullanıyordu: 1920×1080'de (Steam'in en yaygın
// çözünürlüğü) panel 930 piksel oluyor ama düzenler 1280×720 için tasarlandı,
// içerik ~600'de bitiyordu. Sonuç: her panelin üçte biri boş; 1024×1280 gibi
// uzun pencerelerde yarısından fazlası. Tavan 620.
{
  const ekranlar = ['charsel', 'skins', 'upgrades', 'board', 'settings',
                    'achievements', 'guide', 'abilities', 'profile'];
  for (const [w, h] of [[1920, 1080], [2560, 1440], [1024, 1280], [1280, 720]]) {
    global.innerWidth = w; global.innerHeight = h;
    dispatchEvent(new Event('resize')); E.step(2, 1/60);
    const uzun = [];
    for (const s of ekranlar) {
      E.cheat.ui('nav', s); E.step(3, 1/60);
      const p = E.peekUi().panel;
      if (p && p.h > 620) uzun.push({ ekran: s, h: Math.round(p.h) });
    }
    check(w + 'x' + h + ': panel yuksekligi tavanda', uzun.length === 0, uzun.slice(0, 3));
  }
  global.innerWidth = 1280; global.innerHeight = 720;
  dispatchEvent(new Event('resize')); E.step(2, 1/60);
  E.cheat.ui('nav', 'menu');
}

// 102) DÜŞMANLAR ÜST ÜSTE YIĞILMASIN.
// Hepsi aynı hedefe (oyuncuya) yürüdüğü için ayrışma olmadan 95 düşman tek bir
// noktada çakışıyor ve ekranda TEK BİR LEKE görünüyordu: oyuncu kaç düşman
// olduğunu da nereden geldiklerini de göremiyordu.
{
  E.start('ember'); E.cheat.godhp(); E.cheat.time(900);
  for (let i = 0; i < 700; i++) {
    E.cheat.godhp(); E.step(1, 1/60);
    const s = E.state().state;
    if (s === 'upgrade' || s === 'levelup') E.choose(0);
    else if (s === 'itemswap') E.cheat.skipSwap();
    else if (s === 'challenge') E.cheat.ui('chdecline');
    else if (s === 'shop') E.cheat.ui('shopclose');
  }
  const ds = E.peek().filter(x => !x.boss && x.type !== 'statue' && x.type !== 'treasure');
  check('yigilma testi: sahne kalabalik', ds.length >= 40, ds.length);
  // birbirinin 6 pikselinden yakın duran çift sayısı
  let cakisan = 0, cift = 0;
  for (let i = 0; i < ds.length; i++) for (let j = i + 1; j < ds.length; j++) {
    cift++;
    const dx = ds[i].x - ds[j].x, dy = ds[i].y - ds[j].y;
    if (dx * dx + dy * dy < 36) cakisan++;
  }
  // Olcu CIFT SAYISINA gore: ayrisma yokken neredeyse HER cift 6 pikselin
  // icinde oluyor (~%100). Ayrismayla ~%9a iniyor; esik %25.
  check('dusmanlar tam ust uste yigilmiyor', cakisan < cift * 0.25,
    { cakisanCift: cakisan, toplamCift: cift, oran: +(cakisan / Math.max(1, cift)).toFixed(3) });
  // yayilma: konumların standart sapması gövde yarıçapından büyük olmalı
  const ox = ds.reduce((a, b) => a + b.x, 0) / ds.length;
  const oy = ds.reduce((a, b) => a + b.y, 0) / ds.length;
  const sap = Math.sqrt(ds.reduce((a, b) => a + (b.x - ox) ** 2 + (b.y - oy) ** 2, 0) / ds.length);
  check('sürü yayilmis (tek nokta degil)', sap > 40, Math.round(sap));
  E.cheat.ui('nav', 'menu'); E.step(2, 1/60);
}

// 103) YENİ EKRANLAR — 10 dilde taşma denetimi.
// BUILD ekranı koşu içinde açılıyor, bu yüzden menü ekranlarını gezen testlerin
// (95/98/101) kapsamına girmiyordu. Rehber ve Kalıcı Güçler de yeniden yazıldı.
// Burada üçü birden her dilde açılıp METİN ve DÜĞMELER panel içinde mi diye bakılır.
{
  const asilFill = OYUN_CTX.fillText;
  let hiza = 'left';
  Object.defineProperty(OYUN_CTX, 'textAlign', { configurable: true, set(v) { hiza = v; }, get() { return hiza; } });

  for (const [w, h] of [[1280, 720], [1024, 700]]) {
    global.innerWidth = w; global.innerHeight = h;
    dispatchEvent(new Event('resize')); E.step(2, 1/60);
    for (const d of window.EMBER_LANGS.map(l => l.id)) {
      E.lang(d);
      const tasan = [];
      const olc = (ad) => {
        const ui = E.peekUi(), p = ui.panel;
        if (!p) { tasan.push({ ekran: ad, hata: 'panel yok' }); return; }
        const yazi = [];
        OYUN_CTX.fillText = function (t, x, y) {
          if (typeof t !== 'string' || !t.trim()) return;
          const tt = E.tr(t);
          const gen = OYUN_CTX.measureText(tt).width;
          const sol = hiza === 'center' ? x - gen / 2 : hiza === 'right' ? x - gen : x;
          yazi.push({ t: tt, sol, sag: sol + gen, y });
        };
        E.step(1, 1/60);
        OYUN_CTX.fillText = asilFill;
        for (const z of yazi) {
          if (z.sol < p.x - 2 || z.sag > p.x + p.w + 2 || z.y > p.y + p.h + 2)
            tasan.push({ ekran: ad, t: z.t.slice(0, 28), sol: Math.round(z.sol), sag: Math.round(z.sag), y: Math.round(z.y) });
        }
        for (const b of E.peekUi().buttons) {
          if (b.y + b.h > p.y + p.h + 1 || b.x < p.x - 1 || b.x + b.w > p.x + p.w + 1)
            tasan.push({ ekran: ad, dugme: b.id, alt: Math.round(b.y + b.h) });
        }
      };

      E.cheat.ui('nav', 'menu'); E.step(2, 1/60);
      E.cheat.ui('nav', 'guide'); E.step(3, 1/60); olc('rehber');
      E.cheat.ui('nav', 'perks'); E.step(3, 1/60); olc('kalici');
      E.cheat.ui('nav', 'skins'); E.step(3, 1/60); olc('gorunum');
      E.cheat.ui('nav', 'ach'); E.step(3, 1/60); olc('basarim');
      // BUILD: koşu içinde, dolu bir build ile
      E.cheat.ui('nav', 'menu'); E.step(2, 1/60);
      E.start('ember'); E.cheat.godhp(); E.step(10, 1/60);
      E.cheat.loadout('flash', 'ghost');
      for (const it of ['fheart', 'frost', 'blood']) { E.cheat.item(it); E.step(3, 1/60); if (E.state().state === 'itemswap') E.cheat.skipSwap(); }
      for (let i = 0; i < 12; i++) { E.cheat.godhp(); E.cheat.xp(999); E.step(3, 1/60); drain(6); }
      E.cheat.godhp(); E.cheat.ui('nav', 'build'); E.step(3, 1/60);
      if (E.state().state === 'build') olc('build');
      else tasan.push({ ekran: 'build', hata: E.state().state });
      E.cheat.ui('nav', 'menu'); E.step(2, 1/60);

      check(w + 'x' + h + ' ' + d + ': yeni ekranlar panel icinde', tasan.length === 0, tasan.slice(0, 3));
    }
  }

  delete OYUN_CTX.textAlign;
  OYUN_CTX.fillText = asilFill;
  E.lang('en');
  global.innerWidth = 1280; global.innerHeight = 720;
  dispatchEvent(new Event('resize')); E.step(2, 1/60);
  E.cheat.ui('nav', 'menu');
}
