// MUTASYON KANITI: board.js gercekten kirmiziya donuyor mu?
//   node _mut_board.js
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const KOK = path.join(__dirname, '..');
const ASIL = fs.readFileSync(path.join(KOK, 'main.js'), 'utf8');
const HEDEF = path.join(KOK, 'main_mut.js');

const MUT = [
  ["profilde tek ad zorlanirken sigdirilmiyor (asil hata 2)",
    "fx2 += hamSigdir(satirlar[i], fx2, fy + 62, sagKenar - rez - fx2) + ARA;",
    "hamYaz(satirlar[i], fx2, fy + 62); fx2 += hamOlc(satirlar[i]) + ARA;",
    "profil / cjk-32"],
  ['yerel siralamada ad kirpilmiyor (asil hata)',
    'hamSigdir(r.n, gx + 46, ry + 18, gw * 0.42 - 58)',
    'hamYaz(r.n, gx + 46, ry + 18)',
    'local / yerel-cjk'],
  ['kuresel siralamada ad kirpilmiyor',
    'hamSigdir(r.name, gx + 46, ry + 17, gw * 0.36 - 58)',
    'hamYaz(r.name, gx + 46, ry + 17)',
    'global / '],
  ['arkadas listesinde ad kirpilmiyor',
    'hamSigdir(r.name, gx + 46, ry + 16, gw * 0.44 - 58)',
    'hamYaz(r.name, gx + 46, ry + 16)',
    'friends / '],
  ['kirpici HER ada uc nokta koyuyor (asiri kirpma)',
    'if (!(maxW > 0) || hamOlc(s) <= maxW) { hamYaz(s, x, y); return hamOlc(s); }',
    'if (!(maxW > 0)) { hamYaz(s, x, y); return hamOlc(s); }',
    'sigan ad kirpilmiyor'],
  ['kirpma olcumu HAM degil (tr() ile olculuyor)',
    'while (harf.length > 1 && hamOlc(harf.join("") + nokta) > maxW) harf.pop();',
    'while (harf.length > 1 && ctx.measureText(tr(harf.join("") + nokta)).width > maxW) harf.pop();',
    // Bu mutasyonun izi CAKISMA degil ASIRI KIRPMA: ceviri metni daha genis
    // olcup adi gereginden cok kesiyor.
    'gereksiz yere kisaltilmiyor']
];

let iyi = 0, kotu = 0;
for (const [ad, bul, koy, beklenen] of MUT) {
  if (ASIL.indexOf(bul) < 0) { console.log('ATLANDI (capa yok): ' + ad); kotu++; continue; }
  fs.writeFileSync(HEDEF, ASIL.split(bul).join(koy), 'utf8');
  let cikti = '';
  try {
    cikti = execFileSync(process.execPath, [path.join(__dirname, 'board.js')],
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
