// EMBER — ÇEVİRİ TABLOSU SAĞLIĞI
//
// lang_audit.js  : ekrana çevrilmeden çıkan metin var mı?
// lang_numbers.js: sayılar korunmuş mu?
// lang_script.js : başka dilin alfabesi karışmış mı?
// BU DOSYA       : tablonun kendi iç sağlığı — sessizce yanlış metin üreten
//                  hatalar. Hepsi gözle bulunması zor, sonucu görünür:
//   1) YİNELENEN ANAHTAR  — nesne değişmezinde ikinci tanım birinciyi ezer,
//      yani çeviri dosyada duruyor ama oyunda hiç kullanılmıyor.
//   2) BOŞ DEĞER          — ekranda hiçbir şey çizilmez (kaybolan yazı).
//   3) KAYIP SEMBOL       — kaynakta ★ ✕ ▲ % gibi işaretler varsa çeviride de
//      olmalı; düşerse buton/rozet anlamını kaybeder.
//   4) BOŞLUK UYUŞMAZLIĞI — kaynak sonunda boşlukla bitiyorsa (birleştirilen
//      satır) çeviri de öyle bitmeli, yoksa kelimeler yapışır.
//   5) TERİM TUTARLILIĞI  — aynı İngilizce terim farklı yerlerde farklı
//      çevrilmemeli (aynı anahtarın büyük/küçük harf varyantları).
const fs = require('fs');
const path = require('path');
window = globalThis;
const KAYNAK = fs.readFileSync(path.join(__dirname, '..', 'assets', 'lang.js'), 'utf8');
eval(KAYNAK);

let pass = 0, fail = 0;
const bildir = (ad, ok, ek) => {
  ok ? pass++ : fail++;
  console.log((ok ? 'PASS' : 'FAIL') + '  ' + ad + (!ok && ek !== undefined ? '  << ' + JSON.stringify(ek) : ''));
};

// İngilizce KAYNAK dildir: EMBER_L'de tablosu yoktur, tr() bulamadığında metni
// olduğu gibi bırakır. Denetimler yalnızca gerçek tabloları kapsar.
// (Bu ayrım önemliydi: 'en' tablosunu referans alan yapı kontrolü boş kümeyle
//  kıyaslıyor ve 9 testin hepsi boşuna geçiyordu.)
const diller = window.EMBER_LANGS.map(l => l.id).filter(d => window.EMBER_L[d]);
{
  const tablosuz = window.EMBER_LANGS.map(l => l.id).filter(d => !window.EMBER_L[d]);
  bildir('sadece Ingilizce tablosuz', tablosuz.length === 1 && tablosuz[0] === 'en', tablosuz);
}

// ---- 0) KELİME LİSTESİ SAĞLAMLIĞI
// EMBER_WORDS bir [kaynak, hedef] çiftleri dizisi ve tr() onu HER metin için
// dönüyor: tek bozuk giriş `words[i][0]` üzerinde TypeError atar, yani o dilde
// oyun her karede çizim hatası verir. Bir kez gerçekten oldu: bir satırın sonuna
// virgül konmayınca iki dizi yan yana gelip `dizi["..."]` özellik erişimine
// dönüştü ve girdi `undefined` oldu — dosya sözdizimsel olarak GEÇERLİ kaldığı
// için hiçbir test görmedi.
{
  const bozuk = [];
  for (const d in window.EMBER_WORDS) {
    const w = window.EMBER_WORDS[d];
    if (!Array.isArray(w)) { bozuk.push({ d, hata: 'dizi degil' }); continue; }
    for (let i = 0; i < w.length; i++) {
      const g = w[i];
      if (!Array.isArray(g) || g.length !== 2 || typeof g[0] !== 'string' || typeof g[1] !== 'string')
        bozuk.push({ d, i, giris: JSON.stringify(g) });
      else if (!g[0]) bozuk.push({ d, i, hata: 'bos kaynak' });
    }
  }
  bildir('kelime listelerinin her girisi [metin, metin]', bozuk.length === 0, bozuk.slice(0, 6));
  const dilsiz = window.EMBER_LANGS.map(l => l.id).filter(d => window.EMBER_L[d] && !window.EMBER_WORDS[d]);
  bildir('her cevrili dilin kelime listesi var', dilsiz.length === 0, dilsiz);
}

