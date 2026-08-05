// EMBER — DİL TUTARLILIĞI (alfabe/yazı sistemi denetimi)
//
// Alex'in şikâyeti: "bir dili seçince başka yerde başka dilden kelimeler zırt
// pırt çıkmasın". lang_audit.js bunun BİR yönünü tutuyor (çevrilmeden kalan
// İngilizce). Bu dosya öteki yönü tutuyor: bir dilin tablosuna BAŞKA bir dilin
// metninin karışması. Kore tablosuna Rusça kelime sızması tam olarak böyle bir
// hataydı ve gözle yakalanmıştı — bir daha gözle aramayalım.
//
// Yöntem: her dilin İZİNLİ yazı sistemi tanımlı. Değerlerde izinsiz bir karakter
// bloğu görürsek o metin başka bir dilden gelmiştir.
// Ek olarak Türkçeye özgü harfler (ğ ı ş) diğer Latin dillerinde aranıyor —
// ö/ü/ç Almanca ve Fransızcada da var, onlar ayırt edici değil.
const fs = require('fs');
window = globalThis;
eval(fs.readFileSync(__dirname + '/../assets/lang.js', 'utf8'));

const BLOK = {
  kiril:   /[Ѐ-ӿ]/,
  han:     /[㐀-䶿一-鿿]/,
  kana:    /[぀-ヿ]/,
  hangul:  /[가-힯ᄀ-ᇿ㄰-㆏]/
};
// Her dilde HANGİ bloklar serbest
const IZIN = {
  en: [], tr: [], es: [], de: [], pt: [], fr: [],
  ru: ['kiril'],
  zh: ['han'],
  ja: ['han', 'kana'],
  ko: ['hangul', 'han']          // Korecede nadiren hanja geçebilir
};
// Türkçeye özgü harfler — başka Latin dilinde görünürse sızıntıdır
const TR_HARF = /[ğĞışŞİ]/;

let pass = 0, fail = 0;
const bildir = (ad, ok, ek) => {
  ok ? pass++ : fail++;
  console.log((ok ? 'PASS' : 'FAIL') + '  ' + ad + (!ok && ek !== undefined ? '  << ' + JSON.stringify(ek) : ''));
};

const diller = window.EMBER_LANGS.map(l => l.id);
bildir('her dilin izin tanimi var', diller.every(d => IZIN[d]), diller.filter(d => !IZIN[d]));

for (const d of diller) {
  const tablo = window.EMBER_L[d] || {};
  const kelime = window.EMBER_WORDS[d] || [];
  const izin = IZIN[d] || [];
  const yabanci = [];
  const trSizinti = [];

  const bak = (nereden, metin) => {
    if (typeof metin !== 'string') return;
    for (const blok in BLOK) {
      if (izin.indexOf(blok) >= 0) continue;
      if (BLOK[blok].test(metin)) yabanci.push({ nereden, blok, metin: metin.slice(0, 48) });
    }
    if (d !== 'tr' && TR_HARF.test(metin)) trSizinti.push({ nereden, metin: metin.slice(0, 48) });
  };

  for (const k in tablo) bak('tablo:' + k.slice(0, 26), tablo[k]);
  for (const w of kelime) bak('kelime:' + String(w[0]).slice(0, 20), w[1]);

  bildir(d + ': yabanci yazi sistemi yok', yabanci.length === 0, yabanci.slice(0, 4));
  bildir(d + ': Turkceye ozgu harf sizmamis', trSizinti.length === 0, trSizinti.slice(0, 4));
}

// Ters yön: CJK/Kiril dillerinin tablosu tamamen Latin kalmışsa çeviri
// yapılmamış (kopyala-yapıştır İngilizce) demektir.
for (const d of ['ru', 'zh', 'ja', 'ko']) {
  const tablo = window.EMBER_L[d] || {};
  const degerler = Object.keys(tablo).map(k => tablo[k]).filter(v => typeof v === 'string' && /[A-Za-z]{3}/.test(v));
  const kendiYazisi = IZIN[d][0];
  const latinKalan = degerler.filter(v => !BLOK[kendiYazisi].test(v) && !(IZIN[d][1] && BLOK[IZIN[d][1]].test(v)));
  // Marka/özel isimler (EMBER, Ember, boss adları) doğal olarak Latin kalır.
  const KEEP = (window.EMBER_KEEP_EN || []).map(x => x.toLowerCase());
  const suphe = latinKalan.filter(v => !KEEP.some(k => v.toLowerCase().indexOf(k) >= 0));
  bildir(d + ': tablo gercekten o dile cevrilmis', suphe.length <= 12, { adet: suphe.length, ornek: suphe.slice(0, 8) });
}

console.log('');
console.log('==== DIL TUTARLILIGI: ' + pass + ' PASS, ' + fail + ' FAIL ====');
if (fail) process.exitCode = 1;
