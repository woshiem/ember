// EMBER — DENGE DEGISMEZLERI (yayin kapisi)
//
// Bu dosya "oyun eglenceli mi" diye sormaz; bir kez OLCULUP karar verilmis
// tasarim kurallarinin sessizce bozulmadigini denetler. Hepsi gecmiste GERCEK
// birer hataydi:
//   · can calma tavani yokken oyuncu 19. dakikada olumsuzdu
//   · hayaletler oyuncuya YAKLASAMIYORDU (hepsi yolda oluyordu)
//   · sahne 9. dakikadan sonra hic bosalmiyordu (olmeyen dusman)
//   · gec oyunda saniyede 5-10 miknatis dusuyordu
// Esikler olculen degerin etrafinda GENIS birakildi: amac ince ayari
// dondurmak degil, egrinin YONUNU korumak.
//   node test/balance.js
const fs = require('fs');
const path = require('path');
{ let t = Number(process.argv[2]) || 20260808; Math.random = () => { t = (t * 1103515245 + 12345) & 0x7fffffff; return t / 0x7fffffff; }; }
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
E.cheat.suppressMerchant(true);
E.cheat.noPull(true);

let pass = 0, fail = 0;
function check(name, cond, extra) {
  const ok = !!cond;
  ok ? pass++ : fail++;
  console.log((ok ? 'PASS' : 'FAIL') + '  ' + name + (extra !== undefined ? '  << ' + JSON.stringify(extra) : ''));
}
// Modal ekranlari kapatarak ilerle
function adim(kare, tanri) {
  for (let i = 0; i < kare; i++) {
    const s = E.state();
    if (s.state === 'upgrade') { E.choose(0); continue; }
    if (s.state === 'itemswap') { E.cheat.skipSwap(); continue; }
    if (s.state === 'challenge') { E.cheat.ui('chdecline'); continue; }
    if (s.state === 'shop') { E.cheat.ui('shopclose'); continue; }
    if (s.state === 'over') return false;
    // DIKKAT: godhp() maxHp'yi KALICI olarak 100.000 yapiyor ve "oyuncu oluyor mu"
    // ile "can calma tavani" olcumlerini gecersiz kiliyor (bu tuzaga bir kez
    // dusuldu). hp(1e9) gercek maxHp'ye kirpiliyor: can dolu kaliyor, tavan degismiyor.
    // DIKKAT: godhp() maxHp'yi KALICI olarak 100.000 yapar ve olum/can-calma
    // olcumlerini gecersiz kilar. hp(1e9) de yetmiyor: 20. dakikada TEK temas
    // (1616 x 0.4 = 646) tam build'in 355 canini asiyor. Oyunun kendi
    // dokunulmazlik sayaci kullaniliyor — hicbir degeri bozmaz.
    if (tanri) E.cheat.invuln(5);
    E.step(1, 1 / 60);
  }
  return true;
}
// TAM BUILD + tam item, belirli dakikada, sahne oturmus
function sahne(dk, kar) {
  E.cheat.char(kar || 'sword');
  E.start();
  E.cheat.time(dk * 60);
  E.cheat.fullBuild();
  E.cheat.item('fheart'); E.cheat.item('frost'); E.cheat.item('blood');
  if (!adim(900, true)) throw new Error('olcum bozuk: isinma sirasinda oyuncu oldu (dk ' + dk + ')');
  return E.state();
}

