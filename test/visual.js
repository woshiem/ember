// EMBER — SPRITE / ANIMASYON / KARAKTER DENETIMI
//
// Bu dosya "ekranda ne cizildigini" degil, CIZIM PARAMETRELERINI denetler:
// hangi gorsel, hangi olcude, hangi donusumle, hangi karede. Boylece
//   · eksik ya da yanlis adlandirilmis sprite
//   · sprite'in carpisma yaricapiyla uyumsuz olcegi
//   · NaN/negatif olcek, ters aynalama, donmus animasyon
//   · karakter ozelliklerinin tanimla uyusmamasi
// sessizce gecemez.
//   node test/visual.js
const fs = require('fs');
const path = require('path');
{ let t = 20260815; Math.random = () => { t = (t * 1103515245 + 12345) & 0x7fffffff; return t / 0x7fffffff; }; }
global.devicePixelRatio = 1; global.innerWidth = 1280; global.innerHeight = 720;
global.requestAnimationFrame = () => 0;
if (typeof performance === 'undefined') global.performance = { now: () => Date.now() };
const storage = {};
global.localStorage = { getItem: k => (k in storage ? storage[k] : null), setItem: (k, v) => { storage[k] = String(v); }, removeItem: k => { delete storage[k]; } };

const KOK = path.join(__dirname, '..');
const IMGDIR = path.join(KOK, 'assets/img');
const DOSYALAR = fs.existsSync(IMGDIR) ? fs.readdirSync(IMGDIR) : [];
// PNG boyutu: IHDR basligindan (imza 8 bayt + 4 uzunluk + 4 tip + 4 W + 4 H)
function pngBoyut(dosya) {
  try {
    const b = fs.readFileSync(path.join(IMGDIR, dosya));
    if (b.length < 24) return null;
    if (b[0] === 0x89 && b[1] === 0x50) return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
    // JPEG: SOF0/2 isaretcisini ara
    if (b[0] === 0xFF && b[1] === 0xD8) {
      let i = 2;
      while (i < b.length - 9) {
        if (b[i] !== 0xFF) { i++; continue; }
        const m = b[i + 1];
        if (m === 0xC0 || m === 0xC1 || m === 0xC2) return { h: b.readUInt16BE(i + 5), w: b.readUInt16BE(i + 7) };
        i += 2 + b.readUInt16BE(i + 2);
      }
    }
  } catch (e) {}
  return null;
}
// Oyun gercek gorsel olculerini bilmeli: sahte Image gercek dosyayi okur.
const OLCU = {};
for (const d of DOSYALAR) { const o = pngBoyut(d); if (o) OLCU[d] = o; }

// ---- CIZIM YAKALAYICI -------------------------------------------------------
const cizimler = [];
let yakala = false;
function makeCtx(c) {
  const t = { font: '13px system-ui', textAlign: 'left', textBaseline: 'alphabetic', globalAlpha: 1 };
  return new Proxy(t, {
    get(tg, p) {
      if (p === 'drawImage') return function (im, ...a) {
        // SPRITE OLCEK ONBELLEGI: spriteFor() kaynagi bir CANVAS'a kucultup onu
        // donduruyor. Ad o canvas'a tasinmazsa yakalanan cizimlerin hepsi '?'
        // oluyor ve ada gore yapilan denetimler SESSIZCE bos geciyor.
        if (im && im.__ad && c && !c.__ad) c.__ad = im.__ad;
        if (yakala) cizimler.push({ ad: (im && (im.__ad || im.__ad === '' ? im.__ad : null)) || '?',
          w: a[2], h: a[3], x: a[0], y: a[1],
          kaynakW: im && im.width, kaynakH: im && im.height, alpha: tg.globalAlpha });
      };
      if (Object.prototype.hasOwnProperty.call(tg, p)) return tg[p];
      if (p === 'measureText') return () => ({ width: 10 });
      if (p === 'createRadialGradient' || p === 'createLinearGradient') return () => ({ addColorStop() {} });
      if (p === 'canvas') return c;
      return () => {};
    },
    set(tg, p, v) { tg[p] = v; return true; }
  });
}
function makeCanvas() {
  const c = { width: 300, height: 150, style: {}, addEventListener() {}, removeEventListener() {}, toDataURL: () => 'data:,' };
  c.getContext = () => makeCtx(c);
  return c;   // __ad, uzerine bir kaynak gorsel cizilince atanir (bkz. drawImage)
}
const gc = makeCanvas();
global.addEventListener = () => {}; global.removeEventListener = () => {};
global.Event = class { constructor(t) { this.type = t; } preventDefault() {} };
global.AudioContext = class { constructor() { this.state = 'suspended'; this.currentTime = 0; this.destination = {}; } resume() {} createOscillator() { return { type: '', frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {}, start() {}, stop() {}, set onended(f) {} }; } createGain() { return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} }; } createDynamicsCompressor() { return { threshold: { setValueAtTime() {} }, knee: { setValueAtTime() {} }, ratio: { setValueAtTime() {} }, attack: { setValueAtTime() {} }, release: { setValueAtTime() {} }, connect() {} }; } };
global.document = { getElementById: () => gc, createElement: () => makeCanvas(), fonts: { load() {}, check() { return true; }, ready: Promise.resolve(), forEach() {} }, styleSheets: [], addEventListener() {}, hidden: false };
// GERCEK dosyalari taklit eden Image: var olan dosya YUKLENIR, olmayan HATA verir.
const istenen = [];
global.Image = class {
  set src(v) {
    const dosya = String(v).split('/').pop();
    istenen.push(dosya);
    const o = OLCU[dosya];
    setTimeout(() => {
      if (o) { this.width = o.w; this.height = o.h; this.__ad = dosya; if (this.onload) this.onload(); }
      else if (this.onerror) this.onerror();
    }, 0);
  }
};
global.window = globalThis;
eval(fs.readFileSync(path.join(KOK, 'assets/lang.js'), 'utf8'));
const SRC = fs.readFileSync(process.env.EMBER_SRC || path.join(KOK, 'main.js'), 'utf8');
eval(SRC);
const E = global.__ember;
E.cheat.suppressMerchant(true);

