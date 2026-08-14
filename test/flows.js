// EMBER — KOSU ICI AKISLAR (boss, tuccar/magaza, meydan okuma, item takasi,
// hazine, heykel, dirilme, olum ve menuye donus).
//
// NEDEN VAR: bu yollarin hicbiri tek tek sinanmiyordu. Boss kenarda asili kalip
// sonraki bosslari engelleyen hata, tuccarin bir daha gelmemesi, takas ekraninin
// surekli acilmasi — hepsi buradan gecen hatalardi.
//   node test/flows.js
const fs = require('fs');
const path = require('path');
{ let t = Number(process.argv[2]) || 20260809; Math.random = () => { t = (t * 1103515245 + 12345) & 0x7fffffff; return t / 0x7fffffff; }; }
global.devicePixelRatio = 1; global.innerWidth = 1280; global.innerHeight = 720;
global.requestAnimationFrame = () => 0;
if (typeof performance === 'undefined') global.performance = { now: () => Date.now() };
const storage = {};
global.localStorage = { getItem: k => (k in storage ? storage[k] : null), setItem: (k, v) => { storage[k] = String(v); }, removeItem: k => { delete storage[k]; } };
function makeCtx(c) { return new Proxy({}, { get(t, p) { if (Object.prototype.hasOwnProperty.call(t, p)) return t[p]; if (p === 'measureText') return () => ({ width: 10 }); if (p === 'createRadialGradient' || p === 'createLinearGradient') return () => ({ addColorStop() {} }); if (p === 'canvas') return c; return () => {}; }, set(t, p, v) { t[p] = v; return true; } }); }
function makeCanvas() { const c = { width: 300, height: 150, style: {}, addEventListener() {}, removeEventListener() {}, toDataURL: () => 'data:,' }; c.getContext = () => makeCtx(c); return c; }
const gc = makeCanvas();
global.addEventListener = () => {}; global.removeEventListener = () => {};
global.Event = class { constructor(t) { this.type = t; } preventDefault() {} };
global.AudioContext = class { constructor() { this.state = 'suspended'; this.currentTime = 0; this.destination = {}; } resume() {} createOscillator() { return { type: '', frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {}, start() {}, stop() {}, set onended(f) {} }; } createGain() { return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} }; } createDynamicsCompressor() { return { threshold: { setValueAtTime() {} }, knee: { setValueAtTime() {} }, ratio: { setValueAtTime() {} }, attack: { setValueAtTime() {} }, release: { setValueAtTime() {} }, connect() {} }; } };
global.document = { getElementById: () => gc, createElement: () => makeCanvas(), fonts: { load() {}, check() { return true; }, ready: Promise.resolve(), forEach() {} }, styleSheets: [], addEventListener() {}, hidden: false };
global.Image = class { set src(v) {} };
global.window = globalThis;
const KOK = path.join(__dirname, '..');
eval(fs.readFileSync(path.join(KOK, 'assets/lang.js'), 'utf8'));
eval(fs.readFileSync(process.env.EMBER_SRC || path.join(KOK, 'main.js'), 'utf8'));
const E = global.__ember;

let pass = 0, fail = 0;
function check(name, cond, extra) {
  const ok = !!cond; ok ? pass++ : fail++;
  console.log((ok ? 'PASS' : 'FAIL') + '  ' + name + (extra !== undefined ? '  << ' + JSON.stringify(extra) : ''));
}
function adim(n, opt) {
  opt = opt || {};
  for (let i = 0; i < n; i++) {
    const s = E.state();
    if (s.state === 'upgrade' && !opt.tutUpgrade) { E.choose(0); continue; }
    if (s.state === 'itemswap' && !opt.tutSwap) { E.cheat.skipSwap(); continue; }
    if (s.state === 'challenge' && !opt.tutChallenge) { E.cheat.ui('chdecline'); continue; }
    if (s.state === 'shop' && !opt.tutShop) { E.cheat.ui('shopclose'); continue; }
    if (s.state === 'over') return false;
    if (opt.tanri) E.cheat.invuln(5);
    E.step(1, 1 / 60);
  }
  return true;
}

