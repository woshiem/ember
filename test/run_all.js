// Surum oncesi TEK komut: oyun + dil + fuzz + sunucu/depo/API testleri.
//   node test/run_all.js
// Cikis kodu 0 degilse yayinlama.
const { execFileSync } = require('child_process');
const path = require('path');

const here = __dirname;
const root = path.join(here, '..');
const jobs = [
  ['harness.js', [], here],
  ['lang_audit.js', ['tr'], here],
  ['lang_audit.js', ['es'], here],
  ['lang_audit.js', ['de'], here],
  ['lang_audit.js', ['zh'], here],
  ['lang_audit.js', ['ru'], here],
  ['lang_audit.js', ['pt'], here],
  ['lang_audit.js', ['fr'], here],
  ['lang_audit.js', ['ja'], here],
  ['lang_audit.js', ['ko'], here],
  ['lang_numbers.js', [], here],
  // Dil TUTARLILIGI: bir dilin tablosuna baska dilin metni karismasin
  // (Korece tabloya Rusca kelime sizmasi tam boyle bir hataydi).
  ['lang_script.js', [], here],
  ['lang_terms.js', [], here],
  // Kaynak koddaki HER kullanici metni cevriliyor mu (gezinti ile ugranmayan
  // nadir toast/uyari yollari dahil).
  ['lang_source.js', [], here],
  // Calisma aninda BIRLESTIRILEN metinler ('✦ ' + kart.adi + ' EVOLVED!').
  // Parcalar tabloda olsa bile birlesmis hali anahtar eslesmesini kacirabiliyor;
  // bu dosya gercek tr() ile gercek birlesimleri denetler.
  ['lang_compose.js', [], here],
  // CEVIRILERDE SAYI VE YER TUTUCU: Ingilizce +15% diyen kart baska dilde +51%
  // derse oyuncuya YALAN gosterilir ve hicbir sey kirilmaz. %s kaybolursa evre
  // geri sayiminda rakam hic cikmaz.
  ['lang_sayi.js', [], here],
  // YERLESIM: iki yazi birbirinin ustune binmesin. Mevcut testler yalnizca
  // "panelden/ekrandan tasti mi" diye bakiyordu; ekranin ICINDE ust uste binen
  // metni (uzun ceviriler + kucuk pencere) hicbiri goremiyordu.
  ['layout.js', ['20260806'], here],
  ['layout.js', ['424242'], here],
  // GORSEL VARLIK: ikonu olmayan kart/magaza urunu SESSIZCE bos daire ciziyor.
  ['assets.js', [], here],
  // SPRITE / ANIMASYON / KARAKTER: hangi gorsel, hangi olcude, hangi karede;
  // karakter mods degerleri kosuda gercekten uygulaniyor mu.
  ['visual.js', [], here],
  // PROFIL: isim, rekorlar, karakter rekorlari, kalici gucler, gorunum,
  // cevrimici profil, arkadas kodu bicimi ve VERI SIFIRLAMA.
  ['profile.js', [], here],
  // CIZIM DURUMU: canvas'ta alpha/font/hiza/kalinlik GLOBALDIR — biri geri
  // verilmezse ondan sonraki HER SEY yanlis cizilir ve hicbir hata olusmaz.
  // Ayrica katman sirasi ve animasyonun kare hizindan bagimsizligi.
  ['canvas.js', [], here],
  // PUNTO TABANI: wrapFit metni sigdirmak icin 9 px e kadar kuculuyor. Tabana
  // dayanmis yazi kucuk ekranda okunmuyor. Gercekci genislik modeliyle olculur
  // (canvas.js in kaba measureText taklidi burada sahte sonuc veriyordu).
  ['punto.js', [], here],
  // SIRALAMA/PROFIL SATIRLARI: bu ekranlar BOS listeyle her zaman temiz
  // gorunuyor. Dusmanca ama YASAL veriyle (32 karakterlik CJK ad, 7 haneli
  // skor, 10 satir) x 10 dil x 5 cozunurluk.
  ['board.js', [], here],
  // TUS ALANLARI VE TIKLAMA YONLENDIRMESI: kartlar uiButtons ta DEGIL, ayri
  // bir listede; tiklama once kartlara bakiyordu ve kartin uzerindeki ✕
  // (surgun) tusu hic calismiyordu. Gercek tiklama olayi gonderilir.
  ['ui.js', [], here],
  // KLAVYE: ui.js yalnizca fareyi siniyordu. Esc davranisi, Tab ile build,
  // Q/E yetenek, 1/2/3 kart secimi, hareket ve ad girisi ayri kod yollari.
  // Gercek KeyboardEvent gonderilir.
  ['klavye.js', [], here],
  // SES: hicbir testte calistirilmayan tek buyuk yuzeydi. Asil risk sessiz —
  // es zamanli ses sayaci (voices, tavan 10) bosalmazsa oyun ONUNCU SESTEN
  // sonra KALICI olarak susar ve hicbir hata uretmez.
  ['ses.js', [], here],
  // BOSS HASARI + DUSMAN MERMISININ OKUNABILIRLIGI: boss hasari menace
  // egrisinde kalmisti (Gozcu nun 4 lu serisi ciplak canin %112 si) ve mermi
  // can kalbiyle ayni pembeydi (oyuncu uzerine gidiyordu).
  ['boss.js', [], here],
  // BUILD FARK YARATIYOR MU: hayatta kalma SURESI tohuma gore 52-180 sn arasi
  // geziniyor, yani esik testi sansi olcuyor. Bunun yerine DETERMINISTIK
  // "dokunus dayanimi" (maxHp / gercek temas hasari) olculur.
  ['dayanim.js', [], here],
  // ISTENEN DAVRANISLAR: altin egrisi, magaza zamanlamasi/suresi, hazine
  // goleminin orta alanda kalmasi, evre geri sayimi (10 dil), makste odulunun
  // 10 seviyede bir toplanmasi, sarsinti/agir cekim degerleri. Hepsi SAYIYLA
  // tanimli ve sayilar kolayca kayar; bekcisi olmadan sessizce degisirler.
  ['istekler.js', [], here],
  // AKTIF YETENEKLER: yedisi de hic test edilmiyordu ve 'Time Freeze' (680 altin)
  // hicbir seyi dondurmuyordu. Her yetenek ACIKLAMASINDAKI etkiyle olculur.
  ['skills.js', [], here],
  // "Bu kart/item/kalici guc GERCEKTEN bir sey yapiyor mu?" — sessizce hicbir
  // sey yapmayan bir yukseltme hicbir testi kirmaz, sadece oyuncuyu aldatir.
  ['effects.js', [], here],
  // KAYIT DAYANIKLILIGI: bozuk/eksik/eski kayitla acilis. (Eski testte
  // "bozuk JSON cokme yapmaz" satiri KOSULSUZ true idi — hicbir sey olcmuyordu.)
  ['save.js', [], here],
  // KOSU ICI AKISLAR: boss dovusu, tuccar/magaza, meydan okuma sunagi, item
  // takasi, hazine, heykel, dirilme, olum ve menuye donus. Hicbiri sinanmiyordu.
  ['flows.js', [], here],
  // DENGE DEGISMEZLERI: olum kacinilmaz mi, dusman ulasabiliyor mu, iyilesme
  // tavani duruyor mu, ganimet seli var mi. Hepsi gecmiste GERCEK birer hataydi.
  ['balance.js', [], here],
  // Bug avcisi: uzun kosu + rastgele girdi, her karede degismez kontrolu.
  ['fuzz.js', ['12', '12345'], here],
  ['fuzz.js', ['12', '424242'], here],
  // Cevrimici taraf: uc noktalar, depolama katmani (dosya + Redis) ve
  // Vercel sunucusuz islevi. Hicbiri gercek kimlik bilgisi istemiyor.
  // BASKI: hangi dakikada, kacan bir oyuncu ne kadar dayaniyor.
  ['pressure.js', [], here],
  ['../server/server.test.js', [], root],
  // SERTLESTIRME: bozuk govde, yanlis tip, prototip kirlenmesi, yetki,
  // es zamanli yazma, sizinti. server.test.js DOGRU kullanimi deniyor.
  ['../server/hardening.test.js', [], root],
  ['../server/stores.test.js', [], root],
  ['../server/api.test.js', [], root],
  // DERLEME: yayinlanan dosya kaynaktan uretiliyor; sozdizimi ve calisirligi
  // dogrulanmazsa bozuk bir main.js sessizce Steam'e/web'e gidebilir.
  ['build.test.js', [], here]
];

let fail = 0;
for (const [file, args, cwd] of jobs) {
  const etiket = path.basename(file) + (args.length ? ' ' + args.join(' ') : '');
  process.stdout.write('\n===== ' + etiket + ' =====\n');
  try {
    const out = execFileSync(process.execPath, [path.join(here, file), ...args], { cwd, encoding: 'utf8' });
    process.stdout.write(out);
    // DIKKAT: ozet satiri "185 PASS, 0 FAIL" da FAIL kelimesini iceriyor —
    // sadece satir BASINDAKI "FAIL " isaretlerini say.
    const kotu = /^FAIL\s/m.test(out) || /,\s*[1-9]\d*\s+FAIL/.test(out) ||
      /CEVRILMEYEN\s*:\s*[1-9]/.test(out) || /^SORUN\(/m.test(out);
    if (kotu) fail++;
  } catch (e) {
    process.stdout.write((e.stdout || '') + (e.stderr || ''));
    fail++;
  }
}

console.log('\n==================================================');
console.log(fail === 0 ? 'HEPSI GECTI — yayina hazir' : fail + ' is BASARISIZ — yayinlama');
process.exit(fail === 0 ? 0 : 1);