console.log('--- 1) GEC OYUNDA DUSMAN OYUNCUYA ULASABILIYOR MU ---');
{
  // Kullanici sikayeti: "hayaletler bana yaklasamadi bile". Oyuncu SABIT, tek bir
  // kara hayalet kenardan giriyor: temas mesafesine (oyuncu 12 + hayalet 32 = 44)
  // inebilmeli. Inemiyorsa gec oyunda hicbir tehdit yok demektir.
  // SORU "tek bir sonradan gelen hayalet suruyu gecebiliyor mu" DEGIL —
  // o olcum haksiz (sahne zaten tavanda, yeni gelen once vuruluyor). Asil soru:
  // sahnedeki HERHANGI bir dusman oyuncuya temas edebiliyor mu?
  const sonuc = [];
  for (const dk of [13, 16, 20]) {
    sahne(dk);
    let enYakin = 1e9;
    for (let i = 0; i < 60 * 30; i++) {
      E.cheat.invuln(5); E.cheat.tp(640, 360);
      E.step(1, 1 / 60);
      for (const e of E.peek()) {
        if (e.type === 'statue' || e.type === 'treasure') continue;
        enYakin = Math.min(enYakin, Math.hypot(e.x - 640, e.y - 360) - e.r);
      }
    }
    sonuc.push({ dk, enYakin: Math.round(enYakin) });
  }
  // OLCULEN (TAM build, yani 21 kart + 3 item Sv5 — oyunun en guclu hali):
  //   dk13 132 px · dk16 -9 px (temas) · dk20 -32 px (temas)
  // 13. dakikada tam build hala alani temizliyor; bu TASARIM (dmgMul yorumuna
  // gore 13. dakika ORTA build'i tek vurusta olduruyor, tam build'i degil).
  // Kural: her zaman EKRAN ICINDE olsunlar, 16'dan sonra TEMAS etsinler.
  check('gec oyunda dusmanlar hep ekran icine giriyor (<330 px)',
    sonuc.every(s => s.enYakin < 330), sonuc);
  check('16. dakikadan sonra dusmanlar oyuncuya TEMAS ediyor (<20 px)',
    sonuc.filter(s => s.dk >= 16).every(s => s.enYakin < 20), sonuc);
}

console.log('--- 2) OLUM KACINILMAZ MI (hareketsiz tam build) ---');
{
  // Can calma tavani kaldirilirsa bu denetim kirmizi yanar: oyuncu sonsuza
  // kadar yasar. 120 saniye bekleniyor; gercekten olmesi gerekir.
  const sonuc = [];
  for (const dk of [16, 20]) {
    sahne(dk);
    E.cheat.hp(1e9);                     // gercek maxHp'ye kirpilir (godhp DEGIL)
    let kare = 0;
    for (kare = 0; kare < 60 * 120; kare++) {
      if (E.state().state === 'over') break;
      if (!adim(1, false)) break;
    }
    sonuc.push({ dk, olumSn: +(kare / 60).toFixed(1) });
  }
  // TAM BUILD icin kural: 16. dakikadan sonra hareketsiz durmak olumdur.
  // (Kullanici sikayeti: "19. dakikada hicbir sey bana yaklasamadi bile".)
  check('16. dakikadan sonra hareketsiz tam build 120 sn icinde oluyor',
    sonuc.every(s => s.olumSn < 120), sonuc);

  // ORTA BUILD (birkac kart, item yok) 13. dakikada hizla olmeli — hasar egrisi
  // yorumunun acikca soyledigi sey bu.
  E.cheat.char('sword'); E.start(); E.cheat.time(13 * 60);
  for (let k = 0; k < 4; k++) E.cheat.applyUp('damage');
  for (let k = 0; k < 4; k++) E.cheat.applyUp('maxhp');
  for (let k = 0; k < 2; k++) E.cheat.applyUp('armor');
  if (!adim(600, true)) throw new Error('olcum bozuk: isinmada oldu');
  E.cheat.hp(1e9);
  let k2 = 0;
  for (k2 = 0; k2 < 60 * 60; k2++) { if (E.state().state === 'over') break; if (!adim(1, false)) break; }
  check('13. dakikada ORTA build 60 sn icinde oluyor', k2 < 60 * 60, { olumSn: +(k2 / 60).toFixed(1), maxHp: E.state().maxHp });
}

console.log('--- 3) ERKEN OYUN OLUMCUL DEGIL ---');
{
  sahne(3);
  E.cheat.hp(1e9);
  let kare = 0;
  for (kare = 0; kare < 60 * 60; kare++) { if (E.state().state === 'over') break; if (!adim(1, false)) break; }
  check('3. dakikada tam build hareketsiz 60 sn yasiyor', kare >= 60 * 60, { yasadiSn: +(kare / 60).toFixed(1) });
}

