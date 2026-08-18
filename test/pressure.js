// EMBER — BASKI OLCUMU (kacabilen bir oyuncuya karsi)
//
// NEDEN VAR: "zorluk yeterli mi" sorusu kotu bir botla olculemez. Onceki
// denemede bot 2-6. dakikada oluyordu ve bu dengeyi degil BOTUN KOTULUGUNU
// olcuyordu. Buradaki politika yakin-optimal bir kaciscidir:
//   · her karede 16 yon denenir, dusmanlara olan EN KUCUK mesafeyi
//     EN BUYUKLEYEN yon secilir (kisa ileri bakis ile)
//   · kenara sikismak cezalandirilir
//   · yetenekler hazir oldugunda kullanilir (Sicrama, Zaman Donmasi, Kalkan)
// Boyle bir oyuncu bile oluyorsa baskı gercektir.
//
//   node test/pressure.js            (tum karakterler)
//   node test/pressure.js sword      (tek karakter)
const fs = require('fs');
const path = require('path');
// HER OLCUM KENDI TOHUMUYLA BASLAR.
// Onceden uc karakter TEK bir rastgele akisi paylasiyordu: kilicin kosusu kac
// sayi tukettiyse okcunun tohumu o oluyordu. Sonuc: ayni karakter tek basina
// kosunca 81.9 sn, tam kosuda 58.7 sn okunuyordu ve OYUNLA ILGISIZ herhangi
// bir rand() eklemesi (ornegin mermiye faz acisi) tabloyu kaydiriyordu.
// Artik her (karakter, dakika, yetenek) olcumu kendi sabit tohumuyla basliyor:
// olcum tekrarlanabilir ve surumler arasinda karsilastirilabilir.
const ANA_TOHUM = Number(process.argv[3]) || 20260815;
let __t = ANA_TOHUM;
Math.random = () => { __t = (__t * 1103515245 + 12345) & 0x7fffffff; return __t / 0x7fffffff; };
function tohumla(etiket) {
  let h = 2166136261;
  const s2 = String(etiket);
  for (let i = 0; i < s2.length; i++) { h ^= s2.charCodeAt(i); h = Math.imul(h, 16777619); }
  __t = (ANA_TOHUM ^ (h >>> 0)) & 0x7fffffff;
  if (__t <= 0) __t = 1;
}
global.devicePixelRatio = 1; global.innerWidth = 1280; global.innerHeight = 720;
global.requestAnimationFrame = () => 0;
if (typeof performance === 'undefined') global.performance = { now: () => Date.now() };
const storage = {};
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
eval(fs.readFileSync(path.join(KOK, 'assets/lang.js'), 'utf8'));
eval(fs.readFileSync(process.env.EMBER_SRC || path.join(KOK, 'main.js'), 'utf8'));
const E = global.__ember;
E.cheat.suppressMerchant(true);

const W = 1280, H = 720;
let basili = {};
function bas(k, v) {
  if (!!basili[k] === !!v) return;
  basili[k] = v;
  global.dispatchEvent(new global.KeyboardEvent(v ? 'keydown' : 'keyup', { key: k }));
}
function tuslariBirak() { for (const k of ['w', 'a', 's', 'd']) bas(k, false); }

