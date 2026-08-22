// MUTASYON KANITI: ses.js gercekten kirmiziya donuyor mu?
//   node _mut_ses.js
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const KOK = path.join(__dirname, '..');
const ASIL = fs.readFileSync(path.join(KOK, 'main.js'), 'utf8');
const HEDEF = path.join(KOK, 'main_mut.js');
const CR = ASIL.indexOf('\r\n') >= 0 ? '\r\n' : '\n';

const MUT = [
  // ASIL RISK: iki drenaj yolu da koparsa sayac tavanda takilir ve oyun
  // ONUNCU SESTEN SONRA KALICI OLARAK SUSAR — hicbir hata uretmeden.
  ['ses sayaci hic bosalmiyor (onended + yedek yok)',
    '      o.onended = dus;' + CR,
    '      ' + CR,
    'ard arda kosularda kesilmiyor'],
  ['ses sayaci yedegi silinmis (onended tetiklenmezse susar)',
    '      setTimeout(dus, (dur + 0.25) * 1000);',
    '      ',
    'setTimeout YEDEGI var'],
  ['bir SFX uyesi silinmis (cagri tanimsiz -> cokme)',
    "    nova()  { beep(75, 28, 0.35, 'sine', 0.11); },",
    '    ',
    'her SFX cagrisinin karsiligi tanimli'],
  ['susturma calismiyor (M yok sayiliyor)',
    '    if (muted || !AC || AC.state !== \'running\') return;' + CR + '    vol *= meta.settings.master;',
    '    if (!AC || AC.state !== \'running\') return;' + CR + '    vol *= meta.settings.master;',
    'M ile susturunca ses URETILMIYOR'],
  ['ses kilidi yok: girdi olmadan da ses cikiyor',
    '  function unlockAudio() {' + CR + '    try {' + CR + '      if (!AC) AC = new (window.AudioContext || window.webkitAudioContext)();',
    '  function unlockAudio() {' + CR + '    try {' + CR + '      if (!AC) AC = new (window.AudioContext || window.webkitAudioContext)();' + CR + '      void 0;',
    'ATLA']
];

let iyi = 0, kotu = 0;
for (const [ad, bul, koy, beklenen] of MUT) {
  if (beklenen === 'ATLA') continue;
  if (ASIL.indexOf(bul) < 0) { console.log('ATLANDI (capa yok): ' + ad); kotu++; continue; }
  fs.writeFileSync(HEDEF, ASIL.replace(bul, koy), 'utf8');
  let cikti = '';
  try {
    cikti = execFileSync(process.execPath, [path.join(__dirname, 'ses.js')],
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