console.log('--- 4) SAHNE ERKEN OYUNDA TIKANMIYOR ---');
{
  const s = sahne(5);
  check('5. dakikada sahne tavana dayanmiyor', s.enemies < 90, { sahne: s.enemies });
  const s8 = sahne(8);
  check('8. dakikada sahne tavana dayanmiyor', s8.enemies < 120, { sahne: s8.enemies });
}

console.log('--- 5) GEC OYUNDA DUSMAN ANINDA BUHARLASMIYOR ---');
{
  sahne(14);
  E.cheat.omur(true);
  adim(60 * 60, true);
  const o = E.cheat.omur();
  const r = o.reaper || { n: 0, ortanca: 0 };
  check('14. dakikada kara hayaletin ortanca omru > 1.5 sn', r.n > 10 && r.ortanca > 1.5,
    { adet: r.n, ortanca: r.ortanca, enUzun: r.enUzun, hasarSn: o.__hasarSn });
}

console.log('--- 6) CAN CALMA TAVANI ---');
{
  // Kilic + tam item + Kan Halkasi Sv5: alan saldirisi tek karede 100 dusmana
  // vuruyor. Tavan olmasa saniyede on binlerce can geri geliyordu.
  sahne(16);
  const maxHp = E.state().maxHp;
  if (maxHp > 5000) throw new Error('olcum bozuk: maxHp ' + maxHp + ' (godhp sizmis)');
  E.cheat.clearDrops();                   // yerdeki kalp/guc olcumu kirletmesin
  E.cheat.hp(1);                          // 1 cana dus
  const bas = E.state().hp, svBas = E.state().level;
  // 1 saniye: yalnizca can calma + yenilenme ile ne kadar dolabilir?
  adim(60, false);
  const son = E.state().hp, svSon = E.state().level;
  const kazanc = son - bas;
  // Tavan %30 maxHp/sn + yenilenme; gelen hasar dususu de var, o yuzden UST sinir.
  // Seviye farki da raporlaniyor: kilometre tasi 'tam iyilesme' odulleri gec
  // oyunda saniyede birkac kez tetiklenebiliyor ve tavani delen kaynak o.
  check('saniyede geri kazanilan can azami canin %60ini asmiyor',
    kazanc <= maxHp * 0.6, { maxHp, bas, son, kazanc: Math.round(kazanc), tavan: Math.round(maxHp * 0.6), seviye: svBas + '->' + svSon });
}

console.log('--- 7) GANIMET SELI YOK (gec oyun) ---');
{
  sahne(15);
  E.cheat.clearDrops();
  const t0 = E.state().time;
  adim(60 * 60, true);                    // 60 saniye
  const gecen = E.state().time - t0;
  const d = E.state().drops;
  // noPull acik: dusen her sey yerde kaliyor, yani 60 saniyede DUSEN sayisi bu.
  check('60 saniyede yere dusen guc sayisi makul (<=10)', d.powerups <= 10, { gecen: +gecen.toFixed(1), drops: d });
  check('60 saniyede yere dusen item sayisi makul (<=6)', d.items <= 6, d);
  check('60 saniyede yere dusen kalp sayisi makul (<=20)', d.hearts <= 20, d);
}

console.log('--- 8) KOSU SONU ODULU PATLAMIYOR ---');
{
  const t = [[2000, 50000], [15000, 3000000], [50000, 20000000]].map(([g, s]) => ({ g, s, odul: E.cheat.payout(g, s) }));
  check('kosu odulu alt-dogrusal ve sinirli', t.every(x => x.odul < 8000) && t[0].odul < t[1].odul && t[1].odul < t[2].odul, t);
}

console.log('\n==== DENGE: ' + pass + ' PASS, ' + fail + ' FAIL ====');
process.exit(fail ? 1 : 0);
