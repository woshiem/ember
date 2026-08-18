// MUTASYON KANITI: ui.js gercekten kirmiziya donuyor mu?
//   node _mut_ui.js
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const KOK = path.join(__dirname, '..');
const ASIL = fs.readFileSync(path.join(KOK, 'main.js'), 'utf8');
const HEDEF = path.join(KOK, 'main_mut.js');
const CR = ASIL.indexOf('\r\n') >= 0 ? '\r\n' : '\n';

const TUS_BLOK = [
  '    for (const b of uiButtons) {',
  '      if (mx >= b.x && mx <= b.x + b.w && my >= b.y && my <= b.y + b.h) return uiAction(b);',
  '    }',
  "    if (state === 'upgrade') {",
  '      for (let i = 0; i < cardRects.length; i++) {',
  '        const r = cardRects[i];',
  '        if (mx >= r.x && mx <= r.x + r.w && my >= r.y && my <= r.y + r.h) return chooseUpgrade(i);',
  '      }',
  '    }'].join(CR);
const ESKI_SIRA = [
  "    if (state === 'upgrade') {",
  '      for (let i = 0; i < cardRects.length; i++) {',
  '        const r = cardRects[i];',
  '        if (mx >= r.x && mx <= r.x + r.w && my >= r.y && my <= r.y + r.h) return chooseUpgrade(i);',
  '      }',
  '    }',
  '    for (const b of uiButtons) {',
  '      if (mx >= b.x && mx <= b.x + b.w && my >= b.y && my <= b.y + b.h) return uiAction(b);',
  '    }'].join(CR);

const MUT = [
  ['tiklama yine once kartlara bakiyor (asil hata)', TUS_BLOK, ESKI_SIRA, 'KARTI SECMIYOR'],
  ['kartlar hic tiklanamiyor (asiri duzeltme)', TUS_BLOK,
    TUS_BLOK.slice(0, TUS_BLOK.indexOf("    if (state === 'upgrade')")), 'kartin kendisine tiklamak'],
  ['surgun tusu iki kez kaydediliyor',
    "        uiButtons.push({ x: bx2 - 13, y: by2 - 13, w: 26, h: 26, id: 'banish', data: i });",
    "        uiButtons.push({ x: bx2 - 13, y: by2 - 13, w: 26, h: 26, id: 'banish', data: i });" + CR +
    "        uiButtons.push({ x: bx2 - 13, y: by2 - 13, w: 26, h: 26, id: 'banish', data: i });",
    'iki kez kaydedilmiyor'],
  ['bir tus ekranin disina tasiyor',
    "      button(W / 2 - 150, listeAlt, 140, 32, 'Add Friend', 'addfriend', null, '#7bd8ff');",
    "      button(W / 2 - 150, listeAlt + 4000, 140, 32, 'Add Friend', 'addfriend', null, '#7bd8ff');",
    'cizim alaninin disina tasmiyor'],
  ['siralama tuslari yine sekmelerin ustune biniyor',
    "button(W / 2 - 150, py + 94, 140, 26, 'By score'",
    "button(W / 2 - 150, py + 88, 140, 26, 'By score'",
    'ust uste binmiyor']
];

let iyi = 0, kotu = 0;
for (const [ad, bul, koy, beklenen] of MUT) {
  if (ASIL.indexOf(bul) < 0) { console.log('ATLANDI (capa yok): ' + ad); kotu++; continue; }
  fs.writeFileSync(HEDEF, ASIL.replace(bul, koy), 'utf8');
  let cikti = '';
  try {
    cikti = execFileSync(process.execPath, [path.join(__dirname, 'ui.js')],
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
