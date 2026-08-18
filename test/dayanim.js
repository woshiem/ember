// EMBER — BUILD FARK YARATIYOR MU? (DOKUNUS DAYANIMI)
//
// Hayatta kalma SURESI ile olcmek gurultulu: ayni yapilandirma tohuma gore
// 52-180 sn arasinda geziniyor (bkz. pressure.js). Bu dosya bunun yerine
// DETERMINISTIK bir buyuklugu olcer:
//
//   dokunus dayanimi = maxHp / (dusmanin temas hasari x zirh indirimi)
//
// Oyuncu vurulunca 0.6 sn dokunulmaz kaliyor (damagePlayer: player.hurt = 0.6),
// yani olum "kac dokunus kaldirdigin" ile geliyor. Dayanim 2'nin altina duserse
// can yatirimi HICBIR SEY satin almaz: 1.4 dokunusla 0.8 dokunus arasinda
// oyuncu icin fark yoktur, ikisi de "iki dokunusta olur".
//
// OLCULDU (dk9, sword): standart build 205 can -> 1.4 dokunus, ekonomi build
// 115 can -> 0.8 dokunus, TANK build 295 can + zirh -> 2.7 dokunus. Yani
// yatirim karsiligini veriyor; ama dar bant, bu yuzden bekci gerekiyor.
//
//   node test/dayanim.js
const fs = require('fs');
const path = require('path');

let pass = 0, fail = 0;
function check(ad, kosul, detay) {
  if (kosul) { pass++; console.log('PASS  ' + ad); }
  else { fail++; console.log('FAIL  ' + ad + (detay !== undefined ? '  -> ' + JSON.stringify(detay) : '')); }
}

{ let t = 20260818; Math.random = () => { t = (t * 1103515245 + 12345) & 0x7fffffff; return t / 0x7fffffff; }; }
global.devicePixelRatio = 1; global.innerWidth = 1280; global.innerHeight = 720;
global.requestAnimationFrame = () => 0;
if (typeof performance === 'undefined') global.performance = { now: () => Date.now() };
const storage = {};
global.localStorage = { getItem: k => (k in storage ? storage[k] : null), setItem: (k, v) => { storage[k] = String(v); }, removeItem: k => { delete storage[k]; } };
function makeCtx(c) { return new Proxy({}, { get(t, p) { if (Object.prototype.hasOwnProperty.call(t, p)) return t[p]; if (p === 'measureText') return () => ({ width: 10 }); if (p === 'createRadialGradient' || p === 'createLinearGradient') return () => ({ addColorStop() {} }); if (p === 'canvas') return c; return () => {}; }, set(t, p, v) { t[p] = v; return true; } }); }
function makeCanvas() { const c = { width: 300, height: 150, style: {}, addEventListener() {}, removeEventListener() {}, toDataURL: () => 'data:,' }; c.getContext = () => makeCtx(c); return c; }
const gc = makeCanvas();
global.addEventListener = () => {}; global.removeEventListener = () => {};
global.Event = class { constructor(t) { this.type = t; } preventDefault() {} };
global.KeyboardEvent = class { constructor(t, o) { this.type = t; Object.assign(this, o || {}); } preventDefault() {} };
global.AudioContext = class { constructor() { this.state = 'suspended'; this.currentTime = 0; this.destination = {}; } resume() {} createOscillator() { return { type: '', frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {}, start() {}, stop() {}, set onended(f) {} }; } createGain() { return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} }; } createDynamicsCompressor() { return { threshold: { setValueAtTime() {} }, knee: { setValueAtTime() {} }, ratio: { setValueAtTime() {} }, attack: { setValueAtTime() {} }, release: { setValueAtTime() {} }, connect() {} }; } };
global.document = { getElementById: () => gc, createElement: () => makeCanvas(), fonts: { load() {}, check() { return true; }, ready: Promise.resolve(), forEach() {} }, styleSheets: [], addEventListener() {}, hidden: false };
global.Image = class { constructor() { this.width = 64; this.height = 64; this.complete = true; } set src(v) { this.__src = v; if (this.onload) this.onload(); } get src() { return this.__src; } };
global.window = global; global.navigator = { language: 'en', userAgent: 'node' };
global.fetch = () => Promise.reject(new Error('offline'));
const KOK = path.join(__dirname, '..');
eval(fs.readFileSync(path.join(KOK, 'assets/lang.js'), 'utf8'));
eval(fs.readFileSync(path.join(KOK, process.env.EMBER_SRC || 'main.js'), 'utf8'));
const E = global.__ember;

