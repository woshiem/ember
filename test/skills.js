// EMBER — AKTIF YETENEK DENETIMI (Q / E)
//
// NEDEN VAR: yedi yetenegin HICBIRI test edilmiyordu. Sonucu: 'Time Freeze'
// (680 altin) hicbir seyi dondurmuyordu — kod freezeT'yi yaziyor ama dusman
// hareketi yalnizca e.frz'ye bakiyor. Yetenek ses calip sayac dusuruyor,
// oyuncu 680 altini bosa veriyordu ve kimse fark etmiyordu.
//
// Buradaki her denetim yetenegin ACIKLAMASINDA yazan seyi OLCER; "cagrildi mi"
// diye bakmaz. Yeni bir yetenek eklenirse buraya da bir olcum eklenmeli.
//   node test/skills.js
const fs = require('fs');
const path = require('path');

{   // tekrarlanabilirlik
  let tohum = Number(process.argv[2]) || 20260808;
  Math.random = () => { tohum = (tohum * 1103515245 + 12345) & 0x7fffffff; return tohum / 0x7fffffff; };
}
global.devicePixelRatio = 1; global.innerWidth = 1280; global.innerHeight = 720;
global.requestAnimationFrame = () => 0;
if (typeof performance === 'undefined') global.performance = { now: () => Date.now() };
const storage = {};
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
global.AudioContext = class {
  constructor() { this.state = 'suspended'; this.currentTime = 0; this.destination = {}; }
  resume() {}
  createOscillator() { return { type: '', frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {}, start() {}, stop() {}, set onended(f) {} }; }
  createGain() { return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} }; }
  createDynamicsCompressor() { return { threshold: { setValueAtTime() {} }, knee: { setValueAtTime() {} }, ratio: { setValueAtTime() {} }, attack: { setValueAtTime() {} }, release: { setValueAtTime() {} }, connect() {} }; }
};
global.document = { getElementById: () => gc, createElement: () => makeCanvas(), fonts: { load() {}, check() { return true; }, ready: Promise.resolve(), forEach() {} }, styleSheets: [], addEventListener() {}, hidden: false };
global.Image = class { set src(v) {} };
global.window = globalThis;

const KOK = path.join(__dirname, '..');
eval(fs.readFileSync(path.join(KOK, 'assets/lang.js'), 'utf8'));
eval(fs.readFileSync(path.join(KOK, process.env.EMBER_SRC || 'main.js'), 'utf8'));
const E = global.__ember;
E.cheat.suppressMerchant(true);
E.cheat.noPull(true);

let pass = 0, fail = 0;
function check(name, cond, extra) {
  const ok = !!cond;
  ok ? pass++ : fail++;
  console.log((ok ? 'PASS' : 'FAIL') + '  ' + name + (extra !== undefined && !ok ? '  << ' + JSON.stringify(extra) : ''));
}

// Temiz bir sahne kur: iki yetenegi kusan, sahneyi belirli sayida dusmanla doldur.
// Dusmanlar oyuncunun ETRAFINA elle yerlestiriliyor (kenardan yuruyup gelmelerini
// beklemek olcumu sureye baglar ve testi kirilgan yapar).
// DIKKAT: peek() dusmanlari DIZI INDEKSIYLE veriyor ve dizi her karede degisiyor
// (olenler cikiyor, yeniler spawn oluyor). Ilk surumde konumlar indekse gore
// eslestiriliyordu: olculen "yol" aslinda BASKA dusmanlarin konum farkiydi ve
// dondurma testi hem donuk hem serbest halde ~180 px okuyordu. Artik dusman
// NESNESI dogrudan tutuluyor (spawnAt canli nesneyi donduruyor).
function sahne(q, e2, n, tip) {
  E.cheat.char('ember');
  E.start();
  // ALTIN SART. buySkill() fiyati odeyemezse SESSIZCE hicbir sey yapmiyor;
  // altin vermeden yazilan ilk surumde yetenekler hic kusanilmiyordu ve
  // testlerin yarisi bos yere geciyordu ("hasar dustu" -> aslinda otomatik ates).
  E.cheat.gold(100000);
  E.cheat.buySkill(q); E.cheat.buySkill(e2);
  if (!kusanildi(q) || !kusanildi(e2)) throw new Error('yetenek kusanilamadi: ' + q + '/' + e2);
  E.cheat.loadout(q, e2);
  E.cheat.cds();
  E.cheat.godhp();
  E.cheat.tp(640, 360);
  const mine = [];
  for (let i = 0; i < (n || 0); i++) {
    const a = i * Math.PI * 2 / (n || 1);
    const e = E.cheat.spawnAt(640 + Math.cos(a) * 230, 360 + Math.sin(a) * 230, tip || 'brute');
    if (e) mine.push(e);
  }
  // Dusmanlar sahneye girdi sayilsin (ekran-giris kapisi olcumu bozmasin)
  E.step(1, 1 / 60);
  return mine;
}
// Izlenen dusmanlar olmesin: olcum yarida kesilmesin diye canlari sabitlenir.
const olumsuz = arr => { for (const e of arr) { e.maxHp = 1e9; e.hp = 1e9; } return arr; };
const anlik = arr => arr.map(e => [e.x, e.y]);
function ortalamaYol(arr, once) {
  let d = 0;
  for (let i = 0; i < arr.length; i++) d += Math.hypot(arr[i].x - once[i][0], arr[i].y - once[i][1]);
  return arr.length ? d / arr.length : -1;
}
const konum = () => E.peekMotes().oyuncu;
// Yetenek gercekten satin alindi mi? buySkill() parasi yetmezse SESSIZCE doner;
// bunu dogrulamadan olcum yapmak testi bos yere gecirir.
const kusanildi = id => (E.state().skills || []).indexOf(id) >= 0;

