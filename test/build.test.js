// EMBER — DERLEME DOĞRULAMASI
//
// build.mjs yayınlanan main.js'ten yorumları siliyor (dosyanın ~%20'si).
// Bu silme işlemi elle yazılmış bir tarayıcı: dizgi/regex sınırlarını kendi
// buluyor. Hatalı bir kenar durumu (regex içindeki tırnak, '//' geçen bir dize)
// çıktıyı sessizce bozabilir — ve bunu KİMSE denetlemiyordu: oyun kaynaktan
// çalışıyor, Steam ve web ise DERLENMİŞ dosyayı alıyor.
//
// Bu test derlemeyi çalıştırır, çıktının sözdizimini doğrular ve derlenmiş
// oyunu gerçekten AÇIP birkaç adım oynatır.
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
let pass = 0, fail = 0;
const bildir = (ad, ok, ek) => {
  ok ? pass++ : fail++;
  console.log((ok ? 'PASS' : 'FAIL') + '  ' + ad + (!ok && ek !== undefined ? '  << ' + JSON.stringify(ek) : ''));
};

// ---- derle
try {
  execFileSync(process.execPath, [path.join(ROOT, 'build.mjs'), 'web'], { cwd: ROOT, stdio: 'pipe' });
  bildir('build.mjs hatasiz calisti', true);
} catch (e) {
  bildir('build.mjs hatasiz calisti', false, String(e.message).slice(0, 200));
}

const WEB = path.join(ROOT, 'dist', 'web');
const cikti = path.join(WEB, 'main.js');
bildir('dist/web/main.js olustu', fs.existsSync(cikti));
if (!fs.existsSync(cikti)) { console.log('\n==== DERLEME: ' + pass + ' PASS, ' + fail + ' FAIL ===='); process.exit(1); }

const kaynak = fs.readFileSync(path.join(ROOT, 'main.js'), 'utf8');
const derli = fs.readFileSync(cikti, 'utf8');

// ---- sözdizimi
let sozdizim = true, hata = '';
try { new Function(derli); } catch (e) { sozdizim = false; hata = e.message; }
bildir('derlenen main.js sozdizimi gecerli', sozdizim, hata.slice(0, 160));

// ---- gerçekten küçülmüş mü (yorum silme çalışıyor mu)
bildir('yorumlar silinmis (kaynaktan kucuk)', derli.length < kaynak.length * 0.92,
  { kaynak: kaynak.length, derli: derli.length });

// ---- KRİTİK DİZGİLER KORUNMUŞ: yorum silici dizgilerin içine girmemeli
for (const parca of ['http://localhost:3020', 'privacy.html', 'source-over', 'lighter']) {
  bildir('dizge korunmus: ' + parca, derli.includes(parca));
}

// ---- yardımcı dosyalar
for (const f of ['index.html', 'privacy.html', path.join('assets', 'lang.js'), path.join('assets', 'font.css')]) {
  bildir('kopyalandi: ' + f, fs.existsSync(path.join(WEB, f)));
}
// önbellek kırıcı
const html = fs.readFileSync(path.join(WEB, 'index.html'), 'utf8');
bildir('index.html surum damgasi iceriyor', /main\.js\?v=[0-9a-f]{6,}/.test(html) && /lang\.js\?v=[0-9a-f]{6,}/.test(html));

// ---- DERLENMİŞ OYUN GERÇEKTEN AÇILIYOR MU
// harness.js'in kurulumunu EMBER_SRC ile derlenmiş dosyaya yönlendirip
// kısa bir duman testi çalıştırıyoruz.
let acildi = false, oynadi = false, oyunHata = '';
try {
  const cikis = execFileSync(process.execPath, ['-e', `
    process.env.EMBER_SRC = ${JSON.stringify(cikti)};
    const fs = require('fs'), path = require('path');
    const HDIR = ${JSON.stringify(__dirname)};
    let src = fs.readFileSync(path.join(HDIR, 'harness.js'), 'utf8');
    const bit = src.indexOf("eval(fs.readFileSync(SRC, 'utf8'));");
    src = src.slice(0, src.indexOf('\\n', bit) + 1);
    eval(src.replace(/__dirname/g, JSON.stringify(HDIR)));
    const E = global.__ember;
    E.start('ember');
    E.cheat.godhp();
    for (let i = 0; i < 60; i++) { E.step(3, 1/60); if (['upgrade','levelup'].includes(E.state().state)) E.choose(0); }
    const s = E.state();
    console.log(JSON.stringify({ durum: s.state, sure: s.time, dusman: s.enemies, hata: E.errors ? E.errors() : null }));
  `], { cwd: __dirname, stdio: 'pipe', encoding: 'utf8' });
  const son = cikis.trim().split('\n').pop();
  const r = JSON.parse(son);
  acildi = true;
  oynadi = r.durum === 'play' && r.sure > 2;
  oyunHata = JSON.stringify(r);
} catch (e) { oyunHata = String(e.message).slice(0, 300); }
bildir('derlenmis oyun aciliyor', acildi, oyunHata);
bildir('derlenmis oyun 3 saniye oynaniyor', oynadi, oyunHata);

console.log('');
console.log('==== DERLEME: ' + pass + ' PASS, ' + fail + ' FAIL ====');
if (fail) process.exitCode = 1;
