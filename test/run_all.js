// Surum oncesi TEK komut: oyun testleri + 3 dil icin yerellestirme denetimi.
//   node test/run_all.js
// Cikis kodu 0 degilse yayinlama.
const { execFileSync } = require('child_process');
const path = require('path');

const here = __dirname;
const jobs = [
  ['harness.js', []],
  ['lang_audit.js', ['tr']],
  ['lang_audit.js', ['es']],
  ['lang_audit.js', ['de']],
  // Bug avcisi: uzun kosu + rastgele girdi, her karede degismez kontrolu.
  ['fuzz.js', ['12', '12345']],
  ['fuzz.js', ['12', '424242']]
];

let fail = 0;
for (const [file, args] of jobs) {
  const etiket = file + (args.length ? ' ' + args.join(' ') : '');
  process.stdout.write('\n===== ' + etiket + ' =====\n');
  try {
    const out = execFileSync(process.execPath, [path.join(here, file), ...args], { cwd: here, encoding: 'utf8' });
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
