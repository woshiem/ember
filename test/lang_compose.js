// EMBER — BIRLESTIRILMIS METIN DENETIMI
//
// lang_source.js kaynaktaki dizeleri TEK TEK denetliyor. Ama oyunda gosterilen
// metin cogu zaman calisma aninda BIRLESTIRILIYOR:
//     showBanner('✦ ' + u.name + ' EVOLVED!')
// Parcalarin her biri tabloda olabilir; birlesmis hali OLMAYABILIR. tr() once
// tam anahtar arar, bulamazsa kelime-parcasi ikamesine duser — ve kart adi gibi
// yalnizca tabloda olan (kelime listesinde olmayan) parcalar INGILIZCE kalir.
// Sonuc: karti "Gunes Taci" diye alip pankartta "Sun Crown EVOLVED!" gormek.
//
// Bu dosya oyunun GERCEK tr()'sini yukler, gercek veriden gercek birlesimleri
// uretir ve ciktida INGILIZCE artigi kalmis mi diye bakar.
const fs = require('fs');
const path = require('path');

// ---- oyunu bassiz yukle (harness ile ayni saplamalar, sadeleştirilmis)
global.devicePixelRatio = 1; global.innerWidth = 1280; global.innerHeight = 720;
global.requestAnimationFrame = () => 0;
if (typeof performance === 'undefined') global.performance = { now: () => Date.now() };
const storage = {};
global.localStorage = { getItem: k => (k in storage ? storage[k] : null), setItem: (k, v) => { storage[k] = String(v); }, removeItem: k => { delete storage[k]; } };
function makeCtx(c) { return new Proxy({}, { get(t, p) { if (Object.prototype.hasOwnProperty.call(t, p)) return t[p]; if (p === 'measureText') return () => ({ width: 10 }); if (p === 'createRadialGradient' || p === 'createLinearGradient') return () => ({ addColorStop() {} }); if (p === 'canvas') return c; return () => {}; }, set(t, p, v) { t[p] = v; return true; } }); }
function makeCanvas() { const c = { width: 300, height: 150, style: {}, addEventListener() {}, toDataURL: () => 'data:,' }; c.getContext = () => makeCtx(c); return c; }
const gc = makeCanvas(); const wl = {};
global.addEventListener = (t, f) => { (wl[t] = wl[t] || []).push(f); };
global.removeEventListener = () => {};
global.Event = class { constructor(t) { this.type = t; } preventDefault() {} };
global.AudioContext = class { constructor() { this.state = 'suspended'; this.currentTime = 0; this.destination = {}; } resume() {} createOscillator() { return { type: '', frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {}, start() {}, stop() {}, set onended(f) {} }; } createGain() { return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} }; } createDynamicsCompressor() { return { threshold: { setValueAtTime() {} }, knee: { setValueAtTime() {} }, ratio: { setValueAtTime() {} }, attack: { setValueAtTime() {} }, release: { setValueAtTime() {} }, connect() {} }; } };
global.document = { getElementById: () => gc, createElement: () => makeCanvas(), fonts: { load() {}, check() { return true; }, ready: Promise.resolve(), forEach() {} }, styleSheets: [], addEventListener() {}, hidden: false };
global.Image = class { set src(v) {} };
global.window = globalThis;
const KOK = path.join(__dirname, '..');
eval(fs.readFileSync(path.join(KOK, 'assets', 'lang.js'), 'utf8'));
eval(fs.readFileSync(path.join(KOK, process.env.EMBER_SRC || 'main.js'), 'utf8'));
const E = global.__ember;

let pass = 0, fail = 0;
const bildir = (ad, ok, ek) => {
  ok ? pass++ : fail++;
  console.log((ok ? 'PASS' : 'FAIL') + '  ' + ad + (!ok && ek !== undefined ? '  << ' + JSON.stringify(ek, null, 1) : ''));
};

const diller = window.EMBER_LANGS.map(l => l.id).filter(d => window.EMBER_L[d]);
const KEEP = new Set((window.EMBER_KEEP_EN || []).map(x => x.toLowerCase()));