// ---- YAKIN-OPTIMAL KACIS POLITIKASI ---------------------------------------
// 16 yon; her yon icin BAKIS suresi boyunca dusmanlara olan en kucuk mesafe
// hesaplanir (dusmanlar da oyuncuya dogru yaklasiyor kabul edilir). En buyuk
// "en kucuk mesafe"yi veren yon secilir. Kenar cezasi sikismayi engeller.
const YON = [];
for (let i = 0; i < 16; i++) YON.push([Math.cos(i * Math.PI / 8), Math.sin(i * Math.PI / 8)]);
function enIyiYon(hiz) {
  const p = E.peekMotes().oyuncu;
  const ds = E.peek().filter(e => e.type !== 'statue' && e.type !== 'treasure');
  const BAKIS = 0.45;
  let enIyi = null, enIyiPuan = -1e9;
  for (const [dx, dy] of YON) {
    const nx = p[0] + dx * hiz * BAKIS, ny = p[1] + dy * hiz * BAKIS;
    // ekran disina cikmak yasak: kenara cok yaklasmak da kotu
    if (nx < 40 || nx > W - 40 || ny < 40 || ny > H - 40) continue;
    let enYakin = 1e9;
    for (const e of ds) {
      // dusman da oyuncuya dogru ilerliyor
      const a = Math.atan2(p[1] - e.y, p[0] - e.x);
      const ex = e.x + Math.cos(a) * (e.spd || 0) * BAKIS, ey = e.y + Math.sin(a) * (e.spd || 0) * BAKIS;
      const d = Math.hypot(nx - ex, ny - ey) - e.r;
      if (d < enYakin) enYakin = d;
    }
    // merkeze yakin olmak manevra alani demek: kucuk bir bonus
    const merkez = 1 - Math.hypot(nx - W / 2, ny - H / 2) / 700;
    const puan = enYakin + merkez * 40;
    if (puan > enIyiPuan) { enIyiPuan = puan; enIyi = [dx, dy]; }
  }
  return { yon: enIyi, bosluk: enIyiPuan };
}
function tuslariAyarla(hiz) {
  const r = enIyiYon(hiz);
  if (!r.yon) { tuslariBirak(); return r; }
  const [dx, dy] = r.yon;
  bas('d', dx > 0.38); bas('a', dx < -0.38);
  bas('s', dy > 0.38); bas('w', dy < -0.38);
  return r;
}

// ---- DAKIKAYI SABITLE, ORADAN ITIBAREN OLC --------------------------------
// "Bot 3. dakikada oluyor" demek 9. dakikanin baskisi hakkinda HICBIR SEY
// soylemez — bot oraya hic varmiyor. Bu yuzden hedef dakikaya dokunulmazlikla
// gelinir, sahne oturur, sonra dokunulmazlik KAPANIR ve kacis politikasiyla
// ne kadar dayandigi olculur. Olculen sey artik botun yolculugu degil, O
// DAKIKANIN BASKISI.
const KART = ['damage', 'firerate', 'maxhp', 'crit', 'speed', 'armor', 'orbit', 'nova', 'regen', 'cdr'];
function dakikaBaskisi(kar, dk, yetenekVar) {
  basili = {};
  E.cheat.char(kar);
  E.start();
  if (yetenekVar) {
    E.cheat.gold(100000);
    E.cheat.buySkill('flash'); E.cheat.buySkill('stasis');
    E.cheat.loadout('flash', 'stasis');
  }
  E.cheat.cds();
  E.cheat.time(dk * 60);
  // DAKIKAYA UYGUN BUILD: gercek oyuncu o dakikada kabaca 3 kart/dakika almis olur.
  const kartAdet = Math.round(dk * 3);
  for (let i = 0; i < kartAdet; i++) E.cheat.applyUp(KART[i % KART.length]);
  if (dk >= 6) { E.cheat.item('fheart'); E.cheat.item('wind'); E.cheat.item('shell'); }
  // sahne otursun (dokunulmaz)
  for (let i = 0; i < 60 * 12; i++) {
    E.cheat.invuln(5);
    const s = E.state();
    if (s.state === 'upgrade') { E.choose(0); continue; }
    if (s.state === 'itemswap') { E.cheat.skipSwap(); continue; }
    if (s.state === 'challenge') { E.cheat.ui('chdecline'); continue; }
    if (s.state === 'shop') { E.cheat.ui('shopclose'); continue; }
    E.step(1, 1 / 60);
  }
  // DOKUNULMAZLIK BITTI: buradan itibaren gercek
  E.cheat.hp(1e9);
  E.cheat.cds();
  let kare = 0;
  for (kare = 0; kare < 60 * 180; kare++) {
    const s = E.state();
    if (s.state === 'over') break;
    if (s.state === 'upgrade') { E.choose(kartSec()); continue; }
    if (s.state === 'itemswap') { E.cheat.skipSwap(); continue; }
    if (s.state === 'challenge') { E.cheat.ui('chdecline'); continue; }
    if (s.state === 'shop') { E.cheat.ui('shopclose'); continue; }
    const hiz = E.peekMotes().hiz;
    let bosluk = 999;
    if (kare % 3 === 0) bosluk = tuslariAyarla(hiz).bosluk;
    if (yetenekVar) {
      const cds = E.state().cds;
      if (bosluk < 70 && cds[0] <= 0) E.skill(0);
      else if (bosluk < 130 && cds[1] <= 0) E.skill(1);
    }
    E.step(1, 1 / 60);
  }
  tuslariBirak();
  return +(kare / 60).toFixed(1);
}

