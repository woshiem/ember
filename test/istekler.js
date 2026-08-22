// EMBER — 1.2.0'DE ISTENEN DAVRANISLARIN BEKCISI
//
// Bu dosya bir hata avcisi degil: Alex'in acikca istedigi yedi davranisi
// KILITLER. Hepsi sayilarla tanimli ve sayilar kolayca kayar; biri sonradan
// degistirirse burasi kirmizi yanar.
//
//   1) altin odulu bir tik dusuk
//   2) ilk magaza 3. dakikada
//   3) sonraki magazalar KAPANISTAN 2 dakika sonra
//   4) magaza suresi 30 sn
//   5) hazine golemi ekranin ORTASINDA (kosede/HUD altinda degil)
//   6) evre geri sayimi: dk4'ten itibaren her dakika, 10 dilde
//   7) 'tum yukseltmeler makste' 10 seviyede bir, topluca
//
//   node test/istekler.js
const fs = require('fs');
const path = require('path');

let pass = 0, fail = 0;
function check(ad, kosul, detay) {
  if (kosul) { pass++; console.log('PASS  ' + ad); }
  else { fail++; console.log('FAIL  ' + ad + (detay !== undefined ? '  -> ' + JSON.stringify(detay) : '')); }
}

{ let t = 20260819; Math.random = () => { t = (t * 1103515245 + 12345) & 0x7fffffff; return t / 0x7fffffff; }; }
global.devicePixelRatio = 1; global.innerWidth = 1280; global.innerHeight = 720;
global.requestAnimationFrame = () => 0;
if (typeof performance === 'undefined') global.performance = { now: () => Date.now() };
const storage = {};
global.localStorage = { getItem: k => (k in storage ? storage[k] : null), setItem: (k, v) => { storage[k] = String(v); }, removeItem: k => { delete storage[k]; } };
// TRANSLATE YAKALANIR: sarsintinin KARAKTERI baska turlu olculemiyor.
let izleT = false, ilkT = null;
function makeCtx(c) { return new Proxy({}, { get(t, p) {
  if (p === 'translate') return (x, y) => { if (izleT && ilkT === null) ilkT = [x, y]; };
  if (Object.prototype.hasOwnProperty.call(t, p)) return t[p];
  if (p === 'measureText') return () => ({ width: 10 });
  if (p === 'createRadialGradient' || p === 'createLinearGradient') return () => ({ addColorStop() {} });
  if (p === 'canvas') return c; return () => {}; }, set(t, p, v) { t[p] = v; return true; } }); }
function makeCanvas() { const c = { width: 300, height: 150, style: {}, addEventListener() {}, removeEventListener() {}, toDataURL: () => 'data:,' }; c.getContext = () => makeCtx(c); return c; }
const gc = makeCanvas();
global.addEventListener = () => {}; global.removeEventListener = () => {};
global.Event = class { constructor(t) { this.type = t; } preventDefault() {} };
global.KeyboardEvent = class { constructor(t, o) { this.type = t; Object.assign(this, o || {}); } preventDefault() {} };
global.AudioContext = class { constructor() { this.state = 'suspended'; this.currentTime = 0; this.destination = {}; } resume() {} createOscillator() { return { type: '', frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {}, start() {}, stop() {}, set onended(f) {} }; } createGain() { return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} }; } createDynamicsCompressor() { return { threshold: { setValueAtTime() {} }, knee: { setValueAtTime() {} }, ratio: { setValueAtTime() {} }, attack: { setValueAtTime() {} }, release: { setValueAtTime() {} }, connect() {} }; } };
global.document = { getElementById: () => gc, createElement: () => makeCanvas(), fonts: { load() {}, check() { return true; }, ready: Promise.resolve(), forEach() {} }, styleSheets: [], addEventListener() {}, hidden: false };
global.Image = class { constructor() { this.width = 64; this.height = 64; this.complete = true; } set src(v) { this.__src = v; if (this.onload) this.onload(); } get src() { return this.__src; } };
global.window = global; global.navigator = { language: 'en', userAgent: 'node' };
global.fetch = () => Promise.reject(new Error('offline'));
const KOK = path.join(__dirname, '..');
const KAYNAK = fs.readFileSync(path.join(KOK, process.env.EMBER_SRC || 'main.js'), 'utf8');
const DIL = fs.readFileSync(path.join(KOK, 'assets/lang.js'), 'utf8');
eval(DIL);
eval(KAYNAK);
const E = global.__ember;

