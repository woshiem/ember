// MUTASYON KANITI: istekler.js gercekten kirmiziya donuyor mu?
//   node _mut_istekler.js
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const KOK = path.join(__dirname, '..');
const ASIL = fs.readFileSync(path.join(KOK, 'main.js'), 'utf8');
const HEDEF = path.join(KOK, 'main_mut.js');
const CR = ASIL.indexOf('\r\n') >= 0 ? '\r\n' : '\n';

const MUT = [
  ['altin egrisi eskiye donmus',
    'Math.pow(Math.max(0, gr), 0.78) * 2.5 + Math.pow(Math.max(0, sc), 0.40) * 2.0',
    'Math.pow(Math.max(0, gr), 0.80) * 3 + Math.pow(Math.max(0, sc), 0.42) * 2.5',
    'altin odulu 0.78'],
  ['ilk magaza yine 55. saniyede',
    'merchantT = 180; shopItems = [];',
    'merchantT = 55; shopItems = [];',
    'ilk magaza 3. dakikada'],
  ['magaza sayaci yine boss varken duruyor',
    "    if (merchants.length === 0 && state === 'play') merchantT -= dt;",
    "    if (!anyBoss() && bossWarnT <= 0 && merchants.length === 0 && state === 'play') merchantT -= dt;",
    'ilk magaza 3. dakikada'],
  ['magaza suresi yine 75 sn',
    'ph: 0, ttl: 30 };',
    'ph: 0, ttl: 75 };',
    'magaza suresi 30 sn'],
  ['magaza araligi 120 -> 60 sn',
    'if (mc.ttl <= 0) { merchants.splice(i, 1); merchantT = 120; continue; }',
    'if (mc.ttl <= 0) { merchants.splice(i, 1); merchantT = 60; continue; }',
    'magaza araligi en az 120'],
  // NOT: bu mutasyon iki kez yanlis yazildi. Ilkinde edgePos() hesaplanip
  // KULLANILMIYORDU (goblin yine ekran icinde doguyordu), ikincisinde ise
  // 'const kx' iki kez tanimlanip SOZDIZIMI HATASI uretiyordu: test hic
  // kosmuyor, dolayisiyla hicbir FAIL satiri basilmiyordu. Ucuncusu tek
  // satirlik ve gecerli: dogum noktasi yine ekranin DISINDA.
  ['hazine yine ekran DISINDA doguyor',
    "        let p = { x: rand(kx, W - kx), y: rand(kyU, H - kyA) };",
    "        let p = edgePos();",
    'yapisik dogmuyor'],
  ['hazine kacisi yine ekran kenarina kadar',
    "            const payX = Math.max(e.r + 24, W * 0.16);",
    "            const payX = e.r + 24;",
    'ORTASINDA kaliyor'],
  ['evre geri sayimi kaldirilmis',
    "      geriSayimDuyur(CONTENT_END, 'w', 'WRAITHS AWAKEN IN %s MIN');",
    "      void 0;",
    'geri sayimi 10 dilde'],
  // NOT: bu sinir IKI kapiyla korunuyor (kalan > 245 ve dk > 4). Ilk iki
  // denemede yalnizca biri kaldirildi; digeri hala tuttugu icin mutasyon
  // ETKISIZ kaldi ve kacirilmasi dogruydu. Ucu birden kaldiriliyor.
  // Bu mutasyonun izi '4. dakikadan once yok' DEGIL, SIRA bozulmasi: 4 dakika
  // kurali kalkinca sayilar 7-6-5 diye basliyor ve dizi '4321' olmuyor.
  ['geri sayim cok erken basliyor (4 dakika kurali yok)',
    '    if (kalan <= 0 || kalan > 245) return;\r\n    const dk = Math.ceil(kalan / 60);\r\n    if (dk < 1 || dk > 4) return;',
    '    if (kalan <= 0) return;\r\n    const dk = Math.ceil(kalan / 60);\r\n    if (dk < 1) return;',
    '4-3-2-1 sirasiyla cikiyor'],
  ['makste odulu yine HER seviyede',
    '      if (maksSv % 10 === 0) {',
    '      if (maksSv % 1 === 0) {',
    'makste odulu 10 seviyede bir'],
  // Sarsintinin KARAKTERI: puruzsuz salinim yerine her karede bagimsiz
  // rastgele kaydirma = beyaz gurultu. Siddet ayni kalir, TITREME geri gelir.
  ['sarsinti yine beyaz gurultu (kareler arasi baginti sifir)',
    "    const sx = shake * Math.cos(shakeT * 34 + shakeFaz);",
    "    const sx = rand(-shake, shake);",
    'sarsinti PURUZSUZ'],
  ['sarsinti yine tam siddette',
    'shake = Math.min(shake + n * 0.5, 3.5);',
    'shake = Math.min(shake + n, 7);',
    'sarsinti siddeti yariya'],
  ['agir cekim yine %15 hizda',
    'if (hitStop > 0) { hitStop -= dt; dt *= 0.40; }',
    'if (hitStop > 0) { hitStop -= dt; dt *= 0.15; }',
    'agir cekim %15 degil']
];

let iyi = 0, kotu = 0;
for (const [ad, bul, koy, beklenen] of MUT) {
  if (ASIL.indexOf(bul) < 0) { console.log('ATLANDI (capa yok): ' + ad); kotu++; continue; }
  fs.writeFileSync(HEDEF, ASIL.replace(bul, koy), 'utf8');
  let cikti = '';
  try {
    cikti = execFileSync(process.execPath, [path.join(__dirname, 'istekler.js')],
      { cwd: __dirname, encoding: 'utf8', env: Object.assign({}, process.env, { EMBER_SRC: 'main_mut.js' }) });
  } catch (e) { cikti = (e.stdout || '') + (e.stderr || ''); }
  const kirmizi = cikti.split('\n').filter(l => l.indexOf('FAIL  ') === 0);
  const yakalandi = kirmizi.some(l => l.indexOf(beklenen) >= 0);
  console.log((yakalandi ? 'YAKALANDI  ' : 'KACIRILDI  ') + ad + '   (' + kirmizi.length + ' kirmizi)');
  if (!yakalandi) console.log('   kirmizi olanlar: ' + JSON.stringify(kirmizi.slice(0, 4).map(l => l.slice(6, 70))));
  yakalandi ? iyi++ : kotu++;
}
try { fs.unlinkSync(HEDEF); } catch (e) {}
console.log('\n==== MUTASYON: ' + iyi + ' yakalandi, ' + kotu + ' kacirildi ====');
process.exit(kotu ? 1 : 0);