// ---- GERCEK VERIDEN GERCEK BIRLESIMLER ------------------------------------
// Her giris: { desc, yap(tr) -> gosterilen metin, ingilizce: [bu kelimeler ciktida KALMAMALI] }
// 'ingilizce' listesi ANAHTAR olarak verilir: dil basina o anahtarin cevirisi
// Ingilizceden farkliysa, Ingilizce hali ciktida gorunmemeli.
const AD = {
  evo: ['Sun Crown', 'Supernova', 'Spark Storm'],
  dusman: ['GOLEM', 'SWARMLING', 'DARTER', 'SPLITTER', 'BOMBER', 'SPITTER', 'CHARGER', 'HEALER', 'SUMMONER', 'JUGGERNAUT', 'WRAITH', 'REAPER'],
  boss: ['AMETHYST GOLEM', 'THE GREAT EYE', 'SHADE DEVOURER', 'CRYSTAL DRAGON', 'VOID MAELSTROM'],
  item: ['Flame Heart', 'Frost Charm', 'Blood Ring', 'Wind Chime', 'Stone Hide', 'Star Dust', 'Venom Fang', 'Lucky Shoe', 'Undying Coal', 'Quicksilver'],
  perk: ['Thick Shell', 'Sharp Ember', 'Light Feet', 'Quick Hands', 'Greedy Soul', 'Wise Ember', 'Ash Skin', 'Lucky Ember', 'Second Sight', 'Rise From Ash'],
  elit: ['Shielded', 'Nimble', 'Volatile'],
  kart: ['Ember Power', 'Quick Spark', 'Forked Flame', 'Flame Orbit', 'Nova Blast', 'Core Flame', 'Ash Armor', 'Rekindle', 'Core Spark', 'Vampire Ember', 'Fortune Ember', 'Curse', 'Wisdom', 'Greed'],
  ms: ['LEVEL 5 — Full heal + permanent 10% damage',
       'LEVEL 10 — Max health +30',
       'LEVEL 15 — Permanent 10% damage + wider magnet',
       'LEVEL 20 — Free Black Hole + full heal',
       'LEVEL 25 — Permanent 15% damage + crit +10%'],
  ach: ['First Spark', 'Centurion', 'Ashwalker', 'Extinction', 'Eternal Flame']
};

function birlesimler(tr) {
  const L = [];
  const ek = (desc, metin, anahtarlar) => L.push({ desc, metin, anahtarlar: anahtarlar || [] });

  // Kodun GERCEK birlesimi: ad ONCEDEN cevrilir, Ingilizce sonek cizim aninda
  // tr()'den gecer (boylece dil denetimi metni gormeye devam eder).
  for (const n of AD.evo) ek('evrim pankarti', '✦ ' + tr(n) + ' EVOLVED!', [n, ' EVOLVED!']);
  for (const n of AD.evo) ek('evrim telegrafi', '→ ' + tr(n) + ' UNLOCKS!', [n, ' UNLOCKS!']);
  for (const n of AD.boss) ek('boss uyarisi', '⚠  ' + n + ' INCOMING', [' INCOMING']);
  for (const n of AD.dusman) ek('yeni tehdit pankarti', 'NEW THREAT: ' + n, [n, 'NEW THREAT: ']);
  for (const n of AD.boss) ek('boss yenildi', '+90 gold — ' + tr(n) + ' defeated!', [n, ' defeated!']);
  for (const n of AD.item) {
    ek('item seviye', tr(n) + ' Lv 3!', [n]);
    ek('item kusanildi', tr(n) + ' equipped!', [n, ' equipped!']);
    ek('item maxta', tr(n) + ' already Lv5 — +20 gold', [n, ' already Lv5 — +20 gold']);
    ek('item kilitli', tr(n) + ' → +30 gold (loadout locked)', [n, ' → +30 gold (loadout locked)']);
  }
  ek('item takasi', tr(AD.item[0]) + ' ⇄ ' + tr(AD.item[1]), [AD.item[0], AD.item[1]]);
  for (const n of AD.perk) ek('kalici guc alindi', tr(n) + ' Lv 2!', [n]);
  for (const n of AD.elit) ek('elit duyurusu', 'ELITE: ' + tr(n), [n, 'ELITE: ']);
  for (const n of AD.ms) ek('kilometre tasi', '★ ' + tr(n), [n]);
  for (const n of AD.ach) ek('basarim', '🏆 ' + tr('Achievement') + ': ' + tr(n) + '  +900', [n]);
  for (const n of AD.kart) ek('surgun', tr('Banished for this run') + ': ' + tr(n) + '  (1)', [n]);
  ek('karakter acildi', tr('Brawler') + ' unlocked! (record level 15)', ['Brawler', ' unlocked! (record level ']);
  ek('karakter satin alindi', tr('Medic') + ' purchased!', ['Medic', ' purchased!']);
  ek('karakter kilitli', 'Locked — record level 15 or 1800 gold', ['Locked — record level ']);
  ek('gorunum alindi', tr('Comet') + ' purchased!', ['Comet']);
  ek('yetenek acildi', tr('Black Hole') + ' unlocked!', ['Black Hole']);
  ek('magaza alimi', tr('Instant Heal') + ' purchased!', ['Instant Heal']);
  ek('gunluk gorev', '✔ Daily quest! +150 gold', ['✔ Daily quest! +']);
  ek('altin yetmiyor', 'Not enough gold (520 needed)', ['Not enough gold (']);
  ek('bedava yenileme', 'Free reroll (2 left)', ['Free reroll (']);
  ek('yenileme ucreti', 'Reroll costs 25 gold', ['Reroll costs ']);
  ek('item atlandi', 'Item skipped — +25 gold  (skips left: 2)', ['Item skipped — +25 gold  (skips left: ']);
  ek('tehdit basamagi', '☠ THREAT ×7.6', ['THREAT ']);
  ek('kuresel sira', tr('Global rank: #') + '12', ['Global rank: #']);
  ek('arkadas kodu', 'Online! Your friend code: 5A9F2C', ['Online! Your friend code: ']);
  ek('profil arkadas kodu', tr('Your friend code: ') + '5A9F2C', ['Your friend code: ']);
  ek('yetenek sahiplik', tr('OWNED  ') + '3 / 7', ['OWNED  ']);
  ek('sunucu ipucu', tr('Leave empty to auto-detect: ') + 'https://x.dev', ['Leave empty to auto-detect: ']);
  ek('altin yagmuru', '+45 gold', ['+45 gold']);
  ek('sandik bos', '+25 gold', ['+25 gold']);
  // METIN KAYNAKTAN OKUNUR, kopyalanmaz. Bu satir once elle yazilmis bir
  // kopyaydi; oyun metni degisince (odul 10 seviyede bir toplanip +60%/+30
  // olunca) test hala ESKI anahtari ariyordu ve dort dilde "ceviri yok" diye
  // kirmizi yaniyordu — oysa ceviriler yerindeydi, testin kopyasi eskimisti.
  {
    const kaynak = fs.readFileSync(path.join(KOK, 'main.js'), 'utf8');
    const im = "showBanner('";
    const i0 = kaynak.indexOf(im + '\\u2605 ALL UPGRADES MAXED');
    if (i0 < 0) throw new Error('makste banner metni main.js icinde bulunamadi');
    const i1 = kaynak.indexOf("'", i0 + im.length);
    const metin = kaynak.slice(i0 + im.length, i1)
      .split('\\u2605').join('\u2605')
      .split('\\u2014').join('\u2014');
    ek('hepsi maxta', metin, ['ALL UPGRADES MAXED']);
  }
  return L;
}

