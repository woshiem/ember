// EMBER — KLAVYE YOLLARI
//
// test/ui.js yalnizca FAREYI siniyor. Oysa gezinmenin yarisi klavyede:
// Esc'in her ekranda ne yaptigi, Tab ile build'in acilip kapanmasi, Q/E ile
// yetenek, 1/2/3 ile kart secimi, olum ekraninda R. Bunlarin hicbiri
// calistirilmiyordu — ve klavye yolu, fare yolundan AYRI kod.
//
// Gercek KeyboardEvent gonderilir (kanca uzerinden degil): dinleyicinin kendisi
// calisir, boylece 'kanca dogru ama tus yolu bozuk' durumu gorulur.
// (Surgun tusu tam boyle bir hataydi: E.cheat.banish calisiyordu, TUS calismiyordu.)
//
//   node test/klavye.js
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
if (typeof performance === 'undefined') global.performance = { now: () => Date.now() };
const storage = {};
global.localStorage = { getItem: k => (k in storage ? storage[k] : null), setItem: (k, v) => { storage[k] = String(v); }, removeItem: k => { delete storage[k]; } };
function makeCtx(c) { return new Proxy({}, { get(t, p) { if (Object.prototype.hasOwnProperty.call(t, p)) return t[p]; if (p === 'measureText') return () => ({ width: 10 }); if (p === 'createRadialGradient' || p === 'createLinearGradient') return () => ({ addColorStop() {} }); if (p === 'canvas') return c; return () => {}; }, set(t, p, v) { t[p] = v; return true; } }); }
function makeCanvas() { const c = { width: 300, height: 150, style: {}, addEventListener() {}, removeEventListener() {}, toDataURL: () => 'data:,' }; c.getContext = () => makeCtx(c); return c; }
const gc = makeCanvas();
// PENCERE DINLEYICILERI YAKALANIR: klavye window uzerinde dinleniyor.
const dinleyici = {};
global.addEventListener = (t, f) => { (dinleyici[t] = dinleyici[t] || []).push(f); };
global.removeEventListener = () => {};
global.Event = class { constructor(t) { this.type = t; } preventDefault() {} };
global.KeyboardEvent = class { constructor(t, o) { this.type = t; Object.assign(this, o || {}); } preventDefault() {} };
global.AudioContext = class { constructor() { this.state = 'suspended'; this.currentTime = 0; this.destination = {}; } resume() {} createOscillator() { return { type: '', frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {}, start() {}, stop() {}, set onended(f) {} }; } createGain() { return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} }; } createDynamicsCompressor() { return { threshold: { setValueAtTime() {} }, knee: { setValueAtTime() {} }, ratio: { setValueAtTime() {} }, attack: { setValueAtTime() {} }, release: { setValueAtTime() {} }, connect() {} }; } };
global.document = { getElementById: () => gc, createElement: () => makeCanvas(), fonts: { load() {}, check() { return true; }, ready: Promise.resolve(), forEach() {} }, styleSheets: [], addEventListener() {}, hidden: false };
global.Image = class { constructor() { this.width = 64; this.height = 64; this.complete = true; } set src(v) { this.__src = v; if (this.onload) this.onload(); } get src() { return this.__src; } };
global.window = global; global.navigator = { language: 'en', userAgent: 'node' };
global.fetch = () => Promise.reject(new Error('offline'));
const KOK = path.join(__dirname, '..');
eval(fs.readFileSync(path.join(KOK, 'assets/lang.js'), 'utf8'));
eval(fs.readFileSync(path.join(KOK, process.env.EMBER_SRC || 'main.js'), 'utf8'));
const E = global.__ember;

function adim(n) { for (let i = 0; i < (n || 1); i++) E.step(1, 1 / 60); }
function tus(k, o) { for (const f of (dinleyici.keydown || [])) f(Object.assign({ key: k, preventDefault() {} }, o || {})); }
function birak(k) { for (const f of (dinleyici.keyup || [])) f({ key: k, preventDefault() {} }); }
function durum() { return E.state().state; }

check('ARAC: klavye dinleyicileri yakalandi',
  !!(dinleyici.keydown && dinleyici.keydown.length), Object.keys(dinleyici));

