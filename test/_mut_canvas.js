// MUTASYON KANITI: canvas.js gercekten kirmiziya donuyor mu?
// Her mutasyon main.js'in BIR KOPYASINA uygulanir; main.js'e dokunulmaz.
//   node _mut_canvas.js
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const KOK = path.join(__dirname, '..');
const ASIL = fs.readFileSync(path.join(KOK, 'main.js'), 'utf8');
const HEDEF = path.join(KOK, 'main_mut.js');

const MUT = [
  // NOT: ilk denemede alpha sifirlamasi draw() icindeki save/restore ciftinin
  // ICINDEN silinmisti — restore zaten geri aliyordu, yani o bir SIZINTI DEGILDI
  // ve testin kacirmasi dogruydu. Gercek sizinti: save/restore disinda kalan
  // bir UI yolunda (rozet ekrani ilerleme cubugu) sifirlamayi silmek.
  ['globalAlpha geri verilmiyor (rozet ekrani kirli kaliyor)',
    'roundRect(bx2, by2, bw2 * (acik / Math.max(1, ACH.length)), 8, 4); ctx.fill(); ctx.globalAlpha = 1;',
    'roundRect(bx2, by2, bw2 * (acik / Math.max(1, ACH.length)), 8, 4); ctx.fill();',
    'cizim durumu temiz'],
  ['wrapFit fontu geri vermiyor',
    '    ctx.font = oncekiFont;\r\n    return sonuc;',
    '    return sonuc;',
    'wrapFit girdigi fontu geri veriyor'],
  ['arka plan cizilmiyor (ilk cizim degil)',
    'pIn(\'arkaplan\'); if (dm(1)) drawBackdrop(); pOut();',
    'pIn(\'arkaplan\'); if (dm(1) && false) drawBackdrop(); pOut();',
    'arka plan karenin ILK cizimi'],
  ['dunya HUD\'dan SONRA ciziliyor',
    "    if (inRun) { pIn('dunya'); drawWorld(); pOut(); }",
    "    if (inRun && false) { pIn('dunya'); drawWorld(); pOut(); }",
    'dunya spriteleri bulundu'],
  ['animasyon kare sayisina bagli (dt yerine sabit)',
    '    menuT += dt;',
    '    menuT += 1 / 60;',
    'animasyon fazi 30 fps ile ayni'],
  ['item katsayisi bir yerde degistirilmis',
    "const etkinHasar = player.damage * (1 + 0.12 * itemLvl('fheart')) *",
    "const etkinHasar = player.damage * (1 + 0.10 * itemLvl('fheart')) *",
    'katsayisi her yerde ayni'],
  ['item aciklamasi kodla uyusmuyor',
    "desc: 'Move speed +8% /lv'",
    "desc: 'Move speed +15% /lv'",
    'aciklamasindaki sayi kodun katsayisiyla ayni']
];

let iyi = 0, kotu = 0;
for (const [ad, bul, koy, beklenenCheck] of MUT) {
  if (ASIL.indexOf(bul) < 0) { console.log('ATLANDI (capa yok): ' + ad + '  -> ' + JSON.stringify(bul.slice(0, 50))); kotu++; continue; }
  fs.writeFileSync(HEDEF, ASIL.replace(bul, koy), 'utf8');
  let cikti = '';
  try {
    cikti = execFileSync(process.execPath, [path.join(__dirname, 'canvas.js')],
      { cwd: __dirname, encoding: 'utf8', env: Object.assign({}, process.env, { EMBER_SRC: 'main_mut.js' }) });
  } catch (e) { cikti = (e.stdout || '') + (e.stderr || ''); }
  const kirmizi = cikti.split('\n').filter(l => l.indexOf('FAIL  ') === 0);
  const yakalandi = kirmizi.some(l => l.indexOf(beklenenCheck) >= 0);
  console.log((yakalandi ? 'YAKALANDI  ' : 'KACIRILDI  ') + ad);
  if (!yakalandi) console.log('   kirmizi olanlar: ' + JSON.stringify(kirmizi.map(l => l.slice(6, 60))));
  else console.log('   -> ' + kirmizi.map(l => l.slice(6).split('  ->')[0]).join(' | '));
  yakalandi ? iyi++ : kotu++;
}
try { fs.unlinkSync(HEDEF); } catch (e) {}
console.log('\n==== MUTASYON: ' + iyi + ' yakalandi, ' + kotu + ' kacirildi ====');
process.exit(kotu ? 1 : 0);
