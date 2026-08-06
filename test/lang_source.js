// EMBER — KAYNAK KOD METİN TARAMASI
//
// lang_audit.js oyunu GEZEREK çizilen metni denetliyor: yalnızca uğradığı
// yolları görür. Nadir bir toast (sandık, kilitlenen kuşanım, sunucu hatası)
// o gezintide tetiklenmezse denetimden kaçar.
// Bu dosya main.js'i METİN OLARAK tarar: kullanıcıya gösterilen çağrılara
// (toast, showBanner, askText, fillText) verilen sabit dizeleri toplar ve
// her dilde gerçekten çevrildiklerini doğrular.
const fs = require('fs');
const path = require('path');
window = globalThis;
eval(fs.readFileSync(path.join(__dirname, '..', 'assets', 'lang.js'), 'utf8'));
const SRC = fs.readFileSync(path.join(__dirname, '..', 'main.js'), 'utf8');

let pass = 0, fail = 0;
const bildir = (ad, ok, ek) => {
  ok ? pass++ : fail++;
  console.log((ok ? 'PASS' : 'FAIL') + '  ' + ad + (!ok && ek !== undefined ? '  << ' + JSON.stringify(ek) : ''));
};

// ---- kullanıcıya giden çağrılara verilen SABİT dizeleri topla
// toast('...')  showBanner('...')  askText('...', '...')  ctx.fillText('...')
//
// DİKKAT: yalnızca İLK dizeyi almak yetmiyor. Metinler sık sık BİRLEŞTİRİLİYOR:
//   toast('"' + tr(c.name) + '" will not appear again this run (' + n + ' left)')
// Burada ilk dize sadece '"' — asıl cümle ikinci parçada. Bu yüzden çağrının
// TÜM argüman listesindeki dizeler taranıyor. (Bu boşluk gerçek bir hatayı
// gizlemişti: sürgün bildirimi hiçbir dile çevrilmiyordu.)
const ham = new Set();
{
  const ADLAR = ['toast(', 'showBanner(', 'askText(', 'fillText('];
  for (const ad of ADLAR) {
    let i = 0;
    while ((i = SRC.indexOf(ad, i)) >= 0) {
      let j = i + ad.length, derinlik = 1, tirnak = null, arg = '';
      while (j < SRC.length && derinlik > 0) {
        const c = SRC[j];
        if (tirnak) {
          if (c === '\\') { arg += c + SRC[j + 1]; j += 2; continue; }
          if (c === tirnak) tirnak = null;
          arg += c;
        } else if (c === "'" || c === '"' || c === '`') { tirnak = c; arg += c; }
        else {
          if (c === '(') derinlik++;
          else if (c === ')') { derinlik--; if (!derinlik) break; }
          arg += c;
        }
        j++;
      }
      i = j + 1;
      const RE = /('(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*")/g;
      let d;
      while ((d = RE.exec(arg))) {
        let s = d[1].slice(1, -1);
        // kaynakta \u kaçışları var; gerçek karaktere çevir (tr() gerçek metni görüyor)
        try { s = JSON.parse('"' + s.replace(/"/g, '\\"').replace(/\\'/g, "'") + '"'); } catch (e) {}
        ham.add(s);
      }
    }
  }
}
bildir('kaynakta kullanici metni bulundu', ham.size > 40, ham.size);

// ---- tr() ile aynı mantık (main.js'ten birebir)
const KEEP = new Set((window.EMBER_KEEP_EN || []).map(x => x.toLowerCase()));
function cevir(v, d) {
  const tablo = window.EMBER_L[d] || {};
  if (tablo[v] !== undefined) return { out: tablo[v], hit: true };
  for (const k in tablo) if (k.toLowerCase() === v.toLowerCase()) return { out: tablo[k], hit: true };
  let out = v, hit = false;
  const kelime = window.EMBER_WORDS[d] || [];
  if (v.split(' ').length <= 6 || /\d/.test(v)) {
    for (const w of kelime) if (out.indexOf(w[0]) >= 0) { out = out.split(w[0]).join(w[1]); hit = true; }
  }
  return { out, hit };
}

// çeviri gerektirmeyen metinler
const atla = (v) => {
  if (!/[A-Za-z]{3}/.test(v)) return true;                      // saf sayı/simge
  if (KEEP.has(v.toLowerCase())) return true;                   // özel isim
  if ([...KEEP].some(k => v.toLowerCase().startsWith(k))) return true;
  if (/^[a-z_]+$/.test(v)) return true;                         // teknik anahtar ('shopbuy', 'lighter')
  if (/^(px|rgba?|source-over|lighter|center|middle|left|right|round|bold|italic)/.test(v)) return true;
  if (/^\d+px /.test(v)) return true;                           // font dizesi
  if (/^(EMBER v|data:|http)/.test(v)) return true;
  if (v.length < 3) return true;
  // Çağrının argüman listesinden gelen ama METİN OLMAYAN parçalar:
  // renk kodu (#ffd700), API yolu (/score), evrensel birim (fps).
  if (/^#[0-9a-f]{3,8}$/i.test(v.trim())) return true;
  if (/^\//.test(v.trim())) return true;
  if (/^\s*fps\s*$/i.test(v)) return true;
  return false;
};

const diller = window.EMBER_LANGS.map(l => l.id).filter(d => window.EMBER_L[d]);
const metinler = [...ham].filter(v => !atla(v)).sort();
bildir('denetlenecek metin sayisi makul', metinler.length > 30, metinler.length);

for (const d of diller) {
  const cevrilmeyen = [];
  for (const v of metinler) {
    const r = cevir(v, d);
    if (!r.hit && r.out === v) cevrilmeyen.push(v.slice(0, 60));
  }
  bildir(d + ': kaynaktaki her kullanici metni cevriliyor (' + metinler.length + ')',
    cevrilmeyen.length === 0, { adet: cevrilmeyen.length, ornek: cevrilmeyen.slice(0, 8) });
}

// ---- TAM CUMLELER TAM ANAHTAR GEREKTIRIR
//
// Yukaridaki denetim "kelime yolu bir sey degistirdi mi?" diye soruyor ve
// KISMI cevirilere kaniyor: "★ ALL UPGRADES MAXED — +6% damage, +6 gold"
// icinde yalnizca ' gold' -> ' altın' oluyordu, denetim yine de GECIYORDU.
// Oyuncu ise Ingilizce bir pankart goruyordu. Ayni sekilde arkadas ekleme
// ipucu "Type your friend's 6-character kod (...)" gibi melez cikiyordu.
//
// KURAL: 4+ kelimelik BUTUN bir cumlenin her dilde TAM ANAHTARI olmali.
// Muaf: birlestirme PARCALARI — bosluk/':'/'('/'['/'+' ile baslayan ya da
// biten dizeler cumle degil, bir cumlenin yarisidir; onlarin calisma anindaki
// birlesmis hali lang_compose.js'te ayrica denetleniyor.
{
  const parcaMi = v => /^[\s—→+]/.test(v) || /[\s:(\[+—-]$/.test(v);
  const cumleler = metinler.filter(v => !parcaMi(v) && v.trim().split(/\s+/).length >= 4);
  bildir('tam cumle sayisi makul', cumleler.length > 10, cumleler.length);
  for (const d of diller) {
    const tablo = window.EMBER_L[d];
    const kucuk = {};
    for (const k in tablo) kucuk[k.toLowerCase()] = 1;
    const eksik = cumleler.filter(v => tablo[v] === undefined && !kucuk[v.toLowerCase()]);
    bildir(d + ': her tam cumlenin TAM anahtari var (' + cumleler.length + ')',
      eksik.length === 0, eksik.slice(0, 5).map(v => v.slice(0, 70)));
  }
}

console.log('');
console.log('==== KAYNAK METIN TARAMASI: ' + pass + ' PASS, ' + fail + ' FAIL ====');
if (fail) process.exitCode = 1;