console.log('--- BOSS DOVUSU (gercekci build: dakikaya uygun kart sayisi) ---');
{
  // DIKKAT: ilk surumde fullBuild kullaniliyordu ve boss 8 saniye dolmadan
  // oluyordu — "boss sahnede degil" diye YANLIS bir hata raporlandi. Boss
  // dovusu ancak DAKIKAYA UYGUN bir build ile olculur.
  E.cheat.suppressMerchant(true);
  const sureler = [];
  for (const [dk, kart] of [[2, 6], [4, 12], [6, 18], [8, 24]]) {
    E.cheat.char('sword'); E.start(); E.cheat.time(dk * 60 - 10);
    const kartlar = ['damage', 'firerate', 'maxhp', 'crit', 'orbit', 'nova'];
    for (let i = 0; i < kart; i++) E.cheat.applyUp(kartlar[i % kartlar.length]);
    E.cheat.bossNow();
    // boss dogana kadar bekle
    let dogdu = false;
    for (let i = 0; i < 60 * 10 && !dogdu; i++) { E.cheat.invuln(5); adim(1, { tanri: true }); dogdu = E.state().bosses > 0; }
    if (!dogdu) { check('dk ' + dk + ': boss dogdu', false, E.state()); continue; }
    const s0 = E.state();
    // Boss KENARDAN dogar ve iceri yurur; konumu dogum aninda olcmek yanlisti.
    // 5 saniye sonra arenanin icinde olmali (eskiden Gozcu Krali kenarda asili
    // kalip hem vurulamiyor hem olmuyor, sonraki boss'lari da engelliyordu).
    let ictePay = 0, ornek = 0;
    for (let i = 0; i < 60 * 6; i++) { E.cheat.invuln(5); adim(1, { tanri: true }); }
    for (let i = 0; i < 60 * 5; i++) {
      E.cheat.invuln(5); adim(1, { tanri: true });
      const b = E.state().boss;
      if (!b) break;
      ornek++;
      if (b.x > 0 && b.x < 1280 && b.y > 0 && b.y < 720) ictePay++;
    }
    check('dk ' + dk + ': boss arenaya giriyor (sürenin %80i ekran icinde)',
      ornek === 0 || ictePay / ornek > 0.8, { icteOran: ornek ? +(ictePay / ornek).toFixed(2) : 1, dogumda: [s0.boss.x, s0.boss.y] });
    // dovus suresi
    let kare = 0;
    for (kare = 0; kare < 60 * 90 && E.state().bosses > 0; kare++) { E.cheat.invuln(5); adim(1, { tanri: true }); }
    sureler.push({ dk, sn: +(kare / 60).toFixed(1), can: s0.boss.hp });
    check('dk ' + dk + ': boss oluyor (90 sn icinde)', E.state().bosses === 0, { sn: +(kare / 60).toFixed(1) });
  }
  console.log('   boss dovus sureleri: ' + JSON.stringify(sureler));
  check('boss dovusleri makul uzunlukta (3-60 sn)',
    sureler.every(x => x.sn >= 3 && x.sn <= 60), sureler);

  // Boss ganimeti ve sonraki boss
  E.cheat.char('sword'); E.start(); E.cheat.time(110);
  for (let i = 0; i < 8; i++) E.cheat.applyUp('damage');
  E.cheat.bossNow();
  for (let i = 0; i < 60 * 10 && E.state().bosses === 0; i++) { E.cheat.invuln(5); adim(1, { tanri: true }); }
  E.cheat.clearDrops();
  E.cheat.killAllBosses();
  adim(30, { tanri: true });
  const s2 = E.state();
  check('boss oldurulunce sayac artiyor', s2.bossesKilled >= 1, s2.bossesKilled);
  check('boss ganimeti dusuyor (sandik + kalp + altin)',
    s2.drops.chests >= 1 && s2.drops.hearts >= 1 && s2.drops.gold >= 1, s2.drops);
  check('boss olunce sahne kilitlenmiyor', s2.bosses === 0, s2.bosses);
  E.cheat.time(230); E.cheat.bossNow();
  for (let i = 0; i < 60 * 10 && E.state().bosses === 0; i++) { E.cheat.invuln(5); adim(1, { tanri: true }); }
  check('ikinci boss da geliyor', E.state().bosses >= 1, E.state().bosses);
  check('boss dovusunde cizim hatasi yok', E.errors().count === 0, E.errors());
}

