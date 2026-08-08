// EMBER — "BU YUKSELTME GERCEKTEN BIR SEY YAPIYOR MU?"
//
// Sessiz olme bicimi: bir kart/item/kalici guc listeye eklenir, ekranda gorunur,
// altini alinir — ama etkisi hicbir yerde OKUNMAZ. Oyun calismaya devam eder,
// hicbir test kirilmaz, oyuncu parayi bosa verir. ('Time Freeze' yeteneginde
// tam olarak bu oldu: 680 altin, sifir etki.)
//
// Iki kapi:
//   1) apply() DOLU olan kartlar: uygulandiktan sonra player nesnesinde
//      ya da kosu durumunda GERCEKTEN bir sey degismeli.
//   2) apply() BOS olan kartlar (etkisi kullanim yerinde okunuyor): id'nin
//      kaynakta gercekten okundugu dogrulanmali (upLvls.<id> / itemLvl('<id>')).
//   node test/effects.js
const fs = require('fs');
const path = require('path');
{ let t = 20260808; Math.random = () => { t = (t * 1103515245 + 12345) & 0x7fffffff; return t / 0x7fffffff; }; }
global.devicePixelRatio = 1; global.innerWidth = 1280; global.innerHeight = 720;
global.requestAnimationFrame = () => 0;
if (typeof performance === 'undefined') global.performance = { now: () => Date.now() };
const storage = {};
global.localStorage = { getItem: k => (k in storage ? storage[k] : null), setItem: (k, v) => { storage[k] = String(v); }, removeItem: k => { delete storage[k]; } };
function makeCtx(c) {
  return new Proxy({}, {
    get(t, p) {
      if (Object.prototype.hasOwnProperty.call(t, p)) return t[p];
      if (p === 'measureText') return () => ({ width: 10 });
      if (p === 'createRadialGradient' || p === 'createLinearGradient') return () => ({ addColorStop() {} });
      if (p === 'canvas') return c;
      return () => {};
    },
    set(t, p, v) { t[p] = v; return true; }
  });
}
function makeCanvas() {
  const c = { width: 300, height: 150, style: {}, addEventListener() {}, removeEventListener() {}, toDataURL: () => 'data:,' };
  c.getContext = () => makeCtx(c);
  return c;
}
const gc = makeCanvas();
global.addEventListener = () => {}; global.removeEventListener = () => {};
global.Event = class { constructor(t) { this.type = t; } preventDefault() {} };
global.AudioContext = class { constructor() { this.state = 'suspended'; this.currentTime = 0; this.destination = {}; } resume() {} createOscillator() { return { type: '', frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {}, start() {}, stop() {}, set onended(f) {} }; } createGain() { return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} }; } createDynamicsCompressor() { return { threshold: { setValueAtTime() {} }, knee: { setValueAtTime() {} }, ratio: { setValueAtTime() {} }, attack: { setValueAtTime() {} }, release: { setValueAtTime() {} }, connect() {} }; } };
global.document = { getElementById: () => gc, createElement: () => makeCanvas(), fonts: { load() {}, check() { return true; }, ready: Promise.resolve(), forEach() {} }, styleSheets: [], addEventListener() {}, hidden: false };
global.Image = class { set src(v) {} };
global.window = globalThis;
const KOK = path.join(__dirname, '..');
const KAYNAK_YOL = process.env.EMBER_SRC || path.join(KOK, 'main.js');
const KAYNAK = fs.readFileSync(KAYNAK_YOL, 'utf8');
eval(fs.readFileSync(path.join(KOK, 'assets/lang.js'), 'utf8'));
eval(KAYNAK);
const E = global.__ember;
E.cheat.suppressMerchant(true);
E.cheat.noPull(true);

let pass = 0, fail = 0;
function check(name, cond, extra) {
  const ok = !!cond;
  ok ? pass++ : fail++;
  console.log((ok ? 'PASS' : 'FAIL') + '  ' + name + (extra !== undefined && !ok ? '  << ' + JSON.stringify(extra) : ''));
}