console.log('--- yetenekler tek tek ---');

// ---- KUSANILMAMIS yetenek kullanilamaz.
// EN BASTA olmali: meta.skills kosular arasinda korunuyor, asagida hepsi satin
// alindiktan sonra "sahip degil" diye bir durum kalmiyor.
{
  E.cheat.char('ember'); E.start(); E.cheat.cds();
  E.cheat.loadout('vortex', 'flash');   // vortex satin ALINMADI
  check('on kosul: vortex henuz satin alinmamis', !kusanildi('vortex'), E.state().skills);
  E.skill(0);
  check('Satin alinmamis yetenek calismiyor', E.state().fx.vortices === 0, E.state().fx);
}

// ---- BLINK: 'Instantly teleport the way you are moving.'
{
  sahne('flash', 'ghost', 0);
  const once = konum();
  E.skill(0);
  const sonra = konum();
  const mesafe = Math.hypot(sonra[0] - once[0], sonra[1] - once[1]);
  check('Blink oyuncuyu isinliyor (>=120 px)', mesafe >= 120, { mesafe, once, sonra });
}

// ---- WIND FORM: 'Speed up for 4s, leaving a burning trail.'
{
  sahne('ghost', 'flash', 0);
  E.skill(0);
  check('Wind Form 4 sn suruyor', E.state().fx.ghost > 3.5, E.state().fx);
  for (let i = 0; i < 30; i++) E.step(1, 1 / 60);
  check('Wind Form yanan iz birakiyor', E.state().fx.zones > 0, E.state().fx);
}

// ---- EMBER GUARD: 'Take no damage for 2.5s.'
{
  sahne('barrier', 'flash', 0);
  E.skill(0);
  check('Ember Guard kalkani aciliyor', E.state().fx.shield > 2, E.state().fx);
  const canOnce = E.state().hp;
  // Dusmanlari oyuncunun UZERINE koy: kalkan olmasa ilk karede hasar alirdi
  for (let i = 0; i < 6; i++) olumsuz([E.cheat.spawnAt(645, 362, 'chaser')]);
  for (let i = 0; i < 60; i++) E.step(1, 1 / 60);
  check('Ember Guard acikken hasar alinmiyor', E.state().hp >= canOnce, { canOnce, simdi: E.state().hp });
}

// ---- TIME FREEZE: 'All enemies freeze for 3s.'
// BU DENETIM BIR HATAYI YAKALADI: freezeT yaziliyor ama dusman hareketi
// yalnizca e.frz'ye bakiyor; yetenek tamamen etkisizdi.
{
  // referans: dondurma YOKKEN 0.5 saniyede kac piksel yuruyorlar
  let ds = olumsuz(sahne('stasis', 'flash', 10, 'chaser'));
  let p0 = anlik(ds);
  for (let i = 0; i < 30; i++) E.step(1, 1 / 60);
  const serbest = ortalamaYol(ds, p0);

  ds = olumsuz(sahne('stasis', 'flash', 10, 'chaser'));
  E.skill(0);
  p0 = anlik(ds);
  for (let i = 0; i < 30; i++) E.step(1, 1 / 60);
  const donuk = ortalamaYol(ds, p0);

  check('Time Freeze sayaci calisiyor', E.state().fx.freeze > 0, E.state().fx);
  check('Time Freeze dusmanlari GERCEKTEN durduruyor', serbest > 5 && donuk < serbest * 0.25,
    { serbest: +serbest.toFixed(1), donuk: +donuk.toFixed(1) });
}

// ---- SHOCKWAVE: 'Blast a damaging knockback wave around you.'
{
  // Sok dalgasi 300 px yaricapinda: dusmanlar MENZILDE olmali (230 px)
  const ds = olumsuz(sahne('shock', 'flash', 8, 'brute'));
  const canOnce = ds.map(e => e.hp);
  const p0 = anlik(ds);
  E.skill(0);
  E.step(24, 1 / 60);
  // Sadece sok dalgasinin verdigi hasari ayirt etmek icin: otomatik ates de
  // hasar veriyor ama tek hedefe; dalga HEPSINE vuruyor.
  const vurulan = ds.filter((e, i) => e.hp < canOnce[i]).length;
  check('Shockwave menzildeki HERKESE hasar veriyor', vurulan >= 7, { vurulan, toplam: ds.length });
  let uzaklasan = 0;
  for (let i = 0; i < ds.length; i++)
    if (Math.hypot(ds[i].x - 640, ds[i].y - 360) > Math.hypot(p0[i][0] - 640, p0[i][1] - 360) + 8) uzaklasan++;
  check('Shockwave dusmanlari itiyor', uzaklasan >= 4, { uzaklasan, toplam: ds.length });
}