console.log('--- MEYDAN OKUMA SUNAGI ---');
{
  E.cheat.char('sword'); E.start(); E.cheat.fullBuild(); E.cheat.time(85);
  let acildi = false;
  for (let i = 0; i < 60 * 60; i++) {
    E.cheat.invuln(5);
    if (E.state().state === 'challenge') { acildi = true; break; }
    if (E.state().state === 'upgrade') { E.choose(0); continue; }
    if (E.state().state === 'itemswap') { E.cheat.skipSwap(); continue; }
    // sunaga dogru yuru
    const c = E.peekChallenges()[0];
    if (c) E.cheat.tp(c.x, c.y);
    E.step(1, 1 / 60);
  }
  check('sunak beliriyor ve dokununca acilyor', acildi, E.peekChallenges());
  if (acildi) {
    const once = E.state().challengeMul;
    E.cheat.challengeAccept();
    check('kabul edince carpan katlaniyor', E.state().challengeMul === once * 2, { once, sonra: E.state().challengeMul });
    check('kabul sonrasi oyuna donuluyor', E.state().state === 'play', E.state().state);
  }
}

console.log('--- TUCCAR / MAGAZA ---');
{
  E.cheat.suppressMerchant(false);
  E.cheat.char('sword'); E.start(); E.cheat.fullBuild(); E.cheat.time(60);
  E.cheat.setgoldRun(500);
  E.cheat.merchant();
  let acildi = false;
  for (let i = 0; i < 60 * 20; i++) {
    E.cheat.invuln(5);
    const s = E.state();
    if (s.state === 'shop') { acildi = true; break; }
    if (s.state === 'upgrade') { E.choose(0); continue; }
    if (s.state === 'itemswap') { E.cheat.skipSwap(); continue; }
    const m = E.peekDrops().merchants[0];
    if (m) E.cheat.tp(m.x, m.y);
    E.step(1, 1 / 60);
  }
  check('tuccara dokununca magaza aciliyor', acildi, E.state().state);
  if (acildi) {
    const urunler = E.state().shopItems;
    check('magazada 4 urun var', urunler.length === 4, urunler);
    const altinOnce = E.state().goldRun;
    E.cheat.buyShop(0);
    const s = E.state();
    check('satin alinca altin dusuyor', s.goldRun < altinOnce, { once: altinOnce, sonra: s.goldRun });
    check('alinan urun SOLD isaretleniyor', s.shopItems[0].indexOf(':sold') > 0, s.shopItems);
    E.cheat.buyShop(0);
    check('ayni urun ikinci kez alinamiyor', E.state().goldRun === s.goldRun, { s: E.state().goldRun });
    E.cheat.ui('shopclose');
    check('magaza kapaninca oyuna donuluyor', E.state().state === 'play', E.state().state);
  }
  E.cheat.suppressMerchant(true);
}