const BUILD = {
  standart: ['damage', 'firerate', 'maxhp', 'crit', 'speed', 'armor', 'orbit', 'nova', 'regen', 'cdr'],
  tank: ['maxhp', 'armor', 'regen', 'lifesteal', 'thorns'],
  cam: ['damage', 'firerate', 'crit', 'multishot', 'pierce']       // saf hasar, cana hic yatirim yok
};

function olc(dk, kartlar) {
  E.cheat.char('sword');
  E.start();
  E.cheat.time(dk * 60);
  const adet = Math.round(dk * 3);
  for (let i = 0; i < adet; i++) E.cheat.applyUp(kartlar[i % kartlar.length]);
  if (dk >= 6) { E.cheat.item('fheart'); E.cheat.item('wind'); E.cheat.item('shell'); }
  for (let i = 0; i < 90; i++) { E.cheat.invuln(9); E.step(1, 1 / 60); }
  // MODAL EKRANI BOSALT. Oyun kart/magaza ekraninda park ederse SIMULASYON
  // DURUR: dusmanlar donar, oyuncu hasar almaz ve olcum sessizce -1 doner.
  // (Bu tuzaga bu oturumda uc kez dusuldu; artik denetimi de var.)
  for (let k = 0; k < 60 && E.state().state !== 'play'; k++) {
    const st = E.state().state;
    if (st === 'upgrade') E.choose(0);
    else if (st === 'itemswap') E.cheat.skipSwap();
    else if (st === 'challenge') E.cheat.ui('chdecline');
    else if (st === 'shop') E.cheat.ui('shopclose');
    else E.step(1, 1 / 60);
  }
  const oyunda = E.state().state === 'play';
  const p = E.peekPlayer();
  // TEMAS HASARI GERCEKTEN OLCULUR: formulun kopyasi (cheat.mitig) degil.
  // Ilk yazimda dayanim mitig() ile hesaplaniyordu; damagePlayer icindeki
  // zirh carpanini SILEN mutasyon test'i kirmiyordu, cunku test ayni formulun
  // ikinci kopyasini okuyordu. Simdi sahne bosaltilip TEK dusman oyuncunun
  // uzerine konuyor ve DUSEN CAN olculuyor.
  const tip = dk >= 12 ? 'reaper' : dk >= 8 ? 'wraith' : 'brute';
  E.cheat.wipe();
  E.cheat.heal();
  const hp0 = E.peekPlayer().hp;
  // Tek bir dusman 40 karede oyuncuya DEGMEYEBILIYOR (dogum gecikmesi,
  // 'entered' kapisi, yon degistirme). Ilk yazimda bu -1 uretip testi haksiz
  // yere kirmizi yakiyordu. Dibe birkac dusman konur ve pencere buyutulur.
  for (const [ax, ay] of [[0, 0], [18, 0], [-18, 0], [0, 18]]) E.cheat.spawnAt(p.x + ax, p.y + ay, tip);
  let dusus = 0;
  for (let i = 0; i < 300; i++) {
    E.step(1, 1 / 60);
    const h = E.peekPlayer().hp;
    if (h < hp0) { dusus = hp0 - h; break; }
  }
  const liste = E.peek().filter(x => x.type === tip);
  const dusman = liste.length ? liste[liste.length - 1] : null;
  const temas = dusman ? dusman.dmg : 0;
  const gercek = dusus;
  return { dk, tip, oyunda, maxHp: Math.round(p.maxHp), temas, mitig: E.cheat.mitig(), gercek: Math.round(gercek),
    dokunus: gercek > 0 ? +(p.maxHp / gercek).toFixed(2) : -1 };
}

