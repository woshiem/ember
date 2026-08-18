// EMBER — BOSS HASARI VE DUSMAN MERMISININ OKUNABILIRLIGI
//
// Iki gercek sikayet, iki olculebilir degismez:
//
// 1) BOSS HASARI. Normal dusman hasari `menace`'tan BILEREK ayrilmisti (menace
//    ussel: phaseMul = 1.5^dakika), ama boss hasari hala ona bagliydi. OLCULDU
//    (ciplak oyuncu, maxHp 100): THE GREAT EYE'in 4 mermilik serisi canin
//    %112'si — yani seriye yakalanan oyuncu KESIN oluyordu. Shade Devourer'in
//    5'li yelpazesi %164. Duzeltmeden sonra %56 ve %95.
//
// 2) MERMI OKUNABILIRLIGI. Dusman mermisi glow(r=7,'#ff7ab8') + '#ffd0e4'
//    cekirdekti; CAN KALBI ise glow(r=4.5,'#ff7a9a') + '#ffd0dd'. Kirmizi ve
//    yesil kanallar BIREBIR ayni (ff,7a) — oyuncu mermiyi can/XP sanip uzerine
//    gidiyordu. Mermi artik sert kenarli, KONTURLU, kirmizi-turuncu bir elmas.
//
//   node test/boss.js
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

