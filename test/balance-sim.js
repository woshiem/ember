// EMBER denge simulasyonu — kiting yapan + akilli kart secen bir bot ile
// gercek bir kosuyu oynar, ilerlemeyi raporlar. "15'te tikaniyorum" sorununu olcer.
const fs = require('fs');
global.devicePixelRatio = 1; global.innerWidth = 1280; global.innerHeight = 720;
global.requestAnimationFrame = () => 0;
if (typeof performance === 'undefined') global.performance = { now: () => Date.now() };
const storage = {};
global.localStorage = { getItem: k => (k in storage ? storage[k] : null), setItem: (k, v) => { storage[k] = String(v); }, removeItem: k => { delete storage[k]; } };
function makeCtx(c) { return new Proxy({}, { get(t, p) { if (p === 'measureText') return () => ({ width: 10 }); if (p === 'createRadialGradient' || p === 'createLinearGradient') return () => ({ addColorStop() {} }); if (p === 'canvas') return c; if (p in t) return t[p]; return () => {}; }, set(t, p, v) { t[p] = v; return true; } }); }
function makeCanvas() { const c = { width: 300, height: 150, style: {}, addEventListener() {}, toDataURL: () => 'data:,' }; c.getContext = () => makeCtx(c); return c; }
const gc = makeCanvas();
const wl = {};
global.addEventListener = (t, f) => { (wl[t] = wl[t] || []).push(f); };
global.removeEventListener = () => {};
global.dispatchEvent = ev => { (wl[ev.type] || []).forEach(f => f(ev)); return true; };
global.Event = class { constructor(t) { this.type = t; } preventDefault() {} };
global.KeyboardEvent = class { constructor(t, o = {}) { this.type = t; Object.assign(this, o); } preventDefault() {} };
global.AudioContext = class { constructor() { this.state = 'running'; this.currentTime = 0; this.destination = {}; } resume() {} createOscillator() { return { type: '', frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {}, start() {}, stop() {} }; } createGain() { return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} }; } };
global.document = { getElementById: () => gc, createElement: () => makeCanvas(), fonts: { load() {}, check() { return true; }, ready: Promise.resolve(), forEach() {} }, styleSheets: [], addEventListener() {}, hidden: false };
global.Image = class { set src(v) {} };
global.window = globalThis;
eval(fs.readFileSync(__dirname + '/../main.js', 'utf8'));
const E = global.__ember;

// oncelikli kart secimi (guc fantezisi build'i)
const PRIORITY = ['damage', 'multishot', 'firerate', 'orbit', 'nova', 'crit', 'pierce', 'maxhp', 'regen', 'magnet', 'speed', 'wisdom', 'evo_sun', 'evo_super', 'evo_storm'];
function pickBest(choices) {
  for (const want of PRIORITY) { const i = choices.findIndex(c => c.toLowerCase().includes(want) || nameMap(want) === c); if (i >= 0) return i; }
  return 0;
}
function nameMap(id) { return ({ damage: 'Kor Gücü', multishot: 'Çatal Alev', firerate: 'Hızlı Kıvılcım', orbit: 'Alev Yörüngesi', nova: 'Nova Patlaması', crit: 'Öz Kıvılcım', pierce: 'Delici Altın', maxhp: 'Öz Alev', regen: 'Küllerden Doğuş', magnet: 'Kor Çekimi', speed: 'Rüzgârın Nefesi', wisdom: 'Bilgelik', evo_sun: 'Güneş Tacı', evo_super: 'Süpernova', evo_storm: 'Kıvılcım Fırtınası' })[id] || id; }

function held(dir) { // WASD tut
  for (const k of ['w', 'a', 's', 'd']) global.dispatchEvent(new KeyboardEvent(dir[k] ? 'keydown' : 'keyup', { key: k }));
}

function run(diff) {
  E.cheat.char('ember'); E.cheat.diff(diff); E.start();
  let bought = 0, shopVisits = 0;
  for (let frame = 0; frame < 60 * 60 * 8; frame++) {   // en fazla 8 dk
    const s = E.state();
    if (s.state === 'over') return { level: s.level, time: s.time, kills: s.kills, hp: 0, bought, shopVisits, bosses: s.bossesKilled };
    if (s.state === 'upgrade') { E.choose(pickBest(s.choices)); bought++; continue; }
    if (s.state === 'shop') {
      shopVisits++;
      for (let bi = 0; bi < 4; bi++) { if (E.state().state !== 'shop') break; E.cheat.buyShop(bi); }   // uygun olanlari al
      global.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); global.dispatchEvent(new KeyboardEvent('keyup', { key: 'Escape' }));  // kapat
      continue;
    }
    if (s.state === 'itemswap') { global.dispatchEvent(new KeyboardEvent('keydown', { key: '1' })); global.dispatchEvent(new KeyboardEvent('keyup', { key: '1' })); continue; }
    if (s.state !== 'play') break;
    // kiting: en yakin dusmandan kac (peek ile)
    const en = E.peek().filter(e => !e.boss && e.type !== 'statue');
    // oyuncu konumu: state'te yok; peek dusman konumu da yok — basit dairesel strafe
    const t = frame / 60;
    held({ d: Math.sin(t * 1.3) > 0, a: Math.sin(t * 1.3) <= 0, w: Math.cos(t * 1.1) > 0, s: Math.cos(t * 1.1) <= 0 });
    E.step(1, 1 / 60);
  }
  const s = E.state();
  return { level: s.level, time: s.time, kills: s.kills, hp: s.hp, bought, shopVisits, bosses: s.bossesKilled, survived: true };
}

for (const d of ['normal', 'hard']) {
  const r = run(d);
  console.log(`[${d}]  seviye ${r.level}  ·  sure ${Math.floor(r.time / 60)}:${String(Math.floor(r.time % 60)).padStart(2, '0')}  ·  ${r.kills} kesim  ·  ${r.bosses} boss  ·  ${r.bought} kart  ·  ${r.shopVisits} magaza  ·  ${r.survived ? 'HAYATTA (8dk siniri)' : 'oldu'}`);
}
process.exit(0);
