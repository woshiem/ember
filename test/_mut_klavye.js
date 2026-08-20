// MUTASYON KANITI: klavye.js gercekten kirmiziya donuyor mu?
//   node _mut_klavye.js
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const KOK = path.join(__dirname, '..');
const ASIL = fs.readFileSync(path.join(KOK, 'main.js'), 'utf8');
const HEDEF = path.join(KOK, 'main_mut.js');

const MUT = [
  ['Tab build ekranini acmiyor',
    "    if (k === 'tab' && (state === 'play' || state === 'build')) {",
    "    if (false && (state === 'play' || state === 'build')) {",
    'Tab build ekranini aciyor'],
  ['dil ekranindan Esc ile cikilabiliyor',
    "    if (state === 'lang') return;                       // once dil secilsin",
    "    if (state === 'lang') { state = 'menu'; return; }",
    'dil ekranindan Esc ile cikilamiyor'],
  ['kosuda R yeniden baslatiyor (geri getirilmis kaza)',
    "    if (state === 'over' && (k === 'r' || k === 'enter')) return startGame();",
    "    if ((state === 'over' || state === 'play') && (k === 'r' || k === 'enter')) return startGame();",
    'kosuda R kosuyu yeniden BASLATMIYOR'],
  ['metin girisi tuslari yutmuyor (Tab oyuna sizyor)',
    "    if (textInput) {\r\n      e.preventDefault();",
    "    if (textInput && e.key !== 'Tab') {\r\n      e.preventDefault();",
    'modal acikken Tab ekrani degistirmiyor'],
  ['ad uzunluk siniri kalkmis',
    "      if (e.key.length === 1 && textInput.value.length < (textInput.max || 16)) {",
    "      if (e.key.length === 1) {",
    'ad uzunlugu sinirli'],
  ['tus birakma islenmiyor (tus takili kaliyor)',
    "  addEventListener('keyup', e => { keys[e.key.toLowerCase()] = false; });",
    "  addEventListener('keyup', e => { });",
    'tus birakilinca hareket duruyor'],
  ['Q yetenegi calismiyor',
    "      if (k === 'q') return useSkill(0);",
    "      if (k === 'q') return;",
    'Q birinci yetenegi kullaniyor']
];

let iyi = 0, kotu = 0;
for (const [ad, bul, koy, beklenen] of MUT) {
  if (ASIL.indexOf(bul) < 0) { console.log('ATLANDI (capa yok): ' + ad); kotu++; continue; }
  fs.writeFileSync(HEDEF, ASIL.replace(bul, koy), 'utf8');
  let cikti = '';
  try {
    cikti = execFileSync(process.execPath, [path.join(__dirname, 'klavye.js')],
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