console.log('--- ITEM TAKASI ---');
{
  E.cheat.char('sword'); E.start(); E.cheat.time(60);
  E.cheat.item('fheart'); E.cheat.item('frost'); E.cheat.item('blood');
  check('3 yuva dolu', E.state().items.length === 3, E.state().items);
  const p = E.peekMotes().oyuncu;
  E.cheat.dropAt(p[0], p[1], 'item:wind');
  adim(30, { tanri: true, tutSwap: true });
  check('dolu yuvada yeni item takas ekranini aciyor', E.state().state === 'itemswap', E.state().state);
  E.cheat.ui('swap', 0);
  const s = E.state();
  check('takas sonrasi item degisti', s.items.some(x => x.indexOf('wind') === 0), s.items);
  check('takas sonrasi hala 3 item', s.items.length === 3, s.items);
  check('takas sonrasi oyuna donuluyor', s.state === 'play', s.state);
  // ATLAMA hakki bitince bir daha sorulmamali
  for (let k = 0; k < 4; k++) {
    const q = E.peekMotes().oyuncu;
    E.cheat.dropAt(q[0], q[1], 'item:venom');
    adim(30, { tanri: true });
  }
  check('atlama hakki bitince takas ekrani bir daha acilmiyor', E.state().itemSkips >= 3 && E.state().state === 'play',
    { skips: E.state().itemSkips, state: E.state().state });
}

console.log('--- HAZINE GOBLINI ve HEYKEL ---');
{
  E.cheat.char('sword'); E.start(); E.cheat.fullBuild(); E.cheat.time(120);
  E.cheat.clearDrops();
  E.cheat.treasure();
  let oldu = false;
  for (let i = 0; i < 60 * 20; i++) {
    E.cheat.invuln(5);
    if (!E.peek().some(x => x.type === 'treasure')) { oldu = true; break; }
    if (E.state().state !== 'play') { E.goto('play'); continue; }
    E.step(1, 1 / 60);
  }
  check('hazine goblini oldurulebiliyor', oldu, E.peek().filter(x => x.type === 'treasure'));
  check('hazine ganimeti dustu', E.state().drops.gold > 0 || E.state().drops.chests > 0, E.state().drops);

  E.cheat.clearDrops();
  E.cheat.statue();
  const heykel = E.peek().find(x => x.type === 'statue');
  check('heykel dogdu', !!heykel, heykel);
  for (let i = 0; i < 60 * 20; i++) {
    E.cheat.invuln(5);
    if (!E.peek().some(x => x.type === 'statue')) break;
    if (E.state().state !== 'play') { E.goto('play'); continue; }
    E.step(1, 1 / 60);
  }
  check('heykel kirilinca ganimet dusuyor', E.state().drops.gold > 0, E.state().drops);
}

console.log('--- DIRILME (Kullerden Dogus) ---');
{
  E.cheat.perk('p_revive', 1);
  E.cheat.char('sword'); E.start(); E.cheat.time(60);
  check('kosuya 1 dirilme hakkiyla basliyor', E.state().revivesLeft === 1, E.state().revivesLeft);
  E.cheat.die();
  adim(10);
  const s = E.state();
  check('dirilme oldurmuyor', s.state === 'play', s.state);
  check('dirilince can yariya doluyor', s.hp > 0 && s.hp >= Math.round(s.maxHp * 0.4), { hp: s.hp, maxHp: s.maxHp });
  check('dirilme hakki tukendi', s.revivesLeft === 0, s.revivesLeft);
  E.cheat.die();
  adim(10);
  check('ikinci olumde gercekten oluyor', E.state().state === 'over', E.state().state);
  E.cheat.perk('p_revive', 0);
}

console.log('--- OLUM EKRANI ve MENUYE DONUS ---');
{
  E.cheat.char('sword'); E.start(); E.cheat.time(300);
  adim(120, { tanri: true });
  E.cheat.die(); adim(5);
  check('olum ekrani aciliyor', E.state().state === 'over', E.state().state);
  E.step(2, 1 / 60);
  E.cheat.ui('menu');
  check('menuye donuluyor', E.state().state === 'menu', E.state().state);
  check('menuye donunce bildirim tasinmiyor', E.peekPerf().ek.toast === 0, E.peekPerf().ek);
  E.cheat.ui('play');
  check('menuden yeni kosu baslatilabiliyor', E.state().state === 'charsel', E.state().state);
}

console.log('\ncizim/mantik hatasi: ' + JSON.stringify(E.errors()));
console.log('==== AKIS: ' + pass + ' PASS, ' + fail + ' FAIL ====');
process.exit(fail ? 1 : 0);