// ---------------------------------------------------- 1) Esc davranisi
// Esc her menu ekranindan ANA MENUYE donmeli; 'lang' ekraninda ise dil
// secilmeden cikilamamali (oyun ilk acilista oradan basliyor).
{
  const kotu = [];
  for (const ek of ['profile', 'skills', 'skins', 'board', 'settings', 'charsel', 'guide', 'ach', 'perks']) {
    E.goto(ek); adim(1);
    tus('Escape'); adim(1);
    if (durum() !== 'menu') kotu.push(ek + ' -> ' + durum());
  }
  check('Esc her menu ekranindan ana menuye donuyor', kotu.length === 0, kotu);

  E.goto('lang'); adim(1);
  tus('Escape'); adim(1);
  check('dil ekranindan Esc ile cikilamiyor (dil secilmeden gecilemez)', durum() === 'lang', durum());
  E.goto('menu'); adim(1);
}

// ---------------------------------------------------- 2) menu -> karakter -> kosu
{
  E.goto('menu'); adim(1);
  tus('Enter'); adim(1);
  check('menude Enter karakter secimini aciyor', durum() === 'charsel', durum());
  tus('Enter'); adim(1);
  check('karakter secimde Enter kosuyu basliyor', durum() === 'play', durum());
}

// ---------------------------------------------------- 3) Tab ile build ekrani
{
  const oncekiDurum = durum();
  tus('Tab'); adim(1);
  check('kosuda Tab build ekranini aciyor', durum() === 'build', { once: oncekiDurum, sonra: durum() });
  tus('Tab'); adim(1);
  check('build acikken Tab geri kapatiyor', durum() === 'play', durum());
  tus('Tab'); adim(1);
  tus('Escape'); adim(1);
  check('build acikken Esc menuye DEGIL build kapatmaya gidiyor', durum() === 'play', durum());
}

// ---------------------------------------------------- 4) kosuda R kaza yapmiyor
// R ile yeniden baslatma BILEREK kaldirildi: 15 dakikalik kosuyu tek tusla
// silmek icin hicbir uyari yoktu.
{
  const s0 = E.state();
  tus('r'); adim(1);
  const s1 = E.state();
  check('kosuda R kosuyu yeniden BASLATMIYOR', s1.state === 'play' && s1.time >= s0.time,
    { once: s0.time, sonra: s1.time, durum: s1.state });
}

// ---------------------------------------------------- 5) Q / E yetenekleri
{
  E.cheat.gold(100000);
  E.cheat.buySkill('flash'); E.cheat.buySkill('stasis');
  E.cheat.loadout('flash', 'stasis');
  E.cheat.cds(); adim(2);
  const cd0 = (E.state().cds || []).slice();
  tus('q'); adim(2);
  const cd1 = (E.state().cds || []).slice();
  check('ARAC: yetenek kusanildi (bos denetim degil)', cd0.length >= 2, cd0);
  check('Q birinci yetenegi kullaniyor (bekleme suresi basliyor)', cd1[0] > cd0[0], { once: cd0[0], sonra: cd1[0] });
  E.cheat.cds(); adim(1);
  const cd2 = (E.state().cds || []).slice();
  tus('e'); adim(2);
  const cd3 = (E.state().cds || []).slice();
  check('E ikinci yetenegi kullaniyor', cd3[1] > cd2[1], { once: cd2[1], sonra: cd3[1] });
}

// ---------------------------------------------------- 6) 1/2/3 ile kart secimi
{
  E.cheat.xp(100000); adim(1);
  check('ARAC: kart ekrani acildi', durum() === 'upgrade', durum());
  const sv0 = E.state().level;
  tus('2'); adim(1);
  const sv1 = E.state().level;
  check('kart ekraninda 2 tusu kart seciyor (seviye ilerliyor)', sv1 === sv0 + 1, { once: sv0, sonra: sv1 });
}