// Ingilizce parca ciktida KELIME OLARAK duruyor mu?
// Duz indexOf yanlis alarm veriyordu: Ispanyolca 'Comet' -> 'Cometa', ceviri
// dogru ama Ingilizce hali onun ICINDE geciyor. Iki yanda da harf olmamali.
function icinde(metin, parca) {
  const harf = /[A-Za-z]/;
  let i = 0;
  while ((i = metin.indexOf(parca, i)) >= 0) {
    const onc = i > 0 ? metin[i - 1] : '';
    const son = metin[i + parca.length] || '';
    const solHarf = harf.test(parca[0]) && harf.test(onc);
    const sagHarf = harf.test(parca[parca.length - 1]) && harf.test(son);
    if (!solHarf && !sagHarf) return true;
    i += 1;
  }
  return false;
}

// Bir anahtarin Ingilizce hali ciktida gorunuyor mu? (dil o anahtari GERCEKTEN
// farkli ceviriyorsa denetlenir; 'Curse' bazi dillerde ayni yazilabilir.)
for (const d of diller) {
  E.lang(d);
  const tr = E.tr;
  const kotu = [];
  for (const g of birlesimler(tr)) {
    const cikti = tr(g.metin);
    for (const a of g.anahtarlar) {
      const ceviri = tr(a);
      if (ceviri === a) continue;                 // bu dil bu terimi ayni birakiyor (ozel isim vb.)
      if (KEEP.has(String(a).toLowerCase())) continue;
      if (icinde(cikti, a)) {
        kotu.push({ nerede: g.desc, giren: g.metin, cikan: cikti, kalan: a, olmasi: ceviri });
        break;
      }
    }
  }
  bildir(d + ': birlestirilmis metinlerde Ingilizce artigi yok', kotu.length === 0, kotu.slice(0, 6));
}