const DAKIKALAR = [4, 6, 9, 11, 13];
const tablo = {};
console.log('build     | dk | dusman  | temas | zirh  | etkin | DOKUNUS DAYANIMI');
for (const ad of Object.keys(BUILD)) {
  tablo[ad] = {};
  for (const dk of DAKIKALAR) {
    const r = olc(dk, BUILD[ad]);
    tablo[ad][dk] = r;
    console.log(ad.padEnd(10) + '| ' + String(dk).padStart(2) + ' | ' + r.tip.padEnd(7) + ' | ' +
      String(r.temas).padStart(5) + ' | ' + String(r.mitig).padStart(5) + ' | ' +
      String(r.gercek).padStart(5) + ' | ' + String(r.dokunus).padStart(5) +
      '   (can ' + r.maxHp + ')');
  }
}

// ARAC DOGRULAMASI: olculen sey gercekten degisiyor mu?
check('ARAC: her olcum oyun icinde yapildi (modal ekranda park edilmedi)',
  Object.keys(BUILD).every(a => DAKIKALAR.every(dk => tablo[a][dk].oyunda)),
  Object.keys(BUILD).map(a => a + ':' + DAKIKALAR.filter(dk => !tablo[a][dk].oyunda).join(',')).filter(x => !/:$/.test(x)));
check('ARAC: her olcumde GERCEK bir dokunus gerceklesti',
  Object.keys(BUILD).every(a => DAKIKALAR.every(dk => tablo[a][dk].dokunus > 0)),
  Object.keys(BUILD).map(a => a + ':' + DAKIKALAR.map(dk => tablo[a][dk].dokunus).join('/')));
check('ARAC: dusman temas hasari okundu', DAKIKALAR.every(dk => tablo.standart[dk].temas > 0),
  DAKIKALAR.map(dk => tablo.standart[dk].temas));
check('ARAC: buildler farkli can uretiyor',
  tablo.tank[9].maxHp > tablo.cam[9].maxHp + 40, { tank: tablo.tank[9].maxHp, cam: tablo.cam[9].maxHp });

// 1) YATIRIM KARSILIK VERMELI: tank build cam build'den belirgin daha fazla
//    dokunus kaldirmali. Aksi halde can/zirh kartlari sahte bir secim olur.
for (const dk of DAKIKALAR) {
  const oran = tablo.tank[dk].dokunus / tablo.cam[dk].dokunus;
  check('dk' + dk + ': tank build cam build\'den en az 1.6x daha dayanikli', oran >= 1.6,
    { tank: tablo.tank[dk].dokunus, cam: tablo.cam[dk].dokunus, oran: +oran.toFixed(2) });
}

// 2) ERKEN OYUNDA DOKUNUS OLDURMEMELI: dk4-6'da standart build en az 3 dokunus
//    kaldirmali (tek dokunusta olum erken oyunda haksiz).
for (const dk of [4, 6]) {
  check('dk' + dk + ': standart build en az 3 dokunus kaldiriyor', tablo.standart[dk].dokunus >= 3,
    tablo.standart[dk]);
}

// 3) GEC OYUNDA OLUM KACINILMAZ OLMALI: dk13'te (kara hayalet) tank build bile
//    3 dokunusun altinda kalmali — 'olum kacinilmaz ama GEC' kurali.
check('dk13: tank build bile 3 dokunusun altinda (olum kacinilmaz)',
  tablo.tank[13].dokunus < 3, tablo.tank[13]);

// 4) EGRI MONOTON DUSMELI: her build icin dayanim dakika ilerledikce azalmali.
for (const ad of Object.keys(BUILD)) {
  const d = DAKIKALAR.map(dk => tablo[ad][dk].dokunus);
  let iyi = true;
  for (let i = 1; i < d.length; i++) if (d[i] > d[i - 1] * 1.05) iyi = false;
  check(ad + ': dayanim dakikayla artmiyor', iyi, d);
}

console.log('\n==== DOKUNUS DAYANIMI: ' + pass + ' PASS, ' + fail + ' FAIL ====');
process.exit(fail ? 1 : 0);
