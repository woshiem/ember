// MUTASYON KANITI: lang_sayi.js gercekten kirmiziya donuyor mu?
//   node _mut_langsayi.js
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const KOK = path.join(__dirname, '..');
const P = path.join(KOK, 'assets/lang.js');
const ASIL = fs.readFileSync(P, 'utf8');

const MUT = [
  ['bir ceviride SAYI degistirilmis (-8% -> -3%)',
    '"Damage taken -8%.": "받는 피해 -8%."', '"Damage taken -8%.": "받는 피해 -3%."',
    'Ingilizcedeki her sayi korunmus'],
  ['bir ceviride %s yer tutucusu kaybolmus',
    '"WRAITHS AWAKEN IN %s MIN": "WRAITH\'LERİN UYANMASINA %s DK"',
    '"WRAITHS AWAKEN IN %s MIN": "WRAITH\'LERİN UYANMASINA DK"',
    '%s yer tutucusu kaybolmamis'],
  ['bir ceviri bosaltilmis',
    '"WRAITHS AWAKEN IN %s MIN": "WRAITHS ERWACHEN IN %s MIN"',
    '"WRAITHS AWAKEN IN %s MIN": ""',
    'bos ceviri yok']
];

let iyi = 0, kotu = 0;
for (const [ad, bul, koy, beklenen] of MUT) {
  if (ASIL.indexOf(bul) < 0) { console.log('ATLANDI (capa yok): ' + ad); kotu++; continue; }
  fs.writeFileSync(P, ASIL.replace(bul, koy), 'utf8');
  let cikti = '';
  try {
    cikti = execFileSync(process.execPath, [path.join(__dirname, 'lang_sayi.js')], { cwd: __dirname, encoding: 'utf8' });
  } catch (e) { cikti = (e.stdout || '') + (e.stderr || ''); }
  fs.writeFileSync(P, ASIL, 'utf8');            // HER TURDA geri al
  const kirmizi = cikti.split('\n').filter(l => l.indexOf('FAIL  ') === 0);
  const yakalandi = kirmizi.some(l => l.indexOf(beklenen) >= 0);
  console.log((yakalandi ? 'YAKALANDI  ' : 'KACIRILDI  ') + ad + '   (' + kirmizi.length + ' kirmizi)');
  if (!yakalandi) console.log('   kirmizi olanlar: ' + JSON.stringify(kirmizi.slice(0, 4).map(l => l.slice(6, 70))));
  yakalandi ? iyi++ : kotu++;
}
// GUVENLIK: dosya her kosuda geri yaziliyor ama son bir kez daha dogrula.
fs.writeFileSync(P, ASIL, 'utf8');
console.log('\n==== MUTASYON: ' + iyi + ' yakalandi, ' + kotu + ' kacirildi ====');
process.exit(kotu ? 1 : 0);
