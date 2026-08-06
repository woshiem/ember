// EMBER — GORSEL VARLIK DENETIMI
//
// Kartlarin, magaza urunlerinin, itemlerin, kalici guclerin ve yeteneklerin
// ikonu `drawSpriteIcon(ad)` ile ciziliyor: assets/img/<ad>.png yoksa SESSIZCE
// renkli bir parilti/daire kaliyor. Hata konsola dusmez, test patlamaz —
// yalnizca oyuncu bos bir kart gorur. ('Kul Zirhi' aylarca boyle kaldi.)
//
// Bu dosya kaynaktaki her ikon adini gercek dosyalarla karsilastirir.
//   node test/assets.js
const fs = require('fs');
const path = require('path');
const KOK = path.join(__dirname, '..');
const SRC = fs.readFileSync(path.join(KOK, process.env.EMBER_SRC || 'main.js'), 'utf8');
const IMGDIR = path.join(KOK, 'assets', 'img');

let pass = 0, fail = 0;
const bildir = (ad, ok, ek) => {
  ok ? pass++ : fail++;
  console.log((ok ? 'PASS' : 'FAIL') + '  ' + ad + (!ok && ek !== undefined ? '  << ' + JSON.stringify(ek) : ''));
};

// ---- diskteki dosyalar (uzantisiz)
const dosya = new Set();
for (const f of fs.readdirSync(IMGDIR)) {
  const u = path.extname(f).toLowerCase();
  if (['.png', '.jpg', '.jpeg', '.svg', '.webp'].indexOf(u) < 0) continue;
  dosya.add(path.basename(f, path.extname(f)).replace(/_[1-8]$/, ''));   // cok kareli: ad_1.png
}
bildir('assets/img dolu', dosya.size > 40, dosya.size);

// ---- onyukleme listesi (loadImg cagrilan adlar)
const preBlok = /\[\s*\n\s*'ember', 'archer'[\s\S]*?\]\.forEach\(n => loadImg\(n\)\)/.exec(SRC);
bildir('onyukleme listesi bulundu', !!preBlok);
const onyuk = new Set((preBlok ? preBlok[0].match(/'[a-z_0-9]+'/g) || [] : []).map(x => x.slice(1, -1)));
{
  const yok = [...onyuk].filter(n => !dosya.has(n));
  bildir('onyuklenen her gorsel diskte var (' + onyuk.size + ')', yok.length === 0, yok);
}

// ---- ikon eslemeleri
function harita(ad) {
  const m = new RegExp('const ' + ad + ' = \\{[\\s\\S]*?\\n  \\};').exec(SRC);
  if (!m) return null;
  const out = {};
  for (const g of m[0].matchAll(/([A-Za-z_][\w]*)\s*:\s*'([a-z_0-9]+)'/g)) out[g[1]] = g[2];
  return out;
}
const SHOP_ICON = harita('SHOP_ICON'), ICON_ALIAS = harita('ICON_ALIAS'), PERK_ICON = harita('PERK_ICON');
bildir('ikon eslemeleri okundu', !!SHOP_ICON && !!ICON_ALIAS && !!PERK_ICON,
  { shop: SHOP_ICON && Object.keys(SHOP_ICON).length, alias: ICON_ALIAS && Object.keys(ICON_ALIAS).length, perk: PERK_ICON && Object.keys(PERK_ICON).length });