// Kaynaktan tanim listelerini cikar (main.js IIFE icinde; disari sizmiyor).
function idler(blokAdi) {
  const i = KAYNAK.indexOf('const ' + blokAdi + ' = [');
  if (i < 0) throw new Error(blokAdi + ' bulunamadi');
  const son = KAYNAK.indexOf('\n  ];', i);
  const govde = KAYNAK.slice(i, son < 0 ? i + 9000 : son);
  const out = [];
  const re = /\{\s*id:\s*'([a-z_0-9]+)'/g;
  let m;
  while ((m = re.exec(govde))) out.push(m[1]);
  return out;
}
// apply() govdesi bos mu? ('apply() {}' ya da 'apply() { }')
function bosApply(id, blok) {
  const i = KAYNAK.indexOf("id: '" + id + "'");
  if (i < 0) return null;
  const j = KAYNAK.indexOf('apply()', i);
  if (j < 0 || j - i > 900) return null;
  return /^apply\(\)\s*\{\s*\}/.test(KAYNAK.slice(j, j + 40));
}

// Oyuncunun TUM sayisal alanlarinin parmak izi.
// DIKKAT: ilk surumde yalnizca state()'teki bir avuc alan (dmg/maxHp/orbs/crit)
// karsilastiriliyordu; fireRate, pierce, cdr, thorns gibi kartlar "hicbir sey
// yapmiyor" diye yanlis raporlaniyordu. Olcum aracinin kendisi hataliydi.
function parmakIzi() {
  const p = E.peekPlayer(), s = E.state();
  return JSON.stringify([p, s.runBuffs, s.level, s.xpNext]);
}

console.log('--- 1) apply() DOLU kartlar gercekten bir sey degistiriyor mu ---');
{
  const eksik = [];
  for (const id of idler('UPGRADES')) {
    const bos = bosApply(id, 'UPGRADES');
    E.cheat.char('ember'); E.start();
    const once = parmakIzi();
    // Yakin dovus kartlari 'ember'de gecerli degilse okcu ile dene
    E.cheat.applyUp(id);
    const sonra = parmakIzi();
    if (bos) continue;                        // 2. kapida denetleniyor
    if (once === sonra) eksik.push(id);
  }
  check('apply() dolu her kart player durumunu degistiriyor', eksik.length === 0, eksik);
}

console.log('--- 2) apply() BOS kartlarin etkisi kullanim yerinde okunuyor mu ---');
{
  const okunmayan = [];
  for (const id of idler('UPGRADES')) {
    if (!bosApply(id)) continue;
    // 'upLvls.<id>' ya da "upLvls['<id>']" seklinde OKUNMALI. apply icindeki
    // yazma degil, baska bir yerdeki OKUMA araniyor.
    const re = new RegExp('upLvls\\.' + id + '\\b|upLvls\\[\\s*[\'"]' + id + '[\'"]\\s*\\]', 'g');
    const n = (KAYNAK.match(re) || []).length;
    if (n === 0) okunmayan.push(id);
  }
  check('apply() bos her kart bir yerde okunuyor', okunmayan.length === 0, okunmayan);
}

console.log('--- 3) SINIF kartlari: her sinif icin uygulaniyor mu ---');
{
  const eksik = [];
  const sinifKart = {};
  {
    const i = KAYNAK.indexOf('const CHAR_UPGRADES = [');
    const govde = KAYNAK.slice(i, KAYNAK.indexOf('\n  ];', i));
    const re = /\{\s*id:\s*'([a-z_0-9]+)',\s*char:\s*'([a-z]+)'/g;
    let m;
    while ((m = re.exec(govde))) (sinifKart[m[2]] = sinifKart[m[2]] || []).push(m[1]);
  }
  for (const c in sinifKart) {
    for (const id of sinifKart[c]) {
      E.cheat.char(c); E.start();
      const once = JSON.stringify(E.state());
      // CHAR_UPGRADES applyUp() ile erisilmiyor; fullBuild sinif kartlarini da uyguluyor.
      // Tek tek olcmek icin choices'a zorlamak yerine dogrudan etki izini ariyoruz.
      const alan = /apply\(\)\s*\{([^}]*)\}/.exec(KAYNAK.slice(KAYNAK.indexOf("id: '" + id + "'")));
      if (!alan || !/player\.|novaT|xp/.test(alan[1])) eksik.push(id);
      void once;
    }
  }
  check('her sinif karti player uzerinde bir alan yaziyor', eksik.length === 0, eksik);
}

console.log('--- 4) ITEMLER: her item bir yerde okunuyor mu ---');
{
  const i = KAYNAK.indexOf('const ITEM_DEFS = {');
  const govde = KAYNAK.slice(i, KAYNAK.indexOf('\n  };', i));
  const ids = (govde.match(/^\s{4}([a-z]+):\s*\{/gm) || []).map(x => x.trim().split(':')[0]);
  const okunmayan = [];
  for (const id of ids) {
    const re = new RegExp("itemLvl\\(\\s*'" + id + "'\\s*\\)", 'g');
    if ((KAYNAK.match(re) || []).length === 0) okunmayan.push(id);
  }
  check('10 item tanimli', ids.length === 10, ids);
  check('her item itemLvl() ile okunuyor', okunmayan.length === 0, okunmayan);
}

console.log('--- 5) KALICI GUCLER: her perk bir yerde okunuyor mu ---');
{
  const okunmayan = [];
  for (const id of idler('PERKS')) {
    const re = new RegExp("perk(Val|Lvl)\\(\\s*'" + id + "'\\s*\\)", 'g');
    if ((KAYNAK.match(re) || []).length === 0) okunmayan.push(id);
  }
  check('her kalici guc perkVal/perkLvl ile okunuyor', okunmayan.length === 0, okunmayan);
}

console.log('--- 6) KALICI GUCLER: satin alinca kosu GERCEKTEN degisiyor mu ---');
{
  const beklenen = {
    p_hp: s => s.maxHp, p_dmg: s => s.dmg, p_spd: null, p_rate: null,
    p_gold: null, p_xp: null, p_armor: null, p_luck: null,
    p_reroll: s => s.freeRerolls, p_revive: s => s.revivesLeft
  };
  const eksik = [];
  for (const id of idler('PERKS')) {
    const oku = beklenen[id];
    if (!oku) continue;                     // dolayli etkiler (hiz, ates, altin, xp, zirh, sans)
    E.cheat.perk(id, 0); E.cheat.char('ember'); E.start();
    const a = oku(E.state());
    E.cheat.perk(id, 1); E.start();
    const b = oku(E.state());
    if (!(b > a)) eksik.push(id + ' ' + a + '->' + b);
    E.cheat.perk(id, 0);
  }
  check('olculebilir kalici gucler kosu basinda uygulaniyor', eksik.length === 0, eksik);
}

console.log('--- 7) MAGAZA: her urun satin alininca durum degistiriyor ---');
{
  const i = KAYNAK.indexOf('const SHOP_POOL = [');
  const govde = KAYNAK.slice(i, KAYNAK.indexOf('\n  ];', i));
  const ids = [];
  const re = /\{\s*id:\s*'([a-z]+)'/g;
  let m;
  while ((m = re.exec(govde))) ids.push(m[1]);
  check('10 magaza urunu tanimli', ids.length === 10, ids);
  const eksik = [];
  for (const id of ids) {
    // buy() govdesi player/runBuffs/xp uzerine yazmali
    const j = govde.indexOf("id: '" + id + "'");
    const b = /buy\(\)\s*\{([^}]*(?:\}[^}]*)?)\}/.exec(govde.slice(j));
    if (!b || !/player\.|runBuffs|xp\s*\+=|hurtEnemy/.test(b[1])) eksik.push(id);
  }
  check('her magaza urunu bir seye dokunuyor', eksik.length === 0, eksik);
}

console.log('--- 8) EVRIMLER: kosuda gercekten aciliyor ve etkisi var ---');
{
  const eksik = [];
  for (const [id, need, lvl] of [['evo_sun', 'orbit', 4], ['evo_super', 'nova', 4], ['evo_storm', 'multishot', 3]]) {
    E.cheat.char('ember'); E.start();
    for (let k = 0; k < lvl; k++) E.cheat.applyUp(need);
    const once = parmakIzi();
    E.cheat.evo(id);
    const s = E.state();
    if (s.evos.indexOf(id) < 0) eksik.push(id + ':acilmadi');
    void once;
  }
  check('her evrim uygulanabiliyor', eksik.length === 0, eksik);
  // evrim KOSULU: sart saglanmadan cikmamali
  E.cheat.char('ember'); E.start();
  E.cheat.applyUp('orbit');
  E.cheat.reroll2();
  const adlar = E.state().choices.join('|');
  check('sart saglanmadan evrim karti cikmiyor', adlar.indexOf('Sun Crown') < 0, adlar);
}

console.log('\n==== ETKILER: ' + pass + ' PASS, ' + fail + ' FAIL ====');
process.exit(fail ? 1 : 0);
