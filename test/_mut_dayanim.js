// MUTASYON KANITI: dayanim.js gercekten kirmiziya donuyor mu?
//   node _mut_dayanim.js
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const KOK = path.join(__dirname, '..');
const ASIL = fs.readFileSync(path.join(KOK, 'main.js'), 'utf8');
const HEDEF = path.join(KOK, 'main_mut.js');

const MUT = [
  ['zirh hicbir sey yapmiyor (tank build sahte secim olur)',
    "dmg *= Math.max(0.4, 1 - (player.armor || 0) - 0.07 * itemLvl('shell'));",
    "dmg *= 1;",
    'daha dayanikli'],
  // NOT: ilk denemede mitig() mutasyona ugratiliyordu; o yalnizca bir OKUMA
  // kancasi ve test artik gercek hasari olctugu icin etkisi yok — yani o
  // mutasyonun kacirilmasi dogruydu. Anlamli olan: can kartini etkisizlestirmek.
  ['can karti (Core Flame) hicbir sey vermiyor',
    'apply() { player.maxHp += 30; player.hp = Math.min(player.maxHp, player.hp + 30); } },',
    'apply() { } },',
    'daha dayanikli'],
  ['temas hasari sureyle buyumuyor (olum kacinilmaz olmaktan cikar)',
    'const dmgMul = () => 1 + Math.pow(time / 60, 2.8) * 0.0098;',
    'const dmgMul = () => 1;',
    'dk13: tank build bile 3 dokunusun altinda'],
  ['erken oyun temas hasari firlamis (dk4 tek dokunusta olum)',
    'const dmgMul = () => 1 + Math.pow(time / 60, 2.8) * 0.0098;',
    'const dmgMul = () => 1 + Math.pow(time / 60, 2.8) * 0.28;',
    'en az 3 dokunus kaldiriyor'],
  ['dayanim dakikayla ARTIYOR (egri ters)',
    'const dmgMul = () => 1 + Math.pow(time / 60, 2.8) * 0.0098;',
    'const dmgMul = () => Math.max(0.02, 1 - time / 1200);',
    'dayanim dakikayla artmiyor']
];

let iyi = 0, kotu = 0;
for (const [ad, bul, koy, beklenen] of MUT) {
  if (ASIL.indexOf(bul) < 0) { console.log('ATLANDI (capa yok): ' + ad); kotu++; continue; }
  fs.writeFileSync(HEDEF, ASIL.split(bul).join(koy), 'utf8');
  let cikti = '';
  try {
    cikti = execFileSync(process.execPath, [path.join(__dirname, 'dayanim.js')],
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
