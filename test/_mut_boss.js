// MUTASYON KANITI: boss.js gercekten kirmiziya donuyor mu?
//   node _mut_boss.js
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const KOK = path.join(__dirname, '..');
const ASIL = fs.readFileSync(path.join(KOK, 'main.js'), 'utf8');
const HEDEF = path.join(KOK, 'main_mut.js');

const MUT = [
  ['boss hasari yine menace egrisinde (asil hata 1)',
    'dmg: 38 * dmgMul() * (1 + bossTier * 0.12)',
    'dmg: 38 * (1 + (m - 1) * 0.22) * (1 + bossTier * 0.12)',
    'dmgMul egrisini kullaniyor'],
  ['mermi hasari yine 0.35',
    'const dmg = Math.max(14, Math.round((src.dmg || 30) * 0.16));',
    'const dmg = Math.max(14, Math.round((src.dmg || 30) * 0.35));',
    'ciplak canin %33'],
  ['mermi yine can kalbinin renginde (asil hata 2)',
    "ctx.fillStyle = '#ff3b1f'; ctx.fill();",
    "ctx.fillStyle = '#ff7ab8'; ctx.fill();",
    'toplanabilir nesnenin rengine yakin degil'],
  ['mermi konturu kaldirilmis',
    "      ctx.lineWidth = 2; ctx.strokeStyle = '#2a0600'; ctx.stroke();",
    "      ctx.lineWidth = 2; ctx.strokeStyle = '#2a0600';",
    'konturlu ciziliyor'],
  ['mermi govdesi yine eklemeli (parlama) cizim',
    "    ctx.globalCompositeOperation = 'source-over';\r\n    for (const b of ebullets) {",
    "    ctx.globalCompositeOperation = 'lighter';\r\n    for (const b of ebullets) {",
    'duz (source-over) ciziliyor'],
  ['Golge Yutan yelpazesi yine oldurucu (mermi orani 0.30)',
    'const dmg = Math.max(14, Math.round((src.dmg || 30) * 0.16));',
    'const dmg = Math.max(14, Math.round((src.dmg || 30) * 0.30));',
    'tek atis deseni']
];

let iyi = 0, kotu = 0;
for (const [ad, bul, koy, beklenen] of MUT) {
  if (beklenen === 'ATLA') continue;
  if (ASIL.indexOf(bul) < 0) { console.log('ATLANDI (capa yok): ' + ad); kotu++; continue; }
  fs.writeFileSync(HEDEF, ASIL.replace(bul, koy), 'utf8');
  let cikti = '';
  try {
    cikti = execFileSync(process.execPath, [path.join(__dirname, 'boss.js')],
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