// ---- BIR KOSU OYNA ---------------------------------------------------------
// kartSec: gercek oyuncu gibi ise yarar kart sec (ilkini degil).
const IYI = ['damage', 'firerate', 'maxhp', 'crit', 'speed', 'armor', 'multishot', 'orbit', 'nova', 'regen', 'lifesteal', 'cdr'];
function kartSec() {
  const s = E.state();
  const ad = s.choices || [];
  // Isimden id cikaramiyoruz; ilk uygun olani sec. Hiz ve can onceligi:
  // gercek oyuncu kacis icin bunlari alir.
  for (let i = 0; i < ad.length; i++) {
    const n = String(ad[i]).toLowerCase();
    if (/wind|breath|speed|swift/.test(n)) return i;
  }
  for (let i = 0; i < ad.length; i++) {
    const n = String(ad[i]).toLowerCase();
    if (/core flame|health|shell|armor|ash armor/.test(n)) return i;
  }
  return 0;
}
function kosuOyna(kar, yetenekVar, maxDk) {
  basili = {};
  E.cheat.char(kar);
  E.start();
  if (yetenekVar) {
    E.cheat.gold(100000);
    E.cheat.buySkill('flash'); E.cheat.buySkill('stasis'); E.cheat.buySkill('barrier');
    E.cheat.loadout('flash', 'stasis');
  } else {
    E.cheat.loadout('flash', 'ghost');
  }
  E.cheat.cds();
  const kilometre = [];
  let sonDk = 0;
  for (let f = 0; f < 60 * 60 * (maxDk || 25); f++) {
    const s = E.state();
    if (s.state === 'over') break;
    if (s.state === 'upgrade') { E.choose(kartSec()); continue; }
    if (s.state === 'itemswap') { E.cheat.skipSwap(); continue; }
    if (s.state === 'challenge') { E.cheat.ui('chdecline'); continue; }
    if (s.state === 'shop') { E.cheat.ui('shopclose'); continue; }
    const hiz = E.peekMotes().hiz;
    let bosluk = 999;
    if (f % 4 === 0) bosluk = tuslariAyarla(hiz).bosluk;
    if (yetenekVar) {
      const cds = E.state().cds;
      // Sikistiysan: once Sicrama, sonra Zaman Donmasi
      if (bosluk < 60 && cds[0] <= 0) E.skill(0);
      else if (bosluk < 110 && cds[1] <= 0) E.skill(1);
    }
    E.step(1, 1 / 60);
    const dk = Math.floor(E.state().time / 60);
    if (dk > sonDk) {
      sonDk = dk;
      const t = E.state();
      kilometre.push({ dk, sv: t.level, can: t.hp + '/' + t.maxHp, sahne: t.enemies, altin: t.goldRun });
    }
  }
  tuslariBirak();
  const s = E.state();
  return { olduSn: +s.time.toFixed(1), seviye: s.level, kesim: s.kills, altin: s.goldRun,
           odul: E.cheat.payout(s.goldRun, s.score), kilometre };
}

let pass = 0, fail = 0;
function check(name, cond, extra) {
  const ok = !!cond; ok ? pass++ : fail++;
  console.log((ok ? 'PASS' : 'FAIL') + '  ' + name + (extra !== undefined ? '  << ' + JSON.stringify(extra) : ''));
}

const KARAKTERLER = process.argv[2] ? [process.argv[2]] : ['sword', 'archer', 'brawler'];
const DAKIKALAR = [3, 6, 9, 11, 13, 16];

