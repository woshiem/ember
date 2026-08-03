// EMBER web/desktop derleyicisi — Node sürümü.
//
//   node build.mjs           -> dist/web + dist/desktop
//   node build.mjs web       -> sadece dist/web
//
// NEDEN NODE: Vercel bu repoyu GitHub'dan derliyor ve derleme imajında Python
// garanti değil. Derleme mantığının TEK kaynağı burası; build.py yalnızca
// Steam paketlemesini yapıyor ve web/desktop için bu dosyayı çağırıyor.
//
// Yayınlanan main.js'ten yorumlar SİLİNİR: kaynak Türkçe yorumlanmış (bakım
// için), oyuncuya ve Steam'e giden sürümde bunlar bulunmaz. Dosyanın ~%17'si.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const WEB = path.join(ROOT, 'dist', 'web');
const DESK = path.join(ROOT, 'dist', 'desktop');

// Yorumları sil ama metin dizgilerini, regex'leri ve URL'leri koru.
function stripComments(src) {
  const out = [];
  let i = 0, quote = null;
  const n = src.length;
  while (i < n) {
    const c = src[i];
    if (quote) {
      out.push(c);
      if (c === '\\' && i + 1 < n) { out.push(src[i + 1]); i += 2; continue; }
      if (c === quote) quote = null;
      i++;
      continue;
    }
    if (c === '"' || c === "'" || c === '`') { quote = c; out.push(c); i++; continue; }
    if (c === '/' && i + 1 < n) {
      const nxt = src[i + 1];
      if (nxt === '/') {
        if (i > 0 && src[i - 1] === ':') { out.push(c); i++; continue; }   // http:// gibi
        while (i < n && src[i] !== '\n') i++;
        continue;
      }
      if (nxt === '*') {
        i += 2;
        while (i + 1 < n && !(src[i] === '*' && src[i + 1] === '/')) i++;
        i += 2;
        continue;
      }
    }
    out.push(c); i++;
  }
  return out.join('')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n');
}

const shortHash = txt => createHash('sha1').update(txt, 'utf8').digest('hex').slice(0, 8);
// Python metin modunda satir sonlarini LF e cevirir (universal newlines);
// Node cevirmez. Iki derleyicinin BIREBIR ayni ciktiyi vermesi icin okurken
// normalize ediyoruz - yoksa satir sonlarinda kalan CR yuzunden hem dosyalar
// hem icerik hash leri tutmuyor.
const read = p => fs.readFileSync(p, 'utf8').split(String.fromCharCode(13) + String.fromCharCode(10)).join(String.fromCharCode(10));

function copyAssets(dst) {
  const srcImg = path.join(ROOT, 'assets', 'img');
  const dstAssets = path.join(dst, 'assets');
  const dstImg = path.join(dstAssets, 'img');
  fs.mkdirSync(dstImg, { recursive: true });
  for (const f of fs.readdirSync(srcImg)) {
    if (/\.(png|jpg|webp|svg)$/i.test(f)) fs.copyFileSync(path.join(srcImg, f), path.join(dstImg, f));
  }
  for (const f of ['font.css', 'lang.js']) {
    fs.copyFileSync(path.join(ROOT, 'assets', f), path.join(dstAssets, f));
  }
}

function build(dst, keep = []) {
  if (fs.existsSync(dst)) {
    for (const f of fs.readdirSync(dst)) {
      if (keep.includes(f)) continue;
      fs.rmSync(path.join(dst, f), { recursive: true, force: true });
    }
  }
  fs.mkdirSync(dst, { recursive: true });

  const src = read(path.join(ROOT, 'main.js'));
  const stripped = stripComments(src);
  fs.writeFileSync(path.join(dst, 'main.js'), stripped, 'utf8');
  copyAssets(dst);

  // ÖNBELLEK KIRICI: Vercel statik dosyaları uzun süre cache'liyor. Sürüm
  // atlayınca dönen oyuncu ESKİ main.js/lang.js ile açılıyordu (dil tablosu
  // güncellendiği hâlde eski hâliyle geliyordu). İçerik hash'ini sorguya ekle.
  const langTxt = read(path.join(ROOT, 'assets', 'lang.js'));
  let html = read(path.join(ROOT, 'index.html'));
  html = html.replace('assets/lang.js"', `assets/lang.js?v=${shortHash(langTxt)}"`);
  if (!html.includes('main.js?v=')) html = html.replace('main.js"', `main.js?v=${shortHash(stripped)}"`);
  fs.writeFileSync(path.join(dst, 'index.html'), html, 'utf8');

  // Gizlilik politikasi web derlemesine girer: oyunun kendi cevrimici hesap sistemi
  // var (isim, arkadas kodu, skorlar Steam DISINDA saklaniyor), bu yuzden Steamworks
  // magaza sayfasinda bir gizlilik politikasi baglantisi isteniyor.
  const gizlilik = path.join(ROOT, 'privacy.html');
  if (fs.existsSync(gizlilik)) fs.copyFileSync(gizlilik, path.join(dst, 'privacy.html'));

  return [src.length, stripped.length];
}

const sizeOf = p => {
  let t = 0;
  for (const e of fs.readdirSync(p, { withFileTypes: true })) {
    const q = path.join(p, e.name);
    t += e.isDirectory() ? sizeOf(q) : fs.statSync(q).size;
  }
  return t;
};

const hedef = process.argv[2] || 'all';
const [a, b] = build(WEB);
console.log(`web      main.js  ${(a / 1024).toFixed(0).padStart(6)} KB -> ${(b / 1024).toFixed(0).padStart(6)} KB`);
if (hedef !== 'web') {
  build(DESK, ['electron-main.js', 'package.json', 'package-lock.json', 'icon.ico', 'node_modules']);
  console.log('desktop  ok');
}
console.log(`\ndist/web      ${(sizeOf(WEB) / 1e6).toFixed(1)} MB`);