// MODAL DRENAJI: kart/magaza ekraninda adim ATMADAN donmek kilitlenir ve zaman
// hic ilerlemez. Bu oturumda ayni tuzaga dort kez dusuldu; artik her olcumde var.
function bosalt(magazaKapat) {
  let st = E.state(), kilit = 0, magaza = false;
  while (st.state !== 'play' && st.state !== 'over' && kilit++ < 40) {
    if (st.state === 'upgrade') E.choose(0);
    else if (st.state === 'itemswap') E.cheat.skipSwap();
    else if (st.state === 'challenge') E.cheat.ui('chdecline');
    else if (st.state === 'shop') { magaza = true; if (magazaKapat) E.cheat.ui('shopclose'); else break; }
    else { E.cheat.invuln(9); E.step(1, 1 / 60); }
    st = E.state();
  }
  return magaza;
}

// ---------------------------------------------------------------- 1) ALTIN
{
  const pay = (g, s) => Math.round(Math.pow(Math.max(0, g), 0.78) * 2.5 + Math.pow(Math.max(0, s), 0.40) * 2.0);
  // Ussler KAYNAKTAN dogrulanir: burada elle yazilan bir kopya, kod degisince
  // sessizce eskir (bu oturumda lang_compose.js tam boyle eskimisti).
  check('altin odulu 0.78/x2.5 + 0.40/x2.0 egrisinde',
    /Math\.pow\(Math\.max\(0, gr\), 0\.78\) \* 2\.5 \+ Math\.pow\(Math\.max\(0, sc\), 0\.40\) \* 2\.0/.test(KAYNAK),
    (KAYNAK.match(/return Math\.round\(Math\.pow\(Math\.max\(0, gr\)[^;]*/) || [])[0]);
  // Gercek olculen kosu degerleriyle beklenen bant (eski egri bunlarin ~1.5 kati)
  const veri = [[441, 21622, 397], [1874, 523408, 1280], [11469, 37489216, 5808]];
  const kotu = veri.filter(([g, s, bek]) => Math.abs(pay(g, s) - bek) > 3);
  check('olculen kosu degerleri beklenen odulu veriyor (5/10/20 dk)', kotu.length === 0,
    veri.map(([g, s, bek]) => ({ g, bek, cikan: pay(g, s) })));
  check('20 dakika hala 5 dakikanin en az 12 katini veriyor',
    pay(11469, 37489216) / pay(441, 21622) >= 12,
    +(pay(11469, 37489216) / pay(441, 21622)).toFixed(1));
}

// ------------------------------------------------- 2-4) MAGAZA ZAMANLAMASI
{
  E.cheat.suppressMerchant(false);
  E.cheat.char('sword'); E.start();
  // OYUNCU BOSS OLDUREBILMELI: tuccar boss dovusunde DOGMUYOR (tasarim).
  // Yukseltmesiz bir oyuncu bossu oldurmuyor, anyBoss() surekli dogru kaliyor
  // ve olcum 'tuccar gelmiyor' diye YANLIS bir sonuc veriyordu.
  E.cheat.gold(100000);
  for (let i = 0; i < 24; i++) E.cheat.applyUp(['damage','firerate','multishot','crit','pierce','orbit','nova','bigshot'][i % 8]);
  const olay = [];
  let vardi = false;
  for (let i = 0; i < 60 * 60 * 12; i++) {
    if (bosalt(true)) olay.push({ tip: 'kapandi', t: E.state().time });
    if (E.state().state === 'over') break;
    E.cheat.invuln(9);
    E.step(1, 1 / 60);
    const m = E.peekDrops().merchants;
    if (m.length && !vardi) { vardi = true; olay.push({ tip: 'geldi', t: E.state().time, x: m[0].x, y: m[0].y }); }
    if (!m.length && vardi) { vardi = false; olay.push({ tip: 'gitti', t: E.state().time }); }
    if (E.state().time > 11 * 60) break;
  }
  const geldi = olay.filter(o => o.tip === 'geldi');
  console.log('      [olcum] bitis t=' + E.state().time.toFixed(0) + ' durum=' + E.state().state + '  olaylar=' + JSON.stringify(olay.map(o => o.tip + '@' + Math.round(o.t))));
  check('ARAC: en az uc tuccar geldi (bos denetim degil)', geldi.length >= 3, olay.length);
  check('ilk magaza 3. dakikada (180 sn +- 8)', geldi.length && Math.abs(geldi[0].t - 180) <= 8,
    geldi.length ? +geldi[0].t.toFixed(1) : null);

  // Magaza SURESI: gelme -> gitme arasi 30 sn (oyuncu dokunmadiysa).
  const sureler = [];
  for (let i = 0; i < olay.length - 1; i++)
    if (olay[i].tip === 'geldi' && olay[i + 1].tip === 'gitti')
      sureler.push(+(olay[i + 1].t - olay[i].t).toFixed(1));
  check('ARAC: en az bir tuccar dokunulmadan gitti', sureler.length >= 1, sureler);
  check('magaza suresi 30 sn (+-2)', sureler.every(x => Math.abs(x - 30) <= 2), sureler);

  // ARALIK: magaza KAPANDIKTAN (ya da tuccar gittikten) 2 dakika sonra yenisi.
  // Boss varken DOGUM beklemede kalir, o yuzden ust sinir genis tutuldu.
  const araliklar = [];
  for (let i = 0; i < olay.length - 1; i++) {
    if (olay[i].tip !== 'kapandi' && olay[i].tip !== 'gitti') continue;
    const sonraki = olay.slice(i + 1).find(o => o.tip === 'geldi');
    if (sonraki) araliklar.push(+(sonraki.t - olay[i].t).toFixed(1));
  }
  check('ARAC: en az iki aralik olculdu', araliklar.length >= 2, araliklar);
  check('magaza araligi en az 120 sn (2 dakika)', araliklar.every(x => x >= 118), araliklar);
  // UST SINIR TEK BIR CEKILISE GORE AYARLANMAMALI. Tuccar boss dovusunde
  // DOGMUYOR (tasarim), dolayisiyla aralik boss'un omrune gore uzayabiliyor:
  // olculdu, bir cekiliste 228 sn. Dogru degismez 'ust sinir' degil, sayacin
  // GERCEKTEN 120 sn olmasi: en az bir aralik 120'ye yakin cikmali.
  check('en az bir aralik tam 2 dakika (sayac gercekten 120 sn)',
    araliklar.some(x => x >= 118 && x <= 140), araliklar);
  check('hicbir aralik absurt degil (<= 300 sn)', araliklar.every(x => x <= 300), araliklar);
}

// ---------------------------------------------------------- 5) HAZINE GOLEMI
{
  E.cheat.char('sword'); E.start();
  let konum = [];
  let ilkKonum = null;
  let goblinGorulen = 0;
  for (let i = 0; i < 60 * 60 * 4; i++) {
    bosalt(true);
    if (E.state().state === 'over') break;
    E.cheat.invuln(9);
    E.step(1, 1 / 60);
    for (const e of E.peek()) if (e.type === 'treasure') { if (!ilkKonum) ilkKonum = { x: e.x, y: e.y }; konum.push({ x: e.x, y: e.y }); goblinGorulen++; }
    if (E.state().time > 3.5 * 60) break;
  }
  check('ARAC: hazine golemi sahnede goruldu', goblinGorulen > 60, goblinGorulen);
  const W = 1280, H = 720;
  // Kacis kutusu: yanlarda %16, ustte %22 (sure/boss barlari), altta %16.
  // Dogum kutusu biraz daha dar. Toleransla en genis kutuyu denetliyoruz.
  const sinir = { x0: W * 0.16 - 45, x1: W * 0.84 + 45, y0: H * 0.22 - 45, y1: H * 0.84 + 45 };
  const disarda = konum.filter(p => p.x < sinir.x0 || p.x > sinir.x1 || p.y < sinir.y0 || p.y > sinir.y1);
  check('hazine golemi ekranin ORTASINDA kaliyor (kose/HUD altinda degil)',
    disarda.length === 0, { disardaKare: disarda.length, ornek: disarda.slice(0, 3), sinir });
  // DOGUM NOKTASI: goblin kutunun SINIRINA YAPISIK dogmamali.
  // Onceden edgePos() ile ekran DISINDA doguyordu; kacis kirpmasi onu ayni
  // karede iceri cekiyor, bu yuzden 'ekran disinda mi' denetimi bunu GOREMEZ
  // (olculdu: mutant build'de ilk kayit zaten x=205). Ayirt eden sey su:
  // disaridan gelip kirpilan goblin sinira YAPISIK kaliyor (205, 205, 205...),
  // dogru doganin ilk konumu ise kutunun ICINDE bir yer (964, 313).
  if (ilkKonum) {
    // GERCEK kutu kullanilir, toleranslisi degil: +-45 pay verilirse sinira
    // YAPISIK bir dogum bile 45 px iceride sayilip denetim bos gecer (olculdu).
    const g = { x0: W * 0.16, x1: W * 0.84, y0: H * 0.22, y1: H * 0.84 };
    const iceri = Math.min(ilkKonum.x - g.x0, g.x1 - ilkKonum.x,
                           ilkKonum.y - g.y0, g.y1 - ilkKonum.y);
    check('hazine golemi kutu sinirina yapisik dogmuyor', iceri >= 25,
      { ilkKonum, sinirdanUzaklik: Math.round(iceri) });
  } else check('ARAC: hazine goleminin ILK konumu yakalandi', false, null);
  check('hazine golemi ekran DISINDA hic bulunmadi',
    konum.every(p => p.x > 0 && p.x < W && p.y > 0 && p.y < H),
    konum.filter(p => p.x <= 0 || p.x >= W || p.y <= 0 || p.y >= H).slice(0, 3));
}

// ------------------------------------------------------- 6) EVRE GERI SAYIMI
{
  const DILLER = ['en', 'tr', 'de', 'ru', 'ja', 'ko', 'zh', 'fr', 'es', 'pt'];
  const kotu = [];
  for (const dil of DILLER) {
    E.lang(dil);
    E.cheat.char('sword'); E.start();
    const gorulen = [];
    // Her esigin hemen oncesine atlanir: 9 dakikayi tam simule etmek gereksiz.
    for (const sn of [235, 295, 355, 415, 475, 535, 595, 655]) {
      E.cheat.time(sn);
      for (let i = 0; i < 420; i++) {
        bosalt(true);
        if (E.state().state === 'over') break;
        E.cheat.invuln(9);
        E.step(1, 1 / 60);
      }
      for (const t of (E.peekToasts() || []))
        if (/WRAITH|REAPER/.test(t) && gorulen.indexOf(t) < 0) gorulen.push(t);
    }
    if (gorulen.length !== 8) kotu.push({ dil, adet: gorulen.length, gorulen });
    else {
      // Sirali olmali: WRAITHS 4,3,2,1 sonra REAPERS 4,3,2,1
      const w = gorulen.filter(x => /WRAITH/.test(x)), r = gorulen.filter(x => /REAPER/.test(x));
      const sayilar = a => a.map(x => (x.match(/(\d)/) || [])[1]).join('');
      if (w.length !== 4 || r.length !== 4 || sayilar(w) !== '4321' || sayilar(r) !== '4321')
        kotu.push({ dil, w: sayilar(w), r: sayilar(r), gorulen });
    }
  }
  E.lang('en');
  check('evre geri sayimi 10 dilde de 4-3-2-1 sirasiyla cikiyor', kotu.length === 0, kotu.slice(0, 3));
  check('dusman adlari her dilde Ingilizce kaliyor (WRAITHS/REAPERS)',
    /'WRAITHS'/.test(DIL) && /'REAPERS'/.test(DIL),
    (DIL.match(/'Wraith'[^\]]{0,60}/) || [])[0]);
}

// ---------------------------------------- 6b) GERI SAYIM 4. DAKIKADAN ONCE YOK
{
  E.lang('en'); E.cheat.char('sword'); E.start();
  E.cheat.time(60);
  for (let i = 0; i < 60 * 60; i++) {
    bosalt(true);
    if (E.state().state === 'over') break;
    E.cheat.invuln(9); E.step(1, 1 / 60);
    if (E.state().time > 175) break;
  }
  const erken = (E.peekToasts() || []).filter(t => /WRAITH|REAPER/.test(t));
  check('4. dakikadan ONCE geri sayim yok', erken.length === 0, erken);
}

// --------------------------------------- 7) 'HER SEY MAKSTA' 10 SEVIYEDE BIR
{
  E.cheat.char('sword'); E.start(); E.cheat.time(60);
  for (let tur = 0; tur < 40; tur++)
    for (const id of ['damage', 'firerate', 'maxhp', 'crit', 'speed', 'armor', 'orbit', 'nova', 'regen', 'cdr',
      'multishot', 'pierce', 'lifesteal', 'bigshot', 'homing', 'thorns', 'luck', 'curse', 'wisdom', 'greed'])
      { try { E.cheat.applyUp(id); } catch (e) {} }
  const artis = [];
  let onceki = E.state().goldRun;
  for (let k = 0; k < 25; k++) {
    E.cheat.xp(100000);
    bosalt(true);
    E.step(1, 1 / 60);
    const s = E.state();
    artis.push(s.goldRun - onceki);
    onceki = s.goldRun;
  }
  const odullu = artis.filter(x => x > 0);
  check('ARAC: kart havuzu gercekten bosaldi (odul yolu calisti)', odullu.length > 0, artis);
  check('makste odulu 10 seviyede bir veriliyor', odullu.length <= 3 && odullu.length >= 2, artis);
  check('makste odulu TOPLUCA veriliyor (+30 altin)', odullu.every(x => x === 30), odullu);
  check('makste metni kodla birebir (+60% hasar, +30 altin)',
    /ALL UPGRADES MAXED \\u2014 \+60% damage, \+30 gold/.test(KAYNAK),
    (KAYNAK.match(/ALL UPGRADES MAXED[^']*/) || [])[0]);
}

// ------------------------------------------------- 5b) TITREME VE AGIR CEKIM
{
  // SARSINTININ KARAKTERI. Siddet degil, ARDISIK KARELER ARASI BAGINTI.
  // Her karede bagimsiz rastgele kaydirma (rand(-shake, shake)) bir sarsinti
  // degil BEYAZ GURULTU'dur: baginti ~0, dunya her karede rastgele zipliyor ve
  // oyuncu bunu 'ekran kasiyor' diye okuyor. OLCULDU: eski hal x=-0.09/y=-0.13,
  // puruzsuz hal x=0.74/y=0.77; kare basina sicrama genligin %43'unden %21'ine.
  {
    E.cheat.char('sword'); E.start();
    for (let i = 0; i < 120; i++) { bosalt(true); E.cheat.invuln(9); E.step(1, 1 / 60); }
    const ornek = [];
    for (let i = 0; i < 240; i++) {
      bosalt(true);
      if (E.state().state === 'over') break;
      if (i % 20 === 0) E.cheat.shake(14);
      E.cheat.invuln(9);
      izleT = true; ilkT = null;
      E.step(1, 1 / 60);
      izleT = false;
      if (ilkT) ornek.push(ilkT);
    }
    const xs = ornek.map(p => p[0]), ys = ornek.map(p => p[1]);
    const genlik = Math.max(...xs.map(Math.abs), ...ys.map(Math.abs));
    function baginti(d2) {
      const n = d2.length, ort = d2.reduce((x, y) => x + y, 0) / n;
      let ust = 0, alt = 0;
      for (let i = 0; i < n; i++) alt += (d2[i] - ort) * (d2[i] - ort);
      for (let i = 1; i < n; i++) ust += (d2[i] - ort) * (d2[i - 1] - ort);
      return alt > 0 ? ust / alt : 0;
    }
    let sicrama = 0;
    for (let i = 1; i < ornek.length; i++) sicrama += Math.hypot(xs[i] - xs[i - 1], ys[i] - ys[i - 1]);
    sicrama /= Math.max(1, ornek.length - 1);
    const bx = baginti(xs), by = baginti(ys);
    check('ARAC: sarsinti gercekten olculdu (bos denetim degil)',
      ornek.length > 200 && genlik > 1, { kare: ornek.length, genlik: +genlik.toFixed(2) });
    check('sarsinti PURUZSUZ (kareler arasi baginti >= 0.6, beyaz gurultu degil)',
      bx >= 0.6 && by >= 0.6, { x: +bx.toFixed(3), y: +by.toFixed(3) });
    check('sarsinti kare basina genligin %35inden fazla ziplamiyor',
      genlik > 0 && sicrama / genlik <= 0.35,
      { sicrama: +sicrama.toFixed(2), genlik: +genlik.toFixed(2), oran: +(sicrama / genlik).toFixed(2) });
  }
  check('sarsinti siddeti yariya indi ve tavan 3.5',
    /shake \+ n \* 0\.5, 3\.5/.test(KAYNAK), (KAYNAK.match(/shake = Math\.min\([^;]*/) || [])[0]);
  check('agir cekim %15 degil %40 hizda',
    /hitStop -= dt; dt \*= 0\.40;/.test(KAYNAK), (KAYNAK.match(/hitStop -= dt; dt \*= [\d.]+/) || [])[0]);
  // Ve GERCEKTEN olculur: oyun gercek hizda mi kosuyor?
  E.cheat.char('sword'); E.start(); E.cheat.time(9 * 60);
  for (let i = 0; i < 30; i++) E.cheat.applyUp(['damage', 'firerate', 'maxhp', 'crit', 'speed', 'armor', 'orbit', 'nova', 'regen', 'cdr'][i % 10]);
  for (let i = 0; i < 300; i++) { bosalt(true); E.cheat.invuln(9); E.step(1, 1 / 60); }
  bosalt(true);
  const t0 = E.state().time;
  let kare = 0;
  for (let i = 0; i < 900; i++) {
    bosalt(true);
    if (E.state().state === 'over') break;
    E.cheat.invuln(9); E.step(1, 1 / 60); kare++;
  }
  const oran = (E.state().time - t0) / (kare / 60);
  check('oyun gercek hizda kosuyor (agir cekim %5ten az)', oran >= 0.95,
    { istenen: +(kare / 60).toFixed(1), gerceklesen: +(E.state().time - t0).toFixed(1), oran: +oran.toFixed(3) });
}

console.log('\n==== ISTEKLER: ' + pass + ' PASS, ' + fail + ' FAIL ====');
process.exit(fail ? 1 : 0);