// ---------------------------------------------------- 7) hareket tuslari
{
  while (durum() === 'upgrade') { E.choose(0); adim(1); }
  if (durum() === 'play') {
    const p0 = E.peekPlayer();
    tus('d'); for (let i = 0; i < 30; i++) adim(1); birak('d');
    const p1 = E.peekPlayer();
    check('D tusu oyuncuyu SAGA hareket ettiriyor', p1.x > p0.x + 5, { once: Math.round(p0.x), sonra: Math.round(p1.x) });
    const p2 = E.peekPlayer();
    tus('w'); for (let i = 0; i < 30; i++) adim(1); birak('w');
    const p3 = E.peekPlayer();
    check('W tusu oyuncuyu YUKARI hareket ettiriyor', p3.y < p2.y - 5, { once: Math.round(p2.y), sonra: Math.round(p3.y) });
    // Tus BIRAKILINCA hareket durmali (keyup yolu)
    // IVME VAR: player.vx += (hedef - vx) * dt*12 (zaman sabiti ~1/12 sn).
    // Tus birakilinca oyuncu ~21 px suzulur; bu bir hata degil, oyunun hissi.
    // KONUM DEGIL HIZ olculur: oyuncu DUVARA dayanmissa konum zaten degismez
    // ve tus takili kalsa bile fark gorunmez (mutasyon bu yuzden kacmisti).
    for (let i = 0; i < 60; i++) adim(1);
    const p5 = E.peekPlayer();
    check('tus birakilinca hareket duruyor (hiz sifira iniyor)',
      Math.abs(p5.vx || 0) < 6 && Math.abs(p5.vy || 0) < 6,
      { vx: Math.round(p5.vx || 0), vy: Math.round(p5.vy || 0) });
  } else {
    check('ARAC: hareket testi icin kosuda olunmali', false, durum());
  }
}

// ---------------------------------------------------- 8) metin girisi
// Ad duzenleme modali acikken TUM klavye oraya gitmeli: oyun kisayollari
// (Tab/Esc/Q) ada harf olarak yazilmamali ve ekran degistirmemeli.
{
  E.goto('menu'); adim(1);
  E.goto('profile'); adim(1);
  E.cheat.ui('editname'); adim(1);   // kimlik 'rename' degil
  const g0 = E.peekInput();
  check('ARAC: ad duzenleme modali acildi', !!g0, g0);
  if (g0) {
    for (const ch of 'Alex') tus(ch);
    adim(1);
    const g1 = E.peekInput();
    check('yazilan harfler girise gidiyor', g1 && /Alex$/.test(g1.value), g1);
    tus('Backspace'); adim(1);
    check('Backspace son harfi siliyor', E.peekInput() && /Emi$/.test(E.peekInput().value), E.peekInput());
    // uzunluk siniri
    for (let i = 0; i < 40; i++) tus('W');
    adim(1);
    const g2 = E.peekInput();
    check('ad uzunlugu sinirli (<= 16)', g2 && g2.value.length <= 16, g2 && g2.value.length);
    // Modal acikken TUM klavye girise gitmeli. Bunu PROFIL ekraninda sinamak
    // bos gecer: orada Tab zaten hicbir sey yapmiyor. Kosuya gecilir — Tab
    // yutulmazsa build ekrani acilir ve bu gorunur bir hatadir.
    E.goto('play'); adim(1);
    const d0 = durum();
    check('ARAC: modal hala acik ve oyun kosuda', d0 === 'play' && !!E.peekInput(), { d0, giris: E.peekInput() });
    tus('Tab'); adim(1);
    check('modal acikken Tab ekrani degistirmiyor', durum() === d0, { once: d0, sonra: durum() });
    tus('Escape'); adim(1);
    check('Esc modali kapatiyor', !E.peekInput(), E.peekInput());
  }
}

// ---------------------------------------------------- 9) hicbir tus cokme yapmiyor
{
  const oncekiHata = E.errors().count;
  const TUSLAR = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'k', 'l', 'm', 'n', 'o', 'p', 'q', 'r', 's', 't',
    'u', 'v', 'w', 'x', 'y', 'z', '0', '1', '2', '3', '4', '5', '6', '7', '8', '9',
    'Escape', 'Enter', 'Tab', ' ', 'Backspace', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Shift', 'Control'];
  for (const ek of ['menu', 'charsel', 'shop', 'skills', 'ach', 'perks', 'settings', 'board', 'profile', 'guide', 'skins', 'play', 'build', 'over']) {
    E.goto(ek); adim(1);
    for (const k of TUSLAR) { tus(k); birak(k); adim(1); }
  }
  check('hicbir tus cizim/mantik hatasi uretmiyor', E.errors().count === oncekiHata,
    { once: oncekiHata, sonra: E.errors().count, son: E.errors().last });
}

console.log('\n==== KLAVYE: ' + pass + ' PASS, ' + fail + ' FAIL ====');
process.exit(fail ? 1 : 0);
