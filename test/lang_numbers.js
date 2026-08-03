// ÇEVİRİ SAYI DENETİMİ
//
// Dil denetimi (lang_audit.js) bir metnin çevrilip çevrilmediğine bakar; bu ise
// çevirinin DOĞRU olup olmadığının otomatik kontrol edilebilen kısmına bakar:
// İngilizce metindeki sayılar çeviride de aynı olmalı.
//
// "Projectile damage +28%" → "+82% hasar" gibi bir kayma oyuncuyu yanıltır,
// gözle yakalanması zordur ve 1300+ girişte er geç olur.
//
//   node test/lang_numbers.js
'use strict';
const fs = require('fs');
const path = require('path');

const kod = fs.readFileSync(path.join(__dirname, '..', 'assets', 'lang.js'), 'utf8');
const window = {};
eval(kod);
const L = window.EMBER_L;

// Doğal dil farkı olan, bilerek kabul edilen durumlar.
// ("one of 3 cards" → "1 de 3 cartas": İspanyolca/Almanca sayıyla yazıyor.)
const IZINLI = [
  'Enemies drop green embers. Collect them, level up, then pick one of 3 cards. Press R to reroll (costs gold).'
];

const sayilar = (s) => (String(s).match(/\d+(?:[.,]\d+)?/g) || [])
  .map(x => x.replace(',', '.')).sort().join(' ');

let toplam = 0, sorun = 0;
for (const dil of Object.keys(L)) {
  for (const [en, cev] of Object.entries(L[dil])) {
    toplam++;
    if (IZINLI.includes(en)) continue;
    const a = sayilar(en), b = sayilar(cev);
    if (a !== b) {
      sorun++;
      console.log('FAIL  [' + dil + '] sayılar tutmuyor');
      console.log('        EN: ' + en);
      console.log('        ' + dil.toUpperCase() + ': ' + cev);
      console.log('        (' + (a || '-') + ')  vs  (' + (b || '-') + ')');
    }
  }
}

console.log('\n==== SAYI DENETIMI: ' + (toplam - sorun) + ' PASS, ' + sorun + ' FAIL  (' + toplam + ' giris) ====');
process.exit(sorun ? 1 : 0);