// CIZIM YAKALAYICI: dolgu/kontur renkleri, birlesim kipi ve kontur sayisi
const ciz = { fill: 0, stroke: 0, renkler: [], acik: false };
function makeCtx(c) {
  const t = { font: '13px system-ui', textAlign: 'left', textBaseline: 'alphabetic', globalAlpha: 1, globalCompositeOperation: 'source-over', filter: 'none', lineWidth: 1, fillStyle: '#000', strokeStyle: '#000' };
  const yig = [];
  return new Proxy(t, {
    get(tg, p) {
      if (p === 'save') return () => { yig.push(Object.assign({}, tg)); };
      if (p === 'restore') return () => { const s = yig.pop(); if (s) Object.assign(tg, s); };
      if (p === 'fill') return () => { if (ciz.acik) { ciz.fill++; ciz.renkler.push({ tip: 'fill', renk: String(tg.fillStyle), comp: tg.globalCompositeOperation }); } };
      if (p === 'stroke') return () => { if (ciz.acik) { ciz.stroke++; ciz.renkler.push({ tip: 'stroke', renk: String(tg.strokeStyle), comp: tg.globalCompositeOperation, lw: tg.lineWidth }); } };
      if (Object.prototype.hasOwnProperty.call(tg, p)) return tg[p];
      if (p === 'measureText') return (s) => ({ width: String(s).length * 6 });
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
const SRC = process.env.EMBER_SRC || 'main.js';
const KAYNAK = fs.readFileSync(path.join(KOK, SRC), 'utf8');
eval(fs.readFileSync(path.join(KOK, 'assets/lang.js'), 'utf8'));
eval(KAYNAK);
const E = global.__ember;
function adim(n) { for (let i = 0; i < (n || 1); i++) E.step(1, 1 / 60); }

// ---------------------------------------------- 1) BOSS HASARI
// Bosslar yalnizca dk 2/4/6'da doguyor (spawn kosulu time < CONTENT_END):
// sirayla tier 0 Golem, tier 1 Gozcu, tier 2 Golge. Yani oyuncunun karsilastigi
// EN GUCLU boss dk6'daki; gec dakikalardaki ussel degerler sahaya hic cikmiyor.
const AD = ['AMETHYST GOLEM', 'THE GREAT EYE', 'SHADE DEVOURER'];
// Gozcu 4 mermilik seri, Golge 5'li pence yelpazesi atiyor (updateBossAI).
const SERI = [1, 4, 5];
// Mermi hasari ARITMETIKLE turetilmez: boss'a ates ettirilip GERCEK merminin
// kendi dmg degeri okunur. (Once temas * sabit oran hesaplaniyordu; kodda oran
// degisince test eski sabitle hesap yapip yanlis yuzde uretiyordu.)
function gercekMermi(tier, sn) {
  E.goto('menu'); E.start(); adim(2);
  E.cheat.time(sn); E.cheat.bossKind(tier); E.cheat.bossNow();
  let b = null;
  for (let i = 0; i < 600 && !b; i++) { E.cheat.invuln(9); adim(1); b = (E.peek() || []).find(x => x.boss); }
  let en = 0;
  for (let i = 0; i < 900; i++) {
    E.cheat.invuln(9); adim(1);
    for (const m of (E.peekEBullets() || [])) if (m.dmg > en) en = m.dmg;
    if (en > 0 && i > 420) break;
  }
  return { boss: b, mermi: en, p: E.peekPlayer() };
}
const olcum = [];
for (let n = 0; n < 3; n++) {
  const r = gercekMermi(n, (n + 1) * 120);
  if (!r.boss) { olcum.push({ ad: AD[n], hata: 'boss dogmadi' }); continue; }
  olcum.push({ ad: AD[n], tier: r.boss.tier, temas: r.boss.dmg, mermi: r.mermi,
    maxHp: Math.round(r.p.maxHp),
    // AMETHYST GOLEM mermi ATMAZ (AI'si sadece dalis); yalnizca can esiginde
    // halka patlatiyor. Mermisiz boss bir hata degil, tasarim.
    atmaz: !r.mermi,
    mermiYuzde: +(100 * r.mermi / r.p.maxHp).toFixed(1),
    seriYuzde: +(100 * SERI[n] * r.mermi / r.p.maxHp).toFixed(1) });
}
check('ARAC: uc boss da dogdu (bos denetim degil)', olcum.every(o => !o.hata), olcum);
check('ARAC: mermi atan bosslarin mermisi gercekten olculdu',
  olcum.filter(o => !o.hata && !o.atmaz).length >= 2, olcum.map(o => o.ad + ':' + (o.mermi || 0)));
for (const o of olcum) {
  if (o.hata) continue;
  console.log('      ' + o.ad.padEnd(16) + ' temas ' + String(o.temas).padStart(4) +
    '  mermi ' + String(o.mermi).padStart(3) + '  (can %' + o.mermiYuzde + ', seri %' + o.seriYuzde + ')');
}

// TEK MERMI: erken oyunda ciplak canin ucte birinden fazlasini goturmemeli.
check('tek boss mermisi ciplak canin %33 unu asmiyor',
  olcum.every(o => o.hata || o.atmaz || o.mermiYuzde <= 33), olcum.filter(o => !o.hata && !o.atmaz && o.mermiYuzde > 33));

// TEK ATIS DESENI: kacinilmasi zor bir seri TEK BASINA olduremez.
// (Olculdu: duzeltmeden once Gozcu %112, Golge %164.)
check('tek atis deseni ciplak oyuncuyu tek basina olduremiyor',
  olcum.every(o => o.hata || o.atmaz || o.seriYuzde < 100), olcum.filter(o => !o.hata && !o.atmaz && o.seriYuzde >= 100));

// EGRI: boss hasari menace'a degil, normal dusmanlarla ayni egriye bagli olmali.
{
  const t0 = olcum[0], t2 = olcum[2];
  const oran = (!t0.hata && !t2.hata) ? t2.temas / t0.temas : -1;
  check('boss temas hasari dk2 -> dk6 arasinda makul buyuyor (<= 4x)', oran > 1 && oran <= 4, { oran: +oran.toFixed(2) });
  check('boss hasari menace yerine dmgMul egrisini kullaniyor',
    /dmg:\s*38\s*\*\s*dmgMul\(\)/.test(KAYNAK) && !/dmg:\s*38\s*\*\s*\(1\s*\+\s*\(m\s*-\s*1\)/.test(KAYNAK),
    (KAYNAK.match(/dmg:\s*38[^,]*/) || [])[0]);
}

// ---------------------------------------------- 2) MERMI OKUNABILIRLIGI
function rgb(h) { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
function uzaklik(a, b) {
  const x = rgb(a), y = rgb(b);
  return Math.sqrt(Math.pow(x[0] - y[0], 2) + Math.pow(x[1] - y[1], 2) + Math.pow(x[2] - y[2], 2));
}
// Toplanabilir nesnelerin govde renkleri
const TOPLANAN = { kalp: '#ff7a9a', xp: '#7bffce', altin: '#ffd700' };
// Mermi govde ve kontur rengi KAYNAKTAN okunur (elle kopyalanirsa test yalan soyler)
const mermiRenk = KAYNAK.match(/ctx\.fillStyle = '(#[0-9a-f]{6})'; ctx\.fill\(\);\s*\r?\n\s*ctx\.lineWidth = 2; ctx\.strokeStyle = '(#[0-9a-f]{6})'/i) || [];
check('ARAC: mermi govde ve kontur rengi kaynaktan okundu', !!mermiRenk[1] && !!mermiRenk[2], mermiRenk.slice(1, 3));
if (mermiRenk[1]) {
  const en = Object.keys(TOPLANAN).map(k => ({ k, d: +uzaklik(mermiRenk[1], TOPLANAN[k]).toFixed(1) }));
  const enYakin = en.reduce((a, b) => (a.d < b.d ? a : b));
  // Eski mermi '#ff7ab8' ile kalp '#ff7a9a' arasindaki uzaklik 30 idi.
  check('mermi govdesi hicbir toplanabilir nesnenin rengine yakin degil (>90)',
    enYakin.d > 90, { mermi: mermiRenk[1], enYakin, hepsi: en });
}

// SILUET: mermi KONTURLU ve DUZ (source-over) cizilmeli. Eklemeli parlama
// yumusak leke uretir — tam da toplanabilir nesnelerin dili.
{
  E.goto('menu'); E.start(); adim(2);
  E.cheat.time(240); E.cheat.bossKind(1); E.cheat.bossNow();   // tier 1: mermi atan boss
  let b = null;
  for (let i = 0; i < 600 && !b; i++) { E.cheat.invuln(9); adim(1); b = (E.peek() || []).find(x => x.boss); }
  for (let i = 0; i < 240; i++) { E.cheat.invuln(9); adim(1); }   // mermiler biriksin
  ciz.acik = true; ciz.fill = 0; ciz.stroke = 0; ciz.renkler.length = 0;
  adim(1);
  ciz.acik = false;
  check('ARAC: karede boss var (bos denetim degil)', !!b, !!b);
  const kontur = mermiRenk[2] ? ciz.renkler.filter(r => r.tip === 'stroke' && r.renk.toLowerCase() === mermiRenk[2].toLowerCase()) : [];
  check('dusman mermileri konturlu ciziliyor', kontur.length > 0, { kontur: kontur.length, toplamStroke: ciz.stroke });
  const govde = mermiRenk[1] ? ciz.renkler.filter(r => r.tip === 'fill' && r.renk.toLowerCase() === mermiRenk[1].toLowerCase()) : [];
  check('mermi govdesi duz (source-over) ciziliyor, parlama olarak degil',
    govde.length > 0 && govde.every(g => g.comp === 'source-over'),
    { adet: govde.length, ornek: govde.slice(0, 2) });
}

console.log('\n==== BOSS/MERMI: ' + pass + ' PASS, ' + fail + ' FAIL ====');
process.exit(fail ? 1 : 0);