// ---- id listeleri
function idler(dizi) {
  const m = new RegExp('const ' + dizi + ' = \\[[\\s\\S]*?\\n  \\];').exec(SRC);
  if (!m) return [];
  return [...m[0].matchAll(/\{\s*id:\s*'([a-z_0-9]+)'/g)].map(g => g[1]);
}
const UPGRADES = idler('UPGRADES'), CHAR_UPGRADES = idler('CHAR_UPGRADES'), EVOS = idler('EVOS'), SHOP_POOL = idler('SHOP_POOL');
const ITEM_DEFS = [...(/const ITEM_DEFS = \{[\s\S]*?\n  \};/.exec(SRC) || [''])[0].matchAll(/^\s{4}(\w+):\s*\{/gm)].map(g => g[1]);
const SKILL_DEFS = [...(/const SKILL_DEFS = \{[\s\S]*?\n  \};/.exec(SRC) || [''])[0].matchAll(/^\s{4}(\w+):\s*\{/gm)].map(g => g[1]);
bildir('kart/item/yetenek listeleri okundu',
  UPGRADES.length >= 15 && CHAR_UPGRADES.length >= 12 && EVOS.length === 3 &&
  SHOP_POOL.length >= 8 && ITEM_DEFS.length === 10 && SKILL_DEFS.length === 7,
  { UPGRADES: UPGRADES.length, CHAR_UPGRADES: CHAR_UPGRADES.length, EVOS: EVOS.length,
    SHOP_POOL: SHOP_POOL.length, ITEM_DEFS: ITEM_DEFS.length, SKILL_DEFS: SKILL_DEFS.length });

// ---- her ikon coz
// drawUpgrade:   u.item || ICON_ALIAS[u.id] || u.id
// drawShop:      SHOP_ICON[it.id] || it.id
// drawPerks:     PERK_ICON[pk.id] || pk.id
// drawBuild:     k.u.item || ICON_ALIAS[k.u.id] || k.u.id
// item/yetenek:  dogrudan id
const eksik = [];
const bak = (nerede, id, ad) => { if (!dosya.has(ad)) eksik.push({ nerede, id, ikon: ad }); };
for (const id of UPGRADES) bak('kart', id, ICON_ALIAS[id] || id);
for (const id of CHAR_UPGRADES) bak('sinif karti', id, ICON_ALIAS[id] || id);
for (const id of EVOS) bak('evrim', id, ICON_ALIAS[id] || id);
for (const id of SHOP_POOL) bak('magaza', id, SHOP_ICON[id] || id);
for (const id of ITEM_DEFS) bak('item', id, id);
for (const id of SKILL_DEFS) bak('yetenek', id, id);
bildir('her kart/magaza/item/yetenek ikonu diskte var', eksik.length === 0, eksik);

// Kalici gucler: PERK_ICON eslemesi ZORUNLU (id'lerin kendi dosyasi yok)
{
  const perkId = [...(/const PERKS = \[[\s\S]*?\n  \];/.exec(SRC) || [''])[0].matchAll(/\{\s*id:\s*'(p_\w+)'/g)].map(g => g[1]);
  bildir('kalici guc listesi okundu', perkId.length === 10, perkId.length);
  const kotu = perkId.filter(id => !PERK_ICON[id] || !dosya.has(PERK_ICON[id]));
  bildir('her kalici gucun ikonu diskte var', kotu.length === 0, kotu);
}

// ---- ikonu cozulen her ad ONYUKLENMELI (yoksa ilk gosterimde bir kare gec gelir
// ya da hic gelmez: loadImg yalnizca listedekiler icin cagriliyor)
{
  const gerek = new Set();
  for (const id of UPGRADES) gerek.add(ICON_ALIAS[id] || id);
  for (const id of CHAR_UPGRADES) gerek.add(ICON_ALIAS[id] || id);
  for (const id of EVOS) gerek.add(ICON_ALIAS[id] || id);
  for (const id of SHOP_POOL) gerek.add(SHOP_ICON[id] || id);
  for (const id of ITEM_DEFS) gerek.add(id);
  for (const id of SKILL_DEFS) gerek.add(id);
  for (const k in PERK_ICON) gerek.add(PERK_ICON[k]);
  const yok = [...gerek].filter(n => !onyuk.has(n));
  bildir('kullanilan her ikon onyukleme listesinde (' + gerek.size + ')', yok.length === 0, yok);
}

console.log('');
console.log('==== GORSEL VARLIK: ' + pass + ' PASS, ' + fail + ' FAIL ====');
if (fail) process.exitCode = 1;