// ---- BLACK HOLE: 'Pull enemies in for 2s, then detonate.'
{
  const ds = olumsuz(sahne('vortex', 'flash', 8, 'brute'));
  E.skill(0);
  check('Black Hole girdap aciyor', E.state().fx.vortices > 0, E.state().fx);
  // Girdap oyuncunun 120 px onune dusuyor. Karsilastirma girdabin KENDI merkezine
  // gore degil, "dusman girdaba yaklasti mi" sorusuna gore yapiliyor.
  const p0 = anlik(ds);
  E.step(60, 1 / 60);
  // Dusman zaten oyuncuya dogru YURUYOR; girdabin isini ayirt etmek icin
  // dondurma yok, ama cekim hizi (300 px/sn) yurume hizindan (55 px/sn) cok yuksek.
  let yakinlasan = 0;
  for (let i = 0; i < ds.length; i++)
    if (Math.hypot(ds[i].x - 640, ds[i].y - 360) < Math.hypot(p0[i][0] - 640, p0[i][1] - 360) - 60) yakinlasan++;
  check('Black Hole dusmanlari iceri cekiyor (>60 px/sn)', yakinlasan >= 4, { yakinlasan, toplam: ds.length });
}

// ---- ASH EFFIGY: 'Drop a decoy that lures enemies, then explodes.'
{
  // Kukla oyuncunun BIR YANINA dusuyor; dusmanlari kuklanin OLDUGU tarafa koy ki
  // "oyuncuya dogru gitmek" ile "kuklaya dogru gitmek" ayirt edilebilsin.
  E.cheat.char('ember'); E.start(); E.cheat.gold(100000);
  E.cheat.buySkill('decoy');
  if (!kusanildi('decoy')) throw new Error('decoy kusanilamadi');
  E.cheat.loadout('decoy', 'flash');
  E.cheat.cds(); E.cheat.godhp(); E.cheat.tp(640, 360);
  E.step(1, 1 / 60);
  // Kukla oyuncunun SAGINA dusuyor (lastDir = +x, 60 px). Dusman oyuncunun TAM
  // USTUNDE: kukla yoksa duz asagi yurur (x sabit), kukla varsa saga kayar.
  // Olcum "kukla var mi" degil, "dusman GERCEKTEN kuklaya yoneldi mi".
  E.skill(0);
  check('Ash Effigy kukla birakiyor', E.state().decoys > 0, E.state().decoys);
  const kuklali = olumsuz([E.cheat.spawnAt(640, 150, 'chaser')])[0];
  E.step(45, 1 / 60);
  const kaymaVar = kuklali.x - 640;

  // referans: KUKLASIZ ayni sahne
  E.cheat.char('ember'); E.start(); E.cheat.cds(); E.cheat.godhp(); E.cheat.tp(640, 360);
  E.step(1, 1 / 60);
  const kuklasiz = olumsuz([E.cheat.spawnAt(640, 150, 'chaser')])[0];
  E.step(45, 1 / 60);
  const kaymaYok = kuklasiz.x - 640;

  check('Ash Effigy dusmani KENDINE cekiyor', kaymaVar > kaymaYok + 8,
    { kuklali: +kaymaVar.toFixed(1), kuklasiz: +kaymaYok.toFixed(1) });

  // patlama: 4 sn sonra kukla yok olur
  E.cheat.char('ember'); E.start(); E.cheat.cds(); E.cheat.godhp();
  E.cheat.loadout('decoy', 'flash'); E.skill(0);
  E.step(60 * 5, 1 / 60);
  check('Ash Effigy suresi dolunca yok oluyor', E.state().decoys === 0, E.state().decoys);
}

// ---- SOGUTMA: her yetenek kendi cd'sine gore kilitlenir
{
  sahne('shock', 'barrier', 0);
  E.skill(0);
  const cd = E.state().cds[0];
  check('Yetenek kullaninca sogutmaya giriyor', cd > 1, E.state().cds);
  const yer = konum();
  E.skill(0);   // sogutmadayken tekrar: hicbir sey olmamali
  check('Sogutmadayken ikinci kullanim yok sayiliyor', Math.abs(E.state().cds[0] - cd) < 0.01, E.state().cds);
  check('Sogutmadayken oyuncu yerinden oynamiyor', konum()[0] === yer[0], [yer, konum()]);
}

console.log('\n==== YETENEKLER: ' + pass + ' PASS, ' + fail + ' FAIL ====');
process.exit(fail ? 1 : 0);
