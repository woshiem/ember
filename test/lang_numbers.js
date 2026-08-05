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

// KURAL: İngilizce kaynaktaki her sayı çeviride de BULUNMALI.
// Fazladan sayı serbest — birçok dil "one run"u sayıyla yazıyor ("1回のプレイ",
// "1 de 3 cartas", "2倍"). Bu doğal ve doğru; kilitlenmesi gereken şey İngilizce'de
// GEÇEN bir değerin kaybolması ya da değişmesi ("+28%" → "+82%").
// BİNLİK AYIRICI YERELE GÖRE DEĞİŞİR ve bu bir hata değildir:
// EN "10,000" · TR/DE "10.000" · FR/RU "10 000" (ince/normal boşluk) · JA "10,000".
// Kıyastan önce rakam grupları arasındaki ayırıcı silinir, böylece karşılaştırma
// biçimi değil DEĞERİ görür. (İki geçiş: 100.000 gibi çift gruplar için.)
const AYIRICI = /(\d)[    ,.](\d{3})(?!\d)/g;
const norm = (s) => String(s).replace(AYIRICI, '$1$2').replace(AYIRICI, '$1$2');
const sayilar = (s) => (norm(s).match(/\d+(?:[.,]\d+)?/g) || []).map(x => x.replace(',', '.'));

let toplam = 0, sorun = 0;
for (const dil of Object.keys(L)) {
  for (const [en, cev] of Object.entries(L[dil])) {
    toplam++;
    const bekle = sayilar(en);
    if (!bekle.length) continue;
    const var_ = sayilar(cev);
    const kayip = [];
    const kalan = var_.slice();
    for (const n of bekle) {
      const i = kalan.indexOf(n);
      if (i < 0) kayip.push(n); else kalan.splice(i, 1);
    }
    if (kayip.length) {
      sorun++;
      console.log('FAIL  [' + dil + '] çeviride kayıp/değişmiş sayı: ' + kayip.join(', '));
      console.log('        EN: ' + en);
      console.log('        ' + dil.toUpperCase() + ': ' + cev);
    }
  }
}

console.log('\n==== SAYI DENETIMI: ' + (toplam - sorun) + ' PASS, ' + sorun + ' FAIL  (' + toplam + ' giris) ====');
process.exit(sorun ? 1 : 0);
