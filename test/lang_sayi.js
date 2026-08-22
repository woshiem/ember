// EMBER — CEVIRILERDE SAYI VE YER TUTUCU BUTUNLUGU
//
// Ingilizce '+15%' diyen bir kart Turkce'de '+51%' derse oyuncuya YALAN
// gosterilir: oyun calisir, hicbir test kirilmaz, sadece rakam yanlistir.
// '%s' yer tutucusu bir dilde kaybolursa evre geri sayiminda RAKAM HIC CIKMAZ.
//
// KURAL: Ingilizcedeki HER sayi ceviride de bulunmali. FAZLASI serbest —
// Japonca '1回のプレイで' (turda bir kez) dogal olarak bir 1 ekliyor,
// Fransizca 'one of 3 cards' -> '1 carte sur 3' diyor. Bunlar hata degil.
//
//   node test/lang_sayi.js
const fs = require('fs');
const path = require('path');

let pass = 0, fail = 0;
function check(ad, kosul, detay) {
  if (kosul) { pass++; console.log('PASS  ' + ad); }
  else { fail++; console.log('FAIL  ' + ad + (detay !== undefined ? '  -> ' + JSON.stringify(detay) : '')); }
}

const KOK = path.join(__dirname, '..');
global.window = {};
eval(fs.readFileSync(path.join(KOK, 'assets/lang.js'), 'utf8'));
const L = global.window.EMBER_L;
const DILLER = Object.keys(L);

// AYRAC NORMALLESTIRME. Diller sayiyi farkli yaziyor:
//   binlik : '10,000' (en) · '10 000' (fr/ru) · '10.000' (de/tr/es/pt)
//   ondalik: '2.5' (en) · '2,5' (de)
// Rakamlar ARASINDAKI her ayrac silinir; ayni sayi ayni tokene doner. Bu
// yapilmazsa her dil sahte uyusmazlik uretir (ilk olcumde 38 'hata'nin cogu
// tam olarak buydu).
const AYRAC = /(\d)[.,   ](\d)/g;
function sayilar(s) {
  let d = String(s);
  for (let i = 0; i < 4; i++) d = d.replace(AYRAC, '$1$2');
  return (d.match(/\d+/g) || []);
}

// ARAC DOGRULAMASI: normallestirme gercekten calisiyor mu? Calismazsa asagidaki
// denetimlerin hepsi anlamsiz olur.
check('ARAC: dil sozlukleri yuklendi', DILLER.length >= 9, DILLER);
check('ARAC: binlik ayraci normallestiriliyor (en/fr/de ayni token)',
  sayilar('10,000').join() === '10000' && sayilar('10 000').join() === '10000' &&
  sayilar('10.000').join() === '10000',
  { en: sayilar('10,000'), fr: sayilar('10 000'), de: sayilar('10.000') });
check('ARAC: ondalik ayraci normallestiriliyor (2.5 = 2,5)',
  sayilar('2.5s').join() === '25' && sayilar('2,5s').join() === '25',
  { en: sayilar('2.5s'), de: sayilar('2,5s') });
check('ARAC: normallestirme sayilari YOK ETMIYOR', sayilar('+15% and 3 cards').join() === '15,3',
  sayilar('+15% and 3 cards'));

const eksikSayi = [], eksikTutucu = [], bosCeviri = [];
let toplamAnahtar = 0, sayiliAnahtar = 0;
for (const dil of DILLER) {
  const tab = L[dil];
  for (const anahtar of Object.keys(tab)) {
    const ceviri = tab[anahtar];
    if (typeof ceviri !== 'string') continue;
    toplamAnahtar++;
    if (anahtar.indexOf('%s') >= 0 && ceviri.indexOf('%s') < 0)
      eksikTutucu.push({ dil, anahtar, ceviri });
    const a = sayilar(anahtar);
    if (a.length) {
      sayiliAnahtar++;
      const b = sayilar(ceviri);
      const eksik = a.filter(x => b.indexOf(x) < 0);
      if (eksik.length) eksikSayi.push({ dil, anahtar, ceviri, eksik });
    }
    if (!ceviri.trim()) bosCeviri.push({ dil, anahtar });
  }
}

check('ARAC: sayi iceren anahtarlar gercekten denetlendi', sayiliAnahtar > 200,
  { toplamAnahtar, sayiliAnahtar });
check('hicbir ceviride %s yer tutucusu kaybolmamis', eksikTutucu.length === 0, eksikTutucu.slice(0, 5));
check('cevirilerde Ingilizcedeki her sayi korunmus', eksikSayi.length === 0, eksikSayi.slice(0, 8));
check('bos ceviri yok', bosCeviri.length === 0, bosCeviri.slice(0, 5));

console.log('\n==== DIL SAYILARI: ' + pass + ' PASS, ' + fail + ' FAIL ====');
process.exit(fail ? 1 : 0);