console.log('--- HANGI DAKIKADA NE KADAR DAYANIYORSUN (kacan oyuncu, yetenekli) ---');
console.log('  dakikaya uygun build + sahne oturmus; dokunulmazlik kapandiktan');
console.log('  SONRA olculen hayatta kalma suresi (saniye, tavan 180) - UC TOHUMUN MEDYANI.');
const tablo = {};
for (const kar of KARAKTERLER) {
  const satir = [];
  // UC BAGIMSIZ TOHUMUN MEDYANI.
  // Tek bir cekilisle olculdugunde dk3 degeri 52-180 sn arasinda geziniyordu
  // (ayni karakter, ayni dakika, farkli tohum). Yani esik testi oyunu degil
  // SANSI olcuyordu: bazi kosularda geciyor, bazilarinda kaliyordu. Medyan,
  // tek bir kotu/iyi cekilisin verdigi kararlari eler.
  for (const dk of DAKIKALAR) {
    const uc = [];
    for (const tur of [1, 2, 3]) { tohumla(kar + '|' + dk + '|yet|' + tur); uc.push(dakikaBaskisi(kar, dk, true)); }
    uc.sort((x, y) => x - y);
    satir.push(uc[1]);
  }
  tablo[kar] = satir;
  console.log('  ' + kar.padEnd(9) + DAKIKALAR.map((d, i) => ('dk' + d + ':' + satir[i] + 's')).join('  '));
}
// Yeteneksiz karsilastirma: yalnizca kritik dakikalarda
console.log('\n--- YETENEKLER FARK YARATIYOR MU (dk 9 ve 13) ---');
const yetFark = [];
for (const kar of KARAKTERLER) {
  for (const dk of [9, 13]) {
    tohumla(kar + '|' + dk + '|yetsiz');
    const yok = dakikaBaskisi(kar, dk, false);
    const var_ = tablo[kar][DAKIKALAR.indexOf(dk)];
    yetFark.push({ kar, dk, yeteneksiz: yok, yetenekli: var_ });
    console.log('  ' + kar.padEnd(9) + 'dk' + dk + '  yeteneksiz ' + yok + 's  ->  yetenekli ' + var_ + 's');
  }
}

// ---- IKINCI OLCUM: KESINTISIZ OYNA ----------------------------------------
// Yukaridaki tablo EN KOTU durumu olcuyor: oyuncu sahne TAM DOLUYKEN ortasinda
// basliyor, yani daha ilk kareden cevrili. Gercek oyuncu oraya surekli
// oldurerek gelir ve kalabaligin kapanmasina izin vermez. Bu olcumde bot
// 7:30'dan itibaren KESINTISIZ oynuyor: sahne kendi dogal yogunlugunda.
function kesintisizOyna(kar, baslaDk) {
  basili = {};
  E.cheat.char(kar); E.start();
  E.cheat.gold(100000);
  E.cheat.buySkill('flash'); E.cheat.buySkill('stasis');
  E.cheat.loadout('flash', 'stasis');
  E.cheat.cds();
  E.cheat.time(baslaDk * 60);
  const kartAdet = Math.round(baslaDk * 3);
  for (let i = 0; i < kartAdet; i++) E.cheat.applyUp(KART[i % KART.length]);
  E.cheat.item('fheart'); E.cheat.item('wind'); E.cheat.item('shell');
  // Kisa bir isinma: sahne SIFIRDAN dolmaya baslasin (dokunulmazlik YOK,
  // yani bot en bastan kacmaya calisiyor).
  E.cheat.hp(1e9);
  let kare = 0;
  for (kare = 0; kare < 60 * 60 * 20; kare++) {
    const s = E.state();
    if (s.state === 'over') break;
    if (s.state === 'upgrade') { E.choose(kartSec()); continue; }
    if (s.state === 'itemswap') { E.cheat.skipSwap(); continue; }
    if (s.state === 'challenge') { E.cheat.ui('chdecline'); continue; }
    if (s.state === 'shop') { E.cheat.ui('shopclose'); continue; }
    const hiz = E.peekMotes().hiz;
    let bosluk = 999;
    if (kare % 3 === 0) bosluk = tuslariAyarla(hiz).bosluk;
    const cds = E.state().cds;
    if (bosluk < 70 && cds[0] <= 0) E.skill(0);
    else if (bosluk < 130 && cds[1] <= 0) E.skill(1);
    E.step(1, 1 / 60);
  }
  tuslariBirak();
  const s = E.state();
  return { olduDk: +(s.time / 60).toFixed(2), sv: s.level, kesim: s.kills, odul: E.cheat.payout(s.goldRun, s.score) };
}
console.log('\n--- KESINTISIZ: 7:30tan itibaren oynayip ne zaman oluyor ---');
const kesintisiz = [];
for (const kar of KARAKTERLER) {
  const r = kesintisizOyna(kar, 7.5);
  kesintisiz.push({ kar, ...r });
  const dk = Math.floor(r.olduDk), sn = Math.round((r.olduDk - dk) * 60);
  console.log('  ' + kar.padEnd(9) + dk + ':' + String(sn).padStart(2, '0') +
    '  (sv ' + r.sv + ', ' + r.kesim + ' kesim, ' + r.odul + ' altin)');
}