// ---- 1) YİNELENEN ANAHTAR
// Her dil bloğunu kaynak metinden ayırıp anahtarları sayıyoruz. Parse edilmiş
// nesnede yinelenen anahtar görünmez (ikincisi birinciyi ezer), o yüzden HAM
// metne bakmak zorundayız.
{
  // Blok başlangıcı satır başında: `ko: {` (girintili de olabilir, tırnaklı da)
  const blokBas = (d) => {
    const re = new RegExp('^[ \\t]*[\'"]?' + d + '[\'"]?[ \\t]*:[ \\t]*\\{', 'm');
    const m = re.exec(KAYNAK);
    return m ? m.index : -1;
  };
  const baslar = diller.map(d => ({ d, i: blokBas(d) })).filter(x => x.i >= 0).sort((a, b) => a.i - b.i);
  bildir('her dil blogu kaynakta bulundu', baslar.length === diller.length,
    diller.filter(d => blokBas(d) < 0));

  for (let n = 0; n < baslar.length; n++) {
    const bas = baslar[n].i;
    const son = n + 1 < baslar.length ? baslar[n + 1].i : KAYNAK.length;
    const blok = KAYNAK.slice(bas, son);
    const sayim = {};
    // satır başındaki 'anahtar':  ya da "anahtar":  (değer içindeki iki nokta değil)
    const re = /(^|[\n,]\s*)(['"])((?:\\.|(?!\2)[^\\])*)\2\s*:/g;
    let m;
    while ((m = re.exec(blok))) {
      const k = m[3];
      sayim[k] = (sayim[k] || 0) + 1;
    }
    const yinelenen = Object.keys(sayim).filter(k => sayim[k] > 1);
    bildir(baslar[n].d + ': yinelenen anahtar yok', yinelenen.length === 0,
      yinelenen.slice(0, 6).map(k => k.slice(0, 40) + ' x' + sayim[k]));
  }
}

// ---- 2..5) DEĞER DENETİMLERİ
// Yalnızca ARAYÜZ GLİFLERİ denetlenir. '+', '×', '·' gibi işaretler doğal dilde
// bağlaç yerine geçiyor ve iyi çeviriler onları değiştiriyor: Japoncada "8 min+"
// → "8分〜" (dalga tire "ve sonrası" demek) tamamen doğru. Onları zorunlu tutmak
// DOĞRU çevirileri hatalı gösteriyordu. '%' listede kalıyor çünkü düşerse anlam
// değişir ("+10 hasar" ile "+%10 hasar" aynı şey değil).
const SEMBOL = /[★☆✕✓▲▼◆●■◀▶→←↑↓✦♦☠♥%]/g;
for (const d of diller) {
  const tablo = window.EMBER_L[d] || {};
  const bos = [], sembol = [], bosluk = [];

  for (const k in tablo) {
    const v = tablo[k];
    if (typeof v !== 'string') { bos.push({ k: k.slice(0, 40), v: String(v) }); continue; }
    if (!v.trim()) { bos.push({ k: k.slice(0, 40) }); continue; }

    // 3) kaynaktaki her özel sembol çeviride de bulunmalı (adet olarak)
    const kS = (k.match(SEMBOL) || []), vS = (v.match(SEMBOL) || []);
    const say = a => a.reduce((o, c) => (o[c] = (o[c] || 0) + 1, o), {});
    const ks = say(kS), vs = say(vS);
    for (const c in ks) {
      if ((vs[c] || 0) < ks[c]) { sembol.push({ k: k.slice(0, 40), sembol: c, kaynak: ks[c], ceviri: vs[c] || 0 }); break; }
    }

    // 4) BİRLEŞTİRME BOŞLUĞU. Bu diziler bir değerle birleştiriliyor
    // ('Your friend code: ' + kod). Zararlı olan TEK yön: kaynakta boşluk var,
    // çeviride yok → kelimeler yapışır ("kodun5A9F"). Tersi (çeviride fazladan
    // boşluk) zararsızdır; Korece "글로벌 순위: " kaynaktaki '#'i düşürüp boşlukla
    // bitiyor ve doğru okunuyor.
    // İSTİSNA: CJK'de tam genişlikli noktalama (：！？、。) kendi boşluğunu içerir;
    // ardına ASCII boşluk koymak yanlış dizgidir.
    const tamGenislikSon = /[！-＠、。・]$/.test(v);
    if ((/ $/.test(k) && !/ $/.test(v) && !tamGenislikSon) || (/^ /.test(k) && !/^ /.test(v)))
      bosluk.push({ k: JSON.stringify(k.slice(-14)), v: JSON.stringify(v.slice(-14)) });
  }

  bildir(d + ': bos ceviri yok', bos.length === 0, bos.slice(0, 5));
  bildir(d + ': ozel semboller korunmus', sembol.length === 0, sembol.slice(0, 5));
  bildir(d + ': bas/son bosluk kaynakla ayni', bosluk.length === 0, bosluk.slice(0, 5));

  // 5) TERİM TUTARLILIĞI — aynı metnin büyük/küçük harf varyantları aynı
  // çeviriye gitmeli. 'Damage' ve 'DAMAGE' farklı kelimelere gidiyorsa
  // oyuncu aynı istatistiği iki ayrı isimle görüyor demektir.
  // Kıyas için harf katlama: JS'in toLowerCase'i Türkçe farkında değil —
  // 'PROFİL'.toLowerCase() birleşik noktalı 'i̇' üretir ve 'Profil' ile eşleşmez,
  // 'SIRALAMA' ile 'Sıralama' da öyle. Aksanları düşürüp I/İ/ı/i'yi tek harfe
  // indiriyoruz; aksi hâlde DOĞRU Türkçe çeviriler hatalı raporlanıyordu.
  const katla = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[İıIi]/g, 'i').toLowerCase();
  const harfsiz = {};
  for (const k in tablo) {
    const kk = katla(k);
    (harfsiz[kk] = harfsiz[kk] || []).push([k, tablo[k]]);
  }
  const catisan = [];
  for (const kk in harfsiz) {
    const g = harfsiz[kk];
    if (g.length < 2) continue;
    const norm = new Set(g.map(x => katla(x[1])));
    if (norm.size > 1) catisan.push(g.map(x => x[0] + ' -> ' + x[1]));
  }
  bildir(d + ': ayni terim tutarli cevrilmis', catisan.length === 0, catisan.slice(0, 4));
}

// ---- 5b) İSİM ÇAKIŞMASI: iki FARKLI oyun nesnesi aynı isme çevrilmemeli.
// Kural İngilizce tarafta zaten uygulanıyordu ('Fortune Ember' hem kart hem
// mağaza eşyasıydı, mağaza eşyası 'Keen Ember' oldu) — ama çeviride yeniden
// oluşabiliyor: İspanyolca/Almanca/Portekizcede 'Keen Ember' ile 'Sharp Ember'
// aynı isme, Almancada 'Lucky Ember' ile 'Fortune Ember' aynı isme, Çincede
// 'Ember Ring' ile 'Ember Aura' aynı isme gidiyordu. Oyuncu iki ayrı şeyi
// birbirinden ayırt edemez hâle geliyor.
{
  // "isim benzeri" anahtar: kısa, Baş Harfleri Büyük, rakam/noktalama yok.
  // (Tümü büyük harf olanlar başlık/etiket, onlar çakışabilir: ITEM/ITEMS gibi.)
  const isimMi = k => k.length <= 24 && !/[0-9%.:!?]/.test(k) && /^[A-Z]/.test(k) && !/^[A-Z ]+$/.test(k);
  for (const d of diller) {
    const t = window.EMBER_L[d];
    const isimler = Object.keys(t).filter(isimMi);
    const ters = {};
    for (const k of isimler) (ters[t[k]] = ters[t[k]] || []).push(k);
    // TEKIL/COGUL CIFTLERI MUAF: Cince, Japonca, Korece ve Fransizcada
    // "Achievement" ile "Achievements" ayni kelimedir — bu dogru ceviri,
    // cakisma degil. Yalnizca anlami FARKLI nesneler denetlenir.
    const cak = Object.keys(ters).filter(v => {
      const g = ters[v];
      if (g.length < 2) return false;
      const kok = g.map(x => x.replace(/s$/, ""));
      return new Set(kok).size > 1;
    });
    bildir(d + ': iki farkli nesne ayni isme cevrilmemis (' + isimler.length + ' isim)',
      cak.length === 0, cak.slice(0, 4).map(v => v + ' <- ' + ters[v].join(' | ')));
  }
}

// ---- 6) TABLO YAPISI: bütün diller AYNI anahtar kümesini kapsamalı.
// Referans olarak 'en' kullanılamaz (tablosu yok); tüm dillerin anahtar BİRLEŞİMİ
// alınır ve her dilde hepsi aranır. Böylece bir dile sonradan eklenen anahtarın
// ötekilerde unutulması da yakalanır.
{
  const birlesim = new Set();
  for (const d of diller) for (const k in window.EMBER_L[d]) birlesim.add(k);
  bildir('anahtar birlesimi bos degil', birlesim.size > 100, birlesim.size);
  for (const d of diller) {
    const t = window.EMBER_L[d];
    const eksik = [...birlesim].filter(k => t[k] === undefined);
    bildir(d + ': tum anahtarlar mevcut (' + birlesim.size + ')', eksik.length === 0,
      { adet: eksik.length, ornek: eksik.slice(0, 5) });
  }
}

console.log('');
console.log('==== CEVIRI TABLOSU SAGLIGI: ' + pass + ' PASS, ' + fail + ' FAIL ====');
if (fail) process.exitCode = 1;