let pass = 0, fail = 0;
function check(name, cond, extra) {
  const ok = !!cond; ok ? pass++ : fail++;
  console.log((ok ? 'PASS' : 'FAIL') + '  ' + name + (!ok && extra !== undefined ? '  << ' + JSON.stringify(extra) : ''));
}

(async () => {
  await new Promise(r => setTimeout(r, 60));   // Image onload kuyruklari bosalsin

  console.log('--- 1) VARLIK YUKLEME: bos istek yok ---');
  {
    const yok = istenen.filter(f => !OLCU[f]);
    check('istenen her gorsel diskte var (404 yok)', yok.length === 0, yok.slice(0, 10));
    const kare = istenen.filter(f => /_\d+\.(png|jpg)$/.test(f));
    check('cok kareli animasyon istegi yok (varlik da yok)', kare.length === 0, kare.slice(0, 6));
    check('en az 70 gorsel yuklendi', istenen.length >= 70, istenen.length);
  }

  console.log('--- 2) SPRITE DOSYALARI SAGLIKLI ---');
  {
    const bozuk = [], asiri = [], kucuk = [];
    for (const d of DOSYALAR) {
      if (!/\.(png|jpg)$/i.test(d)) continue;
      const o = OLCU[d];
      if (!o || !o.w || !o.h) { bozuk.push(d); continue; }
      if (o.w > 2048 || o.h > 2048) asiri.push(d + ' ' + o.w + 'x' + o.h);
      if (o.w < 8 || o.h < 8) kucuk.push(d + ' ' + o.w + 'x' + o.h);
    }
    check('her sprite okunabiliyor (bozuk dosya yok)', bozuk.length === 0, bozuk);
    check('asiri buyuk sprite yok (>2048 px)', asiri.length === 0, asiri);
    check('bozuk kucuk sprite yok (<8 px)', kucuk.length === 0, kucuk);
    // Ekstrem en-boy orani sprite'i cizimde ezip uzatir
    const oranli = DOSYALAR.filter(d => OLCU[d] && (OLCU[d].w / OLCU[d].h > 6 || OLCU[d].h / OLCU[d].w > 6));
    check('ekstrem en-boy orani olan sprite yok', oranli.length === 0, oranli);
  }

  console.log('--- 3) CIZIM OLCEKLERI: NaN / negatif / sifir yok ---');
  {
    E.cheat.char('sword'); E.start(); E.cheat.time(600); E.cheat.fullBuild();
    E.cheat.item('fheart'); E.cheat.item('frost'); E.cheat.item('blood');
    E.cheat.invuln(9);
    for (let i = 0; i < 200; i++) { E.cheat.invuln(5); if (E.state().state !== 'play') E.goto('play'); E.step(1, 1 / 60); }
    cizimler.length = 0; yakala = true;
    E.step(1, 1 / 60);
    yakala = false;
    check('kosu icinde sprite ciziliyor', cizimler.length > 5, cizimler.length);
    const kotu = cizimler.filter(c => !isFinite(c.w) || !isFinite(c.h) || c.w <= 0 || c.h <= 0);
    check('hicbir sprite NaN/negatif/sifir olcuyle cizilmiyor', kotu.length === 0, kotu.slice(0, 5));
    const konum = cizimler.filter(c => !isFinite(c.x) || !isFinite(c.y));
    check('hicbir sprite NaN konumda cizilmiyor', konum.length === 0, konum.slice(0, 5));
    const alfa = cizimler.filter(c => !isFinite(c.alpha) || c.alpha < 0 || c.alpha > 1);
    check('gecerli olmayan globalAlpha yok', alfa.length === 0, alfa.slice(0, 5));
    // Buyutme: kaynak 96 px'lik bir ikonu 400 px cizmek bulanik gorunur
    const asiriBuyutme = cizimler.filter(c => c.kaynakW && c.w > c.kaynakW * 3.5);
    check('sprite kaynagindan 3.5 kattan fazla buyutulmuyor', asiriBuyutme.length === 0,
      asiriBuyutme.slice(0, 5).map(c => c.ad + ' ' + c.kaynakW + '->' + Math.round(c.w)));
  }

  console.log('--- 4) HER MENU EKRANI SPRITE CIZIYOR (bos ikon yok) ---');
  {
    const bekle = { charsel: 3, skills: 5, skins: 1, perks: 8, guide: 8, ach: 0, board: 0, profile: 1, menu: 1 };
    const eksik = [];
    for (const s in bekle) {
      E.goto(s); E.step(1, 1 / 60);
      cizimler.length = 0; yakala = true; E.step(1, 1 / 60); yakala = false;
      const n = cizimler.length;
      if (n < bekle[s]) eksik.push(s + ': ' + n + ' < ' + bekle[s]);
    }
    check('her ekranda beklenen sayida gorsel ciziliyor', eksik.length === 0, eksik);
  }

  console.log('--- 5) KARAKTER OZELLIKLERI TANIMLA UYUSUYOR ---');
  {
    // CHARS tablosundaki mods degerleri GERCEKTEN uygulaniyor mu?
    const blok = SRC.slice(SRC.indexOf('const CHARS = ['), SRC.indexOf('\n  ];', SRC.indexOf('const CHARS = [')));
    const tanim = {};
    const re = /\{\s*id:\s*'([a-z]+)'[\s\S]*?mods:\s*(\{[^}]*\})/g;
    let m;
    while ((m = re.exec(blok))) { try { tanim[m[1]] = eval('(' + m[2] + ')'); } catch (e) { tanim[m[1]] = null; } }
    check('5 karakterin mods tanimi okundu', Object.keys(tanim).length === 5, Object.keys(tanim));
    const sapan = [];
    // Referans: Ember'in mods'u bos, yani taban degerler
    E.cheat.char('ember'); E.start();
    const taban = E.peekPlayer();
    for (const id in tanim) {
      const md = tanim[id] || {};
      E.cheat.char(id); E.start();
      const p = E.peekPlayer();
      if (md.hp !== undefined && Math.round(p.maxHp) !== md.hp) sapan.push(id + ' hp ' + p.maxHp + '!=' + md.hp);
      if (md.dmg !== undefined && Math.round(p.damage) !== Math.round(taban.damage * md.dmg)) sapan.push(id + ' dmg ' + p.damage);
      if (md.spd !== undefined && Math.abs(p.speed - taban.speed * md.spd) > 0.5) sapan.push(id + ' spd ' + p.speed);
      if (md.pierce !== undefined && p.pierce !== md.pierce) sapan.push(id + ' pierce ' + p.pierce);
      if (md.armor !== undefined && Math.abs(p.armor - md.armor) > 0.001) sapan.push(id + ' armor ' + p.armor);
      if (md.ls !== undefined && Math.abs(p.ls - md.ls) > 0.001) sapan.push(id + ' ls ' + p.ls);
      if (md.bspd !== undefined && p.bulletSpeed !== md.bspd) sapan.push(id + ' bspd ' + p.bulletSpeed);
      if (md.regen !== undefined && p.regen < md.regen) sapan.push(id + ' regen ' + p.regen);
      if (md.rate !== undefined && Math.abs(p.fireRate - taban.fireRate * md.rate) > 0.001) sapan.push(id + ' rate ' + p.fireRate);
    }
    check('her karakterin mods degerleri kosuda uygulaniyor', sapan.length === 0, sapan);

    // Her karakterin KENDI sinif kartlari, baskasininki DEGIL
    const yanlis = [];
    for (const id of Object.keys(tanim)) {
      E.cheat.char(id); E.start();
      for (let k = 0; k < 40; k++) {
        E.cheat.reroll2();
        const ad = E.state().choices.join('|');
        // Baska sinifin kartinin adi cikmamali
        for (const [oId, imza] of [['archer', 'Marksman'], ['sword', 'Whirlwind'], ['brawler', 'Earthshaker'], ['doctor', 'Toxic Orb'], ['ember', 'Splitfire']]) {
          if (oId !== id && ad.indexOf(imza) >= 0) yanlis.push(id + ' -> ' + imza);
        }
      }
    }
    check('sinif kartlari yalnizca kendi sinifinda cikiyor', yanlis.length === 0, [...new Set(yanlis)]);

    // Menzilsiz siniflarda mermi kartlari cikmamali
    const menzilsiz = [];
    for (const id of ['sword', 'brawler']) {
      E.cheat.char(id); E.start();
      for (let k = 0; k < 40; k++) {
        E.cheat.reroll2();
        const ad = E.state().choices.join('|');
        for (const kart of ['Forked Flame', 'Piercing Gold', 'Giant Spark', 'Seeking Flame'])
          if (ad.indexOf(kart) >= 0) menzilsiz.push(id + ' -> ' + kart);
      }
    }
    check('yakin dovus siniflarinda mermi karti cikmiyor', menzilsiz.length === 0, [...new Set(menzilsiz)]);
  }

  console.log('--- 6) ANIMASYON: kare kare degisiyor, donmuyor ---');
  {
    E.cheat.char('sword'); E.start(); E.cheat.time(300);
    E.cheat.spawnAt(700, 360, 'brute');
    E.cheat.invuln(9); E.step(10, 1 / 60);
    const kareler = [];
    for (let i = 0; i < 30; i++) {
      cizimler.length = 0; yakala = true; E.step(1, 1 / 60); yakala = false;
      const oyuncu = cizimler.find(c => /sword\.png/.test(c.ad));
      if (oyuncu) kareler.push([+oyuncu.w.toFixed(3), +oyuncu.h.toFixed(3)]);
    }
    check('oyuncu sprite i her karede ciziliyor', kareler.length >= 25, kareler.length);
    const benzersiz = new Set(kareler.map(k => k.join('x')));
    check('nefes/squash animasyonu calisiyor (olcu degisiyor)', benzersiz.size > 3, benzersiz.size);
    const enBuyuk = Math.max(...kareler.map(k => k[1])), enKucuk = Math.min(...kareler.map(k => k[1]));
    check('animasyon genligi makul (%2-%40)', enBuyuk / enKucuk > 1.02 && enBuyuk / enKucuk < 1.4,
      { enKucuk: +enKucuk.toFixed(1), enBuyuk: +enBuyuk.toFixed(1), oran: +(enBuyuk / enKucuk).toFixed(3) });
  }

  console.log('--- 7) DUSMAN SPRITE OLCEGI CARPISMA YARICAPIYLA UYUMLU ---');
  {
    const sapan = [];
    // NOT: 'elite' spawnEnemy'nin tip zincirinde YOK — elitler spawnElite() ile
    // dogar. Ilk yazimda spawnAt(...,'elite') cagrilmisti ve sessizce CHASER
    // uretiliyordu; test 'elite sprite cizilmedi' diye YANLIS hata veriyordu.
    for (const tip of ['chaser', 'brute', 'dart', 'swarm', 'juggernaut', 'wraith', 'reaper', 'elite']) {
      E.cheat.char('sword'); E.start(); E.cheat.time(900);
      E.cheat.invuln(9); E.step(2, 1 / 60);
      let e;
      if (tip === 'elite') { E.cheat.eliteNow(); e = E.peek().find(x => x.type === 'elite'); }
      else e = E.cheat.spawnAt(640, 360, tip);
      if (!e) { sapan.push(tip + ': dogmadi'); continue; }
      E.step(20, 1 / 60);
      cizimler.length = 0; yakala = true; E.step(1, 1 / 60); yakala = false;
      const s = cizimler.find(c => c.ad === tip + '.png');
      if (!s) { sapan.push(tip + ': sprite cizilmedi'); continue; }
      // sprite genisligi carpisma capinin 1.5-5 kati araliginda olmali
      const oran = s.w / (e.r * 2);
      if (oran < 1.2 || oran > 3.5) sapan.push(tip + ' oran ' + oran.toFixed(2) + ' (r=' + e.r + ', w=' + Math.round(s.w) + ')');
    }
    check('her dusman sprite i carpisma capiyla orantili', sapan.length === 0, sapan);
  }

  console.log('\n==== GORSEL/KARAKTER: ' + pass + ' PASS, ' + fail + ' FAIL ====');
  process.exit(fail ? 1 : 0);
})();