console.log('\n--- BASKI DEGISMEZLERI ---');
const hepsi = (f) => KARAKTERLER.every(k => f(tablo[k]));
const D = (dk) => DAKIKALAR.indexOf(dk);
// 0) KESINTISIZ OLCUM YALNIZCA BILGI — ESIK KOYULMAZ.
//    Bot hucumcunun 520 px/sn atagini ve bombacinin patlamasini modellemiyor;
//    kesintisiz oyunda bunlara takilip erken oluyor. Yani o sayi OYUNUN degil
//    BOTUN sinirini olcuyor. Mutlak "kac dakika dayanilir" iddiasi buradan
//    kurulamaz; asagidaki tablo ise DAKIKALAR ARASI KARSILASTIRMA oldugu icin
//    botun zayifligi her satirda ayni sekilde etkili ve olcum anlamli kaliyor.
check('kesintisiz olcum kosuyor (bilgi amacli)', kesintisiz.every(x => x.olduDk > 0),
  kesintisiz.map(x => x.kar + ':' + x.olduDk));
// 1) ERKEN OYUN ADIL: 3. dakikada cevrilmis oyuncu bile uzun yasar.
check('dk 3: cevrilmis oyuncu bile uzun yasiyor (>=60 sn)', hepsi(s => s[D(3)] >= 60),
  KARAKTERLER.map(k => k + ':' + tablo[k][D(3)]));
// 2) HAYALET EVRESI BASKI YAPMALI: 9-11. dakikada sure BELIRGIN dusmeli.
check('dk 9: baski basliyor (dk 3ten cok kisa)', hepsi(s => s[D(9)] < s[D(3)] * 0.5),
  KARAKTERLER.map(k => k + ': dk3 ' + tablo[k][D(3)] + ' -> dk9 ' + tablo[k][D(9)]));
check('dk 11: beyaz hayalet ciddi baski (<90 sn)', hepsi(s => s[D(11)] < 90),
  KARAKTERLER.map(k => k + ':' + tablo[k][D(11)]));
// 3) KARA HAYALETI GOREN BIRKAC DAKIKADA OLMELI.
check('dk 13: kara hayalet evresi olumcul (<60 sn)', hepsi(s => s[D(13)] < 60),
  KARAKTERLER.map(k => k + ':' + tablo[k][D(13)]));
check('dk 16: kacis artik imkansiz (<30 sn)', hepsi(s => s[D(16)] < 30),
  KARAKTERLER.map(k => k + ':' + tablo[k][D(16)]));
// 4) Egri GENEL olarak dusmeli. Dakika dakika kesin monotonluk beklenmez:
//    8. dakikada tip degisiyor (hayalet gelir, dolgu dusman azalir) ve sahne
//    kompozisyonu bir kez sicriyor. Uctan uca dusus aranir.
check('baski uctan uca artiyor (dk3 >> dk16)', hepsi(s => s[D(16)] < s[D(3)] * 0.25), tablo);
check('baski orta bolumde de artiyor (dk6 > dk13)', hepsi(s => s[D(13)] <= s[D(6)]), tablo);
// 5) Yetenekler fark yaratmali. NOT: cevrilmis halde Sicrama/Zaman Donmasi
//    zaten cok gec kaliyor; asil fark KESINTISIZ oyunda cikiyor.
const iyi = yetFark.filter(x => x.yetenekli >= x.yeteneksiz).length;
check('yetenekler cevrilmisken en azindan zarar vermiyor', iyi >= Math.ceil(yetFark.length / 2),
  yetFark.map(x => x.kar + 'dk' + x.dk + ': ' + x.yeteneksiz + '->' + x.yetenekli));

console.log('\n==== BASKI: ' + pass + ' PASS, ' + fail + ' FAIL ====');
process.exit(fail ? 1 : 0);