// ---- CJK / KIRIL dillerinde LATIN artigi
// Cince/Japonca/Korece/Rusca'da bir cumlenin ortasinda takili kalmis Latin kelime
// (ozel isim ve birim disinda) hemen goze batar.
const LATIN_MUAF = /^(EMBER|Lv|LV|XP|HP|FPS|Q|E|R|B|WASD|Tab|Esc|min|s|x|v)$/;
// Ozel isimler cok kelimeli olabilir ('AMETHYST GOLEM'); kelime kelime bakarken
// 'GOLEM' muaf sayilip 'AMETHYST' hatali raporlaniyordu.
const KEEP_KELIME = new Set();
for (const k of (window.EMBER_KEEP_EN || [])) for (const w of String(k).split(/[^A-Za-z]+/)) if (w) KEEP_KELIME.add(w.toLowerCase());
for (const d of ['zh', 'ja', 'ko', 'ru']) {
  if (!window.EMBER_L[d]) continue;
  E.lang(d);
  const tr = E.tr;
  const kotu = [];
  for (const g of birlesimler(tr)) {
    const cikti = tr(g.metin);
    // ALFANUMERIK KODLAR ('5A9F2C') harf iceriyor ama kelime degil — once onlari
    // ayikla, sonra kalan metinde 3+ harfli gercek kelimelere bak.
    // URL ve alfanumerik kodlar harf icerir ama kelime degildir.
    const temiz = String(cikti).replace(/https?:\/\/\S+/g, ' ')
      .replace(/\b(?=[^\s]*\d)[A-Za-z0-9#×]+\b/g, ' ');
    const kelimeler = temiz.match(/[A-Za-z][A-Za-z'’]{2,}/g) || [];
    const suphe = kelimeler.filter(w => !LATIN_MUAF.test(w) && !KEEP.has(w.toLowerCase()) && !KEEP_KELIME.has(w.toLowerCase()));
    if (suphe.length) kotu.push({ nerede: g.desc, cikan: cikti, latin: suphe.slice(0, 4) });
  }
  bildir(d + ': birlesimlerde beklenmedik Latin kelime yok', kotu.length === 0, kotu.slice(0, 6));
}

// ---- STATIK TARAMA: "onek anahtar + deger" birlesimleri
// Yukaridaki liste elle yazildi; yarin eklenen bir toast onu atlar. Bu bolum
// KAYNAGI tariyor: tabloda ANAHTAR olan bir dize koda '...' + seklinde
// birlestiriliyorsa ve tr() ile sarilmamissa, calisma aninda anahtar eslesmesi
// kacar. Gercekten kacip kacmadigini tr()'ye sorarak dogruluyoruz — kelime
// listesi bazi onekleri zaten kurtariyor, onlar hatali sayilmamali.
{
  const SRC = fs.readFileSync(path.join(KOK, process.env.EMBER_SRC || 'main.js'), 'utf8');
  const tumAnahtar = new Set();
  for (const d of diller) for (const k in window.EMBER_L[d]) tumAnahtar.add(k);

  const RE = /(^|[^\w)\]])(?:'((?:\\.|[^'\\])*)'|"((?:\\.|[^"\\])*)")\s*\+\s*(?![+'"])/g;
  const adaylar = new Map();                       // literal -> ilk gorulen konum
  let m;
  while ((m = RE.exec(SRC))) {
    let lit = m[2] !== undefined ? m[2] : m[3];
    try { lit = JSON.parse('"' + lit.replace(/"/g, '\\"').replace(/\\'/g, "'") + '"'); } catch (e) { continue; }
    if (!tumAnahtar.has(lit)) continue;
    // tr('...') + ... zaten dogru kullanim
    const onc = SRC.slice(Math.max(0, m.index - 4), m.index + m[1].length);
    if (/tr\($/.test(onc)) continue;
    if (!adaylar.has(lit)) adaylar.set(lit, SRC.slice(0, m.index).split('\n').length);
  }

  const kotu = [];
  for (const [lit, satir] of adaylar) {
    for (const d of diller) {
      E.lang(d);
      const hedef = E.tr(lit);
      if (hedef === lit) continue;                 // bu dilde zaten ayni
      if (icinde(E.tr(lit + '7'), lit)) { kotu.push({ satir, metin: lit, dil: d, olmasi: hedef }); break; }
    }
  }
  bildir('onek anahtarlar birlestirilmeden once cevriliyor (' + adaylar.size + ' aday)',
    kotu.length === 0, kotu.slice(0, 8));

  // ---- IKINCI STATIK TARAMA: veriden gelen ADLAR tr() ile sarilmis mi?
  // Evrim pankarti tam bunu kaciriyordu: showBanner('✦ ' + u.name + ' EVOLVED!').
  // Kart/item/boss adlari TABLODA var ama KELIME LISTESINDE yok; birlesince
  // tr() kelime yoluna dusuyor ve ad Ingilizce kaliyor.
  const CAGRI = ['toast(', 'showBanner(', 'askText(', 'fillText('];
  const sarilmamis = [];
  for (const ad of CAGRI) {
    let i = 0;
    while ((i = SRC.indexOf(ad, i)) >= 0) {
      let j = i + ad.length, derinlik = 1, tirnak = null, arg = '';
      while (j < SRC.length && derinlik > 0) {
        const c = SRC[j];
        if (tirnak) { if (c === '\\') { arg += c + SRC[j + 1]; j += 2; continue; } if (c === tirnak) tirnak = null; arg += c; }
        else if (c === "'" || c === '"' || c === '`') { tirnak = c; arg += c; }
        else { if (c === '(') derinlik++; else if (c === ')') { derinlik--; if (!derinlik) break; } arg += c; }
        j++;
      }
      const satir = SRC.slice(0, i).split('\n').length;
      i = j + 1;
      // '+ xxx.name' / '+ xxx.desc' / '+ xxx.txt' — tr(...) icinde degilse supheli
      const R2 = /\+\s*((?:[A-Za-z_$][\w$]*\.)+(?:name|desc|txt|title))/g;
      let mm;
      while ((mm = R2.exec(arg))) sarilmamis.push({ satir, ifade: mm[1] });
    }
  }
  bildir('bildirimlerde ad/aciklama alanlari tr() ile sarilmis', sarilmamis.length === 0, sarilmamis.slice(0, 8));

  // ---- UCUNCU STATIK TARAMA: OLCUM CEVIRIYLE YAPILIYOR MU?
  // fillText acilista tr() ile sarili: EKRANA CEVIRI cizilir. Kutu/serit/punto
  // hesabi Ingilizce metinle yapilirsa uzun dillerde yazi zeminin disina tasar.
  // Bu hata simdiye kadar ALTI ayri yerde cikti; artik kaynak taraniyor.
  const GUVENLI = /^(dene|line|line\.slice|shown|txt|bYazi|yazi|et|tr\()/;
  const olcum = [];
  {
    const R = /ctx\.measureText\(([^)]*(?:\([^)]*\)[^)]*)*)\)/g;
    let mm;
    while ((mm = R.exec(SRC))) {
      const arg = mm[1].trim();
      if (arg.indexOf('tr(') >= 0) continue;                 // dogru kullanim
      if (GUVENLI.test(arg)) continue;                       // kaydirici ic degiskeni / kullanici girdisi
      // HAM YOL: oyuncu adi gibi KULLANICI VERISI bilerek cevrilmeden ciziliyor
      // (bkz. ctx.hamMetin / hamYaz). Kural "cevir" degil "CIZDIGINI OLC" — ham
      // cizimin ham olcumu dogrudur. Yalnizca hamOlc yardimcisi muaf.
      const satirMetni = SRC.slice(SRC.lastIndexOf('\n', mm.index) + 1, SRC.indexOf('\n', mm.index));
      if (/hamOlc/.test(satirMetni)) continue;
      olcum.push({ satir: SRC.slice(0, mm.index).split('\n').length, arg: arg.slice(0, 50) });
    }
  }
  bildir('metin olcumleri ceviriyle yapiliyor', olcum.length === 0, olcum.slice(0, 8));

  // ---- DORDUNCU TARAMA: KULLANICI VERISI CEVRILMEMELI.
  // ctx.fillText acilista tr() ile sarili ve bu OYUNCUNUN KENDI YAZDIGI adi da
  // kapsiyordu: tr() kisa metinlerde kelime-parcasi ikamesi yaptigi icin
  // 'Gold Hunter' adli bir arkadas Turkce'de 'Altın Hunter' goruluyordu.
  // Ad/kod cizen her satir HAM yolu kullanmali.
  {
    const kotu = [];
    const R = /ctx\.fillText\(\s*(meta\.name|r\.name|r\.code|r\.n)\b/g;
    let mm;
    while ((mm = R.exec(SRC))) kotu.push({ satir: SRC.slice(0, mm.index).split('\n').length, alan: mm[1] });
    bildir('oyuncu/arkadas adlari cevrilmeden ciziliyor (hamYaz)', kotu.length === 0, kotu);
    bildir('ham cizim yolu tanimli', /ctx\.hamMetin\s*=/.test(SRC) && /const hamYaz\s*=/.test(SRC));
  }
}

console.log('');
console.log('==== BIRLESTIRILMIS METIN: ' + pass + ' PASS, ' + fail + ' FAIL ====');
if (fail) process.exitCode = 1;
