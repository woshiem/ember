/* EMBER — juicy arcade survivor
   Sıcak bir köz, karanlıkta sönmemeye çalışıyor.
   Meta: profil, skinler (Kor para birimi), aktif yetenekler (Q/E), yerel sıralama, ayarlar. */
(() => {
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  let W = 0, H = 0, bgGrad = null, neb = null, bgCache = null;
  const DPR = Math.min(2, window.devicePixelRatio || 1);
  const TAU = Math.PI * 2;
  // Surum: menude gorunur, hata bildiriminde ise yarar. TEK yerde dursun —
  // uc ayri yerde elle yaziliydi ve guncellenmeyi unutuyordu.
  const VERSION = '1.3.0';

  // Canvas fontu DOM gibi otomatik yüklenmez — gömülü Russo One'ı açıkça tetikle.
  try {
    if (document.fonts && document.fonts.load) {
      document.fonts.load('16px "Russo One"');
      document.fonts.load('700 24px "Russo One"');
    }
  } catch (e) {}

  // ---- opsiyonel görsel varlıklar: assets/img/<ad>.png varsa kullanılır, yoksa prosedürel çizim.
  // ÇOK KARELİ (frame) animasyon: <ad>_1.png, <ad>_2.png ... varsa kareler sırayla oynatılır
  // (gerçek animasyon). Tek <ad>.png varsa kod ile canlandırma (nefes/zıplama) uygulanır.
  const IMG = {};      // tek kare (ya da 1. kare)
  const IMGF = {};     // { ad: [im1, im2, ...] } — çok kareli animasyon
  // Uzantı zinciri: png → jpg → svg. JPEG'in alfası olmadığı için SADECE tam-kare
  // arka plan gibi şeffaflık istemeyen görsellerde kullanılır (bg.jpg ~7x daha küçük);
  // karakter/düşman/ikon her zaman PNG kalmalı.
  const IMG_EXT = ['.png', '.jpg', '.svg'];
  // ---- COK KARELI ANIMASYONU OLAN ADLAR ------------------------------------
  // OLCULDU (tarayici ag paneli): her acilista 82 ISTEK 404 donuyordu —
  // 81 tanesi '<ad>_1.png' (hicbir varliğin cok kareli surumu YOK), 1 tanesi
  // 'bg.png' (biz bg.jpg gonderiyoruz). Konsol kipkirmizi aciliyor ve gercek
  // varliklar bu 82 gidis-donusun arkasinda bekliyordu.
  // Kare denemesi artik KOR DEGIL: yalnizca bu listedeki adlar icin yapilir.
  // Bir varliga animasyon eklerken (ornegin chaser_1.png, chaser_2.png)
  // adini BURAYA da yaz — yoksa kareler yuklenmez.
  const FRAME_ANIM = [];
  // Uzantisi BILINEN varliklar: 'ad.uzanti' seklinde yazilirsa zincir denenmez.
  function loadImg(ad, k) {
    if (typeof Image === 'undefined') return;
    // 'bg.jpg' gibi tam ad verildiyse uzanti zinciri atlanir (bos istek yok).
    const nokta = ad.lastIndexOf('.');
    if (nokta > 0) {
      const isim = ad.slice(0, nokta);
      try {
        const im = new Image();
        im.onload = () => { IMG[isim] = im; };
        im.onerror = () => {};
        im.src = 'assets/img/' + ad;
      } catch (e) {}
      if (FRAME_ANIM.indexOf(isim) >= 0) loadFrames(isim);
      return;
    }
    const name = ad;
    k = k || 0;
    if (k >= IMG_EXT.length) return;
    try {
      const im = new Image();
      im.onload = () => { IMG[name] = im; };
      im.onerror = () => loadImg(name, k + 1);
      im.src = 'assets/img/' + name + IMG_EXT[k];
    } catch (e) {}
    if (k === 0 && FRAME_ANIM.indexOf(name) >= 0) loadFrames(name);
  }
  function loadFrames(name, i) {
    if (typeof Image === 'undefined') return;
    i = i || 1;
    if (i > 8) return;                                   // en fazla 8 kare
    try {
      const im = new Image();
      im.onload = () => { (IMGF[name] = IMGF[name] || [])[i - 1] = im; loadFrames(name, i + 1); };  // sonrakini dene
      im.onerror = () => {};                             // yoksa dur
      im.src = 'assets/img/' + name + '_' + i + '.png';
    } catch (e) {}
  }
  // t anına göre geçerli kare (çok kareliyse döner, değilse tek görsel); yoksa null
  // 2 kare = yumuşak zıplama temposu (5fps), 3+ kare = akıcı döngü (8fps)
  // ---- SPRITE OLCEK ONBELLEGI --------------------------------------------
  // Kaynak PNG'ler ~300x320. Oyunda 20-90 px cizilyorlar. Her karede buyuk
  // goruntuyu kucultmek pahali; bir kez kova boyutuna kucultup saklamak ucuz.
  const SPR_CACHE = new Map();
  let SPR_ON = true;                                   // A/B olcumu icin kapatilabilir
  // DENGE ÖLÇÜMÜ: açıkken her düşmanın doğum→ölüm süresi tipe göre biriktirilir.
  // Üretimde null; tek maliyeti spawn ve ölüm başına bir null kontrolü.
  let OMUR = null;
  function spriteFor(im, wantW) {
    if (!SPR_ON || !im || !im.width || !(wantW > 0)) return im;
    if (im.width <= 96) return im;                     // zaten kucuk
    // 2'nin kuvveti kova: 32/64/128/256 (kaynagi asma)
    let b = 32;
    while (b < wantW && b < im.width) b *= 2;
    if (b >= im.width) return im;
    // NOT: kovaya bir kademe PAY VERME denendi (b*2). Kaynak yine cok buyuk
    // kaliyor ve her kare ciddi bir kucultme yapiliyordu — kazanci yiyordu.
    const key = (im.__sid || (im.__sid = ++SPR_CACHE.seq)) + '|' + b;
    let c = SPR_CACHE.get(key);
    if (c) return c;
    c = document.createElement('canvas');
    c.width = b; c.height = Math.max(1, Math.round(b * im.height / im.width));
    const g = c.getContext('2d');
    g.imageSmoothingQuality = 'high';
    try { g.drawImage(im, 0, 0, c.width, c.height); } catch (e) { return im; }
    SPR_CACHE.set(key, c);
    return c;
  }
  SPR_CACHE.seq = 0;
  function curFrame(name, t) {
    const fr = IMGF[name];
    if (fr && fr.length > 1) {
      const fps = fr.length === 2 ? 5 : 8;
      const idx = Math.floor(t * fps) % fr.length;
      return { im: fr[idx], anim: true, idx, n: fr.length, ph: (t * fps) % 1 };
    }
    if (IMG[name]) return { im: IMG[name], anim: false, idx: 0, n: 1, ph: 0 };
    return null;
  }
  // İKİ GÖRSEL / KARAKTER:
  //   <id>.png         → OYUN İÇİ. Silahsız versiyon (yay/kılıç/eldiven yok) — silahı kod çiziyor
  //                      (drawWeapon: savurma, yay gerdirme, yumruk atma animasyonlu).
  //   <id>_portre.png  → KARAKTER SEÇME ekranı. Silahını tutan poz. Yoksa <id>.png'ye düşer.
  // PRELOAD LIST — only files we actually ship, so no 404s on startup.
  // Alternate names are still supported at draw time (enemy_<type>.png, plain boss
  // names, statue→gravestone) — they are simply not preloaded.
  // NOTE: forEach(loadImg) would pass the INDEX as the 2nd argument and break the
  // extension chain (png→jpg→svg). Always wrap it.
  [
   'ember', 'archer', 'sword', 'brawler', 'doctor',   // characters (in-game, weaponless)
   'archer_portre', 'brawler_portre', 'doctor_portre', 'ember_portre', 'sword_portre',   // character-select portraits (armed)
   'boss_chaos', 'boss_crystal', 'boss_eye', 'boss_golem', 'boss_shadow',   // bosses
   'chaser', 'dart', 'brute', 'spitter', 'elite', 'splitter',   // enemies
   'swarm', 'bomber', 'healer', 'juggernaut', 'charger', 'summoner',
   'treasure', 'wraith', 'reaper',
   'merchant', 'gravestone', 'challenge', 'motes', 'heart', 'chest',   // world objects
   'damage', 'firerate', 'multishot', 'pierce', 'orbit', 'nova',   // upgrade card icons
   'speed', 'maxhp', 'magnet', 'regen', 'crit', 'lifesteal',
   'bigshot', 'homing', 'cdr', 'thorns', 'luck', 'curse',
   'wisdom', 'greed',
   'fheart', 'frost', 'blood', 'wind', 'shell', 'sdust',   // run item icons
   'venom', 'lucky', 'phoenix', 'swift',
   'flash', 'ghost', 'barrier', 'stasis', 'shock', 'vortex',   // ability + power-up icons
   'decoy', 'freeze', 'haste', 'invuln', 'rage', 'gold',
   'nuke',
   'logo', 'bg.jpg'   // branding — bg UZANTISIYLA: bg.png yok, bos 404 atilmasin
  ].forEach(n => loadImg(n));   // DİKKAT: forEach(loadImg) 2. argümana İNDEKSİ geçer → uzantı zincirini kırar

  // ---- UI teması: enerjik arcade/rogue-lite. Lacivert YOK; koyu kömür grisi zemin +
  // canlı kor vurguları (neon turuncu → altın sarısı). Kart nadirlikleri ayrı renklerde.
  const THEME = {
    acc1: '#ff7a1e', acc2: '#ffcf3a',                    // vurgu gradyanı (neon turuncu → altın)
    hot: '#ff3d2e',                                      // sıcak kırmızı (tehlike/kritik)
    panelTop: 'rgba(30,29,27,0.96)', panelMid: 'rgba(20,19,18,0.94)', panelBot: 'rgba(12,11,10,0.96)',
    btnTop: 'rgba(46,43,40,0.95)', btnBot: 'rgba(26,24,22,0.95)',
    btnTopHover: 'rgba(72,60,44,0.98)', btnBotHover: 'rgba(42,34,26,0.98)'
  };
  // kart nadirlik renkleri: gri → mavi → mor → altın
  const RARITY = {
    common:   { name: 'COMMON',  color: '#9aa0a6' },
    rare:     { name: 'RARE',   color: '#4aa8ff' },
    epic:     { name: 'EPIC',    color: '#b06aff' },
    legendary:{ name: 'LEGENDARY',  color: '#ffcf3a' }
  };
  // bir kartın nadirliği: evrim=efsane, sınıf kartı=epik, item geliştirme=nadir, diğer=yaygın
  function rarityOf(u) {
    if (!u) return RARITY.common;
    if (u.evo) return RARITY.legendary;
    if (u.char) return RARITY.epic;
    if (u.item) return RARITY.rare;
    if (u.max >= 7) return RARITY.rare;
    return RARITY.common;
  }
  function accGrad(x0, y0, x1, y1) {
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    g.addColorStop(0, THEME.acc1); g.addColorStop(1, THEME.acc2);
    return g;
  }

  // ---- helpers
  const rand = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const dist2 = (ax, ay, bx, by) => { const dx = ax - bx, dy = ay - by; return dx * dx + dy * dy; };

  function resize() {
    W = window.innerWidth; H = window.innerHeight;
    canvas.width = W * DPR; canvas.height = H * DPR;
    canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    bgGrad = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.2, W / 2, H / 2, Math.max(W, H) * 0.75);
    bgGrad.addColorStop(0, 'rgba(5,6,10,0.30)');
    bgGrad.addColorStop(1, 'rgba(2,3,6,0.45)');
    bgCache = null;                      // olcu degisti: arka plan onbellegi yeniden uretilecek
    // faint nebula, pre-rendered once.
    // NOT: gecersiz olcude nebula SILINMIYOR — eskiden siliniyordu ve pencere
    // bir an kuculunce arka plan kalici olarak duzlesiyordu.
    if (W < 2 || H < 2) return;
    neb = document.createElement('canvas');
    neb.width = W; neb.height = H;
    const g = neb.getContext('2d');
    const blobs = [[0.2, 0.3, 0.5, '#1a2547'], [0.8, 0.7, 0.55, '#241a3d'], [0.65, 0.15, 0.4, '#12253d'], [0.3, 0.85, 0.45, '#2b1a33']];
    for (const [bx, by, br, c] of blobs) {
      const r = Math.max(W, H) * br;
      const rg = g.createRadialGradient(W * bx, H * by, 0, W * bx, H * by, r);
      rg.addColorStop(0, c); rg.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = rg; g.fillRect(0, 0, W, H);
    }
  }
  window.addEventListener('resize', resize);
  resize();

  // =====================================================================
  // META (kalıcı profil verisi)
  // =====================================================================
  // AURA kozmetikleri — karakterin ARKASINDAKİ ışık deseni (karakteri değiştirmez).
  // Eski "şekil" skinleri (yıldız/kristal vektör karakter) kaldırıldı; artık hepsi aura.
  const SHAPES = [
    { id: 'ember',  name: 'Ember Ring', price: 0,   desc: 'A warm pulsing halo' },
    { id: 'ring',   name: 'Orbit',      price: 430, desc: 'Three embers circling you' },
    { id: 'comet',  name: 'Comet',      price: 680, desc: 'A flame trail behind you' },
    { id: 'runes',  name: 'Runes',      price: 1000, desc: 'Ancient runes orbiting you' }
  ];
  // ── KALICI GÜÇLENDİRMELER (meta ilerleme) — Megabonk/VS'in en önemli eksik parçasıydı:
  // her koşu bir öncekinden biraz daha iyi başlasın diye altınla KALICI güç satın alınır.
  // Fiyat her seviyede artar; etkiler koşu başında applyChar sonrası uygulanır.
  const PERKS = [
    { id: 'p_hp',    name: 'Thick Shell',   color: '#ff7a9a', max: 8, base: 420, desc: 'Starting health +12',        val: 12,   unit: 'hp' },
    { id: 'p_dmg',   name: 'Sharp Ember',    color: '#ffb347', max: 8, base: 520, desc: 'All damage +4%',             val: 0.04, unit: '%' },
    { id: 'p_spd',   name: 'Light Feet',    color: '#7bf5ff', max: 5, base: 480, desc: 'Move speed +3%',          val: 0.03, unit: '%' },
    { id: 'p_rate',  name: 'Quick Hands',      color: '#c9a7ff', max: 6, base: 580, desc: 'Fire rate +3%',             val: 0.03, unit: '%' },
    { id: 'p_gold',  name: 'Greedy Soul',   color: '#ffd700', max: 6, base: 460, desc: 'Gold gained +8%',       val: 0.08, unit: '%' },
    { id: 'p_xp',    name: 'Wise Ember',     color: '#7bffce', max: 6, base: 540, desc: 'XP gained +6%',          val: 0.06, unit: '%' },
    { id: 'p_armor', name: 'Ash Skin',    color: '#c9d4e8', max: 5, base: 680, desc: 'Damage taken -3%',           val: 0.03, unit: '%' },
    { id: 'p_luck',  name: 'Lucky Ember',   color: '#a0ff6f', max: 5, base: 620, desc: 'Loot chance +10%',        val: 0.10, unit: '%' },
    { id: 'p_reroll',name: 'Second Sight',  color: '#7bd8ff', max: 3, base: 850, desc: '+1 free card reroll per run', val: 1, unit: 'x' },
    { id: 'p_revive',name: 'Rise From Ash', color: '#ff5a4a', max: 1, base: 3200, desc: 'Revive once per run at 50% health', val: 1, unit: 'x' }
  ];
  // perksOff: oyuncu kalıcı güçleri KAPATABİLİR (saf/zorlu koşu için)
  const perkLvl = (id) => (meta.perksOff ? 0 : (meta.perks && meta.perks[id]) || 0);
  const perkOwned = (id) => (meta.perks && meta.perks[id]) || 0;
  const perkVal = (id) => perkLvl(id) * (PERKS.find(p => p.id === id) || { val: 0 }).val;
  const perkCost = (p) => Math.round(p.base * Math.pow(1.7, perkOwned(p.id)) / 10) * 10;
  const COLORS = [
    { c: '#ffb347', name: 'Classic Gold', price: 0 },
    { c: '#7bd8ff', name: 'Frost',      price: 260 },
    { c: '#8aff7b', name: 'Venom',      price: 260 },
    { c: '#c9a7ff', name: 'Shadow',     price: 340 },
    { c: '#ff5a5a', name: 'Crimson',    price: 340 },
    { c: '#ffd700', name: 'Gilded',     price: 850 }
  ];
  const SKILL_DEFS = {
    flash:   { name: 'Blink',         cd: 9,  price: 0,   color: '#ffe9a8', desc: 'Instantly teleport the way you are moving.' },
    ghost:   { name: 'Wind Form',     cd: 16, price: 0,   color: '#7bf5ff', desc: 'Speed up for 4s, leaving a burning trail.' },
    barrier: { name: 'Ember Guard',   cd: 24, price: 520, color: '#fff3d6', desc: 'Take no damage for 2.5s.' },
    stasis:  { name: 'Time Freeze',   cd: 28, price: 680, color: '#9fd0ff', desc: 'All enemies freeze for 3s.' },
    shock:   { name: 'Shockwave',     cd: 12, price: 430, color: '#c9a7ff', desc: 'Blast a damaging knockback wave around you.' },
    vortex:  { name: 'Black Hole',    cd: 26, price: 850, color: '#b388ff', desc: 'Pull enemies in for 2s, then detonate.' },
    decoy:   { name: 'Ash Effigy',    cd: 20, price: 600, color: '#ff9a5a', desc: 'Drop a decoy that lures enemies, then explodes.' }
  };
  // ---- karakterler (sınıflar)
  const CHARS = [
    { id: 'ember',   name: 'Ember',        atk: 'spark', icon: '#ffb347', desc: 'Balanced starting spirit. Throws sparks.', unlock: null, mods: {} },
    { id: 'archer',  name: 'Archer',       atk: 'arrow', icon: '#8aff7b', desc: 'Long-range piercing arrows. Strong but slow.', unlock: null, mods: { dmg: 1.45, rate: 1.12, bspd: 720, blife: 2.2, pierce: 1, hp: 105 } },
    { id: 'sword',   name: 'Blademaster',  atk: 'sword', icon: '#bfe4ff', desc: 'Wide melee sword arc — mows down crowds in one swing.', unlock: null, mods: { dmg: 1.5, rate: 1.6, hp: 115 } },
    { id: 'brawler', name: 'Brawler',      atk: 'punch', icon: '#ff8a5a', desc: 'Huge point-blank fist damage. Armored and tanky.', unlock: { lvl: 15, gold: 1800 }, mods: { dmg: 2.3, rate: 1.35, hp: 150, armor: 0.25, spd: 0.92 } },
    { id: 'doctor',  name: 'Medic',        atk: 'orb',   icon: '#7bffce', desc: 'Constantly regenerates and steals health on hit.', unlock: { lvl: 25, gold: 3000 }, mods: { dmg: 0.8, regen: 2, ls: 0.06 } }
  ];
  const charDef = () => CHARS.find(c => c.id === meta.selChar) || CHARS[0];

  // ---- itemler (koşu içi, 3 yuva, sv 1-5)
  const ITEM_DEFS = {
    fheart: { name: 'Flame Heart', color: '#ff7a4a', desc: 'All damage +12% /lv' },
    frost:  { name: 'Frost Charm', color: '#7bd8ff', desc: 'Enemies slowed 6% /lv' },
    blood:  { name: 'Blood Ring',  color: '#ff5a7a', desc: 'Lifesteal +2% /lv' },
    wind:   { name: 'Wind Chime',  color: '#7bf5ff', desc: 'Move speed +8% /lv' },
    shell:  { name: 'Stone Hide',  color: '#c8b89a', desc: 'Damage taken -7% /lv' },
    sdust:  { name: 'Star Dust',   color: '#ffe9a8', desc: 'XP gained +12% /lv' },
    venom:  { name: 'Venom Fang',  color: '#a0ff6f', desc: 'All damage +6% /lv' },
    lucky:  { name: 'Lucky Shoe',  color: '#ffd700', desc: 'Loot/power-up chance +8% /lv' },
    phoenix:{ name: 'Undying Coal',color: '#ff9a5a', desc: '+0.6 health per second /lv' },
    swift:  { name: 'Quicksilver', color: '#bfe4ff', desc: 'Fire rate +5% /lv' }
  };
  const itemLvl = id => { const it = runItems ? runItems.find(i => i.id === id) : null; return it ? it.lvl : 0; };

  // ---- başarımlar
  // BASARIMLAR. `gold` = acilinca kasaya yazilan odul (zorluga gore).
  // Uzun vadeli olanlar (toplam sure / toplam kesim / kosu sayisi) BILEREK var:
  // eskiden 12 basarimin hepsi tek kosuda aciliyordu ve hedef diye bir sey kalmiyordu.
  const ACH = [
    { id: 'first',    name: 'First Spark',      desc: 'Get your first kill',            gold: 50 },
    { id: 'k100',     name: 'Centurion',        desc: '100 kills in one run',           gold: 100 },
    { id: 'boss1',    name: 'Giant Slayer',     desc: 'Defeat your first boss',         gold: 100 },
    { id: 'items3',   name: 'Collector',        desc: 'Fill all 3 item slots',          gold: 100 },
    { id: 'skin1',    name: 'Stylist',          desc: 'Buy a cosmetic',                 gold: 100 },
    { id: 'combo15',  name: 'Combo Master',     desc: 'Reach a x15 combo',              gold: 150 },
    { id: 'statue5',  name: 'Monolith Breaker', desc: 'Break 5 monoliths total',        gold: 200 },
    { id: 'rich',     name: 'Gold Baron',       desc: 'Bank 2000 gold total',           gold: 200 },
    { id: 'boss5',    name: 'Boss Nightmare',   desc: 'Defeat 5 bosses total',          gold: 250 },
    { id: 'lvl20',    name: 'Ascendant',        desc: 'Reach level 20 in one run',      gold: 250 },
    { id: 'min10',    name: 'Survivor',         desc: 'Last 10 minutes in one run',     gold: 300 },
    { id: 'play60',   name: 'Ember Keeper',     desc: 'Play 60 minutes total',          gold: 400 },
    { id: 'games50',  name: 'Persistent',       desc: 'Play 50 runs',                   gold: 700 },
    { id: 'lvl40',    name: 'Transcendent',     desc: 'Reach level 40 in one run',      gold: 700 },
    { id: 'allchar',  name: 'Five Souls',       desc: 'Unlock every character',         gold: 800 },
    { id: 'min15',    name: 'Ashwalker',        desc: 'Last 15 minutes in one run',     gold: 800 },
    { id: 'kills10k', name: 'Reaper of Ash',    desc: '10,000 kills total',             gold: 900 },
    { id: 'min20',    name: 'Legend of Ash',    desc: 'Last 20 minutes in one run',     gold: 1800 },
    { id: 'play600',  name: 'Eternal Flame',    desc: 'Play 600 minutes total',         gold: 1800 },
    { id: 'games250', name: 'Obsessed',         desc: 'Play 250 runs',                  gold: 2500 },
    { id: 'play1000', name: 'Undying',          desc: 'Play 1000 minutes total',        gold: 3000 },
    { id: 'kills100k',name: 'Extinction',       desc: '100,000 kills total',            gold: 3500 }
  ];
  function unlockAch(id) {
    if (!meta.ach) meta.ach = {};
    if (meta.ach[id]) return;
    meta.ach[id] = Date.now();
    const a = ACH.find(x => x.id === id);
    // ODUL: basarimlar artik altin veriyor (zorluga gore 50-3500).
    if (a && a.gold) meta.gold += a.gold;
    saveMeta();   // tek yazma yeter (once ikisi ayri ayri yaziyordu)
    toast('🏆 ' + tr('Achievement') + ': ' + tr(a ? a.name : id) + (a && a.gold ? '  +' + a.gold : ''), true); SFX.lvl();
  }

  // Kayit surumu. Bir alanin ANLAMI degisirse burayi artir ve onar() icine
  // gecisi yaz — boylece eski kayitlar sessizce bozulmaz.
  const SAVE_VERSION = 2;
  const META_DEFAULT = () => ({
    name: 'Player', gold: 0,
    chars: ['ember', 'archer', 'sword'], selChar: 'ember', charStats: {},
    ach: {}, counters: { bosses: 0, statues: 0 },
    shapes: ['ember'], colors: ['#ffb347'], perks: {}, perksOff: false,
    skin: { shape: 'ember', color: '#ffb347' },
    skills: ['flash', 'ghost'], loadout: ['flash', 'ghost'],
    settings: { master: 0.8, music: 0.5, shake: true, fps: false, particles: 'medium', glow: 'high', dmgnum: true },
    stats: { play: 0, games: 0, bestScore: 0, bestTime: 0, bestLevel: 1, kills: 0 },
    board: [], daily: null, api: null, lang: null,
    v: SAVE_VERSION
  });

  // Kaydi ONARARAK yukle: tipi yanlis ya da sacma her deger varsayilana doner.
  // Bozuk bir kayit yuzunden oyunun icinde anlasilmaz sekilde bozulmasindansa,
  // o alani kaybedip calismaya devam etmek her zaman daha iyi.
  function sayi(v, varsayilan, enAz, enCok) {
    const n = Number(v);
    if (!isFinite(n)) return varsayilan;
    return clamp(Math.floor(n), enAz, enCok);
  }
  function dizi(v, varsayilan) { return Array.isArray(v) ? v.filter(x => typeof x === 'string') : varsayilan; }

  function onar(m) {
    const d = META_DEFAULT();
    m.gold = sayi(m.gold, 0, 0, 1e12);
    m.name = (typeof m.name === 'string' && m.name.trim()) ? m.name.slice(0, 16) : d.name;
    m.chars = dizi(m.chars, d.chars).filter(id => CHARS.some(c => c.id === id));
    if (!m.chars.length) m.chars = d.chars.slice();
    if (!m.chars.includes(m.selChar)) m.selChar = m.chars[0];
    m.shapes = dizi(m.shapes, d.shapes);
    m.colors = Array.isArray(m.colors) ? m.colors : d.colors;
    m.skills = dizi(m.skills, d.skills);
    m.loadout = dizi(m.loadout, d.loadout).slice(0, 2);
    m.board = Array.isArray(m.board) ? m.board.slice(0, 50) : [];
    const st = m.stats || {};
    for (const k of ['play', 'games', 'bestScore', 'bestTime', 'kills']) st[k] = sayi(st[k], 0, 0, 1e12);
    st.bestLevel = sayi(st.bestLevel, 1, 1, 9999);
    m.stats = st;
    const pk = m.perks && typeof m.perks === 'object' ? m.perks : {};
    for (const k in pk) {
      const def = PERKS.find(p => p.id === k);
      if (!def) { delete pk[k]; continue; }
      pk[k] = sayi(pk[k], 0, 0, def.max);
    }
    m.perks = pk;
    return m;
  }

  let meta = META_DEFAULT();
  try {
    let raw = localStorage.getItem('ember_meta');
    let m = null;
    try { m = JSON.parse(raw); } catch (e) { m = null; }
    // Ana kayit bozuksa YEDEGE dus — ilerleme tek bir kotu yazmayla gitmesin.
    if (!m || typeof m !== 'object') {
      try { m = JSON.parse(localStorage.getItem('ember_meta_bak')); } catch (e) { m = null; }
      if (m) console.warn('EMBER: ana kayit okunamadi, yedekten donuldu');
    }
    // ESKI PARA BIRIMI GECISI ('kor' -> 'gold') ONAR()'DAN ONCE OLMAK ZORUNDA.
    // Asagida `m.gold === undefined` diye bir kontrol vardi ama onar() m.gold'u
    // her durumda 0'a sabitliyor: kosul bir daha ASLA dogru olmuyordu, yani eski
    // surumden gelen oyuncunun tum altini sessizce siliniyordu.
    if (m && m.kor !== undefined && m.gold === undefined) m.gold = m.kor;
    if (m) m = onar(m);
    if (m) meta = Object.assign(META_DEFAULT(), m, {
      skin: Object.assign(META_DEFAULT().skin, m.skin),
      settings: Object.assign(META_DEFAULT().settings, m.settings),
      stats: Object.assign(META_DEFAULT().stats, m.stats),
      chars: Array.from(new Set(['ember', 'archer', 'sword'].concat(m.chars || []))),
      charStats: m.charStats || {},
      perks: m.perks || {}
    });
    // Eski "şekil" skinleri AURA'ya dönüştü — satın alınanlar kaybolmasın
    const SHAPE_MIGRATE = { star: 'ring', crystal: 'runes' };
    meta.shapes = Array.from(new Set((meta.shapes || ['ember']).map(id => SHAPE_MIGRATE[id] || id)));
    if (SHAPE_MIGRATE[meta.skin.shape]) meta.skin.shape = SHAPE_MIGRATE[meta.skin.shape];
    if (!SHAPES.some(sh => sh.id === meta.skin.shape)) meta.skin.shape = 'ember';
    const old = JSON.parse(localStorage.getItem('ember_best'));   // eski sürümden geçiş
    if (old && old.score > meta.stats.bestScore) { meta.stats.bestScore = old.score; meta.stats.bestTime = old.time; }
  } catch (e) {}
  // Yazmadan ONCE saglam olan halin yedegini al. Boylece bir yazma yarida
  // kalir ya da bozulursa, bir sonraki acilista yedekten donulebiliyor.
  let sonYedek = 0;
  function saveMeta() {
    try {
      const json = JSON.stringify(meta);
      const now = Date.now();
      if (now - sonYedek > 30000) {
        const eski = localStorage.getItem('ember_meta');
        if (eski) localStorage.setItem('ember_meta_bak', eski);
        sonYedek = now;
      }
      localStorage.setItem('ember_meta', json);
    } catch (e) {}
  }

  // ---- günlük görevler (özellik 2)
  const DAILY_POOL = [
    { id: 'kills150',  desc: 'Kill 150 enemies',        goal: 150, stat: 'kills',  reward: 150 },
    { id: 'level12',   desc: 'Reach level 12 in one run',  goal: 12,  stat: 'level',  reward: 120 },
    { id: 'boss2',     desc: 'Defeat 2 bosses',            goal: 2,   stat: 'bosses', reward: 200 },
    { id: 'survive5',  desc: 'Survive 5 minutes',  goal: 300, stat: 'time',   reward: 150 },
    { id: 'combo12',   desc: 'Reach a x12 combo',         goal: 12,  stat: 'combo',  reward: 130 },
    { id: 'gold200',   desc: 'Collect 200 gold in one run',  goal: 200, stat: 'goldRun',reward: 100 }
  ];
  const todayKey = () => new Date().toISOString().slice(0, 10);
  function rollDaily() {
    if (meta.daily && meta.daily.date === todayKey()) return;
    const pool = DAILY_POOL.slice();
    for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
    meta.daily = { date: todayKey(), quests: pool.slice(0, 3).map(q => ({ id: q.id, done: false, claimed: false })) };
    saveMeta();
  }
  function questProgress(q) {
    const def = DAILY_POOL.find(d => d.id === q.id);
    if (!def) return 0;
    const cur = { kills, level, bosses: bossesKilled, time, combo: comboN, goldRun }[def.stat] || 0;
    return Math.min(1, cur / def.goal);
  }
  function checkDaily() {
    // GUN DONUSU. rollDaily() yalnizca sayfa acilisinda calisiyordu: oyunu
    // acik birakan oyuncu ertesi gun hala dunun gorevlerini goruyordu (ve
    // tamamlanmis olanlar bir daha odul vermiyordu). Ayni gunse bedava.
    if (meta.daily && meta.daily.date !== todayKey()) rollDaily();
    if (!meta.daily) return;
    // KAYIT YALNIZCA DEGISIKLIKTE. Bu fonksiyon kosu boyunca saniyede iki kez
    // cagriliyor ve her seferinde saveMeta() calisiyordu: JSON.stringify(meta) +
    // senkron localStorage yazimi, artı 30 saniyede bir yedek icin ikinci bir
    // okuma+yazma. Hicbiri gerekli degildi — gorev ilerlemesi zaten canli
    // degiskenlerden okunuyor, kayda yalnizca TAMAMLANMA yazilir.
    let degisti = false;
    for (const q of meta.daily.quests) {
      if (!q.done && questProgress(q) >= 1) {
        q.done = true; degisti = true;
        const def = DAILY_POOL.find(d => d.id === q.id);
        meta.gold += def.reward; q.claimed = true;
        toast('\u2714 Daily quest! +' + def.reward + ' gold', true); SFX.lvl();
      }
    }
    if (degisti) saveMeta();
  }
  rollDaily();

  const particleMul = () => (meta.settings.particles === 'low' ? 0.5 : meta.settings.particles === 'high' ? 1.6 : 1) * perfPart();

  // =====================================================================
  // AUDIO (prosedürel)
  // =====================================================================
  let AC = null, muted = false, BUS = null;
  // Her ses dogrudan destination'a bagliydi. Bir anda 20 dusman olunce 20 testere
  // dalgasi toplanip sinyal 1.0'i asiyor ve tarayici KIRPIYOR — "bilgisayar bozuldu"
  // gibi cirtlak bir ugultu cikiyordu. Artik hepsi bir limiter'dan geciyor.
  function audioBus() {
    if (BUS || !AC) return BUS;
    try {
      const comp = AC.createDynamicsCompressor();
      comp.threshold.setValueAtTime(-18, AC.currentTime);
      comp.knee.setValueAtTime(24, AC.currentTime);
      comp.ratio.setValueAtTime(12, AC.currentTime);
      comp.attack.setValueAtTime(0.003, AC.currentTime);
      comp.release.setValueAtTime(0.22, AC.currentTime);
      const g = AC.createGain();
      g.gain.setValueAtTime(0.9, AC.currentTime);
      comp.connect(g); g.connect(AC.destination);
      BUS = comp;
    } catch (e) { BUS = AC.destination; }
    return BUS;
  }
  function unlockAudio() {
    try {
      if (!AC) AC = new (window.AudioContext || window.webkitAudioContext)();
      if (AC.state === 'suspended') AC.resume();
      audioBus();
      startMusic();
    } catch (e) {}
  }
  // prosedürel ortam müziği: pentatonik arp + bas — dosya yok, kod üretimli
  let musicStep = 0, musicTimer = null;
  function noteMusic(f, dur, type, vol) {
    if (muted || !AC || AC.state !== 'running' || vol <= 0.001) return;
    try {
      const o = AC.createOscillator(), g = AC.createGain();
      o.type = type; o.frequency.setValueAtTime(f, AC.currentTime);
      g.gain.setValueAtTime(0.0001, AC.currentTime);
      g.gain.exponentialRampToValueAtTime(vol, AC.currentTime + 0.08);
      g.gain.exponentialRampToValueAtTime(0.0001, AC.currentTime + dur);
      o.connect(g); g.connect(audioBus() || AC.destination);
      o.start(); o.stop(AC.currentTime + dur + 0.05);
    } catch (e) {}
  }
  function startMusic() {
    if (musicTimer) return;
    const seq = [0, 3, 4, 7, 4, 5, 3, 2, 0, 3, 5, 7, 9, 7, 5, 3];
    const scale = [130.81, 146.83, 155.56, 174.61, 196.0, 207.65, 233.08, 261.63, 293.66, 311.13];
    musicTimer = setInterval(() => {
      const mv = (meta.settings.music !== undefined ? meta.settings.music : 0.5) * meta.settings.master;
      if (mv <= 0.005) return;
      const f = scale[seq[musicStep % seq.length]];
      noteMusic(f, 1.3, 'triangle', 0.055 * mv);
      if (musicStep % 4 === 0) noteMusic(f / 2, 1.9, 'sine', 0.05 * mv);
      musicStep++;
    }, 480);
  }
  // Es zamanli calan ses sayisi. Tavani asinca yeni sesler DUSER — yigilma yerine
  // sessizlik, cunku yigilma kirpilmaya ve cirtlak ugultuya donuyor.
  let voices = 0;
  const VOICE_CAP = 10;
  function beep(f0, f1, dur, type, vol) {
    if (muted || !AC || AC.state !== 'running') return;
    vol *= meta.settings.master;
    if (vol <= 0.001) return;
    if (voices >= VOICE_CAP) return;
    // Ayni anda cok ses varken her birini kis: 1 ses tam, 8 ses ~yarim.
    vol *= 1 / (1 + voices * 0.11);
    try {
      const o = AC.createOscillator(), g = AC.createGain();
      o.type = type;
      o.frequency.setValueAtTime(f0, AC.currentTime);
      o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), AC.currentTime + dur);
      g.gain.setValueAtTime(vol, AC.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, AC.currentTime + dur);
      o.connect(g); g.connect(audioBus() || AC.destination);
      voices++;
      let bitti = false;
      const dus = () => { if (bitti) return; bitti = true; voices = Math.max(0, voices - 1); };
      o.onended = dus;
      // YEDEK: onended bazi durumlarda (baglam askiya alinir, cihaz degisir)
      // hic tetiklenmiyor. O zaman sayac tavanda takilip butun sesi kalici
      // olarak susturuyordu. Ses zaten dur+0.02 sn'de bitiyor.
      setTimeout(dus, (dur + 0.25) * 1000);
      o.start(); o.stop(AC.currentTime + dur + 0.02);
    } catch (e) {}
  }
  // Sik tekrarlanan sesler icin kilit: ayni ses `ms` icinde bir kez calar.
  const sfxLast = {};
  function throttled(key, ms, fn) {
    const now = (typeof performance !== 'undefined' ? performance.now() : Date.now());
    if (sfxLast[key] && now - sfxLast[key] < ms) return;
    sfxLast[key] = now; fn();
  }
  const SFX = {
    shoot() { throttled('shoot', 55, () => beep(900, 320, 0.06, 'triangle', 0.02)); },
    hit()   { throttled('hit', 45, () => beep(260, 180, 0.05, 'square', 0.025)); },
    // OLDURME sesi: okcu gibi kalabalik bicen sinifta ayni karede 10+ kez
    // caliniyordu. Kilitli + testere yerine ucgen (testere cok zengin harmonikli,
    // ust uste binince cirtlak oluyor).
    kill()  { throttled('kill', 70, () => beep(520, 90, 0.11, 'triangle', 0.05)); },
    big()   { beep(200, 40, 0.30, 'sawtooth', 0.09); },
    xp()    { throttled('xp', 60, () => beep(1250, 1650, 0.04, 'sine', 0.02)); },
    lvl()   { beep(523, 523, 0.09, 'triangle', 0.06); setTimeout(() => beep(659, 659, 0.09, 'triangle', 0.06), 90); setTimeout(() => beep(784, 1046, 0.15, 'triangle', 0.07), 180); },
    hurt()  { throttled('hurt', 120, () => beep(140, 60, 0.18, 'square', 0.08)); },
    nova()  { beep(75, 28, 0.35, 'sine', 0.11); },
    ui()    { beep(660, 990, 0.07, 'triangle', 0.045); },
    buy()   { beep(880, 1320, 0.12, 'triangle', 0.06); },
    deny()  { beep(200, 140, 0.12, 'square', 0.05); },
    over()  { beep(300, 38, 0.8, 'sawtooth', 0.09); },
    flash() { beep(1200, 300, 0.12, 'sine', 0.07); },
    ghost() { beep(400, 900, 0.2, 'sine', 0.05); },
    barrier(){ beep(600, 1200, 0.25, 'triangle', 0.06); },
    stasis(){ beep(900, 80, 0.4, 'sine', 0.08); },
    vortex(){ beep(200, 60, 0.5, 'sawtooth', 0.07); },
    magnet(){ beep(400, 1800, 0.35, 'sine', 0.09); setTimeout(() => beep(700, 2200, 0.25, 'triangle', 0.06), 120); },
    wave()  { beep(150, 150, 0.5, 'sawtooth', 0.1); setTimeout(() => beep(120, 90, 0.6, 'square', 0.08), 100); },
    milestone(){ beep(660, 990, 0.1, 'triangle', 0.07); setTimeout(() => beep(990, 1320, 0.2, 'triangle', 0.07), 100); }
  };

  // =====================================================================
  // STATE + INPUT
  // =====================================================================
  let state = 'menu';
  let player, enemies, bullets, ebullets, particles, motes, novas, shake, time, score, kills,
    spawnTimer, level, xp, xpNext, difficulty, upLvls, choices, cardRects = [],
    orbAngle, novaT, eliteT, menuT = 0, korGained = 0,
    slotCd, ghostT, shieldT, freezeT, trailZones, vortices, zoneTimer, lastDirX, lastDirY, scorch = [], scorchT = 0, rings = [],
    bossPending, bossWarnT, bossTier, chests, hearts, dmgNums, comboN, comboT, hitStop = 0,
    runItems, itemDrops, goldDrops, powerups, pendingItem, goldRun, magnetAllT, statueT, swingT, swingA, punchT, swingFx = null,
    itemDropCd = 0, gucDusCd = 0, kalpDusCd = 0, altinDusCd = 0,   // ganimet sogutmalari (TDZ: reset() bunlardan once calisiyor)
    lsButce = 0,             // can calmanin bu karedeki tavani (bkz. hurtEnemy)
    svIyiCd = 0,             // seviye odulu iyilesmesi sogutmasi (bkz. levelUp)
    hasteT = 0, rageT = 0, invulnT = 0,
    hordeT = 90, hordeCount = 0, resumeCount = 0, decoys = [], noHitT = 0, damageTaken = 0, goldFromKills = 0,
    skillUses = 0, bossesKilled = 0, diff, dailyT = 0,
    runBuffs = {}, merchants = [], merchantT = 180, shopItems = [], rerolls = 0, merchSuppressed = false,
    shopBought = {},         // magazadan alinanlar: build ekraninda gorunsun
    itemSkips = 0,           // kaç kez item reddedildi (3'ten sonra yeni item düşmez)
    freeRerolls = 0, revivesLeft = 0, banished = {}, banishLeft = 2,   // kalıcı güçlendirmeler + kart yasaklama
    challenges = [], challengeShown = {}, challengeMul = 1,   // MEYDAN OKUMA sunağı (dk 2 ve 8)
    textInput = null,        // oyun içi metin girdisi (tarayıcı prompt'u YOK)
    noPull = false,          // TEST anahtarı: menzil DIŞI ödül sürüklenmesini kapatır
    flash = 0, bannerT = 0, bannerTxt = '', bannerCol = '#ffb347', introduced = {}, milestoneShown = {},
    evreSayac = {}, maksSv = 0, shakeT = 0, shakeFaz = 0,
    skorSon = 0, skorPop = 0,                        // HUD skor artis vurgusu (TDZ: reset() bunlardan once calisiyor)
    treasureT = 60, phaseShown = {}, bossCount = 0, nextBossAt = 120, shotCount = 0, pulseT = 0,
    quitHold = 0;                                       // L basılı tutunca menüye dönüş sayacı

  // ---- zorluk modları (özellik 8)
  const DIFFS = {
    easy:   { id: 'easy',   name: 'Easy',   ehp: 0.7, edmg: 0.7, spawn: 0.8, gold: 0.8, color: '#7bffce' },
    normal: { id: 'normal', name: 'Normal', ehp: 1,   edmg: 1,   spawn: 1,   gold: 1,   color: '#ffb347' },
    hard:   { id: 'hard',   name: 'Nightmare',  ehp: 1.5, edmg: 1.4, spawn: 1.3, gold: 1.6, color: '#ff5a7a' }
  };
  // ---- silah evrimleri (özellik 1)
  const EVOS = [
    { id: 'evo_sun',   name: 'Sun Crown', color: '#ffd700', evo: true, max: 1, need: 'orbit', needLvl: 4,
      desc: 'EVOLUTION: Orbiting embers double, grow huge and leave flame trails.', apply() { player.orbEvo = true; player.orbs += 2; } },
    { id: 'evo_super', name: 'Supernova', color: '#ff6a4a', evo: true, max: 1, need: 'nova', needLvl: 4,
      desc: 'EVOLUTION: Nova becomes a double wave, twice as big, and hurls enemies away.', apply() { player.novaEvo = true; } },
    { id: 'evo_storm', name: 'Spark Storm', color: '#7bf5ff', evo: true, max: 1, need: 'multishot', needLvl: 3,
      desc: 'EVOLUTION: Every shot scatters 8 sparks in a ring.', apply() { player.stormEvo = true; } }
  ];

  let uiButtons = [], uiSliders = [], activeSlider = null, toasts = [], resetArm = false, forgetArm = false;
  let skinsFrom = 'menu';                              // GORUNUM ekranina nereden gelindi
  let sonPanel = null;                                 // son çizilen panel çerçevesi (yerleşim testi okur)
  let mx = -100, my = -100, fpsEMA = 60;
  // ---- ARAYUZ OLCEKLEME -----------------------------------------------------
  // Menu/panel ekranlari 1024x700 icin tasarlandi. Pencere daha kucukse hepsi
  // birlikte kucultulup ortalaniyor; boylece hicbir yazi ekran disinda kalmiyor.
  // Oyun dunyasi ve HUD olceklenmez — onlar zaten pencereye gore akiyor.
  const UI_W = 1024, UI_H = 700;
  let uiS = 1, uiOx = 0, uiOy = 0;
  let rawMx = -100, rawMy = -100;
  const UI_STATES = ['menu', 'charsel', 'guide', 'ach', 'profile', 'skills', 'skins', 'build',
    'board', 'settings', 'perks', 'lang', 'upgrade', 'itemswap', 'challenge', 'shop', 'over'];
  const uiScaled = () => UI_STATES.indexOf(state) >= 0;
  function uiCalc() {
    uiS = Math.min(1, W / UI_W, H / UI_H);
    if (uiS >= 0.999) { uiS = 1; uiOx = 0; uiOy = 0; return; }
    uiOx = (W - UI_W * uiS) / 2;
    uiOy = (H - UI_H * uiS) / 2;
  }
  // Cizim kodu W/H'yi dogrudan kullaniyor; olcekli modda SANAL olculeri gormeli.
  function withUi(fn) {
    if (uiS === 1) { fn(); return; }
    const rw = W, rh = H;
    ctx.save();
    ctx.translate(uiOx, uiOy); ctx.scale(uiS, uiS);
    W = UI_W; H = UI_H;
    try { fn(); } finally { W = rw; H = rh; ctx.restore(); }
  }
  // ---- UYARLANABILIR KALITE ------------------------------------------------
  // 0 = tam kalite, 1 = orta, 2 = hafif. Kare suresi butceyi asarsa kademe
  // yukselir, uzun sure rahatsa geri iner. Oyuncunun ayari TAVAN gorevi gorur:
  // 'low' secmisse zaten hafif, biz daha da yukari cikarmayiz.
  let perfLevel = 0, perfTimer = 0;
  const perfPart = () => [1, 0.6, 0.32][perfLevel];
  const perfGlowLow = () => perfLevel >= 2 || meta.settings.glow === 'low';
  // TAVAN PERFORMANS ICIN, TASARIM ICIN DEGIL. 95 cok dusuktu: olumcul evrede
  // spawn hizi saniyede 28, tavan surekli doluyor ve "oldurdukce yeni dusman
  // geliyor" hissi olusuyordu. Yukseltildi; kare suresi bozulursa uyarlanabilir
  // kalite zaten kademeyi dusurup tavani kendiliginden kisiyor.
  // TAVAN GOVDE BOYUTUNA GORE. 12. dakikadan sonra sahnenin tamami r=32 kara
  // hayalet: 150 tanesi geometrik olarak ~400 px yaricapinda tikanmis bir
  // duvar demek (hem okunmaz hem pahali). O evrede tavan 100.
  const perfEnemyCap = () => {
    const t = [150, 105, 72][perfLevel];
    return time >= REAPER_AT ? Math.min(t, 100) : t;
  };
  function perfTick(dt) {
    perfTimer += dt;
    if (perfTimer < 1) return;
    perfTimer = 0;
    if (fpsEMA < 48 && perfLevel < 2) { perfLevel++; trimEnemies(); }
    else if (fpsEMA > 58 && perfLevel > 0) perfLevel--;
  }
  // Kademe yukselince tavan dusuyor ama SAHNEDEKILER kalmaya devam ediyordu:
  // takilma hemen gecmiyordu. Ekran DISINDAKI en uzak fazlaliklari sessizce
  // kaldir — dovusun icindeki hicbir dusmana dokunulmaz.
  function trimEnemies() {
    const cap = perfEnemyCap();
    const aday = enemies
      .map((e, i) => ({ i, e, d: dist2(e.x, e.y, player.x, player.y) }))
      // YALNIZCA IYICE DISARIDAKILER. onScreen payi 26 px: kenardan 30 px
      // disarida duran, yani neredeyse gorunen bir dusman da kirpilabiliyordu
      // ve oyuncu 'gozumun onunde kayboldu' diye gorebilirdi. En az 160 px
      // disarida olmasi sart.
      .filter(o => !o.e.boss && o.e.type !== 'statue' && o.e.type !== 'treasure' &&
        (o.e.x < -160 || o.e.x > W + 160 || o.e.y < -160 || o.e.y > H + 160))
      .sort((a2, b2) => b2.d - a2.d);
    let fazla = enemies.filter(e => !e.boss).length - cap;
    for (const o of aday) {
      if (fazla <= 0) break;
      const idx = enemies.indexOf(o.e);
      if (idx >= 0) { enemies.splice(idx, 1); fazla--; }
    }
  }

  const TOAST_MAX = 5;
  function toast(txt, ok) {
    // Ayni bildirim tekrar gelirse yeni satir acma; sayaci artir. Yigin da
    // sinirli: 14 satir ust uste binince ekranin yarisi kapaniyordu.
    for (let i = toasts.length - 1; i >= 0; i--) {
      if (toasts[i].raw === txt) {
        toasts[i].n = (toasts[i].n || 1) + 1;
        toasts[i].txt = txt + '  x' + toasts[i].n;
        toasts[i].life = 2.2;
        return;
      }
    }
    toasts.push({ txt, raw: txt, n: 1, life: 2.2, ok: !!ok });
    if (toasts.length > TOAST_MAX) toasts.splice(0, toasts.length - TOAST_MAX);
  }
  // OYUN İÇİ METİN GİRDİSİ — tarayıcı prompt()'u kullanmıyoruz (oyunun dışına çıkarıyor,
  // tam ekranda görünmüyor, bazı tarayıcılarda engelli). Kendi modalımız her yerde çalışır.
  //   filter: her tuş için karakteri dönüştürür/eler (ör. kodu BÜYÜK harfe çevir)
  function askText(title, hint, initial, max, filter, done) {
    textInput = { title, hint, value: String(initial || ''), max: max || 16, filter, done, ph: 0 };
    SFX.ui();
  }
  function showBanner(txt, col) { bannerT = 1.4; bannerTxt = txt; bannerCol = col || '#ffb347'; }
  // EVRE GERI SAYIMI. Hedef ana 4 dakikadan az kaldiysa, her TAM dakika icin
  // bir kez duyurur (4, 3, 2, 1). Ayni dakika iki kez duyurulmaz.
  // Sayi kalibin icine sonradan konur: '%s' ONCE cevrilir, sonra doldurulur —
  // boylece anahtar eslesmesi rakam yuzunden kacmaz.
  function geriSayimDuyur(hedefSn, anahtar, kalip) {
    const kalan = hedefSn - time;
    if (kalan <= 0 || kalan > 245) return;
    const dk = Math.ceil(kalan / 60);
    if (dk < 1 || dk > 4) return;
    const k = anahtar + dk;
    if (evreSayac[k]) return;
    evreSayac[k] = 1;
    toast(tr(kalip).replace('%s', dk));
  }

  const keys = {};
  addEventListener('keydown', e => {
    const k = e.key.toLowerCase();
    keys[k] = true;
    unlockAudio();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
    if (e.repeat && !textInput) return;
    // ── OYUN İÇİ METİN GİRDİSİ: tarayıcı prompt()'u yerine kendi modalımız.
    // Açıkken tüm klavye buraya gider (oyun kısayolları çalışmaz).
    if (textInput) {
      e.preventDefault();
      if (k === 'escape') { textInput = null; SFX.ui(); return; }
      if (k === 'enter') { const t2 = textInput; textInput = null; t2.done(t2.value.trim()); return; }
      if (k === 'backspace') { textInput.value = textInput.value.slice(0, -1); return; }
      if (e.key.length === 1 && textInput.value.length < (textInput.max || 16)) {
        const ch2 = textInput.filter ? (textInput.filter(e.key) || '') : e.key;
        textInput.value += ch2;
      }
      return;
    }
    if (e.repeat) return;
    if (k === 'm') { muted = !muted; return; }
    if (state === 'lang') return;                       // once dil secilsin
    if (state === 'menu' && (k === ' ' || k === 'enter')) { state = 'charsel'; SFX.ui(); return; }
    if (state === 'charsel' && (k === ' ' || k === 'enter')) return startGame();
    if (state === 'over' && (k === 'r' || k === 'enter')) return startGame();
    if (state === 'over' && k === 'escape') return gotoMenu();
    // NOT: kosu sirasinda R ile yeniden baslatma KALDIRILDI. Yanlislikla basip
    // 15 dakikalik kosuyu bir anda silmek icin hicbir uyari yoktu; kosudan
    // cikmanin yolu zaten L'yi BASILI TUTMAK (kazara basmaya kapali).
    // R hala kart ekraninda ve magazada 'yenile', olum ekraninda 'tekrar dene'.
    // BUILD EKRANI: yalnizca TAB. ('B' kaldirildi — yazi girisi olmayan bir
    // oyunda bile tek harfli ikinci bir kisayol kafa karistiriyordu.)
    // Bu blok Esc kontrolunden ONCE geliyor: build acikken Esc'in menuye
    // gitmesini degil, build'i KAPATMASINI istiyoruz.
    if (k === 'tab' && (state === 'play' || state === 'build')) {
      state = state === 'build' ? 'play' : 'build'; SFX.ui(); return;
    }
    if (state === 'build' && (k === 'escape' || k === 'b')) { state = 'play'; SFX.ui(); return; }
    if (state === 'challenge') {
      if (k === '1' || k === 'enter') return uiAction({ id: 'chaccept' });
      if (k === '2' || k === 'escape') return uiAction({ id: 'chdecline' });
      return;
    }
    if (state === 'itemswap') {
      if (['1', '2', '3'].includes(k)) return swapItem(+k - 1);
      if (k === '0' || k === 'escape') return skipSwap();
      return;
    }
    if (state === 'shop') {
      if (['1', '2', '3', '4'].includes(k)) return buyShopItem(+k - 1);
      if (k === 'r') return rerollShop();
      if (k === 'escape' || k === ' ' || k === 'enter') return closeShop();
      return;
    }
    // DURAKLAMA YOK ve oyun içinde Esc de YOK (kullanıcı isteği: koşu asla kesilmesin).
    // Esc yalnızca menü alt ekranlarında geri gider.
    if (k === 'escape') {
      if (state === 'lang') return;                     // dil secilmeden gecilemez
      if (state === 'skins' && skinsFrom === 'profile') { state = 'profile'; return; }
      if (['profile', 'skills', 'skins', 'board', 'settings', 'charsel', 'guide', 'ach', 'perks'].includes(state)) return gotoMenu();
      return;
    }
    if (state === 'play') {
      if (k === 'q') return useSkill(0);
      if (k === 'e') return useSkill(1);
    }
    if (state === 'upgrade') {
      if (['1', '2', '3'].includes(k)) chooseUpgrade(+k - 1);
      else if (k === 'r') rerollUpgrade();
    }
  });
  addEventListener('keyup', e => { keys[e.key.toLowerCase()] = false; });
  canvas.addEventListener('mousemove', e => {
    rawMx = e.clientX; rawMy = e.clientY;
    if (activeSlider) setSliderFromMouse(activeSlider);
  });
  canvas.addEventListener('mousedown', () => {
    for (const s of uiSliders) {
      if (mx >= s.x - 8 && mx <= s.x + s.w + 8 && my >= s.y - 12 && my <= s.y + 12) { activeSlider = s; setSliderFromMouse(s); return; }
    }
  });
  addEventListener('mouseup', () => { activeSlider = null; });
  // NOT: bilinçli olarak otomatik duraklatma YOK — tab değişince/odak kaybında oyun durmaz.
  canvas.addEventListener('click', () => {
    unlockAudio();
    // TUSLAR KARTLARDAN ONCE BAKILIR.
    // Kartlar uiButtons ta degil, ayri bir listede (cardRects) tutuluyor ve
    // eskiden once ONLARA bakiliyordu. Kartin sagustundeki ✕ (surgun) tusu
    // kart dikdortgeninin TAMAMEN icinde: tiklama karta gidiyor, oyuncu karti
    // havuzdan atmak isterken tam tersini yapip KARTI ALIYORDU (olculdu: tikla,
    // seviye 2 -> 3, surgun hakki hic azalmiyor). Oyun ekranda
    // "✕ = banish this card (N)" yazdigi halde tus hic calismiyordu.
    // Testler gormuyordu cunku hepsi mantigi E.cheat.banish(i) kancasindan
    // deniyordu; TUS yolu hic calistirilmamisti. test/ui.js artik GERCEK
    // tiklama olayini gonderiyor.
    for (const b of uiButtons) {
      if (mx >= b.x && mx <= b.x + b.w && my >= b.y && my <= b.y + b.h) return uiAction(b);
    }
    if (state === 'upgrade') {
      for (let i = 0; i < cardRects.length; i++) {
        const r = cardRects[i];
        if (mx >= r.x && mx <= r.x + r.w && my >= r.y && my <= r.y + r.h) return chooseUpgrade(i);
      }
    }
  });
  function setSliderFromMouse(s) {
    const v = clamp((mx - s.x) / s.w, 0, 1);
    meta.settings[s.id] = Math.round(v * 100) / 100; saveMeta();
  }

  function gotoMenu() {
    if (state === 'play') saveMeta();
    // KOSUDAN KALAN BILDIRIMLER MENUYE TASINMASIN. 'nav' aksiyonu bunu zaten
    // yapiyordu ama olum ekranindan menuye donus (tus 'menu' ve Esc) buradan
    // geciyor: oyuncu oldugunde ayni anda 4-5 bildirim dusuyor ve hepsi ana
    // menunun ustunde asili kaliyordu.
    toasts.length = 0;
    state = 'menu'; resetArm = false; SFX.ui();
  }

  // ---- UI aksiyonları
  function uiAction(b) {
    const id = b.id, d = b.data;
    if (id !== 'reset') resetArm = false;
    switch (id) {
      case 'play': state = 'charsel'; SFX.ui(); return;
      case 'charstart': return startGame();
      case 'charpick': {
        const c = CHARS.find(x => x.id === d);
        if (meta.chars.includes(c.id)) { meta.selChar = c.id; saveMeta(); SFX.ui(); }
        else if (c.unlock && meta.stats.bestLevel >= c.unlock.lvl) { meta.chars.push(c.id); meta.selChar = c.id; saveMeta(); toast(tr(c.name) + ' unlocked! (record level ' + c.unlock.lvl + ')', true); SFX.buy(); if (meta.chars.length >= CHARS.length) unlockAch('allchar'); }
        else if (c.unlock && meta.gold >= c.unlock.gold) { meta.gold -= c.unlock.gold; meta.chars.push(c.id); meta.selChar = c.id; saveMeta(); toast(tr(c.name) + ' purchased!', true); SFX.buy(); if (meta.chars.length >= CHARS.length) unlockAch('allchar'); }
        else if (c.unlock) { SFX.deny(); toast('Locked \u2014 record level ' + c.unlock.lvl + ' or ' + c.unlock.gold + ' gold'); }
        else { SFX.deny(); }   // kilitsiz karakter zaten acik olmali; yine de patlamasin
        return;
      }
      case 'setserver': return setServerFlow();
      case 'forget': {
        if (!meta.online) return;
        if (!forgetArm) { forgetArm = true; SFX.deny(); return; }
        forgetArm = false;
        const prof = meta.online;
        apiCall('/forget', { id: prof.id, secret: prof.secret }).then(r => {
          // Sunucu silemese bile YEREL bagi kopar: oyuncu "sil" dedi.
          meta.online = null; online.friends = null; online.board = null; saveMeta();
          toast(r && r.ok ? 'Online profile deleted' : 'Online profile removed from this device', true);
          SFX.buy();
        });
        return;
      }
      case 'claimdaily': return; // görevler otomatik ödüllenir
      case 'swap': return swapItem(d);
      case 'swapskip': return skipSwap();
      case 'chaccept': {                                 // meydan okumayı KABUL et
        // ISTIFLENIR: her kabul çarpanı ikiye katlar (2 -> 4 -> 8). İkinci sunağı da
        // kabul edersen boss'lar DÖRT gelir — eskiden çarpan 2'de takılı kalıyordu.
        challengeMul = Math.min(8, challengeMul * 2); state = 'play';
        showBanner('\u2694 CHALLENGE ACCEPTED', '#ff6ad5');
        toast('Enemy and boss counts doubled \u2014 and so are the rewards', true);
        flash = 0.8; addShake(10); SFX.big();
        return;
      }
      case 'chdecline': { state = 'play'; SFX.ui(); return; }
      case 'shopbuy': return buyShopItem(d);
      case 'shopreroll': return rerollShop();
      case 'shopclose': return closeShop();
      case 'rerollup': return rerollUpgrade();
      case 'banish': return banishChoice(d);
      case 'nav':
        // Kosudan kalan bildirimleri MENUYE tasima: oyuncu oluyor, menuye donuyor
        // ve "Item skipped +25 gold" hala ekranin altinda asili duruyordu.
        // (Bildirimler panelin de ustune ciziliyor, yani cerceveyi de kirletiyordu.)
        toasts.length = 0;
        if (d === 'skins') skinsFrom = state;             // 'Geri' buraya dönsün
        state = d; SFX.ui(); resetArm = false; forgetArm = false;
        if (d === 'profile') fetchFriends();
        if (d === 'board' && boardMode === 'global') fetchGlobalBoard();
        if (d === 'board' && boardMode === 'friends') fetchFriends();
        return;
      // GORUNUM ekrani PROFIL uzerinden aciliyor; 'Geri' menuye degil profile donmeli.
      case 'buildclose': state = 'play'; SFX.ui(); return;
      case 'buildopen': if (state === 'play') { state = 'build'; SFX.ui(); } return;
      case 'menu': if (state === 'skins' && skinsFrom === 'profile') { state = 'profile'; return; } return gotoMenu();
      case 'fs': try { const c2 = document.getElementById('game'); if (c2.requestFullscreen) c2.requestFullscreen(); } catch (e) {} return;
      case 'retry': return startGame();
      case 'editname':
        askText('CHANGE YOUR NAME', 'This name shows on the leaderboard and in friend lists.', meta.name, 16, null, v => {
          if (!v) return;
          meta.name = v.slice(0, 16); saveMeta();
          if (meta.online) apiCall('/score', { id: meta.online.id, secret: meta.online.secret, name: meta.name, score: meta.stats.bestScore || 0, char: meta.selChar, level: meta.stats.bestLevel || 1, time: 0, kills: 0 });
          toast('Name updated', true); SFX.buy();
        });
        return;
      case 'addfriend': return addFriendFlow();
      case 'golive': return ensureOnline();
      case 'retryonline': { probeOnline(true); toast('Checking the server...'); SFX.ui(); return; }
      case 'refr': return (fetchFriends(), toast('Refreshing...'));
      case 'btab': boardMode = d; if (d === 'global') fetchGlobalBoard(); if (d === 'friends') fetchFriends(); SFX.ui(); return;
      case 'bsort': boardSort = d; online.board = null; online.boardAt = 0; fetchGlobalBoard(); SFX.ui(); return;
      case 'setlang': { setLang(d); SFX.buy(); toast(langName(d), true); return; }
      case 'langpick': { setLang(d); state = 'menu'; SFX.buy(); return; }
      case 'perkstoggle': {
        meta.perksOff = !meta.perksOff; saveMeta(); SFX.ui();
        toast(meta.perksOff ? 'Permanent upgrades DISABLED \u2014 pure run' : 'Permanent upgrades ENABLED', true);
        return;
      }
      case 'buyperk': {
        const pk = PERKS.find(p2 => p2.id === d);
        if (!pk) return;
        const lvl = perkOwned(pk.id);
        if (lvl >= pk.max) { SFX.deny(); return; }
        const cost = perkCost(pk);
        if (meta.gold < cost) { SFX.deny(); toast('Not enough gold (' + cost + ' needed)'); return; }
        meta.gold -= cost;
        meta.perks = meta.perks || {}; meta.perks[pk.id] = lvl + 1;
        saveMeta(); SFX.buy(); toast(tr(pk.name) + ' Lv ' + (lvl + 1) + '!', true);
        return;
      }
      case 'shape': return buyShape(d);
      case 'color': return buyColor(d);
      case 'skillbuy': return buySkill(d);
      case 'assign': {
        const [slot, sid] = d;
        if (!meta.skills.includes(sid)) return;
        const other = 1 - slot;
        if (meta.loadout[other] === sid) meta.loadout[other] = meta.loadout[slot]; // swap
        meta.loadout[slot] = sid;
        saveMeta(); SFX.ui();
        return;
      }
      case 'setpart': meta.settings.particles = d; saveMeta(); SFX.ui(); return;
      case 'setglow': meta.settings.glow = d; saveMeta(); SFX.ui(); return;
      case 'toggle': meta.settings[d] = !meta.settings[d]; saveMeta(); SFX.ui(); return;
      case 'reset':
        if (!resetArm) { resetArm = true; SFX.deny(); return; }
        // YEDEK DE SILINMELI. Eskiden yalnizca 'ember_meta' siliniyordu; acilis
        // kodu ana kayit YOKSA 'ember_meta_bak'a dusuyor. Yani oyuncu "tum
        // verileri sifirla" deyip (iki kez onaylayip) oyunu kapattiginda, bir
        // sonraki acilista ALTINI, rekorlari, acilan karakterleri GERI GELIYORDU.
        // Olculdu: sifirlama sonrasi yeniden acilista altin 98.816 olarak dondu.
        try {
          localStorage.removeItem('ember_meta');
          localStorage.removeItem('ember_meta_bak');
          localStorage.removeItem('ember_best');
        } catch (e) {}
        meta = META_DEFAULT(); resetArm = false;
        sonYedek = Date.now();       // hemen ardindan eski kaydi yedeklemeye kalkma
        saveMeta();                  // temiz varsayilani HEMEN yaz: bosluk kalmasin
        toast('All data reset', true);
        return;
    }
  }
  function buyShape(id) {
    const s = SHAPES.find(x => x.id === id);
    if (meta.shapes.includes(id)) { meta.skin.shape = id; saveMeta(); SFX.ui(); return; }
    if (meta.gold < s.price) { SFX.deny(); return toast('Not enough gold (' + s.price + ' needed)'); }
    meta.gold -= s.price; meta.shapes.push(id); meta.skin.shape = id; saveMeta(); SFX.buy(); toast(tr(s.name) + ' purchased!', true); unlockAch('skin1');
  }
  function buyColor(c) {
    const s = COLORS.find(x => x.c === c);
    if (meta.colors.includes(c)) { meta.skin.color = c; saveMeta(); SFX.ui(); return; }
    if (meta.gold < s.price) { SFX.deny(); return toast('Not enough gold (' + s.price + ' needed)'); }
    meta.gold -= s.price; meta.colors.push(c); meta.skin.color = c; saveMeta(); SFX.buy(); toast(tr(s.name) + ' purchased!', true); unlockAch('skin1');
  }
  function buySkill(id) {
    const s = SKILL_DEFS[id];
    if (meta.skills.includes(id)) return;
    if (meta.gold < s.price) { SFX.deny(); return toast('Not enough gold (' + s.price + ' needed)'); }
    meta.gold -= s.price; meta.skills.push(id); saveMeta(); SFX.buy(); toast(tr(s.name) + ' unlocked!', true);
  }

  // =====================================================================
  // RUN (bir oyun turu)
  // =====================================================================
  const UPGRADES = [
    { id: 'damage',    name: 'Ember Power',        color: '#ffb347', max: 8, desc: 'All damage +28%.',                             apply() { player.damage = Math.round(player.damage * 1.28); } },
    { id: 'firerate',  name: 'Quick Spark',  color: '#ffd27a', max: 7, desc: 'Fire rate +20%.',                           apply() { player.fireRate = Math.max(0.05, player.fireRate * 0.80); } },
    { id: 'multishot', name: 'Forked Flame',      color: '#ff8a5a', max: 5, ranged: true, desc: '+1 projectile per shot.',            apply() { player.multishot++; } },
    { id: 'pierce',    name: 'Piercing Gold',    color: '#bfe4ff', max: 5, ranged: true, desc: 'Projectiles pierce 1 more enemy.',  apply() { player.pierce++; } },
    { id: 'orbit',     name: 'Flame Orbit',  color: '#ffcf8a', max: 6, desc: '+1 ember orbits you, burning what it touches.', apply() { player.orbs++; } },
    { id: 'nova',      name: 'Nova Blast',  color: '#c9a7ff', max: 6, desc: 'Periodic shockwave. Grows with level.',     apply() { player.novaLvl++; novaT = Math.min(novaT, 2); } },
    { id: 'speed',     name: 'Breath of Wind', color: '#7bf5ff', max: 5, desc: 'Move speed +12%.',                             apply() { player.speed *= 1.12; } },
    { id: 'maxhp',     name: 'Core Flame',         color: '#ff7a4a', max: 8, desc: 'Max health +30 and heal instantly.',              apply() { player.maxHp += 30; player.hp = Math.min(player.maxHp, player.hp + 30); } },
    // NOT: 'Kor Çekimi' (mıknatıs) kartı KALDIRILDI — artık yerdeki her ödül kendiliğinden
    // oyuncuya akıyor, kart anlamsız kalıyordu. Yerine kalkan kartı geldi.
    { id: 'armor',     name: 'Ash Armor',       color: '#c9d4e8', max: 4, desc: 'Damage taken -8%.',                              apply() { player.armor = Math.min(0.55, (player.armor || 0) + 0.08); } },
    { id: 'regen',     name: 'Rekindle',        color: '#ffe9a8', max: 5, desc: 'Regenerate +1 health per second.',                     apply() { player.regen++; } },
    { id: 'crit',      name: 'Core Spark',     color: '#ff5a4a', max: 5, desc: 'Crit chance +8%, crits deal 2.5x damage.',        apply() { player.crit = (player.crit || 0) + 0.08; } },
    { id: 'lifesteal', name: 'Vampire Ember',     color: '#ff5a7a', max: 5, desc: 'Gain +3 health per enemy killed.',  apply() { player.killHeal = (player.killHeal || 0) + 3; } },
    { id: 'bigshot',   name: 'Giant Spark',    color: '#ffb347', max: 4, ranged: true, desc: 'Projectiles are 30% bigger and knock enemies back.', apply() { player.bulletR = (player.bulletR || 0) + 0.3; player.knock = (player.knock || 0) + 8; } },
    { id: 'homing',    name: 'Seeking Flame',    color: '#c9a7ff', max: 3, ranged: true, desc: 'Projectiles lightly home in on enemies.',  apply() { player.homing = (player.homing || 0) + 0.5; } },
    { id: 'cdr',       name: 'Swift Soul',       color: '#7bf5ff', max: 4, desc: 'Ability cooldowns -12%.',                 apply() { player.cdr = (player.cdr || 0) + 0.12; } },
    { id: 'thorns',    name: 'Thorn Armor',     color: '#c8b89a', max: 4, desc: 'Enemies that touch you take reflected damage.',        apply() { player.thorns = (player.thorns || 0) + 30; } },
    { id: 'luck',      name: 'Fortune Ember',      color: '#ffd700', max: 3, desc: 'Power-up and loot drop chance +50%.',           apply() {} },
    { id: 'curse',     name: 'Curse',           color: '#ff5a7a', max: 5, desc: 'Enemies spawn 20% faster but XP +12%. Risk and reward.', apply() {} },
    { id: 'wisdom',    name: 'Wisdom',        color: '#7bd8ff', max: 5, desc: 'XP gained +18%.',                              apply() {} },
    { id: 'greed',     name: 'Greed',      color: '#ffd700', max: 3, desc: 'Gold drop chance +50%.',                        apply() {} }
  ];

  // ---- KARAKTERE ÖZEL KARTLAR (her sınıfın kendi 3 kartı; sadece o sınıfla oynarken çıkar)
  // `char` alanı hangi sınıfa ait olduğunu belirtir. Rozet olarak kart üstünde "SINIF" yazar.
  const CHAR_UPGRADES = [
    // KÖZ (spark) — kıvılcım/alev teması
    { id: 'c_ember_burn',  char: 'ember', name: 'Searing Spark', color: '#ff7a3a', max: 4, desc: 'CLASS: Projectiles set enemies on fire (damage over time).', apply() { player.burn = (player.burn || 0) + 6; } },
    { id: 'c_ember_split', char: 'ember', name: 'Splitfire',      color: '#ffb347', max: 3, desc: 'CLASS: Projectiles split into 2 sparks on hit.', apply() { player.splitShot = (player.splitShot || 0) + 1; } },
    { id: 'c_ember_aura',  char: 'ember', name: 'Ember Aura',      color: '#ffd27a', max: 4, desc: 'CLASS: Nearby enemies burn continuously.',                apply() { player.aura = (player.aura || 0) + 14; } },
    // OKÇU (arrow) — menzil/isabet teması
    { id: 'c_archer_range', char: 'archer', name: 'Long Range',   color: '#8aff7b', max: 4, desc: 'CLASS: Arrow range +35%, speed +20%.',                          apply() { player.bulletLife = (player.bulletLife || 1.3) * 1.35; player.bulletSpeed *= 1.2; } },
    { id: 'c_archer_volley',char: 'archer', name: 'Arrow Rain',    color: '#a0ff6f', max: 3, desc: 'CLASS: Every 4th shot also fires backward.',                  apply() { player.backShot = (player.backShot || 0) + 1; } },
    { id: 'c_archer_snipe', char: 'archer', name: 'Marksman',       color: '#7bffce', max: 4, desc: 'CLASS: +50% damage to distant enemies.',                       apply() { player.snipe = (player.snipe || 0) + 0.5; } },
    // KILIÇ (sword) — savurma teması
    { id: 'c_sword_arc',   char: 'sword', name: 'Wide Arc',   color: '#bfe4ff', max: 4, desc: 'CLASS: Sword range +30% and a wider arc.',              apply() { player.swordRange = (player.swordRange || 0) + 0.3; } },
    { id: 'c_sword_spin',  char: 'sword', name: 'Whirlwind Blade',   color: '#dce9ff', max: 3, desc: 'CLASS: Your swing becomes a full spin.',                  apply() { player.spinSlash = (player.spinSlash || 0) + 1; } },
    { id: 'c_sword_bleed', char: 'sword', name: 'Bleeding Cut',   color: '#ff5a7a', max: 4, desc: 'CLASS: Sword hits cause bleeding (damage over time).',        apply() { player.bleed = (player.bleed || 0) + 10; } },
    // DÖVÜŞÇÜ (punch) — yakın dövüş/zırh teması
    { id: 'c_brawler_reach', char: 'brawler', name: 'Long Reach',    color: '#ff8a5a', max: 4, desc: 'CLASS: Punch range +40% and stronger knockback.',              apply() { player.punchRange = (player.punchRange || 0) + 0.4; } },
    { id: 'c_brawler_slam',  char: 'brawler', name: 'Earthshaker', color: '#ffcf4a', max: 3, desc: 'CLASS: Punches send out a shockwave.',                  apply() { player.slam = (player.slam || 0) + 1; } },
    { id: 'c_brawler_armor', char: 'brawler', name: 'Ember Plating', color: '#c8b89a', max: 4, desc: 'CLASS: Damage taken -10%, max health +25.',                     apply() { player.armor = (player.armor || 0) + 0.10; player.maxHp += 25; player.hp += 25; } },
    // DOKTOR (orb) — şifa/destek teması
    { id: 'c_doctor_heal',  char: 'doctor', name: 'Healing Orb',   color: '#7bffce', max: 4, desc: 'CLASS: Regen +1.5/s, lifesteal +3%.',                  apply() { player.regen += 1.5; player.ls = (player.ls || 0) + 0.03; } },
    { id: 'c_doctor_toxin', char: 'doctor', name: 'Toxic Orb',  color: '#a0ff6f', max: 4, desc: 'CLASS: Orbs leave poison pools (area damage over time).',           apply() { player.toxin = (player.toxin || 0) + 1; } },
    { id: 'c_doctor_pulse', char: 'doctor', name: 'Healing Pulse',    color: '#7bd8ff', max: 3, desc: 'CLASS: Periodically damages nearby enemies and heals you.', apply() { player.pulse2 = (player.pulse2 || 0) + 1; } }
  ];

  function reset() {
    player = {
      x: W / 2, y: H / 2, vx: 0, vy: 0, r: 12, speed: 235,
      hp: 100, maxHp: 100, fireCd: 0, fireRate: 0.30, damage: 24,
      bulletSpeed: 540, pulse: 0, hurt: 0,
      multishot: 0, pierce: 0, orbs: 0, novaLvl: 0, magnet: 0, regen: 0,
      orbEvo: false, novaEvo: false,
      // sınıf kartı alanları (CHAR_UPGRADES)
      burn: 0, splitShot: 0, aura: 0, backShot: 0, snipe: 0, killHeal: 0,
      swordRange: 0, spinSlash: 0, bleed: 0, punchRange: 0, slam: 0, toxin: 0, pulse2: 0
    };
    enemies = []; bullets = []; ebullets = []; particles = []; motes = []; novas = [];
    trailZones = []; vortices = []; decoys = []; scorch = []; scorchT = 0; rings = [];
    shake = 0; time = 0; score = 0; kills = 0; korGained = 0;
    skorSon = 0; skorPop = 0;                          // HUD skor vurgusu sıfırlansın
    spawnTimer = 0; level = 1; xp = 0; xpNext = 5; difficulty = 0;
    upLvls = {}; choices = []; cardRects = [];
    orbAngle = 0; novaT = 6; eliteT = 75;
    slotCd = [0, 0]; ghostT = 0; shieldT = 0; freezeT = 0; zoneTimer = 0;
    lastDirX = 1; lastDirY = 0;
    bossPending = false; bossWarnT = 0; bossTier = 0;
    chests = []; hearts = []; dmgNums = []; comboN = 0; comboT = 0; hitStop = 0;
    runItems = []; itemDrops = []; goldDrops = []; powerups = []; pendingItem = null;
    goldRun = 0; magnetAllT = 0; statueT = 40; swingT = 0; swingA = 0; punchT = 0;
    hasteT = 0; rageT = 0; invulnT = 0; svIyiCd = 0;
    hordeT = 90; hordeCount = 0; resumeCount = 0;
    noHitT = 0; damageTaken = 0; goldFromKills = 0; skillUses = 0; bossesKilled = 0;
    runBuffs = {}; merchants = []; merchantT = 180; shopItems = [];   // ilk magaza 3. dakika rerolls = 0; itemSkips = 0; itemDropCd = 0;
    shopBought = {};
    gucDusCd = 0; kalpDusCd = 0; altinDusCd = 0;
    challenges = []; challengeShown = {}; challengeMul = 1; banished = {}; banishLeft = 2;
    flash = 0; bannerT = 0; introduced = {}; milestoneShown = {}; treasureT = 60; phaseShown = {};
    evreSayac = {}; maksSv = 0; shakeT = 0; shakeFaz = 0;
    bossCount = 0; nextBossAt = 120; shotCount = 0; pulseT = 0;
    player.crit = 0;
    diff = DIFFS.normal;   // tek zorluk; gerçek zorluk zamanla artan spawn/HP'den gelir
    applyChar();
  }
  function applyChar() {
    const m = charDef().mods;
    player.atk = charDef().atk;
    if (m.dmg) player.damage = Math.round(player.damage * m.dmg);
    if (m.rate) player.fireRate *= m.rate;
    if (m.bspd) player.bulletSpeed = m.bspd;
    player.bulletLife = m.blife || 1.3;
    if (m.pierce) player.pierce += m.pierce;
    if (m.hp) { player.maxHp = m.hp; player.hp = m.hp; }
    player.armor = m.armor || 0;
    if (m.spd) player.speed *= m.spd;
    if (m.regen) player.regen += m.regen;
    player.ls = m.ls || 0;
    // KALICI GÜÇLENDİRMELER (menüden altınla alınır) — sınıf modlarının ÜSTÜNE biner
    player.maxHp += perkLvl('p_hp') * 12; player.hp = player.maxHp;
    player.damage = Math.round(player.damage * (1 + perkVal('p_dmg')));
    player.speed *= (1 + perkVal('p_spd'));
    player.fireRate *= (1 - perkVal('p_rate'));
    player.armor = Math.min(0.6, (player.armor || 0) + perkVal('p_armor'));
    freeRerolls = perkLvl('p_reroll');
    revivesLeft = perkLvl('p_revive');
  }
  // Boss'lar artik enemies dizisinden TURETILIYOR. Eskiden tek bir `boss` degiskeni
  // vardi: meydan okuma ikizi hic takip edilmiyordu (bar yok, ilki olunce spawn geri
  // geliyor, ikinci olumde bozuluyordu).
  const liveBosses = () => enemies.filter(e => e.boss && e.hp > 0);
  const anyBoss = () => enemies.some(e => e.boss && e.hp > 0);
  const noHitTier = () => noHitT >= 30 ? 3 : noHitT >= 15 ? 2 : noHitT >= 6 ? 1 : 0;
  // "Ekran = arena" kuralı. Düşman gördüğümüz alana girmeden HASAR ALMAZ.
  // Sebebi: geniş nova/yörünge/itme build'lerinde düşmanlar ekrana girmeden ölüyordu;
  // oyuncu hiçbir şey görmeden koşu bitiyordu (dopamin kaybı).
  const SCREEN_PAD = 26;                              // kenardan bu kadar taşan hâlâ "görünür" sayılır
  // Düşman ekrana GİRDİĞİNİ göstersin: kenardan bu kadar İÇERİ girmeden hasar almaz.
  // Süre bazlı dokunulmazlık denendi ama dengeyi bozuyordu (herkes 0:45'te ölüyordu);
  // mesafe bazlı olan hem görünürlüğü sağlıyor hem sürüyü tank yapmıyor —
  // düşman bir kez içeri girdiğinde kalıcı olarak vurulabilir hâle gelir.
  const ENTER_DEPTH = 58;
  const onScreen = (e) => e.x > -SCREEN_PAD && e.x < W + SCREEN_PAD && e.y > -SCREEN_PAD && e.y < H + SCREEN_PAD;
  // İtme: düşmanı ekran dışına SÜPÜRMEZ. Ekrandaki bir düşman en fazla kenara kadar itilir,
  // yoksa "Dev Kıvılcım"/nova build'lerinde sürü ekranın dışına çıkıp orada ölüyordu.
  function knockEnemy(e, dx, dy) {
    const wasIn = onScreen(e);
    e.x += dx; e.y += dy;
    if (wasIn) {
      e.x = clamp(e.x, -SCREEN_PAD + e.r, W + SCREEN_PAD - e.r);
      e.y = clamp(e.y, -SCREEN_PAD + e.r, H + SCREEN_PAD - e.r);
    }
  }
  function hurtEnemy(e, dmg, noNum) {
    // "Ekran = arena" + GÖRÜNÜRLÜK PAYI.
    // Ekran dışında dokunulmaz; ekrana ilk girdikten sonra da kısa bir süre (grace)
    // dokunulmaz kalır. Süpernova/geniş yörünge build'lerinde düşmanlar kenara değdikleri
    // an buharlaşıyordu — oyuncu sadece XP'yi görüyor, ölümleri göremiyordu.
    if (!e.boss) {
      if (!onScreen(e)) return;                       // ekran dışında dokunulmaz
      if (!e.entered) return;                         // henüz yeterince içeri girmedi
    }
    const streakMul = 1 + noHitTier() * 0.15;         // hasarsız seri bonusu (özellik 5)
    const runDmg = (1 + (runBuffs.dmg || 0)) * (rageT > 0 ? 2 : 1) * (1 + 0.06 * itemLvl('venom'));   // mağaza + Kor Öfkesi powerup + Zehir itemi
    // KRİT TAŞMASI: şans %100'ü geçtiğinde fazlası boşa gidiyordu (kart + mağaza +
    // seviye 25 ödülü üst üste binince kolayca aşılıyor). LoL'deki mantık: taşan
    // her %100 şans, krit hasarına +2.0 çarpan olarak eklenir.
    //   %100 şans → her vuruş krit, ×2.5    %150 → ×3.5    %200 → ×4.5
    const critSans = player.crit || 0;
    const isCrit = critSans > 0 && Math.random() < critSans;
    const critMul = isCrit ? 2.5 + Math.max(0, critSans - 1) * 2 : 1;
    const total = dmg * (1 + 0.12 * itemLvl('fheart')) * streakMul * runDmg * critMul;
    const oncekiHp = e.hp;
    e.hp -= total;
    // Denge ölçümü: oyuncunun SANİYEDE ürettiği toplam hasar. Ekranın dolup
    // dolmayacağını belirleyen şey bu: gelen düşmanların toplam canı bu değeri
    // aşarsa tavan dolar ve sahne bir daha boşalmaz.
    // ETKIN hasar sayilir (kalan cani asan kisim bosa gider). Ham `total`
    // kullanmak olcumu anlamsiz kiliyordu: 'Kul Firtinasi' gucu hurtEnemy(e, 1e9)
    // cagiriyor ve saniyelik hasar 10^15'e firliyordu — okunan sayi denge degil,
    // tek bir gucun sabitiydi.
    if (OMUR) {
      const etkin = Math.max(0, Math.min(total, oncekiHp));
      OMUR.__hasar = (OMUR.__hasar || 0) + etkin;
      // TANI: tek bir vurusun en buyuk katkisi ve o vurusun hedefi. Toplam sayi
      // sacma cikarsa (olctu, inanmadi) kaynagi buradan okunur.
      if (etkin > (OMUR.__enBuyuk || 0)) { OMUR.__enBuyuk = etkin; OMUR.__enBuyukTip = e.type + '/' + Math.round(oncekiHp); }
    }
    e.hitT = 0;                                       // can barı görünürlüğü için son vuruluş
    if (e.ghostly) e.fade = 1;                        // vurulunca hayalet bir an daha saydamlaşır
    if (!noNum) addDmg(e.x, e.y, total, isCrit ? '#ff5a4a' : noHitTier() >= 2 ? '#ffd700' : undefined, isCrit);
    // CAN CALMA TAVANI. Kilic/nova gibi ALAN saldirilari tek karede 150 dusmana
    // birden vuruyor; can calma her vurustan ayri ayri islenince saniyede
    // ~30.000 can geri geliyordu ve oyuncu tam anlamiyla OLUMSUZ oluyordu
    // (19. dakikada hicbir sey oyuncuya zarar veremiyor, kosu bitmiyordu).
    // Artik saniyede en fazla azami canin %30u: can calma hala guclu ama sinirli.
    const ls = player.ls + 0.02 * itemLvl('blood');
    if (ls > 0 && lsButce > 0) {
      const iyi = Math.min(total * ls, lsButce);
      lsButce -= iyi;
      player.hp = Math.min(player.maxHp, player.hp + iyi);
    }
  }
  function addDmg(x, y, v, c, big) {
    if (!meta.settings.dmgnum || dmgNums.length > 24) return;
    dmgNums.push({ x: x + rand(-8, 8), y: y - 8, v: Math.round(v), life: 0.7, c: c || '#bfe4ff', big: !!big });
  }
  reset();
  // Dil daha once secilmediyse ilk acilista sorulur (Ayarlar'dan da degistirilebilir)
  state = meta.lang ? 'menu' : 'lang';

  function startGame() { reset(); state = 'play'; SFX.ui(); }

  // ---- aktif yetenekler
  function useSkill(slot) {
    const id = meta.loadout[slot];
    const def = SKILL_DEFS[id];
    if (!def || !meta.skills.includes(id) || slotCd[slot] > 0 || state !== 'play') return;
    slotCd[slot] = def.cd * (1 - (player.cdr || 0));
    skillUses++;
    switch (id) {
      case 'flash': {
        addParticles(player.x, player.y, meta.skin.color, 16, 260);
        const dx = lastDirX, dy = lastDirY;
        player.x = clamp(player.x + dx * 150, player.r, W - player.r);
        player.y = clamp(player.y + dy * 150, player.r, H - player.r);
        shieldT = Math.max(shieldT, 0.3);
        addParticles(player.x, player.y, '#ffffff', 14, 200);
        addShake(5); SFX.flash();
        break;
      }
      case 'ghost': ghostT = 4; SFX.ghost(); break;
      case 'barrier': shieldT = 2.5; addParticles(player.x, player.y, '#fff3d6', 18, 180); SFX.barrier(); break;
      case 'stasis':
        freezeT = 3;
        // DUSMANI DONDURAN SEY e.frz. Burasi yalnizca freezeT'yi yaziyordu ve
        // freezeT hicbir yerde hareketi durdurmuyor: yetenek 680 altina
        // satiliyor ama tamamen etkisizdi. Buzul gucuyle (POWERUPS.freeze)
        // ayni yol: yalnizca O AN sahnede olanlar donar, yeni doganlar donmaz
        // ("spawn durdu" hissi olusmasin diye bilincli bir karar).
        for (const e of enemies) { e.frz = Math.max(e.frz || 0, 3); addParticles(e.x, e.y, '#9fd0ff', 3, 90); }
        addShake(6); SFX.stasis();
        break;
      case 'shock':
        novas.push({ cx: player.x, cy: player.y, r: 12, max: 300, dmg: 45, hits: new Set(), knock: 70 });
        addShake(7); SFX.nova();
        break;
      case 'vortex':
        vortices.push({ x: player.x + lastDirX * 120, y: player.y + lastDirY * 120, t: 2, r: 270 });
        SFX.vortex();
        break;
      case 'decoy':
        decoys.push({ x: player.x + lastDirX * 60, y: player.y + lastDirY * 60, life: 4, pulse: 0 });
        addParticles(player.x, player.y, '#ff9a5a', 12, 180); SFX.barrier();
        break;
    }
  }

  // Sarsıntı tavanı düşük tutulur; yoğun oyunda (yüzlerce kesim/sn) sürekli maxlanıp mide bulandırmasın.
  // SARSINTI KISILDI (Alex: 'cok geliyor'). Cagri yerlerindeki goreli siddet
  // korunuyor, genel siddet yariya iniyor ve tavan 7 -> 3.5.
  // FAZ: yeni bir sarsinti baslarken yon degisir, boylece her vurus ayni
  // yone savrulmaz; ama TEK bir sarsinti kendi icinde puruzsuz kalir.
  function addShake(n) {
    if (!meta.settings.shake) return;
    // FAZ RNG TUKETMEZ. rand() cagirmak GORSEL bir efektin oyun rastgeleligini
    // kaydirmasi demek: sarsinti eklemek dusman dogumunu, ganimeti, boss omrunu
    // degistiriyordu (olculdu: magaza araligi 120 -> 228 sn'ye kaydi). Faz
    // sarsinti saatinden turetiliyor: yine her vuruste farkli, ama oyuna dokunmuyor.
    if (shake < 0.4) shakeFaz = (shakeT * 7.13) % TAU;
    shake = Math.min(shake + n * 0.5, 3.5);
  }
  // İri ölüm vurgusu için soğutma. Sahnede ne kadar çok iri düşman varsa aralık
  // o kadar uzar — vurgu ancak SEYREK olduğunda vurgudur.
  let bigFxT = 0, powerFxT = 0;
  function bigFxHazir() {
    if (bigFxT > 0) return false;
    let iri = 0;
    for (const e of enemies) if (e.r > 22 && e.hp > 0) iri++;
    bigFxT = clamp(0.9 + iri * 0.22, 0.9, 6);
    return true;
  }

  // ---- UZAMSAL IZGARA (performans): düşmanları hücrelere böler.
  // Mermi/nova çarpışması artık tüm düşmanları değil, sadece yakın hücredekileri test eder.
  // 200+ mermi × 150 düşman = 30.000 test/kare → ~1.500 test/kare (uzun koşuda donmayı önler).
  const GRID = 96;                                   // hücre boyu (px)
  let gridMap = new Map(), gridW = 0;
  function gridKey(x, y) { return ((y / GRID) | 0) * 10000 + ((x / GRID) | 0); }
  function rebuildGrid() {
    gridMap.clear();
    for (const e of enemies) {
      if (e.flee) continue;
      const k = gridKey(e.x, e.y);
      let cell = gridMap.get(k);
      if (!cell) { cell = []; gridMap.set(k, cell); }
      cell.push(e);
    }
  }
  // (x,y) çevresindeki hücrelerdeki düşmanları fn'e verir. rad büyükse daha çok hücre tarar.
  function nearEnemies(x, y, rad, fn) {
    const c = Math.max(1, Math.ceil(rad / GRID));
    const gx = (x / GRID) | 0, gy = (y / GRID) | 0;
    for (let dy = -c; dy <= c; dy++) {
      for (let dx = -c; dx <= c; dx++) {
        const cell = gridMap.get((gy + dy) * 10000 + (gx + dx));
        if (!cell) continue;
        for (let i = 0; i < cell.length; i++) if (fn(cell[i]) === false) return;
      }
    }
  }
  // VFX şok dalgası halkası (görsel; oynanışa etkisiz). speed = px/sn genişleme.
  function ring(x, y, max, color, width, speed) {
    if (rings.length > 40) return;
    rings.push({ x, y, r: 2, max, color: color || '#bfe4ff', w: width || 3, spd: speed || 640, life: 1 });
  }

  // ---- background ash
  const ash = [];
  for (let i = 0; i < 70; i++) ash.push({ x: Math.random() * 2000, y: Math.random() * 1200, vx: rand(-6, 2), vy: rand(-14, -4), r: rand(0.6, 2), a: rand(0.03, 0.10), far: i % 2 === 0 });
  function updateAsh(dt) {
    for (const a of ash) {
      const m = a.far ? 0.45 : 1;
      a.x += a.vx * m * dt; a.y += a.vy * m * dt;
      if (a.y < -5) { a.y = H + 5; a.x = Math.random() * W; }
      if (a.x < -5) a.x = W + 5; else if (a.x > W + 5) a.x = -5;
    }
  }

  // ---- spawning
  function edgePos() {
    const side = Math.floor(rand(0, 4));
    if (side === 0) return { x: rand(0, W), y: -30 };
    if (side === 1) return { x: W + 30, y: rand(0, H) };
    if (side === 2) return { x: rand(0, W), y: H + 30 };
    return { x: -30, y: rand(0, H) };
  }
  // ---- ZAMAN TABANLI TASARIM (Megabonk mantığı): koşu SONSUZ, zafer yok.
  // Zorluk TAMAMEN süreye bağlı (seviye sadece güç kazandırır). İçerik bittikten sonra
  // (yeni düşman/boss/kart kalmayınca) tehdit kademeli olarak acımasızlaşır → ölüm kaçınılmaz.
  // Amaç: "ne kadar dayanabilirsin?" — süre ve skor rekoru kovalamak.
  const CONTENT_END = 480;                              // 8 dk: tüm düşman tipleri açıldı, ÖLÜMCÜL EVRE başlar
  const CHALLENGE_AT = [90, 270, 450];                  // MEYDAN OKUMA sunağı: 1:30, 4:30, 7:30
  const WRAITH_AT = 480;                                // 8 dk: HAYALET sahneye çıkar (boss'ların yerine)
  const REAPER_AT = 720;                                // 12 dk: KARA HAYALET — aynı silüet, şeytani hâli
  // düşmanların ne zaman devreye gireceği — yavaş ve okunur tempo (eskisi 2. dakikada hepsini açıyordu)
  const ENEMY_DEBUT = [
    { type: 'brute',    at: 45,  name: 'GOLEM',       color: '#b388ff' },
    { type: 'swarm',    at: 90,  name: 'SWARMLING', color: '#a0ff6f' },
    { type: 'dart',     at: 140, name: 'DARTER',        color: '#7bf5ff' },
    { type: 'splitter', at: 195, name: 'SPLITTER',     color: '#8affc0' },
    { type: 'bomber',   at: 250, name: 'BOMBER',     color: '#ff8a3a' },
    { type: 'spitter',  at: 310, name: 'SPITTER',       color: '#ff7ab8' },
    { type: 'charger',  at: 370, name: 'CHARGER',     color: '#ffcf4a' },
    { type: 'healer',   at: 430, name: 'HEALER',      color: '#7bffce' },
    { type: 'summoner', at: 490, name: 'SUMMONER',    color: '#c98aff' },
    { type: 'juggernaut', at: 550, name: 'JUGGERNAUT',     color: '#ff5a4a' },
    { type: 'wraith',  at: 480, name: 'WRAITH',       color: '#8fd8ff' },
    { type: 'reaper',  at: REAPER_AT, name: 'REAPER',  color: '#ff3a6a' }   // tablo ile REAPER_AT tek kaynaktan
  ];
  // Faz duyuruları: içerik bittikten sonra tırmanışın başladığını oyuncuya bildirir.
  // (Çarpan bu tablodan değil, aşağıdaki sürekli formülden gelir — sonsuza dek artar.)
  const PHASES = [
    { at: 480,  name: 'LETHAL PHASE',   desc: 'Nothing new arrives now — they just get stronger.', color: '#ff5a4a' },
    { at: 660,  name: 'APOCALYPSE',        desc: 'The horde is rabid. How long can you last?',              color: '#ff2a1a' },
    { at: 840,  name: 'INFERNO',       desc: 'Past this point is legend territory.',                     color: '#ffd700' },
    { at: 1020, name: 'END OF ASHES',  desc: 'Nobody has lasted this long.',                           color: '#ff6ad5' }
  ];
  // SONSUZ tırmanış: 8. dakikaya kadar 1x, sonrasında her 60 saniyede ~1.5x katlanır.
  // 12dk ≈ 2.3x · 15dk ≈ 7.6x · 20dk ≈ 58x · 25dk ≈ 440x → ölüm er ya da geç kaçınılmaz.
  // 8. dakikadan sonra her TAM DAKİKADA bir basamak: 1.5x, 2.25x, 3.4x, 5x ...
  // (sürekli formül yerine basamak: oyuncu "yine zorlaştı" anını net hissediyor)
  const lateMinute = () => (time < CONTENT_END ? 0 : Math.floor((time - CONTENT_END) / 60) + 1);
  function phaseMul() {
    if (time < CONTENT_END) return 1;
    return Math.pow(1.5, lateMinute());
  }
  // 10dk sonrası her 3 dakikada bir "TEHDİT SEVİYESİ" duyurusu (sonsuz döngü)
  function threatTier() { return time < CONTENT_END ? 0 : Math.floor((time - CONTENT_END) / 180) + 1; }
  // Survival tehdit çarpanı: süreyle üstel + faz sıçramaları.
  // 1dk~1.7x, 3dk~4.4x, 5dk~8x, 10dk~21x (×3.2 faz), 12dk (×8), 14dk (×18)
  const menace = () => (1 + Math.pow(time / 78, 1.45)) * phaseMul();
  // DÜŞMAN HASARI menace'a BAĞLI DEĞİL. menace üssel büyüyor (phaseMul = 1.5^dakika);
  // hasar ona bağlıyken 19. dakikada tek temas 107.206 hasar veriyordu — oyuncunun
  // canı tam build'de ~226, yani her dokunuş anında öldürücüydü.
  // HASAR EĞRİSİ — tasarım kararı: tek vuruşta ölüm YASAK DEĞİL, sadece GEÇ olsun.
  // Hedef (hayalet taban hasarı 24, kara hayalet 36):
  //   dk8  ×4.3  → orta build'in canının ~%31'i (3 dokunuş)
  //   dk13 ×13.9 → ORTA BUILD TEK VURUŞTA ÖLÜR — kara hayalet debütü de burada
  //   dk16 ×24   → tam build'in %49'u (2 dokunuş)
  //   dk20 ×44   → tam build'in %91'i        dk22 ×57 → tam build de tek vuruşta ölür
  // Eğri üssel (kuvvet 2.8) çünkü ölüm KAÇINILMAZ olmalı; 5. dakikaya kadar
  // çarpan 2'nin altında, yani erken oyun bundan hiç etkilenmiyor.
  const dmgMul = () => 1 + Math.pow(time / 60, 2.8) * 0.0098;
  // CAN da menace'tan ayrildi. menace ussel (1.5^dakika) oldugu icin dusman cani
  // 25. dakikada 148 MILYONA cikiyordu: oyuncunun hasari ~1.200/sn'de plato yaptigi
  // icin bu "dusman" degil, oldurulemez bir duvar demekti. Yeni egri oyuncunun guc
  // platosuna oturuyor: hayaleti oldurmek gec oyunda ~8-17 saniye surer.
  // menace hala SPAWN HIZINI besliyor, yani baski azalmiyor — kalabaliktan geliyor.
  const hpMul = () => 1 + Math.pow(time / 60, 1.05) * 0.28;
  // HAYALET/KARA HAYALET CANI — PARABOLİK, ve DEBÜTTE DÜŞÜK.
  //
  // ÖLÇÜLEN HATA: canlar boss seviyesindeydi (9. dk'da 19.557 — aynı dakikadaki
  // elitin 13 katı) ve spawn hızı saniyede 5-28. Sonuç: 20 saniyede sadece 2-12
  // düşman ölüyor, performans tavanı (95) 9. dakikadan itibaren SÜREKLİ dolu
  // kalıyordu. Ekranın tıkanmasının sebebi kalabalık değil, ÖLMEYEN düşmandı:
  // XP, altın, kombo ve ganimet akışı komple duruyordu.
  //
  // Yeni eğri: debütte hayalet ~2.600 (elitin ~2 katı, hızla ölür), sonra
  // dakikanın KARESİYLE sertleşir — oyuncunun gücü plato yaptığı için makas
  // giderek açılır ve ölüm kaçınılmaz olur.
  //   hayalet      dk8 2.600 · dk13 5.900 · dk16 10.700 · dk20 20.400 · dk30 61.000
  //   kara hayalet dk13 17.700 · dk20 61.000 · dk30 183.000
  const hayaletDk = () => Math.max(0, time - WRAITH_AT) / 60;
  // PARABOLIK: kare terim 0.022 -> 0.10. Eski egride 19. dakikada carpan
  // yalnizca 4.2 idi; oyuncunun gucu ayni surede daha hizli buyudugu icin
  // kesim hizi hic dusmuyor ve hicbir hayalet oyuncuya YAKLASAMIYORDU.
  //   dk 9  1.20   dk 12  2.00   dk 15  6.60   dk 19  14.2   dk 25  30.6
  const hayaletHpMul = () => { const d = hayaletDk(); return 1 + d * 0.10 + d * d * 0.10; };
  // ---- DUSMAN HIZ CARPANI --------------------------------------------------
  // OLCULEN HATA (px/sn): oyuncu zayif build 235 · orta 330 · tam 580.
  //   dk 10 hayalet 116 · dk 12 reaper 206 · dk 16 reaper 336 · dk 20 reaper 464
  // Yani HICBIR dusman HICBIR oyuncuyu yakalayamiyordu. Can ve hasar dogruydu
  // (dk 12'de tek temas 407 hasar, dk 20'de 1586 — hepsi tek atiyor) ama hicbiri
  // DEGMIYORDU: iyi oyuncu sonsuza kadar kaciyor, kotu oyuncu da olmuyordu.
  //
  // Tasarim niyeti: kotu build BEYAZ HAYALETE (dk 8-12) olmeli, kara hayaleti
  // goren de birkac dakika icinde olmeli. Bunun tek yolu hizi oyuncununkinin
  // UZERINE cikarmak.
  //
  // 8. dakikaya kadar eski yumusak egri korunuyor — erken oyun kacilabilir
  // kalmali, zorluk oradan gelmiyor. 'OLUMCUL EVRE' duyurusuyla birlikte egri
  // sertlesiyor; oyuncu o ani zaten bir pankartla goruyor.
  //   YENI (taban hayalet 59, reaper 58):
  //   dk 8  177 · dk 10 259 · dk 12 368 · dk 14 529 · dk 16 750 · dk 18+ tavan 812
  //   -> dk 10'da zayif build (235), dk 12'de orta build (330), dk 16'da TAM
  //      build (580) yakalaniyor. Tavan 812 px/sn: ekrani 1.6 saniyede geciyor.
  // MUTLAK HIZ TAVANI. Carpani sinirlamak yetmiyor: taban hiz da sureyle
  // buyuyor (58 + difficulty*0.25), ikisi carpilinca 20. dakikada 1.337 px/sn
  // cikiyordu — ekrani 0.96 saniyede geciyor, yani okunmuyor. 900 px/sn ekrani
  // 1.4 saniyede geciyor: tam build'den (580) belirgin sekilde hizli, kacis
  // imkansiz, ama gozle takip edilebilir.
  const HIZ_TAVAN = 900;
  const hizCarpani = () => {
    const m = menace();
    if (time < CONTENT_END) return Math.min(3.2, Math.pow(m, 0.24));
    return Math.min(14, Math.pow(m, 0.35));
  };
  function pickType() {
    const r = Math.random(), t = time;
    // 10dk SONRASI: hayaletler sahneye çıkar ve BASKIN tip olur (boss artık gelmiyor).
    // 15dk sonrası daha şeytani versiyonu (KARA HAYALET) karışıma girer.
    // NOT: AYRI bir zar atılıyor — `r`'yi kullanırsak alttaki eşik zinciri komple yutulur
    // ve diğer düşman tipleri hiç spawn olmaz (çeşitlilik ölür).
    // 10dk sonrasi HAYALET baskin tip: sahnenin buyuk cogunlugu hayalet olur ve
    // oran dakika bazinda tirmanir. 15dk'da KARA HAYALET devrali.
    // 12. DAKIKADAN SONRA SADECE KARA HAYALET.
    // Kullanici istegi: gec oyunda sahne tek bir tehdide odaklansin. Yan
    // urunu performans: tek sprite, tek boyut, tek davranis.
    if (t >= REAPER_AT) return 'reaper';
    if (t >= WRAITH_AT) {
      // NOT: buraya yalnizca WRAITH_AT <= t < REAPER_AT araliginda gelinir
      // (12. dakika ve sonrasi yukarida donuyor). Eskiden burada t >= REAPER_AT
      // icin ayri kollar vardi; hicbir zaman calismiyorlardi.
      const dk = (t - WRAITH_AT) / 60;
      if (Math.random() < Math.min(0.80, 0.55 + dk * 0.05)) return 'wraith';
      // Kalan az sayidaki dolgu dusman TEK DUZE olsun (kullanici istegi): gec oyunda
      // ceset kalabaligi degil, hayalet baskisi hissedilsin.
      return 'chaser';
    }
    // en gec açılan uygun tipten geriye dogru şans ver
    if (t > 550 && r < 0.07) return 'juggernaut';
    if (t > 490 && r < 0.08) return 'summoner';
    if (t > 430 && r < 0.10) return 'healer';
    if (t > 370 && r < 0.13) return 'charger';
    if (t > 310 && r < 0.14) return 'spitter';
    if (t > 250 && r < 0.15) return 'bomber';
    if (t > 195 && r < 0.17) return 'splitter';
    if (t > 140 && r < 0.24) return 'dart';
    if (t > 90 && r < 0.30) return 'swarm';
    if (t > 45 && r < 0.32 + clamp(time * 0.0004, 0, 0.22)) return 'brute';
    return 'chaser';
  }
  // Performans tavani. TUM spawn yollari buna uymak zorunda (boss haric):
  // bolunen cocuklar / elit / cagirici ufakliklari eskiden tavani atliyordu.
  const capDolu = () => enemies.filter(e => !e.boss).length >= perfEnemyCap();
  function spawnEnemy(atX, atY, forceType) {
    const p = atX !== undefined ? { x: atX, y: atY } : edgePos();
    const t = forceType || pickType(), d = difficulty, D = diff || DIFFS.normal;
    let e;
    if (t === 'dart')            e = { type: t, x: p.x, y: p.y, r: 8,  hp: 12 + d * 0.9, speed: 150 + d * 1.6, dmg: 8,  score: 15, xpv: 1, color: '#7bf5ff' };
    else if (t === 'brute')      e = { type: t, x: p.x, y: p.y, r: 19, hp: 70 + d * 2.6, speed: 55 + d * 0.8,  dmg: 20, score: 50, xpv: 3, color: '#b388ff' };
    else if (t === 'spitter')    e = { type: t, x: p.x, y: p.y, r: 12, hp: 34 + d * 1.6, speed: 62,            dmg: 12, score: 25, xpv: 2, color: '#ff7ab8', shot: rand(1, 2) };
    else if (t === 'splitter')   e = { type: t, x: p.x, y: p.y, r: 15, hp: 40 + d * 1.5, speed: 60 + d * 0.7,  dmg: 12, score: 20, xpv: 2, color: '#8affc0', gen: 0 };
    else if (t === 'swarm')      e = { type: t, x: p.x, y: p.y, r: 6,  hp: 8 + d * 0.5,  speed: 130 + d * 1.4, dmg: 6,  score: 8,  xpv: 1, color: '#a0ff6f' };
    else if (t === 'bomber')     e = { type: t, x: p.x, y: p.y, r: 13, hp: 30 + d * 1.4, speed: 110 + d * 1.2, dmg: 26, score: 30, xpv: 2, color: '#ff8a3a', fuse: 0 };
    else if (t === 'healer')     e = { type: t, x: p.x, y: p.y, r: 14, hp: 55 + d * 2,   speed: 48,            dmg: 8,  score: 60, xpv: 3, color: '#7bffce', healcd: 0 };
    else if (t === 'charger')    e = { type: t, x: p.x, y: p.y, r: 14, hp: 45 + d * 1.6, speed: 70,            dmg: 24, score: 35, xpv: 2, color: '#ffcf4a', cst: 'aim', ct: 1.2 };
    else if (t === 'summoner')   e = { type: t, x: p.x, y: p.y, r: 16, hp: 90 + d * 2.4, speed: 40,            dmg: 10, score: 80, xpv: 4, color: '#c98aff', sumcd: 3 };
    else if (t === 'juggernaut') e = { type: t, x: p.x, y: p.y, r: 30, hp: 260 + d * 5,  speed: 34 + d * 0.3,  dmg: 34, score: 120, xpv: 5, color: '#ff5a4a' };
    // HAYALET (10dk+): devasa can havuzu, yavaş, çok sert vurur ama tek atmaz.
    // Süzülerek gelir, saydamdır, vurulduğunda kısa süre yarı-saydamlaşır.
    // TABAN HIZ 42 -> 59. Olculdu: 10. dakikada hayaletin hizi 116 px/sn iken
    // EN ZAYIF oyuncu 235 px/sn gidiyordu — yani hayalet kimseyi yakalayamiyor,
    // sadece ekranda duruyordu. Kotu build'in beyaz hayalete olmesi gerekiyor.
    else if (t === 'wraith')     e = { type: t, x: p.x, y: p.y, r: 26, hp: 2200, speed: 59 + d * 0.2, dmg: 24, score: 400, xpv: 14, color: '#8fd8ff', ghostly: 1, fade: 0 };
    // KARA HAYALET (15dk+): aynı silüet, şeytani renk — hayaletin çok daha güçlü hâli.
    else if (t === 'reaper')     e = { type: t, x: p.x, y: p.y, r: 32, hp: 6200, speed: 58 + d * 0.25, dmg: 36, score: 1100, xpv: 30, color: '#ff3a6a', ghostly: 1, fade: 0 };
    else                         e = { type: 'chaser', x: p.x, y: p.y, r: 11, hp: 22 + d * 1.3, speed: rand(72, 104) + d * 1.1, dmg: 10, score: 10, xpv: 1, color: '#6f9dff' };
    // SURVIVAL ölçekleme: zamanla üstel artan can+hasar → hiçbir build sonsuza dek ölümsüz olamaz
    const m = menace();
    e.hp = e.hp * D.ehp * (e.ghostly ? hayaletHpMul() : hpMul()); e.dmg = e.dmg * D.edmg * dmgMul();
    e.speed *= hizCarpani();
    if (time >= CONTENT_END) e.speed = Math.min(e.speed, HIZ_TAVAN);
    e.maxHp = e.hp; e.ocd = 0; e.ph = rand(0, TAU); e.rot = rand(0, TAU); e.ang = 0;
    e.rFull = e.r; e.spawnT = 0.35;                  // belirme animasyonu
    if (OMUR) e.dogum = time;                        // denge ölçümü (varsayılan kapalı)
    e.entered = onScreen(e) ? 1 : 0;                // ekran içinde doğduysa hemen vurulabilir
    // yeni düşman ilk kez sahnede → dalga duyurusu
    if (!introduced[t] && !forceType) {
      introduced[t] = 1;
      const info = ENEMY_DEBUT.find(x => x.type === t);
      // Ad tr() ile sarili: bugun hepsi ozel isim (KEEP_EN) ve degismiyor, ama
      // bir dil yarin cevirmek isterse birlesim yolu onu sessizce yutmasin.
      if (info && time > 5) { showBanner('NEW THREAT: ' + tr(info.name), info.color); SFX.wave(); }
    }
    enemies.push(e);
    return e;
  }
  // bölünen düşman çocuğu (özellik 7)
  function spawnSplit(px, py, gen) {
    if (capDolu()) return;                 // cocuklar da tavana tabi
    const D = diff || DIFFS.normal;
    const hp = 20 * D.ehp * hpMul();
    const e = { type: 'splitter', x: px, y: py, r: 10, hp, speed: 90 + difficulty, dmg: 8 * D.edmg * dmgMul(),
      score: 10, xpv: 1, color: '#8affc0', gen, maxHp: hp, ocd: 0, ph: rand(0, TAU), rot: 0, ang: 0, rFull: 10, spawnT: 0.2 };
    enemies.push(e);
  }
  const ELITE_MODS = [
    { id: 'shielded', name: 'Shielded', color: '#7bd8ff', hp: 1.6 },
    { id: 'swift',    name: 'Nimble',    color: '#7bffce', speed: 1.7 },
    { id: 'volatile', name: 'Volatile',color: '#ff7a4a', hp: 0.9 }   // ölünce patlar
  ];
  function spawnElite() {
    if (capDolu()) { eliteT = 12; return; }   // tavan doluysa biraz sonra tekrar dene
    const D = diff || DIFFS.normal;
    const p = edgePos(); let hp = 380 * D.ehp * hpMul();
    const mod = ELITE_MODS[Math.floor(Math.random() * ELITE_MODS.length)];   // elit modifikatörü (özellik 6)
    hp *= mod.hp || 1;
    enemies.push({ type: 'elite', elite: true, mod: mod.id, modName: mod.name, modColor: mod.color,
      x: p.x, y: p.y, r: 30, hp, maxHp: hp, speed: 42 * (mod.speed || 1), dmg: 30 * D.edmg * dmgMul(),
      score: 200, xpv: 3, color: '#d5a0ff', ocd: 0, ph: rand(0, TAU), rot: 0, ang: 0 });
    toast('ELITE: ' + tr(mod.name), true);
    addShake(8); SFX.big();
  }
  function spawnStatue() {
    if (enemies.filter(e => e.type === 'statue').length >= 2) return;
    const hp = 260 * hpMul() * 0.7;
    enemies.push({ type: 'statue', x: rand(W * 0.15, W * 0.85), y: rand(H * 0.15, H * 0.85), r: 22, hp, maxHp: hp, speed: 0, dmg: 0, score: 40, xpv: 2, color: '#c8b89a', ocd: 0, ph: rand(0, TAU), rot: 0, ang: 0 });
  }
  // ITEM DÜŞÜŞÜ — "hangisini bırakacaksın?" ekranı saniyede bir açılmasın diye kurallı.
  //  • Çanta doluyken oyuncunun 3 REDDETME hakkı var (itemSkips).
  //  • Hak bitince artık SAHİP OLMADIĞIN item düşmez → değiştirme ekranı bir daha açılmaz;
  //    onun yerine mevcut itemlerin seviye atlar, hepsi maksa altın düşer.
  const ITEM_SKIP_MAX = 3;
  // Item düşüşleri arasındaki ZORUNLU bekleme. 10dk sonrası hayaletler yığınla
  // ölünce saniyede 5-10 item düşüyor, oyuncu ne aldığını göremiyordu.
  // ---- GANIMET SOGUTMALARI ------------------------------------------------
  // Dusus oranlari OLUM BASINA idi. Olumcul evrede saniyede ~25 hayalet olunce
  // %7 guc sansi saniyede ~1.75 guc demekti: ekrana saniyede 5-10 miknatis
  // yagiyordu (kullanici sikayeti). Artik ZAMAN tabanli: bir guc dustukten
  // sonra belirli bir sure yenisi dusmez, yani odul KESIM SAYISINDAN degil
  // NADIRLIKTEN geliyor. Heykel/boss/hazine gibi HAK EDILMIS kaynaklar muaf.
  const gucDusHazir = () => gucDusCd <= 0;
  const gucDusIsaretle = () => { gucDusCd = time >= WRAITH_AT ? 26 : 13; };
  // ALTIN DA ZAMAN TABANLI. Olculdu: 13. dakikadan sonra saniyede ~30 kara
  // hayalet oluyor ve %22 sansla 2 yigin dusuyordu -> DAKIKADA 4.400 altin,
  // 20 dakikalik kosuda 43.000. Artik kesim SAYISI degil GECEN SURE belirliyor.
  const altinDusHazir = () => altinDusCd <= 0;
  const altinDusIsaretle = () => { altinDusCd = time >= WRAITH_AT ? 1.5 : 0.8; };
  const kalpDusHazir = () => kalpDusCd <= 0;
  const kalpDusIsaretle = () => { kalpDusCd = time >= WRAITH_AT ? 5 : 3; };
  function canDropItem() { return itemDropCd <= 0; }
  function markItemDrop() { itemDropCd = time >= WRAITH_AT ? 22 : 6; }
  function rollItem() {
    const ks = Object.keys(ITEM_DEFS);
    const full = runItems.length >= 3;
    if (full && itemSkips >= ITEM_SKIP_MAX) {
      const up = runItems.filter(it => it.lvl < 5).map(it => it.id);
      return up.length ? up[Math.floor(Math.random() * up.length)] : null;   // null → altına çevrilir
    }
    return ks[Math.floor(Math.random() * ks.length)];
  }
  // Item düşür; düşürecek item kalmadıysa altına çevir (oyuncu boşa çıkmasın)
  function dropItemAt(x, y, force) {
    // Bekleme dolmadiysa item yerine altin ver (oyuncu bos cikmasin).
    if (!force && !canDropItem()) {
      // TESELLİ ALTINI NADİR VE KÜÇÜK. Item beklemesi doluyken her seferinde
      // 2×10-17 altın veriliyordu; ölümcül evrede saniyede ~5 kez tetiklenip
      // TEK BAŞINA yerdeki altının %61ini üretiyordu (ölçüldü).
      // IKINCI OLCUM (20 dk, kaynak kaynak): %61'den %33'e inmisti ama HALA
      // ekonominin en buyuk kalemiydi — oysa bu oyuncunun GORDUGU bir olay
      // degil, "item beklemesi doluydu" diye verilen sessiz bir avuntu.
      // Altin NADIRLIKTEN ve GORUNUR olaylardan gelmeli: sans 0.12 -> 0.07.
      if (Math.random() < 0.07) addGold(x, y, 6 + Math.floor(rand(0, 6)), 0, 'teselli');
      return;
    }
    markItemDrop();
    const id = rollItem();
    if (id && itemDrops.length < DROP_CAP.item) itemDrops.push({ x, y, id, ph: 0 });
    else if (id) addGold(x, y, 15, 0, 'item-tavan');
    else for (let k = 0; k < 3; k++) addGold(x + rand(-20, 20), y + rand(-20, 20), 12 + Math.floor(rand(0, 10)), 0, 'item-yerine');
  }
  const randItem = () => rollItem() || Object.keys(ITEM_DEFS)[0];
  // ---- güç düşüşleri (powerup): nadir düşer, anlık büyük etki
  const POWERUPS = {
    magnet: { name: 'Magnet',         color: '#7bffce', banner: '\u26A1 MAGNET!',        apply() { triggerMagnet(); } },
    // DONDURMA: sadece O AN sahnede olanları dondurur (e.frz). Yeni doğanlar donmaz,
    // yoksa "spawn durdu" gibi hissettiriyordu. Ayrıca çok nadir düşer (POWER_WEIGHTS).
    freeze: { name: 'Glacier',        color: '#9fd0ff', banner: '\u2744 FREEZE!',        apply() { freezeT = Math.max(freezeT, 4); for (const en of enemies) en.frz = 4; addParticles(player.x, player.y, '#9fd0ff', 24, 260); } },
    haste:  { name: 'Windfoot',       color: '#7bf5ff', banner: '💨 HASTE!',       apply() { hasteT = 6; } },
    invuln: { name: 'Ashveil',        color: '#fff3d6', banner: '\u2726 INVINCIBLE!',      apply() { invulnT = 4; shieldT = Math.max(shieldT, 4); } },
    rage:   { name: 'Ember Rage',     color: '#ff5a4a', banner: '🔥 DAMAGE BURST!', apply() { rageT = 7; } },
    // ALTIN YAGMURU degeri difficulty ile sinirsiz buyuyordu: 15. dakikada tek
    // alimda 140+ altin veriyordu ve gucler saniyede birkac kez dusuyor. Ust sinir kondu.
    gold:   { name: 'Gold Rain',      color: '#ffd700', banner: '💰 GOLD RAIN!',   apply() { const g = 30 + Math.min(45, Math.floor(difficulty)); goldRun += g; altinSay('guc-altin-yagmuru', g); toast('+' + g + ' gold', true); for (let k = 0; k < 16; k++) addParticles(player.x, player.y, '#ffd700', 2, 260); } },
    nuke:   { name: 'Ash Storm',      color: '#ff8a3a', banner: '\u2604 ASH STORM!',    apply() { for (const en of enemies) if (!en.boss && en.type !== 'statue') hurtEnemy(en, 1e9, true); addShake(6); flash = 0.6; } }
  };
  // Powerup çekiliş AĞIRLIKLARI — dondurma bilerek çok nadir (oyunu durduruyor gibi hissettiriyor)
  const POWER_WEIGHTS = { magnet: 34, nuke: 26, gold: 14, rage: 10, haste: 8, invuln: 7, freeze: 0.05 };
  const POWER_KINDS = Object.keys(POWERUPS);
  function rollPower() {
    let tot = 0; for (const k of POWER_KINDS) tot += POWER_WEIGHTS[k] || 1;
    let r = Math.random() * tot;
    for (const k of POWER_KINDS) { r -= (POWER_WEIGHTS[k] || 1); if (r <= 0) return k; }
    return POWER_KINDS[0];
  }
  const DROP_CAP = { power: 10, item: 12, heart: 30 };
  // Yakindaki altini BIRLESTIR (bkz. yukaridaki not). MERGE_R yaricapindaki
  // bir parca varsa yeni nesne acilmaz, degeri artar.
  const GOLD_MERGE_R2 = 30 * 30;
  // ALTIN KAYNAK SAYACI (yalnizca olcum acikken calisir; uretimde tek bir
  // null kontrolu). 'kaynak' verilmezse 'bilinmeyen' sayilir.
  function altinSay(kaynak, v) {
    if (!OMUR) return;
    const a = OMUR.__altin || (OMUR.__altin = {});
    a[kaynak || 'bilinmeyen'] = (a[kaynak || 'bilinmeyen'] || 0) + v;
  }
  function addGold(x, y, v, ph, kaynak) {
    altinSay(kaynak, v);
    // Yalnizca SON eklenenlere bak: ayni kesimden gelen parcalar zaten yan yana
    // dusuyor. Tum diziyi taramak, yogun sahnede her dususte O(n) demekti.
    const bas = Math.max(0, goldDrops.length - 12);
    for (let i = goldDrops.length - 1; i >= bas; i--) {
      const g = goldDrops[i];
      if (dist2(g.x, g.y, x, y) < GOLD_MERGE_R2) { g.v += v; return; }
    }
    goldDrops.push({ x, y, v, ph: ph === undefined ? 0 : ph });
  }
  function dropPower(x, y, kind) {
    // Tavan EKLEME aninda: toplu olumde (Kul Firtinasi) tek karede 40+ guc
    // dusuyordu; update() basindaki kirpma bir kare gec kaliyordu.
    if (powerups.length >= DROP_CAP.power) return;
    kind = kind || rollPower();
    powerups.push({ x, y, kind, ph: 0, ttl: 16 });
  }
  function triggerMagnet() {
    // SARSINTI YOK. Miknatis olumcul evrede saniyede birkac kez toplaniyor ve
    // her seferinde ekran sarsilip agir cekime giriyordu: oyun kasiyor gibi
    // hissettiriyordu. Etki artik yalnizca kisa bir parlama.
    magnetAllT = 3.5; flash = Math.max(flash, 0.3);
    // NOT: burada bir zamanlar pOut()/pIn('kozler') vardi. Bu fonksiyon CIZIM
    // degil GUNCELLEME yolunda calisiyor; profil bolumunu ortasindan kesip
    // hicbir zaman kapanmayan bir bolum aciyordu, yani olcumu bozuyordu.
    if (dm(32)) for (const m of motes) { const a = Math.atan2(player.y - m.y, player.x - m.x); m.vx = Math.cos(a) * 900; m.vy = Math.sin(a) * 900; }
    SFX.magnet();
  }
  function dropLoot(e) {
    const gmul = 1 + 0.5 * (upLvls.greed || 0);
    const luck = 1 + 0.5 * (upLvls.luck || 0) + 0.08 * itemLvl('lucky') + perkVal('p_luck');   // Şans kartı + Şans Nalı + kalıcı güçlendirme
    const r = Math.random() / gmul;
    if (e.type === 'statue') {
      if (!meta.counters) meta.counters = { bosses: 0, statues: 0 };
      meta.counters.statues++;
      if (meta.counters.statues >= 5) unlockAch('statue5');
      if (Math.random() < 0.55) dropItemAt(e.x, e.y);          // heykel: artik garanti degil
      for (let k = 0; k < 5; k++) addGold(e.x + rand(-24, 24), e.y + rand(-24, 24), 4 + Math.floor(rand(0, 5)), rand(0, TAU), 'heykel');
      if (Math.random() < 0.16 * luck) dropPower(e.x + 26, e.y);
      toast('Monolith shattered \u2014 item dropped!', true);
      return;
    }
    // HAYALETLER: 10dk sonrası boss yerine geçtikleri için ganimetleri de boss gibi cömert
    if (e.ghostly) {
      // Hayaletler olumcul evrenin BASKIN dusmani: saniyede birkaci oluyor.
      // Eski oranlarla ekran surekli ganimet yagiyordu (her guc alimi ayrica
      // sarsinti + flash demek). Oranlar buna gore dusuruldu.
      if (kalpDusHazir() && hearts.length < DROP_CAP.heart && Math.random() < (e.type === 'reaper' ? 0.55 : 0.30)) { hearts.push({ x: e.x, y: e.y, ph: 0 }); kalpDusIsaretle(); }
      // ALTIN ARTIK ŞANSA BAĞLI. Her hayalet garanti 2 (kara hayalet 5) yığın
      // düşürüyordu; ölümcül evrede saniyede ~25 hayalet ölünce bu, saniyede
      // ~375 altın demekti — tek koşuda 80.000+ birikiyor ve hem tüccar hem
      // kalıcı güçler anlamsızlaşıyordu. Kara hayalet hâlâ belirgin şekilde
      // daha cömert; ödül hissi ölüm SAYISINDAN değil, NADİRLİKTEN geliyor.
      if (altinDusHazir() && Math.random() < 0.6) {
        altinDusIsaretle();
        const yigin = e.type === 'reaper' ? 2 : 1;
        for (let k = 0; k < yigin; k++) addGold(e.x + rand(-30, 30), e.y + rand(-30, 30), 3 + Math.floor(rand(0, 4)), rand(0, TAU), 'hayalet');
      }
      if (gucDusHazir() && Math.random() < 0.5 * luck) { dropPower(e.x + rand(-20, 20), e.y); gucDusIsaretle(); }
      if (Math.random() < (e.type === 'reaper' ? 0.10 : 0.03) * luck) dropItemAt(e.x, e.y);
      return;
    }
    const big = e.type === 'brute' || e.type === 'elite' || e.type === 'juggernaut';
    if (big) {
      if (r < 0.12 && kalpDusHazir()) { hearts.push({ x: e.x, y: e.y, ph: 0 }); kalpDusIsaretle(); }
      else if (r < 0.26) addGold(e.x, e.y, 8 + Math.floor(rand(0, 8)), 0, 'iri-dusman');
      if (gucDusHazir() && Math.random() < 0.10 * luck) { dropPower(e.x, e.y); gucDusIsaretle(); }
      if (e.type === 'elite' && Math.random() < 0.18) dropItemAt(e.x, e.y);
    } else {
      if (r < 0.03) addGold(e.x, e.y, 3 + Math.floor(rand(0, 4)), 0, 'dusman');
      if (gucDusHazir() && Math.random() < 0.02 * luck) { dropPower(e.x, e.y); gucDusIsaretle(); }
    }
  }
  function pickupItem(id) {
    // Tanimsiz item id'si runItems'a girerse CIZIM dongusu patliyor
    // (ITEM_DEFS[id].color -> undefined). Kapida durdur.
    if (!ITEM_DEFS[id]) { console.warn('bilinmeyen item:', id); return; }
    const have = runItems.find(it => it.id === id);
    if (have) {
      if (have.lvl < 5) { have.lvl++; toast(tr(ITEM_DEEFS_NAME(id)) + ' Lv ' + have.lvl + '!', true); SFX.buy(); }
      else { goldRun += 20; altinSay('item-max', 20); toast(tr(ITEM_DEEFS_NAME(id)) + ' already Lv5 \u2014 +20 gold', true); SFX.buy(); }
    } else if (runItems.length < 3) {
      runItems.push({ id, lvl: 1 });
      if (runItems.length === 3) unlockAch('items3');
      toast(tr(ITEM_DEEFS_NAME(id)) + ' equipped!', true); SFX.buy();
    } else if (itemSkips >= ITEM_SKIP_MAX) {
      // Reddetme hakkı bitti: bir daha "hangisini bırakacaksın?" diye SORMA.
      // (10dk+ sürekli açılıp oyunu kesiyordu.) Item altına çevrilir.
      goldRun += 30; altinSay('item-kilitli', 30); toast(tr(ITEM_DEEFS_NAME(id)) + ' \u2192 +30 gold (loadout locked)', true); SFX.buy();
    } else {
      pendingItem = id; state = 'itemswap'; SFX.ui();
    }
  }
  const ITEM_DEEFS_NAME = id => ITEM_DEFS[id].name;
  function swapItem(i) {
    if (state !== 'itemswap' || !pendingItem || !runItems[i]) return;
    const old = runItems[i];
    runItems[i] = { id: pendingItem, lvl: 1 };
    toast(tr(ITEM_DEEFS_NAME(runItems[i].id)) + ' ⇄ ' + tr(ITEM_DEEFS_NAME(old.id)), true);
    pendingItem = null; state = 'play'; SFX.buy();
  }
  function skipSwap() {
    if (state !== 'itemswap') return;
    itemSkips++;
    goldRun += 25; altinSay('item-atlama', 25);
    const kalan = ITEM_SKIP_MAX - itemSkips;
    toast(kalan > 0 ? 'Item skipped \u2014 +25 gold  (skips left: ' + kalan + ')'
                    : 'Loadout locked \u2014 no new items will drop, existing ones level up', true);
    if (kalan === 0) showBanner('LOADOUT LOCKED', '#ffd700');
    pendingItem = null; state = 'play'; SFX.ui();
  }
  function openChest() {
    choices = pickChoices();
    if (choices.length === 0) { player.hp = Math.min(player.maxHp, player.hp + 30); meta.gold += 25; saveMeta(); toast('+25 gold', true); return; }
    SFX.lvl(); state = 'upgrade';
  }

  // ---- koşu içi mağaza (goldRun ile ödenir; kalan altın koşu sonunda meta'ya döner)
  const SHOP_POOL = [
    { id: 'heal',   name: 'Instant Heal',    color: '#ff7a9a', cost: 35,  desc: 'Fully restore your health.',            buy() { player.hp = player.maxHp; } },
    { id: 'maxhp',  name: 'Max Health +40',  color: '#ff7a4a', cost: 70,  desc: 'Max health +40 and heal.',          buy() { player.maxHp += 40; player.hp += 40; } },
    { id: 'dmg',    name: 'Ember Rage',      color: '#ffb347', cost: 90,  desc: 'Permanent +25% damage (this run).',      buy() { runBuffs.dmg = (runBuffs.dmg || 0) + 0.25; } },
    { id: 'orbit',  name: 'Extra Ember',     color: '#ffcf8a', cost: 80,  desc: 'Add +1 ember to your orbit.',            buy() { player.orbs++; } },
    { id: 'armor',  name: 'Ash Armor',       color: '#c9d4e8', cost: 75,  desc: 'Damage taken -10%.',                 buy() { player.armor = Math.min(0.55, (player.armor || 0) + 0.10); } },
    { id: 'speed',  name: 'Windfoot',        color: '#7bf5ff', cost: 55,  desc: 'Move speed +20%.',                buy() { player.speed *= 1.2; } },
    { id: 'xpb',    name: 'Wisdom Dust',     color: '#7bd8ff', cost: 80,  desc: 'Permanent +25% XP (this run).',         buy() { runBuffs.xp = (runBuffs.xp || 0) + 0.25; } },
    { id: 'level',  name: 'Instant Level',   color: '#ffe9a8', cost: 100, desc: 'Gain +1 level instantly.',            buy() { xp += xpNext; } },
    { id: 'nuke',   name: 'Ash Storm',       color: '#ff5a4a', cost: 60,  desc: 'Incinerate every minion on screen.',    buy() { for (const e of enemies) if (!e.boss && e.type !== 'statue') hurtEnemy(e, 99999, true); addShake(10); } },
    { id: 'crit',   name: 'Keen Ember',      color: '#ff5a4a', cost: 85,  desc: 'Crit chance +12%.',                 buy() { player.crit = (player.crit || 0) + 0.12; } }
  ];
  // Mağaza enflasyonu: dakika ilerledikçe fiyat artar (geç oyunda altın bolluğu dengelensin).
  // 0dk 1.00x · 5dk 1.25x · 10dk 1.50x · 15dk 1.85x · 20dk 2.30x  (tavan 3x)
  const shopInflation = () => Math.min(3, 1 + time / 1200 + Math.pow(Math.max(0, time - CONTENT_END) / 600, 1.4));
  const shopPrice = (base) => Math.round(base * shopInflation() / 5) * 5;
  function openShop() {
    const pool = SHOP_POOL.slice();
    for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
    // fiyat AÇILIŞ ANINDA sabitlenir (raftaki etiket alışveriş sırasında değişmesin)
    shopItems = pool.slice(0, 4).map(it => ({ ...it, cost: shopPrice(it.cost), sold: false }));
    state = 'shop'; SFX.lvl();
  }
  function buyShopItem(i) {
    const it = shopItems[i];
    if (!it || it.sold || state !== 'shop') return;
    if (goldRun < it.cost) { SFX.deny(); toast('Not enough gold (' + it.cost + ' needed)'); return; }
    goldRun -= it.cost; it.buy(); it.sold = true;
    shopBought[it.id] = (shopBought[it.id] || 0) + 1;
    addParticles(player.x, player.y, it.color, 20, 240);
    toast(tr(it.name) + ' purchased!', true); SFX.buy();
    // seviye atladıysa (level item) upgrade ekranını sonraya bırakma — mağazadan çıkınca işlenecek
  }
  function rerollShop() {
    if (state !== 'shop') return;
    if (goldRun < 20) { SFX.deny(); toast('Reroll costs 20 gold'); return; }
    goldRun -= 20; openShop();
  }
  function closeShop() {
    state = 'play';
    // Sayaç mağaza KAPANINCA kurulur. Eskiden tüccar sahadayken de işliyordu:
    // 70 sn bekleyip alışverişi geç yaparsan hemen bir sonraki tüccar geliyordu.
    // MAGAZA ARALIGI 2 DAKIKA (Alex): sayac magaza KAPANINCA kurulur.
    merchantT = 120;
    if (xp >= xpNext) levelUp();       // mağazada 'Anında Seviye' aldıysan kart ekranı şimdi açılır
    SFX.ui();
  }

  // ---- BOSS sistemi: süreye bağlı, sürü akarken gelir (düello DEĞİL)
  // Isim ve RENK sprite'la birebir uyumlu. (Eskiden 'Kul Golemi' turuncuydu ama
  // gorseli mor ametist tasi; kaos bossu altin sariydi ama gorseli kara girdap.)
  // Besi de mor ailesinde ama tonlari ayri - can barlari birbirine karismiyor.
  const BOSSES = [
    { name: 'AMETHYST GOLEM', color: '#b06aff', sprite: 'boss_golem' },   // tas govde, mor catlaklar
    { name: 'THE GREAT EYE',  color: '#c14dff', sprite: 'boss_eye' },     // dokunacli mor goz
    { name: 'SHADE DEVOURER', color: '#8f5cff', sprite: 'boss_shadow' },  // siritan kara girdap
    { name: 'CRYSTAL DRAGON', color: '#ff6ad5', sprite: 'boss_crystal' }, // magenta kristal ejderha
    { name: 'VOID MAELSTROM', color: '#7b52ff', sprite: 'boss_chaos' }    // zincirli bosluk girdabi
  ];
  function startBossWarning() {
    bossPending = false; bossWarnT = 2.4;
    bossTier = bossCount % BOSSES.length;              // sırayla: Golem → Gözcü → Gölge → Kristal → Kaos
    bossCount++;
    // NOT: artik ufakliklar KACMIYOR. Boss geldiginde sadece bir uyari + sarsinti var;
    // sürü akmaya devam ediyor ("1v1 düello" kurali kaldirildi). e.flee sadece hazine
    // goblini gibi kendi kacan tipler icin kullaniliyor.
    addShake(8); SFX.big();
  }
  function spawnBoss() {
    const p = edgePos(), def = BOSSES[bossTier], m = menace();
    // BOSS CANI — oyuncunun guc egrisine gore.
    // Eskiden `max(1, m * 0.55)` idi: menace sureyle ussel buyudugu icin boss cani
    // bir kosu boyunca 21 KAT artiyordu (3.011 -> 63.517), oyuncunun hasari ise
    // ancak 2-3 kat. Olculen sonuc: full build'de 2. dk boss'u 7 saniyede oluyor
    // (dovus yok), 8. dk boss'u 46 saniye suruyor (bitmek bilmiyor).
    // Menace'in payi ciddi sekilde yumusatildi; sureye bagli taban egriyi zaten
    // dogru sekilde tasiyor. Yeni olcum: her boss ~15-20 saniyelik bir dovus.
    const hp = (700 + time * 9) * (2.2 + Math.pow(Math.max(1, m), 0.35));
    const count = clamp(challengeMul, 1, 4);   // 1 sunak -> 2 boss, 2 sunak -> 4 boss
    const mk = (px2, py2, extra) => Object.assign({
      boss: true, type: 'boss', tier: bossTier, name: def.name, color: def.color,
      // TEMAS HASARI menace'a BAGLI DEGIL — normal dusmanlarla AYNI egride.
      // Bu satir menace kullaniyordu; oysa menace ussel (phaseMul = 1.5^dakika) ve
      // normal dusman hasari tam bu yuzden ondan AYRILMISTI (bkz. dmgMul). Boss
      // geride kalinca egri patliyordu. OLCULDU (tier 1, THE GREAT EYE):
      //   dk8   243 temas /  85 mermi      dk10   674 / 236      dk12  1.889 / 661
      //   dk16  14.102 / 4.936             dk20  97.770 / 34.220
      // Tam build'in cani ~226: dk10'da TEK MERMI oldurucuydu ve Gozcu 4'lu seri +
      // 24'luk halka atiyor. Kodun kendi hedefi de tutmuyordu (yorumda '37 -> 107'
      // yaziyordu, olculen deger dk8'de 243).
      // Yeni egri 38 * dmgMul() * tier — kara hayaletin daima ~1.18 kati:
      //   dk8 183/40   dk12 481/106   dk16 1.024/225   dk20 1.875/413
      // Tek vurusta olum dk16'dan sonra: 'olum kacinilmaz ama GEC' kurali duruyor.
      x: px2, y: py2, r: 40, hp, maxHp: hp, speed: 62, dmg: 38 * dmgMul() * (1 + bossTier * 0.12), score: 500, xpv: 5,
      ocd: 0, ph: rand(0, TAU), rot: 0, ang: 0,
      // KRITIK: boss'lar ekran-giris kapisindan MUAF. Kendi uyari bannerlari var ve
      // bazi boss AI'lari kenarda duruyor -> 'entered' hic true olmayip OLUMSUZ kaliyorlardi.
      entered: 1,
      mode: 'chase', mt: 2.4, tx: 0, ty: 0, dashA: 0, nextBurst: 0.8, volley: 0, vt: 0, alpha: 1
    }, extra || {});
    for (let i = 0; i < count; i++) {
      const q = i === 0 ? p : edgePos();
      // Her boss KENDI nesnesi. (Object.assign ile kopyalayinca alanlar paylasiliyordu.)
      enemies.push(mk(q.x, q.y, i === 0 ? null : { ph: rand(0, TAU), mt: 3.1, nextBurst: 1.4, twin: 1 }));
    }
    addShake(10); SFX.over();
  }
  // Mermiyi ATAN boss artik parametre. Eskiden global `boss`u okuyordu: ikiz boss
  // varken ikisinin mermisi de birincinin konumundan cikiyordu.
  // Boss bar blogunun bittigi Y. Toast'lar bunun ALTINDAN baslar; eskiden sabit
  // tahmin kullaniliyordu ve 4 boss'ta yazilar barlarin uzerine biniyordu.
  // Boss barlari SURE gostergesinin altindan baslar. Olumcul evrede sure, centikli
  // altin bir panoya donusup 14-74 px arasini kapliyor, altina da "TIME SURVIVED"
  // yazisi geliyor (y=88). Boss bari sabit 46'dan basladigi icin ad ve can bari tam
  // bu panonun altinda kaliyordu — 8. dakikayi gecen boss'larda okunmuyordu.
  const bossBarTop = () => (time >= CONTENT_END ? 98 : 52);
  const bossRowH = () => (liveBosses().length > 2 ? 24 : 34);
  function bossBarBottom() {
    const n = liveBosses().length;
    if (!n) return 0;
    return bossBarTop() + n * bossRowH() + 14;
  }
  function bossShoot(src, a, spd) {
    // Mermi hasari boss'un KENDI hasarindan turuyor. Sabit 12 idi ve hic buyumuyordu:
    // 8. dakikada oyuncunun cani 150+, zirhi var — mesafeden dovusen boss'lar (Gozcu,
    // Kristal, Kaos) hicbir sey yapamiyordu. Temas hasari zaten sureyle olcekleniyordu,
    // mermi de ayni egriyi izlesin.
    // 0.35 idi. Temasa girmek KACINILABILIR (boss'a dokunma), ama 24 mermilik
    // bir halkanin ya da 5 mermilik bir yelpazenin tamami kacinilabilir degil.
    // OLCULDU: 0.22 ile Golge Yutan in 5 li yelpazesi ciplak canin %130 u idi
    const dmg = Math.max(14, Math.round((src.dmg || 30) * 0.16));
    ebullets.push({ x: src.x + Math.cos(a) * src.r, y: src.y + Math.sin(a) * src.r, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd, r: 7, dmg, life: 7, ph: rand(0, TAU) });
  }
  function updateBossAI(e, dt, ang, dp) {
    e.rot += dt * 0.8;
    e.mt -= dt;
    if (e.hp / e.maxHp < e.nextBurst) {              // can eşiğinde halka patlaması
      e.nextBurst -= 0.2;
      for (let i = 0; i < 18; i++) bossShoot(e, i * TAU / 18 + e.rot, 150);
      addShake(6); SFX.nova();
    }
    if (e.tier === 0) {                              // Kül Golemi: kovala → nişan → dash
      if (e.mode === 'chase') {
        e.x += Math.cos(ang) * 65 * dt; e.y += Math.sin(ang) * 65 * dt;
        if (e.mt <= 0) { e.mode = 'tele'; e.mt = 0.7; e.tx = player.x; e.ty = player.y; e.dashA = ang; }
      } else if (e.mode === 'tele') {
        if (e.mt <= 0) { e.mode = 'dash'; e.mt = 0.55; SFX.big(); }
      } else if (e.mode === 'dash') {
        e.x += Math.cos(e.dashA) * 560 * dt; e.y += Math.sin(e.dashA) * 560 * dt;
        if (e.mt <= 0) { e.mode = 'chase'; e.mt = 2.6; }
      }
    } else if (e.tier === 1) {                       // Gözcü Kralı: mesafe + atış desenleri
      if (dp < 250) { e.x -= Math.cos(ang) * 80 * dt; e.y -= Math.sin(ang) * 80 * dt; }
      else if (dp > 380) { e.x += Math.cos(ang) * 90 * dt; e.y += Math.sin(ang) * 90 * dt; }
      else { e.x += Math.cos(ang + Math.PI / 2) * 70 * dt; e.y += Math.sin(ang + Math.PI / 2) * 70 * dt; }
      e.vt -= dt;
      if (e.volley > 0 && e.vt <= 0) { bossShoot(e, ang + rand(-0.06, 0.06), 240); e.volley--; e.vt = 0.14; }
      if (e.mt <= 0) {
        if (Math.random() < 0.65) { e.volley = 4; e.vt = 0; e.mt = 2.2; }
        else { for (let i = 0; i < 24; i++) bossShoot(e, i * TAU / 24 + e.rot * 3, 130); e.mt = 3.2; SFX.nova(); }
      }
    } else if (e.tier === 2) {                       // Gölge Yutan: ışınlan + pençe yelpazesi
      if (e.mode === 'chase') {
        e.x += Math.cos(ang) * 85 * dt; e.y += Math.sin(ang) * 85 * dt;
        if (e.mt <= 0) { e.mode = 'fade'; e.mt = 0.5; }
      } else if (e.mode === 'fade') {
        e.alpha = Math.max(0, e.mt / 0.5);
        if (e.mt <= 0) {
          const a2 = rand(0, TAU);
          e.x = clamp(player.x + Math.cos(a2) * 210, 60, W - 60);
          e.y = clamp(player.y + Math.sin(a2) * 210, 60, H - 60);
          e.mode = 'appear'; e.mt = 0.35;
        }
      } else if (e.mode === 'appear') {
        e.alpha = 1 - Math.max(0, e.mt / 0.35);
        if (e.mt <= 0) {
          e.alpha = 1;
          const aa = Math.atan2(player.y - e.y, player.x - e.x);
          for (let i = -2; i <= 2; i++) bossShoot(e, aa + i * 0.22, 230);
          SFX.big();
          e.mode = 'chase'; e.mt = 2.2;
        }
      }
    }
    if (e.tier === 3) {                              // Kristal Kraliçe: yörüngede döner + kristal serpme
      e.x += Math.cos(ang) * 40 * dt; e.y += Math.sin(ang) * 40 * dt;
      if (dp < 220) { e.x -= Math.cos(ang) * 60 * dt; e.y -= Math.sin(ang) * 60 * dt; }
      if (e.mt <= 0) {
        e.mt = 1.6;
        for (let i = 0; i < 10; i++) bossShoot(e, ang + (i - 4.5) * 0.16, 210);   // yelpaze
        SFX.nova();
      }
    } else if (e.tier === 4) {                       // Kaos Yıldızı: merkezde döner, spiral mermi yağmuru
      const cx = W / 2, cy = H / 2;
      e.x += (cx - e.x) * 0.6 * dt; e.y += (cy - e.y) * 0.6 * dt;   // merkeze yerleşir
      e.vt = (e.vt || 0) - dt;
      if (e.vt <= 0) {
        e.vt = 0.12;
        for (let i = 0; i < 4; i++) bossShoot(e, e.rot * 2.5 + i * Math.PI / 2, 180);   // dönen spiral
      }
    }
    // BOSS ARENADAN CIKAMAZ.
    // Eskiden -60..W+60'a kirpiliyordu. Gozcu Krali (tier 1) oyuncu 250 px'e
    // yaklasinca geri cekiliyor; bos alan bitince bu kirpmaya yaslanip yari yariya
    // ekran disinda asili kaliyordu. Orada ne vuruyor (uzakta) ne vuruluyor (90
    // ufaklik varken hicbir zaman "en yakin hedef" degil) — ve OLMEDIGI icin
    // anyBoss() surekli true kalip SONRAKI BOSSLARIN HIC DOGMAMASINA yol aciyordu.
    // Disaridan girmesine izin var; bir kez iceri girdikten sonra disari cikamaz.
    const pay = e.r * 0.75;
    if (!e.arenada && e.x > pay && e.x < W - pay && e.y > pay && e.y < H - pay) e.arenada = 1;
    if (e.arenada) { e.x = clamp(e.x, pay, W - pay); e.y = clamp(e.y, pay, H - pay); }
    else { e.x = clamp(e.x, -60, W + 60); e.y = clamp(e.y, -60, H + 60); }
  }
  function onBossDeath(e) {
    if (!meta.counters) meta.counters = { bosses: 0, statues: 0 };
    meta.counters.bosses++; bossesKilled++;
    unlockAch('boss1');
    if (meta.counters.bosses >= 5) unlockAch('boss5');
    hitStop = 0.22;
    addShake(14);
    addParticles(e.x, e.y, e.color, 60, 380);
    addParticles(e.x, e.y, '#ffffff', 25, 300);
    for (let k = 0; k < 12; k++) motes.push({ x: e.x + rand(-30, 30), y: e.y + rand(-30, 30), r: 4, val: 5, vx: rand(-90, 90), vy: rand(-90, 90), ph: rand(0, TAU) });
    hearts.push({ x: e.x + rand(-30, 30), y: e.y + rand(-30, 30), ph: 0 });
    chests.push({ x: e.x, y: e.y, ph: 0 });
    dropItemAt(e.x + rand(-40, 40), e.y + rand(-40, 40));   // boss ganimeti garanti kalır (nadir ve hak edilmiş)
    for (let k = 0; k < 6; k++) addGold(e.x + rand(-40, 40), e.y + rand(-40, 40), 10 + Math.floor(rand(0, 10)), 0, 'boss');
    const g = 60 + e.tier * 30;
    goldRun += g; altinSay('boss', g);
    toast('+' + g + ' gold \u2014 ' + tr(e.name) + ' defeated!', true);
    SFX.over(); SFX.lvl();
  }

  const PART_CAP = 420;                                // performans capi (özellik 10)
  function addParticles(x, y, color, n, spd) {
    n = Math.ceil(n * particleMul());
    if (particles.length > PART_CAP) return;
    for (let i = 0; i < n; i++) {
      const a = rand(0, TAU), s = rand(spd * 0.3, spd);
      particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: rand(0.3, 0.7), max: 0.7, color, r: rand(1.5, 3.5) });
    }
  }

  // Otomatik nisan GOVDEYE gore en yakini secer, merkeze gore degil.
  // Merkez mesafesi kullanilinca 40 px yaricapli bir boss, yaninda duran 9 px'lik
  // ufakliktan hep "daha uzak" cikiyordu: 90 kisilik surunun ortasindaki boss hicbir
  // zaman hedef secilmiyor, sadece serpinti hasari aliyordu. Kenar mesafesi hem dogru
  // hem de iri hedefleri hak ettikleri kadar one cikariyor.
  function nearestEnemy() {
    let bd = Infinity, bst = null;
    for (const e of enemies) {
      if (e.flee) continue;
      const d = Math.sqrt(dist2(player.x, player.y, e.x, e.y)) - e.r;
      if (d < bd) { bd = d; bst = e; }
    }
    return bst;
  }

  function fire(target) {
    const base = Math.atan2(target.y - player.y, target.x - player.x);
    const dp = Math.hypot(target.x - player.x, target.y - player.y);
    if (player.atk === 'sword') {                    // kılıç: geniş yay savruluşu
      const reach = 130 * (1 + (player.swordRange || 0));
      const arc = player.spinSlash ? Math.PI : 1.15 + (player.swordRange || 0) * 0.5;   // Girdap: tam tur
      if (dp > reach + target.r) return false;
      swingT = 0.22; swingA = base;
      nearEnemies(player.x, player.y, reach + 40, e => {
        if (e.flee) return;
        const d = Math.hypot(e.x - player.x, e.y - player.y);
        if (d < reach + e.r) {
          let da = Math.atan2(e.y - player.y, e.x - player.x) - base;
          while (da > Math.PI) da -= TAU; while (da < -Math.PI) da += TAU;
          if (Math.abs(da) < arc) {
            hurtEnemy(e, player.damage);
            if (player.bleed) e.bleed = Math.max(e.bleed || 0, 3);      // Kanatan Kesik
            e.x += Math.cos(base) * 14; e.y += Math.sin(base) * 14;
            addParticles(e.x, e.y, '#bfe4ff', 4, 160);
          }
        }
      });
      swingFx = { a: base, life: 0.22, max: 0.22, arc, reach };  // kılıç yay VFX'i (drawWorld'de çizilir)
      // SARSINTI YALNIZCA İRİ HEDEFTE. Her savuruşta sarsınca ekran saniyede
      // 3-5 kez titriyor: 1. seviyede böcek keserken bile oyun sallanıyordu.
      // Ağırlık hissi büyük düşmana, elite ve boss'a saklanır.
      if (target.r > 20 || target.elite || target.boss) addShake(2);
      SFX.kill();
      return;
    }
    if (player.atk === 'punch') {                    // yumruk: tek hedef, dev hasar
      const reach = 70 * (1 + (player.punchRange || 0));
      if (dp > reach + target.r) return false;
      punchT = 0.18; swingA = base;
      hurtEnemy(target, player.damage);
      target.x += Math.cos(base) * 34; target.y += Math.sin(base) * 34;
      addParticles(target.x, target.y, '#ff8a5a', 8, 220);
      ring(target.x, target.y, 90, '#ffb37a', 4, 620);   // yumruk şok halkası
      if (player.slam) {                                 // Yer Sarsıntısı: çevreye şok dalgası
        const rad = 90 + player.slam * 40;
        novas.push({ cx: player.x, cy: player.y, r: 12, max: rad, dmg: player.damage * 0.5, hits: new Set(), knock: 40 });
        ring(player.x, player.y, rad, '#ffcf4a', 5, 700);
      }
      // Boksör saniyede birkaç kez yumruk atıyor; her yumrukta sarsınca ekran
      // sürekli titriyordu (kullanıcı şikâyeti: "sv1 böcekte bile sarsılıyor").
      // Sarsıntı ve ağır çekim yalnızca İRİ hedeflerde.
      if (target.r > 20 || target.elite || target.boss) {
        addShake(3); hitStop = Math.max(hitStop, 0.05);
      }
      SFX.hit();
      return;
    }
    const n = 1 + player.multishot, spread = 0.14;   // kıvılcım / ok / küre
    const mkBullet = (ang, sp, life, dmg, r) => ({
      x: player.x, y: player.y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp,
      r, life, dmg, hits: new Set(), arrow: player.atk === 'arrow', orb: player.atk === 'orb',
      burn: player.burn || 0, toxin: player.toxin || 0, canSplit: (player.splitShot || 0) > 0
    });
    const bR = (player.atk === 'arrow' ? 3.5 : 4.5) * (1 + (player.bulletR || 0));
    for (let i = 0; i < n; i++) {
      const ang = base + (i - (n - 1) / 2) * spread;
      bullets.push(mkBullet(ang, player.bulletSpeed, player.bulletLife || 1.3, player.damage, bR));
    }
    // Okçu — Ok Yağmuru: her 4. atışta arkaya da ok
    if (player.backShot) {
      shotCount = (shotCount || 0) + 1;
      if (shotCount % 4 === 0) for (let i = 0; i < player.backShot; i++)
        bullets.push(mkBullet(base + Math.PI + (i - (player.backShot - 1) / 2) * 0.2, player.bulletSpeed, player.bulletLife || 1.3, player.damage, bR));
    }
    // Kıvılcım Fırtınası evrimi: her atışta 8'li halka
    if (player.stormEvo) {
      for (let i = 0; i < 8; i++) {
        const ang = i * TAU / 8 + orbAngle;
        bullets.push({ x: player.x, y: player.y, vx: Math.cos(ang) * player.bulletSpeed * 0.8, vy: Math.sin(ang) * player.bulletSpeed * 0.8, r: 3.5, life: 0.7, dmg: player.damage * 0.5, hits: new Set() });
      }
    }
    addParticles(player.x + Math.cos(base) * 14, player.y + Math.sin(base) * 14, '#ffd27a', 3, 130);
    SFX.shoot();
  }

  function damagePlayer(dmg) {
    if (player.hurt > 0 || state !== 'play') return;
    if (shieldT > 0 || invulnT > 0) { addParticles(player.x, player.y, '#fff3d6', 6, 160); return; }
    dmg *= Math.max(0.4, 1 - (player.armor || 0) - 0.07 * itemLvl('shell'));   // zırh + Taş Kabuk
    noHitT = 0; damageTaken += dmg;                    // seri sıfırlanır (özellik 5)
    player.hp -= dmg; player.hurt = 0.6;
    addShake(6);
    addParticles(player.x, player.y, '#ff8a5a', 12, 230);
    SFX.hurt();
    if (player.hp <= 0) {
      // 'Küllerden Doğuş' kalıcı güçlendirmesi: koşuda BİR KEZ dirilirsin
      if (revivesLeft > 0) {
        revivesLeft--;
        player.hp = Math.round(player.maxHp * 0.5);
        shieldT = Math.max(shieldT, 3); invulnT = Math.max(invulnT, 2);
        for (const en of enemies) if (!en.boss) knockEnemy(en, (en.x - player.x) * 0.6, (en.y - player.y) * 0.6);
        showBanner('🔥 RISEN FROM ASH', '#ff5a4a');
        flash = 1; addShake(14); hitStop = Math.max(hitStop, 0.15); SFX.milestone();
        return;
      }
      player.hp = 0; state = 'over';
      endRun();
      addParticles(player.x, player.y, '#ffcf8a', 44, 320);
      SFX.over();
    }
  }

  // ---- çevrimiçi: küresel sıralama + arkadaşlar (yerel ya da uzak sunucu)
  // SUNUCU ADRESİ — sırayla:
  //  1) Ayarlar'dan elle girilen adres (meta.api)
  //  2) index.html'de tanımlanan window.EMBER_API  → deploy ederken tek satır değiştir
  //  3) sayfa http(s) ile açıldıysa AYNI ORIGIN (göreli) → BASLAT.bat ve
  //     "sunucu oyunu da servis ediyor" kurulumunda sıfır ayar çalışır
  //  4) file:// ile açıldıysa localhost:3020
  // Statik host'ta (Netlify) sunucu yoksa istekler sessizce başarısız olur ve
  // oyun çevrimdışı olarak tam çalışmaya devam eder.
  const API_FALLBACK = (() => {
    try { if (typeof window !== 'undefined' && window.EMBER_API) return String(window.EMBER_API).replace(/\/$/, ''); } catch (e) {}
    try { if (typeof location !== 'undefined' && /^https?:$/.test(location.protocol)) return location.origin; } catch (e) {}
    return 'http://localhost:3020';
  })();
  const API_URL = () => meta.api || API_FALLBACK;
  // Gizlilik politikasi web derlemesiyle birlikte yayinlaniyor (build.mjs privacy.html'i
  // kopyalar) ve Steamworks magaza sayfasinda da ayni adres kullanilir.
  const PRIVACY_URL = 'https://ember-coral-ten.vercel.app/privacy.html';
  // up: null = henuz bilinmiyor, true = sunucu ayakta, false = ulasilamiyor.
  // downAt: en son ne zaman ulasilamadi (kisa sure tekrar deneme yapmamak icin).
  const online = { board: null, boardAt: 0, friends: null, friendsAt: 0, up: null, downAt: 0, checkedAt: 0, probing: false };
  const ONLINE_RETRY = 60000;        // ulasilamiyorsa bu sure boyunca tekrar bekletme
  let boardMode = 'local', boardSort = 'score';
  // Free hosting tiers (Render, Railway, Fly) put an idle server to sleep and take
  // 30-60 seconds to wake it. A short timeout would make every first request of the
  // day fail. So: the first call after being idle gets a long budget and is retried
  // once, while later calls stay snappy.
  let apiWarm = false;          // sunucunun uyanik oldugunu biliyor muyuz?
  let apiWaking = false;        // "uyandiriliyor" mesajini bir kez goster
  const API_TIMEOUT_WARM = 6000;
  const API_TIMEOUT_COLD = 55000;

  function apiFetch(p, body, ms) {
    const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const to = ctl ? setTimeout(() => ctl.abort(), ms) : null;
    const opts = body
      ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: ctl ? ctl.signal : undefined }
      : { signal: ctl ? ctl.signal : undefined };
    return fetch(API_URL() + p, opts).then(async r => {
      if (to) clearTimeout(to);
      if (!r.ok) return null;
      return await r.json();
    }).catch(() => { if (to) clearTimeout(to); return null; });
  }

  async function apiCall(p, body) {
    // Sunucunun yakin zamanda ulasilamaz oldugunu BILIYORSAK, her cagriyi 55 sn
    // bekletmenin anlami yok — oyuncu olu bir ekrana bakiyor.
    if (online.up === false && Date.now() - online.downAt < ONLINE_RETRY) return null;
    // Warm path: one quick attempt.
    if (apiWarm) {
      const r = await apiFetch(p, body, API_TIMEOUT_WARM);
      if (r) return r;
      apiWarm = false;          // dustu ya da uyudu — soguk yola dus
    }
    // Cold path: tell the player what is happening, then wait properly.
    if (!apiWaking) {
      apiWaking = true;
      toast('Waking the server, this can take a minute...');
    }
    let r = await apiFetch(p, body, API_TIMEOUT_COLD);
    if (!r) r = await apiFetch(p, body, API_TIMEOUT_COLD);   // tek yeniden deneme
    apiWaking = false;
    online.checkedAt = Date.now();
    if (r) { apiWarm = true; online.up = true; }
    else { online.up = false; online.downAt = Date.now(); }
    return r;
  }
  // Ucuz durum yoklamasi. Sonuc onbelleklenir; oyuncu "Tekrar dene" ile zorlayabilir.
  function probeOnline(force) {
    if (online.probing) return;
    // DIKKAT: burada `downAt` degil `checkedAt` kullanilmali. Yalnizca downAt'e
    // bakinca BASARILI yoklamadan sonra downAt 0 kaliyor, kosul hep yanlis
    // oluyor ve ekran her karede yeniden yokluyordu -> saniyede onlarca istek
    // -> sunucunun hiz sinirinda 429 -> "cevrimici kapali". Sunucu calisirken.
    if (!force && online.up !== null && Date.now() - online.checkedAt < ONLINE_RETRY) return;
    if (force) { online.up = null; online.checkedAt = 0; online.downAt = 0; apiWarm = false; apiWaking = false; }
    online.probing = true;
    apiCall('/health').then(r => {
      online.probing = false;
      online.up = !!r;
      online.checkedAt = Date.now();
      if (!r) online.downAt = Date.now();
    });
  }
  function ensureOnline() {
    if (meta.online) return;
    toast('Connecting to server...');
    apiCall('/register', { name: meta.name }).then(p => {
      if (p && p.id) { meta.online = p; saveMeta(); online.up = true; toast('Online! Your friend code: ' + p.code, true); SFX.buy(); fetchFriends(); }
      // Oyuncuya "server klasorune bak" demek anlamsizdi; bu bir OYUNCU mesaji.
      else toast('Online features are unavailable right now');
    });
  }
  function submitScore() {
    if (!meta.online) return;
    apiCall('/score', { id: meta.online.id, secret: meta.online.secret, name: meta.name, score, char: meta.selChar, level, time: Math.floor(time), kills })
      // ONEK CEVIRISI: 'Global rank: #' tabloda var ama sayiyla birlesince
      // anahtar eslesmiyor ve kelime listesinde de olmadigi icin her dilde
      // Ingilizce kaliyordu. Oneki ayri cevir.
      .then(r => { if (r && r.rank) toast('Global rank: #' + r.rank, true); });
  }
  function fetchGlobalBoard() {
    const by = boardSort === 'time' ? '?by=time' : '';
    apiCall('/leaderboard' + by).then(r => { online.board = r ? r.top : null; online.boardAt = Date.now(); });
  }
  function fetchFriends() {
    if (!meta.online) return;
    apiCall('/friends?id=' + meta.online.id).then(r => { online.friends = r ? r.friends : null; online.friendsAt = Date.now(); });
  }
  function setServerFlow() {
    // ONEK AYRI CEVRILIR: adres eklenince birlesik dize tabloda bulunamiyor.
    askText('SERVER ADDRESS', 'Leave empty to auto-detect: ' + API_FALLBACK, meta.api || '', 60, null, v => {
      meta.api = v ? v.replace(/\/$/, '') : null; saveMeta();
      toast('Server: ' + (meta.api || 'automatic'), true); SFX.buy();
    });
  }
  function addFriendFlow() {
    if (!meta.online) { ensureOnline(); return; }
    askText('ADD FRIEND', "Type your friend's 6-character code (shown on their Profile screen).", '', 6,
      c => /[a-zA-Z0-9]/.test(c) ? c.toUpperCase() : '', v => { if (v) addFriendByCode(v); });
  }
  function addFriendByCode(code) {
    if (!meta.online) return;
    apiCall('/friends/add', { id: meta.online.id, secret: meta.online.secret, code: code.trim().toUpperCase() })
      .then(r => {
        if (r && r.friend) { toast(r.friend.name + ' added!', true); SFX.buy(); fetchFriends(); }
        else toast('Code not found');
      });
  }

  // Kosu sonu odulu. Skor katkisi ALT-DOGRUSAL: skor gec oyunda ustel buyudugu
  // icin dogrusal cevrim 15. dakikada 250 bin altin uretiyordu.
  // KOŞU SONU ÖDÜLÜ — kasaya yazılan kalıcı altın.
  // Eski formül DOĞRUSALDI (koşu altınının yarısı): geç oyunda saniyede yüzlerce
  // altın toplandığı için tek bir 15 dakikalık koşu 40.000+ veriyordu ve kalıcı
  // güçlerin tamamı (186.070 altın) iki üç koşuda açılıyordu — ilerleme diye bir
  // şey kalmıyordu. Yeni formül KUVVET tabanlı: uzun koşu hâlâ daha çok kazandırır
  // ama getiri azalarak artar.
  //   koşu altını 2.000 → ~405     15.000 → ~1.400     100.000 → ~4.270
  function runPayout(gr, sc) {
    // UZUN KOSU NADIR VE ZOR OLMALI, DOLAYISIYLA COK KAZANDIRMALI.
    // Onceki egri 20 dakikalik bir kosuya 2.152 altin veriyordu; oysa hiz egrisi
    // duzeltildikten sonra 20. dakikaya ulasmak istisnai bir basari. Ussler
    // yukseltildi: kisa kosular hemen hemen ayni kaldi, uzun kosu patliyor.
    //    5 dk  ~670   ·  10 dk ~1.430  ·  14 dk ~3.500  ·  20 dk ~9.000
    // (Once: 5 dk ~430 · 10 dk ~450 · 20 dk ~2.150 — yani 20 dakika 10 dakikanin
    //  ancak 4 kati ediyordu; simdi 6 kati ve mutlak deger anlamli.)
    // ODUL BIR TIK DAHA DUSURULDU (Alex). Gercek olculen kosu degerleriyle:
    //    5dk 557->397   10dk 1.876->1.280   14dk 5.191->3.361   20dk 9.099->5.808
    // Egrinin SEKLI korundu: 20 dakika hala 5 dakikanin ~15 kati.
    return Math.round(Math.pow(Math.max(0, gr), 0.78) * 2.5 + Math.pow(Math.max(0, sc), 0.40) * 2.0);
  }
  function endRun() {
    korGained = runPayout(goldRun, score);
    meta.gold += korGained;
    if (meta.gold >= 2000) unlockAch('rich');
    const st = meta.stats;
    st.games++; st.kills += kills;
    if (score > st.bestScore) st.bestScore = score;
    if (time > st.bestTime) st.bestTime = time;
    if (level > st.bestLevel) st.bestLevel = level;
    const cs = meta.charStats[meta.selChar] || { best: 0, games: 0 };
    cs.games++; if (score > cs.best) cs.best = score;
    meta.charStats[meta.selChar] = cs;
    meta.board.push({ n: meta.name + ' · ' + charDef().name, s: score, t: Math.floor(time), l: level, k: kills, d: Date.now() });
    meta.board.sort((a, b) => b.s - a.s);
    meta.board = meta.board.slice(0, 10);
    saveMeta();
    checkLifetimeAch();
    submitScore();
  }

  // OMUR BOYU basarimlar: koşu bittiginde toplam istatistiklere bakilir.
  function checkLifetimeAch() {
    const st = meta.stats;
    const dk = (st.play || 0) / 60;
    if (dk >= 60) unlockAch('play60');
    if (dk >= 600) unlockAch('play600');
    if (dk >= 1000) unlockAch('play1000');
    if ((st.kills || 0) >= 10000) unlockAch('kills10k');
    if ((st.kills || 0) >= 100000) unlockAch('kills100k');
    if ((st.games || 0) >= 50) unlockAch('games50');
    if ((st.games || 0) >= 250) unlockAch('games250');
    if ((st.bestTime || 0) >= 900) unlockAch('min15');
    if ((st.bestTime || 0) >= 1200) unlockAch('min20');
    if ((st.bestLevel || 0) >= 40) unlockAch('lvl40');
  }

  // ---- level ups
  // Sınıf mermi kullanıyor mu? (kılıç/yumruk yakın dövüş → mermi kartları anlamsız, gösterilmez)
  const isRanged = () => player.atk !== 'sword' && player.atk !== 'punch';
  function pickChoices() {
    // hazır evrimler öncelikli — ama sınıfa uymayanlar elenir
    const evos = EVOS.filter(e => !upLvls[e.id] && (upLvls[e.need] || 0) >= e.needLvl);
    // SURGUN, HAVUZ DARALINCA KALKAR.
    // Gec oyunda cogu kart maxlaniyor ve elde 1-2 secenek kaliyor; surgun
    // edilenler kalici olarak elenince oyuncunun gelistirecek hicbir seyi
    // kalmiyordu. Once surgunlere saygi duyulur; secenek UCTEN AZ kaliyorsa
    // yasak kalkar ve o kartlar yeniden gorunur (havuzu yeniden kurmak
    // gerekiyor cunku surgun filtresi listenin tamamina uygulaniyor).
    const havuzKur = (surgunUygula) => {
      const yasak = id => surgunUygula && banished[id];
      const a = UPGRADES.filter(u => (upLvls[u.id] || 0) < u.max && (!u.ranged || isRanged()) && !yasak(u.id)).slice();
      const mine = CHAR_UPGRADES.filter(u => u.char === meta.selChar && (upLvls[u.id] || 0) < u.max && !yasak(u.id));
      for (const u of mine) { a.push(u); a.push(u); }   // sinif kartlari iki kat sansli
      for (const it of runItems) {
        if (it.lvl < 5) a.push({
          id: 'item_' + it.id, name: ITEM_DEFS[it.id].name, color: ITEM_DEFS[it.id].color,
          max: 5, item: it.id,
          desc: 'UPGRADE ITEM — ' + tr(ITEM_DEFS[it.id].desc),
          apply() { it.lvl++; }
        });
      }
      return a;
    };
    let avail = havuzKur(true);
    const benzersiz = (dizi) => {
      const seen = new Set(), uniq = [];
      for (const u of dizi) { if (seen.has(u.id)) continue; seen.add(u.id); uniq.push(u); }
      return uniq;
    };
    if (evos.length + benzersiz(avail).length < 3) avail = havuzKur(false);
    for (let i = avail.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [avail[i], avail[j]] = [avail[j], avail[i]]; }
    const out = evos.slice(0, 1).concat(benzersiz(avail));   // en fazla 1 evrim + kalanlar
    return out.slice(0, 3);
  }
  // her 5 seviyede kilometre taşı ödülü (net ilerleme hissi)
  const MILESTONES = {
    5:  { txt: 'LEVEL 5 \u2014 Full heal + permanent 10% damage', col: '#ffb347', apply() { player.hp = player.maxHp; runBuffs.dmg = (runBuffs.dmg || 0) + 0.1; } },
    10: { txt: 'LEVEL 10 \u2014 Max health +30', col: '#ff5a4a', apply() { player.maxHp += 30; player.hp += 30; } },
    15: { txt: 'LEVEL 15 \u2014 Permanent 10% damage + wider magnet', col: '#7bffce', apply() { runBuffs.dmg = (runBuffs.dmg || 0) + 0.1; player.magnet++; } },
    20: { txt: 'LEVEL 20 \u2014 Free Black Hole + full heal', col: '#b388ff', apply() { player.hp = player.maxHp; vortices.push({ x: player.x, y: player.y, t: 2, r: 300 }); } },
    25: { txt: 'LEVEL 25 \u2014 Permanent 15% damage + crit +10%', col: '#ffd700', apply() { runBuffs.dmg = (runBuffs.dmg || 0) + 0.15; player.crit = (player.crit || 0) + 0.1; } }
  };
  // SEVIYE ODULU IYILESMESI — SOGUTMALI.
  // OLCULDU: 16. dakikada oyuncu saniyede ~4 seviye atliyor. 'Her sey makste'
  // teselli iyilesmesi (+30) ve tekrarlayan kilometre tasi iyilesmesi bu hizda
  // saniyede 200+ cana donusuyor ve can calma tavanini (%30 maxHp/sn) anlamsiz
  // kiliyordu. Normal oyunda seviye 10-30 saniyede bir geliyor, yani 4 saniyelik
  // sogutma hicbir sey degistirmiyor; yalnizca olumcul evredeki istismari kesiyor.
  function svIyilesme(miktar) {
    if (svIyiCd > 0) return;
    svIyiCd = 4;
    player.hp = Math.min(player.maxHp, player.hp + miktar);
  }
  function levelUp() {
    xp -= xpNext; level++;
    if (level >= 20) unlockAch('lvl20');
    // DÜZ eğri: seviyeler akmaya devam etsin (Megabonk hissi). Eski *1.32 üstel eğri L15'te tıkıyordu.
    xpNext = Math.floor(5 + level * 4 + level * level * 0.11);
    player.hp = Math.min(player.maxHp, player.hp + 8);
    addParticles(player.x, player.y, '#ffe9a8', 26, 270);
    addShake(2); SFX.lvl();   // gec oyunda saniyede birkac seviye atlaniyor
    // kilometre taşı
    // TEKRARLAYAN KILOMETRE TASI: 'tam iyilesme' SINIRSIZ BIR CAN KAYNAGIYDI.
    // OLCULDU: 16. dakikada oyuncu saniyede ~4 seviye atliyor, yani her ~1.2
    // saniyede bir tam iyilesme aliyordu; can calma tavani (%30 maxHp/sn) hicbir
    // sey ifade etmiyordu. Odul hissi kalsin diye SINIRLI bir iyilesmeye cevrildi.
    const ms = MILESTONES[level] || (level > 25 && level % 5 === 0 ? { txt: 'LEVEL ' + level + ' \u2014 Permanent 5% damage + 25% healing', col: '#ffd700', apply() { runBuffs.dmg = (runBuffs.dmg || 0) + 0.05; svIyilesme(player.maxHp * 0.25); } } : null);
    // ÖNEK ÇEVİRİYİ BOZUYORDU: '★ ' + metin birleşimi tablodaki anahtarla
    // eşleşmiyor, kelime-parçası yolu da 6 kelimeden uzun dizelerde çalışmıyor.
    // Sonuç: Türkçe seçiliyken kilometre taşı pankartı İngilizce çıkıyordu.
    // Metni ÖNEKTEN ÖNCE çevir (tr idempotent).
    if (ms && !milestoneShown[level]) { milestoneShown[level] = 1; ms.apply(); showBanner('★ ' + tr(ms.txt), ms.col); SFX.milestone(); flash = 0.6; }
    choices = pickChoices();
    if (choices.length === 0) {
      // HER SEY MAKSTA: eskiden burada `state` 'upgrade'de takili kalip oyunu
      // kitliyordu (kart ekrani acik ama secenek yok). Artik kosu devam eder ve
      // seviye bosa gitmesin diye kalici odul verilir.
      // ON SEVIYEDE BIR, TOPLUCA (Alex): eskiden HER seviyede banner ciciyordu.
      // 15. dakikada saniyede birkac seviye atlandigi icin ekranda surekli
      // 'TUM YUKSELTMELER MAKSTA' yaziyordu ve rahatsiz ediciydi. Odul de
      // banner da 10 seviyede bir: toplam kazanc ayni, gosterim seyrek.
      state = 'play';
      maksSv++;
      if (maksSv % 10 === 0) {
        const kat = 10;
        svIyilesme(30);
        runBuffs.dmg = (runBuffs.dmg || 0) + 0.06 * kat;
        const alt = 3 * kat;
        goldRun += alt; altinSay('seviye-makste', alt);
        // METIN KODLA BIREBIR: 0.06*10 = %60 hasar, 3*10 = 30 altin.
        showBanner('\u2605 ALL UPGRADES MAXED \u2014 +60% damage, +30 gold', '#ffd700');
        SFX.milestone();
      }
      return;
    }
    state = 'upgrade';
  }
  function chooseUpgrade(i) {
    const u = choices[i];
    if (!u || state !== 'upgrade') return;
    u.apply();
    upLvls[u.id] = (upLvls[u.id] || 0) + 1;
    // Kart adi ONCE cevrilir. Birlesmis dize ('✦ Sun Crown EVOLVED!') tabloda
    // yok; tr() kelime-parcasi yoluna dusup yalnizca ' EVOLVED!' kismini
    // ceviriyordu — kart menude 'Gunes Taci', pankartta 'Sun Crown' oluyordu.
    if (u.evo) { showBanner('✦ ' + tr(u.name) + ' EVOLVED!', '#ffd700'); flash = 0.5; SFX.milestone(); }
    addParticles(player.x, player.y, u.color, 20, 240);
    SFX.ui();
    if (xp >= xpNext) levelUp();
    else state = 'play';
  }
  const rerollCost = () => 15 + rerolls * 5;
  function rerollUpgrade() {
    if (state !== 'upgrade') return;
    if (freeRerolls > 0) {                      // 'İkinci Görüş' kalıcı güçlendirmesi
      freeRerolls--; choices = pickChoices(); SFX.ui();
      toast('Free reroll (' + freeRerolls + ' left)', true);
      return;
    }
    const c = rerollCost();
    if (goldRun < c) { SFX.deny(); toast('Reroll costs ' + c + ' gold'); return; }
    goldRun -= c; rerolls++;
    choices = pickChoices(); SFX.ui();
  }
  // KART YASAKLAMA: bu kartı bu koşunun geri kalanında bir daha görme (Megabonk "banish")
  function banishChoice(i) {
    if (state !== 'upgrade') return;
    const c = choices[i];
    if (!c) return;
    if (banishLeft <= 0) { SFX.deny(); toast('No banish charges left'); return; }
    banishLeft--; banished[c.id] = 1;
    toast(tr('Banished for this run') + ': ' + tr(c.name) + '  (' + banishLeft + ')', true);
    choices = pickChoices(); SFX.ui();
  }

  // ---- update
  // AYRIŞMA: düşmanlar birbirinin tam içine giriyordu. Hepsi aynı hedefe (oyuncuya)
  // yürüdüğü için 95 düşman tek bir noktada üst üste yığılıp TEK BİR LEKE hâline
  // geliyor — oyuncu kaç düşman olduğunu, nereden geldiklerini göremiyor.
  // Zayıf bir itme kuvveti onları yayar; yönelme baskın kaldığı için sürü hissi
  // bozulmaz. Izgara sayesinde maliyet O(n): her düşman yalnızca komşu hücrelere bakar.
  // Hucre en buyuk govdeye gore: 12. dakikadan sonra sahnenin tamami r=32
  // kara hayalet oluyor ve 44 px hucrede komsular kacip yigilma geri geliyordu.
  const AYIR_HUCRE = 60;
  const ayirIzgara = new Map();
  function ayirDusmanlar(dt) {
    if (enemies.length < 2) return;
    ayirIzgara.clear();
    for (const e of enemies) {
      if (e.boss || e.type === 'statue' || e.type === 'treasure' || e.spawnT > 0) continue;
      const k = ((e.x / AYIR_HUCRE) | 0) * 4096 + ((e.y / AYIR_HUCRE) | 0);
      let a = ayirIzgara.get(k);
      if (!a) { a = []; ayirIzgara.set(k, a); }
      a.push(e);
    }
    // KONUM BAZLI çözümleme (kuvvet değil). Hız temelli zayıf bir itme işe
    // yaramıyordu: 15. dakikada düşman hızı ~168 px/sn, itme 26 px/sn — hepsi
    // yine tek noktada yığılıyordu. Burada bindirme DOĞRUDAN, kare başına en
    // fazla KAP piksel açılarak çözülüyor; sürü oyuncunun etrafında halka olur.
    // KAP, dusman hiziyla orantili olmali: hiz tavani 2.6→3.4 katina cikinca
    // 3 px/kare (=180 px/sn) yetersiz kaldi ve yigilma geri geldi.
    // KAP dusman hiziyla orantili olmali. Hiz tavani 4.6ya cikinca 5 px/kare
    // (=300 px/sn) bindirmeyi cozmeye yetmiyordu: hepsi ayni noktada eriyordu.
    // KAP ARTIK SABIT DEGIL, DUSMANIN KENDI HIZINDAN TURUYOR.
    // Sabit 10 px/kare (=600 px/sn) idi; hiz tavani 900 px/sn'ye cikinca
    // yakinsama ayrismadan hizli oldu ve 100 kara hayalet oyuncunun uzerinde
    // TEK NOKTAYA cokup ekranda tek bir leke oldu (olculdu: ciftlerin %98'i
    // birbirinin 6 pikselinde, yayilma 2 px). Ayrisma en az bir karelik
    // yakinsamayi geri alabilmeli, yoksa tavan her yukseldiginde ayni hata
    // geri geliyor — o yuzden sabit degil, TUREV.
    const kapFor = (e) => Math.max(10, e.speed * dt * 1.15);
    for (const e of enemies) {
      if (e.boss || e.type === 'statue' || e.type === 'treasure' || e.spawnT > 0) continue;
      const cx = (e.x / AYIR_HUCRE) | 0, cy = (e.y / AYIR_HUCRE) | 0;
      let dx = 0, dy = 0, n = 0;
      for (let ox = -1; ox <= 1 && n < 10; ox++) for (let oy = -1; oy <= 1 && n < 10; oy++) {
        const a = ayirIzgara.get((cx + ox) * 4096 + (cy + oy));
        if (!a) continue;
        for (const o of a) {
          if (o === e) continue;
          const vx = e.x - o.x, vy = e.y - o.y;
          const d2 = vx * vx + vy * vy;
          // AYRISMA MESAFESI GORSEL BOYUTA GORE. Carpisma yaricapi 26 iken
          // sprite 88 px genisliginde ciziliyor: 0.72 carpani ile sprite lar
          // ust uste binip tek bir leke gibi goruluyordu. 0.95 ile sahne
          // okunur kaliyor ama sürü hala oyuncuya ulasabiliyor.
          const min = (e.r + o.r) * 0.95;
          if (d2 >= min * min) continue;
          // tam üst üste duranlar: her düşmanın kendi sabit fazına doğru itilir
          if (d2 < 0.01) { dx += Math.cos(e.ph); dy += Math.sin(e.ph); n++; }
          else {
            const d = Math.sqrt(d2), it = (min - d) * 0.5;
            dx += (vx / d) * it; dy += (vy / d) * it; n++;
          }
          if (n >= 10) break;                        // maliyet tavanı: yoğun yığında erken çık
        }
      }
      if (!n) continue;
      const uz = Math.hypot(dx, dy);
      if (uz < 0.01) continue;
      const adim = Math.min(uz, kapFor(e));
      e.x += (dx / uz) * adim;
      e.y += (dy / uz) * adim;
    }
  }
  function update(dt) {
    // PERFORMANS KORUMASI: hiçbir dizi sınırsız büyümesin (uzun koşuda tab çökmesin)
    if (bullets.length > 320) bullets.splice(0, bullets.length - 320);
    if (ebullets.length > 220) ebullets.splice(0, ebullets.length - 220);
    if (particles.length > 200) particles.splice(0, particles.length - 200);
    if (novas.length > 16) novas.splice(0, novas.length - 16);
    // Yerdeki altin zaten miknatisla kendiliginden toplaniyor; 120 tanesi ekranda
    // parlayan gorsel gurultuden ve bosa cizimden baska bir sey degildi.
    if (goldDrops.length > 60) goldDrops.splice(0, goldDrops.length - 60);
    // Hasar sayilari fillText: yogun sahnede 50 metin/kare pahali ve okunmuyor.
    if (dmgNums.length > 24) dmgNums.splice(0, dmgNums.length - 24);
    if (rings.length > 24) rings.splice(0, rings.length - 24);
    // Yerdeki ganimet dizilerinin ÜST SINIRI yoktu: 10dk sonrası hayalet sürüsü
    // ölürken saniyede onlarca item/kalp birikiyor, hem ekran hem kare süresi doluyordu.
    if (itemDrops.length > 12) itemDrops.splice(0, itemDrops.length - 12);
    if (hearts.length > 30) hearts.splice(0, hearts.length - 30);
    if (powerups.length > 10) powerups.splice(0, powerups.length - 10);
    if (scorch.length > 60) scorch.splice(0, scorch.length - 60);
    while (motes.length > 180) { xp += motes[0].val; motes.shift(); }   // fazlası oto-toplanır (XP kaybı yok)

    if (itemDropCd > 0) itemDropCd -= dt;
    lsButce = player.maxHp * 0.30 * dt;          // saniyede azami canin %30u
    if (svIyiCd > 0) svIyiCd -= dt;
    if (gucDusCd > 0) gucDusCd -= dt;
    if (altinDusCd > 0) altinDusCd -= dt;
    if (kalpDusCd > 0) kalpDusCd -= dt;
    if (bigFxT > 0) bigFxT -= dt;
    if (powerFxT > 0) powerFxT -= dt;
    // L BASILI TUT → koşuyu bırak, ana menüye dön (1.2 sn; yanlışlıkla basmayı önler)
    if (keys['l']) {
      quitHold += dt;
      if (quitHold >= 1.2) { quitHold = 0; endRun(); gotoMenu(); return; }
    } else quitHold = 0;

    time += dt;
    difficulty = time / 8;
    // FAZ duyuruları — isimli fazlar (10/13/16/19 dk)
    for (const ph of PHASES) {
      if (time >= ph.at && !phaseShown[ph.at]) {
        phaseShown[ph.at] = 1;
        showBanner('\u2620 ' + tr(ph.name), ph.color); toast(tr(ph.desc), true);
        flash = 0.7; addShake(7); SFX.wave();
      }
    }
    // 8. dakikadan sonra HER DAKİKA bir basamak: net duyuru + ekran sarsıntısı.
    // (İsimli faz duyurusunun düştüğü dakikada tekrar bağırmasın diye kontrol var.)
    const lm = lateMinute();
    if (lm > 0 && !phaseShown['m' + lm]) {
      phaseShown['m' + lm] = 1;
      const namedNow = PHASES.some(ph => Math.abs(time - ph.at) < 1.2);
      if (!namedNow) {
        showBanner('\u2620 THREAT \u00D7' + (phaseMul() < 10 ? phaseMul().toFixed(1) : Math.round(phaseMul())), '#ff6ad5');
        flash = 0.5; addShake(6); SFX.wave();
      }
    }
    meta.stats.play += dt;
    if (comboT > 0) { comboT -= dt; if (comboT <= 0) comboN = 0; }
    if (flash > 0) flash -= dt * 2.5;
    if (bannerT > 0) bannerT -= dt;
    noHitT += dt;                                      // hasarsız seri sayacı (özellik 5)
    if (time > 600) unlockAch('min10');
    dailyT = (dailyT || 0) + dt; if (dailyT > 0.5) { dailyT = 0; checkDaily(); }   // günlük görev takibi
    // kül kuklaları (özellik 6 - aktif yetenek)
    for (let i = decoys.length - 1; i >= 0; i--) {
      const dc = decoys[i]; dc.life -= dt; dc.pulse = (dc.pulse || 0) + dt;
      if (dc.life <= 0) { addParticles(dc.x, dc.y, '#ff7a3a', 20, 240); addShake(4); for (const e of enemies) if (!e.boss && !e.flee && dist2(dc.x, dc.y, e.x, e.y) < 130 * 130) hurtEnemy(e, 120); decoys.splice(i, 1); }
    }
    if (!meta.seenTut && time >= 8) { meta.seenTut = true; saveMeta(); }
    // BOSS: her 2 dakikada bir (süre bazlı — seviyeden bağımsız).
    // 8. dakikadan SONRA boss YOK — o noktadan itibaren sahnenin yıldızı hayaletler
    // (HAYALET / KARA HAYALET). Boss araya girip onları gölgede bırakmasın.
    // Meydan okuma boss SAYISINI ikiye katliyor (spawnBoss), araligi degil.
    // Zamani gelen boss, sahnede hala eski bir boss VARSA erteleniyordu. Kacan bir
    // boss olmedigi surece takvim komple duruyor ve oyuncu 4./6./8. dakika boss'unu
    // hic gormuyordu. Artik gecikme birikmiyor: sira geldiyse kaydediliyor, sahne
    // temizlenir temizlenmez cikiyor.
    if (time < CONTENT_END && time >= nextBossAt && bossWarnT <= 0) { bossPending = true; nextBossAt += 120; }
    if (bossPending && !anyBoss() && bossWarnT <= 0) startBossWarning();
    if (bossWarnT > 0) { bossWarnT -= dt; if (bossWarnT <= 0) spawnBoss(); }
    if (magnetAllT > 0) magnetAllT -= dt;
    if (hasteT > 0) hasteT -= dt;
    if (rageT > 0) rageT -= dt;
    if (invulnT > 0) invulnT -= dt;
    if (swingT > 0) swingT -= dt;
    if (punchT > 0) punchT -= dt;
    if (swingFx) { swingFx.life -= dt; if (swingFx.life <= 0) swingFx = null; }

    // yetenek sayaçları
    for (let i = 0; i < 2; i++) if (slotCd[i] > 0) slotCd[i] -= dt;
    if (ghostT > 0) ghostT -= dt;
    if (shieldT > 0) shieldT -= dt;
    if (freezeT > 0) freezeT -= dt;

    // movement
    let ix = (keys['d'] || keys['arrowright'] ? 1 : 0) - (keys['a'] || keys['arrowleft'] ? 1 : 0);
    let iy = (keys['s'] || keys['arrowdown'] ? 1 : 0) - (keys['w'] || keys['arrowup'] ? 1 : 0);
    const len = Math.hypot(ix, iy) || 1; ix /= len; iy /= len;
    if (ix || iy) { lastDirX = ix; lastDirY = iy; }
    const spdMul = (ghostT > 0 ? 1.85 : 1) * (hasteT > 0 ? 1.7 : 1) * (1 + 0.08 * itemLvl('wind'));
    player.vx += (ix * player.speed * spdMul - player.vx) * Math.min(1, dt * 12);
    player.vy += (iy * player.speed * spdMul - player.vy) * Math.min(1, dt * 12);
    player.x = clamp(player.x + player.vx * dt, player.r, W - player.r);
    player.y = clamp(player.y + player.vy * dt, player.r, H - player.r);
    player.pulse += dt * 4;
    if (player.hurt > 0) player.hurt -= dt;
    // SCORCHED EARTH: hareket ederken yere yanık izi bırak (arka plan katmanı, yavaşça solar)
    const pSpeed = Math.hypot(player.vx, player.vy);
    scorchT -= dt;
    if (pSpeed > 40 && scorchT <= 0) {
      scorchT = 0.05;
      scorch.push({ x: player.x, y: player.y + player.r * 0.6, r: player.r * (0.7 + Math.random() * 0.4), life: 4, max: 4 });
      if (scorch.length > 90) scorch.shift();
    }
    for (let i = scorch.length - 1; i >= 0; i--) { scorch[i].life -= dt; if (scorch[i].life <= 0) scorch.splice(i, 1); }
    for (let i = rings.length - 1; i >= 0; i--) { const rr = rings[i]; rr.r += rr.spd * dt; rr.life = 1 - rr.r / rr.max; if (rr.life <= 0) rings.splice(i, 1); }
    const regenRate = player.regen + 0.6 * itemLvl('phoenix');
    if (regenRate > 0) player.hp = Math.min(player.maxHp, player.hp + regenRate * dt);
    if (Math.hypot(player.vx, player.vy) > 60 && Math.random() < 0.6 * particleMul())
      particles.push({ x: player.x - player.vx * 0.04, y: player.y - player.vy * 0.04, vx: rand(-20, 20), vy: rand(-20, 20), life: rand(0.2, 0.45), max: 0.45, color: meta.skin.color, r: rand(1, 2.5) });

    // ghost yanan iz
    if (ghostT > 0) {
      zoneTimer -= dt;
      if (zoneTimer <= 0) { zoneTimer = 0.05; trailZones.push({ x: player.x, y: player.y, r: 17, life: 1.1, tick: 0 }); }
    }
    for (let i = trailZones.length - 1; i >= 0; i--) {
      const z = trailZones[i];
      z.life -= dt; z.tick -= dt;
      if (z.life <= 0) { trailZones.splice(i, 1); continue; }
      if (z.tick <= 0) {
        z.tick = 0.3;
        for (const e of enemies) if (!e.flee && dist2(z.x, z.y, e.x, e.y) < (z.r + e.r) * (z.r + e.r)) { hurtEnemy(e, 7, true); addParticles(e.x, e.y, '#ff9a4a', 2, 100); }
      }
    }

    // kara delik
    for (let i = vortices.length - 1; i >= 0; i--) {
      const v = vortices[i];
      v.t -= dt;
      for (const e of enemies) {
        if (e.boss || e.flee || e.type === 'statue') continue;
        const d = Math.sqrt(dist2(v.x, v.y, e.x, e.y));
        if (d < v.r && d > 4) {
          const pull = 300 * (1.3 - d / v.r) * dt;
          e.x += (v.x - e.x) / d * pull; e.y += (v.y - e.y) / d * pull;
        }
      }
      if (v.t <= 0) {
        for (const e of enemies) if (!e.flee && !e.boss && dist2(v.x, v.y, e.x, e.y) < 150 * 150) hurtEnemy(e, 60);
        addParticles(v.x, v.y, '#b388ff', 30, 320);
        addShake(9); SFX.big();
        vortices.splice(i, 1);
      }
    }

    // uzamsal ızgarayı bu karede bir kez kur — orbital/nova/mermi çarpışmaları bunu kullanır
    rebuildGrid();

    // SINIF: Köz — Kor Aurası (çevredeki düşmanlar sürekli yanar)
    if (player.aura) {
      const ar = 70 + player.aura * 2;
      nearEnemies(player.x, player.y, ar + 30, e => {
        if (e.flee || e.type === 'statue') return;
        if (dist2(player.x, player.y, e.x, e.y) < ar * ar) {
          hurtEnemy(e, player.aura * dt, true);
          if (Math.random() < dt * 2) addParticles(e.x, e.y, '#ff9a4a', 1, 70);
        }
      });
    }
    // SINIF: Doktor — Şifa Nabzı (periyodik alan hasarı + oyuncuya can)
    if (player.pulse2) {
      pulseT = (pulseT || 0) - dt;
      if (pulseT <= 0) {
        pulseT = 3;
        const pr = 150 + player.pulse2 * 30;
        novas.push({ cx: player.x, cy: player.y, r: 12, max: pr, dmg: 25 + player.pulse2 * 15, hits: new Set(), knock: 20 });
        ring(player.x, player.y, pr, '#7bffce', 4, 640);
        player.hp = Math.min(player.maxHp, player.hp + 8 * player.pulse2);
      }
    }

    // auto-fire
    player.fireCd -= dt;
    if (player.fireCd <= 0) { const t = nearestEnemy(); if (t && fire(t) !== false) player.fireCd = player.fireRate * (1 - 0.05 * itemLvl('swift')); }

    // orbitals ( + Güneş Tacı evrimi )
    if (player.orbs > 0) {
      orbAngle += dt * 2.6;
      const orbR = player.orbEvo ? 100 : 80, orbHit = player.orbEvo ? 15 : 9;
      const orbDmg = (14 + player.damage * 0.35) * (player.orbEvo ? 1.8 : 1);
      for (let k = 0; k < player.orbs; k++) {
        const a = orbAngle + k * TAU / player.orbs;
        const ox = player.x + Math.cos(a) * orbR, oy = player.y + Math.sin(a) * orbR;
        if (player.orbEvo && Math.random() < 0.3) particles.push({ x: ox, y: oy, vx: rand(-20, 20), vy: rand(-20, 20), life: 0.4, max: 0.4, color: '#ffd700', r: rand(1.5, 3) });
        nearEnemies(ox, oy, orbHit + 40, e => {
          if (e.ocd > 0) return;
          const rr = orbHit + e.r;
          if (dist2(ox, oy, e.x, e.y) < rr * rr) {
            hurtEnemy(e, orbDmg); e.ocd = 0.35;
            addParticles(ox, oy, player.orbEvo ? '#ffd700' : '#ffcf8a', 4, 150);
            SFX.hit();
          }
        });
      }
    }

    // nova (pasif) ( + Süpernova evrimi )
    if (player.novaLvl > 0) {
      novaT -= dt;
      if (novaT <= 0) {
        novaT = 7 - player.novaLvl;
        const mx2 = player.novaEvo ? 2 : 1;
        novas.push({ cx: player.x, cy: player.y, r: 12, max: (240 + 40 * player.novaLvl) * mx2, dmg: (30 + 15 * player.novaLvl) * mx2, hits: new Set(), knock: player.novaEvo ? 60 : 26 });
        // Süpernova 2. dalgası: 0.13 sn gecikmeli. NOT: gecikme için negatif yarıçap KULLANMA —
        // ctx.arc() negatif r ile IndexSizeError fırlatıp oyun döngüsünü kırıyor (donma bug'ıydı).
        if (player.novaEvo) novas.push({ cx: player.x, cy: player.y, r: 12, delay: 0.13, max: 300, dmg: 40, hits: new Set(), knock: 40 });
        ring(player.x, player.y, (240 + 40 * player.novaLvl) * mx2, '#c9a7ff', 5, 900);   // nova şok halkası (VFX)
        // SARSINTI YOK: pasif nova en yuksek seviyede SANIYEDE BIR patliyor.
        // Her patlamada ekrani sarsmak surekli bir titremeye donusuyor ve
        // oyuncuya "oyun kasiyor" diye hissettiriyordu (Supernova sikayeti).
        // Sarsinti oyuncunun KENDI bastigi sok dalgasi yetenegine ozel kaldi.
        SFX.nova();
      }
    }
    for (let i = novas.length - 1; i >= 0; i--) {
      const n = novas[i];
      if (n.delay > 0) { n.delay -= dt; continue; }        // gecikmeli dalga henüz başlamadı
      n.r += 620 * dt;
      // sadece dalga halkasının değdiği hücreleri tara (tüm düşman listesi değil)
      nearEnemies(n.cx, n.cy, n.r + 40, e => {
        if (n.hits.has(e)) return;
        if (dist2(n.cx, n.cy, e.x, e.y) < n.r * n.r) {
          hurtEnemy(e, n.dmg); n.hits.add(e);
          const ang = Math.atan2(e.y - n.cy, e.x - n.cx), kn = n.knock || 26;
          knockEnemy(e, Math.cos(ang) * kn, Math.sin(ang) * kn);
          addParticles(e.x, e.y, '#c9a7ff', 5, 180);
        }
      });
      if (n.r > n.max) novas.splice(i, 1);
    }

    // Spawn TEMPOSU tamamen süreye bağlı. Boss savaşında sürü ARTIK DURMUYOR —
    // "1v1 düello" kuralı kaldırıldı; boss geldiğinde ortalık daha da kızışıyor.
    {
      spawnTimer -= dt;
      // 0dk: 1.0sn arayla → 5dk: 0.45 → 10dk: 0.22 → sonrası faz çarpanıyla hızlanır
      const base = clamp(1.0 - time * 0.0013, 0.18, 1.0);
      const interval = base / (1 + 0.2 * (upLvls.curse || 0)) / Math.min(5, phaseMul() * 0.5 + 0.9) / challengeMul;
      if (spawnTimer <= 0) { if (!capDolu()) spawnEnemy(); spawnTimer = interval; }
      eliteT -= dt;
      // 12. dakikadan sonra ELIT DE YOK: o evrede sahnede tek bir tehdit var.
      // (Heykel, hazine goblini ve tuccar OLAY; onlar gelmeye devam ediyor.)
      if (eliteT <= 0) { if (time < REAPER_AT) spawnElite(); eliteT = time > 600 ? 35 : 75; }
      statueT -= dt;
      if (statueT <= 0) { spawnStatue(); statueT = 45; }
      hordeT -= dt;                                    // sürü baskını (Megabonk/VS klasiği)
      if (hordeT <= 0) {
        hordeT = 90; hordeCount++;
        for (let k = 0; k < 14 && !capDolu(); k++) spawnEnemy();
        showBanner('HORDE INCOMING!', '#ff8a5a'); addShake(6); SFX.wave();
      }
      // hazine goblini: kaçar, öldürürsen jackpot (Megabonk klasiği)
      // EVRE GERI SAYIMI (Alex): oyuncu ne geldigini onceden bilsin, merak etsin.
      // Oyun akisini BOLMEZ: ustteki bildirim seridine dusup kendi kendine soner.
      // Dakika basinda bir kez: 4. dakikadan itibaren WRAITH icin, 8. dakikadan
      // itibaren REAPER icin. Ad'lar her dilde Ingilizce kalir (EMBER_KEEP_EN).
      geriSayimDuyur(CONTENT_END, 'w', 'WRAITHS AWAKEN IN %s MIN');
      geriSayimDuyur(REAPER_AT, 'r', 'REAPERS ATTACK IN %s MIN');
      treasureT -= dt;
      if (treasureT <= 0 && !enemies.some(e => e.type === 'treasure')) {
        treasureT = 100;
        // ORTA ALANDA DOGAR (Alex). edgePos() ekranin DISINDA bir nokta veriyor
        // (-30 / W+30): goblin once HUD'un altindan iceri suzuluyordu ve ne
        // oldugu anlasilmiyordu. Artik kacis sinirlariyla ayni kutunun icinde,
        // oyuncudan da uzakta beliriyor.
        const kx = Math.max(40, W * 0.18), kyU = Math.max(40, H * 0.24), kyA = Math.max(40, H * 0.18);
        let p = { x: rand(kx, W - kx), y: rand(kyU, H - kyA) };
        for (let d = 0; d < 8 && Math.hypot(p.x - player.x, p.y - player.y) < 220; d++)
          p = { x: rand(kx, W - kx), y: rand(kyU, H - kyA) };
        const hp = 120 + difficulty * 5;
        enemies.push({ type: 'treasure', x: p.x, y: p.y, r: 15, hp, maxHp: hp, speed: 165, dmg: 0, score: 100, xpv: 3, color: '#ffd700', ocd: 0, ph: rand(0, TAU), rot: 0, ang: 0, rFull: 15, spawnT: 0.35, ttl: 12 });
        showBanner('💰 TREASURE GOBLIN \u2014 catch it!', '#ffd700'); SFX.wave();
      }
    }
    // gezgin tüccar: arada bir gelir (boss'ta değil), oyuncudan uzakta belirir, dokununca mağaza açılır
    // ── MEYDAN OKUMA SUNAĞI: 1:30, 4:30 ve 7:30'da birer kez belirir.
    // Üstüne gidersen "kabul edersen boss dahil tüm düşman sayısı 2 katına çıkar" diye sorar.
    for (const at of CHALLENGE_AT) {
      if (time < at || challengeShown[at]) continue;
      if (challenges.length) continue;                 // ayn\u0131 anda sadece B\u0130R sunak dursun
      challengeShown[at] = 1;
      if (time - at > 25) continue;                    // zaman atlamas\u0131nda geriye d\u00f6n\u00fck \u00e7\u0131karma
      const a = rand(0, TAU), d = 190;
      challenges.push({ x: clamp(player.x + Math.cos(a) * d, 70, W - 70), y: clamp(player.y + Math.sin(a) * d, 70, H - 70), ph: 0, ttl: 45 });
      showBanner('\u2694 CHALLENGE APPEARED', '#ff6ad5'); SFX.wave();
    }
    for (let i = challenges.length - 1; i >= 0; i--) {
      const ch = challenges[i]; ch.ph += dt; ch.ttl -= dt;
      if (ch.ttl <= 0) { challenges.splice(i, 1); continue; }
      if (dist2(ch.x, ch.y, player.x, player.y) < (player.r + 34) * (player.r + 34)) {
        challenges.splice(i, 1); state = 'challenge'; SFX.lvl(); break;
      }
    }
    // SAYAC BOSS SIRASINDA DA ISLER; yalnizca DOGUM boss'a takilir.
    // Eskiden sayac boss varken duruyordu: dk2 boss'u araya girdigi icin
    // 'ilk magaza 3. dakikada' hedefi 3:56'ya kayiyordu (olculdu). Artik
    // sayac 3:00'da doluyor, tuccar boss olur olmaz geliyor.
    if (merchants.length === 0 && state === 'play') merchantT -= dt;
    if (merchantT <= 0 && merchants.length === 0 && !anyBoss() && bossWarnT <= 0 && !merchSuppressed) {
      merchantT = 999;   // magaza kapanana kadar yeni tuccar yok
      const a = rand(0, TAU), dist = 200;              // oyuncudan sabit mesafede, üstüne değil
      // ttl: meydan okuma sunağı gibi tüccar da sonsuza kadar beklemez.
      const p = { x: clamp(player.x + Math.cos(a) * dist, 60, W - 60), y: clamp(player.y + Math.sin(a) * dist, 60, H - 60), ph: 0, ttl: 30 };   // magaza suresi 30 sn (Alex)
      merchants.push(p);
      toast('🛒 A merchant has arrived! Walk to them', true); SFX.buy();
    }
    for (let i = merchants.length - 1; i >= 0; i--) {
      const mc = merchants[i]; mc.ph += dt;
      if (mc.ttl !== undefined) {
        mc.ttl -= dt;
        // Süresi dolan tüccar gider ve sayaç yeniden kurulur — yoksa dokunulmayan
        // bir figür koşunun sonuna kadar yeni tüccarı engelliyordu.
        // Dokunulmadan giden tuccar da ayni araliga tabi: 2 dakika.
        if (mc.ttl <= 0) { merchants.splice(i, 1); merchantT = 120; continue; }
      }
      if (dist2(mc.x, mc.y, player.x, player.y) < (player.r + 22) * (player.r + 22)) {
        merchants.splice(i, 1); openShop();
      }
    }

    // player bullets (uzamsal ızgara ile — tüm düşman listesini taramaz)
    for (let i = bullets.length - 1; i >= 0; i--) {
      const b = bullets[i];
      if (player.homing) {                              // İzleyen Alev: yakındaki en yakın düşmana hafif dönüş
        let bd = 260 * 260, bt = null;
        nearEnemies(b.x, b.y, 260, e => {
          if (b.hits.has(e) || e.type === 'statue' || e.flee) return;
          const dd = dist2(b.x, b.y, e.x, e.y); if (dd < bd) { bd = dd; bt = e; }
        });
        if (bt) {
          const sp = Math.hypot(b.vx, b.vy) || 1, ta = Math.atan2(bt.y - b.y, bt.x - b.x), ca = Math.atan2(b.vy, b.vx);
          let da = ta - ca; while (da > Math.PI) da -= TAU; while (da < -Math.PI) da += TAU;
          const na = ca + clamp(da, -1, 1) * player.homing * 3 * dt;
          b.vx = Math.cos(na) * sp; b.vy = Math.sin(na) * sp;
        }
      }
      b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
      if (b.life <= 0 || b.x < -40 || b.x > W + 40 || b.y < -40 || b.y > H + 40) { bullets.splice(i, 1); continue; }
      let dead = false;
      nearEnemies(b.x, b.y, b.r + 40, e => {
        if (dead || b.hits.has(e)) return;
        const rr = b.r + e.r;
        if (dist2(b.x, b.y, e.x, e.y) < rr * rr) {
          // Okçu — Nişancı: uzak mesafede ek hasar
          let dmg = b.dmg;
          if (player.snipe) { const d2p = dist2(player.x, player.y, e.x, e.y); if (d2p > 260 * 260) dmg *= 1 + player.snipe; }
          hurtEnemy(e, dmg);
          if (b.burn) e.burn = Math.max(e.burn || 0, 3);        // Köz — Yakıcı Kıvılcım
          if (b.toxin) e.toxin = Math.max(e.toxin || 0, 4);     // Doktor — Zehirli Küre
          const ang = Math.atan2(b.vy, b.vx);
          const kn = 5 + (player.knock || 0); knockEnemy(e, Math.cos(ang) * kn, Math.sin(ang) * kn);
          addParticles(b.x, b.y, '#9fd0ff', 4, 150);
          SFX.hit();   // mermi vuruşunda sarsıntı yok — yoğunlukta sürekli titremesin
          b.hits.add(e);
          // Köz — Çatallanma: çarpınca 2 küçük kıvılcıma ayrıl
          if (b.canSplit && bullets.length < 300) {
            b.canSplit = false;
            for (const s of [-0.6, 0.6]) {
              const na = ang + s;
              bullets.push({ x: b.x, y: b.y, vx: Math.cos(na) * 380, vy: Math.sin(na) * 380, r: b.r * 0.7, life: 0.5, dmg: b.dmg * 0.45, hits: new Set() });
            }
          }
          if (b.hits.size > player.pierce) { dead = true; return false; }
        }
      });
      if (dead) bullets.splice(i, 1);
    }

    // enemy bullets
    for (let i = ebullets.length - 1; i >= 0; i--) {
      const b = ebullets[i];
      b.x += b.vx * dt; b.y += b.vy * dt;   // düşman mermileri dondurmadan etkilenmez (mevcut mermiler uçmaya devam eder)
      b.life -= dt;
      if (b.life <= 0) { ebullets.splice(i, 1); continue; }
      const rr = b.r + player.r;
      if (dist2(b.x, b.y, player.x, player.y) < rr * rr) { damagePlayer(b.dmg); ebullets.splice(i, 1); }
    }

    ayirDusmanlar(dt);
    // enemies
    for (let i = enemies.length - 1; i >= 0; i--) {
      const e = enemies[i];
      if (e.ocd > 0) e.ocd -= dt;
      if (e.spawnT > 0) { e.spawnT -= dt; e.r = e.rFull * (1 - 0.65 * Math.max(0, e.spawnT / 0.35)); }
      if (e.fade > 0) e.fade = Math.max(0, e.fade - dt * 4);   // hayalet vuruş saydamlığı sönümlenir
      if (e.frz > 0) e.frz -= dt;                             // dondurma sayacı (düşman başına)
      // ekrana yeterince girdi mi? (bir kez true olur, geri dönmez)
      e.hitT = (e.hitT === undefined ? 99 : e.hitT) + dt;
      if (!e.entered) {
        if (e.x > ENTER_DEPTH && e.x < W - ENTER_DEPTH && e.y > ENTER_DEPTH && e.y < H - ENTER_DEPTH) e.entered = 1;
        else if (e.x > e.r && e.x < W - e.r && e.y > e.r && e.y < H - e.r) {
          // KENARA YASLANAN DUSMAN KILITLENIYORDU. ENTER_DEPTH bandi 58 px; kendini
          // kenardan 20 px'e sabitleyen hazine goblini oraya HIC giremiyor, dolayisiyla
          // 'entered' hic 1 olmuyor ve hurtEnemy en basta donuyordu: kosedeki goblin
          // sonsuza kadar dokunulmaz. Govdesi tamamen ekrandaysa kisa bir bekleme
          // sonunda yine de "girdi" say — nedeni gorunurluk, derinlik degil.
          e.girisT = (e.girisT || 0) + dt;
          if (e.girisT > 0.35) e.entered = 1;
        } else e.girisT = 0;
      }
      // SINIF KARTI etkileri: süreli hasarlar (yanma / kanama / zehir)
      if (e.burn > 0)  { e.burn -= dt;  hurtEnemy(e, (player.burn || 6) * dt, true);  if (Math.random() < dt * 6) addParticles(e.x, e.y, '#ff7a3a', 1, 60); }
      if (e.bleed > 0) { e.bleed -= dt; hurtEnemy(e, (player.bleed || 10) * dt, true); if (Math.random() < dt * 5) addParticles(e.x, e.y, '#ff5a7a', 1, 60); }
      if (e.toxin > 0) { e.toxin -= dt; hurtEnemy(e, 8 * dt, true); if (Math.random() < dt * 5) addParticles(e.x, e.y, '#a0ff6f', 1, 60); }
      // hedef: kukla varsa ve düşman kuklaya yakınsa onu izle (özellik 6)
      let tgtX = player.x, tgtY = player.y;
      if (decoys.length && !e.boss) {
        let bd = 260 * 260, bt = null;
        for (const dc of decoys) { const dd = dist2(e.x, e.y, dc.x, dc.y); if (dd < bd) { bd = dd; bt = dc; } }
        if (bt) { tgtX = bt.x; tgtY = bt.y; }
      }
      const ang = Math.atan2(tgtY - e.y, tgtX - e.x);
      const dp = Math.hypot(tgtX - e.x, tgtY - e.y);
      e.ang = ang;
      if (e.flee) {                                  // boss geldi — ufaklıklar kaçıyor
        e.x -= Math.cos(ang) * 220 * dt; e.y -= Math.sin(ang) * 220 * dt;
        if (e.hp <= 0 || e.x < -80 || e.x > W + 80 || e.y < -80 || e.y > H + 80) enemies.splice(i, 1);
        continue;
      }
      const slowF = Math.max(0.55, 1 - 0.06 * itemLvl('frost'));
      if (!(e.frz > 0) && e.type !== 'statue') {
        if (e.boss) updateBossAI(e, dt * Math.max(0.75, slowF), ang, dp);
        else {
          e.rot += dt * (e.type === 'brute' ? 0.7 : e.type === 'elite' ? 1.4 : 0);
          const sp = e.speed * slowF;
          if (e.type === 'spitter') {
            if (dp > 280) { e.x += Math.cos(ang) * sp * dt; e.y += Math.sin(ang) * sp * dt; }
            else { e.x += Math.cos(ang + Math.PI / 2) * sp * 0.6 * dt; e.y += Math.sin(ang + Math.PI / 2) * sp * 0.6 * dt; }
            e.shot -= dt;
            if (e.shot <= 0 && dp < 540) {
              e.shot = 2.2;
              // Hasar SABIT 9 idi ve hic olceklenmiyordu: temas hasari sureyle
              // buyurken mermi 5. dakikadan sonra tamamen etkisiz kaliyordu.
              // Boss mermileriyle ayni mantik: dusmanin KENDI hasarindan turer.
              ebullets.push({ x: e.x, y: e.y, vx: Math.cos(ang) * 175, vy: Math.sin(ang) * 175, r: 6, dmg: Math.max(9, Math.round((e.dmg || 12) * 0.5)), life: 6, ph: rand(0, TAU) });
            }
          } else if (e.type === 'healer') {          // mesafe korur, çevreyi iyileştirir
            if (dp < 340) { e.x -= Math.cos(ang) * sp * dt; e.y -= Math.sin(ang) * sp * dt; }
            else { e.x += Math.cos(ang) * sp * 0.5 * dt; e.y += Math.sin(ang) * sp * 0.5 * dt; }
            e.healcd -= dt;
            if (e.healcd <= 0) {
              e.healcd = 2.2;
              for (const o of enemies) if (o !== e && !o.boss && dist2(e.x, e.y, o.x, o.y) < 160 * 160) { o.hp = Math.min(o.maxHp, o.hp + o.maxHp * 0.15); addParticles(o.x, o.y, '#7bffce', 3, 90); }
            }
          } else if (e.type === 'charger') {         // nişan al (yavaş) → düz çizgide hücum
            e.ct -= dt;
            if (e.cst === 'aim') {
              e.x += Math.cos(ang) * sp * 0.4 * dt; e.y += Math.sin(ang) * sp * 0.4 * dt;
              if (e.ct <= 0) { e.cst = 'charge'; e.ct = 0.7; e.chA = ang; SFX.big(); }
            } else {
              e.x += Math.cos(e.chA) * 520 * dt; e.y += Math.sin(e.chA) * 520 * dt;
              if (e.ct <= 0) { e.cst = 'aim'; e.ct = 1.4; }
            }
          } else if (e.type === 'summoner') {        // mesafe korur, sürü çağırır
            if (dp < 320) { e.x -= Math.cos(ang) * sp * dt; e.y -= Math.sin(ang) * sp * dt; }
            else { e.x += Math.cos(ang) * sp * 0.4 * dt; e.y += Math.sin(ang) * sp * 0.4 * dt; }
            e.sumcd -= dt;
            if (e.sumcd <= 0 && !capDolu()) {
              e.sumcd = 4;
              // tavan HER ufaklik icin ayri kontrol edilir; toplu dongu 2-3 fazla veriyordu
              for (let k = 0; k < 3 && !capDolu(); k++) spawnEnemy(e.x + rand(-24, 24), e.y + rand(-24, 24), 'swarm');
              addParticles(e.x, e.y, '#c98aff', 10, 160);
            }
          } else if (e.type === 'bomber') {          // hızla dalar, temas edince patlar
            e.x += Math.cos(ang) * sp * dt; e.y += Math.sin(ang) * sp * dt;
            if (dp < player.r + e.r + 6) e.hp = 0, e.blow = true;   // patlamayı tetikle (ölüm işlemesinde)
          } else if (e.type === 'treasure') {        // hazine: oyuncudan kaçar, süresi dolunca kaçıp gider
            // Kenar payi govdesinden GENIS: kenara yapisip yari yari gorunmez olmasin,
            // hem de vurulabilir bandin icinde kalsin. Yan kacis da sinirlaniyordu
            // (once kirpiliyor sonra kirpilmadan ekleniyordu — bir kare disari tasabiliyordu).
            // ORTA ALANDA KALIR (Alex): kenara/koseye kacinca HUD'un altina
            // giriyor ve ne oldugu anlasilmiyordu. Kacis alani ekranin ortasiyla
            // sinirli; ust pay daha genis cunku sure/boss barlari orada.
            const payX = Math.max(e.r + 24, W * 0.16);
            const payUst = Math.max(e.r + 24, H * 0.22);
            const payAlt = Math.max(e.r + 24, H * 0.16);
            const flx = e.x - Math.cos(ang) * sp * dt, fly = e.y - Math.sin(ang) * sp * dt;
            e.x = clamp(flx, payX, W - payX); e.y = clamp(fly, payUst, H - payAlt);
            if (Math.abs(flx - e.x) > 0.1 || Math.abs(fly - e.y) > 0.1) {   // sinira dayandi: yana kac
              e.y = clamp(e.y + Math.sin(ang + Math.PI / 2) * sp * dt, payUst, H - payAlt);
              e.x = clamp(e.x + Math.cos(ang + Math.PI / 2) * sp * dt, payX, W - payX);
            }
            e.ttl -= dt;
            if (e.ttl <= 0) { addParticles(e.x, e.y, '#ffd700', 14, 200); enemies.splice(i, 1); toast('The treasure escaped!'); continue; }
          } else {
            e.x += Math.cos(ang) * sp * dt;
            e.y += Math.sin(ang) * sp * dt;
          }
        }
      }
      if (e.hp <= 0) {
        enemies.splice(i, 1);
        kills++;
        // DENGE ÖLÇÜMÜ (varsayılan kapalı): gerçek koşuda bir düşman doğduktan sonra
        // kaç saniye yaşıyor. Kukla hedefe vurarak ölçmek çarpıtıyordu — yörünge
        // küreleri sabit hedefe her karede değiyor ve saniyede 150.000 hasar çıkıyordu.
        if (OMUR) (OMUR[e.type] || (OMUR[e.type] = [])).push(time - (e.dogum || time));
        comboN++; comboT = 2;
        score += Math.round(e.score * (1 + Math.min(comboN, 20) * 0.06));
        unlockAch('first');
        // VAMPIR KOZU DE AYNI IYILESME BUTCESINE TABI.
        // OLCULDU: 16. dakikada tam build 1 saniyede 384 can geri kazaniyordu —
        // azami cani 385, yani can calma tavani (%30/sn = 115) UC KAT asiliyordu.
        // Sebep: 'oldurme basina +3 can' kart basina birikip 5. seviyede +15
        // oluyor ve olumcul evrede saniyede ~30 dusman oluyor -> 450 can/sn,
        // hicbir tavana takilmadan. Can calmayla AYNI butceyi paylassin.
        if (player.killHeal && lsButce > 0) {
          const iyi = Math.min(player.killHeal, lsButce);
          lsButce -= iyi;
          player.hp = Math.min(player.maxHp, player.hp + iyi);
        }
        if (kills >= 100) unlockAch('k100');
        if (comboN >= 15) unlockAch('combo15');
        if (e.boss) { onBossDeath(e); continue; }
        // yoğun oyunda taşmayı önlemek için: az parçacık, büyük düşmanlarda hafif sarsıntı
        const big = e.r > 22;
        addParticles(e.x, e.y, e.color, big ? 16 : enemies.length > 90 ? 4 : 8, big ? 240 : 200);
        // İRİ ÖLÜM VURGUSU — ağır çekim + sarsıntı + halka. SOĞUTMALI:
        // 10dk sonrası baskın düşman hayalet ve hepsi "iri", saniyede birkaçı
        // ölüyordu; hitStop hiç bitmeyip oyun sürekli %15 hızda kalıyor ve ekran
        // durmadan sarsılıyordu (oyuncuya "kasma" olarak geliyordu).
        if (big && bigFxHazir()) { addShake(2); hitStop = Math.max(hitStop, 0.03); ring(e.x, e.y, e.r * 4, '#fff3d6', 4, 700); }
        else if (!big && enemies.length < 70) ring(e.x, e.y, e.r * 2.4, e.color, 2, 520);                          // normal ölümde küçük halka (yoğunlukta kapalı)
        // bölünen düşman: iki küçük çocuk (özellik 7)
        if (e.type === 'splitter' && (e.gen || 0) < 1) {
          spawnSplit(e.x - 12, e.y, 1); spawnSplit(e.x + 12, e.y, 1);
        }
        // bombacı: ölünce alan patlaması (oyuncuya yakınsa hasar verir)
        if (e.type === 'bomber') {
          novas.push({ cx: e.x, cy: e.y, r: 12, max: 110, dmg: 0, hits: new Set(), enemyBlast: true });
          addParticles(e.x, e.y, '#ff8a3a', 24, 300); addShake(6);
          if (dist2(e.x, e.y, player.x, player.y) < 110 * 110) damagePlayer(e.dmg);
        }
        // hazine goblini: jackpot!
        if (e.type === 'treasure') {
          showBanner('💰 TREASURE!', '#ffd700'); flash = 0.7; hitStop = Math.max(hitStop, 0.1); addShake(12);
          chests.push({ x: e.x, y: e.y, ph: 0 });
          dropItemAt(e.x + rand(-30, 30), e.y);
          hearts.push({ x: e.x + rand(-30, 30), y: e.y, ph: 0 });
          for (let k = 0; k < 12; k++) addGold(e.x + rand(-40, 40), e.y + rand(-40, 40), 10 + Math.floor(rand(0, 12)), 0, 'hazine');
          SFX.milestone();
        }
        // patlayıcı elit: ölünce nova (özellik 6)
        if (e.mod === 'volatile') {
          novas.push({ cx: e.x, cy: e.y, r: 12, max: 200, dmg: 0, hits: new Set(), enemyBlast: true });
          for (let a = 0; a < 12; a++) ebullets.push({ x: e.x, y: e.y, vx: Math.cos(a * TAU / 12) * 160, vy: Math.sin(a * TAU / 12) * 160, r: 6, dmg: 14, life: 4, ph: rand(0, TAU) });
          addShake(7); SFX.big();
        }
        const n = e.type === 'elite' ? 8 : e.type === 'brute' ? 2 : 1;
        for (let k = 0; k < n; k++) motes.push({ x: e.x + rand(-8, 8), y: e.y + rand(-8, 8), r: 4, val: e.xpv, vx: rand(-50, 50), vy: rand(-50, 50), ph: rand(0, TAU) });
        dropLoot(e);
        (e.r > 15 ? SFX.big : SFX.kill)();
        continue;
      }
      const rr = e.r + player.r;
      if (e.type !== 'statue' && e.type !== 'treasure' && dist2(e.x, e.y, player.x, player.y) < rr * rr) {
        damagePlayer(e.dmg);
        if (player.thorns && !e.boss) hurtEnemy(e, player.thorns);   // Diken Zırhı: yansıma
      }
      if (state !== 'play') return; // died mid-loop
    }

    // XP motes.
    // Taban yarıçap 130'du; nova/yörünge build'lerinde düşmanlar 300+ px uzakta ölüyor
    // ve XP oradan hiç toplanamıyordu (oyuncu seviye atlayamıyordu). Artık:
    //   • alan içinde: hızlı çekilir
    //   • alan DIŞINDA: yavaşça oyuncuya doğru sürüklenir → hiçbir ödül yerde kalıcı kalmaz
    const magnetR = magnetAllT > 0 ? 4000 : 210 * (1 + 0.45 * player.magnet);
    for (let i = motes.length - 1; i >= 0; i--) {
      const m = motes[i];
      m.vx *= 0.92; m.vy *= 0.92; m.x += m.vx * dt; m.y += m.vy * dt;
      const d = dist2(m.x, m.y, player.x, player.y);
      const ang = Math.atan2(player.y - m.y, player.x - m.x);
      const inR = d < magnetR * magnetR;
      const spd = inR ? Math.max(460, player.speed * 1.5) : (noPull ? 0 : 95);
      if (spd) { m.x += Math.cos(ang) * spd * dt; m.y += Math.sin(ang) * spd * dt; }
      const rr = player.r + 8;
      if (d < rr * rr) {
        xp += Math.max(1, Math.round(m.val * (1 + 0.12 * itemLvl('sdust') + 0.18 * (upLvls.wisdom || 0) + 0.12 * (upLvls.curse || 0) + (runBuffs.xp || 0) + perkVal('p_xp')))); motes.splice(i, 1);
        SFX.xp();
        if (xp >= xpNext) { levelUp(); if (state !== 'play') break; }
      }
    }

    // yerdeki ödüller: kalp, sandık, altın, item, mıknatıs
    // HEPSİ XP gibi çekim alanına girince oyuncuya AKAR. Geç oyunda hareket hızı çok
    // artınca üstünden tam geçmek imkânsızlaşıyordu; kül fırtınası vb. yerde kalıyordu.
    // Çekim hızı oyuncu hızından yüksek tutuluyor ki asla "geride kalmasın".
    const pullSpd = Math.max(460, player.speed * 1.5);
    const pullTo = (o, radiusSq) => {
      const d = dist2(o.x, o.y, player.x, player.y);
      if (noPull) return d;                                    // test anahtarı: ödül yerinde kalsın
      const a = Math.atan2(player.y - o.y, player.x - o.x);
      const spd = d < radiusSq ? pullSpd : 85;                 // alan dışında da yavaşça yaklaşır
      o.x += Math.cos(a) * spd * dt; o.y += Math.sin(a) * spd * dt;
      return d;
    };
    const magnetSq = magnetR * magnetR;
    for (let i = hearts.length - 1; i >= 0; i--) {
      const h = hearts[i]; h.ph += dt;
      pullTo(h, magnetSq);
      if (dist2(h.x, h.y, player.x, player.y) < (player.r + 12) * (player.r + 12)) {
        player.hp = Math.min(player.maxHp, player.hp + 20);
        addParticles(h.x, h.y, '#ff7a9a', 10, 180); SFX.buy();
        hearts.splice(i, 1);
      }
    }
    for (let i = chests.length - 1; i >= 0; i--) {
      const c = chests[i]; c.ph += dt;
      pullTo(c, magnetSq);
      if (dist2(c.x, c.y, player.x, player.y) < (player.r + 16) * (player.r + 16)) {
        chests.splice(i, 1); openChest(); break;
      }
    }
    for (let i = goldDrops.length - 1; i >= 0; i--) {
      const g = goldDrops[i]; g.ph += dt;
      const d = pullTo(g, magnetSq);
      if (d < (player.r + 10) * (player.r + 10)) { goldRun += Math.max(1, Math.round(g.v * (1 + perkVal('p_gold')))); addParticles(g.x, g.y, '#ffd700', 5, 140); SFX.xp(); goldDrops.splice(i, 1); }
    }
    for (let i = itemDrops.length - 1; i >= 0; i--) {
      const d = itemDrops[i]; d.ph += dt;
      pullTo(d, magnetSq);
      if (dist2(d.x, d.y, player.x, player.y) < (player.r + 14) * (player.r + 14)) {
        itemDrops.splice(i, 1); pickupItem(d.id); break;
      }
    }
    for (let i = powerups.length - 1; i >= 0; i--) {
      const pu = powerups[i]; pu.ph += dt; pu.ttl -= dt;
      if (pu.ttl <= 0) { powerups.splice(i, 1); continue; }
      // powerup çekim alanı XP'ninkinden biraz GENİŞ — kaçırılması en can sıkıcı olan bunlar
      const d = pullTo(pu, magnetAllT > 0 ? 4000 * 4000 : magnetSq * 1.6);
      if (d < (player.r + 15) * (player.r + 15)) {
        const def = POWERUPS[pu.kind];
        powerups.splice(i, 1);
        def.apply();
        // Pes pese guc alinca ekran titriyordu; sarsinti/flash sogutmali.
      showBanner(def.banner, def.color);
      // Guc alimi da ayni sebeple yumusatildi: sarsinti 6 -> 2, flash 0.5 -> 0.22.
      if (powerFxT <= 0) { flash = Math.max(flash, 0.22); addShake(2); powerFxT = 1.6; }
        if (pu.kind !== 'magnet') SFX.milestone();
        addParticles(player.x, player.y, def.color, 18, 220);
      }
    }
    for (let i = dmgNums.length - 1; i >= 0; i--) {
      const d = dmgNums[i]; d.life -= dt;
      if (d.life <= 0) dmgNums.splice(i, 1);
    }

    // particles
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.94; p.vy *= 0.94; p.life -= dt;
      if (p.life <= 0) particles.splice(i, 1);
    }
  }

  // =====================================================================
  // DRAW — şekiller ve efektler
  // =====================================================================
  // ---- PARLAMA (glow) ----------------------------------------------------
  // Kare maliyetinin en buyuk kalemi. OLCULDU (1280x760, 355 cagri, 'lighter'):
  //   5 katman @2.4r = 0.88 ms | 3 katman @1.9r = 0.55 ms | 2 katman @1.9r = 0.47 ms
  //   onbellekli doku + drawImage = 1.46 ms  <-- olceklenen drawImage DAHA PAHALI,
  //   o yuzden doku yolu denendi ve geri alindi.
  // Kazanc katman sayisini ve dis yariçapi dusurmekten geliyor.
  // Dis katmanin alfasi hala 0'dan basliyor: halka gibi gorunen sert kenar YOK.
  const GLOW_OUT = 1.95;                                  // dis yariçap carpani (eskiden 2.4)
  function glow(x, y, r, color, a) {
    a = a === undefined ? 1 : a;
    if (!(r > 0) || a <= 0.004) return;   // negatif/NaN yarıçap ctx.arc'ta hata fırlatır → oyun kilitlenir
    const R = r * GLOW_OUT;
    // EKRAN DISI ELEME: kamera sabit, bu kontrol bedava ve yogun sahnede cok is keser
    if (x + R < 0 || x - R > W || y + R < 0 || y - R > H) return;
    ctx.fillStyle = color;
    const N = perfGlowLow() ? 1 : (r < 4 ? 1 : r < 12 ? 2 : (perfLevel ? 2 : 3));
    for (let i = N; i >= 1; i--) {
      const f = i / N;                                    // 1 = en dista
      ctx.globalAlpha = a * Math.pow(1 - f, 1.7) * 1.15;
      ctx.beginPath(); ctx.arc(x, y, r * (0.30 + f * (GLOW_OUT - 0.30)), 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = a; ctx.beginPath(); ctx.arc(x, y, r * 0.62, 0, TAU); ctx.fill();
    ctx.globalAlpha = 1;
  }
  // =====================================================================
  // LOCALISATION
  // =====================================================================
  // The game is authored in English; tr() maps a source string to the active
  // language using assets/lang.js. Missing entries fall back to English, so a
  // partial table can never break the UI. Results are cached because tr() runs
  // on every fillText call (hundreds per frame).
  const LANGS = (typeof window !== 'undefined' && window.EMBER_LANGS) || [{ id: 'en', name: 'English' }];
  const L_TABLES = (typeof window !== 'undefined' && window.EMBER_L) || {};
  const L_WORDS = (typeof window !== 'undefined' && window.EMBER_WORDS) || {};
  // Ozel isimler (karakter/boss/dusman) her dilde INGILIZCE kalir. Tabloya
  // yanlislikla eklense bile burasi onu gecersiz kilar.
  const KEEP_EN = new Set(((typeof window !== 'undefined' && window.EMBER_KEEP_EN) || [])
    .map(x => x.toLowerCase()));
  let trCache = new Map();
  // Aynı metin ekranın bir yerinde 'Ember', başka yerinde 'EMBER' olarak çiziliyor
  // (toUpperCase'li başlıklar). Tabloya iki kez yazmak yerine küçük harfli bir indeks
  // kuruyoruz: eşleşme bulununca kaynağın BÜYÜK/küçük deseni sonuca geri uygulanıyor.
  // Kullanıcı şikâyeti: "karakter isimleri üstte türkçe altta ingilizce kalmış".
  const L_CI = {};
  function ciTable(lang) {
    if (L_CI[lang]) return L_CI[lang];
    const src = L_TABLES[lang] || {}, out = {};
    for (const k in src) { const lk = k.toLowerCase(); if (out[lk] === undefined) out[lk] = src[k]; }
    return (L_CI[lang] = out);
  }
  function langName(id) { const l = LANGS.find(x => x.id === id); return l ? l.name : 'English'; }
  function setLang(id) {
    meta.lang = id; trCache = new Map();
    // Satir kirilimi onbellegi de dile bagli: eski dilin kayitlari artik olu.
    // (try: wrapOnbellek asagida tanimli; bu fonksiyon her zaman ondan SONRA
    // cagriliyor ama modul kurulumu sirasinda cagrilirsa TDZ hatasi vermesin.)
    try { wrapOnbellek.clear(); } catch (e) {}
    saveMeta();
  }
  function tr(v) {
    if (typeof v !== 'string' || !v) return v;
    const lang = meta.lang || 'en';
    if (lang === 'en') return v;
    if (KEEP_EN.has(v.toLowerCase())) return v;
    const hit = trCache.get(v);
    if (hit !== undefined) return hit;
    const table = L_TABLES[lang] || {};
    let out = table[v];
    if (out === undefined) {
      // 1) büyük/küçük harf duyarsız eşleşme — kaynağın deseni sonuca uygulanır
      const ci = ciTable(lang)[v.toLowerCase()];
      if (ci !== undefined) {
        // Türkçe'de i→İ olduğu için locale'e saygılı upper/lower kullanılıyor.
        if (v === v.toUpperCase() && v !== v.toLowerCase()) out = ci.toLocaleUpperCase(lang);
        else if (v === v.toLowerCase()) out = ci.toLocaleLowerCase(lang);
        else out = ci;
      }
    }
    if (out === undefined) {
      out = v;
      // Word-level fallback on short labels VE rakam içeren birleşik metinler
      // ('+45 gold', 'x7 COMBO', 'Item skipped — +25 gold  (skips left: 2)').
      // Bunların tabloda tam karşılığı OLAMAZ çünkü sayı her karede değişiyor.
      // Rakamsız uzun cümleler tamamen İngilizce bırakılır — yarı çevrilmiş bir
      // cümle, hiç çevrilmemişten çok daha kötü görünür.
      if (v.split(' ').length <= 6 || /\d/.test(v)) {
        const words = L_WORDS[lang] || [];
        for (let i = 0; i < words.length; i++) {
          if (out.indexOf(words[i][0]) >= 0) out = out.split(words[i][0]).join(words[i][1]);
        }
      }
    }
    // Damage numbers, timers and scores are different on every frame. Caching those
    // grows the map without bound over a long run — a leak only a non-English player
    // would ever hit. So digit-bearing strings are translated but never stored, and
    // the cache is capped as a second line of defence.
    if (!/\d/.test(v)) {
      if (trCache.size > 4000) trCache.clear();
      trCache.set(v, out);
    }
    return out;
  }

  // oyun tipografisi: başlıklar Russo One (yoksa system-ui'ye düşer)
  const HF = '"Russo One", system-ui';
  // çentikli köşe (oyun HUD çerçevesi) — web görünümlü yuvarlak kutunun panzehiri
  function notchRect(x, y, w, h, n) {
    ctx.beginPath();
    ctx.moveTo(x + n, y);
    ctx.lineTo(x + w - n, y); ctx.lineTo(x + w, y + n);
    ctx.lineTo(x + w, y + h - n); ctx.lineTo(x + w - n, y + h);
    ctx.lineTo(x + n, y + h); ctx.lineTo(x, y + h - n);
    ctx.lineTo(x, y + n);
    ctx.closePath();
  }
  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function starPath(x, y, r, spikes, rot) {
    ctx.beginPath();
    for (let i = 0; i < spikes * 2; i++) {
      const rr = i % 2 === 0 ? r : r * 0.46;
      const a = rot + i * Math.PI / spikes;
      const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr;
      i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
    }
    ctx.closePath();
  }
  function polyPath(x, y, r, n, rot) {
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const a = rot + i * TAU / n;
      const px = x + Math.cos(a) * r, py = y + Math.sin(a) * r;
      i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
    }
    ctx.closePath();
  }
  function blobPath(x, y, r, ph, t) {
    ctx.beginPath();
    for (let i = 0; i < 9; i++) {
      const a = i * TAU / 9;
      const rr = r * (1 + 0.16 * Math.sin(ph + i * 2.3 + t * 4));
      const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr;
      i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
    }
    ctx.closePath();
  }

  // Alev damlası silueti: dalgalanan uçlu gövde (Calcifer tarzı)
  function flamePath(x, y, r, t) {
    const tipX = x + Math.sin(t * 6) * r * 0.18;
    ctx.beginPath();
    ctx.moveTo(tipX, y - r * 1.3);
    ctx.bezierCurveTo(x + r * 0.95, y - r * 0.45, x + r * 0.88, y + r * 0.6, x, y + r * 0.85);
    ctx.bezierCurveTo(x - r * 0.88, y + r * 0.6, x - r * 0.95, y - r * 0.45, tipX, y - r * 1.3);
    ctx.closePath();
  }
  // Oyuncu: gözlü alev ruhu + sınıf aksesuarı (yay/kılıç/yumruk/şifa)
  // atk stiline karşılık gelen karakter sprite'ı (assets/img/<char>.png). Sadece varsayılan
  // 'ember' gövde skini seçiliyken sprite kullanılır — alternatif şekil skinleri (yıldız/kristal/
  // kuyruklu) hâlâ prosedürel çizilir çünkü onlar ayrı bir kozmetik seçim.
  const SPRITE_CHAR_BY_ATK = { spark: 'ember', arrow: 'archer', sword: 'sword', punch: 'brawler', orb: 'doctor' };
  // AURA kozmetiği: karakterin ARKASINA çizilen ışık deseni. Eskiden bu seçim karakterin
  // KENDİSİNİ değiştiriyordu (yıldız/kristal/kuyruklu vektör şekilleri) — sprite'lar gelince
  // "seçince eski saçma karakterlere dönüyor" durumu oluştu. Artık sprite hep sabit,
  // sadece arkasındaki aura değişiyor.
  function drawAura(x, y, r, id, col, t, vx, vy) {
    ctx.globalCompositeOperation = 'lighter';
    if (id === 'ring') {                                   // YÖRÜNGE: 3 kor etrafında döner
      for (let i = 0; i < 3; i++) {
        const a = t * 1.6 + i * TAU / 3;
        glow(x + Math.cos(a) * r * 2.1, y + Math.sin(a) * r * 1.35, r * 0.22, col, 0.75);
      }
    } else if (id === 'comet') {                           // KUYRUK: hareketin tersine uzar
      const sp = Math.hypot(vx || 0, vy || 0);
      const a = sp > 20 ? Math.atan2(vy, vx) + Math.PI : Math.PI / 2;
      const L = r * (2.0 + Math.min(sp / 120, 2.4));
      for (let i = 1; i <= 6; i++) {
        const f = i / 6;
        glow(x + Math.cos(a) * L * f, y + Math.sin(a) * L * f, r * 0.42 * (1 - f * 0.75), col, 0.34 * (1 - f));
      }
    } else if (id === 'runes') {                           // RÜN ÇEMBERİ: dönen ışık işaretleri (çizgi halka YOK)
      for (let i = 0; i < 6; i++) {
        const a = t * 0.9 + i * TAU / 6;
        const p2 = 0.6 + Math.sin(t * 3 + i) * 0.4;
        glow(x + Math.cos(a) * r * 2.0, y + Math.sin(a) * r * 1.3, r * 0.13 * p2, col, 0.55);
      }
    } else {                                               // 'ember' — yumuşak nabız parıltısı
      // NOT: eskiden çizgili halka idi; karakterin etrafında "yuvarlak çizgi" gibi
      // duruyordu (kullanıcı şikayeti). Artık yalnızca yumuşak ışık.
      glow(x, y + r * 0.25, r * 0.55, col, 0.16 + Math.sin(t * 3) * 0.05);
    }
    ctx.globalCompositeOperation = 'source-over';
  }
  function drawPlayerShape(x, y, r, skin, t, vx, vy, lx, ly, atk, hurt) {
    const col = skin.color;
    const spriteName = SPRITE_CHAR_BY_ATK[atk];
    // sprite HER ZAMAN kullanılır — skin.shape artık sadece aurayı belirler
    const fr = spriteName ? curFrame(spriteName, t) : null;
    if (fr) {
      const im = fr.im;
      const speed = Math.hypot(vx || 0, vy || 0);
      const asp = im.height / im.width, baseW = r * 5.0, baseH = baseW * asp;
      // Çok kareli animasyon zaten hareketi taşır → prosedürel squash'ı kapat (çift animasyon olmasın).
      // Tek karede ise kod ile canlandır (nefes/zıplama/yaslanma).
      const P = fr.anim ? 0 : 1;
      const idle = Math.sin(t * 3.6) * 0.09 * P;                             // dururken nefes
      const run = Math.min(speed / 220, 1);
      const bounce = Math.abs(Math.sin(t * 11)) * run * 0.16 * P;            // koşarken zıplama
      const sx = 1 + idle - bounce * 0.7, sy = 1 - idle + bounce;           // squash & stretch
      const lean = clamp((vx || 0) / 220, -1, 1) * 0.22;                    // hareket yönüne yaslanma (frame'de de kalsın)
      let hop = -Math.abs(Math.sin(t * 11)) * run * r * 0.22 * P;           // koşarken hafif sıçrama
      // kare-uyumlu sekme: basık kare (son kare) yere oturur, normal kare hafif havalanır —
      // sert flip yerine gerçek "zıplıyor" hissi. ph ile kare içinde yumuşak iniş/kalkış.
      if (fr.anim) {
        const squashFrame = fr.idx === fr.n - 1;
        const ease = Math.sin(fr.ph * Math.PI);                              // kare içi 0→1→0
        hop = squashFrame ? r * 0.03 : -r * (0.10 + 0.10 * ease);
      }
      // BAKIŞ YÖNÜ: sprite'lar sağa dönük çizildi → sola giderken aynalanır.
      // Dururken hedefe (nişan aldığı düşmana) döner, yoksa son bakış korunur —
      // "koşarken gittiği yöne baksın, dururken vurduğuna baksın".
      const moving = Math.abs(vx || 0) > 4;
      const facingLeft = moving ? (vx < 0)
        : (lx !== undefined && Math.abs(lx - x) > 6 ? lx < x : !!player.faceLeft);
      // latch'i sadece GERÇEK oyuncu çizilirken güncelle (menü önizlemeleri kirletmesin)
      if (x === player.x && y === player.y) player.faceLeft = facingLeft;
      // AURA (kozmetik) — sprite'ın ARKASINA, ondan geniş çizilir
      drawAura(x, y, r, skin.shape, col, t, vx, vy);
      // AYAK GÖLGESİ: karakterin ALTINDA, koyu ve yayvan — sprite'la çakışmaz, yere oturtur.
      // (Eskiden renkli glow sprite'ın üstüne binip "hare" gibi duruyordu.)
      ctx.globalCompositeOperation = 'source-over';
      const shY = y + baseH * 0.44, shR = r * 1.15;
      const shg = ctx.createRadialGradient(x, shY, 0, x, shY, shR);
      shg.addColorStop(0, 'rgba(0,0,0,0.45)'); shg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = shg;
      ctx.beginPath(); ctx.ellipse(x, shY, shR, shR * 0.34, 0, 0, TAU); ctx.fill();
      // yükselen kıvılcımlar — karakterin YANLARINDAN, üstüne binmeyecek kadar zayıf
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 3; i++) {
        const ph = (t * 1.3 + i * 1.9) % 1.6, a2 = 1 - ph / 1.6;
        const side = i % 2 ? 1 : -1;
        const ox = side * (r * 0.75 + Math.sin(ph * 4 + i) * r * 0.2), oy = -ph * r * 1.6;
        glow(x + ox, y + oy - baseH * 0.10, 1.2 + a2 * 1.4, col, a2 * 0.35);
      }
      ctx.globalCompositeOperation = 'source-over';
      ctx.save();
      ctx.translate(x, y + hop);
      if (facingLeft) ctx.scale(-1, 1);
      ctx.rotate(lean * (facingLeft ? -1 : 1));
      ctx.scale(sx, sy);
      const psp = spriteFor(im, baseW);
      try { ctx.drawImage(psp, -baseW / 2, -baseH / 2, baseW, baseH); } catch (e) {}
      // HASAR FLAŞI: ctx.filter YOK — Chrome'da filter her çizimde ayrı katman açıp
      // kareyi 10 kata kadar yavaşlatıyordu (takılma sebebi). Aynı sprite'ı 'lighter'
      // ile üstüne bindirmek hem bedava hem daha temiz parlıyor.
      if (hurt) {
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.55;
        try { ctx.drawImage(spriteFor(im, baseW), -baseW / 2, -baseH / 2, baseW, baseH); } catch (e) {}
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'source-over';
      }
      ctx.restore();
      // SİLAH sprite'ın ÜSTÜNE çizilir: hedefe döner, saldırınca savrulur/geri teper.
      // (Sprite kullanılınca silah hiç çizilmiyordu → "kılıç savurmuyor, ok atmıyor" şikayeti)
      // ÖLÇEK: sprite r*5 genişlikte çiziliyor, silahı çarpışma yarıçapı r'ye göre
      // boyutlarsak minicik kalıp gövdeden kopuk duruyor → sprite'ın gerçek gövde
      // yarıçapına göre ölçekle.
      drawWeapon(x, y + hop, Math.max(r, baseH * 0.30), t, lx, ly, atk);
      ctx.globalCompositeOperation = 'lighter';
      return;
    }
    const speed = Math.hypot(vx || 0, vy || 0);
    const mang = speed > 20 ? Math.atan2(vy, vx) : -Math.PI / 2;
    glow(x, y, r * 1.15, col, 0.4);
    // savrulan alev dilleri
    for (let i = 0; i < 3; i++) {
      const a = mang + Math.PI + (i - 1) * 0.3 + Math.sin(t * 9 + i * 2.1) * 0.12;
      const L = r * (1.6 + 0.45 * Math.sin(t * 7 + i * 1.7)) * (speed > 20 ? 1.3 : 1);
      ctx.fillStyle = col; ctx.globalAlpha = 0.45;
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(a + 1.9) * r * 0.5, y + Math.sin(a + 1.9) * r * 0.5);
      ctx.quadraticCurveTo(x + Math.cos(a) * L, y + Math.sin(a) * L, x + Math.cos(a - 1.9) * r * 0.5, y + Math.sin(a - 1.9) * r * 0.5);
      ctx.closePath(); ctx.fill();
      ctx.globalAlpha = 1;
    }
    // gövde silueti (skin şekli)
    ctx.fillStyle = col;
    if (skin.shape === 'star') { starPath(x, y, r * 1.25, 5, t * 0.8); ctx.fill(); }
    else if (skin.shape === 'crystal') {
      polyPath(x, y, r * 1.25, 4, t * 0.5); ctx.fill();
      ctx.strokeStyle = '#ffffff'; ctx.globalAlpha = 0.35; ctx.lineWidth = 1.5;
      polyPath(x, y, r * 0.62, 4, t * 0.5); ctx.stroke(); ctx.globalAlpha = 1;
    } else if (skin.shape === 'comet') {
      ctx.beginPath(); ctx.arc(x, y, r * 1.05, 0, TAU); ctx.fill();
      const ta = mang + Math.PI;
      ctx.globalAlpha = 0.4;
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(ta + 1.2) * r, y + Math.sin(ta + 1.2) * r);
      ctx.lineTo(x + Math.cos(ta) * r * 3.2, y + Math.sin(ta) * r * 3.2);
      ctx.lineTo(x + Math.cos(ta - 1.2) * r, y + Math.sin(ta - 1.2) * r);
      ctx.closePath(); ctx.fill(); ctx.globalAlpha = 1;
    } else { flamePath(x, y, r * 1.1, t); ctx.fill(); }
    // iç alev + yüz zemini
    ctx.globalAlpha = 0.85; ctx.fillStyle = '#fff3d6';
    ctx.beginPath(); ctx.arc(x, y + r * 0.12, r * 0.62, 0, TAU); ctx.fill();
    ctx.globalAlpha = 1;
    // gözler: bakış yönünü takip eder, ara sıra kırpar
    const la = Math.atan2((ly === undefined ? y - 40 : ly) - y, (lx === undefined ? x : lx) - x);
    const ex = Math.cos(la) * r * 0.14, ey = Math.sin(la) * r * 0.14;
    const blink = (t % 3.4) < 0.11;
    ctx.globalCompositeOperation = 'source-over';
    for (const s2 of [-1, 1]) {
      const cx2 = x + s2 * r * 0.3 + ex, cy2 = y + r * 0.08 + ey;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.ellipse(cx2, cy2, r * 0.19, blink ? r * 0.035 : r * 0.25, 0, 0, TAU); ctx.fill();
      if (!blink) {
        ctx.fillStyle = '#241408';
        ctx.beginPath(); ctx.arc(cx2 + ex * 0.5, cy2 + ey * 0.5, r * 0.1, 0, TAU); ctx.fill();
      }
    }
    // sınıf aksesuarı
    if (atk === 'arrow') {                            // yay
      ctx.strokeStyle = '#8aff7b'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(x + Math.cos(la) * r * 1.35, y + Math.sin(la) * r * 1.35, r * 0.75, la - 1.2, la + 1.2); ctx.stroke();
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(la - 1.15) * r * 1.7, y + Math.sin(la - 1.15) * r * 1.7);
      ctx.lineTo(x + Math.cos(la + 1.15) * r * 1.7, y + Math.sin(la + 1.15) * r * 1.7);
      ctx.stroke();
    } else if (atk === 'sword') {                     // kılıç (savurma animasyonlu)
      const sa = swingT > 0 ? swingA + (0.22 - swingT) / 0.22 * 2.4 - 1.2 : la + 0.9 + Math.sin(t * 2) * 0.08;
      ctx.strokeStyle = '#dce9ff'; ctx.lineWidth = 3; ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(sa) * r * 0.8, y + Math.sin(sa) * r * 0.8);
      ctx.lineTo(x + Math.cos(sa) * r * 2.3, y + Math.sin(sa) * r * 2.3);
      ctx.stroke();
      ctx.strokeStyle = '#8a97b8'; ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(sa + 0.35) * r * 1.05, y + Math.sin(sa + 0.35) * r * 1.05);
      ctx.lineTo(x + Math.cos(sa - 0.35) * r * 1.05, y + Math.sin(sa - 0.35) * r * 1.05);
      ctx.stroke();
    } else if (atk === 'punch') {                     // yumruklar
      const pa = punchT > 0 ? swingA : la;
      const punchOut = punchT > 0 ? (0.18 - punchT) / 0.18 : 0;
      for (const s2 of [-1, 1]) {
        const off = pa + s2 * 0.75;
        const dist = r * (1.15 + (s2 === 1 ? punchOut * 0.9 : 0));
        ctx.fillStyle = '#ff8a5a';
        ctx.beginPath(); ctx.arc(x + Math.cos(off) * dist, y + Math.sin(off) * dist, r * 0.34, 0, TAU); ctx.fill();
      }
    } else if (atk === 'orb') {                       // doktor: şifa halkası + artı
      ctx.strokeStyle = '#7bffce'; ctx.lineWidth = 2; ctx.globalAlpha = 0.7;
      ctx.beginPath(); ctx.arc(x, y, r * 1.5 + Math.sin(t * 3) * 2, 0, TAU); ctx.stroke();
      ctx.globalAlpha = 1; ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(x - r * 1.5, y - r * 0.9); ctx.lineTo(x - r * 1.1, y - r * 0.9);
      ctx.moveTo(x - r * 1.3, y - r * 1.1); ctx.lineTo(x - r * 1.3, y - r * 0.7);
      ctx.stroke();
    }
    ctx.globalCompositeOperation = 'lighter';
  }
  // SINIF SİLAHI — sprite'ın üstüne çizilir. Daima hedefe döner; saldırı anında
  // kılıç yay çizerek savrulur, yay geri çekilip fırlatır, yumruk ileri savrulur.
  function drawWeapon(x, y, r, t, lx, ly, atk) {
    if (!atk || atk === 'spark') return;
    const la = Math.atan2((ly === undefined ? y - 40 : ly) - y, (lx === undefined ? x : lx) - x);
    ctx.globalCompositeOperation = 'source-over';
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';

    if (atk === 'sword') {
      // savurma: 0.22 sn içinde -1.1 → +1.1 rad yay çizer (arkadan öne)
      const p = swingT > 0 ? 1 - swingT / 0.22 : -1;
      const sa = p >= 0 ? swingA - 1.1 + p * 2.2 : la + 0.8 + Math.sin(t * 2.2) * 0.12;
      const L = r * 2.6, hx = x + Math.cos(sa) * r * 0.75, hy = y + Math.sin(sa) * r * 0.75;
      if (p >= 0) {                                   // savururken parlayan iz
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = '#bfe4ff'; ctx.globalAlpha = 0.5 * (1 - p); ctx.lineWidth = 7;
        ctx.beginPath(); ctx.arc(x, y, L * 0.85, sa - 0.9, sa + 0.1); ctx.stroke();
        ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
      }
      ctx.strokeStyle = '#7a6a58'; ctx.lineWidth = r * 0.22;      // sap
      ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(hx - Math.cos(sa) * r * 0.35, hy - Math.sin(sa) * r * 0.35); ctx.stroke();
      ctx.strokeStyle = '#8a97b8'; ctx.lineWidth = r * 0.30;      // balçak
      ctx.beginPath();
      ctx.moveTo(hx + Math.cos(sa + 1.57) * r * 0.34, hy + Math.sin(sa + 1.57) * r * 0.34);
      ctx.lineTo(hx + Math.cos(sa - 1.57) * r * 0.34, hy + Math.sin(sa - 1.57) * r * 0.34);
      ctx.stroke();
      // NAMLU: sivrilen dörtgen. (Kalın düz çizgi + iri uç parıltısı sopa/kibrit gibi
      // duruyordu — kılıç okunsun diye uca doğru inceltip keskin bir sırt ekliyoruz.)
      const tx = x + Math.cos(sa) * L, ty = y + Math.sin(sa) * L;
      const nx = Math.cos(sa + 1.57), ny = Math.sin(sa + 1.57);
      const hw = r * 0.19;                                        // sapa yakın yarı-genişlik
      ctx.fillStyle = '#e8f4ff';
      ctx.beginPath();
      ctx.moveTo(hx + nx * hw, hy + ny * hw);
      ctx.lineTo(tx + nx * hw * 0.22, ty + ny * hw * 0.22);
      ctx.lineTo(tx + Math.cos(sa) * r * 0.18, ty + Math.sin(sa) * r * 0.18);   // sivri uç
      ctx.lineTo(tx - nx * hw * 0.22, ty - ny * hw * 0.22);
      ctx.lineTo(hx - nx * hw, hy - ny * hw);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#9fb6d8'; ctx.lineWidth = Math.max(1, r * 0.05);       // kenar
      ctx.stroke();
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = Math.max(1, r * 0.05);       // orta sırt
      ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(tx, ty); ctx.stroke();
      ctx.globalCompositeOperation = 'lighter';
      glow(tx + Math.cos(sa) * r * 0.1, ty + Math.sin(sa) * r * 0.1, r * 0.09, '#dff0ff', 0.7);
      ctx.globalCompositeOperation = 'source-over';

    } else if (atk === 'arrow') {
      // yay: hedefe döner, atış anında kiriş geri çekilip bırakılır
      const rec = clamp(1 - (player.fireCd || 0) / Math.max(0.08, player.fireRate || 0.3), 0, 1);
      const pull = (1 - rec) * r * 0.5;                            // atıştan hemen sonra geri tepme
      // yay gövdenin ÖNÜNDE dursun — çok yakın olursa karakterin kafasını örtüyor
      const bx = x + Math.cos(la) * (r * 1.35 - pull * 0.4), by = y + Math.sin(la) * (r * 1.35 - pull * 0.4);
      ctx.strokeStyle = 'rgba(10,26,10,0.85)'; ctx.lineWidth = r * 0.30;   // koyu kontur: yeşil karakterde yay kaybolmasın
      ctx.beginPath(); ctx.arc(bx, by, r * 0.85, la - 1.25, la + 1.25); ctx.stroke();
      ctx.strokeStyle = '#8aff7b'; ctx.lineWidth = r * 0.20;       // yay gövdesi
      ctx.beginPath(); ctx.arc(bx, by, r * 0.85, la - 1.25, la + 1.25); ctx.stroke();
      const t1x = bx + Math.cos(la - 1.25) * r * 0.85, t1y = by + Math.sin(la - 1.25) * r * 0.85;
      const t2x = bx + Math.cos(la + 1.25) * r * 0.85, t2y = by + Math.sin(la + 1.25) * r * 0.85;
      const nx = bx - Math.cos(la) * pull, ny = by - Math.sin(la) * pull;   // kiriş çekim noktası
      ctx.strokeStyle = '#dff7d8'; ctx.lineWidth = Math.max(1, r * 0.07);   // kiriş
      ctx.beginPath(); ctx.moveTo(t1x, t1y); ctx.lineTo(nx, ny); ctx.lineTo(t2x, t2y); ctx.stroke();
      if (pull > r * 0.12) {                                       // gerilmiş ok
        ctx.strokeStyle = '#ffe9a8'; ctx.lineWidth = r * 0.11;
        ctx.beginPath(); ctx.moveTo(nx, ny); ctx.lineTo(nx + Math.cos(la) * r * 1.1, ny + Math.sin(la) * r * 1.1); ctx.stroke();
      }
      ctx.globalCompositeOperation = 'lighter';
      glow(bx, by, r * 0.22, '#8aff7b', 0.5);
      ctx.globalCompositeOperation = 'source-over';

    } else if (atk === 'punch') {
      // iki yumruk; vuruş anında biri ileri savrulur
      const out = punchT > 0 ? (0.18 - punchT) / 0.18 : 0;
      const pa = punchT > 0 ? swingA : la;
      for (const s2 of [-1, 1]) {
        const off = pa + s2 * 0.62;
        const d = r * (1.15 + (s2 === 1 ? out * 1.05 : out * 0.15));
        const fx = x + Math.cos(off) * d, fy = y + Math.sin(off) * d;
        ctx.fillStyle = '#ff8a5a';
        ctx.beginPath(); ctx.arc(fx, fy, r * 0.36, 0, TAU); ctx.fill();
        ctx.strokeStyle = '#7a2a10'; ctx.lineWidth = r * 0.11;
        ctx.beginPath(); ctx.arc(fx, fy, r * 0.36, 0, TAU); ctx.stroke();
        // parmak boğumları — düz daire "baloncuk" gibi duruyordu, yumruk okunsun
        ctx.strokeStyle = '#c9542a'; ctx.lineWidth = r * 0.07;
        ctx.beginPath();
        for (let k = -1; k <= 1; k++) {
          const ka = off + k * 0.42;
          ctx.moveTo(fx + Math.cos(ka) * r * 0.10, fy + Math.sin(ka) * r * 0.10);
          ctx.lineTo(fx + Math.cos(ka) * r * 0.31, fy + Math.sin(ka) * r * 0.31);
        }
        ctx.stroke();
        if (s2 === 1 && out > 0.1) {                               // vuruş parıltısı
          ctx.globalCompositeOperation = 'lighter';
          glow(fx, fy, r * 0.5, '#ffcf8a', (1 - out) * 0.9);
          ctx.globalCompositeOperation = 'source-over';
        }
      }
    } else if (atk === 'orb') {
      // doktor: nabız atan şifa auası + artı
      const pl = 0.5 + Math.sin(t * 3) * 0.5;
      // ÇİZGİLİ HALKA KALDIRILDI: karakterin etrafındaki kesik çember "seçili birim"
      // çemberi gibi duruyordu (oyuncu şikâyeti). Yerine kenarı olmayan yumuşak bir
      // parlama + yukarı süzülen şifa kıvılcımları.
      ctx.globalCompositeOperation = 'lighter';
      glow(x, y + r * 0.2, r * (0.55 + pl * 0.08), '#7bffce', 0.13 + pl * 0.06);
      for (let k = 0; k < 3; k++) {
        const sa = t * 1.1 + k * TAU / 3, sr = r * (0.9 + ((t * 0.5 + k * 0.33) % 1) * 0.9);
        const sy = y + Math.sin(sa) * sr * 0.35 - ((t * 0.5 + k * 0.33) % 1) * r * 0.9;
        glow(x + Math.cos(sa) * sr, sy, r * 0.10, '#7bffce', 0.45 * (1 - ((t * 0.5 + k * 0.33) % 1)));
      }
      ctx.globalCompositeOperation = 'source-over';
      const ox = x + Math.cos(la) * r * 1.35, oy = y + Math.sin(la) * r * 1.35;
      ctx.globalCompositeOperation = 'lighter';
      glow(ox, oy, r * 0.22, '#7bffce', 0.85);
      ctx.globalCompositeOperation = 'source-over';
      ctx.strokeStyle = '#eafff6'; ctx.lineWidth = r * 0.08; ctx.lineCap = 'butt';
      ctx.beginPath();
      ctx.moveTo(ox - r * 0.2, oy); ctx.lineTo(ox + r * 0.2, oy);
      ctx.moveTo(ox, oy - r * 0.2); ctx.lineTo(ox, oy + r * 0.2);
      ctx.stroke(); ctx.lineCap = 'round';
    }
  }
  // Öfkeli parlak gözler (düşmanlar için)
  function angryEyes(x, y, r, la, color) {
    const ex = Math.cos(la) * r * 0.1, ey = Math.sin(la) * r * 0.1;
    ctx.fillStyle = color;
    for (const s of [-1, 1]) {
      ctx.save();
      ctx.translate(x + s * r * 0.34 + ex, y - r * 0.12 + ey);
      ctx.rotate(s * 0.45);
      ctx.beginPath(); ctx.ellipse(0, 0, r * 0.17, r * 0.075, 0, 0, TAU); ctx.fill();
      ctx.restore();
    }
  }

  // düşman sprite'ı: assets/img/enemy_<tip>.png varsa onu kullan, yoksa aşağıdaki prosedürel çizim.
  // statik PNG'yi canlandırmak için: nefes/squash, hareket yönüne yaslanma+aynalama, hasar flaşı.
  // Düşman sprite'ı iki isimle de bulunur: 'enemy_chaser.png' ya da sade 'chaser.png'
  // heykel için 'gravestone.png' (mezar taşı) adı da kabul edilir
  const enemyFrame = (e, t) => curFrame('enemy_' + e.type, t) || curFrame(e.type, t) ||
    (e.type === 'statue' ? curFrame('gravestone', t) : null);
  function drawEnemySprite(e, t) {
    const fr = enemyFrame(e, t);
    const im = fr.im, P = fr.anim ? 0 : 1;
    // TABAN parıltısı — sprite'ın ARKASINDA kalmalı, üstünü yıkamamalı.
    // glow() dışa r*2.4'e kadar taşıyor; sprite yarı-genişliği e.r*1.7 olduğundan
    // yarıçapı 0.5'te tutuyoruz (2.4*0.5 = 1.2 e.r < 1.7 e.r) ve alfayı düşük bırakıyoruz.
    // TABAN PARILTISI artik toplu ciziliyor (bkz. drawEnemyAuras) — burada YOK.
    // BELİRME halkası: ekrana yeni girdi, henüz vurulamaz — oyuncu geldiğini görsün

    const asp = im.height / im.width, bw = e.r * 3.4, bh = bw * asp;
    const breathe = Math.sin(t * 3.6 + e.ph) * 0.06 * P;
    const sq = 1 + breathe, st = 1 - breathe;
    const lean = clamp(Math.cos(e.ang) * 0.14, -0.14, 0.14);
    const flip = Math.cos(e.ang) < -0.1;
    const flashing = (e.type === 'charger' && e.cst === 'charge') || (e.type === 'bomber' && Math.sin(t * 12) > 0.6);
    ctx.globalCompositeOperation = 'source-over';
    ctx.save();
    // hayaletler süzülür: yukarı-aşağı salınım + hafif saydamlık (vurulunca daha da saydam)
    ctx.translate(e.x, e.y + (e.ghostly ? Math.sin(t * 1.7 + e.ph) * e.r * 0.18 : 0));
    // hayalet saydamlığı: sprite zaten hayalet gibi çizildi, fazla saydamlık onu siliyordu
    if (e.ghostly) ctx.globalAlpha = 0.88 + Math.sin(t * 2.3 + e.ph) * 0.06 - (e.fade || 0) * 0.25;
    if (!e.entered) ctx.globalAlpha = (ctx.globalAlpha === 1 ? 1 : ctx.globalAlpha) * 0.65;   // henüz içeri girmedi: soluk
    if (flip) ctx.scale(-1, 1);
    ctx.rotate(lean);
    ctx.scale(sq, st);
    const sp = spriteFor(im, bw);
    try { ctx.drawImage(sp, -bw / 2, -bh / 2, bw, bh); } catch (err) {}
    if (flashing) {                       // ctx.filter yerine 'lighter' bindirme (bkz. drawPlayerShape)
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.6;
      try { ctx.drawImage(sp, -bw / 2, -bh / 2, bw, bh); } catch (err) {}
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.restore();
    ctx.globalCompositeOperation = 'lighter';
  }
  // Tum dusman taban parıltıları: renk renk tek path, tek fill.
  // (Tek tek glow() cagrisi kare suresinin yarisini yiyordu — olcum yukarida.)
  const auraBuf = new Map();
  function drawEnemyAuras() {
    for (const arr of auraBuf.values()) arr.length = 0;
    for (const e of enemies) {
      if (e.boss || !enemyFrame(e, menuT)) continue;
      const rr = e.r * 0.55;
      if (e.x + rr < 0 || e.x - rr > W || e.y + rr < 0 || e.y - rr > H) continue;
      let arr = auraBuf.get(e.color);
      if (!arr) auraBuf.set(e.color, arr = []);
      arr.push(e);
    }
    const prev = ctx.globalCompositeOperation;
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.17;
    for (const [color, list] of auraBuf) {
      if (!list.length) continue;
      ctx.fillStyle = color;
      ctx.beginPath();
      for (const e of list) {
        const rr = e.r * 0.55, cy = e.y + e.r * 0.42;
        ctx.moveTo(e.x + rr, cy);
        ctx.arc(e.x, cy, rr, 0, TAU);
      }
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = prev;
  }
  function drawEnemy(e, t) {
    if (e.boss) { drawBoss(e, t); return; }
    if (enemyFrame(e, t)) { drawEnemySprite(e, t); }
    else {
    ctx.fillStyle = e.color;
    if (e.type === 'chaser') {                        // Gölge: boynuzlu titrek damla
      glow(e.x, e.y, e.r * 0.85, e.color, 0.3);
      ctx.globalAlpha = 0.92;
      blobPath(e.x, e.y, e.r, e.ph, t); ctx.fill();
      for (const s of [-1, 1]) {                      // boynuzlar
        ctx.beginPath();
        ctx.moveTo(e.x + s * e.r * 0.4, e.y - e.r * 0.7);
        ctx.lineTo(e.x + s * e.r * 0.85, e.y - e.r * 1.5);
        ctx.lineTo(e.x + s * e.r * 0.9, e.y - e.r * 0.45);
        ctx.closePath(); ctx.fill();
      }
      ctx.globalAlpha = 1;
      angryEyes(e.x, e.y, e.r, e.ang, '#eaf6ff');
    } else if (e.type === 'dart') {                   // İğne: tek gözlü ok balığı
      glow(e.x, e.y, e.r * 0.7, e.color, 0.25);
      const a = e.ang;
      ctx.beginPath();
      ctx.moveTo(e.x + Math.cos(a) * e.r * 2.2, e.y + Math.sin(a) * e.r * 2.2);
      ctx.lineTo(e.x + Math.cos(a + 2.4) * e.r, e.y + Math.sin(a + 2.4) * e.r);
      ctx.lineTo(e.x + Math.cos(a + Math.PI) * e.r * 0.5, e.y + Math.sin(a + Math.PI) * e.r * 0.5);
      ctx.lineTo(e.x + Math.cos(a - 2.4) * e.r, e.y + Math.sin(a - 2.4) * e.r);
      ctx.closePath(); ctx.fill();
      for (const s of [-1, 1]) {                      // yüzgeçler
        ctx.globalAlpha = 0.6;
        ctx.beginPath();
        ctx.moveTo(e.x + Math.cos(a + s * 2) * e.r * 0.9, e.y + Math.sin(a + s * 2) * e.r * 0.9);
        ctx.lineTo(e.x + Math.cos(a + s * 2.6) * e.r * 1.9, e.y + Math.sin(a + s * 2.6) * e.r * 1.9);
        ctx.lineTo(e.x + Math.cos(a + Math.PI) * e.r * 0.7, e.y + Math.sin(a + Math.PI) * e.r * 0.7);
        ctx.closePath(); ctx.fill();
        ctx.globalAlpha = 1;
      }
      glow(e.x + Math.cos(a) * e.r * 0.75, e.y + Math.sin(a) * e.r * 0.75, e.r * 0.3, '#ffffff', 0.95);
    } else if (e.type === 'brute') {                  // Golem: çatlaklı kaya, kaşlı
      glow(e.x, e.y, e.r * 0.9, e.color, 0.35);
      ctx.globalAlpha = 0.95;
      polyPath(e.x, e.y, e.r * 1.12, 6, e.rot); ctx.fill();
      ctx.globalAlpha = 1;
      ctx.strokeStyle = '#ffffff'; ctx.globalAlpha = 0.25; ctx.lineWidth = 1.5;   // çatlaklar
      ctx.beginPath();
      ctx.moveTo(e.x - e.r * 0.5, e.y + e.r * 0.5); ctx.lineTo(e.x - e.r * 0.15, e.y + e.r * 0.1); ctx.lineTo(e.x - e.r * 0.45, e.y - e.r * 0.25);
      ctx.moveTo(e.x + e.r * 0.55, e.y + e.r * 0.35); ctx.lineTo(e.x + e.r * 0.25, e.y);
      ctx.stroke(); ctx.globalAlpha = 1;
      ctx.strokeStyle = '#f3e8ff'; ctx.lineWidth = 2.5;                            // kalın kaş
      ctx.beginPath();
      ctx.moveTo(e.x - e.r * 0.55, e.y - e.r * 0.38); ctx.lineTo(e.x - e.r * 0.1, e.y - e.r * 0.22);
      ctx.moveTo(e.x + e.r * 0.55, e.y - e.r * 0.38); ctx.lineTo(e.x + e.r * 0.1, e.y - e.r * 0.22);
      ctx.stroke();
      angryEyes(e.x, e.y + e.r * 0.08, e.r, e.ang, '#ffe9a8');
    } else if (e.type === 'spitter') {                // Gözcü: kirpikli dev göz
      glow(e.x, e.y, e.r, e.color, 0.35);
      ctx.strokeStyle = e.color; ctx.lineWidth = 3.5;
      ctx.beginPath(); ctx.arc(e.x, e.y, e.r, 0, TAU); ctx.stroke();
      for (let i = 0; i < 8; i++) {                   // kirpikler
        const a2 = i * TAU / 8 + t * 0.5;
        ctx.globalAlpha = 0.6; ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(e.x + Math.cos(a2) * e.r * 1.05, e.y + Math.sin(a2) * e.r * 1.05);
        ctx.lineTo(e.x + Math.cos(a2) * e.r * 1.45, e.y + Math.sin(a2) * e.r * 1.45);
        ctx.stroke(); ctx.globalAlpha = 1;
      }
      const px = e.x + Math.cos(e.ang) * e.r * 0.35, py = e.y + Math.sin(e.ang) * e.r * 0.35;
      const tele = e.shot !== undefined && e.shot < 0.45;   // atış öncesi parlar
      glow(px, py, e.r * (tele ? 0.55 : 0.4), tele ? '#ffffff' : '#ffd0e4', tele ? 1 : 0.8);
    } else if (e.type === 'elite') {                  // Elit: taçlı kristal canavar
      glow(e.x, e.y, e.r * 1.3, e.color, 0.4);
      starPath(e.x, e.y, e.r * 1.25, 6, e.rot); ctx.fill();
      glow(e.x, e.y, e.r * 0.45, '#f3e8ff', 0.95);
      angryEyes(e.x, e.y - e.r * 0.05, e.r * 0.9, e.ang, '#2b1a3d');
      ctx.fillStyle = '#ffd700';                       // taç
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.moveTo(e.x + i * e.r * 0.4 - e.r * 0.14, e.y - e.r * 1.15);
        ctx.lineTo(e.x + i * e.r * 0.4, e.y - e.r * (i === 0 ? 1.65 : 1.5));
        ctx.lineTo(e.x + i * e.r * 0.4 + e.r * 0.14, e.y - e.r * 1.15);
        ctx.closePath(); ctx.fill();
      }
      for (let i = 0; i < 3; i++) {
        const a = t * 2 + i * TAU / 3;
        glow(e.x + Math.cos(a) * e.r * 1.8, e.y + Math.sin(a) * e.r * 1.8, 5, e.color, 0.8);
      }
    } else if (e.type === 'statue') {                 // Heykel: kadim dikilitaş
      glow(e.x, e.y, e.r * 0.8, e.color, 0.25);
      ctx.globalAlpha = 0.9;
      ctx.fillStyle = e.color;
      roundRect(e.x - e.r * 0.55, e.y - e.r * 1.3, e.r * 1.1, e.r * 2.4, 5); ctx.fill();
      roundRect(e.x - e.r * 0.8, e.y + e.r * 0.9, e.r * 1.6, e.r * 0.4, 3); ctx.fill();  // kaide
      ctx.globalAlpha = 1;
      ctx.strokeStyle = '#5a5142'; ctx.lineWidth = 1.5; ctx.globalAlpha = 0.6;           // yosun çatlağı
      ctx.beginPath();
      ctx.moveTo(e.x - e.r * 0.2, e.y - e.r * 0.9); ctx.lineTo(e.x + e.r * 0.1, e.y - e.r * 0.3); ctx.lineTo(e.x - e.r * 0.15, e.y + e.r * 0.3);
      ctx.stroke(); ctx.globalAlpha = 1;
      const gp = 0.5 + Math.sin(t * 2 + e.ph) * 0.3;                                      // rünik göz
      glow(e.x, e.y - e.r * 0.55, e.r * 0.22, '#7bffce', gp);
      glow(e.x, e.y + e.r * 0.1, e.r * 0.14, '#7bffce', gp * 0.7);
    } else if (e.type === 'splitter') {               // Bölünen: hücre, ortasında ayrılma çizgisi
      glow(e.x, e.y, e.r * 0.85, e.color, 0.3);
      ctx.globalAlpha = 0.9;
      blobPath(e.x, e.y, e.r, e.ph, t); ctx.fill();
      ctx.globalAlpha = 1;
      ctx.strokeStyle = '#0a1a12'; ctx.lineWidth = 2; ctx.globalAlpha = 0.5;             // bölünme çizgisi
      ctx.beginPath(); ctx.moveTo(e.x, e.y - e.r * 0.8); ctx.lineTo(e.x, e.y + e.r * 0.8); ctx.stroke();
      ctx.globalAlpha = 1;
      for (const s of [-1, 1]) glow(e.x + s * e.r * 0.35, e.y - e.r * 0.1, e.r * 0.13, '#dfffee', 0.9);   // iki göz çekirdeği
    } else if (e.type === 'swarm') {                  // Sürü böceği: minik titrek nokta + antenler
      glow(e.x, e.y, e.r * 0.9, e.color, 0.35);
      blobPath(e.x, e.y, e.r, e.ph, t); ctx.fill();
      ctx.strokeStyle = e.color; ctx.lineWidth = 1.2; ctx.globalAlpha = 0.7;
      for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(e.x + s * e.r * 0.3, e.y - e.r * 0.5); ctx.lineTo(e.x + s * e.r * 0.7, e.y - e.r * 1.1); ctx.stroke(); }
      ctx.globalAlpha = 1;
    } else if (e.type === 'bomber') {                 // Bombacı: yanan fitilli bomba, kırmızı nabız
      const pulse = 0.5 + Math.sin(t * 10) * 0.5;
      glow(e.x, e.y, e.r * (1 + pulse * 0.3), '#ff3a2a', 0.3 + pulse * 0.3);
      ctx.fillStyle = e.color; ctx.beginPath(); ctx.arc(e.x, e.y, e.r, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#2a1408'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(e.x, e.y - e.r * 0.9, e.r * 0.4, Math.PI, TAU); ctx.stroke();  // fitil
      glow(e.x + e.r * 0.4, e.y - e.r * 1.2, 3, '#fff3a0', 0.9);
      angryEyes(e.x, e.y, e.r, e.ang, '#2a1408');
    } else if (e.type === 'healer') {                 // Şifacı: yeşil haç + iyileştirme halkası
      glow(e.x, e.y, e.r, e.color, 0.4);
      ctx.strokeStyle = e.color; ctx.lineWidth = 3; ctx.globalAlpha = 0.4 + Math.sin(t * 3) * 0.2;
      ctx.beginPath(); ctx.arc(e.x, e.y, e.r * 1.6, 0, TAU); ctx.stroke(); ctx.globalAlpha = 1;
      ctx.fillStyle = e.color; ctx.beginPath(); ctx.arc(e.x, e.y, e.r, 0, TAU); ctx.fill();
      ctx.fillStyle = '#0a1a14'; ctx.fillRect(e.x - e.r * 0.55, e.y - e.r * 0.18, e.r * 1.1, e.r * 0.36); ctx.fillRect(e.x - e.r * 0.18, e.y - e.r * 0.55, e.r * 0.36, e.r * 1.1);  // haç
    } else if (e.type === 'juggernaut') {             // Ezici: dev zırhlı kaya, boynuzlar
      glow(e.x, e.y, e.r * 1.1, e.color, 0.35);
      polyPath(e.x, e.y, e.r * 1.15, 8, e.rot * 0.3); ctx.fillStyle = e.color; ctx.fill();
      ctx.strokeStyle = '#2a0a08'; ctx.lineWidth = 3; ctx.globalAlpha = 0.5; polyPath(e.x, e.y, e.r * 0.75, 8, -e.rot * 0.2); ctx.stroke(); ctx.globalAlpha = 1;
      for (const s of [-1, 1]) { ctx.fillStyle = '#fff3d6'; ctx.beginPath(); ctx.moveTo(e.x + s * e.r * 0.5, e.y - e.r * 0.7); ctx.lineTo(e.x + s * e.r * 1.1, e.y - e.r * 1.3); ctx.lineTo(e.x + s * e.r * 0.95, e.y - e.r * 0.5); ctx.closePath(); ctx.fill(); }
      angryEyes(e.x, e.y + e.r * 0.1, e.r, e.ang, '#ffd27a');
    } else if (e.type === 'charger') {                // Hücumcu: ok başı; hücum anında parlar
      const charging = e.cst === 'charge';
      glow(e.x, e.y, e.r * (charging ? 1.4 : 0.9), charging ? '#fff3a0' : e.color, charging ? 0.6 : 0.3);
      const a = e.ang;
      ctx.fillStyle = charging ? '#fff3a0' : e.color;
      ctx.beginPath();
      ctx.moveTo(e.x + Math.cos(a) * e.r * 1.8, e.y + Math.sin(a) * e.r * 1.8);
      ctx.lineTo(e.x + Math.cos(a + 2.5) * e.r, e.y + Math.sin(a + 2.5) * e.r);
      ctx.lineTo(e.x + Math.cos(a - 2.5) * e.r, e.y + Math.sin(a - 2.5) * e.r);
      ctx.closePath(); ctx.fill();
      if (e.cst === 'aim') {                           // nişan çizgisi (telegraph)
        ctx.strokeStyle = e.color; ctx.globalAlpha = 0.35; ctx.lineWidth = 2; ctx.setLineDash([6, 6]);
        ctx.beginPath(); ctx.moveTo(e.x, e.y); ctx.lineTo(e.x + Math.cos(a) * 90, e.y + Math.sin(a) * 90); ctx.stroke();
        ctx.setLineDash([]); ctx.globalAlpha = 1;
      }
      angryEyes(e.x, e.y, e.r, e.ang, '#2a1a08');
    } else if (e.type === 'summoner') {               // Çağırıcı: mor büyücü + dönen halka
      glow(e.x, e.y, e.r, e.color, 0.4);
      ctx.fillStyle = e.color; blobPath(e.x, e.y, e.r, e.ph, t); ctx.fill();
      ctx.strokeStyle = '#ead6ff'; ctx.lineWidth = 2; ctx.globalAlpha = 0.5 + Math.sin(t * 3) * 0.3;
      ctx.beginPath(); ctx.arc(e.x, e.y, e.r * 1.5, t, t + TAU * 0.7); ctx.stroke(); ctx.globalAlpha = 1;
      for (let i = 0; i < 3; i++) { const a = t * 2 + i * TAU / 3; glow(e.x + Math.cos(a) * e.r * 1.5, e.y + Math.sin(a) * e.r * 1.5, 3, '#c98aff', 0.9); }
      angryEyes(e.x, e.y, e.r, e.ang, '#3a1a5d');
    } else if (e.type === 'treasure') {               // Hazine goblini: altın çuval + parıltı
      const s = 1 + Math.sin(t * 6) * 0.08;
      glow(e.x, e.y, e.r * 1.2 * s, '#ffd700', 0.4);
      ctx.fillStyle = '#c9962e'; ctx.beginPath(); ctx.arc(e.x, e.y + e.r * 0.2, e.r, 0, TAU); ctx.fill();   // çuval
      ctx.fillStyle = '#8a6a1e'; ctx.fillRect(e.x - e.r * 0.5, e.y - e.r * 0.9, e.r, e.r * 0.35);            // ağız bağı
      for (let k = 0; k < 3; k++) { const a = t * 3 + k * 2.1; glow(e.x + Math.cos(a) * e.r * 0.5, e.y - e.r * 0.3 + Math.sin(a) * e.r * 0.3, 2.5, '#fff3a0', 0.9); }
      // kaçış süresi halkası
      ctx.strokeStyle = '#ffd700'; ctx.globalAlpha = 0.7; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(e.x, e.y, e.r + 6, -Math.PI / 2, -Math.PI / 2 + TAU * clamp(e.ttl / 12, 0, 1)); ctx.stroke(); ctx.globalAlpha = 1;
    } else if (e.ghostly) {                           // HAYALET / KARA HAYALET (PNG gelene kadar vektör)
      const bob = Math.sin(t * 1.7 + e.ph) * e.r * 0.18, cy = e.y + bob;
      const al = 0.62 + Math.sin(t * 2.3 + e.ph) * 0.1 - (e.fade || 0) * 0.3;
      glow(e.x, cy + e.r * 0.3, e.r * 0.42, e.color, 0.16);   // taban parıltısı — "balon" gibi durmasın
      ctx.globalAlpha = al;
      ctx.fillStyle = e.color;
      // çan gövde + dalgalı etek
      ctx.beginPath();
      ctx.moveTo(e.x - e.r, cy + e.r * 0.55);
      ctx.quadraticCurveTo(e.x - e.r, cy - e.r * 1.15, e.x, cy - e.r * 1.15);
      ctx.quadraticCurveTo(e.x + e.r, cy - e.r * 1.15, e.x + e.r, cy + e.r * 0.55);
      for (let k = 0; k < 4; k++) {                   // dalgalanan alt kenar
        const x0 = e.x + e.r - (k * 2 + 1) * e.r / 4, x1 = e.x + e.r - (k * 2 + 2) * e.r / 4;
        ctx.quadraticCurveTo(x0, cy + e.r * (0.95 + Math.sin(t * 4 + k + e.ph) * 0.18), x1, cy + e.r * 0.55);
      }
      ctx.closePath(); ctx.fill();
      ctx.globalAlpha = 1;
      // boş, parlayan gözler — kara hayalette daha keskin
      const eyeC = e.type === 'reaper' ? '#fff0f3' : '#eaf8ff';
      glow(e.x - e.r * 0.34, cy - e.r * 0.35, e.r * 0.14, eyeC, 0.95);
      glow(e.x + e.r * 0.34, cy - e.r * 0.35, e.r * 0.14, eyeC, 0.95);
      if (e.type === 'reaper') {                      // şeytani boynuzlar
        ctx.strokeStyle = e.color; ctx.lineWidth = e.r * 0.16; ctx.globalAlpha = 0.9;
        for (const s of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(e.x + s * e.r * 0.6, cy - e.r * 0.85);
          ctx.quadraticCurveTo(e.x + s * e.r * 1.15, cy - e.r * 1.5, e.x + s * e.r * 0.72, cy - e.r * 1.75);
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
      }
    }
    }
    // ELİT işareti (özellik 6). Kesik çember KALDIRILDI — "seçili birim" halkası gibi
    // duruyordu. Yerine renkli bir hâle + başının üstünde üç sivri taç: elit olduğu
    // hâlâ bir bakışta okunuyor ama karakterin etrafı çizilmiş gibi durmuyor.
    if (e.mod) {
      const ep = 0.5 + Math.sin(t * 4) * 0.5;
      ctx.globalCompositeOperation = 'lighter';
      glow(e.x, e.y, e.r * 0.55, e.modColor, 0.22 + ep * 0.14);
      ctx.globalCompositeOperation = 'source-over';
      // Ince, uzun uclu bir TAC (kalin ucgenler kucuk agac gibi duruyordu)
      const by2 = e.y - e.r * 0.98 - ep * 1.5, bw3 = e.r * 0.86;
      ctx.fillStyle = e.modColor; ctx.globalAlpha = 0.9;
      ctx.beginPath();
      ctx.moveTo(e.x - bw3 / 2, by2);
      for (let k = -1; k <= 1; k++) {
        const cx2 = e.x + k * bw3 * 0.36, h3 = e.r * (k === 0 ? 0.46 : 0.32);
        ctx.lineTo(cx2 - bw3 * 0.11, by2); ctx.lineTo(cx2, by2 - h3); ctx.lineTo(cx2 + bw3 * 0.11, by2);
      }
      ctx.lineTo(e.x + bw3 / 2, by2);
      ctx.lineTo(e.x + bw3 / 2, by2 + e.r * 0.09); ctx.lineTo(e.x - bw3 / 2, by2 + e.r * 0.09);
      ctx.closePath(); ctx.fill();
      ctx.globalAlpha = 1;
    }
    if (e.frz > 0) glow(e.x, e.y, e.r, '#9fd0ff', 0.5);
  }
  function drawBoss(e, t) {
    const flash = e.mode === 'tele' && Math.floor(t * 12) % 2 === 0;
    const col = flash ? '#ff5a4a' : e.color;
    const al = e.alpha === undefined ? 1 : e.alpha;
    // boss sprite'ı iki isimle de bulunur: 'boss_golem.png' ya da sade 'golem.png'
    const bsp = (BOSSES[e.tier] || {}).sprite || '';
    const bfr = curFrame(bsp, t) || curFrame(bsp.replace(/^boss_/, ''), t);
    // Aura: sprite VARSA küçük ve zayıf (yoksa 288px'lik kahverengi disk sprite'ı eziyordu),
    // yoksa vektör boss'un kendi parıltısı olarak büyük kalır.
    if (bfr) glow(e.x, e.y + e.r * 0.35, e.r * 0.55, col, 0.13 * al);
    else glow(e.x, e.y, e.r * 1.5, col, 0.3 * al);
    if (bfr) {
      const bossImg = bfr.im, P = bfr.anim ? 0 : 1;
      // menacing "canlı" boss: yavaş nefes, hafif sallanma, hasar/tele flaşı, TABAN glow.
      // (sprite yarı-genişliği 1.65*e.r; glow dışa r*2.4 taştığı için 0.5 ile sınırlı
      //  tutuluyor — yoksa hare sprite'ın üstünü yıkıyor)
      glow(e.x, e.y + e.r * 0.3, e.r * 0.5, col, 0.2 * al);
      // boss'lar EZİCİ görünsün: sprite çarpışma yarıçapından belirgin biçimde büyük
      const asp = bossImg.height / bossImg.width, bw = e.r * 4.4, bh = bw * asp;
      const breathe = Math.sin(t * 2.2 + e.ph) * 0.05 * P;
      const sway = Math.sin(t * 1.6) * 0.05 * P;
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = al;
      ctx.save();
      ctx.translate(e.x, e.y + Math.sin(t * 2 + e.ph) * e.r * 0.04);
      ctx.rotate(sway);
      ctx.scale(1 + breathe, 1 - breathe);
      try { ctx.drawImage(bossImg, -bw / 2, -bh / 2, bw, bh); } catch (err) {}
      if (flash) {                        // ctx.filter yerine 'lighter' bindirme (bkz. drawPlayerShape)
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = al * 0.7;
        try { ctx.drawImage(bossImg, -bw / 2, -bh / 2, bw, bh); } catch (err) {}
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = al;
      }
      ctx.restore();
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'lighter';
      if (e.frz > 0) glow(e.x, e.y, e.r, '#9fd0ff', 0.5);
      return;
    }
    if (e.tier === 0) {                               // Kül Golemi: dev çatlak kaya
      ctx.globalAlpha = al;
      ctx.fillStyle = col;
      polyPath(e.x, e.y, e.r * 1.2, 6, e.rot * 0.4); ctx.fill();
      ctx.strokeStyle = '#ffcf8a'; ctx.lineWidth = 2; ctx.globalAlpha = 0.7 * al;   // magma çatlakları
      ctx.beginPath();
      ctx.moveTo(e.x - e.r * 0.6, e.y + e.r * 0.5); ctx.lineTo(e.x - e.r * 0.1, e.y); ctx.lineTo(e.x - e.r * 0.5, e.y - e.r * 0.5);
      ctx.moveTo(e.x + e.r * 0.65, e.y + e.r * 0.3); ctx.lineTo(e.x + e.r * 0.2, e.y - e.r * 0.15);
      ctx.stroke(); ctx.globalAlpha = al;
      ctx.strokeStyle = '#fff3d6'; ctx.lineWidth = 4;                                // dev kaşlar
      ctx.beginPath();
      ctx.moveTo(e.x - e.r * 0.6, e.y - e.r * 0.42); ctx.lineTo(e.x - e.r * 0.12, e.y - e.r * 0.25);
      ctx.moveTo(e.x + e.r * 0.6, e.y - e.r * 0.42); ctx.lineTo(e.x + e.r * 0.12, e.y - e.r * 0.25);
      ctx.stroke();
      angryEyes(e.x, e.y, e.r, e.ang, '#ffe9a8');
      for (let i = 0; i < 2; i++) {                    // yörüngedeki kaya yumrukları
        const a = t * 1.6 + i * Math.PI;
        ctx.fillStyle = col;
        polyPath(e.x + Math.cos(a) * e.r * 1.7, e.y + Math.sin(a) * e.r * 1.7, e.r * 0.35, 5, t); ctx.fill();
      }
      ctx.globalAlpha = 1;
    } else if (e.tier === 1) {                        // Gözcü Kralı: taçlı dev göz
      ctx.globalAlpha = al;
      ctx.strokeStyle = col; ctx.lineWidth = 6;
      ctx.beginPath(); ctx.arc(e.x, e.y, e.r, 0, TAU); ctx.stroke();
      for (let i = 0; i < 12; i++) {                   // kirpik tacı
        const a2 = i * TAU / 12 + t * 0.3;
        ctx.lineWidth = 3; ctx.globalAlpha = 0.6 * al;
        ctx.beginPath();
        ctx.moveTo(e.x + Math.cos(a2) * e.r * 1.05, e.y + Math.sin(a2) * e.r * 1.05);
        ctx.lineTo(e.x + Math.cos(a2) * e.r * 1.45, e.y + Math.sin(a2) * e.r * 1.45);
        ctx.stroke(); ctx.globalAlpha = al;
      }
      const busy = e.volley > 0;
      const px = e.x + Math.cos(e.ang) * e.r * 0.4, py = e.y + Math.sin(e.ang) * e.r * 0.4;
      glow(px, py, e.r * (busy ? 0.5 : 0.38), busy ? '#ffffff' : '#ffd0e4', al);
      glow(px, py, e.r * 0.16, '#2b0a1a', al);
      ctx.fillStyle = '#ffd700';                       // altın taç
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.moveTo(e.x + i * e.r * 0.4 - e.r * 0.13, e.y - e.r * 1.25);
        ctx.lineTo(e.x + i * e.r * 0.4, e.y - e.r * (i === 0 ? 1.7 : 1.55));
        ctx.lineTo(e.x + i * e.r * 0.4 + e.r * 0.13, e.y - e.r * 1.25);
        ctx.closePath(); ctx.fill();
      }
      ctx.globalAlpha = 1;
    } else if (e.tier === 2) {                        // Gölge Yutan: sırıtan karanlık alev
      ctx.globalAlpha = al;
      ctx.fillStyle = col;
      flamePath(e.x, e.y, e.r * 1.25, t * 1.3); ctx.fill();
      ctx.strokeStyle = '#f3e8ff'; ctx.lineWidth = 2.5;                              // sırıtış
      ctx.beginPath();
      for (let i = 0; i <= 6; i++) {
        const zx = e.x - e.r * 0.55 + i * e.r * 0.183;
        const zy = e.y + e.r * 0.35 + (i % 2 === 0 ? 0 : e.r * 0.18);
        i === 0 ? ctx.moveTo(zx, zy) : ctx.lineTo(zx, zy);
      }
      ctx.stroke();
      for (const s of [-1, 1]) {                       // hilal gözler
        ctx.strokeStyle = '#f3e8ff'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(e.x + s * e.r * 0.35, e.y - e.r * 0.15, e.r * 0.2, Math.PI * 0.15, Math.PI * 0.85); ctx.stroke();
      }
      ctx.globalAlpha = 1;
    } else if (e.tier === 3) {                        // Kristal Kraliçe: dönen buz kristali + taç
      ctx.globalAlpha = al; ctx.fillStyle = col;
      polyPath(e.x, e.y, e.r * 1.2, 6, t * 0.6); ctx.fill();
      ctx.strokeStyle = '#eaffff'; ctx.lineWidth = 2; ctx.globalAlpha = 0.5 * al;
      polyPath(e.x, e.y, e.r * 0.7, 6, -t * 0.5); ctx.stroke();
      polyPath(e.x, e.y, e.r * 0.35, 6, t * 0.8); ctx.stroke(); ctx.globalAlpha = al;
      ctx.fillStyle = '#ffd700';
      for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.moveTo(e.x + i * e.r * 0.4 - e.r * 0.12, e.y - e.r * 1.2); ctx.lineTo(e.x + i * e.r * 0.4, e.y - e.r * (i === 0 ? 1.6 : 1.45)); ctx.lineTo(e.x + i * e.r * 0.4 + e.r * 0.12, e.y - e.r * 1.2); ctx.closePath(); ctx.fill(); }
      angryEyes(e.x, e.y, e.r, e.ang, '#2b1a3d');
      ctx.globalAlpha = 1;
    } else {                                          // Kaos Yıldızı: dönen çok köşeli altın yıldız
      ctx.globalAlpha = al;
      glow(e.x, e.y, e.r * 1.6, col, 0.4);
      ctx.fillStyle = col; starPath(e.x, e.y, e.r * 1.3, 8, t * 1.2); ctx.fill();
      ctx.fillStyle = '#fff3d6'; starPath(e.x, e.y, e.r * 0.7, 8, -t * 1.5); ctx.fill();
      glow(e.x, e.y, e.r * 0.4, '#ffffff', 0.9);
      for (let i = 0; i < 6; i++) { const a = t * 2 + i * TAU / 6; glow(e.x + Math.cos(a) * e.r * 1.7, e.y + Math.sin(a) * e.r * 1.7, 5, col, 0.8); }
      ctx.globalAlpha = 1;
    }
    if (e.frz > 0) glow(e.x, e.y, e.r, '#9fd0ff', 0.5);
  }

  function fmtTime(t) {
    const m = Math.floor(t / 60), s = Math.floor(t % 60);
    return m + ':' + String(s).padStart(2, '0');
  }
  // Oynanan sure. Kisaltmalar TURKCE gomuluydu ('2sa 15dk'); Ingilizce oynayan da
  // onu goruyordu. Birim etiketleri artik dil tablosundan geliyor.
  // Sayı ile birim arasına boşluk: Çince ve Japoncada boşluk KONMAZ (0分),
  // diğer dillerin hepsinde konur. Eskiden hiç konmuyordu ve "0min" / "0dk" /
  // "0мин" gibi yapışık okunuyordu.
  const birimBosluk = () => (meta.lang === 'zh' || meta.lang === 'ja' ? '' : ' ');
  function fmtPlay(sec) {
    const h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), b = birimBosluk();
    return h > 0 ? h + b + tr('h') + ' ' + m + b + tr('min') : m + b + tr('min');
  }
  // Tarih. Bir yerde 'tr-TR' sabitti, digerinde sistem varsayilaniydi; ikisi de
  // oyuncunun sectigi dile bagli degildi. DİLLERİN HEPSİ burada olmak zorunda:
  // eksik kalan dil sistem yereline düşüyor, yani Japonca oynayan biri Türkçe
  // Windows'ta Türkçe tarih görüyordu.
  const DATE_LOCALE = { en: 'en-GB', tr: 'tr-TR', es: 'es-ES', de: 'de-DE',
                        zh: 'zh-CN', ru: 'ru-RU', pt: 'pt-BR', fr: 'fr-FR', ja: 'ja-JP', ko: 'ko-KR' };
  function fmtDate(ts) {
    try { return new Date(ts).toLocaleDateString(DATE_LOCALE[meta.lang || 'en'] || undefined); }
    catch (e) { return new Date(ts).toLocaleDateString(); }
  }
  // Tek noktadan yerellestirme: her fillText/strokeText cagrisi tr()'den gecer.
  // Boylece 500'e yakin cagri yerini elle degistirmeye gerek kalmiyor ve yeni
  // eklenen metinler otomatik olarak cevrilebilir hale geliyor.
  (function localiseCanvasText() {
    if (!ctx || ctx.__trWrapped) return;
    const rawFill = ctx.fillText.bind(ctx), rawStroke = ctx.strokeText.bind(ctx);
    ctx.fillText = function (t, x, y, mw) { return mw === undefined ? rawFill(tr(t), x, y) : rawFill(tr(t), x, y, mw); };
    ctx.strokeText = function (t, x, y, mw) { return mw === undefined ? rawStroke(tr(t), x, y) : rawStroke(tr(t), x, y, mw); };
    // OYUNCU ADI CEVRILMEZ. Sarmalayici HER metni tr()'den geciriyor; oyuncunun
    // kendi yazdigi ad da buna dahildi. tr() kisa metinlerde kelime-parcasi
    // ikamesi yapiyor, yani 'Gold Hunter' adli bir arkadas Turkce'de
    // 'Altın Hunter' olarak goruluyordu. Kullanici verisi (isim, arkadas kodu)
    // bu yoldan cizilmeli.
    ctx.hamMetin = function (t, x, y) { return rawFill(String(t), x, y); };
    ctx.__trWrapped = true;
  })();
  // Kullanici verisi icin: cizim ve OLCUM ayni ham metni kullanir.
  const hamYaz = (t, x, y) => ctx.hamMetin(t, x, y);
  const hamOlc = (t) => ctx.measureText(String(t)).width;
  // KULLANICI ADI SUTUNA SIGDIRILIR.
  // Siralama satirlarinda ad sabit bir sutuna ciziliyordu ve hicbir genislik
  // siniri yoktu. OLCULDU: 16 harflik bir JAPONCA ad (CJK harfleri iki kat
  // genis) yerel siralamada skor sutununun 35.9 px ICINE giriyordu — dort
  // cozunurlukte de, 10 satirin 10'unda. Sunucu ada 32 karaktere kadar izin
  // verdigi icin kuresel/arkadas listelerinde de ayni baski var.
  // OLCUM de HAM olmali (bkz. hamYaz): tr()'den gecen bir olcum BASKA metni
  // olcer ve sinir yanlis hesaplanir.
  const hamSigdir = (t, x, y, maxW) => {
    const s = String(t);
    if (!(maxW > 0) || hamOlc(s) <= maxW) { hamYaz(s, x, y); return hamOlc(s); }
    const nokta = "…";
    const harf = Array.from(s);                 // vekil ciftleri bolunmesin
    while (harf.length > 1 && hamOlc(harf.join("") + nokta) > maxW) harf.pop();
    const son = harf.join("") + nokta;
    hamYaz(son, x, y);
    return hamOlc(son);                         // yan yana dizim icin gercek genislik
  };

  // METIN KAYDIRMA — CJK dahil, BOSLUKLARI KORUYARAK.
  //
  // Iki tuzak vardi:
  //  1) CJK'de kelime arasi bosluk yoktur; sadece ' ' ile bolen bir kaydirici
  //     Japonca/Cince paragrafi tek parca birakip ekrandan tasiriyordu.
  //  2) Metni bolup yeniden birlestirmek ORIJINAL BOSLUKLARI bozuyor
  //     ("WASD move  ·  auto fire" -> "WASD move· auto fire").
  //
  // Bu yuzden metin hic degistirilmiyor: sadece KIRILMA NOKTALARI isaretlenip
  // orijinal alt dizeler oldugu gibi yaziliyor.
  const CJK = /[\u3000-\u303f\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\uff00-\uffef]/;
  // [{ s: 'alt dize', bosluk: true/false }] — bosluk parcalari satir sonunda atilir.
  function wrapParcala(t) {
    const out = [];
    let i = 0;
    while (i < t.length) {
      const ch = t[i];
      if (ch === ' ') {
        let j = i; while (j < t.length && t[j] === ' ') j++;
        out.push({ s: t.slice(i, j), bosluk: true });
        i = j;
      } else if (CJK.test(ch)) {
        out.push({ s: ch, bosluk: false });
        i++;
      } else {
        let j = i; while (j < t.length && t[j] !== ' ' && !CJK.test(t[j])) j++;
        out.push({ s: t.slice(i, j), bosluk: false });
        i = j;
      }
    }
    return out;
  }
  // ---- SATIR KIRILIMI ONBELLEGI -------------------------------------------
  // OLCULDU (headless, kare basina ctx.measureText cagrisi):
  //   Rehber 2.373 cagri / 95.000 karakter · Basarimlar 932 · Kalici Gucler 354
  // Bu isin tamami her karede yeniden yapiliyordu ve sonuc hep AYNI: metin,
  // genislik ve font degismiyor. Ustelik wrapFit puntoyu kucultmek icin
  // wrapSatir'i defalarca cagiriyor, sonra wrapText ayni hesabi bir kez daha
  // yapiyordu. Kirilim artik (dil + font + genislik + metin) anahtariyla
  // saklaniyor; ilk kareden sonra measureText neredeyse hic cagrilmiyor.
  const wrapOnbellek = new Map();
  function wrapDizeler(text, maxW) {
    // Dil anahtarin ICINDE: tr() ciktisi dile gore degisiyor.
    const anahtar = (meta.lang || 'en') + '|' + ctx.font + '|' + Math.round(maxW) + '|' + text;
    const v = wrapOnbellek.get(anahtar);
    if (v) return v;
    const p = wrapParcala(tr(text));
    const satirlar = [];
    let line = '', dongu = 0;
    for (const par of p) {
      const dene = line + par.s;
      if (line && ctx.measureText(dene).width > maxW) {
        satirlar.push(line); dongu++;
        line = par.bosluk ? '' : par.s;      // satir basindaki bosluk atilir
      } else line = dene;
      // Tek bir parca bile sigmiyorsa (uzun URL, bilesik kelime) zorla kir.
      while (ctx.measureText(line).width > maxW && line.length > 1) {
        let kes = line.length - 1;
        while (kes > 1 && ctx.measureText(line.slice(0, kes)).width > maxW) kes--;
        satirlar.push(line.slice(0, kes)); dongu++;
        line = line.slice(kes);
      }
    }
    // 'kuyruk' son (kirilmamis) satir: eskiden yy ARTIRILMADAN ciziliyordu,
    // wrapText'in donus degeri buna bagli — birebir korunuyor.
    const out = { satirlar: line ? satirlar.concat([line]) : satirlar, dongu, n: 1 + dongu };
    if (wrapOnbellek.size > 3000) wrapOnbellek.clear();
    wrapOnbellek.set(anahtar, out);
    return out;
  }
  // Satir sayisini CIZMEDEN hesapla (yerlesim karari icin).
  function wrapSatir(text, maxW) { return wrapDizeler(text, maxW).n; }
  function wrapText(text, x, y, maxW, lh) {
    const w = wrapDizeler(text, maxW);
    let yy = y;
    for (let i = 0; i < w.satirlar.length; i++) {
      ctx.fillText(w.satirlar[i], x, yy);
      if (i < w.dongu) yy += lh;
    }
    return y + w.dongu * lh;
  }
  // Blogu VERILEN YUKSEKLIGE sigdir: gerekirse puntoyu kademeli kucult.
  // Ceviriler Ingilizce'den %30-50 uzun olabiliyor (RU/FR/DE).
  // wrapFit metni verilen yukseklige sigdiramazsa artar (bkz. asagisi).
  let wrapTasma = 0;
  function wrapFit(text, x, y, maxW, maxH, punto, lhOran) {
    // FONT GERI VERILIR: asagidaki dongu metni sigdirmak icin ctx.font u
    // kucultuyor. Geri konmazsa BIR SONRAKI yazi -kendi fontunu ayarlamazsa-
    // o kucuk puntoyu miras aliyor. Bugun her cagri yeri kendi fontunu
    // ayariyor (olculdu: 4 cozunurluk x 10 dil x 12 ekranda tek cizim bile
    // degismiyor) ama bu tuzak acik birakilmaz. test/canvas.js bekcisi.
    const oncekiFont = ctx.font;
    const oran = lhOran || 1.42;
    const aile = (String(ctx.font).match(/\d+px (.+)$/) || [null, 'system-ui'])[1];
    const agirlik = (String(ctx.font).match(/^(\d00)\s/) || [null, '500'])[1];
    let p = punto;
    while (p > 9 && wrapSatir(text, maxW) * (p * oran) > maxH) {   // taban 9 px: Steam Deck okunabilirlik kurali
      p -= 1;
      ctx.font = agirlik + ' ' + p + 'px ' + aile;
    }
    // TASMA SAYACI. 9 px tabanina inildigi halde metin hala sigmiyorsa yazi
    // kutusunun disina TASAR ve bu bir tasarim hatasidir — ama sessizdir:
    // ekranda kimse fark etmeyene kadar oyle kalir. Sayac test/layout.js'te
    // her ekran, her dil ve her cozunurluk icin denetleniyor.
    if (wrapSatir(text, maxW) * (p * oran) > maxH) wrapTasma++;
    const sonuc = wrapText(text, x, y, maxW, Math.round(p * oran));
    ctx.font = oncekiFont;
    return sonuc;
  }

  // ---- yetenek ikonları (çizgi glifler)
  // Yetenek ikonu: assets/img/<id>.png varsa ONU kullanır (oyun içi HUD dahil),
  // yoksa aşağıdaki vektör çizimine düşer. drawSpriteIcon ileride tanımlandığı için
  // burada IMG'ye doğrudan bakıyoruz (fonksiyon hoisting'i yok, const ile tanımlı).
  function drawSkillIcon(id, x, y, s, color) {
    const sim = IMG[id];
    if (sim) {
      const asp = sim.height / sim.width, w = s * 2.2, h = w * asp;
      try { ctx.drawImage(sim, x - w / 2, y - h / 2, w, h); return; } catch (e) {}
    }
    ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = 2.2; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.beginPath();
    if (id === 'flash') {
      ctx.moveTo(x + s * 0.15, y - s * 0.5); ctx.lineTo(x - s * 0.25, y + s * 0.1); ctx.lineTo(x + s * 0.05, y + s * 0.1); ctx.lineTo(x - s * 0.15, y + s * 0.5);
      ctx.stroke();
    } else if (id === 'ghost') {
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.moveTo(x - s * 0.5, y + i * s * 0.3);
        ctx.quadraticCurveTo(x, y + i * s * 0.3 - s * 0.15, x + s * 0.5, y + i * s * 0.3);
        ctx.stroke();
      }
    } else if (id === 'barrier') {
      ctx.moveTo(x - s * 0.4, y - s * 0.35);
      ctx.lineTo(x, y - s * 0.5); ctx.lineTo(x + s * 0.4, y - s * 0.35);
      ctx.lineTo(x + s * 0.4, y + s * 0.1);
      ctx.quadraticCurveTo(x + s * 0.4, y + s * 0.45, x, y + s * 0.55);
      ctx.quadraticCurveTo(x - s * 0.4, y + s * 0.45, x - s * 0.4, y + s * 0.1);
      ctx.closePath(); ctx.stroke();
    } else if (id === 'stasis') {
      ctx.arc(x, y, s * 0.45, 0, TAU); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - s * 0.3); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + s * 0.22, y + s * 0.1); ctx.stroke();
    } else if (id === 'shock') {
      ctx.arc(x, y, s * 0.2, 0, TAU); ctx.stroke();
      ctx.beginPath(); ctx.arc(x, y, s * 0.45, 0.3, TAU - 0.6); ctx.stroke();
    } else if (id === 'vortex') {
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.arc(x, y, s * (0.18 + i * 0.15), i * 2.1, i * 2.1 + 3.6);
        ctx.stroke();
      }
    } else if (id === 'decoy') {                        // alev totem silueti
      ctx.moveTo(x, y - s * 0.5);
      ctx.quadraticCurveTo(x + s * 0.4, y, x + s * 0.2, y + s * 0.45);
      ctx.lineTo(x - s * 0.2, y + s * 0.45);
      ctx.quadraticCurveTo(x - s * 0.4, y, x, y - s * 0.5);
      ctx.closePath(); ctx.stroke();
      ctx.beginPath(); ctx.arc(x, y + s * 0.1, s * 0.12, 0, TAU); ctx.stroke();
    }
  }
  // Sprite varsa onu, yoksa renkli elmas çizer. r = yarıçap (görsel r*2 kutuya sığar).
  function drawSpriteIcon(name, x, y, r, fallbackColor) {
    const im = IMG[name];
    if (im) {
      // KUTUYA SIGDIR. Eskiden yalnizca GENISLIK r*2.2ye sabitleniyordu; dikey
      // PNGlerde yukseklik oranla buyuyup satirin disina tasiyordu (BUILD
      // ekraninda Piercing Gold ve Breath of Wind ikonlari buna takildi).
      const kutu = r * 2.2;
      const olcek = Math.min(kutu / im.width, kutu / im.height);
      const w = im.width * olcek, h = im.height * olcek;
      try { ctx.drawImage(spriteFor(im, w), x - w / 2, y - h / 2, w, h); return true; } catch (e) {}
    }
    if (fallbackColor) { polyPath(x, y, r, 4, menuT * 0.6); ctx.fillStyle = fallbackColor; ctx.fill(); }
    return false;
  }
  const drawItemIcon = (id, x, y, r) => drawSpriteIcon(id, x, y, r, ITEM_DEFS[id] ? ITEM_DEFS[id].color : '#ffb347');
  // dükkân ürünlerinin kendi görseli yok → anlamca en yakın mevcut ikonu kullan
  const SHOP_ICON = {
    heal: 'regen', maxhp: 'maxhp', dmg: 'damage', orbit: 'orbit', magnet: 'magnet',
    // 'armor' eksikti: magazadaki 'Kul Zirhi' ikonsuz, bos beyaz bir daire olarak
    // ciziliyordu. Kalkan glifi (Kor Muhafizi yetenegi) anlamca birebir oturuyor.
    speed: 'speed', xpb: 'wisdom', level: 'sdust', nuke: 'nova', crit: 'crit', armor: 'barrier'
  };
  // sınıf kartlarının kendi görseli yok → anlamca yakın mevcut ikonu kullan
  const ICON_ALIAS = {
    // 'Kul Zirhi' kartinin kendi PNG'si yok; kalkan glifi anlamca birebir.
    // (Eskiden ikon bulunamayip kartta sadece renkli bir parilti kaliyordu.)
    armor: 'barrier',
    c_ember_burn: 'fheart',   c_ember_split: 'multishot', c_ember_aura: 'nova',
    c_archer_range: 'pierce', c_archer_volley: 'multishot', c_archer_snipe: 'crit',
    c_sword_arc: 'bigshot',   c_sword_spin: 'orbit',      c_sword_bleed: 'blood',
    c_brawler_reach: 'bigshot', c_brawler_slam: 'shock',  c_brawler_armor: 'shell',
    c_doctor_heal: 'regen',   c_doctor_toxin: 'venom',    c_doctor_pulse: 'nova',
    evo_sun: 'orbit', evo_super: 'nova', evo_storm: 'multishot'
  };
  function drawPowerIcon(kind, x, y, s, color) {
    ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = 2; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.beginPath();
    if (kind === 'magnet') {
      ctx.arc(x, y - s * 0.1, s * 0.6, Math.PI * 0.15, Math.PI * 0.85, true); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x - s * 0.5, y + s * 0.35); ctx.lineTo(x - s * 0.5, y + s * 0.6); ctx.moveTo(x + s * 0.5, y + s * 0.35); ctx.lineTo(x + s * 0.5, y + s * 0.6); ctx.stroke();
    } else if (kind === 'freeze') {                     // kar tanesi
      for (let i = 0; i < 3; i++) { const a = i * Math.PI / 3; ctx.moveTo(x - Math.cos(a) * s * 0.7, y - Math.sin(a) * s * 0.7); ctx.lineTo(x + Math.cos(a) * s * 0.7, y + Math.sin(a) * s * 0.7); } ctx.stroke();
    } else if (kind === 'haste') {                      // çift ok >>
      ctx.moveTo(x - s * 0.5, y - s * 0.4); ctx.lineTo(x, y); ctx.lineTo(x - s * 0.5, y + s * 0.4);
      ctx.moveTo(x, y - s * 0.4); ctx.lineTo(x + s * 0.5, y); ctx.lineTo(x, y + s * 0.4); ctx.stroke();
    } else if (kind === 'invuln') {                     // kalkan
      ctx.moveTo(x, y - s * 0.6); ctx.lineTo(x + s * 0.55, y - s * 0.3); ctx.lineTo(x + s * 0.4, y + s * 0.5); ctx.lineTo(x, y + s * 0.65); ctx.lineTo(x - s * 0.4, y + s * 0.5); ctx.lineTo(x - s * 0.55, y - s * 0.3); ctx.closePath(); ctx.stroke();
    } else if (kind === 'rage') {                       // alev
      ctx.moveTo(x, y - s * 0.7); ctx.quadraticCurveTo(x + s * 0.6, y, x + s * 0.25, y + s * 0.55); ctx.lineTo(x - s * 0.25, y + s * 0.55); ctx.quadraticCurveTo(x - s * 0.6, y, x, y - s * 0.7); ctx.closePath(); ctx.stroke();
    } else if (kind === 'gold') {                       // $ para
      ctx.font = Math.round(s * 1.6) + 'px ' + HF; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('$', x, y + 1); ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    } else if (kind === 'nuke') {                       // yıldız patlaması
      for (let i = 0; i < 8; i++) { const a = i * TAU / 8; ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * s * 0.7, y + Math.sin(a) * s * 0.7); } ctx.stroke();
    }
  }

  // =====================================================================
  // DRAW — ana çizim
  // =====================================================================
  // Statik arka plan katmani (gradyan + bg.jpg + nebula) TEK dokuda toplanir.
  // bg.jpg gec yuklenebilir; yuklendiginde onbellek bir kez daha uretilir.
  let bgCacheKey = '';
  function drawBackdrop() {
    if (W < 2 || H < 2) return;
    // Onbellek anahtari OLCULERI ve KATMANLARI da icermeli. Eskiden yalnizca
    // IMG.bg'nin varligina bakiyordu: pencere bir an kuculup resize() `neb`i
    // null yaparsa onbellek nebulasiz uretiliyor ve bir daha yenilenmiyordu —
    // arka plan kosunun sonuna kadar duz/gri kaliyordu.
    const key = Math.round(W) + 'x' + Math.round(H) + '|' + (IMG.bg ? 'i' : '-') + '|' + (neb ? 'n' : '-');
    if (bgCache && bgCacheKey === key) {
      try { ctx.drawImage(bgCache, 0, 0, W, H); return; } catch (e) { bgCache = null; }
    }
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(W)); c.height = Math.max(1, Math.round(H));
    const g = c.getContext('2d');
    // OPAK TABAN — TUVALI TEMIZLEYEN TEK SEY BU.
    // Oyun hicbir yerde clearRect yapmiyor; her kare arka planin uzerine ciziyor
    // ve "temizlik" arka planin kendisinden bekleniyordu. Ama bgGrad'in alfasi
    // 0.30-0.45, bg.jpg de 0.5 alfayla biniyor: onbellek yaklasik %65 opak
    // cikiyor ve her kare bir oncekinin ~%35'ini birakiyordu. Sonuc: hareketli
    // her sey iz birakiyor, ekran degisiminde ONCEKI EKRAN hayalet gibi altta
    // duruyordu (olum ekraninin arkasinda item takasi kartlari goruldu).
    // index.html'deki gövde rengiyle ayni: #05060a.
    g.fillStyle = '#05060a'; g.fillRect(0, 0, W, H);
    g.fillStyle = bgGrad; g.fillRect(0, 0, W, H);
    if (IMG.bg) { try { g.globalAlpha = 0.5; g.drawImage(IMG.bg, 0, 0, W, H); g.globalAlpha = 1; } catch (e) {} }
    if (neb && neb.width > 0 && neb.height > 0) {
      g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.03;
      try { g.drawImage(neb, 0, 0); } catch (e) {}
      g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    }
    bgCache = c; bgCacheKey = key;
    try { ctx.drawImage(bgCache, 0, 0, W, H); } catch (e) {}
  }
  function draw() {
    uiButtons = []; uiSliders = []; sonPanel = null;
    // Fareyi aktif ekranin uzayina cevir: olcekli arayuzde tuslar sanal
    // koordinatlarda kayitli, oyun dunyasinda ise ham konum gecerli.
    uiCalc();
    if (uiScaled() && uiS !== 1) { mx = (rawMx - uiOx) / uiS; my = (rawMy - uiOy) / uiS; }
    else { mx = rawMx; my = rawMy; }
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    pIn('arkaplan'); if (dm(1)) drawBackdrop(); pOut();

    // SARSINTI PURUZSUZ OLMALI.
    // Eskiden her karede BAGIMSIZ rastgele bir kaydirma uygulaniyordu:
    //   const sx = rand(-shake, shake), sy = rand(-shake, shake);
    // Bu bir sarsinti degil BEYAZ GURULTU. OLCULDU: kareler arasi baginti
    // x=-0.09 / y=-0.13 (yani sifir) ve dunya her karede genligin %43'u kadar
    // RASTGELE zipliyor. Goz hareket degil TITREME goruyor; oyuncu bunu
    // 'ekran kasiyor' diye okuyor (kullanici bildirimi).
    // Iki uyumsuz frekansli puruzsuz salinim: ardisik kareler ayni yorunge
    // uzerinde, baginti ~0.85. Hareket okunuyor, titreme gidiyor.
    const sx = shake * Math.cos(shakeT * 34 + shakeFaz);
    const sy = shake * Math.sin(shakeT * 27 + shakeFaz * 1.7);
    ctx.save(); ctx.translate(sx, sy);
    ctx.globalCompositeOperation = 'lighter';
    for (const a of ash) { ctx.globalAlpha = a.a * (a.far ? 0.6 : 1); ctx.fillStyle = '#8fa3c8'; ctx.beginPath(); ctx.arc(a.x, a.y, a.r, 0, TAU); ctx.fill(); }
    ctx.globalAlpha = 1;

    // 'challenge' de listede: sunak ekrani acikken arka plan komple KARARIYORDU
    // (magaza/item takasi ekranlarinda sahne karartilmis olarak goruluyor).
    // Ayni modal ailesinin gorunumu ayni olmali.
    const inRun = ['play', 'upgrade', 'over', 'itemswap', 'shop', 'build', 'challenge'].includes(state);
    if (inRun) { pIn('dunya'); drawWorld(); pOut(); }
    ctx.globalCompositeOperation = 'source-over';
    ctx.restore();

    // beyaz flash (mıknatıs vb.)
    if (flash > 0) { ctx.fillStyle = 'rgba(255,255,255,' + clamp(flash * 0.5, 0, 0.5) + ')'; ctx.fillRect(0, 0, W, H); }

    if (state === 'menu') withUi(drawMenu);
    else if (state === 'charsel') withUi(drawCharSel);
    else if (state === 'guide') withUi(drawGuide);
    else if (state === 'ach') withUi(drawAch);
    else if (state === 'profile') withUi(drawProfile);
    else if (state === 'skills') withUi(drawSkills);
    else if (state === 'skins') withUi(drawSkins);
    else if (state === 'build') withUi(drawBuild);
    else if (state === 'board') withUi(drawBoard);
    else if (state === 'settings') withUi(drawSettings);
    else if (state === 'perks') withUi(drawPerks);
    else if (state === 'lang') withUi(drawLangPick);
    else {
      // HUD OLCEKLENMEZ: pencereye gore akiyor ve kenarlara yaslanmali.
      pIn('hud'); if (dm(8)) drawHUD(); pOut();
      if (state === 'upgrade') withUi(drawUpgrade);
      if (state === 'itemswap') withUi(drawItemSwap);
      if (state === 'challenge') withUi(drawChallenge);
      if (state === 'shop') withUi(drawShop);
      if (state === 'over') withUi(drawGameOver);
    }

    // ── OYUN İÇİ METİN GİRDİSİ modalı (her şeyin üstünde)
    if (textInput) {
      textInput.ph += 1 / 60;
      ctx.fillStyle = 'rgba(4,5,9,0.86)'; ctx.fillRect(0, 0, W, H);
      const bw3 = Math.min(560, W - 80), bh3 = 210, bx3 = (W - bw3) / 2, by3 = H / 2 - bh3 / 2;
      panelBg(bx3, by3, bw3, bh3, 14);
      ctx.textAlign = 'center';
      ctx.fillStyle = THEME.acc2; ctx.font = '22px ' + HF;
      ctx.fillText(textInput.title, W / 2, by3 + 44);
      ctx.fillStyle = '#9fb2d6'; ctx.font = '400 12px system-ui';
      wrapText(textInput.hint, W / 2, by3 + 70, bw3 - 60, 17);
      // giriş kutusu
      const fw = bw3 - 80, fx = bx3 + 40, fy = by3 + 104;
      ctx.fillStyle = 'rgba(0,0,0,0.45)'; roundRect(fx, fy, fw, 44, 8); ctx.fill();
      ctx.strokeStyle = THEME.acc1; ctx.globalAlpha = 0.8; ctx.lineWidth = 1.6;
      roundRect(fx, fy, fw, 44, 8); ctx.stroke(); ctx.globalAlpha = 1;
      ctx.textAlign = 'left';
      ctx.fillStyle = '#eaf1ff'; ctx.font = '18px ' + HF;
      const shown = textInput.value || '';
      ctx.fillText(shown, fx + 14, fy + 29);
      // yanıp sönen imleç
      if (Math.floor(textInput.ph * 2) % 2 === 0) {
        const cw3 = ctx.measureText(shown).width;
        ctx.fillStyle = THEME.acc2; ctx.fillRect(fx + 16 + cw3, fy + 12, 2, 21);
      }
      ctx.textAlign = 'center';
      ctx.fillStyle = '#7f93b8'; ctx.font = '400 12px system-ui';
      ctx.fillText('Enter = confirm     Esc = cancel', W / 2, by3 + 180);
      ctx.textAlign = 'left';
    }

    // Toasts. Kart/item/dükkân ekranı açıkken ALTA taşınır — üstte modal başlığını
    // (ve 10dk sonrası büyük süre panosunu) örtüyorlardı.
    // 'build' de bir modal: kosuyu duraklatiyor ve tam ekran panel aciyor.
    // Listede olmadigi icin bildirim yigini sinirsiz buyuyup 'Devam [Tab]'
    // tusunun uzerini kapatiyordu.
    const modalOpen = state === 'upgrade' || state === 'itemswap' || state === 'shop' || state === 'evo' || state === 'challenge' || state === 'build';
    // ÖLÜM EKRANI: yığın ekranın altından yukarı büyüyor. Koşu biterken aynı anda
    // 4-5 bildirim düşüyor (item kuşanıldı, item atlandı, günlük görev, başarım)
    // ve yığın "Yeniden (R) / Menü (Esc)" tuşlarının TAM ÜSTÜNE çıkıyordu —
    // oyuncu tuşları okuyamıyordu. Ölüm ekranında yalnızca en yeni 2 bildirim
    // çizilir; zaten ekranın kendisi koşunun özetini gösteriyor.
    // AYNI KURAL HER MODALDA GECERLI. Kart / item takasi / magaza ekranlarinda da
    // ayni anda 4-5 bildirim dusuyor ve yigin yukari buyuyup once "Yenile — 15
    // altin [R]" satirini, sonra kartlarin uzerini kapatiyordu. Yigin 2 ile
    // sinirli ve ekranin en altina yaslanmis durumda.
    const gorunurAdet = (state === 'over' || modalOpen) ? 2 : toasts.length;
    for (let i = toasts.length - 1; i >= 0; i--) {
      const t = toasts[i];
      t.life -= 1 / 60;
      if (t.life <= 0) { toasts.splice(i, 1); continue; }
      const sira = toasts.length - 1 - i;
      if (sira >= gorunurAdet) continue;              // sayaç işlesin ama çizilmesin
      const yiginAdim = (modalOpen || state === 'over') ? 34 : 38;
      const a = clamp(t.life, 0, 1);
      ctx.globalAlpha = a;
      ctx.textAlign = 'center'; ctx.font = '600 14px system-ui';
      // KUTU GENİŞLİĞİ ÇEVRİLMİŞ METİNLE ÖLÇÜLMELİ: fillText açılışta tr() ile
      // sarılı, yani ekrana çeviri çiziliyor ama kutu İngilizce metne göre
      // ölçülüyordu. Rusça/Almanca bildirimlerde yazı kutunun iki yanından
      // taşıyordu (tuş etiketlerinde de aynı hata vardı).
      const tw = ctx.measureText(tr(t.txt)).width + 36;
      const stack = sira * yiginAdim;
      // Placement:
      //  · during a run  → under the centre timer (and the boss bar when one is up)
      //  · modal or menu → bottom of the screen, so panel titles are never covered
      const inRun = state === 'play';
      const topY = inRun ? Math.max(time >= CONTENT_END ? 118 : 74, bossBarBottom()) : 46;
      // Modal aciksa EN ALTA yasla: panel icerigi 720p'de ~600 px'e kadar iniyor,
      // eski -54 payi ucuncu bildirimi tam onun uzerine getiriyordu.
      const altPay = modalOpen ? 26 : 54;
      const ty = (modalOpen || !inRun) ? H - altPay - stack : topY + stack;
      ctx.fillStyle = 'rgba(22,18,15,0.95)'; roundRect(W / 2 - tw / 2, ty - 20, tw, 30, 8); ctx.fill();
      ctx.strokeStyle = t.ok ? '#7bffce' : '#ffb347'; ctx.lineWidth = 1.5; roundRect(W / 2 - tw / 2, ty - 20, tw, 30, 8); ctx.stroke();
      ctx.fillStyle = '#eaf1ff'; ctx.fillText(t.txt, W / 2, ty);
      ctx.globalAlpha = 1; ctx.textAlign = 'left';
    }

    if (muted) {
      ctx.textAlign = 'center'; ctx.fillStyle = '#5a6b8c'; ctx.font = '600 11px system-ui';
      ctx.fillText('MUTED \u2014 press M', W / 2, 16);
      ctx.textAlign = 'left';
    }
    if (meta.settings.fps) {
      ctx.fillStyle = '#5a6b8c'; ctx.font = '600 11px system-ui';
      ctx.fillText(Math.round(fpsEMA) + ' fps', 8, H - 8);
    }
    if (state !== 'play') {
      ctx.globalCompositeOperation = 'lighter';
      glow(mx, my, 4, '#ffe9a8', 0.9);
      ctx.globalCompositeOperation = 'source-over';
    }
    if (PROF) profN.n++;
  }

  // ---- BOLUM PROFILI ------------------------------------------------------
  // "Kare nereye gidiyor?" sorusunu tahminle degil olcumle cevaplamak icin.
  // Kapaliyken tek bir boolean kontrolu disinda maliyeti yok.
  let PROF = false;
  // Olcum maskesi: 1=arkaplan 2=dusman 4=parcacik 8=hud 16=mermi 32=koz 64=ganimet
  let DRAW_MASK = 255;
  const dm = b => (DRAW_MASK & b) !== 0;
  const profAcc = {}, profN = { n: 0 };
  let profT0 = 0, profKey = '';
  // NOT: bolumler IC ICE GECMEZ. pIn acik olan bolumu once kapatir; yoksa
  // (eskiden oldugu gibi) 'girdaplar' ve 'mermiler' bolumleri hic kapanmadan
  // uzerlerine yazilip sureleri kayboluyor, 'dunya' ise ortasindan kesiliyordu.
  function pIn(k) { if (!PROF) return; if (profKey) pOut(); profKey = k; profT0 = performance.now(); }
  // ORTALAMA DEGIL ORTANCA. Toplam/kare hesabi tek bir takilmayla (arka plan
  // sekmesi, GC, pencere olayi) tamamen bozuluyordu: toplam kare suresi 2.7 ms
  // olcusen bir sahnede 'dusmanlar' bolumu 16.5 ms okuyordu. Ornekler saklanip
  // ortanca aliniyor; aykiri degerler sonucu kacirmiyor.
  const PROF_ORNEK = 600;
  function pOut() {
    if (!PROF || !profKey) return;
    const a = profAcc[profKey] || (profAcc[profKey] = []);
    if (a.length < PROF_ORNEK) a.push(performance.now() - profT0);
    profKey = '';
  }
  let SCORCH_TEX = null;
  function scorchTex() {
    if (SCORCH_TEX) return SCORCH_TEX;
    const S = 128, c = document.createElement('canvas');
    c.width = S; c.height = S;
    const g = c.getContext('2d');
    const rg = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
    rg.addColorStop(0, 'rgba(12,3,2,0.55)');
    rg.addColorStop(0.6, 'rgba(40,10,4,0.30)');
    rg.addColorStop(1, 'rgba(8,3,2,0)');
    g.fillStyle = rg; g.fillRect(0, 0, S, S);
    return (SCORCH_TEX = c);
  }
  function drawWorld() {
    // SCORCHED EARTH — en alt katman: siyah/kızıl yanık izleri, yavaşça solar.
    // İki katman: koyu is (source-over) + kızıl kor parıltısı (additive) → koyu arka planda okunur.
    if (scorch.length) {
      ctx.globalCompositeOperation = 'source-over';
      // Her kare her iz icin createRadialGradient cagirmak pahaliydi; doku
      // bir kez uretilip olceklenerek basiliyor.
      const st = scorchTex();
      for (const s of scorch) {
        const a = clamp(s.life / s.max, 0, 1);
        if (a <= 0.01) continue;
        ctx.globalAlpha = a;
        ctx.drawImage(st, s.x - s.r, s.y - s.r * 0.6, s.r * 2, s.r * 1.2);
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'lighter';                 // kızıl kor: taze izlerde parlar, solar
      for (const s of scorch) {
        const a = clamp(s.life / s.max, 0, 1);
        glow(s.x, s.y, s.r * 0.55, '#ff5a1e', a * a * 0.4);
      }
    }
    for (const z of trailZones) glow(z.x, z.y, z.r * 0.8, '#ff7a3a', clamp(z.life, 0, 1) * 0.35);
    // kül kuklaları (özellik 6): titreşen alev totem + patlama halkası
    for (const dc of decoys) {
      const pulse = 1 + Math.sin(dc.pulse * 8) * 0.15;
      glow(dc.x, dc.y, 22 * pulse, '#ff7a3a', 0.35);
      ctx.globalCompositeOperation = 'lighter';
      flamePath(dc.x, dc.y, 14 * pulse, dc.pulse * 2); ctx.fillStyle = '#ff9a5a'; ctx.fill();
      glow(dc.x, dc.y - 4, 6, '#fff3d6', 0.9);
      // patlama yarıçapı göstergesi (son 1 sn)
      if (dc.life < 1.2) { ctx.strokeStyle = '#ff5a4a'; ctx.globalAlpha = 0.4 + Math.sin(dc.pulse * 14) * 0.3; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(dc.x, dc.y, 130, 0, TAU); ctx.stroke(); ctx.globalAlpha = 1; }
      ctx.globalCompositeOperation = 'source-over';
    }
    // yerdeki ödüller
    for (const h of hearts) {
      const s = 1 + Math.sin(h.ph * 5) * 0.12;
      glow(h.x - 3 * s, h.y - 2 * s, 4.5 * s, '#ff7a9a', 0.9);
      glow(h.x + 3 * s, h.y - 2 * s, 4.5 * s, '#ff7a9a', 0.9);
      glow(h.x, h.y + 3 * s, 4.5 * s, '#ff7a9a', 0.9);
      glow(h.x, h.y, 3 * s, '#ffd0dd', 0.8);
    }
    for (const c of chests) {
      const s = 1 + Math.sin(c.ph * 4) * 0.1;
      glow(c.x, c.y, 18 * s, '#ffd700', 0.3);
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = '#b8862e'; roundRect(c.x - 12, c.y - 9, 24, 18, 4); ctx.fill();
      ctx.fillStyle = '#ffd700'; ctx.fillRect(c.x - 12, c.y - 3, 24, 4);
      ctx.fillStyle = '#fff3d6'; ctx.fillRect(c.x - 2.5, c.y - 5, 5, 8);
      ctx.globalCompositeOperation = 'lighter';
      glow(c.x, c.y - 15 + Math.sin(c.ph * 4) * 2.5, 3, '#fff3d6', 0.9);
    }
    for (const g of goldDrops) {
      const s = 1 + Math.sin(g.ph + menuT * 6) * 0.15;
      if (IMG.gold) {                                  // gold.png varsa onu kullan
        glow(g.x, g.y, 9, '#ffd700', 0.35);
        ctx.globalCompositeOperation = 'source-over';
        const sz = 20 * s;
        try { ctx.drawImage(IMG.gold, g.x - sz / 2, g.y - sz / 2, sz, sz); } catch (e) {}
        ctx.globalCompositeOperation = 'lighter';
      } else {
        polyPath(g.x, g.y, 6 * s, 6, menuT * 2 + g.ph);
        ctx.fillStyle = '#ffd700'; ctx.globalAlpha = 0.95; ctx.fill(); ctx.globalAlpha = 1;
        glow(g.x, g.y, 2.5, '#fff3b0', 0.9);
      }
    }
    // gezgin tüccar: parlayan altın çadır/fener totemi
    // MEYDAN OKUMA SUNAĞI — dönen mor halka + kılıç simgesi, uzaktan fark edilir
    for (const ch of challenges) {
      const pl = 0.5 + Math.sin(ch.ph * 3) * 0.5;
      ctx.globalCompositeOperation = 'lighter';
      glow(ch.x, ch.y + 14, 16 + pl * 4, '#ff6ad5', 0.30);
      ctx.globalCompositeOperation = 'source-over';
      ctx.strokeStyle = '#ff6ad5'; ctx.lineWidth = 3; ctx.globalAlpha = 0.85;
      ctx.setLineDash([10, 8]);
      ctx.beginPath(); ctx.arc(ch.x, ch.y, 34, ch.ph * 1.6, ch.ph * 1.6 + TAU); ctx.stroke();
      ctx.setLineDash([]); ctx.globalAlpha = 1;
      const chf = curFrame('challenge', ch.ph);
      if (chf) {                                   // assets/img/challenge.png varsa onu kullan
        const im3 = chf.im, asp3 = im3.height / im3.width, aw = 76, ah = aw * asp3;
        try { ctx.drawImage(im3, ch.x - aw / 2, ch.y - ah * 0.6, aw, ah); } catch (e) {}
      } else {
      ctx.strokeStyle = '#ffd6f2'; ctx.lineWidth = 4; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(ch.x, ch.y + 13); ctx.lineTo(ch.x, ch.y - 15); ctx.stroke();
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(ch.x - 9, ch.y - 5); ctx.lineTo(ch.x + 9, ch.y - 5); ctx.stroke();
      }
      ctx.textAlign = 'center'; ctx.fillStyle = '#ff6ad5'; ctx.font = '11px ' + HF;
      ctx.fillText('CHALLENGE', ch.x, ch.y + 46);
      ctx.fillStyle = '#9fb2d6'; ctx.font = '400 10px system-ui';
      ctx.fillText(Math.ceil(ch.ttl) + 's', ch.x, ch.y + 60);
      ctx.textAlign = 'left';
    }
    for (const mc of merchants) {
      const s = 1 + Math.sin(mc.ph * 3) * 0.12;
      // assets/img/merchant.png varsa onu kullan (yoksa aşağıdaki vektör tezgah)
      const mfr = curFrame('merchant', mc.ph);
      if (mfr) {
        glow(mc.x, mc.y + 14, 12, '#ffd700', 0.3);
        ctx.globalCompositeOperation = 'source-over';
        const im2 = mfr.im, asp2 = im2.height / im2.width, mw = 84 * s, mh = mw * asp2;
        try { ctx.drawImage(im2, mc.x - mw / 2, mc.y - mh * 0.62, mw, mh); } catch (e) {}
        ctx.globalCompositeOperation = 'lighter';
        glow(mc.x, mc.y - mh * 0.62 + Math.sin(mc.ph * 4) * 2, 3.5, '#fff3d6', 0.9);
        ctx.globalCompositeOperation = 'source-over';
        continue;
      }
      glow(mc.x, mc.y, 26 * s, '#ffd700', 0.35);
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = '#b8862e'; roundRect(mc.x - 15, mc.y - 4, 30, 20, 3); ctx.fill();   // tezgah
      ctx.fillStyle = '#ffd700'; ctx.beginPath();                                          // tente
      ctx.moveTo(mc.x - 18, mc.y - 4); ctx.lineTo(mc.x + 18, mc.y - 4); ctx.lineTo(mc.x + 12, mc.y - 16); ctx.lineTo(mc.x - 12, mc.y - 16); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#0b0e18'; ctx.font = '13px ' + HF; ctx.textAlign = 'center';
      ctx.fillText('$', mc.x, mc.y + 11); ctx.textAlign = 'left';
      ctx.globalCompositeOperation = 'lighter';
      glow(mc.x, mc.y - 22 + Math.sin(mc.ph * 4) * 2, 3.5, '#fff3d6', 0.9);
      ctx.globalCompositeOperation = 'source-over';
    }
    // TÜCCAR ETİKETİ + kalan süre. Etiket olmadan tezgâhın ne olduğu anlaşılmıyordu
    // (kullanıcı şikâyeti): kalabalık bir sahnede altın renkli küçük bir sprite
    // sadece bir ganimet sanılıyor. Çentikli altın rozet, üstünde hafif nabız.
    ctx.textAlign = 'center';
    for (const mc of merchants) {
      const et = tr('STORE');
      ctx.font = '13px ' + HF;
      const bw = ctx.measureText(et).width + 26, bx = mc.x - bw / 2, by = mc.y - 62;
      const nb = 0.55 + Math.sin(mc.ph * 3.6) * 0.45;
      ctx.globalCompositeOperation = 'lighter';
      glow(mc.x, by + 11, 16, '#ffd700', 0.10 + nb * 0.10);
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = 'rgba(26,18,6,0.92)'; notchRect(bx, by, bw, 22, 6); ctx.fill();
      ctx.strokeStyle = '#ffd700'; ctx.globalAlpha = 0.5 + nb * 0.5; ctx.lineWidth = 1.6;
      notchRect(bx, by, bw, 22, 6); ctx.stroke(); ctx.globalAlpha = 1;
      ctx.fillStyle = '#ffd700'; ctx.textBaseline = 'middle';
      ctx.fillText(et, mc.x, by + 12); ctx.textBaseline = 'alphabetic';
      // rozetten tezgâha inen küçük ok
      ctx.fillStyle = '#ffd700'; ctx.globalAlpha = 0.5 + nb * 0.5;
      ctx.beginPath(); ctx.moveTo(mc.x - 5, by + 22); ctx.lineTo(mc.x + 5, by + 22); ctx.lineTo(mc.x, by + 29); ctx.closePath(); ctx.fill();
      ctx.globalAlpha = 1;

      if (mc.ttl === undefined) continue;
      ctx.fillStyle = mc.ttl < 12 ? '#ff8a5a' : '#ffd27a';
      ctx.font = '11px ' + HF;
      ctx.globalAlpha = mc.ttl < 12 ? 0.65 + Math.sin(mc.ph * 10) * 0.35 : 0.8;
      ctx.fillText(Math.ceil(mc.ttl) + 's', mc.x, mc.y + 40);
      ctx.globalAlpha = 1;
    }
    ctx.textAlign = 'left';
    // İTEM düşüşleri — sprite + isim etiketi (ne düştüğü anlaşılsın)
    for (const d of itemDrops) {
      const def2 = ITEM_DEFS[d.id], c2 = def2.color;
      const bob = Math.sin(d.ph * 3) * 3, y = d.y + bob;
      glow(d.x, y, 20, c2, 0.45);
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = 'rgba(8,10,18,0.6)'; ctx.beginPath(); ctx.arc(d.x, y, 18, 0, TAU); ctx.fill();
      ctx.strokeStyle = c2; ctx.globalAlpha = 0.8; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(d.x, y, 18, 0, TAU); ctx.stroke(); ctx.globalAlpha = 1;
      if (!drawSpriteIcon(d.id, d.x, y, 15, null)) { polyPath(d.x, y, 10, 4, d.ph + menuT); ctx.fillStyle = c2; ctx.fill(); }
      ctx.textAlign = 'center'; ctx.fillStyle = c2; ctx.font = '10px ' + HF;
      ctx.fillText(def2.name.toUpperCase(), d.x, y + 32);
      ctx.textAlign = 'left';
      ctx.globalCompositeOperation = 'lighter';
    }
    // POWERUP düşüşleri — BÜYÜK ve tanınır (ne olduğu uzaktan anlaşılsın).
    // Sprite varsa (assets/img/magnet.png vb.) onu kullanır; yoksa büyük vektör ikon.
    for (const pu of powerups) {
      const bob = Math.sin(pu.ph * 3) * 4, def = POWERUPS[pu.kind], y = pu.y + bob;
      const pulse = 0.5 + Math.sin(pu.ph * 5) * 0.5, blink = pu.ttl < 4 && Math.floor(pu.ttl * 6) % 2 === 0;
      if (blink) continue;
      const R = 21;                                              // ikon çemberi (eskisi 12 idi, çok küçüktü)
      glow(pu.x, y, R * 0.5 + pulse * 3, def.color, 0.45);       // ölçülü hale — sahneyi yıkamaz
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = 'rgba(8,7,6,0.78)'; ctx.beginPath(); ctx.arc(pu.x, y, R, 0, TAU); ctx.fill();
      // dönen ışık halkası (dikkat çeker)
      ctx.strokeStyle = def.color; ctx.globalAlpha = 0.9; ctx.lineWidth = 2.5;
      ctx.setLineDash([9, 6]); ctx.lineDashOffset = -pu.ph * 30;
      ctx.beginPath(); ctx.arc(pu.x, y, R + 4, 0, TAU); ctx.stroke();
      ctx.setLineDash([]); ctx.globalAlpha = 1;
      if (!drawSpriteIcon(pu.kind, pu.x, y, R * 0.72, null)) drawPowerIcon(pu.kind, pu.x, y, R * 0.6, def.color);
      // adı ALTINDA — çemberin dışında, üstüne binmez
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(6,5,4,0.75)';
      ctx.font = '10px ' + HF;
      // OLCUM CEVIRIYLE: fillText tr() ile sarili, yani zemin serit Ingilizce ada
      // gore olculup uzerine ceviri yaziliyordu ('Ash Storm' -> 'Aschesturm').
      const lw2 = ctx.measureText(tr(def.name.toUpperCase())).width + 12;
      roundRect(pu.x - lw2 / 2, y + R + 8, lw2, 15, 4); ctx.fill();
      ctx.fillStyle = def.color;
      ctx.fillText(def.name.toUpperCase(), pu.x, y + R + 19);
      ctx.textAlign = 'left';
      ctx.globalCompositeOperation = 'lighter';
    }
    // XP motesi — sprite varsa (motes.png) onu kullan
    for (const m of motes) {
      if (IMG.motes) {
        ctx.globalCompositeOperation = 'source-over';
        const sz = 15 + Math.sin(menuT * 5 + m.ph) * 2;
        try { ctx.drawImage(IMG.motes, m.x - sz / 2, m.y - sz / 2, sz, sz); } catch (e) {}
        ctx.globalCompositeOperation = 'lighter';
        glow(m.x, m.y, 3, '#b9ffe4', 0.5);
      } else {
        starPath(m.x, m.y, 5 + Math.sin(menuT * 5 + m.ph) * 1.2, 4, m.ph);
        ctx.fillStyle = '#7bffce'; ctx.globalAlpha = 0.9; ctx.fill(); ctx.globalAlpha = 1;
        glow(m.x, m.y, 2.5, '#b9ffe4', 0.8);
      }
    }
    // 'ganimet': buraya kadar cizilen her sey (is izi, kukla, kalp, sandik,
    // altin, tuccar, item, guc, koz). pIn acik bolumu kendisi kapatiyor.
    pIn('girdaplar');
    for (const v of vortices) {
      ctx.strokeStyle = '#b388ff'; ctx.lineWidth = 3;
      for (let i = 0; i < 3; i++) {
        ctx.globalAlpha = 0.5;
        ctx.beginPath(); ctx.arc(v.x, v.y, 18 + i * 22 + Math.sin(menuT * 6) * 4, menuT * 4 + i * 2.1, menuT * 4 + i * 2.1 + 3.8); ctx.stroke();
      }
      ctx.globalAlpha = 1;
      glow(v.x, v.y, 10, '#b388ff', 0.9);
    }
    // DUSMAN MERMISI TOPLANABILIR BIR SEYE BENZEMEMELI.
    // Eskiden yumusak pembe bir yuvarlakti: glow(r=7,'#ff7ab8') + cekirdek '#ffd0e4'.
    // CAN KALBI ise glow(r=4.5,'#ff7a9a') + cekirdek '#ffd0dd' — ayni renk ailesi
    // (kirmizi ve yesil kanallari BIREBIR ayni: ff,7a), ayni yumusak yuvarlak siluet,
    // ayni eklemeli (lighter) parlama. Oyuncu mermiyi CAN ya da XP sanip UZERINE
    // gidiyordu — ozellikle 4'lu seri ve 24'luk halka atan THE GREAT EYE'da.
    // Yesil/pembe ayrimi renk korlugunde de en klasik karisan cifttir.
    // Yeni dil: SERT KENARLI, koyu konturlu, donen bir elmas + kirmizi-turuncu.
    // Toplananlarin hicbiri boyle degil (XP yesil yildiz, altin sari daire, can
    // pembe yumusak kalp) ve kontur sayesinde parlama corbasinda kaybolmuyor.
    for (const b of ebullets) glow(b.x, b.y, b.r * 1.2, '#ff2d00', 0.5);
    ctx.globalCompositeOperation = 'source-over';
    for (const b of ebullets) {
      const k = b.r * 1.25;
      ctx.save();
      ctx.translate(b.x, b.y); ctx.rotate(menuT * 3 + (b.ph || 0));
      ctx.beginPath();
      ctx.moveTo(0, -k); ctx.lineTo(k * 0.72, 0); ctx.lineTo(0, k); ctx.lineTo(-k * 0.72, 0); ctx.closePath();
      ctx.fillStyle = '#ff3b1f'; ctx.fill();
      ctx.lineWidth = 2; ctx.strokeStyle = '#2a0600'; ctx.stroke();
      ctx.fillStyle = '#ffe9d6';
      ctx.beginPath(); ctx.arc(0, 0, k * 0.3, 0, TAU); ctx.fill();
      ctx.restore();
    }
    ctx.globalCompositeOperation = 'lighter';   // blok geri kalani eklemeli cizim bekliyor
    // mermiler: iz bırakan kıvılcımlar
    ctx.lineCap = 'round';
    pIn('mermiler');
    if (dm(16)) for (const b of bullets) {
      ctx.strokeStyle = '#bfe4ff'; ctx.lineWidth = 3; ctx.globalAlpha = 0.7;
      ctx.beginPath(); ctx.moveTo(b.x - b.vx * 0.03, b.y - b.vy * 0.03); ctx.lineTo(b.x, b.y); ctx.stroke();
      ctx.globalAlpha = 1;
      glow(b.x, b.y, b.r * 0.8, '#e6f4ff', 0.9);
    }
    // Nova dalgasi: tek sert cizgi yerine ic ice 3 yumusak bant. Ince cizgi
    // ekranda "yuvarlak halka" gibi duruyordu; boyle gercek bir sok dalgasi gibi.
    for (const n of novas) {
      if (!(n.r > 0) || n.delay > 0) continue;            // negatif/başlamamış dalga çizilmez (arc hata verir)
      const fade = clamp(1 - n.r / n.max, 0, 1);
      ctx.strokeStyle = '#c9a7ff';
      // DOLGU MALIYETI: uc bant ve 19 px kalinlik demek, 600 px yaricapli bir
      // Supernova dalgasinda kare basina ~215.000 piksel boyamak demekti
      // (kullanici: "Supernova acikken kasiyor"). Iki bant ve yaricapa gore
      // incelen kalinlik: gorunum ayni kaliyor, boyanan alan ucte bire iniyor.
      // KALINLIK YARICAPA DA ORANLI. Yalnizca "14 - r/60" ile kucuk yaricapta
      // 12 px'lik ic bant + 27 px'lik dis bant ciziliyordu: 200 px capindaki
      // taze bir dalga sok dalgasi degil, oyuncunun etrafinda duran KALIN GRI
      // BIR SIMIT gibi goruluyordu. Ust sinir yaricapin %9'u: dalga her boyutta
      // ince ve hizli okunuyor, dolgu maliyeti de dusuyor.
      const kal = Math.min(n.r * 0.09, Math.max(3, 14 - n.r / 60));
      for (let k = 0; k < 2; k++) {
        ctx.globalAlpha = fade * 0.34 * (1 - k * 0.45);
        ctx.lineWidth = Math.max(1.5, kal * (k === 0 ? 1 : 2.2));
        ctx.beginPath(); ctx.arc(n.cx, n.cy, n.r, 0, TAU); ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
    // VFX şok dalgaları (parlayan genişleyen halkalar — vuruş/patlama hissini artırır)
    for (const rr of rings) {
      const a = clamp(rr.life, 0, 1);
      ctx.strokeStyle = rr.color;
      // Ayni sebeple: iki bant yerine tek bant.
      ctx.globalAlpha = a * a * 0.85;
      ctx.lineWidth = Math.max(1.5, rr.w * a);
      ctx.beginPath(); ctx.arc(rr.x, rr.y, rr.r, 0, TAU); ctx.stroke();
      ctx.globalAlpha = 1;
    }
    // kılıç savurma yayı (parlayan hilal — savurma anında)
    if (swingFx) {
      const p = 1 - swingFx.life / swingFx.max, a0 = swingFx.a - 1.15 + p * 2.3, R = player.r * 3.2;
      ctx.globalAlpha = clamp(swingFx.life / swingFx.max, 0, 1) * 0.9;
      ctx.strokeStyle = '#dff0ff'; ctx.lineWidth = 4; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(player.x, player.y, R, a0 - 0.5, a0 + 0.5); ctx.stroke();
      ctx.strokeStyle = '#7bd8ff'; ctx.lineWidth = 9; ctx.globalAlpha *= 0.4;
      ctx.beginPath(); ctx.arc(player.x, player.y, R, a0 - 0.4, a0 + 0.4); ctx.stroke();
      ctx.globalAlpha = 1;
    }
    // Düşmanları source-over çiz: yüzlerce düşman üst üste binince additive glow beyaza patlıyordu.
    // Bu şekilde renkleri/yüzleri korunur; efektler (mermi/parçacık/nova) additive kalır.
    ctx.globalCompositeOperation = 'source-over';
    pIn('dusmanlar'); if (dm(2)) { if (!(DRAW_MASK & 256)) drawEnemyAuras(); for (const e of enemies) drawEnemy(e, menuT); } pOut();
    ctx.globalCompositeOperation = 'lighter';
    for (const bb of liveBosses()) {                  // dash hedef çizgisi (telegraph)
      if (bb.mode !== 'tele') continue;
      ctx.strokeStyle = '#ff5a4a'; ctx.globalAlpha = 0.35 + Math.sin(menuT * 18) * 0.2; ctx.lineWidth = 3;
      ctx.setLineDash([10, 8]);
      ctx.beginPath(); ctx.moveTo(bb.x, bb.y);
      ctx.lineTo(bb.tx + (bb.tx - bb.x) * 1.6, bb.ty + (bb.ty - bb.y) * 1.6);
      ctx.stroke();
      ctx.setLineDash([]); ctx.globalAlpha = 1;
    }
    if (player.orbs > 0) {
      for (let k = 0; k < player.orbs; k++) {
        const a = orbAngle + k * TAU / player.orbs;
        glow(player.x + Math.cos(a) * 80, player.y + Math.sin(a) * 80, 8, '#ffcf8a');
      }
    }
    if (state !== 'over') {
      const flick = player.hurt > 0 && Math.floor(player.hurt * 20) % 2 === 0;
      const skin = flick ? { shape: meta.skin.shape, color: '#ff6a4a' } : meta.skin;
      const ne = nearestEnemy();
      drawPlayerShape(player.x, player.y, player.r + Math.sin(player.pulse) * 1.5, skin, menuT, player.vx, player.vy,
        ne ? ne.x : player.x + lastDirX * 60, ne ? ne.y : player.y + lastDirY * 60, player.atk, player.hurt > 0);
      if (shieldT > 0) {
        ctx.strokeStyle = '#fff3d6'; ctx.globalAlpha = 0.5 + Math.sin(menuT * 10) * 0.25; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.arc(player.x, player.y, player.r + 9, 0, TAU); ctx.stroke();
        ctx.globalAlpha = 1;
      }
      if (ghostT > 0) glow(player.x, player.y, player.r * 1.9, '#7bf5ff', 0.25);
    }
    pIn('parcaciklar'); if (dm(4)) for (const p of particles) glow(p.x, p.y, p.r, p.color, clamp(p.life / p.max, 0, 1)); pOut();

    // DÜŞMAN CAN BARLARI — sadece SON VURULANLARDA, sonra sönerler.
    // Yoğun sahnede 100+ turuncu çubuk ekranı okunmaz hâle getiriyordu; büyük/elit/hayalet
    // düşmanlarda bar daha uzun kalır çünkü onları takip etmek gerçekten gerekiyor.
    ctx.globalCompositeOperation = 'source-over';
    for (const e of enemies) {
      if (e.hp >= e.maxHp || e.boss || e.flee) continue;
      const keep = (e.r > 18 || e.elite || e.ghostly) ? 3.5 : 1.2;
      const since = e.hitT === undefined ? 99 : e.hitT;
      if (since > keep) continue;
      const a = clamp((keep - since) / 0.6, 0, 1);
      const w = e.r * 2, x = e.x - e.r, y = e.y - e.r - 9;
      ctx.globalAlpha = a;
      ctx.fillStyle = 'rgba(255,255,255,0.13)'; ctx.fillRect(x, y, w, 3);
      ctx.fillStyle = e.elite ? '#f3e8ff' : '#ff9a6a'; ctx.fillRect(x, y, w * clamp(e.hp / e.maxHp, 0, 1), 3);
      ctx.globalAlpha = 1;
    }
    // uçuşan hasar sayıları
    ctx.textAlign = 'center';
    for (const d of dmgNums) {
      ctx.globalAlpha = clamp(d.life / 0.7, 0, 1);
      ctx.fillStyle = d.c; ctx.font = (d.big ? '800 18px ' : '700 12px ') + 'system-ui';
      ctx.fillText(d.big ? d.v + '!' : d.v, d.x, d.y - (0.7 - d.life) * 42);
    }
    ctx.globalAlpha = 1; ctx.textAlign = 'left';
    ctx.globalCompositeOperation = 'lighter';
    // Cagiran taraf pIn('dunya') ile girip pOut() ile cikiyor; buradaki leaf
    // bolumler onu kapattigi icin dengeyi yeniden kur (yoksa cagiranin pOut'u
    // en son leaf'i ikinci kez kapatiyordu).
    pIn('dunya');
  }

  // ---- UI parçaları
  // MODÜLER buton: assets/img/ui_button.(png|svg) varsa onu 9-dilim gibi kullanır; yoksa
  // tema gradyanıyla (koyu lacivert zemin + mavi→yeşil vurgu) prosedürel çizer.
  // MODÜLER buton — hover'da hafifçe BÜYÜR (scale) ve kenarlarından KIVILCIM çıkar.
  // Tıklama alanı (uiButtons) büyümez; sadece görsel ölçek uygulanır.
  function button(x, y, w, h, label, id, data, accent) {
    const hover = mx >= x && mx <= x + w && my >= y && my <= y + h;
    uiButtons.push({ x, y, w, h, id, data });
    const n = Math.min(9, h * 0.3);
    const cx = x + w / 2, cy = y + h / 2;
    ctx.save();
    if (hover) { ctx.translate(cx, cy); ctx.scale(1.045, 1.045); ctx.translate(-cx, -cy); }   // hover: hafif büyüme
    if (IMG.ui_button) {
      ctx.globalAlpha = hover ? 1 : 0.82;
      try { ctx.drawImage(IMG.ui_button, x, y, w, h); } catch (e) {}
      ctx.globalAlpha = 1;
      if (hover) { ctx.globalCompositeOperation = 'lighter'; glow(cx, cy, h * 0.5, THEME.acc2, 0.14); ctx.globalCompositeOperation = 'source-over'; }
    } else {
      const g = ctx.createLinearGradient(x, y, x, y + h);
      g.addColorStop(0, hover ? THEME.btnTopHover : THEME.btnTop);
      g.addColorStop(1, hover ? THEME.btnBotHover : THEME.btnBot);
      ctx.fillStyle = g; notchRect(x, y, w, h, n); ctx.fill();
      ctx.strokeStyle = accent || accGrad(x, y, x + w, y);          // neon turuncu → altın vurgu
      ctx.globalAlpha = hover ? 1 : 0.5; ctx.lineWidth = hover ? 2.2 : 1.5;
      notchRect(x, y, w, h, n); ctx.stroke(); ctx.globalAlpha = 1;
      ctx.fillStyle = accent || THEME.acc1; ctx.globalAlpha = hover ? 1 : 0.75;
      ctx.fillRect(x + 2, y + n, 3, h - n * 2); ctx.globalAlpha = 1;
      if (hover) { ctx.globalCompositeOperation = 'lighter'; glow(cx, cy, h * 0.6, THEME.acc1, 0.13); ctx.globalCompositeOperation = 'source-over'; }
    }
    ctx.fillStyle = hover ? '#fff6e6' : '#dfe4ea';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    // ETIKET TUSA SIGMALI. 10 dilde ayni tus icin metin uzunlugu cok degisiyor
    // ('Play' / 'Português (BR)' / 'Изменить адрес сервера'); sabit punto ile
    // yazi tusun disina tasiyordu. Sigmiyorsa punto kademeli kuculuyor.
    // ÖLÇÜM ÇEVRİLMİŞ METİNLE YAPILMALI. fillText açılışta tr() ile sarılıyor:
    // ekrana ÇEVİRİ çiziliyor ama küçültme İNGİLİZCE metni ölçüyordu. Çevirisi
    // İngilizceden uzun olan dillerde (RU/DE/PT/FR) yazı tuşun dışına taşıyordu
    // ve ekran sınırına bakan taşma testleri bunu göremiyordu — çünkü yazı
    // ekranın içinde, sadece TUŞUN dışındaydı.
    const yazi = tr(label);
    const tabanPunto = h >= 44 ? 17 : 13;
    const enFazla = w - 16;
    let punto = tabanPunto;
    ctx.font = punto + 'px ' + HF;
    while (punto > 8 && ctx.measureText(yazi).width > enFazla) {
      punto -= 1;
      ctx.font = punto + 'px ' + HF;
    }
    ctx.fillText(label, cx + 2, cy + 1);
    ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
    ctx.restore();
    // hover kıvılcımları — buton kenarlarından yükselen minik korlar (deterministik, durum tutmaz)
    if (hover) {
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 5; i++) {
        const ph = (menuT * 1.6 + i * 0.37) % 1, a = 1 - ph;
        const px2 = x + ((i * 0.23 + menuT * 0.11) % 1) * w;
        glow(px2, y + h - ph * (h + 14), 1.4 + a * 2, i % 2 ? THEME.acc2 : THEME.acc1, a * 0.75);
      }
      ctx.globalCompositeOperation = 'source-over';
    }
    return hover;
  }
  // MODÜLER panel zemini (koordinat/boyut verilir; ui_panel görseli varsa onu kullanır)
  function panelBg(px, py, pw, ph, r) {
    r = r === undefined ? 16 : r;
    if (IMG.ui_panel) { try { ctx.drawImage(IMG.ui_panel, px, py, pw, ph); return; } catch (e) {} }
    const g = ctx.createLinearGradient(px, py, px, py + ph);
    g.addColorStop(0, THEME.panelTop); g.addColorStop(0.12, THEME.panelMid); g.addColorStop(1, THEME.panelBot);
    ctx.fillStyle = g; notchRect(px, py, pw, ph, r); ctx.fill();
    ctx.strokeStyle = THEME.acc1; ctx.globalAlpha = 0.4; ctx.lineWidth = 1.5;
    notchRect(px, py, pw, ph, r); ctx.stroke(); ctx.globalAlpha = 1;
    ctx.strokeStyle = accGrad(px, py, px + pw, py); ctx.lineWidth = 2.5; ctx.globalAlpha = 0.85;
    const B = 20;
    for (const [cx2, cy2, sx3, sy3] of [[px, py, 1, 1], [px + pw, py, -1, 1], [px, py + ph, 1, -1], [px + pw, py + ph, -1, -1]]) {
      ctx.beginPath();
      ctx.moveTo(cx2 + sx3 * 16, cy2); ctx.lineTo(cx2 + sx3 * (16 + B), cy2);
      ctx.moveTo(cx2, cy2 + sy3 * 16); ctx.lineTo(cx2, cy2 + sy3 * (16 + B));
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  // MODÜLER kart zemini (yükseltme/skin/karakter kartları; card_bg görseli varsa onu kullanır)
  // MODÜLER kart zemini — derinlikli: dikey gradyan + iç gölge + üstte ışık kenarı.
  // `rare` verilirse nadirlik rengine göre parlayan dış çerçeve çizer (gri/mavi/mor/altın).
  function cardBg(x, y, w, h, accent, hover, r, rare) {
    r = r === undefined ? 12 : r;
    const rc = rare ? rare.color : null;
    // dış nadirlik parıltısı (kutu hissini kırar, kartı "yüzer" gösterir)
    if (rc) {
      ctx.globalCompositeOperation = 'lighter';
      glow(x + w / 2, y + h / 2, Math.max(w, h) * (hover ? 0.40 : 0.34), rc, hover ? 0.11 : 0.06);
      ctx.globalCompositeOperation = 'source-over';
    }
    if (IMG.card_bg) { ctx.globalAlpha = hover ? 1 : 0.85; try { ctx.drawImage(IMG.card_bg, x, y, w, h); } catch (e) {} ctx.globalAlpha = 1; }
    else {
      const g = ctx.createLinearGradient(x, y, x, y + h);      // koyu kömür → daha koyu (derinlik)
      g.addColorStop(0, hover ? 'rgba(52,48,44,0.97)' : 'rgba(38,35,32,0.96)');
      g.addColorStop(0.55, hover ? 'rgba(30,28,26,0.97)' : 'rgba(22,20,19,0.96)');
      g.addColorStop(1, hover ? 'rgba(16,14,13,0.98)' : 'rgba(11,10,9,0.97)');
      ctx.fillStyle = g; notchRect(x, y, w, h, r); ctx.fill();
      // İÇ GÖLGE: kenarlardan içeri düşen karartma (kart oyulmuş gibi görünür)
      ctx.save(); notchRect(x, y, w, h, r); ctx.clip();
      const ig = ctx.createLinearGradient(x, y, x, y + h);
      ig.addColorStop(0, 'rgba(0,0,0,0.45)'); ig.addColorStop(0.18, 'rgba(0,0,0,0)');
      ig.addColorStop(0.82, 'rgba(0,0,0,0)'); ig.addColorStop(1, 'rgba(0,0,0,0.5)');
      ctx.fillStyle = ig; ctx.fillRect(x, y, w, h);
      // üst ışık kenarı (rim light)
      ctx.fillStyle = 'rgba(255,225,190,' + (hover ? 0.16 : 0.09) + ')';
      ctx.fillRect(x + r, y, w - r * 2, 1.5);
      ctx.restore();
    }
    // çerçeve: nadirlik rengi öncelikli
    const strokeC = rc || (accent === true ? accGrad(x, y, x + w, y) : accent);
    if (strokeC && (hover || rc || accent !== true)) {
      ctx.strokeStyle = strokeC;
      ctx.globalAlpha = hover ? 1 : (rc ? 0.75 : 0.5);
      ctx.lineWidth = rare === RARITY.legendary ? 3 : 2;
      notchRect(x, y, w, h, r); ctx.stroke(); ctx.globalAlpha = 1;
    }
  }
  // maxH: panelin ICERIGI kadar yuksek olmasini isteyen ekranlar icin. Yukseklik
  // her zaman H-150 idi; 1080p'de Ayarlar paneli icerigi bitince 450 px bos cerceve
  // birakiyordu. Uzun ekranlar (rehber, karakter secimi) parametreyi vermez.
  // PANEL YÜKSEKLİK TAVANI. Eskiden ph = H-150 idi ve maxH verilmeyen ekranlarda
  // panel ekranla birlikte büyüyordu: 1920×1080'de — Steam'in EN YAYGIN
  // çözünürlüğü — panel 930 piksel oluyor ama içerik ~600'de bitiyordu, yani her
  // panelin üçte biri boştu (1024×1280 gibi uzun pencerelerde yarısından fazlası).
  // Düzenler 1280×720 için tasarlandı; orada H-150 = 570. Tavan 620'de tutuluyor:
  // ekran büyüdükçe panel değil, çevresindeki boşluk büyür.
  // panel() cagrilmadan ONCE panel genisligini bilmek gerekiyor (sutun sayisi)
  const pwTahmin = () => Math.min(880, W - 60);
  const PANEL_MAX = 620;
  // geriId: sol ustteki '← Geri' tusunun aksiyonu. Varsayilan MENUYE doner.
  // BUILD ekrani kosunun ICINDE aciliyor: orada 'menu' aksiyonu koseden bir
  // tikla 15 dakikalik kosuyu bitiriyordu (kullanici sikayeti). O ekran kendi
  // kapatma aksiyonunu veriyor.
  function panel(title, maxH, geriId) {
    const pw = Math.min(880, W - 60), ph = Math.min(H - 150, maxH || PANEL_MAX), px = (W - pw) / 2, py = 84;
    // Çizilen son çerçeve: yerleşim testi "her düğme panelin İÇİNDE mi" diye
    // buna bakıyor. Panel yüksekliği hem ekrana hem maxH'a bağlı olduğu için
    // test sabit sayılarla doğru ölçemiyordu.
    sonPanel = { x: px, y: py, w: pw, h: ph };
    panelBg(px, py, pw, ph, 16);
    ctx.textAlign = 'center'; ctx.fillStyle = THEME.acc2; ctx.font = '24px ' + HF;
    ctx.fillText(title, W / 2, py + 40);
    // Alttaki ışık çizgisi başlığın GENİŞLİĞİNE göre çiziliyor; ölçüm çeviriyle
    // yapılmazsa çizgi İngilizce başlığa göre boyutlanıp çeviriyle uyumsuz kalıyor.
    const tw = ctx.measureText(tr(title)).width;
    const lg = ctx.createLinearGradient(W / 2 - tw, 0, W / 2 + tw, 0);
    lg.addColorStop(0, 'rgba(56,182,255,0)'); lg.addColorStop(0.5, THEME.acc1); lg.addColorStop(1, 'rgba(67,255,164,0)');
    ctx.fillStyle = lg; ctx.fillRect(W / 2 - tw, py + 50, tw * 2, 2);
    ctx.textAlign = 'left';
    button(px + 16, py + 14, 84, 34, '\u2190 Back', geriId || 'menu');
    ctx.textAlign = 'right'; ctx.font = '15px ' + HF; ctx.fillStyle = '#ffd700';
    ctx.fillText(meta.gold + ' Gold', px + pw - 22, py + 38);
    ctx.textAlign = 'left';
    return { px, py, pw, ph };
  }

  function drawMenu() {
    // ---- ASİMETRİK MENÜ: sol=logo+butonlar, sağ=karakter önizleme, sağ üst=görevler
    const leftX = Math.max(48, W * 0.07);
    const rightCx = W * 0.74;

    // sağ taraf: büyük karakter önizlemesi (arka planda, en altta çizilir)
    ctx.globalCompositeOperation = 'lighter';
    const pcy = H * 0.48;
    const pcr = 30 + Math.sin(menuT * 2.2) * 2;           // önizleme yarıçapı (sprite ~5x çizilir)
    // SILAH SABIT YONE BAKAR. Fareyi takip edince kilic/yay asagi donup tam
    // altindaki karakter ADININ uzerine biniyordu (menu, oyuncunun gordugu ILK
    // ekran). Profil ekrani da ayni sebeple sabit yon kullaniyor.
    // Nisan YUKARI-SAGA: drawWeapon kilici bakis acisinin 0.8 radyan (46 derece)
    // ALTINA cizyor; yatay nisanda uc asagi inip adin uzerine geliyordu.
    drawPlayerShape(rightCx, pcy, pcr, meta.skin, menuT, 0, 0, rightCx + 70, pcy - 60, charDef().atk);
    if (Math.random() < 0.35) particles.push({ x: rightCx + rand(-18, 18), y: pcy, vx: rand(-18, 18), vy: rand(-70, -30), life: rand(0.5, 1.2), max: 1.2, color: meta.skin.color, r: rand(1, 3) });
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx * 0.016; p.y += p.vy * 0.016; p.life -= 0.016;
      if (p.life <= 0) { particles.splice(i, 1); continue; }
      glow(p.x, p.y, p.r, p.color, clamp(p.life / p.max, 0, 1));
    }
    ctx.globalCompositeOperation = 'source-over';
    // seçili karakterin adı — sprite'ın ALTINDA (çakışma yok; sprite yüksekliği ~r*5)
    // AD, SILAHIN ERISIMININ ALTINDA. drawWeapon govde yaricapinin 2.6 katina
    // kadar uzaniyor (kilic ~125 px); eski pay (pcr*2.9 + 26) buna yetmiyordu.
    const nameY = pcy + pcr * 3.6 + 26;
    ctx.textAlign = 'center';
    ctx.fillStyle = charDef().icon; ctx.font = '18px ' + HF;
    ctx.fillText(charDef().name.toUpperCase(), rightCx, nameY);
    ctx.fillStyle = '#8a8078'; ctx.font = '400 12px system-ui';
    ctx.fillText('selected character', rightCx, nameY + 20);
    ctx.textAlign = 'left';

    // ---- SOL: logo (butonların ÜSTÜNDE, çakışma yok)
    let ly;
    if (IMG.logo) {
      const lw = Math.min(430, W * 0.36), lh = lw * ((IMG.logo.height / IMG.logo.width) || 0.4);
      const lyTop = Math.max(24, H * 0.10);
      try { ctx.drawImage(IMG.logo, leftX - 10, lyTop, lw, lh); } catch (e) {}
      ly = lyTop + lh + 6;                        // butonlar logonun ALTINDAN başlar
    } else {
      ly = H * 0.20;
      ctx.textAlign = 'left';
      ctx.font = '64px ' + HF;
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = 'rgba(255,140,50,0.20)';
      ctx.fillText('EMBER', leftX, ly + 2);
      ctx.globalCompositeOperation = 'source-over';
      const tg = ctx.createLinearGradient(0, ly - 50, 0, ly + 6);
      tg.addColorStop(0, '#ffe9a8'); tg.addColorStop(0.5, THEME.acc1); tg.addColorStop(1, '#ff5a1e');
      ctx.lineWidth = 5; ctx.strokeStyle = '#160d08'; ctx.lineJoin = 'round';
      ctx.strokeText('EMBER', leftX, ly);
      ctx.fillStyle = tg; ctx.fillText('EMBER', leftX, ly);
      ctx.fillStyle = '#8a8078'; ctx.font = '13px ' + HF;
      ctx.fillText('N E V E R   G O   O U T', leftX + 3, ly + 26);
      ly += 46;
    }

    // ---- SOL: buton listesi (asimetrik, dikey)
    const bw = 260, bx = leftX;
    let by = Math.min(ly + 10, H - 330);
    button(bx, by, bw, 52, '\u25B6  PLAY  (Space)', 'play'); by += 60;
    // KALICI GÜÇLENDİRMELER en üstte, vurgulu — meta ilerlemenin kalbi burası
    button(bx, by, bw, 42, '\u25B2  Permanent Upgrades', 'nav', 'perks', '#ffd700'); by += 50;
    const hw = (bw - 8) / 2;
    // GÖRÜNÜM ana menüden çıkarıldı: kendi başına bir sekmeyi hak etmiyordu ve
    // menüyü uzatıyordu. Artık PROFİL ekranındaki "Görünümü düzenle" tuşundan
    // açılıyor — karakterin nasıl göründüğü zaten orada duruyor.
    button(bx, by, hw, 38, 'Profile', 'nav', 'profile');
    button(bx + hw + 8, by, hw, 38, 'Abilities', 'nav', 'skills'); by += 44;
    button(bx, by, hw, 38, 'Leaderboard', 'nav', 'board');
    button(bx + hw + 8, by, hw, 38, 'Achievements', 'nav', 'ach'); by += 44;
    button(bx, by, hw, 38, 'Settings', 'nav', 'settings');
    button(bx + hw + 8, by, hw, 38, 'Guide', 'nav', 'guide'); by += 50;

    // altın + rekor (butonların altında, sol hizalı)
    ctx.textAlign = 'left';
    ctx.fillStyle = THEME.acc2; ctx.font = '15px ' + HF;
    ctx.fillText(meta.gold + ' GOLD', bx + 2, by + 6);
    ctx.fillStyle = '#7d746c'; ctx.font = '400 12px system-ui';
    const sub = meta.stats.bestScore > 0
      ? 'Best ' + meta.stats.bestScore + '  •  ' + meta.name + (meta.online ? '  •  code ' + meta.online.code : '')
      : 'WASD move \u2022 Q/E abilities \u2022 auto fire';
    ctx.fillText(sub, bx + 2, by + 26);

    // ---- SAĞ ÜST: günlük görevler (arka plansız, minimalist)
    if (meta.daily && W > 880) {
      const qx = W - 40;
      ctx.textAlign = 'right';
      ctx.fillStyle = THEME.acc2; ctx.font = '13px ' + HF;
      ctx.fillText('DAILY QUESTS', qx, 46);
      for (let i = 0; i < meta.daily.quests.length; i++) {
        const q = meta.daily.quests[i], def = DAILY_POOL.find(d => d.id === q.id);
        const qy = 74 + i * 30;
        ctx.fillStyle = q.done ? '#7bffce' : '#b9b2a8'; ctx.font = '400 12px system-ui';
        ctx.fillText((q.done ? '✔  ' : '○  ') + tr(def ? def.desc : q.id), qx - 44, qy);
        ctx.fillStyle = q.done ? '#7bffce' : THEME.acc2; ctx.font = '11px ' + HF;
        ctx.fillText('+' + (def ? def.reward : 0), qx, qy);
      }
      ctx.textAlign = 'left';
    }

    // sürüm (sağ alt köşe, göze batmadan)
    ctx.textAlign = 'right';
    ctx.fillStyle = '#4a443e'; ctx.font = '400 11px system-ui';
    ctx.fillText('EMBER v' + VERSION, W - 16, H - 12);
    ctx.textAlign = 'left';
  }

  function drawProfile() {
    const { px, py, pw } = panel('PROFILE');
    // sol: önizleme + isim
    const lx = px + 130, ly = py + 140;
    // sprite r*5 genişlikte çiziliyor: r=30 (150px) isim yazısının üstüne biniyordu
    // Silah sabit YUKARI-SAGA baksin: fareyi takip edince panelden tasiyor,
    // yatay nisanda ise ucu asagi inip altindaki isim yazisina giriyor.
    drawPlayerShape(lx, ly, 20, meta.skin, menuT, 0, 0, lx + 60, ly - 45, charDef().atk);
    ctx.globalCompositeOperation = 'source-over';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#eaf1ff'; ctx.font = '700 20px system-ui';
    hamYaz(meta.name, lx, ly + 78);   // oyuncu adi cevrilmez
    ctx.textAlign = 'left';
    button(lx - 76, ly + 94, 152, 32, 'Change name', 'editname', null, '#7bd8ff');
    // GÖRÜNÜM buradan açılır: ana menüde ayrı bir sekmeyi hak etmiyordu, üstelik
    // karakterin nasıl göründüğü zaten bu ekranda duruyor.
    button(lx - 76, ly + 132, 152, 32, 'Edit appearance', 'nav', 'skins', '#ffb347');

    // sağ: istatistik ızgarası
    const stats = [
      ['Best score', meta.stats.bestScore],
      ['Best time', fmtTime(meta.stats.bestTime)],
      ['Highest level', meta.stats.bestLevel],
      ['Total kills', meta.stats.kills],
      ['Runs played', meta.stats.games],
      ['Time played', fmtPlay(meta.stats.play)]
    ];
    const gx = px + 280, gy = py + 84, cw2 = (pw - 320) / 2;
    for (let i = 0; i < stats.length; i++) {
      const x = gx + (i % 2) * (cw2 + 14), y = gy + Math.floor(i / 2) * 64;
      ctx.fillStyle = 'rgba(255,255,255,0.045)'; roundRect(x, y, cw2, 54, 10); ctx.fill();
      ctx.fillStyle = '#7f93b8'; ctx.font = '600 12px system-ui';
      ctx.fillText(stats[i][0], x + 14, y + 21);
      ctx.fillStyle = '#eaf1ff'; ctx.font = '700 19px system-ui';
      ctx.fillText('' + stats[i][1], x + 14, y + 43);
    }

    // karakter rekorları
    ctx.fillStyle = '#ffe9a8'; ctx.font = '700 16px system-ui';
    ctx.fillText('Character records', gx, gy + 206);
    const ccw = (pw - 320 + 14) / 5;
    for (let i = 0; i < CHARS.length; i++) {
      const c = CHARS[i], cs = meta.charStats[c.id], x = gx + i * ccw;
      ctx.fillStyle = 'rgba(255,255,255,0.045)'; roundRect(x, gy + 218, ccw - 8, 46, 8); ctx.fill();
      ctx.textAlign = 'center';
      ctx.fillStyle = meta.chars.includes(c.id) ? c.icon : '#5a6b8c'; ctx.font = '600 11px system-ui';
      ctx.fillText(c.name, x + (ccw - 8) / 2, gy + 235);
      ctx.fillStyle = '#eaf1ff'; ctx.font = '700 13px system-ui';
      ctx.fillText(cs ? '' + cs.best : '—', x + (ccw - 8) / 2, gy + 253);
      ctx.textAlign = 'left';
    }
    // arkadaşlar
    const fy = gy + 292;
    ctx.fillStyle = '#ffe9a8'; ctx.font = '700 16px system-ui';
    ctx.fillText('Friends', gx, fy);
    ctx.fillStyle = 'rgba(255,255,255,0.045)'; roundRect(gx, fy + 12, pw - 320 + 14, 84, 10); ctx.fill();
    if (!meta.online) {
      // Sunucu kurulu degilken burada calismayan bir tus duruyordu ve oyuncu
      // 61 saniye bekleyip gelistirici mesaji goruyordu. Artik durum yaziyor.
      probeOnline(false);
      ctx.fillStyle = '#7f93b8'; ctx.font = '500 13px system-ui';
      if (online.up === false) {
        wrapText('Online features are unavailable right now. Everything else works offline — your gold, records and unlocks are saved on this device.', gx + 16, fy + 38, pw - 360, 18);
        button(gx + 16, fy + 106, 150, 32, 'Try again', 'retryonline', null, '#ffb347');
        button(gx + 176, fy + 106, 190, 32, 'Change Server Address', 'setserver', null, '#7f93b8');
      } else if (online.up === null) {
        wrapText('Checking the server...', gx + 16, fy + 38, pw - 360, 18);
      } else {
        wrapText('Create an online profile for global leaderboards and friends.', gx + 16, fy + 38, pw - 360, 18);
        button(gx + 16, fy + 106, 210, 32, 'Create Online Profile', 'golive', null, '#7bffce');
      }
    } else {
      ctx.fillStyle = '#7bffce'; ctx.font = '700 14px system-ui';
      // Kod eklenince anahtar eslesmiyordu: her dilde Ingilizce ciziliyordu.
      ctx.fillText('Your friend code: ' + meta.online.code, gx + 16, fy + 36);
      ctx.font = '500 12px system-ui';
      const fr = online.friends;
      if (!fr) { ctx.fillStyle = '#7f93b8'; ctx.fillText(online.friendsAt ? 'Online features are unavailable right now' : 'Loading friends...', gx + 16, fy + 62); }
      else if (fr.length === 0) { ctx.fillStyle = '#7f93b8'; ctx.fillText('No friends yet \u2014 share your code!', gx + 16, fy + 62); }
      else {
        // '+N — Siralamaya bak' SON SUTUNUN SAGINDAN basliyordu: dort arkadas
        // varken kutunun ve PANELIN disina tasiyordu. Artik kutunun sag kenarina
        // yaslaniyor ve fazlasi varken yalnizca UC arkadas listeleniyor.
        // KAC AD SIGDIGINI OLCEREK BUL. Eskiden sabit iki kural vardi: adim
        // 130 px (yer/4) ve 'dortten fazlaysa yalnizca IKI ad'. Sonuc: alti
        // arkadasi olan oyuncu genis bir kutunun sol yarisinda iki isim,
        // sagda '+4' goruyordu — arasi bombos. Artik her ad GERCEK genisligiyle
        // olculup sigdigi kadar yazilyor; '+N' etiketine yer ayriliyor.
        // Kutu gx'ten baslayip (pw-306) genisliginde; '+N' etiketi ONUN sag
        // kenarina hizalanir (eskiden 54 px iceride bitiyordu ve satirin sagi
        // bos kaliyordu).
        const kutuW = pw - 306, sagKenar = gx + kutuW - 16;
        const kalanEt = (n) => '+' + n + ' — ' + tr('see Leaderboard');
        const ARA = 20;
        const satirlar = fr.map(f => f.name + ' — ' + (f.best || 0));
        let adet = 0, gen = 0;
        for (let i = 0; i < satirlar.length; i++) {
          // Adlar HAM cizilir (bkz. hamYaz): olcum de ham olmali.
          const w = hamOlc(satirlar[i]) + ARA;
          // Hepsi sigmiyorsa saga '+N' etiketi gelecek: ona da yer birak.
          const rez = (i + 1 < satirlar.length) ? ctx.measureText(tr(kalanEt(satirlar.length - i - 1))).width + 16 : 0;
          if (gen + w + rez > kutuW - 32) break;
          gen += w; adet++;
        }
        if (adet === 0 && satirlar.length) adet = 1;      // en az bir ad gorunsun
        let fx2 = gx + 16;
        for (let i = 0; i < adet; i++) {
          ctx.fillStyle = '#eaf1ff';
          // TEK AD ZORLAMASI: hicbir ad sigmazsa yukarida adet=1 yapiliyor
          // ('en az bir ad gorunsun'). O ad kutudan TASIP saga yaslanan
          // '+N — Siralamayi gor' etiketinin USTUNE biniyordu.
          // OLCULDU (canli tarayici, 800x600): 32 harflik CJK adla alti dilde
          // 23-59 px ust uste. Ad artik KALAN yere sigdiriliyor.
          const rez = (fr.length > adet) ? ctx.measureText(tr(kalanEt(fr.length - adet))).width + 16 : 0;
          fx2 += hamSigdir(satirlar[i], fx2, fy + 62, sagKenar - rez - fx2) + ARA;
        }
        if (fr.length > adet) {
          ctx.textAlign = 'right';
          ctx.fillStyle = '#7f93b8';
          ctx.fillText(kalanEt(fr.length - adet), sagKenar, fy + 62);
          ctx.textAlign = 'left';
        }
      }
      button(gx + 16, fy + 106, 130, 32, 'Add Friend', 'addfriend', null, '#7bd8ff');
      button(gx + 156, fy + 106, 100, 32, 'Refresh', 'refr', null, '#9fb2d6');
    }
  }

  function drawSkills() {
    const { px, py, pw, ph } = panel('ABILITIES');
    ctx.textAlign = 'center'; ctx.fillStyle = '#b9b2a8'; ctx.font = '400 13px system-ui';
    ctx.fillText('Used with Q and E in game. Unlock with gold, then bind to a key.', W / 2, py + 66);
    ctx.textAlign = 'left';
    const ids = Object.keys(SKILL_DEFS);
    // 4 sütun × 2 satır — 7 yetenek panele taşmadan sığar (eskisi 3 sütunda taşıyordu)
    const cols = 4, gap = 12;
    const cw2 = (pw - 56 - gap * (cols - 1)) / cols;
    const rows = Math.ceil(ids.length / cols);
    const chh = Math.min(168, (ph - 190 - gap * (rows - 1)) / rows);
    for (let i = 0; i < ids.length; i++) {
      const id = ids[i], def = SKILL_DEFS[id];
      // EKSIK SON SATIR ORTALANIR. 7 yetenek 4 sutunda 4+3 diziliyor ve sag altta
      // bos bir hucre kaliyordu: izgara bitmemis gibi duruyor. Son satirdaki kart
      // sayisi sutundan azsa satir ortalanir.
      const satirNo = Math.floor(i / cols);
      const buSatir = Math.min(cols, ids.length - satirNo * cols);
      const kaydir = (cols - buSatir) * (cw2 + gap) / 2;
      const x = px + 28 + kaydir + (i % cols) * (cw2 + gap), y = py + 84 + satirNo * (chh + gap);
      const owned = meta.skills.includes(id);
      const qOn = meta.loadout[0] === id, eOn = meta.loadout[1] === id;
      cardBg(x, y, cw2, chh, (qOn || eOn) ? def.color : null, qOn || eOn, 12);
      // ikon: sprite varsa onu kullan (flash.png, ghost.png ...), yoksa vektör
      const iy = y + 34, ir = 24;
      ctx.globalCompositeOperation = 'lighter';
      glow(x + cw2 / 2, iy, ir * 0.8, def.color, owned ? 0.5 : 0.2);
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = owned ? 1 : 0.4;
      if (!drawSpriteIcon(id, x + cw2 / 2, iy, ir, null)) drawSkillIcon(id, x + cw2 / 2, iy, ir * 0.9, owned ? def.color : 'rgba(255,255,255,0.3)');
      ctx.globalAlpha = 1;
      ctx.textAlign = 'center';
      ctx.fillStyle = owned ? '#fff' : '#8a8078'; ctx.font = '13px ' + HF;
      ctx.fillText(def.name, x + cw2 / 2, y + 70);
      ctx.fillStyle = '#a89f96'; ctx.font = '400 11px system-ui';
      wrapText(def.desc, x + cw2 / 2, y + 88, cw2 - 18, 14);
      ctx.fillStyle = def.color; ctx.font = '10px ' + HF;
      ctx.fillText('COOLDOWN ' + def.cd + 'S', x + cw2 / 2, y + chh - 46);
      ctx.textAlign = 'left';
      const bw2 = (cw2 - 24) / 2;
      if (owned) {
        button(x + 10, y + chh - 34, bw2, 25, qOn ? '● Q' : 'Q', 'assign', [0, id], qOn ? def.color : null);
        button(x + 14 + bw2, y + chh - 34, bw2, 25, eOn ? '● E' : 'E', 'assign', [1, id], eOn ? def.color : null);
      } else {
        button(x + 10, y + chh - 34, cw2 - 20, 25, def.price + ' gold', 'skillbuy', id);
      }
    }

    // ── YOUR LOADOUT: fills the lower area and shows exactly what you take into a run.
    // Kept compact on purpose (no descriptions) — those are on the cards above.
    const ly2 = py + 84 + rows * (chh + gap) + 12;
    const lh2 = Math.max(96, ph - (ly2 - py) - 30);
    panelBg(px + 28, ly2, pw - 56, lh2, 12);
    ctx.textAlign = 'left';
    ctx.fillStyle = THEME.acc2; ctx.font = '15px ' + HF;
    ctx.fillText('YOUR LOADOUT', px + 48, ly2 + 28);
    ctx.fillStyle = '#7f93b8'; ctx.font = '400 12px system-ui';
    ctx.fillText('Click Q or E on a card above to bind it.', px + 200, ly2 + 28);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#5a5148'; ctx.font = '600 11px system-ui';
    ctx.fillText('OWNED  ' + meta.skills.length + ' / ' + ids.length, px + pw - 48, ly2 + 28);
    ctx.textAlign = 'left';
    const slotW = Math.min(340, (pw - 130) / 2), slotH = lh2 - 50, sy2 = ly2 + 40;
    for (let k = 0; k < 2; k++) {
      const sx3 = px + 48 + k * (slotW + 24);
      const id2 = meta.loadout[k], d2 = SKILL_DEFS[id2];
      ctx.fillStyle = 'rgba(255,255,255,0.04)'; roundRect(sx3, sy2, slotW, slotH, 10); ctx.fill();
      ctx.strokeStyle = d2 ? d2.color : '#3a3128'; ctx.globalAlpha = 0.55; ctx.lineWidth = 1.6;
      roundRect(sx3, sy2, slotW, slotH, 10); ctx.stroke(); ctx.globalAlpha = 1;
      const mid = sy2 + slotH / 2;
      ctx.fillStyle = d2 ? d2.color : '#5a5148';
      roundRect(sx3 + 12, mid - 13, 28, 26, 6); ctx.fill();
      ctx.fillStyle = '#160d08'; ctx.font = '15px ' + HF; ctx.textAlign = 'center';
      ctx.fillText(k === 0 ? 'Q' : 'E', sx3 + 26, mid + 6);
      ctx.textAlign = 'left';
      if (d2) {
        ctx.globalCompositeOperation = 'lighter';
        glow(sx3 + 70, mid, 17, d2.color, 0.45);
        ctx.globalCompositeOperation = 'source-over';
        if (!drawSpriteIcon(id2, sx3 + 70, mid, 19, null)) drawSkillIcon(id2, sx3 + 70, mid, 17, d2.color);
        ctx.fillStyle = '#fff'; ctx.font = '15px ' + HF;
        ctx.fillText(d2.name, sx3 + 100, mid - 2);
        ctx.fillStyle = d2.color; ctx.font = '10px ' + HF;
        ctx.fillText('COOLDOWN ' + d2.cd + 'S', sx3 + 100, mid + 15);
      } else {
        ctx.fillStyle = '#5a5148'; ctx.font = '400 13px system-ui';
        ctx.fillText('empty slot', sx3 + 58, mid + 4);
      }
    }
  }

  // ---- OYUN ICI BUILD EKRANI ------------------------------------------------
  // Oyuncu kosu sirasinda neye sahip oldugunu goremiyordu: hangi kartlari aldi,
  // hangileri maxta, itemleri kacinci seviyede, guncel istatistikleri ne kadar.
  // TAB / B ile acilir, ayni tus ya da Esc ile kapanir.
  function buildKartlari() {
    const out = [];
    for (const u of UPGRADES) if (upLvls[u.id]) out.push({ u, lvl: upLvls[u.id], max: u.max });
    for (const u of CHAR_UPGRADES) if (upLvls[u.id]) out.push({ u, lvl: upLvls[u.id], max: u.max });
    for (const e of EVOS) if (upLvls[e.id]) out.push({ u: e, lvl: 1, max: 1, evo: true });
    // once evrimler, sonra maxa yakinlar
    out.sort((a, b) => (b.evo ? 1 : 0) - (a.evo ? 1 : 0) || (b.lvl / b.max) - (a.lvl / a.max) || b.lvl - a.lvl);
    return out;
  }
  function altBaslik(t, x, y, w, col) {
    ctx.fillStyle = col; ctx.font = '12px ' + HF; ctx.fillText(t, x, y);
    ctx.strokeStyle = col; ctx.globalAlpha = 0.25; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x, y + 6); ctx.lineTo(x + w, y + 6); ctx.stroke(); ctx.globalAlpha = 1;
  }
  function drawBuild() {
    // Kosu arkada cizili: uzerine karartma koy ki panel okunsun (magaza ile ayni).
    ctx.fillStyle = 'rgba(5,6,10,0.78)'; ctx.fillRect(0, 0, W, H);
    const kartlar = buildKartlari();
    // ---- DORT SUTUN --------------------------------------------------------
    // Uc sutunlu duzende 21 kartin ancak 12'si siginca altina '+9' yaziliyordu:
    // oyuncu neye sahip oldugunu goremiyordu ki ekranin tek amaci buydu.
    // Kartlar artik IKI sutuna bolunuyor ve hepsi ayni anda goruluyor.
    //   1: istatistikler   2-3: kartlar   4: itemler + yetenekler + magaza
    const magaza = Object.keys(shopBought || {});
    const statAdet = (isRanged() ? 12 : 10);
    const kartSatir = Math.ceil(kartlar.length / 2);
    const sagYuk = 22 + Math.max(runItems.length, 1) * 46 + 34 + 2 * 22 + (magaza.length ? 30 + magaza.length * 20 : 0);
    const govde = Math.max(26 + statAdet * 21, 22 + kartSatir * 26, sagYuk);
    const { px, py, pw, ph } = panel('BUILD', clamp(96 + govde + 58, 400, 560), 'buildclose');

    ctx.textAlign = 'center'; ctx.fillStyle = '#b9b2a8'; ctx.font = '500 12px system-ui';
    ctx.fillText(tr(charDef().name) + '  \u00B7  ' + tr('LEVEL') + ' ' + level + '  \u00B7  ' + fmtTime(time), W / 2, py + 66);
    ctx.textAlign = 'left';

    const ic = pw - 68, ara = 18, colW = (ic - ara * 3) / 4;
    const x1 = px + 34, x2 = x1 + colW + ara, x3 = x2 + colW + ara, x4 = x3 + colW + ara;
    const basY = py + 96, sinir = py + ph - 56;

    // ---- SUTUN 1: ISTATISTIKLER
    altBaslik(tr('STATS'), x1, basY, colW, '#ffb347');
    const mit = Math.max(0.4, 1 - (player.armor || 0) - 0.07 * itemLvl('shell'));
    const kritY = Math.round((player.crit || 0) * 100);
    // ETKIN DEGERLER. Bu sutun `player.*` alanlarini ham okuyordu; oysa itemler
    // ve magaza bonuslari o alanlara YAZMIYOR, kullanim yerinde carpan olarak
    // uygulaniyor. Sonuc: Kan Halkasi kusanmis oyuncu 'CAN CALMA %0.0' goruyor,
    // Alev Kalbi Sv5 aliyor ama HASAR sayisi kipirdamiyordu. ZIRH satiri zaten
    // dogru hesapliyordu \u2014 digerleri de ayni mantiga getirildi.
    const etkinHasar = player.damage * (1 + 0.12 * itemLvl('fheart')) *
      (1 + (runBuffs.dmg || 0)) * (1 + 0.06 * itemLvl('venom'));
    const etkinAtes = player.fireRate * (1 - 0.05 * itemLvl('swift'));
    const etkinHiz = player.speed * (1 + 0.08 * itemLvl('wind'));
    const etkinCalma = (player.ls || 0) + 0.02 * itemLvl('blood');
    const etkinYenilenme = (player.regen || 0) + 0.6 * itemLvl('phoenix');
    const stat = [
      ['DAMAGE', Math.round(etkinHasar)],
      ['FIRE RATE', (1 / Math.max(0.01, etkinAtes)).toFixed(1) + '/s'],
      ['MAX HEALTH', Math.round(player.maxHp)],
      ['MOVE SPEED', Math.round(etkinHiz)],
      ['CRIT', kritY + '%' + (kritY > 100 ? '  \u00D7' + (2.5 + (kritY - 100) / 100 * 2).toFixed(1) : '')],
      ['ARMOR', Math.round((1 - mit) * 100) + '%'],
      ['LIFESTEAL', (etkinCalma * 100).toFixed(1) + '%'],
      ['REGEN', (Math.round(etkinYenilenme * 10) / 10) + '/s'],
      ['ORBS', player.orbs || 0],
      ['MAGNET', player.magnet || 0]
    ];
    if (isRanged()) { stat.push(['PROJECTILES', 1 + (player.multishot || 0)]); stat.push(['PIERCE', player.pierce || 0]); }
    let y = basY + 26;
    for (const st of stat) {
      ctx.fillStyle = '#8a8078'; ctx.font = '600 11px system-ui'; ctx.fillText(tr(st[0]), x1, y);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#eaf1ff'; ctx.font = '700 12px system-ui'; ctx.fillText(String(st[1]), x1 + colW, y);
      ctx.textAlign = 'left';
      y += 21;
    }

    // ---- SUTUN 2-3: KARTLAR (hepsi)
    altBaslik(tr('CARDS') + '  ' + kartlar.length, x2, basY, colW * 2 + ara, '#7bffce');
    for (let i = 0; i < kartlar.length; i++) {
      const k = kartlar[i];
      const sut = i < kartSatir ? x2 : x3;
      const ky = basY + 24 + (i % kartSatir) * 26;
      if (ky + 12 > sinir) continue;                 // panel yuksekligi zaten sayiya gore
      const maxta = k.lvl >= k.max;
      const ikon = k.u.item || ICON_ALIAS[k.u.id] || k.u.id;
      if (!drawSpriteIcon(ikon, sut + 9, ky + 4, 9, null)) {
        ctx.fillStyle = k.u.color; ctx.globalAlpha = 0.9;
        ctx.beginPath(); ctx.arc(sut + 9, ky + 4, 4, 0, TAU); ctx.fill(); ctx.globalAlpha = 1;
      }
      ctx.fillStyle = k.evo ? '#ffd700' : maxta ? '#ffe9a8' : '#eaf1ff';
      ctx.font = '600 11px system-ui';
      ctx.fillText(k.u.name, sut + 24, ky + 8);
      ctx.textAlign = 'right';
      ctx.fillStyle = k.evo || maxta ? '#ffd700' : '#7f93b8';
      ctx.font = '600 10px system-ui';
      ctx.fillText(k.evo ? tr('EVO') : k.lvl + '/' + k.max, sut + colW, ky + 8);
      ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(255,255,255,0.07)'; roundRect(sut + 24, ky + 13, colW - 24, 2.5, 1.2); ctx.fill();
      ctx.fillStyle = k.u.color; ctx.globalAlpha = 0.85;
      roundRect(sut + 24, ky + 13, (colW - 24) * (k.lvl / k.max), 2.5, 1.2); ctx.fill(); ctx.globalAlpha = 1;
    }
    if (!kartlar.length) {
      ctx.fillStyle = '#5a6b8c'; ctx.font = '400 11px system-ui';
      ctx.fillText(tr('No items yet.'), x2, basY + 32);
    }

    // ---- SUTUN 4: ITEMLER + YETENEKLER + MAGAZA
    altBaslik(tr('ITEMS') + '  ' + runItems.length + '/3', x4, basY, colW, '#bfe4ff');
    y = basY + 22;
    if (!runItems.length) {
      ctx.fillStyle = '#5a6b8c'; ctx.font = '400 11px system-ui';
      ctx.fillText(tr('No items yet.'), x4, y + 10); y += 24;
    }
    for (const it of runItems) {
      const d = ITEM_DEFS[it.id];
      // ITEM GORSELI: kart/magaza ekranlariyla ayni PNG.
      if (!drawItemIcon(it.id, x4 + 11, y + 6, 10)) {
        ctx.fillStyle = d.color; ctx.globalAlpha = 0.9;
        ctx.beginPath(); ctx.arc(x4 + 11, y + 6, 5, 0, TAU); ctx.fill(); ctx.globalAlpha = 1;
      }
      ctx.fillStyle = it.lvl >= 5 ? '#ffe9a8' : '#eaf1ff'; ctx.font = '600 11px system-ui';
      ctx.fillText(d.name, x4 + 26, y + 9);
      ctx.textAlign = 'right';
      ctx.fillStyle = it.lvl >= 5 ? '#ffd700' : '#7f93b8'; ctx.font = '600 10px system-ui';
      ctx.fillText('Lv ' + it.lvl + '/5', x4 + colW, y + 9);
      ctx.textAlign = 'left';
      ctx.fillStyle = '#8a8078'; ctx.font = '400 10px system-ui';
      wrapFit(d.desc, x4 + 26, y + 24, colW - 26, 24, 10, 1.2);
      y += 46;
    }
    y += 4;
    altBaslik(tr('ABILITIES'), x4, y, colW, '#c9a7ff');
    y += 22;
    for (let i = 0; i < 2; i++) {
      const sid = meta.loadout[i], d = sid && SKILL_DEFS[sid];
      // YETENEK GORSELI: HUD'daki ikonun aynisi.
      if (d) {
        ctx.globalCompositeOperation = 'lighter';
        glow(x4 + 11, y + 3, 9, d.color, 0.4);
        ctx.globalCompositeOperation = 'source-over';
        if (!drawSpriteIcon(sid, x4 + 11, y + 3, 10, null)) drawSkillIcon(sid, x4 + 11, y + 3, 9, d.color);
      }
      ctx.fillStyle = '#5a6b8c'; ctx.font = '700 10px system-ui';
      ctx.fillText(i === 0 ? 'Q' : 'E', x4 + 24, y + 7);
      if (!d) {
        ctx.fillStyle = '#5a6b8c'; ctx.font = '400 11px system-ui';
        ctx.fillText(tr('empty'), x4 + 38, y + 7);
      } else {
        ctx.fillStyle = d.color; ctx.font = '600 11px system-ui';
        ctx.fillText(d.name, x4 + 38, y + 7);
        ctx.textAlign = 'right';
        ctx.fillStyle = '#7f93b8'; ctx.font = '600 10px system-ui';
        ctx.fillText(Math.round(d.cd) + 's', x4 + colW, y + 7);
        ctx.textAlign = 'left';
      }
      y += 22;
    }
    // ---- MAGAZADAN ALINANLAR: hicbir yerde gorunmuyordu.
    if (magaza.length) {
      y += 8;
      altBaslik(tr('MERCHANT'), x4, y, colW, '#ffd700');
      y += 20;
      for (const id of magaza) {
        const def = SHOP_POOL.find(s => s.id === id);
        if (!def) continue;
        if (!drawSpriteIcon(SHOP_ICON[id] || id, x4 + 9, y + 3, 8, null)) {
          ctx.fillStyle = def.color; ctx.globalAlpha = 0.9;
          ctx.beginPath(); ctx.arc(x4 + 9, y + 3, 4, 0, TAU); ctx.fill(); ctx.globalAlpha = 1;
        }
        ctx.fillStyle = '#eaf1ff'; ctx.font = '600 10px system-ui';
        ctx.fillText(def.name, x4 + 22, y + 7);
        if (shopBought[id] > 1) {
          ctx.textAlign = 'right';
          ctx.fillStyle = '#ffd700'; ctx.font = '600 10px system-ui';
          ctx.fillText('\u00D7' + shopBought[id], x4 + colW, y + 7);
          ctx.textAlign = 'left';
        }
        y += 20;
      }
    }

    button(W / 2 - 95, py + ph - 46, 190, 36, 'Continue  [Tab]', 'buildclose', null, '#ffb347');
  }

  function drawSkins() {
    // Panel içeriğe göre: önizleme + 1 satır aura + 1 satır renk.
    const { px, py, pw } = panel('COSMETICS', 400);
    const gx = px + 300, gw = pw - 340;

    // ── SOL: BÜYÜK ÖNİZLEME. Eski ekranda önizleme 22 px'lik bir figürdü ve
    // aura arkasında kayboluyordu: oyuncu 1000 altın verip hiçbir şey göremiyordu.
    const kx = px + 42, ky = py + 96, kw = 220, kh = 224;
    ctx.fillStyle = 'rgba(6,8,14,0.72)'; roundRect(kx, ky, kw, kh, 14); ctx.fill();
    ctx.strokeStyle = meta.skin.color; ctx.globalAlpha = 0.35; ctx.lineWidth = 1.5;
    roundRect(kx, ky, kw, kh, 14); ctx.stroke(); ctx.globalAlpha = 1;
    const cx0 = kx + kw / 2, cy0 = ky + 100;
    drawAura(cx0, cy0, 52, meta.skin.shape, meta.skin.color, menuT, Math.sin(menuT * 1.4) * 90, 0);
    drawPlayerShape(cx0, cy0, 21 + Math.sin(menuT * 2.5) * 1.2, meta.skin, menuT, Math.sin(menuT) * 40, 0,
      cx0 + 70, cy0 - 45, charDef().atk);   // yukari-saga nisan: silah alttaki yaziya girmesin
    ctx.globalCompositeOperation = 'source-over';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#eaf1ff'; ctx.font = '15px ' + HF;
    const secAura = SHAPES.find(s => s.id === meta.skin.shape);
    const secRenk = COLORS.find(c => c.c === meta.skin.color);
    // KUTUYA SIGDIR. Iki ad birlesince 'Кольцо углей · Классическое золото'
    // 300 px oluyordu; onizleme kutusu 220 px ve yazi iki yandan tasip
    // aura kartlarinin uzerine giriyordu. Gerekirse iki satira sarilir.
    wrapFit((secAura ? tr(secAura.name) : '') + '  ·  ' + (secRenk ? tr(secRenk.name) : ''),
      cx0, ky + kh - 46, kw - 18, 34, 15, 1.2);
    ctx.fillStyle = '#7f93b8'; ctx.font = '400 11px system-ui';
    ctx.fillText(tr('preview'), cx0, ky + kh - 10);
    ctx.textAlign = 'left';

    // ── SAĞ ÜST: AURA. Kartlarda artık SADECE aura var (karakter yok), böylece
    // aralarındaki fark bir bakışta görülüyor.
    ctx.fillStyle = '#ffe9a8'; ctx.font = '700 16px system-ui';
    ctx.fillText(tr('Aura'), gx, py + 92);
    ctx.fillStyle = '#7f93b8'; ctx.font = '400 11px system-ui';
    ctx.fillText(tr('The light pattern behind your character.'), gx + 58, py + 92);
    const acw = (gw - 3 * 10) / 4, ach = 122, ay = py + 104;
    for (let i = 0; i < SHAPES.length; i++) {
      const sh = SHAPES[i], x = gx + i * (acw + 10);
      const owned = meta.shapes.includes(sh.id), on = meta.skin.shape === sh.id;
      const hover = mx >= x && mx <= x + acw && my >= ay && my <= ay + ach;
      ctx.fillStyle = on ? 'rgba(48,34,24,0.95)' : hover ? 'rgba(36,30,26,0.95)' : 'rgba(255,255,255,0.045)';
      roundRect(x, ay, acw, ach, 12); ctx.fill();
      if (on || hover) {
        ctx.strokeStyle = meta.skin.color; ctx.globalAlpha = on ? 0.95 : 0.45; ctx.lineWidth = 2;
        roundRect(x, ay, acw, ach, 12); ctx.stroke(); ctx.globalAlpha = 1;
      }
      const acol = owned ? meta.skin.color : '#5a6b8c';
      // aura tek başına, büyük
      drawAura(x + acw / 2, ay + 44, 31, sh.id, acol, menuT, Math.sin(menuT * 1.6) * 120, 0);
      ctx.globalCompositeOperation = 'source-over';
      // ortada sönük bir çekirdek: auranın neyin etrafında olduğu anlaşılsın
      ctx.globalAlpha = owned ? 0.30 : 0.16;
      ctx.fillStyle = '#fff3d6'; ctx.beginPath(); ctx.arc(x + acw / 2, ay + 44, 7, 0, TAU); ctx.fill();
      ctx.globalAlpha = 1;
      ctx.textAlign = 'center';
      ctx.fillStyle = owned ? '#eaf1ff' : '#7f93b8'; ctx.font = '600 13px system-ui';
      ctx.fillText(sh.name, x + acw / 2, ay + 86);
      ctx.fillStyle = on ? '#7bffce' : owned ? '#7f93b8' : '#ffb347'; ctx.font = '600 11px system-ui';
      ctx.fillText(on ? tr('selected') : owned ? tr('owned') : sh.price + ' ' + tr('gold'), x + acw / 2, ay + 106);
      ctx.textAlign = 'left';
      uiButtons.push({ x, y: ay, w: acw, h: ach, id: 'shape', data: sh.id });
    }

    // ── SAĞ ALT: RENK. Örneklikler seçili AURAYI o renkte gösterir, yani rengin
    // ne yapacağı satın almadan önce görünür.
    const ry = ay + ach + 26;
    ctx.fillStyle = '#ffe9a8'; ctx.font = '700 16px system-ui';
    ctx.fillText(tr('Color'), gx, ry);
    ctx.fillStyle = '#7f93b8'; ctx.font = '400 11px system-ui';
    ctx.fillText(tr('Colors your aura, trail and particles.'), gx + 58, ry);
    const rcw = (gw - 5 * 8) / 6, rch = 96, ry2 = ry + 12;
    for (let i = 0; i < COLORS.length; i++) {
      const c = COLORS[i], x = gx + i * (rcw + 8);
      const owned = meta.colors.includes(c.c), on = meta.skin.color === c.c;
      const hover = mx >= x && mx <= x + rcw && my >= ry2 && my <= ry2 + rch;
      ctx.fillStyle = on ? 'rgba(48,34,24,0.95)' : hover ? 'rgba(36,30,26,0.95)' : 'rgba(255,255,255,0.045)';
      roundRect(x, ry2, rcw, rch, 12); ctx.fill();
      if (on || hover) {
        ctx.strokeStyle = c.c; ctx.globalAlpha = on ? 0.95 : 0.45; ctx.lineWidth = 2;
        roundRect(x, ry2, rcw, rch, 12); ctx.stroke(); ctx.globalAlpha = 1;
      }
      // SEÇİLİ AURA bu renkte — düz bir daire yerine gerçek önizleme
      drawAura(x + rcw / 2, ry2 + 32, 15, meta.skin.shape, owned ? c.c : '#5a6b8c', menuT, 0, 0);
      ctx.globalCompositeOperation = 'source-over';
      ctx.textAlign = 'center';
      ctx.fillStyle = owned ? '#eaf1ff' : '#7f93b8'; ctx.font = '600 11px system-ui';
      // KART 83 PX GENISLIGINDE. 'Classic Gold' sigiyor ama Rusca karsiligi
      // 'Классическое золото' ~105 px ve YAN KARTIN uzerine tasiyordu.
      // Iki satira kadar sarilir, gerekirse punto kuculur.
      wrapFit(c.name, x + rcw / 2, ry2 + 58, rcw - 6, 26, 11, 1.18);
      ctx.fillStyle = on ? '#7bffce' : owned ? '#7f93b8' : '#ffb347'; ctx.font = '600 10px system-ui';
      ctx.fillText(on ? tr('selected') : owned ? tr('owned') : c.price + ' ' + tr('gold'), x + rcw / 2, ry2 + 82);
      ctx.textAlign = 'left';
      uiButtons.push({ x, y: ry2, w: rcw, h: rch, id: 'color', data: c.c });
    }
  }

  function drawCharSel() {
    const { px, py, pw, ph } = panel('CHOOSE YOUR CHARACTER');
    ctx.textAlign = 'center'; ctx.fillStyle = '#b9b2a8'; ctx.font = '500 13px system-ui';
    ctx.fillText('Pick a character and PLAY. Difficulty rises over time \u2014 survive as long as you can.', W / 2, py + 66);
    ctx.textAlign = 'left';
    // Wide cards with large portraits. Heights are PROPORTIONAL to the panel so the
    // bottom never ends up empty on taller windows.
    const availH = ph - 100;
    const gapC = 14, cw2 = (pw - 60 - gapC * 4) / 5;
    // KART YUKSEKLIGI KUCULDU, ALT PANEL BUYUDU.
    // Eskiden her kartin icinde 3 satirlik bir aciklama paragrafi vardi: 152 px
    // genislikte, 12 punto, ve altinda 'select' satiri. Ceviriler uzayinca (RU/PT)
    // ya da pencere 1024x700'e inince paragrafin son satiri o satirin UZERINE
    // biniyordu. Aciklama zaten SECILI KARAKTER panelinde tam genislikte duruyor;
    // kartta portre + ad + rol + durum kaliyor, okunakli ve carpismasi imkansiz.
    const chh = clamp(availH * 0.52, 220, 340);
    const detailH = Math.max(150, availH - chh - 18);
    for (let i = 0; i < CHARS.length; i++) {
      const c = CHARS[i], x = px + 30 + i * (cw2 + gapC), y = py + 84;
      const owned = meta.chars.includes(c.id), on = meta.selChar === c.id;
      const hover = mx >= x && mx <= x + cw2 && my >= y && my <= y + chh;
      cardBg(x, y, cw2, chh, on ? c.icon : hover ? c.icon : '#3a3128', on || hover, 14);
      if (on) {
        ctx.fillStyle = c.icon; ctx.globalAlpha = 0.9;
        roundRect(x + cw2 * 0.22, y - 3, cw2 * 0.56, 5, 3); ctx.fill(); ctx.globalAlpha = 1;
      }
      // Character select prefers the ARMED portrait '<id>_portre.png'; falls back to the
      // weaponless in-game sprite. In game the weapon is drawn by code.
      const cfr = curFrame(c.id + '_portre', menuT + i * 0.4) || curFrame(c.id, menuT + i * 0.4);
      const cxp = x + cw2 / 2, cyp = y + 78;
      ctx.globalCompositeOperation = 'lighter';
      glow(cxp, cyp + 26, 26, owned ? c.icon : '#5a6b8c', hover ? 0.16 : 0.10);
      ctx.globalCompositeOperation = 'source-over';
      if (cfr) {
        const im = cfr.im, asp = im.width / im.height;
        const bh = 122 + (hover ? 8 : 0), bw = bh * asp;
        const sg = ctx.createRadialGradient(cxp, cyp + bh * 0.44, 0, cxp, cyp + bh * 0.44, bh * 0.36);
        sg.addColorStop(0, 'rgba(0,0,0,0.55)'); sg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = sg;
        ctx.beginPath(); ctx.ellipse(cxp, cyp + bh * 0.44, bh * 0.36, bh * 0.09, 0, 0, TAU); ctx.fill();
        ctx.globalAlpha = owned ? 1 : 0.32;
        const bob = Math.sin(menuT * 3 + i) * 3, sc = 1 + Math.sin(menuT * 3.4 + i) * 0.04;
        ctx.save(); ctx.translate(cxp, cyp + bob); ctx.scale(sc, 2 - sc);
        try { ctx.drawImage(im, -bw / 2, -bh / 2, bw, bh); } catch (e) {}
        ctx.restore();
        ctx.globalAlpha = 1;
      } else {
        drawPlayerShape(cxp, cyp, 24 + (hover ? 2 : 0), { shape: 'ember', color: owned ? c.icon : '#5a6b8c' }, menuT + i, 0, 0, cxp + 60, cyp, c.atk);
      }
      ctx.textAlign = 'center';
      ctx.fillStyle = owned ? '#fff' : '#7f93b8'; ctx.font = '19px ' + HF;
      ctx.fillText(c.name, cxp, y + 172);
      const rol = { spark: 'RANGED', arrow: 'RANGED', sword: 'MELEE', punch: 'MELEE', orb: 'SUPPORT' }[c.atk] || '';
      ctx.fillStyle = c.icon; ctx.globalAlpha = 0.85; ctx.font = '600 10px system-ui';
      ctx.fillText(rol, cxp, y + 190); ctx.globalAlpha = 1;
      ctx.font = '600 12px system-ui';
      if (owned) { ctx.fillStyle = on ? c.icon : '#7bffce'; ctx.fillText(on ? '\u25CF SELECTED' : 'select', cxp, y + chh - 20); }
      else { ctx.fillStyle = '#ffb347'; ctx.fillText('Best Lv' + c.unlock.lvl + ' / ' + c.unlock.gold + ' gold', cxp, y + chh - 20); }
      ctx.textAlign = 'left';
      uiButtons.push({ x, y, w: cw2, h: chh, id: 'charpick', data: c.id });
    }

    // Selected-character panel: fills the space below the cards and makes class
    // differences readable. Left = identity + PLAY, middle = stats, right = your record.
    const sel = charDef(), m2 = sel.mods || {};
    const dy = py + 84 + chh + 18;
    panelBg(px + 30, dy, pw - 60, detailH, 12);
    ctx.textAlign = 'left';
    ctx.fillStyle = sel.icon; ctx.font = '18px ' + HF;
    ctx.fillText(sel.name.toUpperCase(), px + 52, dy + 30);
    ctx.fillStyle = '#8a8078'; ctx.font = '400 13px system-ui';
    // Yukseklik SINIRLI: uzun ceviriler PLAY tusunun uzerine inmesin.
    wrapFit(sel.desc, px + 52, dy + 54, 300, Math.max(34, detailH - 132), 13, 1.32);
    button(px + 52, dy + detailH - 66, 250, 52, 'PLAY  (Enter)', 'charstart');

    const bars = [
      ['DAMAGE', m2.dmg || 1],
      ['FIRE RATE', 1 / (m2.rate || 1)],
      ['HEALTH', (m2.hp || 100) / 100],
      ['MOVE SPEED', m2.spd || 1],
      ['SUSTAIN', 1 + (m2.regen || 0) * 0.35 + (m2.ls || 0) * 6]
    ];
    // ETIKET SUTUNU CEVIRIYE GORE GENISLER. Sabit 86 px idi: Rusca
    // 'СКОРОСТРЕЛЬНОСТЬ' ~100 px ve yazi cubugun ALTINA giriyordu. Cubuk da
    // buna gore kisaltiliyor ki sagdaki 'REKOR SKOR' sutununa girmesin.
    const bx3 = px + 380, sagRez = 120;
    ctx.font = '600 10px system-ui';
    let etW = 0;
    for (const b of bars) etW = Math.max(etW, ctx.measureText(tr(b[0])).width);
    const lblW = clamp(etW + 12, 86, 170);
    const bw3 = clamp(px + pw - 52 - sagRez - (bx3 + lblW), 100, 260);
    const barGap = clamp((detailH - 46) / bars.length, 20, 34);
    for (let i = 0; i < bars.length; i++) {
      const lbl = bars[i][0], v = bars[i][1], yy = dy + 26 + i * barGap;
      ctx.fillStyle = '#8a8078'; ctx.font = '600 10px system-ui';
      ctx.fillText(lbl, bx3, yy + 8);
      ctx.fillStyle = 'rgba(255,255,255,0.07)'; roundRect(bx3 + lblW, yy, bw3, 8, 4); ctx.fill();
      // ÖLÇEK: 1.0 = ortalama = çubuğun YARISI. Eski eşleme (v-0.55)/1.4 ile
      // ortalama değer %32'ye düşüyordu: oyunun ilk ekranında, başlangıç karakteri
      // Ember'in BEŞ çubuğu da üçte birde duruyor ve "dengeli" yerine "her şeyde
      // zayıf" gibi okunuyordu. Blademaster'ın ateş hızı da tabana yapışıp
      // tamamen boş görünüyordu.
      const f = clamp(v * 0.5, 0.08, 1);
      ctx.fillStyle = sel.icon; ctx.globalAlpha = 0.85;
      roundRect(bx3 + lblW, yy, bw3 * f, 8, 4); ctx.fill(); ctx.globalAlpha = 1;
    }

    const cs2 = meta.charStats[sel.id];
    ctx.textAlign = 'right';
    ctx.fillStyle = '#7f93b8'; ctx.font = '600 10px system-ui';
    ctx.fillText('BEST SCORE', px + pw - 52, dy + 34);
    ctx.fillStyle = THEME.acc2; ctx.font = '30px ' + HF;
    ctx.fillText(cs2 ? '' + cs2.best : '\u2014', px + pw - 52, dy + 70);
    ctx.fillStyle = '#7f93b8'; ctx.font = '400 11px system-ui';
    ctx.fillText(cs2 ? cs2.games + ' runs played' : 'never played', px + pw - 52, dy + 92);
    ctx.textAlign = 'left';
  }

  // ── KALICI GÜÇLENDİRMELER: altınla alınan, HER KOŞUDA geçerli kalıcı güç.
  // Megabonk/VS'te oyuncuyu tutan asıl döngü bu: öldün ama hesabın güçlendi.
  // Ilk acilis dil secimi. Bilerek sade: logo + dort buyuk buton.
  // Metinler burada CEVRILMEZ (kullanici henuz dil secmedi) - her dilin kendi adi yazar.
  function drawLangPick() {
    ctx.fillStyle = '#05060a'; ctx.fillRect(0, 0, W, H);
    if (IMG.bg) { try { ctx.globalAlpha = 0.5; ctx.drawImage(IMG.bg, 0, 0, W, H); ctx.globalAlpha = 1; } catch (e) {} }
    const cy = H * 0.34;
    if (IMG.logo) {
      const im = IMG.logo, sc = Math.min(1, (W * 0.34) / im.width);
      try { ctx.drawImage(im, W / 2 - im.width * sc / 2, cy - 150 - im.height * sc / 2, im.width * sc, im.height * sc); } catch (e) {}
    } else {
      ctx.textAlign = 'center'; ctx.fillStyle = THEME.acc2; ctx.font = '54px ' + HF;
      ctx.fillText('EMBER', W / 2, cy - 140);
    }
    ctx.textAlign = 'center';
    ctx.fillStyle = '#eaf1ff'; ctx.font = '22px ' + HF;
    ctx.fillText('SELECT LANGUAGE', W / 2, cy - 30);
    ctx.fillStyle = '#7f93b8'; ctx.font = '400 13px system-ui';
    // IPUCU ILK TUS SIRASINA DEGIYORDU: yazi cy-4'te, ilk tusun ust kenari
    // cy+... hesabiyla ~3 px asagida kaliyor ve alt uzantilar ('ğ','y') tusun
    // cercevesine giriyordu. Oyunun GORDUGU ILK ekran; nefes payi acildi.
    ctx.fillText('You can change this any time in Settings.', W / 2, cy - 12);
    ctx.textAlign = 'left';
    // Izgara dil SAYISINA gore: 4 dilde 2 sutun guzel duruyordu, 10 dilde 5 satir
    // olup panelin disina tasiyordu. Sutun sayisi ve tus boyu birlikte ayarlaniyor.
    const cols = LANGS.length > 6 ? 3 : 2;
    const bw4 = cols === 3 ? 180 : 220, bh4 = LANGS.length > 6 ? 44 : 54, gap4 = 14;
    const totalW = cols * bw4 + (cols - 1) * gap4;
    const satir = Math.ceil(LANGS.length / cols);
    const basY = cy + 28 - (satir > 3 ? (satir - 3) * (bh4 + gap4) / 2 : 0);
    for (let i = 0; i < LANGS.length; i++) {
      const lg = LANGS[i];
      // EKSIK SON SATIR ORTALANIR. 10 dil 3 sutunda 3+3+3+1 diziliyor ve son
      // satirdaki tek tus SOLA yapisik kaliyordu — hem de bu, oyuncunun gordugu
      // ILK ekran.
      const satirNo = Math.floor(i / cols);
      const buSatir = Math.min(cols, LANGS.length - satirNo * cols);
      const kaydir = (cols - buSatir) * (bw4 + gap4) / 2;
      const bx4 = W / 2 - totalW / 2 + kaydir + (i % cols) * (bw4 + gap4);
      const by4 = basY + satirNo * (bh4 + gap4);
      button(bx4, by4, bw4, bh4, lg.name, 'langpick', lg.id, lg.id === 'en' ? '#ffb347' : '#9fb2d6');
    }
  }

  // Kalici guclerin PNG ikonlari: perk id -> mevcut sprite adi.
  const PERK_ICON = {
    p_hp: 'shell', p_dmg: 'damage', p_spd: 'swift', p_rate: 'firerate', p_gold: 'greed',
    p_xp: 'wisdom', p_armor: 'thorns', p_luck: 'luck', p_reroll: 'sdust', p_revive: 'phoenix'
  };
  function drawPerks() {
    // SUTUN SAYISI GENISLIGE UYAR (kullanici: 'hic responsive yapmamissin').
    // Dar pencerede 5 sutun kartlari okunmaz hale getiriyordu.
    const cols = pwTahmin() >= 800 ? 5 : 4, gap = 12, chh = 148;
    const satir = Math.ceil(PERKS.length / cols);
    const { px, py, pw } = panel('PERMANENT UPGRADES', 104 + satir * (chh + gap) + 106);
    const cw2 = (pw - 56 - gap * (cols - 1)) / cols;

    // ── TOPLAM ILERLEME: kac seviye alinmis, ne kadar kaldi
    let alinan = 0, tumu = 0;
    for (const pk of PERKS) { alinan += perkOwned(pk.id); tumu += pk.max; }
    const bw2 = Math.min(420, pw - 160), bx2 = (W - bw2) / 2;
    ctx.fillStyle = 'rgba(255,255,255,0.08)'; roundRect(bx2, py + 58, bw2, 8, 4); ctx.fill();
    ctx.fillStyle = '#ffd700'; ctx.globalAlpha = 0.85;
    roundRect(bx2, py + 58, bw2 * (alinan / Math.max(1, tumu)), 8, 4); ctx.fill(); ctx.globalAlpha = 1;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#9fb2d6'; ctx.font = '600 12px system-ui';
    ctx.fillText(alinan + ' / ' + tumu, W / 2, py + 82);
    ctx.fillStyle = '#7f93b8'; ctx.font = '400 11px system-ui';
    ctx.fillText('Buy permanent power with gold \u2014 every run starts with it. It is never lost on death.', W / 2, py + 98);
    ctx.textAlign = 'left';

    for (let i = 0; i < PERKS.length; i++) {
      const pk = PERKS[i];
      // Eksik son satir ortalanir (dar pencerede 4 sutun olunca 10 kalici guc
      // 4+4+2 diziliyor ve son satirin sagi bos kaliyordu).
      const satirNo = Math.floor(i / cols);
      const buSatir = Math.min(cols, PERKS.length - satirNo * cols);
      const kaydir = (cols - buSatir) * (cw2 + gap) / 2;
      const x = px + 28 + kaydir + (i % cols) * (cw2 + gap), y = py + 116 + satirNo * (chh + gap);
      const lvl = perkOwned(pk.id), maxed = lvl >= pk.max, cost = perkCost(pk);
      const afford = meta.gold >= cost;
      const hover = mx >= x && mx <= x + cw2 && my >= y && my <= y + chh;
      cardBg(x, y, cw2, chh, maxed ? '#ffd700' : pk.color, hover && !maxed, 12);
      // IKON: renkli parilti yerine gercek PNG (kart secim ekraniyla ayni dil)
      ctx.globalCompositeOperation = 'lighter';
      glow(x + cw2 / 2, y + 34, 15, pk.color, maxed ? 0.55 : 0.3);
      ctx.globalCompositeOperation = 'source-over';
      drawSpriteIcon(PERK_ICON[pk.id] || pk.id, x + cw2 / 2, y + 34, 17, pk.color);
      ctx.textAlign = 'center';
      ctx.fillStyle = maxed ? '#ffe9a8' : '#fff'; ctx.font = '14px ' + HF;
      ctx.fillText(pk.name, x + cw2 / 2, y + 72);
      ctx.fillStyle = '#b9b2a8'; ctx.font = '500 11px system-ui';
      wrapFit(pk.desc, x + cw2 / 2, y + 88, cw2 - 20, 30, 11, 1.25);   // textAlign center: MERKEZ x verilmeli
      // SEVIYE CUBUGU: minicik noktalar yerine segmentli cubuk
      const sw = cw2 - 28, sx = x + 14, sy = y + chh - 46;
      const seg = (sw - (pk.max - 1) * 3) / pk.max;
      for (let d = 0; d < pk.max; d++) {
        ctx.fillStyle = d < lvl ? pk.color : 'rgba(255,255,255,0.12)';
        ctx.globalAlpha = d < lvl ? 0.95 : 1;
        roundRect(sx + d * (seg + 3), sy, seg, 5, 2); ctx.fill(); ctx.globalAlpha = 1;
      }
      ctx.font = '600 11px system-ui';
      if (maxed) { ctx.fillStyle = '#ffd700'; ctx.fillText('MAX  (Lv ' + lvl + ')', x + cw2 / 2, y + chh - 20); }
      else {
        ctx.fillStyle = afford ? '#ffd700' : '#8a7a6a';
        ctx.fillText(cost + ' ' + tr('gold'), x + cw2 / 2, y + chh - 20);
        uiButtons.push({ x, y, w: cw2, h: chh, id: 'buyperk', data: pk.id });
      }
      ctx.textAlign = 'left';
    }

    const fy2 = py + 116 + satir * (chh + gap) + 8;
    ctx.textAlign = 'center'; ctx.fillStyle = '#7f93b8'; ctx.font = '400 11px system-ui';
    ctx.fillText('Gold comes from enemies, monoliths and whatever run gold is left when you die.', W / 2, fy2);
    ctx.textAlign = 'left';
    button(W / 2 - 160, fy2 + 14, 320, 38,
      meta.perksOff ? '\u2A2F  PERMANENT UPGRADES OFF \u2014 turn on' : '\u2713  PERMANENT UPGRADES ON \u2014 turn off',
      'perkstoggle', null, meta.perksOff ? '#ff8a5a' : '#7bffce');
    ctx.textAlign = 'center'; ctx.fillStyle = '#7f93b8'; ctx.font = '400 11px system-ui';
    ctx.fillText(meta.perksOff
      ? 'While off, no permanent upgrade applies \u2014 pure difficulty. Your purchases are kept.'
      : 'You can switch this off to play from scratch with no permanent advantage.', W / 2, fy2 + 68);
    ctx.textAlign = 'left';
  }

  function drawGuide() {
    // TARANABILIR DUZEN. Eski rehber iki sutun paragraftı: metin ic ice giriyor,
    // altta kocaman bosluk kaliyordu. Artik 6 bilgi karti + dusman seridi +
    // olay cipleri var; hepsi ayni ceviri anahtarlarini kullaniyor.
    const { px, py, pw, ph } = panel('GUIDE', 566);
    const ic = pw - 80, gx = px + 40;

    // ETIKET GENISLIGI CEVIRIDEN OLCULUR. Sabit paylar (52/86/110 px) Ingilizce
    // etiketlere gore secilmisti; 'OBJETIVO' / 'OBJECTIF' / 'СОБЫТИЯ ЗАБЕГА'
    // daha genis ve yanlarindaki metnin uzerine biniyordu.
    const etiket = (t, x, y, col) => {
      ctx.fillStyle = col; ctx.font = '13px ' + HF;
      ctx.fillText(t, x, y);
      return x + ctx.measureText(tr(t)).width + 16;
    };

    // ── AMAC: tek paragraf, panelin tam genisliginde
    const ax = etiket(tr('GOAL'), gx, py + 80, '#ffd700');
    ctx.fillStyle = '#b9b2a8'; ctx.font = '500 12px system-ui';
    wrapFit('There is no victory — the run is endless. Your only score is the TIMER AT THE TOP. Difficulty scales with TIME, not level; after minute 8 it steps up every single minute. Death is inevitable — the question is how long you delay it.',
      ax, py + 72, gx + ic - ax, 32, 11, 1.2);

    // ── 6 BILGI KARTI (3 sutun x 2 satir)
    const kart = [
      ['XP', 'Enemies drop green embers. Collect them, level up, then pick one of 3 cards. Press R to reroll (costs gold).', '#7bffce', 'xp'],
      ['MAGNET', 'EVERYTHING on the ground (XP, gold, hearts, chests, items, power-ups) flows to you automatically. You never have to walk over it.', '#7bffce', 'magnet'],
      ['COMBO', 'Back-to-back kills multiply your score. The longer you avoid damage, the more damage you deal.', '#7bffce', 'crit'],
      ['ITEMS', '3 slots, each up to Lv5, and only for this run. With full slots you get 3 SKIPS \u2014 then the loadout locks.', '#bfe4ff', 'fheart'],
      ['ABILITIES', 'Q and E. Unlock them with gold in the Abilities menu, then bind them.', '#bfe4ff', 'shock'],
      ['POWER-UPS', 'Instant pickups: magnet, gold rain, rage, haste, invincibility, ash storm. Freeze is very rare and only freezes enemies already on screen.', '#bfe4ff', 'nova']
    ];
    const kw = (ic - 2 * 10) / 3, kh = 104;   // 88 px cok kisaydi: aciklamalar her dilde kartin disina tasiyordu
    for (let i = 0; i < kart.length; i++) {
      const k = kart[i];
      const x = gx + (i % 3) * (kw + 8), y = py + 116 + Math.floor(i / 3) * (kh + 8);
      ctx.fillStyle = 'rgba(255,255,255,0.035)'; roundRect(x, y, kw, kh, 10); ctx.fill();
      ctx.strokeStyle = k[2]; ctx.globalAlpha = 0.22; ctx.lineWidth = 1;
      roundRect(x, y, kw, kh, 10); ctx.stroke(); ctx.globalAlpha = 1;
      drawSpriteIcon(k[3], x + 22, y + 22, 11, k[2]);
      ctx.fillStyle = k[2]; ctx.font = '12px ' + HF;
      ctx.fillText(tr(k[0]), x + 40, y + 26);
      ctx.fillStyle = '#8e857c'; ctx.font = '400 11px system-ui';
      wrapFit(k[1], x + 12, y + 44, kw - 24, kh - 52, 11, 1.24);
    }

    // ── DUSMAN SERIDI
    const ey = py + 116 + 2 * (kh + 8) + 4;
    const ex2 = etiket(tr('ENEMIES'), gx, ey, '#ff5a4a');
    ctx.strokeStyle = '#ff5a4a'; ctx.globalAlpha = 0.25; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(ex2, ey - 4); ctx.lineTo(gx + ic, ey - 4); ctx.stroke(); ctx.globalAlpha = 1;
    const en = [['chaser', '#6f9dff', 'Shade', 'chases'], ['brute', '#b388ff', 'Golem', 'heavy'],
                // Ad oyunun kendi duyurusuyla AYNI olmali: sahnede 'NEW THREAT:
                // JUGGERNAUT' yaziyor, rehberde 'Crusher' yaziyordu.
                ['juggernaut', '#ff5a4a', 'Juggernaut', 'huge tank'], ['elite', '#d5a0ff', 'Elite', 'rich loot'],
                ['wraith', '#8fd8ff', 'Wraith', '8 min+'], ['reaper', '#ff3a6a', 'Reaper', '12 min+']];
    const ew = ic / en.length;
    for (let i = 0; i < en.length; i++) {
      const cx2 = gx + ew * (i + 0.5);
      drawSpriteIcon(en[i][0], cx2, ey + 30, 16, en[i][1]);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#eaf1ff'; ctx.font = '600 11px system-ui';
      ctx.fillText(en[i][2], cx2, ey + 58);
      ctx.fillStyle = en[i][1]; ctx.font = '500 10px system-ui';
      ctx.fillText(tr(en[i][3]), cx2, ey + 72);
      ctx.textAlign = 'left';
    }

    // ── KOSU OLAYLARI: kisa cipler (ayrinti oyunun kendisinde)
    const oy = ey + 94;   // dusman seridi ile OLAYLAR basligi arasinda nefes payi
    const ox2 = etiket(tr('RUN EVENTS'), gx, oy, '#ffb347');
    ctx.strokeStyle = '#ffb347'; ctx.globalAlpha = 0.25; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(ox2, oy - 4); ctx.lineTo(gx + ic, oy - 4); ctx.stroke(); ctx.globalAlpha = 1;
    const cip = [
      [tr('BOSS'), tr('0-8 min'), '#ff5a4a'],
      [tr('LETHAL PHASE'), tr('8 min+'), '#8fd8ff'],
      ['Reaper', tr('12 min+'), '#ff3a6a'],
      [tr('MERCHANT'), tr('Appears mid-run.'), '#ffd700'],
      [tr('MONOLITH'), tr('Break it for items and gold.'), '#c8b89a'],
      [tr('CHALLENGE'), '1:30 / 4:30 / 7:30', '#ff6ad5']
    ];
    const cw3 = (ic - 2 * 10) / 3;
    for (let i = 0; i < cip.length; i++) {
      const x = gx + (i % 3) * (cw3 + 10), y = oy + 12 + Math.floor(i / 3) * 30;
      ctx.fillStyle = 'rgba(255,255,255,0.03)'; roundRect(x, y, cw3, 28, 8); ctx.fill();
      ctx.fillStyle = cip[i][2]; ctx.globalAlpha = 0.9;
      roundRect(x, y + 6, 3, 16, 1.5); ctx.fill(); ctx.globalAlpha = 1;
      ctx.fillStyle = '#eaf1ff'; ctx.font = '600 11px system-ui';
      ctx.fillText(cip[i][0], x + 12, y + 18);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#8e857c'; ctx.font = '400 10px system-ui';
      ctx.fillText(cip[i][1], x + cw3 - 10, y + 18);
      ctx.textAlign = 'left';
    }

    // ── KONTROLLER
    const ky = oy + 12 + 2 * 30 + 18;
    const kx2 = etiket(tr('CONTROLS'), gx, ky, '#7bd8ff');
    ctx.fillStyle = '#b9b2a8'; ctx.font = '500 11px system-ui';
    // TAB ipucu kontrol satirinin BASINA eklendi: ayri satir panelden tasiyordu.
    wrapFit(tr('Tab — open BUILD') + '  ·  ' + tr('WASD move  ·  auto fire  ·  Q/E abilities  ·  R reroll cards  ·  M mute  ·  hold L to abandon the run. The game NEVER pauses.'),
      kx2, ky - 9, gx + ic - kx2, 30, 11, 1.2);
  }

  // İTEM DEĞİŞİMİ — baştan tasarlandı: ne olduğu, ne kazanıp ne kaybedeceğin açıkça yazar.
  function drawItemSwap() {
    ctx.fillStyle = 'rgba(4,5,9,0.86)'; ctx.fillRect(0, 0, W, H);
    const nd = ITEM_DEFS[pendingItem];
    if (!nd) return;
    ctx.textAlign = 'center';
    // BASLANGIC YUKSEKLIGI SURE PANOSUNUN ALTINDAN. Olumcul evrede HUD'daki saat
    // buyuyup y=14..100 arasini kapliyor; sabit H*0.16 (720p'de 115) basligi tam
    // skorun uzerine getiriyordu. Magaza ekrani da ayni kaynagi kullaniyor.
    const ust = Math.max(H * 0.16, bossBarTop() + 34);
    ctx.fillStyle = '#ffb347'; ctx.font = '30px ' + HF;
    ctx.fillText('NEW ITEM FOUND', W / 2, ust);
    ctx.fillStyle = '#c7d3ea'; ctx.font = '400 14px system-ui';
    ctx.fillText('You can carry 3 items and all slots are full. Drop one to take this.', W / 2, ust + 26);

    // YENİ item kartı (büyük, ortada üstte)
    const nw = 300, nx = W / 2 - nw / 2, ny = ust + 42;
    cardBg(nx, ny, nw, 96, nd.color, true, 12);
    ctx.globalCompositeOperation = 'lighter'; glow(nx + 46, ny + 48, 22, nd.color, 0.55); ctx.globalCompositeOperation = 'source-over';
    drawItemIcon(pendingItem, nx + 46, ny + 48, 20);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#fff'; ctx.font = '17px ' + HF;
    ctx.fillText(nd.name, nx + 78, ny + 38);
    ctx.fillStyle = '#7bffce'; ctx.font = '11px ' + HF;
    ctx.fillText('NEW  \u00B7  Lv 1', nx + 78, ny + 56);
    ctx.fillStyle = '#c7d3ea'; ctx.font = '400 12px system-ui';
    wrapText(nd.desc, nx + 78, ny + 76, nw - 92, 15);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd27a'; ctx.font = '15px ' + HF;
    ctx.fillText('\u25BC  WHICH ONE DO YOU DROP?  \u25BC', W / 2, ny + 130);

    // Mevcut 3 item — yan yana. Ne bıraktığını bilerek seçebilmek için her kartta
    // itemin AÇIKLAMASI da var (eskiden sadece isim + seviye vardı, körlemesine seçiliyordu).
    const cw = 210, gap = 16, ch2 = 196, total = runItems.length * cw + (runItems.length - 1) * gap;
    const x0 = (W - total) / 2, y0 = ny + 150;
    for (let i = 0; i < runItems.length; i++) {
      const it = runItems[i], d = ITEM_DEFS[it.id];
      const x = x0 + i * (cw + gap);
      const hover = mx >= x && mx <= x + cw && my >= y0 && my <= y0 + ch2;
      cardBg(x, y0, cw, ch2, hover ? '#ff5a5a' : d.color, hover, 12);
      ctx.globalCompositeOperation = 'lighter'; glow(x + cw / 2, y0 + 42, 20, d.color, hover ? 0.35 : 0.5); ctx.globalCompositeOperation = 'source-over';
      drawItemIcon(it.id, x + cw / 2, y0 + 42, 20);
      ctx.fillStyle = hover ? '#ffb3b3' : '#fff'; ctx.font = '15px ' + HF;
      ctx.fillText(d.name, x + cw / 2, y0 + 84);
      ctx.fillStyle = d.color; ctx.font = '11px ' + HF;
      ctx.fillText('Currently Lv ' + it.lvl, x + cw / 2, y0 + 102);
      ctx.fillStyle = hover ? '#e8c9c9' : '#c7d3ea'; ctx.font = '400 12px system-ui';
      wrapText(d.desc, x + cw / 2, y0 + 124, cw - 26, 15);
      ctx.fillStyle = hover ? '#ff8a8a' : '#7f93b8'; ctx.font = '12px ' + HF;
      ctx.fillText(hover ? '\u2716 DROP THIS  [' + (i + 1) + ']' : 'click to drop [' + (i + 1) + ']', x + cw / 2, y0 + ch2 - 16);
      uiButtons.push({ x, y: y0, w: cw, h: ch2, id: 'swap', data: i });
    }
    ctx.textAlign = 'left';
    // vazgeç seçeneği — ne olacağı açıkça yazıyor
    button(W / 2 - 175, y0 + ch2 + 22, 350, 44, 'Skip \u2014 leave the new item, gain +25 gold  [0]', 'swapskip', null, '#9fb2d6');
  }

  // ── MEYDAN OKUMA ekranı: net risk/ödül anlatımı, iki büyük seçenek
  function drawChallenge() {
    ctx.fillStyle = 'rgba(4,5,9,0.88)'; ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    // BLOK DIKEYDE ORTALANIR VE KENDI CERCEVESI VAR.
    // Eskiden icerik ekranin ust %60'inda duruyor, alt yari tamamen bos
    // kaliyordu: dramatik olmasi gereken bir an bosluga asilmis bir yazi
    // gibi goruluyordu. Diger modallar (magaza, build, item takasi) cerceveli;
    // bu da ayni dile getirildi.
    const govdeUst = -60, govdeAlt = 250;              // icerigin cy'ye gore sinirlari
    const cy = Math.round((H - (govdeAlt + govdeUst)) / 2 - govdeUst);
    const cw4 = Math.min(760, W - 80);
    panelBg(W / 2 - cw4 / 2, cy + govdeUst, cw4, govdeAlt - govdeUst, 16);
    ctx.globalCompositeOperation = 'lighter';
    glow(W / 2, cy - 34, 40, '#ff6ad5', 0.22);
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#ff6ad5'; ctx.font = '34px ' + HF;
    ctx.fillText('\u2694  CHALLENGE', W / 2, cy);
    ctx.fillStyle = '#eaf1ff'; ctx.font = '400 15px system-ui';
    wrapText('Accept and enemy spawns double for the rest of this run \u2014 and bosses arrive in PAIRS.',
      W / 2, cy + 34, Math.min(720, W - 120), 22);
    ctx.fillStyle = '#7bffce'; ctx.font = '400 14px system-ui';
    ctx.fillText('More enemies = more XP, gold and loot. But surviving gets much harder.', W / 2, cy + 84);
    if (challengeMul > 1) {
      ctx.fillStyle = '#ffd700'; ctx.font = '13px ' + HF;
      ctx.fillText('ALREADY ACCEPTED \u2014 accepting again doubles it further', W / 2, cy + 110);
    }
    ctx.textAlign = 'left';
    const bw2 = 260, gap = 26;
    button(W / 2 - bw2 - gap / 2, cy + 140, bw2, 56, '\u2694  ACCEPT  [1]', 'chaccept', null, '#ff6ad5');
    button(W / 2 + gap / 2, cy + 140, bw2, 56, 'Decline  [2]', 'chdecline', null, '#9fb2d6');
    ctx.textAlign = 'center';
    ctx.fillStyle = '#7f93b8'; ctx.font = '400 12px system-ui';
    ctx.fillText('This altar appears three times per run (1:30, 4:30 and 7:30).', W / 2, cy + 226);
    ctx.textAlign = 'left';
  }

  function drawShop() {
    ctx.fillStyle = 'rgba(5,6,10,0.8)'; ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    // Ekranin ne oldugu bir bakista okunsun: ustte STORE rozeti, altinda tuccar adi.
    // KONUM: üstteki SÜRE panosu ölümcül evrede y=14..88 arasını kaplıyor; rozet
    // sabit y=40'tayken tam saatin üstüne biniyor ve iki yazı da okunmaz hâle
    // geliyordu. Blok artık süre panosunun ALTINDAN başlıyor (bossBarTop() ile
    // aynı kaynak, böylece ikisi birlikte kayar).
    const ust = bossBarTop();
    {
      const et = tr('STORE');
      ctx.font = '15px ' + HF;
      const bw = ctx.measureText(et).width + 44, bx = (W - bw) / 2, by = ust + 6;
      ctx.fillStyle = 'rgba(255,215,0,0.12)'; notchRect(bx, by, bw, 30, 8); ctx.fill();
      ctx.strokeStyle = '#ffd700'; ctx.globalAlpha = 0.55; ctx.lineWidth = 1.4;
      notchRect(bx, by, bw, 30, 8); ctx.stroke(); ctx.globalAlpha = 1;
      ctx.fillStyle = '#ffd700'; ctx.textBaseline = 'middle';
      ctx.fillText(et, W / 2, by + 16); ctx.textBaseline = 'alphabetic';
    }
    ctx.fillStyle = '#ffd700'; ctx.font = '30px ' + HF;
    ctx.fillText('🛒 WANDERING MERCHANT', W / 2, ust + 70);
    ctx.fillStyle = '#9fb2d6'; ctx.font = '13px ' + HF;
    ctx.fillText('SPEND RUN GOLD \u2014 WHATEVER IS LEFT IS BANKED WHEN THE RUN ENDS', W / 2, ust + 94);
    ctx.fillStyle = '#ffd700'; ctx.font = '22px ' + HF;
    ctx.fillText(goldRun + ' GOLD', W / 2, ust + 124);
    ctx.textAlign = 'left';
    const cw = Math.min(210, (W - 120) / 4), gap = 20, ch = 230;
    const total = shopItems.length * cw + (shopItems.length - 1) * gap;
    const x0 = (W - total) / 2, y0 = ust + 156;
    for (let i = 0; i < shopItems.length; i++) {
      const it = shopItems[i], x = x0 + i * (cw + gap);
      const afford = goldRun >= it.cost;
      const hover = mx >= x && mx <= x + cw && my >= y0 && my <= y0 + ch;
      const cg = ctx.createLinearGradient(x, y0, x, y0 + ch);
      cg.addColorStop(0, it.sold ? 'rgba(18,15,13,0.6)' : hover ? 'rgba(52,38,26,0.98)' : 'rgba(30,24,20,0.96)');
      cg.addColorStop(1, 'rgba(15,12,10,0.96)');
      ctx.fillStyle = cg; notchRect(x, y0, cw, ch, 12); ctx.fill();
      ctx.strokeStyle = it.sold ? '#3a4358' : it.color; ctx.globalAlpha = hover && !it.sold ? 1 : 0.5; ctx.lineWidth = 2;
      notchRect(x, y0, cw, ch, 12); ctx.stroke(); ctx.globalAlpha = 1;
      // ikon: dükkân ürününe en yakın mevcut PNG (yoksa renkli daire)
      ctx.globalCompositeOperation = 'lighter';
      glow(x + cw / 2, y0 + 54, 22, it.sold ? '#3a4358' : it.color, 0.32);
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = it.sold ? 0.35 : 1;
      if (!drawSpriteIcon(SHOP_ICON[it.id] || it.id, x + cw / 2, y0 + 54, 22, null)) {
        ctx.globalCompositeOperation = 'lighter';
        glow(x + cw / 2, y0 + 54, 20, it.sold ? '#3a4358' : it.color, 0.85);
        glow(x + cw / 2, y0 + 54, 8, '#ffffff', it.sold ? 0.2 : 0.7);
        ctx.globalCompositeOperation = 'source-over';
      }
      ctx.globalAlpha = 1;
      ctx.textAlign = 'center';
      ctx.fillStyle = it.sold ? '#5a6b8c' : '#fff'; ctx.font = '15px ' + HF;
      ctx.fillText(it.name, x + cw / 2, y0 + 108);
      // Aciklama dikeyde ortalanir — kart secim ekraniyla ayni dil. Sabit
      // y0+134'ten baslayinca kisa aciklamalarda fiyatla arasinda bosluk,
      // uzun cevirilerde fiyata yaklasma oluyordu.
      ctx.fillStyle = it.sold ? '#5a6b8c' : '#c7d3ea'; ctx.font = '400 12px system-ui';
      {
        const ustS = y0 + 122, altS = y0 + ch - 56;
        const satir = wrapSatir(it.desc, cw - 30);
        const bY = Math.max(0, (altS - ustS) - satir * 16) / 2;
        wrapText(it.desc, x + cw / 2, ustS + bY + 12, cw - 30, 16);
      }
      if (it.sold) {
        ctx.fillStyle = '#5a6b8c'; ctx.font = '15px ' + HF; ctx.fillText('SOLD', x + cw / 2, y0 + ch - 24);
      } else {
        ctx.fillStyle = afford ? '#ffd700' : '#ff5a5a'; ctx.font = '16px ' + HF;
        // PARA BIRIMI HER YERDE AYNI YAZILIR. Burada '120 ⨯' yaziyordu ve carpan
        // gibi okunuyordu; kalici gucler ekrani '420 altin' diyor, kart yenileme
        // '15 altin' diyor. Tek dil kullanilsin.
        ctx.fillText(it.cost + ' gold', x + cw / 2, y0 + ch - 40);
        ctx.fillStyle = afford ? (hover ? '#160d08' : '#9fb2d6') : '#5a6b8c';
        if (hover && afford) { ctx.fillStyle = it.color; roundRect(x + cw / 2 - 26, y0 + ch - 34, 52, 22, 6); ctx.fill(); ctx.fillStyle = '#160d08'; }
        ctx.font = '12px ' + HF; ctx.fillText('[ ' + (i + 1) + ' ]', x + cw / 2, y0 + ch - 18);
      }
      ctx.textAlign = 'left';
      uiButtons.push({ x, y: y0, w: cw, h: ch, id: 'shopbuy', data: i });
    }
    // Tuslar 190 px idi: '\u041f\u0435\u0440\u0435\u0442\u0430\u0441\u043e\u0432\u043a\u0430 \u2014 20 \u0437\u043e\u043b\u043e\u0442\u0430 [R]' sigmayip 11 puntoya
    // kadar kuculuyordu. 230 px'te en uzun ceviri bile normal boyutta duruyor.
    button(W / 2 - 236, y0 + ch + 24, 230, 44, 'Reroll \u2014 20 gold  [R]', 'shopreroll', null, '#7bd8ff');
    button(W / 2 + 6, y0 + ch + 24, 230, 44, 'Continue  [Esc]', 'shopclose', null, '#ffb347');
  }

  function drawAch() {
    // 4 SUTUN: 22 basarim 3 sutunda 8 satir tutuyor ve panele sigmiyordu.
    // Ust satirda toplam ilerleme cubugu var — kac tanesi acildi bir bakista gorunsun.
    // KART OLCUSU DEGISMEDI (68 px). Once 76'ya cikarilmisti ama panel yuksekligi
    // min(H - 150, maxH) ile SINIRLI: 602 istemek paneli buyutmuyor, yalnizca
    // icerigi disari tasiriyor (olculdu: odul rozeti y=659'da panelin altinda).
    // Aciklamaya yer KART BUYUTULMEDEN acildi: metin y+33 yerine y+30'dan
    // basliyor ve kutusu 23 -> 30. Odul rozeti y+61'de, metin 60'ta bitiyor.
    const cols = 4, satir = Math.ceil(ACH.length / cols), kh = 68, gap = 6;   // 1280x720de panel en fazla 570 px
    const { px, py, pw } = panel('ACHIEVEMENTS', 96 + satir * (kh + gap) + 14);
    const acik = Object.keys(meta.ach || {}).length;
    const cw2 = (pw - 80 - (cols - 1) * gap) / cols;

    // ilerleme cubugu
    const bw2 = Math.min(360, pw - 120), bx2 = (W - bw2) / 2, by2 = py + 62;
    ctx.fillStyle = "rgba(255,255,255,0.08)"; roundRect(bx2, by2, bw2, 8, 4); ctx.fill();
    ctx.fillStyle = "#ffd700"; ctx.globalAlpha = 0.85;
    roundRect(bx2, by2, bw2 * (acik / Math.max(1, ACH.length)), 8, 4); ctx.fill(); ctx.globalAlpha = 1;
    ctx.textAlign = "center"; ctx.fillStyle = "#9fb2d6"; ctx.font = "600 12px system-ui";
    ctx.fillText(acik + " / " + ACH.length, W / 2, by2 + 24);
    ctx.textAlign = "left";

    for (let i = 0; i < ACH.length; i++) {
      const a = ACH[i], got = meta.ach ? meta.ach[a.id] : 0;
      // Eksik son satir ortalanir (22 basarim 4 sutunda 5x4 + 2 birakiyor;
      // sagda iki bos hucre izgarayi yarim gosteriyordu).
      const satirNo = Math.floor(i / cols);
      const buSatir = Math.min(cols, ACH.length - satirNo * cols);
      const kaydir = (cols - buSatir) * (cw2 + gap) / 2;
      const x = px + 40 + kaydir + (i % cols) * (cw2 + gap), y = py + 96 + satirNo * (kh + gap);
      ctx.fillStyle = got ? "rgba(52,38,20,0.9)" : "rgba(255,255,255,0.035)";
      roundRect(x, y, cw2, kh, 10); ctx.fill();
      if (got) { ctx.strokeStyle = "#ffd700"; ctx.globalAlpha = 0.5; ctx.lineWidth = 1.5; roundRect(x, y, cw2, kh, 10); ctx.stroke(); ctx.globalAlpha = 1; }
      ctx.globalCompositeOperation = "lighter";
      starPath(x + 19, y + 19, got ? 8 : 6, 5, menuT * (got ? 0.6 : 0));
      ctx.fillStyle = got ? "#ffd700" : "#3a4358"; ctx.fill();
      ctx.globalCompositeOperation = "source-over";
      ctx.fillStyle = got ? "#ffe9a8" : "#7f93b8"; ctx.font = "700 12px system-ui";
      ctx.fillText(a.name, x + 32, y + 17);
      ctx.fillStyle = got ? "#c7d3ea" : "#5a6b8c"; ctx.font = "500 10px system-ui";
      wrapFit(a.desc, x + 12, y + 30, cw2 - 24, 30, 10, 1.2);   // y+33 -> y+30, kutu 23 -> 30
      // ODUL rozeti: zorluk arttikca altin artiyor, oyuncu neyin degdigini gorsun
      ctx.textAlign = "right";
      ctx.fillStyle = got ? "#7bffce" : "#ffb347"; ctx.font = "600 10px system-ui";
      ctx.fillText((got ? "\u2713 " : "") + "+" + (a.gold || 0), x + cw2 - 10, y + kh - 7);
      ctx.textAlign = "left";
      if (got) { ctx.fillStyle = "#5a6b8c"; ctx.font = "500 9px system-ui"; ctx.fillText(fmtDate(got), x + 12, y + kh - 7); }
    }
  }

  function drawBoard() {
    const { px, py, pw } = panel('LEADERBOARD');
    // Sekmeler py+50'deydi: başlığın altındaki ışık çizgisi de tam orada (py+50)
    // ve sekmeler onun üstüne biniyordu. 8 piksel aşağı alındı.
    button(W / 2 - 230, py + 58, 140, 32, 'Local', 'btab', 'local', boardMode === 'local' ? '#ffb347' : '#5a6b8c');
    button(W / 2 - 70, py + 58, 140, 32, 'Global', 'btab', 'global', boardMode === 'global' ? '#ffb347' : '#5a6b8c');
    button(W / 2 + 90, py + 58, 140, 32, 'Friends', 'btab', 'friends', boardMode === 'friends' ? '#ffb347' : '#5a6b8c');
    const gx = px + 40, gw = pw - 80;
    let y = py + 112;
    if (boardMode === 'friends') {
      ctx.textAlign = 'center'; ctx.fillStyle = '#5a6b8c'; ctx.font = '500 15px system-ui';
      probeOnline(false);
      if (online.up === false) { ctx.fillText('Online features are unavailable right now', W / 2, y + 60); ctx.textAlign = 'left'; return; }
      if (!meta.online) { ctx.fillText('Create an online profile from the Profile screen first.', W / 2, y + 60); ctx.textAlign = 'left'; return; }
      const fr = online.friends;
      if (!fr) { ctx.fillText(online.friendsAt ? 'Online features are unavailable right now' : 'Loading friends...', W / 2, y + 60); ctx.textAlign = 'left'; return; }

      // KENDINI de listeye kat: arkadas listesinin anlami "ben neredeyim?".
      const ben = { name: meta.name, best: (meta.stats && meta.stats.bestScore) || 0,
        time: (meta.stats && meta.stats.bestTime) || 0, code: meta.online.code, ben: true };
      const list = fr.map(f => ({ name: f.name, best: f.best || 0, time: f.time || 0, code: f.code }))
        .concat([ben]).sort((a, b) => b.best - a.best);

      // NOT: arkadas kodu ASAGIDA, 'Arkadas Ekle' tuslarinin hizasinda ciziliyor.
      // Eskiden sekme sirasinin 8 piksel altindaydi ve 'Kuresel' tusunun parcasi
      // gibi okunuyordu; sola alinca da Japoncada ('あなたのフレンドコード') sekmeye
      // giriyordu (yerlesim testi yakaladi). Listenin altinda hem yer bol hem de
      // "kodun bu, arkadas ekle" akisi anlamli.
      if (fr.length === 0) {
        ctx.fillStyle = '#5a6b8c'; ctx.font = '500 15px system-ui';
        ctx.fillText('No friends yet \u2014 share your code!', W / 2, y + 60);
      }
      ctx.textAlign = 'left';
      ctx.fillStyle = '#7f93b8'; ctx.font = '600 12px system-ui';
      ctx.fillText('#', gx, y); ctx.fillText('Name', gx + 46, y);
      ctx.fillText('Score', gx + gw * 0.44, y); ctx.fillText('Time', gx + gw * 0.62, y);
      ctx.fillText('Code', gx + gw * 0.80, y);
      y += 12;
      for (let i = 0; i < Math.min(list.length, 10); i++) {
        const r = list[i], ry = y + 10 + i * 34;
        ctx.fillStyle = r.ben ? 'rgba(123,255,206,0.10)' : (i % 2 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(255,255,255,0.015)');
        roundRect(gx - 12, ry - 4, gw + 24, 30, 8); ctx.fill();
        ctx.fillStyle = i === 0 ? '#ffd700' : i === 1 ? '#c0d0e8' : i === 2 ? '#cd9a62' : '#7f93b8';
        ctx.font = '700 14px system-ui';
        ctx.fillText('' + (i + 1), gx, ry + 16);
        ctx.fillStyle = r.ben ? '#7bffce' : '#eaf1ff'; ctx.font = '600 14px system-ui';
        hamSigdir(r.name, gx + 46, ry + 16, gw * 0.44 - 58);   // arkadas adi cevrilmez, sutuna sigar
        ctx.fillStyle = '#ffb347'; ctx.fillText('' + r.best, gx + gw * 0.44, ry + 16);
        ctx.fillStyle = '#9fb2d6'; ctx.font = '500 13px system-ui';
        ctx.fillText(fmtTime(r.time), gx + gw * 0.62, ry + 16);
        ctx.fillStyle = '#5a6b8c'; hamYaz(r.code || '\u2014', gx + gw * 0.80, ry + 16);   // arkadas kodu cevrilmez
      }
      // TUSLAR LISTENIN ALTINDA. Sabit py+350 idi: 10 satirlik dolu bir arkadas
      // listesinde son iki satirin tam uzerine biniyordu (bos listeyle test
      // edilince gorunmuyordu).
      const listeAlt = y + 10 + Math.min(list.length, 10) * 34 + 12;
      button(W / 2 - 150, listeAlt, 140, 32, 'Add Friend', 'addfriend', null, '#7bd8ff');
      button(W / 2 + 10, listeAlt, 140, 32, 'Refresh', 'refr', null, '#9fb2d6');
      // ARKADAS KODU BURADA: tuslarin SOLUNDA, ayni hizada. Ustte sekme sirasinin
      // dibindeyken 'Kuresel' tusunun parcasi gibi okunuyordu. Burada hem yer bol
      // hem de akis dogru: "kodun bu — arkadas ekle".
      ctx.textAlign = 'left'; ctx.fillStyle = '#7bffce'; ctx.font = '600 13px system-ui';
      ctx.fillText('Your friend code: ' + meta.online.code, gx, listeAlt + 21);
      ctx.textAlign = 'left';
      return;
    }
    if (boardMode === 'global') {
      // Survival time is the game's real metric, so the global board can rank by it.
      // SEKMELERIN ALTINDA, DEGMEDEN. Sekmeler py+58 den basliyor ve 32 px:
      // py+90 da bitiyorlar. Siralama tuslari py+88 de basliyordu, yani 2 px
      // ust uste biniyorlardi ve tuslar sirayla denendigi icin o bantta
      // tiklama SEKMEYI degistiriyordu. Liste basligi py+140 ta: 94+26=120,
      // arada yer var.
      button(W / 2 - 150, py + 94, 140, 26, 'By score', 'bsort', 'score', boardSort === 'score' ? '#7bffce' : '#5a6b8c');
      button(W / 2 + 10, py + 94, 140, 26, 'By time', 'bsort', 'time', boardSort === 'time' ? '#7bffce' : '#5a6b8c');
      y = py + 140;
    }
    if (boardMode === 'global') {
      ctx.textAlign = 'center'; ctx.fillStyle = '#5a6b8c'; ctx.font = '500 15px system-ui';
      probeOnline(false);
      if (online.up === false) { ctx.fillText('Online features are unavailable right now', W / 2, y + 60); ctx.textAlign = 'left'; return; }
      if (!meta.online) { ctx.fillText('Create an online profile from the Profile screen first.', W / 2, y + 60); ctx.textAlign = 'left'; return; }
      const b = online.board;
      // Oyuncuya dosya yolu gostermenin anlami yok - bu bir OYUNCU ekrani.
      if (!b) { ctx.fillText(online.boardAt ? 'Online features are unavailable right now' : 'Loading...', W / 2, y + 60); ctx.textAlign = 'left'; return; }
      if (b.length === 0) { ctx.fillText('No global scores yet \u2014 be the first!', W / 2, y + 60); ctx.textAlign = 'left'; return; }
      ctx.textAlign = 'left';
      ctx.fillStyle = '#7f93b8'; ctx.font = '600 12px system-ui';
      ctx.fillText('#', gx, y); ctx.fillText('Name', gx + 46, y);
      ctx.fillText('Score', gx + gw * 0.36, y); ctx.fillText('Time', gx + gw * 0.50, y);
      ctx.fillText('Character', gx + gw * 0.64, y); ctx.fillText('Level', gx + gw * 0.82, y);
      y += 12;
      for (let i = 0; i < Math.min(b.length, 10); i++) {
        const r = b[i], ry = y + 10 + i * 38;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(255,255,255,0.015)';
        roundRect(gx - 12, ry - 4, gw + 24, 32, 8); ctx.fill();
        ctx.fillStyle = i === 0 ? '#ffd700' : i === 1 ? '#c0d0e8' : i === 2 ? '#cd9a62' : '#7f93b8';
        ctx.font = '700 15px system-ui';
        ctx.fillText('' + (i + 1), gx, ry + 17);
        ctx.fillStyle = '#eaf1ff'; ctx.font = '600 14px system-ui';
        hamSigdir(r.name, gx + 46, ry + 17, gw * 0.36 - 58);   // kuresel: ad cevrilmez, sutuna sigar
        // whichever metric the board is sorted by is highlighted
        ctx.fillStyle = boardSort === 'score' ? '#ffb347' : '#7f93b8';
        ctx.fillText('' + r.score, gx + gw * 0.36, ry + 17);
        ctx.fillStyle = boardSort === 'time' ? '#ffb347' : '#7f93b8';
        ctx.fillText(fmtTime(r.time || 0), gx + gw * 0.50, ry + 17);
        ctx.fillStyle = '#9fb2d6'; ctx.font = '500 13px system-ui';
        const cd = CHARS.find(x => x.id === r.char);
        ctx.fillText(cd ? cd.name : (r.char || '\u2014'), gx + gw * 0.64, ry + 17);
        ctx.fillText('Lv ' + (r.level || 1), gx + gw * 0.82, ry + 17);
      }
      return;
    }
    ctx.fillStyle = '#7f93b8'; ctx.font = '600 12px system-ui';
    ctx.fillText('#', gx, y); ctx.fillText('Name', gx + 46, y); ctx.fillText('Score', gx + gw * 0.42, y);
    ctx.fillText('Time', gx + gw * 0.58, y); ctx.fillText('Level', gx + gw * 0.72, y); ctx.fillText('Date', gx + gw * 0.86, y);
    y += 12;
    if (meta.board.length === 0) {
      ctx.textAlign = 'center'; ctx.fillStyle = '#5a6b8c'; ctx.font = '500 15px system-ui';
      ctx.fillText('No runs yet \u2014 set the first record.', W / 2, y + 60);
      ctx.textAlign = 'left';
      return;
    }
    for (let i = 0; i < meta.board.length; i++) {
      const r = meta.board[i], ry = y + 10 + i * 40;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(255,255,255,0.015)';
      roundRect(gx - 12, ry - 4, gw + 24, 34, 8); ctx.fill();
      ctx.fillStyle = i === 0 ? '#ffd700' : i === 1 ? '#c0d0e8' : i === 2 ? '#cd9a62' : '#7f93b8';
      ctx.font = '700 15px system-ui';
      ctx.fillText('' + (i + 1), gx, ry + 18);
      ctx.fillStyle = '#eaf1ff'; ctx.font = '600 14px system-ui';
      hamSigdir(r.n, gx + 46, ry + 18, gw * 0.42 - 58);   // yerel: ad + karakter, sutuna sigar
      ctx.fillStyle = '#ffb347'; ctx.fillText('' + r.s, gx + gw * 0.42, ry + 18);
      ctx.fillStyle = '#9fb2d6'; ctx.font = '500 13px system-ui';
      ctx.fillText(fmtTime(r.t), gx + gw * 0.58, ry + 18);
      ctx.fillText('Lv ' + r.l, gx + gw * 0.72, ry + 18);
      ctx.fillText(fmtDate(r.d), gx + gw * 0.86, ry + 18);
    }
  }

  function drawSettings() {
    // Panel yuksekligi DIL SAYISINA gore: izgara 2 satirdan 4 satira cikinca
    // 'Reset all data' tusu cercevenin disinda kaliyordu.
    const dilSatir = Math.ceil(LANGS.length / (LANGS.length > 6 ? 3 : 2));
    // Taban 470 → 430: sol sütun 546, sağ sütun 540 piksel istiyor; 470+4×38 = 622
    // gereksiz yere uzundu ve büyük ekranlarda altta boşluk bırakıyordu.
    const { px, py, pw } = panel('SETTINGS', 430 + dilSatir * 38);
    // İKİ SÜTUN: sol = ses+görüntü, sağ = ekran+çevrimiçi+veri.
    // Kontroller sağ sütuna taşmasın diye sol sütun genişliği sabitlendi.
    const gx = px + 44, gw = pw - 120, colSplit = px + pw * 0.60;
    let y = py + 96;
    // ses
    ctx.fillStyle = '#ffe9a8'; ctx.font = '700 16px system-ui'; ctx.fillText('Audio', gx, y); y += 28;
    ctx.fillStyle = '#eaf1ff'; ctx.font = '500 14px system-ui'; ctx.fillText('Master volume', gx, y + 5);
    const sx2 = gx + 150, sw = 200;
    ctx.fillStyle = 'rgba(255,255,255,0.1)'; roundRect(sx2, y - 3, sw, 8, 4); ctx.fill();
    ctx.fillStyle = '#ffb347'; roundRect(sx2, y - 3, sw * meta.settings.master, 8, 4); ctx.fill();
    glowKnob(sx2 + sw * meta.settings.master, y + 1);
    uiSliders.push({ x: sx2, y: y + 1, w: sw, id: 'master' });
    ctx.fillStyle = '#9fb2d6'; ctx.font = '600 13px system-ui';
    ctx.fillText(Math.round(meta.settings.master * 100) + '%', sx2 + sw + 16, y + 5);
    y += 44;
    const musv = meta.settings.music !== undefined ? meta.settings.music : 0.5;
    ctx.fillStyle = '#eaf1ff'; ctx.font = '500 14px system-ui'; ctx.fillText('Music', gx, y + 5);
    ctx.fillStyle = 'rgba(255,255,255,0.1)'; roundRect(sx2, y - 3, sw, 8, 4); ctx.fill();
    ctx.fillStyle = '#c9a7ff'; roundRect(sx2, y - 3, sw * musv, 8, 4); ctx.fill();
    glowKnob(sx2 + sw * musv, y + 1);
    uiSliders.push({ x: sx2, y: y + 1, w: sw, id: 'music' });
    ctx.fillStyle = '#9fb2d6'; ctx.font = '600 13px system-ui';
    ctx.fillText(Math.round(musv * 100) + '%', sx2 + sw + 16, y + 5);
    y += 44;
    // görüntü
    ctx.fillStyle = '#ffe9a8'; ctx.font = '700 16px system-ui'; ctx.fillText('Video', gx, y); y += 28;
    ctx.fillStyle = '#eaf1ff'; ctx.font = '500 14px system-ui'; ctx.fillText('Particle density', gx, y + 18);
    segRow(gx + 200, y, ['low', 'medium', 'high'], meta.settings.particles, 'setpart'); y += 44;
    ctx.fillStyle = '#eaf1ff'; ctx.fillText('Glow quality', gx, y + 18);
    segRow(gx + 200, y, ['low', 'high'], meta.settings.glow, 'setglow'); y += 44;
    ctx.fillStyle = '#eaf1ff'; ctx.fillText('Screen shake', gx, y + 18);
    toggleBtn(gx + 200, y, meta.settings.shake, 'shake'); y += 44;
    ctx.fillStyle = '#eaf1ff'; ctx.fillText('Show FPS', gx, y + 18);
    toggleBtn(gx + 200, y, meta.settings.fps, 'fps'); y += 44;
    ctx.fillStyle = '#eaf1ff'; ctx.fillText('Damage numbers', gx, y + 18);
    toggleBtn(gx + 200, y, meta.settings.dmgnum, 'dmgnum'); y += 52;
    // VERİ bölümü SOL sütuna alındı. Sağ sütunda dururken 10 dil (4 satır) +
    // çevrimiçi profil bloğu birikince "Tüm verileri sıfırla" düğmesi panelin
    // 58 piksel altına taşıyordu — üstelik yalnızca profili OLAN oyuncularda,
    // yani sorun ilk bakışta görünmüyordu. Sol sütun burada boş.
    ctx.fillStyle = '#ffe9a8'; ctx.font = '700 16px system-ui'; ctx.fillText('Data', gx, y); y += 22;
    ctx.fillStyle = '#7f93b8'; ctx.font = '400 12px system-ui';
    ctx.fillText('Gold, records, unlocked characters — all erased.', gx, y); y += 16;
    button(gx, y, 250, 36, resetArm ? 'Are you sure? Click again' : 'Reset all data', 'reset', null, '#ff5a5a');

    // ── SAĞ SÜTUN: tek sütuna sığmıyordu, alttaki "Veri" bölümü panelden taşıyordu.
    const rx = colSplit;
    let ry2 = py + 96;
    ctx.fillStyle = '#ffe9a8'; ctx.font = '700 16px system-ui'; ctx.fillText('Language', rx, ry2); ry2 += 26;
    const lcols = LANGS.length > 6 ? 3 : 2;
    const lbw = lcols === 3 ? 108 : 140, lstep = lbw + 10;
    for (let i = 0; i < LANGS.length; i++) {
      const lg = LANGS[i], on = (meta.lang || 'en') === lg.id;
      const bx4 = rx + (i % lcols) * lstep, by4 = ry2 + Math.floor(i / lcols) * 38;
      button(bx4, by4, lbw, 30, lg.name, 'setlang', lg.id, on ? '#7bffce' : '#9fb2d6');
    }
    ry2 += Math.ceil(LANGS.length / lcols) * 38 + 14;
    ctx.fillStyle = '#ffe9a8'; ctx.font = '700 16px system-ui'; ctx.fillText('Display', rx, ry2); ry2 += 26;
    button(rx, ry2, 200, 36, '\u26F6  Fullscreen', 'fs', null, '#7bd8ff'); ry2 += 36 + 22;
    ctx.fillStyle = '#ffe9a8'; ctx.font = '700 16px system-ui'; ctx.fillText('Online', rx, ry2); ry2 += 22;
    ctx.fillStyle = '#7f93b8'; ctx.font = '400 12px system-ui';
    ctx.fillText('Server: ' + (meta.api || 'automatic \u2014 ' + API_FALLBACK), rx, ry2); ry2 += 16;
    // ARALIKLAR TUS YUKSEKLIGINDEN TURETILIR.
    // Eskiden 36 px'lik bir tustan sonra ry2 yalnizca 42 artiyordu; sonraki
    // yazinin TABAN cizgisi +42'de, ust kenari ise +30 civarinda kaliyor ve
    // yazinin ustu tusun altina giriyordu. Rusca ekran goruntusunde iki yerde
    // birden gorunuyordu. Artik: tus yuksekligi + 16 px nefes payi.
    button(rx, ry2, 220, 36, 'Change Server Address', 'setserver', null, '#7bd8ff'); ry2 += 36 + 20;
    // Cevrimici profili silme. Sadece profil varken gosterilir; iki tik onay.
    // NOT: bu blok yalnizca profili olan oyuncuda ciziliyor, yani sagdaki sutunun
    // en uzun hali BU. Bosluklar buna gore olculu tutuluyor.
    if (meta.online) {
      ctx.fillStyle = '#7f93b8'; ctx.font = '400 12px system-ui';
      ctx.fillText('Removes your name and scores from the online boards.', rx, ry2); ry2 += 10;
      button(rx, ry2, 250, 34, forgetArm ? 'Are you sure? Click again' : 'Delete online profile', 'forget', null, '#ff8a5a');
      ry2 += 34 + 20;
    } else ry2 += 6;
    // Oyunun kendi cevrimici hesap sistemi var: isim, arkadas kodu ve skorlar Steam
    // DISINDA saklaniyor. Oyuncu neyin saklandigini okuyabilecegi yeri bilmeli.
    // Etiket ve adres AYRI satirda: birlesikken uzun dillerde (RU/PT) panelin
    // sag kenarindan tasiyordu.
    ctx.fillStyle = '#5d6b88'; ctx.font = '400 11px system-ui';
    ctx.fillText('Privacy policy: ', rx, ry2); ry2 += 14;
    ctx.fillText(PRIVACY_URL, rx, ry2);
    // NOT: "Veri / T\u00fcm verileri s\u0131f\u0131rla" b\u00f6l\u00fcm\u00fc SOL s\u00fctunda \u00e7iziliyor (yukar\u0131da).
    // Burada da b\u0131rak\u0131l\u0131rsa d\u00fc\u011fme \u0130K\u0130 KEZ \u00e7izilir ve alttaki panelden ta\u015far.
  }
  function glowKnob(x, y) {
    ctx.globalCompositeOperation = 'lighter';
    glow(x, y, 7, '#ffe9a8', 0.95);
    ctx.globalCompositeOperation = 'source-over';
  }
  function segRow(x, y, opts, cur, id) {
    let xx = x;
    // İKİ HATA VARDI:
    //  1) genişlik ÇEVİRİYLE değil İngilizce etiketle ölçülüyordu — Almancada
    //     'low' → 'niedrig' olunca yazı kutunun dışına taşıyordu;
    //  2) ölçüm YAZI TİPİ AYARLANMADAN yapılıyordu: ilk seçenek çağıranın
    //     fontuyla (14px), sonrakiler 13px ile ölçülüyor, kutular eşitsiz çıkıyordu.
    ctx.font = '600 13px system-ui';
    for (const o of opts) {
      const w = ctx.measureText(tr(o)).width + 34;
      const on = cur === o;
      ctx.fillStyle = on ? 'rgba(255,179,71,0.18)' : 'rgba(255,255,255,0.05)';
      roundRect(xx, y, w, 34, 8); ctx.fill();
      if (on) { ctx.strokeStyle = '#ffb347'; ctx.lineWidth = 1.5; roundRect(xx, y, w, 34, 8); ctx.stroke(); }
      ctx.fillStyle = on ? '#ffe9a8' : '#9fb2d6'; ctx.font = '600 13px system-ui';
      ctx.textAlign = 'center'; ctx.fillText(o, xx + w / 2, y + 22); ctx.textAlign = 'left';
      uiButtons.push({ x: xx, y, w, h: 34, id, data: o });
      xx += w + 8;
    }
  }
  function toggleBtn(x, y, on, key) {
    ctx.fillStyle = on ? 'rgba(123,255,206,0.2)' : 'rgba(255,255,255,0.07)';
    roundRect(x, y, 58, 30, 15); ctx.fill();
    ctx.globalCompositeOperation = 'lighter';
    glow(x + (on ? 42 : 16), y + 15, 9, on ? '#7bffce' : '#5a6b8c', 0.9);
    ctx.globalCompositeOperation = 'source-over';
    uiButtons.push({ x, y, w: 58, h: 30, id: 'toggle', data: key });
  }

  // ---- oyun içi HUD
  function drawHUD() {
    // can barı: çentikli çerçeve + gradyan dolgu + düşük canda nabız
    const bw = 264, bh = 18, bx = 18, by = 18;
    const hpF = clamp(player.hp / player.maxHp, 0, 1);
    ctx.fillStyle = 'rgba(8,10,18,0.75)'; notchRect(bx - 2, by - 2, bw + 4, bh + 4, 5); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.06)'; notchRect(bx, by, bw, bh, 4); ctx.fill();
    const hg = ctx.createLinearGradient(bx, by, bx, by + bh);
    const low = hpF < 0.3;
    hg.addColorStop(0, low ? '#ff5a4a' : '#ffb06a'); hg.addColorStop(1, low ? '#c0201a' : '#ff6a3a');
    ctx.save(); notchRect(bx, by, bw, bh, 4); ctx.clip();
    ctx.fillStyle = hg; ctx.fillRect(bx, by, bw * hpF, bh);
    if (low) { ctx.globalAlpha = 0.25 + Math.sin(menuT * 8) * 0.2; ctx.fillStyle = '#fff'; ctx.fillRect(bx, by, bw * hpF, bh); ctx.globalAlpha = 1; }
    ctx.restore();
    ctx.strokeStyle = '#ffb347'; ctx.globalAlpha = 0.5; ctx.lineWidth = 1.4; notchRect(bx, by, bw, bh, 4); ctx.stroke(); ctx.globalAlpha = 1;
    ctx.fillStyle = '#fff'; ctx.font = '11px ' + HF; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
    ctx.fillText(Math.ceil(player.hp) + ' / ' + player.maxHp, bx + 10, by + bh / 2 + 1);
    // karakter etiketi
    ctx.fillStyle = charDef().icon; ctx.font = '11px ' + HF; ctx.textBaseline = 'alphabetic';
    ctx.fillText(charDef().name.toUpperCase(), bx + 2, by + bh + 16);

    ctx.textAlign = 'right'; ctx.textBaseline = 'alphabetic';
    ctx.font = '15px ' + HF; ctx.fillStyle = '#ffd27a';
    ctx.fillText('SCORE ' + score, W - 18, 36);
    ctx.font = '11px ' + HF; ctx.fillStyle = '#7f93b8';
    ctx.fillText(kills + ' KILLS', W - 18, 56);
    // TEHDİT göstergesi — 10dk sonrası sonsuz tırmanışı görünür kılar
    if (time >= CONTENT_END) {
      const pm = phaseMul();
      const col = pm > 20 ? '#ff2a1a' : pm > 6 ? '#ff6a3a' : '#ffb347';
      ctx.font = '12px ' + HF; ctx.fillStyle = col;
      ctx.fillText('\u2620 THREAT \u00D7' + (pm < 10 ? pm.toFixed(1) : Math.round(pm)), W - 18, 77);
    }

    // ── SÜRE: oyunun ASIL skoru. Ekranın üst ORTASINDA duruyor ki gözden kaçmasın.
    // 8. dakikadan sonra büyür, altın çerçeveye oturur ve nabız atar — "bir dakika daha
    // dayan" hırsını tetiklemek için (o noktadan sonra tek amaç süreyi uzatmak).
    {
      const late = time >= CONTENT_END;
      const txt = fmtTime(time);
      const pulse = late ? 0.5 + Math.sin(menuT * 3.4) * 0.5 : 0;
      // TEHDİT SEVİYESİ — atmosfer YAZIYLA değil GÖRÜNTÜYLE anlatılır.
      // 8. dakikada 0'dan başlar, 12. dakikada (kara hayalet) 1'e, 20. dakikada
      // 2'ye çıkar. Sayaç titrer, çerçeve ve skor kızıla döner: oyuncu bir şey
      // okumadan "artık dayanma zamanı" olduğunu hisseder.
      const tehdit = late ? clamp((time - CONTENT_END) / (REAPER_AT - CONTENT_END), 0, 1)
                          + clamp((time - REAPER_AT) / 480, 0, 1) : 0;
      // Titreme oyuncunun 'ekran sarsıntısı' ayarına saygı duyar.
      const trm = meta.settings.shake ? tehdit : 0;
      const jx = (Math.sin(menuT * 41) * 1.1 + Math.sin(menuT * 26.7) * 0.7) * trm;
      const jy = (Math.sin(menuT * 33.5) * 0.9 + Math.sin(menuT * 19.1) * 0.5) * trm;
      // altın → turuncu → kızıl
      const kizil = clamp(tehdit / 2, 0, 1);
      const kar = (a, b) => Math.round(a + (b - a) * kizil);
      const sicak = 'rgb(' + kar(255, 255) + ',' + kar(215, 74) + ',' + kar(0, 58) + ')';
      const cerceve = 'rgb(' + kar(255, 255) + ',' + kar(179, 60) + ',' + kar(71, 50) + ')';

      ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
      ctx.font = (late ? 46 : 30) + 'px ' + HF;
      const tw2 = ctx.measureText(txt).width, ty2 = late ? 60 : 42;
      if (late) {                                     // çentikli pano + nabız halesi
        const pw2 = tw2 + 54, px2 = W / 2 - pw2 / 2;
        ctx.fillStyle = 'rgba(22,15,8,0.82)'; notchRect(px2 + jx, 14 + jy, pw2, 60, 10); ctx.fill();
        ctx.strokeStyle = cerceve; ctx.globalAlpha = 0.45 + pulse * 0.45; ctx.lineWidth = 2 + tehdit * 0.6;
        notchRect(px2 + jx, 14 + jy, pw2, 60, 10); ctx.stroke(); ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'lighter';
        glow(W / 2 + jx, 44 + jy, 26 + pulse * 8 + tehdit * 6, cerceve, 0.10 + pulse * 0.07 + tehdit * 0.05);
        ctx.globalCompositeOperation = 'source-over';
      }
      ctx.fillStyle = late ? sicak : '#fff';
      ctx.fillText(txt, W / 2 + jx, ty2 + jy);

      // SKOR SÜRENİN ALTINDA. Sağ üstteki küçük sayıyı kimse takip etmiyordu;
      // artışın GÖRÜLMESİ gerekiyor: her artışta bir an büyür, geç oyunda kızıllaşır.
      if (score > skorSon) { skorPop = 1; skorSon = score; }
      skorPop = Math.max(0, skorPop - 1 / 12);
      const sPunto = Math.round((late ? 15 : 13) * (1 + skorPop * 0.35));
      ctx.font = sPunto + 'px ' + HF;
      ctx.fillStyle = skorPop > 0.2 ? '#fff3d6' : late ? sicak : '#c9b48a';
      ctx.globalAlpha = late ? 0.9 : 1;
      ctx.fillText(score.toLocaleString(), W / 2 + jx * 0.5, (late ? 92 : 62) + jy * 0.5);
      ctx.globalAlpha = 1;
      ctx.textAlign = 'left';
    }

    // XP barı: çentikli + akan parıltı
    const xw = Math.min(520, W - 80), xx = (W - xw) / 2, xy = H - 30, xh = 10;
    ctx.fillStyle = 'rgba(8,10,18,0.7)'; notchRect(xx - 2, xy - 2, xw + 4, xh + 4, 4); ctx.fill();
    const xf = clamp(xp / xpNext, 0, 1);
    const xg = ctx.createLinearGradient(xx, 0, xx + xw, 0);
    xg.addColorStop(0, '#3ad6a0'); xg.addColorStop(1, '#7bffce');
    ctx.save(); notchRect(xx, xy, xw, xh, 3); ctx.clip();
    ctx.fillStyle = xg; ctx.fillRect(xx, xy, xw * xf, xh);
    ctx.restore();
    ctx.strokeStyle = '#7bffce'; ctx.globalAlpha = 0.4; ctx.lineWidth = 1.2; notchRect(xx, xy, xw, xh, 3); ctx.stroke(); ctx.globalAlpha = 1;
    ctx.textAlign = 'center'; ctx.fillStyle = '#cfe0ff'; ctx.font = '12px ' + HF;
    ctx.fillText('LEVEL ' + level, W / 2, xy - 8);
    ctx.textAlign = 'left';

    // yetenek yuvaları
    const keysTxt = ['Q', 'E'];
    for (let i = 0; i < 2; i++) {
      const id = meta.loadout[i], def = SKILL_DEFS[id];
      const x = 18 + i * 58, y = H - 76, s = 48;
      ctx.fillStyle = 'rgba(22,18,15,0.9)'; roundRect(x, y, s, s, 10); ctx.fill();
      ctx.strokeStyle = def ? def.color : '#3a4358'; ctx.globalAlpha = 0.5; ctx.lineWidth = 1.6;
      roundRect(x, y, s, s, 10); ctx.stroke(); ctx.globalAlpha = 1;
      if (def) {
        drawSkillIcon(id, x + s / 2, y + s / 2, 20, def.color);
        if (slotCd[i] > 0) {
          const frac = clamp(slotCd[i] / def.cd, 0, 1);
          ctx.fillStyle = 'rgba(5,6,10,0.75)';
          ctx.beginPath();
          ctx.moveTo(x + s / 2, y + s / 2);
          ctx.arc(x + s / 2, y + s / 2, s, -Math.PI / 2, -Math.PI / 2 + frac * TAU);
          ctx.closePath();
          ctx.save(); roundRect(x, y, s, s, 10); ctx.clip(); ctx.fill(); ctx.restore();
          ctx.textAlign = 'center'; ctx.fillStyle = '#eaf1ff'; ctx.font = '700 15px system-ui';
          ctx.fillText('' + Math.ceil(slotCd[i]), x + s / 2, y + s / 2 + 5);
          ctx.textAlign = 'left';
        }
      }
      ctx.textAlign = 'center'; ctx.fillStyle = '#7f93b8'; ctx.font = '700 11px system-ui';
      ctx.fillText(keysTxt[i], x + s / 2, y + s + 14);
      ctx.textAlign = 'left';
    }

    // ---- BUILD DUGMESI (sag alt) --------------------------------------------
    // Ekranin varligi yalnizca Tab kisayoluyla biliniyordu; kimse tesadufen
    // Tab a basmiyor. Gorunur, tiklanabilir bir giris.
    {
      const s = 44, bx = W - 18 - s, by = H - 78;
      const hv = mx >= bx && mx <= bx + s && my >= by && my <= by + s;
      ctx.fillStyle = hv ? 'rgba(52,40,26,0.96)' : 'rgba(22,18,15,0.9)';
      roundRect(bx, by, s, s, 10); ctx.fill();
      ctx.strokeStyle = '#ffb347'; ctx.globalAlpha = hv ? 1 : 0.45; ctx.lineWidth = 1.6;
      roundRect(bx, by, s, s, 10); ctx.stroke(); ctx.globalAlpha = 1;
      // uc kart silueti — build fikrini tek bakista anlatan en sade sekil
      const cx3 = bx + s / 2, cy3 = by + s / 2 - 1;
      for (let i2 = -1; i2 <= 1; i2++) {
        ctx.save();
        ctx.translate(cx3 + i2 * 7, cy3);
        ctx.rotate(i2 * 0.22);
        ctx.fillStyle = i2 === 0 ? (hv ? '#ffd27a' : '#c9b48a') : (hv ? '#8a7a5a' : '#6b5f4c');
        roundRect(-6, -9, 12, 18, 2.5); ctx.fill();
        ctx.restore();
      }
      ctx.textAlign = 'center'; ctx.fillStyle = hv ? '#ffd27a' : '#7f93b8'; ctx.font = '700 10px system-ui';
      ctx.fillText('TAB', cx3, by + s + 12);
      ctx.textAlign = 'left';
      // Kosuda imlec gizli (cursor:none). Ustune gelince kucuk bir isik goster,
      // yoksa tiklanabilir oldugu anlasilmiyor.
      if (hv) {
        ctx.globalCompositeOperation = 'lighter';
        glow(mx, my, 4, '#ffe9a8', 0.9);
        ctx.globalCompositeOperation = 'source-over';
      }
      uiButtons.push({ x: bx, y: by, w: s, h: s, id: 'buildopen' });
    }

    // item barı (3 yuva)
    for (let i = 0; i < 3; i++) {
      const it = runItems[i];
      const x = 148 + i * 46, y = H - 68, s = 40;
      ctx.fillStyle = 'rgba(22,18,15,0.9)'; roundRect(x, y, s, s, 8); ctx.fill();
      ctx.strokeStyle = it ? ITEM_DEFS[it.id].color : '#3a4358'; ctx.globalAlpha = 0.5; ctx.lineWidth = 1.4;
      roundRect(x, y, s, s, 8); ctx.stroke(); ctx.globalAlpha = 1;
      if (it) {
        // item'ın kendi PNG'si (assets/img/<id>.png); yoksa renkli elmas.
        // Arkasına yumuşak renk tabanı: koyu ikonlar 40px yuvada sönük kalıyordu.
        ctx.globalCompositeOperation = 'lighter';
        glow(x + s / 2, y + s / 2 - 3, 7, ITEM_DEFS[it.id].color, 0.30);
        ctx.globalCompositeOperation = 'source-over';
        drawItemIcon(it.id, x + s / 2, y + s / 2 - 3, 16);
        for (let p2 = 0; p2 < it.lvl; p2++) { ctx.fillStyle = ITEM_DEFS[it.id].color; ctx.fillRect(x + 5 + p2 * 7, y + s - 7, 5, 3); }
      }
    }

    // altın + kombo — tehdit göstergesi varsa (10dk+) bir satır aşağı kayar, çakışmasın
    const rowBase = time >= CONTENT_END ? 122 : 100;
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffd700'; ctx.font = '13px ' + HF;
    ctx.fillText(goldRun + ' GOLD', W - 18, rowBase);
    if (comboN >= 3) {
      ctx.fillStyle = '#ffb347'; ctx.font = '19px ' + HF;
      ctx.globalAlpha = clamp(comboT / 2, 0.35, 1);
      ctx.fillText('x' + comboN + ' COMBO', W - 18, rowBase + 26);
      ctx.globalAlpha = 1;
    }
    // hasarsız seri (özellik 5)
    const nt = noHitTier();
    if (nt > 0) {
      const cols = ['', '#7bffce', '#ffd27a', '#ff5a4a'];
      ctx.fillStyle = cols[nt]; ctx.font = '14px ' + HF;
      ctx.fillText(tr('NO DAMAGE') + ' +' + (nt * 15) + '%', W - 18, rowBase + 50);
    }
    ctx.textAlign = 'left';

    // Boss can barlari — HER canli boss icin ayri bar (meydan okumada 2 tane olur).
    // Eskiden tek `boss` degiskeni cizildigi icin ikizin cani hic gorunmuyordu.
    {
      const bl = liveBosses();
      // 3+ boss'ta satirlar KISALIR: ad ve bar yan yana, blok ekranin ustunde kalir.
      const cok = bl.length > 2;
      const bw2 = Math.min(cok ? 420 : 560, W - 240), bx2 = (W - bw2) / 2;
      const rowH = bossRowH();
      const ust = bossBarTop();
      for (let i = 0; i < bl.length; i++) {
        const bb = bl[i], byy = ust + i * rowH + (cok ? 10 : 12);
        ctx.textAlign = 'center'; ctx.fillStyle = bb.color;
        ctx.font = (cok ? '800 11px ' : '800 15px ') + 'system-ui';
        ctx.fillText(tr(bb.name) + (bl.length > 1 ? '  ' + (i + 1) + '/' + bl.length : ''), W / 2, byy);
        const bh2 = cok ? 7 : 10;
        ctx.fillStyle = 'rgba(255,255,255,0.1)'; roundRect(bx2, byy + 5, bw2, bh2, bh2 / 2); ctx.fill();
        ctx.fillStyle = bb.color; roundRect(bx2, byy + 5, bw2 * clamp(bb.hp / bb.maxHp, 0, 1), bh2, bh2 / 2); ctx.fill();
      }
      ctx.textAlign = 'left';
    }
    if (bossWarnT > 0 && state === 'play') {      // modal açıkken arkadan sırıtmasın
      ctx.textAlign = 'center';
      ctx.globalAlpha = 0.6 + Math.sin(menuT * 14) * 0.4;
      ctx.fillStyle = '#ff5a4a'; ctx.font = '800 30px system-ui';
      // NOT: parcalari AYRI cevirme. Boss adlari zaten KEEP_EN (her dilde ayni)
      // ve ' INCOMING' kelime listesinde; birlesik dizeyi tr()'ye vermek hem dogru
      // sonucu veriyor hem de dil denetiminin bu metni GORMESINI sagliyor.
      // (Onceden cevrilmis metni fillText'e vermek denetimi kor ediyordu.)
      ctx.fillText('⚠  ' + BOSSES[bossTier].name + ' INCOMING', W / 2, H * 0.44);   // banner ile çakışmasın
      ctx.globalAlpha = 1; ctx.textAlign = 'left';
    }
    // Büyük banner (mıknatıs / yeni düşman / kilometre taşı).
    // SADECE oyun sürerken — kart/item/dükkân ekranı açıkken modalın üstüne binip
    // ekrandan taşıyordu. Uzun metin de ekrana sığacak şekilde küçültülür.
    if (bannerT > 0 && state === 'play') {
      ctx.textAlign = 'center';
      const a = clamp(bannerT / 0.4, 0, 1) * clamp((1.4 - bannerT) / 0.2, 0, 1);
      const sc = 1 + (1 - clamp(bannerT / 1.4, 0, 1)) * 0.15;
      ctx.globalAlpha = a;
      let fs = Math.round(34 * sc);
      ctx.font = fs + 'px ' + HF;
      const maxW = W - 80;
      // Sığdırma ÇEVRİLMİŞ metinle ölçülmeli: ekrana çeviri çiziliyor, ölçüm
      // İngilizce yapılırsa uzun dillerde pankart ekranın dışına taşar.
      const bYazi = tr(bannerTxt);
      if (ctx.measureText(bYazi).width > maxW) {               // taşarsa sığdır
        fs = Math.max(15, Math.floor(fs * maxW / ctx.measureText(bYazi).width));
        ctx.font = fs + 'px ' + HF;
      }
      ctx.lineWidth = 5; ctx.strokeStyle = '#0a0d16'; ctx.lineJoin = 'round';
      ctx.strokeText(bannerTxt, W / 2, H * 0.26);
      ctx.fillStyle = bannerCol; ctx.fillText(bannerTxt, W / 2, H * 0.26);
      ctx.globalAlpha = 1; ctx.textAlign = 'left';
    }
    // ilk oyun ipuçları
    if (!meta.seenTut && time < 8 && state === 'play') {
      ctx.textAlign = 'center';
      ctx.globalAlpha = clamp(Math.min(time, 8 - time) / 1.5, 0, 0.85);
      ctx.fillStyle = '#c7d3ea'; ctx.font = '600 17px system-ui';
      ctx.fillText('WASD \u2014 move   \u2022   Q / E \u2014 abilities   \u2022   auto fire', W / 2, H * 0.22);
      ctx.fillText('Collect green XP, grab hearts, bank gold!   \u00B7   Hold L \u2014 return to menu', W / 2, H * 0.22 + 28);
      ctx.globalAlpha = 1; ctx.textAlign = 'left';
    }
    // L BASILI TUT göstergesi — dolan halka, ne olacağını yazar
    if (quitHold > 0.05 && state === 'play') {
      const p = clamp(quitHold / 1.2, 0, 1), cx2 = W / 2, cy2 = H * 0.42;
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(6,5,4,0.72)'; roundRect(cx2 - 140, cy2 - 62, 280, 116, 12); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.10)'; ctx.lineWidth = 7;
      ctx.beginPath(); ctx.arc(cx2, cy2 - 8, 26, 0, TAU); ctx.stroke();
      ctx.strokeStyle = THEME.acc1; ctx.lineWidth = 7;
      ctx.beginPath(); ctx.arc(cx2, cy2 - 8, 26, -Math.PI / 2, -Math.PI / 2 + TAU * p); ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.font = '18px ' + HF; ctx.fillText('L', cx2, cy2 - 1);
      ctx.fillStyle = '#c7c0b8'; ctx.font = '12px ' + HF;
      ctx.fillText('HOLD TO ABANDON RUN', cx2, cy2 + 36);
      ctx.textAlign = 'left';
    }
  }

  function drawUpgrade() {
    ctx.fillStyle = 'rgba(6,5,4,0.82)'; ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.fillStyle = THEME.acc2; ctx.font = '34px ' + HF;
    ctx.fillText('LEVEL ' + level, W / 2, H / 2 - 190);
    ctx.fillStyle = '#b9b2a8'; ctx.font = '13px ' + HF;
    ctx.fillText('CHOOSE AN UPGRADE', W / 2, H / 2 - 162);

    const cw = Math.min(240, (W - 100) / 3), ch = 300, gap = 24;
    const total = choices.length * cw + (choices.length - 1) * gap;
    const x0 = (W - total) / 2, y0 = H / 2 - 130;
    cardRects = [];
    for (let i = 0; i < choices.length; i++) {
      const u = choices[i], x = x0 + i * (cw + gap);
      const lvl = u.item ? (runItems.find(t2 => t2.id === u.item) || { lvl: 0 }).lvl : (upLvls[u.id] || 0);
      const isEvo = !!u.evo, isItem = !!u.item, isChar = !!u.char;
      const rare = rarityOf(u);
      cardRects.push({ x, y: y0, w: cw, h: ch });
      const hover = mx >= x && mx <= x + cw && my >= y0 && my <= y0 + ch;
      // kart gövdesi: derinlikli zemin + nadirlik parıltısı
      cardBg(x, y0, cw, ch, null, hover, 14, rare);
      // üst renk şeridi (kartın kimliği)
      ctx.save(); notchRect(x, y0, cw, ch, 14); ctx.clip();
      ctx.globalCompositeOperation = 'lighter';
      const bandg = ctx.createLinearGradient(x, y0, x, y0 + 130);
      bandg.addColorStop(0, u.color); bandg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalAlpha = hover ? 0.26 : 0.15; ctx.fillStyle = bandg; ctx.fillRect(x, y0, cw, 130);
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
      ctx.restore();
      // NADİRLİK rozeti (üstte) — EFSANE/EPİK/NADİR/YAYGIN
      const bl = isEvo ? '\u2726 EVOLUTION' : isChar ? '\u2605 CLASS' : isItem ? 'ITEM' : rare.name;
      ctx.font = '10px ' + HF;
      // Rozet zemini CEVIRIYE gore olculur: 'LEGENDARY' -> 'ЛЕГЕНДАРНЫЙ' iki kat uzun.
      const blw = ctx.measureText(tr(bl)).width + 18;
      ctx.fillStyle = 'rgba(0,0,0,0.45)'; roundRect(x + cw / 2 - blw / 2, y0 + 9, blw, 19, 6); ctx.fill();
      ctx.strokeStyle = rare.color; ctx.globalAlpha = 0.8; ctx.lineWidth = 1.2;
      roundRect(x + cw / 2 - blw / 2, y0 + 9, blw, 19, 6); ctx.stroke(); ctx.globalAlpha = 1;
      ctx.fillStyle = rare.color; ctx.fillText(bl, x + cw / 2, y0 + 23);
      // İKON: BÜYÜK ve parlak — ne olduğu net anlaşılsın (eskisi küçük/sönük kalıyordu)
      const iy = y0 + 80, ir = 40;
      ctx.globalCompositeOperation = 'lighter';
      glow(x + cw / 2, iy, ir * 0.85, u.color, hover ? 0.4 : 0.28);   // ikonun arkasında renk halesi
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = 'rgba(0,0,0,0.42)'; ctx.beginPath(); ctx.arc(x + cw / 2, iy, ir, 0, TAU); ctx.fill();
      ctx.strokeStyle = u.color; ctx.globalAlpha = hover ? 0.95 : 0.65; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(x + cw / 2, iy, ir, 0, TAU); ctx.stroke(); ctx.globalAlpha = 1;
      const iconName = u.item || ICON_ALIAS[u.id] || u.id;
      if (!drawSpriteIcon(iconName, x + cw / 2, iy, ir * 0.95, null)) {
        ctx.globalCompositeOperation = 'lighter';
        glow(x + cw / 2, iy, 18, u.color, 0.95); glow(x + cw / 2, iy, 8, '#ffffff', 0.85);
        ctx.globalCompositeOperation = 'source-over';
      }

      ctx.fillStyle = '#fff'; ctx.font = '17px ' + HF;
      ctx.fillText(u.name, x + cw / 2, y0 + 150);
      // seviye durumu — MAKS olunca net yazar
      const atMax = lvl + 1 >= u.max;
      ctx.fillStyle = atMax ? THEME.acc2 : u.color; ctx.font = '11px ' + HF;
      ctx.fillText(isEvo ? 'ONE-TIME UPGRADE' : ('Lv ' + (lvl + 1) + ' / ' + u.max + (atMax ? '  \u2605 ' + tr('FINAL') : '')), x + cw / 2, y0 + 170);
      // AÇIKLAMA DİKEYDE ORTALANIR. Sabit y0+194'ten başlıyordu: kısa açıklamalı
      // kartlarda altta 60-70 piksellik bir delik kalıyor, uzun çevirilerde ise
      // yazı 'seç' rozetine yaklaşıyordu. Blok, seviye satırı ile alt rozet
      // arasındaki boşluğa ortalanınca her dilde ve her uzunlukta dengeli duruyor.
      ctx.fillStyle = '#cfc8bf'; ctx.font = '400 13px system-ui';
      const evoNext = EVOS.find(ev => ev.need === u.id && !upLvls[ev.id] && lvl + 1 >= ev.needLvl);
      {
        const ustSinir = y0 + 186;                       // seviye satırının altı
        const altSinir = y0 + ch - (evoNext ? 58 : 34);  // evrim ipucu varsa ona da yer bırak
        const satir = wrapSatir(u.desc, cw - 34);
        const blokY = Math.max(0, (altSinir - ustSinir) - satir * 18) / 2;
        wrapText(u.desc, x + cw / 2, ustSinir + blokY + 14, cw - 34, 18);
      }
      // evrim telegrafı: bu kartı seçmek evrimi açacaksa
      // Evrim adi ONCE cevrilir; birlesik dizede anahtar eslesmesi kaciyordu.
      if (evoNext) { ctx.fillStyle = THEME.acc2; ctx.font = '10px ' + HF; ctx.fillText('→ ' + tr(evoNext.name) + ' UNLOCKS!', x + cw / 2, y0 + ch - 46); }
      // seç tuşu rozeti
      if (hover) { ctx.fillStyle = u.color; roundRect(x + cw / 2 - 20, y0 + ch - 38, 40, 25, 6); ctx.fill(); ctx.fillStyle = '#160d08'; }
      else ctx.fillStyle = '#8a8078';
      ctx.font = '14px ' + HF;
      ctx.fillText('' + (i + 1), x + cw / 2, y0 + ch - 20);
      // YASAKLA (banish): bu kartı koşunun geri kalanında havuzdan at
      if (banishLeft > 0 && !isEvo) {
        const bx2 = x + cw - 30, by2 = y0 + 14;
        const bh2 = mx >= bx2 - 13 && mx <= bx2 + 13 && my >= by2 - 13 && my <= by2 + 13;
        ctx.fillStyle = bh2 ? 'rgba(255,90,90,0.9)' : 'rgba(255,255,255,0.10)';
        ctx.beginPath(); ctx.arc(bx2, by2, 13, 0, TAU); ctx.fill();
        ctx.strokeStyle = bh2 ? '#ffd6d6' : '#7f6a5a'; ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.arc(bx2, by2, 13, 0, TAU); ctx.stroke();
        ctx.fillStyle = bh2 ? '#2a0a0a' : '#b9a89a'; ctx.font = '700 13px system-ui';
        ctx.fillText('✕', bx2, by2 + 5);
        uiButtons.push({ x: bx2 - 13, y: by2 - 13, w: 26, h: 26, id: 'banish', data: i });
      }
    }
    ctx.textAlign = 'left';
    ctx.fillStyle = '#5a6b8c'; ctx.font = '11px ' + HF; ctx.textAlign = 'center';
    ctx.fillText('1 / 2 / 3   or   CLICK' + (banishLeft > 0 ? '     \u00B7     \u2715 = ' + tr('banish this card') + ' (' + banishLeft + ')' : ''), W / 2, y0 + ch + 26);
    ctx.textAlign = 'left';
    // yeniden dağıt (reroll) — önce bedava haklar, sonra altın
    const rc = rerollCost();
    const rlbl = freeRerolls > 0 ? '\u27F3 Reroll \u2014 FREE \u00D7' + freeRerolls + '  [R]' : '\u27F3 Reroll \u2014 ' + rc + ' gold  [R]';
    button(W / 2 - 100, y0 + ch + 40, 200, 38, rlbl, 'rerollup', null, (freeRerolls > 0 || goldRun >= rc) ? '#7bd8ff' : '#5a6b8c');
  }

  function drawGameOver() {
    ctx.fillStyle = 'rgba(6,5,4,0.76)'; ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    const isRec = score >= meta.stats.bestScore && score > 0;
    const isTimeRec = time >= meta.stats.bestTime && time > 0;
    // başlık — zafer yok, koşu sonsuz; "ne kadar dayandın" ölçülür
    ctx.font = '54px ' + HF;
    ctx.lineWidth = 5; ctx.strokeStyle = '#160d08'; ctx.lineJoin = 'round';
    ctx.strokeText('BURNED OUT', W / 2, H / 2 - 150);
    ctx.fillStyle = '#ffb347';
    ctx.fillText('BURNED OUT', W / 2, H / 2 - 150);
    // süre rekoru asıl hedef (Megabonk mantığı: dayanma süresi kovalanır)
    if (isTimeRec && time > 30) { ctx.fillStyle = THEME.acc2; ctx.font = '17px ' + HF; ctx.fillText('\u2605 NEW TIME RECORD: ' + fmtTime(time) + ' ★', W / 2, H / 2 - 118); }
    else if (isRec) { ctx.fillStyle = '#7bffce'; ctx.font = '17px ' + HF; ctx.fillText('\u2605 NEW SCORE RECORD \u2605', W / 2, H / 2 - 118); }
    else { ctx.fillStyle = '#8a8078'; ctx.font = '13px ' + HF; ctx.fillText('YOUR BEST TIME: ' + fmtTime(meta.stats.bestTime), W / 2, H / 2 - 118); }

    // döküm kartı (özellik 3)
    const cw = 460, cx = W / 2 - cw / 2, cy = H / 2 - 96, ch = 190;
    const g = ctx.createLinearGradient(cx, cy, cx, cy + ch);
    g.addColorStop(0, 'rgba(20,25,42,0.95)'); g.addColorStop(1, 'rgba(10,13,22,0.95)');
    ctx.fillStyle = g; notchRect(cx, cy, cw, ch, 12); ctx.fill();
    ctx.strokeStyle = '#ffb347'; ctx.globalAlpha = 0.4; ctx.lineWidth = 1.5; notchRect(cx, cy, cw, ch, 12); ctx.stroke(); ctx.globalAlpha = 1;
    const rows = [
      ['Time', fmtTime(time)], ['Score', '' + score], ['Level', '' + level],
      ['Kills', '' + kills], ['Bosses', '' + bossesKilled], ['Character', charDef().name],
      // 'Difficulty' her zaman 'Normal' yaziyordu (oyunda zorluk SECIMI yok).
      // Yerine kosunun ne kadar derine indigini gosteren TEHDIT carpani var.
      ['Threat', '\u00D7' + (phaseMul() < 10 ? phaseMul().toFixed(1) : Math.round(phaseMul()))],
      ['Damage taken', '' + Math.round(damageTaken)]
    ];
    ctx.font = '400 14px system-ui';
    for (let i = 0; i < rows.length; i++) {
      const col = i % 2, rr = Math.floor(i / 2);
      const rx = cx + 24 + col * (cw / 2), ry = cy + 30 + rr * 34;
      ctx.textAlign = 'left'; ctx.fillStyle = '#7f93b8'; ctx.fillText(rows[i][0], rx, ry);
      ctx.textAlign = 'right'; ctx.fillStyle = '#eaf1ff'; ctx.font = '14px ' + HF;
      ctx.fillText(rows[i][1], rx + cw / 2 - 48, ry);
      ctx.font = '400 14px system-ui';
    }
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd700'; ctx.font = '20px ' + HF;
    ctx.fillText('+ ' + korGained + ' GOLD', W / 2, cy + ch + 30);
    ctx.textAlign = 'left';
    button(W / 2 - 190, cy + ch + 48, 180, 46, 'Retry (R)', 'retry');
    button(W / 2 + 10, cy + ch + 48, 180, 46, 'Menu (Esc)', 'menu', null, '#9fb2d6');
  }

  // =====================================================================
  // LOOP
  // =====================================================================
  let last = performance.now();
  let frozen = false;
  function stepSim(dt) {
    // AGIR CEKIM YUMUSATILDI (Alex: 'ekran asiri kasiyor').
    // Bu bir donma degil, oyunu %15 hiza dusuren bir vurus efektiydi; iri
    // dusman olumu her seferinde tetikledigi icin surekli takiliyor gibi
    // hissettiriyordu. Hiz %15 -> %40, sureler de asagida yariya indi.
    if (hitStop > 0) { hitStop -= dt; dt *= 0.40; }   // öldürme anı slow-mo
    if (state === 'play') update(dt);
    shakeT += dt;
    shake -= shake * Math.min(1, dt * 8); if (shake < 0.05) shake = 0;
    menuT += dt;
    updateAsh(dt);
    fpsEMA += (1 / Math.max(dt, 1e-4) - fpsEMA) * 0.05;
    perfTick(dt);
  }
  // DAYANIKLILIK: tek bir çizim/mantık hatası oyunu tamamen kilitlemesin.
  // Hata olursa konsola yazar, o kareyi atlar ve döngü devam eder (donma yerine kurtarma).
  let errCount = 0, lastErr = null;
  function frame(now) {
    let dt = (now - last) / 1000; last = now;
    if (dt > 0.05) dt = 0.05;
    try {
      stepSim(dt);
      draw();
    } catch (err) {
      lastErr = String(err && err.message || err);
      if (errCount++ < 5) console.error('EMBER frame error (game continues):', err);
      try { ctx.restore(); } catch (e) {}          // yarım kalan save/clip durumunu toparla
      ctx.globalAlpha = 1; ctx.filter = 'none'; ctx.setLineDash([]);
      ctx.globalCompositeOperation = 'source-over';
    }
    if (!frozen) requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  // ---- ARKA PLAN SEKMESI --------------------------------------------------
  // Tarayici gorunmeyen sekmede requestAnimationFrame i durduruyor: oyuncu alt
  // taba gecip donunce oyunu DONMUS buluyordu (kullanici sikayeti). Gorunmezken
  // dongu bir zamanlayiciyla suruluyor ve GECEN GERCEK SURE yakalaniyor;
  // cizim yapilmiyor (gorunmeyen sekmede bosa is).
  // Yakalama 1 saniyeyle sinirli: uzun sure sekmeden ciktiktan sonra donunce
  // oyun bir anda dakikalarca simule edip kilitlenmesin.
  let arkaSon = 0;
  try {
    document.addEventListener('visibilitychange', () => { arkaSon = performance.now(); });
    const arkaTimer = setInterval(() => {
      if (frozen || !document.hidden) return;
      const simdi = performance.now();
      let kalan = Math.min(1, (simdi - arkaSon) / 1000);
      arkaSon = simdi;
      try { while (kalan > 0) { const adim = Math.min(kalan, 1 / 60); stepSim(adim); kalan -= adim; } }
      catch (err) { lastErr = String(err && err.message || err); errCount++; }
    }, 100);
    // Node testleri: acik bir zamanlayici surec kapanmasini engelliyor.
    if (arkaTimer && typeof arkaTimer.unref === 'function') arkaTimer.unref();
  } catch (e) {}

  // Capture/debug hook — tooling can freeze rAF, step the sim deterministically
  // (even when the tab is hidden) and drive menus/skills.
  window.__ember = {
    pause() { frozen = true; },
    resume() { if (frozen) { frozen = false; last = performance.now(); requestAnimationFrame(frame); } },
    // Test step: uses the SAME error guard as the live loop so draw errors are not
    // silently swallowed — errors() counts them.
    step(times, dt) {
      times = times || 1; dt = dt || 1 / 60;
      try {
        for (let i = 0; i < times; i++) stepSim(dt);
        draw();
      } catch (err) {
        lastErr = String(err && err.message || err); errCount++;
        try { ctx.restore(); } catch (e) {}
        ctx.globalAlpha = 1; ctx.filter = 'none'; ctx.setLineDash([]);
        ctx.globalCompositeOperation = 'source-over';
      }
      return this.state();
    },
    start() { startGame(); },
    goto(s) { state = s; },
    choose(i) { chooseUpgrade(i); },
    skill(i) { useSkill(i); },
    cheat: {
      xp(n) { xp += n; if (state === 'play' && xp >= xpNext) levelUp(); },
      // Zamanı ileri al. Boss zamanlaması ve faz duyuruları da senkronlanır ki
      // ileri sarınca hemen boss tetiklenip spawn'ı kilitlemesin (test/debug aracı).
      time(t) {
        time = t;
        nextBossAt = Math.ceil((t + 1) / 120) * 120;
        for (const ph of PHASES) if (t >= ph.at) phaseShown[ph.at] = 1;
      },
      hp(n) { player.hp = Math.min(player.maxHp, n); },
      kor(n) { meta.gold += n; },
      gold(n) { meta.gold += n; },
      buySkill(id) { buySkill(id); },
      loadout(a, b) { meta.loadout = [a, b]; },
      cds() { slotCd = [0, 0]; },
      // Gecersiz id'yi SESSIZCE kabul etmesin: charDef() Ember'e dusuyor ve test
      // "doktoru oynadim" sanip aslinda Ember'i olcuyordu.
      char(id) { if (!CHARS.some(c => c.id === id)) throw new Error('bilinmeyen karakter: ' + id);
        if (!meta.chars.includes(id)) meta.chars.push(id); meta.selChar = id; },
      item(id) { if (!ITEM_DEFS[id]) throw new Error('bilinmeyen item: ' + id); pickupItem(id); },
      bossNow() { bossPending = true; },
      // Test: SIRADAKI boss'un tipini sec. bossTier = bossCount % BOSSES.length
      // oldugu icin taze bir kosuda bossNow() hep tier 0 (Golem) doguruyordu:
      // 'THE GREAT EYE'i olctugunu saNAN bir test aslinda Golem'i olcuyordu.
      bossKind(n) { bossCount = n; },
      // Test: sahneyi bosalt. Temas hasarini GERCEKTEN olcmek icin sahnede tek
      // bir dusman olmali; yoksa olculen dusus baska dusmanlardan da gelir.
      wipe() { enemies.length = 0; ebullets.length = 0; },
      // Test: sarsintiyi dogrudan tetikle. Sarsintinin KARAKTERI (kareler arasi
      // baginti) baska turlu olculemiyor: dogal yoldan tetiklemek icin oyuncunun
      // hasar almasi ya da boss oldurmesi gerekiyor ve olcum gurultuye bogluyor.
      shake(n) { addShake(n); },
      // Test: oyuncunun canini tazele ve vurulma dokunulmazligini kaldir.
      heal() { player.hp = player.maxHp; player.hurt = 0; shieldT = 0; invulnT = 0; },
      // Tek boss'u aninda oldur (test: ganimet toplanmadan spawn olur)
      killBoss() { const b = liveBosses()[0]; if (b) { const i = enemies.indexOf(b); if (i >= 0) enemies.splice(i, 1); onBossDeath(b); } },
      killAllBosses() { for (const b of liveBosses()) { const i = enemies.indexOf(b); if (i >= 0) enemies.splice(i, 1); onBossDeath(b); } },
      bossCount() { return liveBosses().length; },
      // test: tur dagilimini olc (spawn etmeden)
      rollType() { return pickType(); },
      // test: guc dagilimini olc (dusurmeden)
      rollPower() { return rollPower(); },
      // test: kosu sonu odul egrisi
      payout(gr, sc) { return runPayout(gr, sc); },
      // olcum: sprite olcek onbellegini ac/kapa
      spriteCache(v) { SPR_ON = !!v; },
      // olcum: bolum profilini ac/kapa ve oku
      prof(v) { PROF = !!v; for (const k in profAcc) delete profAcc[k]; profN.n = 0; },
      drawMask(m) { DRAW_MASK = m === undefined ? 255 : m; return DRAW_MASK; },
      profRead() {
        const out = {};
        for (const k in profAcc) {
          const a = profAcc[k].slice().sort((x, y) => x - y);
          out[k] = a.length ? +a[a.length >> 1].toFixed(3) : 0;      // ORTANCA
        }
        out['_kare'] = profN.n;
        return out;
      },
      // test: uyarlanabilir kalite kademesini zorla
      perfLevel(v) { perfLevel = clamp(v | 0, 0, 2); trimEnemies(); return { part: perfPart(), cap: perfEnemyCap() }; },
      // test: belirli tipteki ilk dusmani oldur (ganimet yolu calisir)
      killType(t) { const e = enemies.find(x => x.type === t); if (e) hurtEnemy(e, 1e9, true); return !!e; },
      // ÖLÇÜM: tüm yükseltmeleri MEŞRU tavanına çek — her kartı max seviyesine kadar
      // GERÇEKTEN uygular. maxAllUpgrades() yalnızca upLvls'i doldurur, apply()
      // çağırmaz; o yüzden zırh/hasar/can gerçekte işlenmiyor ve denge ölçümleri
      // yanlış çıkıyordu. Denge ölçümünün referans "tam build"i budur.
      fullBuild() {
        for (const u of UPGRADES) {
          if (u.ranged && !isRanged()) continue;
          while ((upLvls[u.id] || 0) < u.max) { u.apply(); upLvls[u.id] = (upLvls[u.id] || 0) + 1; }
        }
        for (const u of CHAR_UPGRADES) {
          if (u.char !== meta.selChar) continue;
          while ((upLvls[u.id] || 0) < u.max) { u.apply(); upLvls[u.id] = (upLvls[u.id] || 0) + 1; }
        }
        for (const ev of EVOS) if (!upLvls[ev.id] && (upLvls[ev.need] || 0) >= ev.needLvl) { ev.apply(); upLvls[ev.id] = 1; }
        for (const it of runItems) it.lvl = 5;
        return { dmg: Math.round(player.damage), orbs: player.orbs, maxHp: Math.round(player.maxHp),
                 mitig: +Math.max(0.4, 1 - (player.armor || 0) - 0.07 * itemLvl('shell')).toFixed(3) };
      },
      // test: tum yukseltmeleri maksa cek (kart havuzu bosalinca kilitlenme testi)
      maxAllUpgrades() {
        for (const u of UPGRADES) upLvls[u.id] = u.max;
        for (const u of CHAR_UPGRADES) upLvls[u.id] = u.max;
        for (const e of EVOS) upLvls[e.id] = 1;
        for (const it of runItems) it.lvl = 5;
      },
      // Elit dusman (modifikatorlu) aninda, oyuncunun yaninda: elit ROZETI gorsel testi
      eliteNow() {
        spawnElite();
        const e = enemies.filter(x => x.elite).pop();
        if (e) { e.x = player.x + 140; e.y = player.y; e.spawnT = 0; e.entered = 1; }
        return e ? { mod: e.mod, name: e.modName } : null;
      },
      statue() {
        spawnStatue();
        const st = enemies.filter(e => e.type === 'statue').pop();
        if (st) { st.x = player.x + 150; st.y = player.y; }
      },
      tp(x, y) { player.x = x; player.y = y; },
      // Test aracı: KESİN ölüm. Ödüller artık mıknatısla kendiliğinden toplandığı için
      // ölümsüzlük/hayalet powerup'ı üstüne gelip testi bozabiliyordu — hepsi sıfırlanır.
      die() { shieldT = 0; invulnT = 0; ghostT = 0; player.hurt = 0; player.armor = 0; player.hp = 1; damagePlayer(99999); },
      api(u) { meta.api = u; },
      online() { ensureOnline(); },
      // TEST: cevrimici profili ve DOLU bir arkadas listesi taklit et (ag yok).
      // Ayarlar'in sag sutunu ve Sirlama'nin arkadas sekmesi EN UZUN hallerine
      // ancak boyle geliyor; bos listeyle test edilince yerlesim hatalari gizli
      // kaliyordu (10 arkadasta tuslar son iki satirin uzerine biniyordu).
      fakeOnline(n) {
        meta.online = { id: 'test', secret: 'test', code: '5A9F2C' };
        online.up = true; online.checkedAt = Date.now();
        online.friends = [];
        for (let i = 0; i < (n || 0); i++)
          online.friends.push({ name: 'Oyuncu' + (i + 1), best: 90000 - i * 1234, time: 900 - i * 37, code: 'AB' + (1000 + i) });
        online.friendsAt = Date.now();
      },
      // Test: siralama satirlarini DUSMANCA ama YASAL veriyle doldur.
      // Satirlar bugune dek yalnizca kisa ASCII adlarla (Oyuncu1) cizilmisti;
      // oysa sunucu ada 32 karaktere kadar izin veriyor, yerel kayit ise
      // "ad · karakter" birlestiriyor ve CJK harfleri iki kat genis.
      fakeRows(mod, n, ad, skor, sure, sv) {
        const A = ad === undefined ? "Oyuncu" : ad;
        const S = skor === undefined ? 90000 : skor;
        const T = sure === undefined ? 900 : sure;
        const L = sv === undefined ? 40 : sv;
        if (mod === "friends") {
          meta.online = meta.online || { id: "test", secret: "test", code: "5A9F2C" };
          online.up = true; online.checkedAt = Date.now();
          online.friends = [];
          for (let i = 0; i < n; i++) online.friends.push({ name: A, best: S, time: T, code: "AB" + (1000 + i) });
          online.friendsAt = Date.now();
        } else if (mod === "global") {
          meta.online = meta.online || { id: "test", secret: "test", code: "5A9F2C" };
          online.up = true; online.checkedAt = Date.now();
          online.board = [];
          for (let i = 0; i < n; i++) online.board.push({ name: A, score: S, time: T, char: "sword", level: L });
          online.boardAt = Date.now();
        } else {
          meta.board = [];
          for (let i = 0; i < n; i++) meta.board.push({ n: A, s: S, t: T, l: L, k: 9999, d: Date.now() });
        }
      },
      fetchFriends() { fetchFriends(); },      // test: istemci tarafı arkadaş çekimi
      fetchBoard() { fetchGlobalBoard(); },    // test: istemci tarafı küresel sıralama
      up(id) { upLvls[id] = (upLvls[id] || 0) + 1; },
      applyUp(id) { const u = UPGRADES.find(x => x.id === id); if (u) { u.apply(); upLvls[id] = (upLvls[id] || 0) + 1; } },
      diff(id) { meta.diff = id; },
      spawn(type) { const e = spawnEnemy(player.x + 200, player.y, type); return e ? Math.round(e.maxHp) : 0; },
      // belirli koordinatta düşman (ekran-içi/ekran-dışı hasar testleri için)
      // TIP DOGRULANIR: spawnEnemy bilinmeyen tipi SESSIZCE 'chaser'a dusuruyor.
      // Bir test 'elite' (elitler spawnElite ile dogar) ya da yazim hatasi
      // gecince chaser olculup 'o sprite cizilmedi' diye YANLIS hata veriyordu.
      spawnAt(x, y, type) {
        const GECERLI = ['chaser', 'dart', 'brute', 'spitter', 'splitter', 'swarm', 'bomber',
          'healer', 'charger', 'summoner', 'juggernaut', 'wraith', 'reaper'];
        if (type !== undefined && GECERLI.indexOf(type) < 0)
          throw new Error('spawnAt: bilinmeyen tip "' + type + '" (elit icin eliteNow, heykel icin statue kullan)');
        const e = spawnEnemy(x, y, type); if (e) e.spawnT = 0; return e;
      },
      // belirli koordinata hasar uygula (hurtEnemy yolunu kullanır → ekran kuralı geçerli)
      hit(x, y, dmg) { let n = 0; for (const e of enemies) if (dist2(e.x, e.y, x, y) < 40 * 40) { hurtEnemy(e, dmg); n++; } return n; },
      challengeAccept() { uiAction({ id: 'chaccept' }); },
      bossTp(x, y) { const b = liveBosses()[0]; if (b) { b.x = x; b.y = y; } },   // test: boss'u ekran dışına al
      perk(id, n) { meta.perks = meta.perks || {}; meta.perks[id] = n; saveMeta(); },
      banish(i) { banishChoice(i); },
      reroll2() { choices = pickChoices(); },   // test: ücretsiz yeniden dağıt
      ui(id, data) { uiAction({ id, data }); },
      skipSwap() { skipSwap(); },
      // menzil dışı ödül sürüklenmesini aç/kapat (test: ganimet yerde kalsın)
      noPull(v) { noPull = !!v; },
      // yerdeki tüm ödülleri temizle (test: taze ganimet ölçümü için)
      clearDrops() { goldDrops.length = 0; itemDrops.length = 0; hearts.length = 0; chests.length = 0; powerups.length = 0; },
      // sandık HARİÇ her şeyi temizle (test: sandığı tek başına açtır)
      clearOthers() { goldDrops.length = 0; itemDrops.length = 0; hearts.length = 0; powerups.length = 0; },
      // belirli koordinata ödül bırak
      dropAt(x, y, kind) {
        if (kind === 'gold') goldDrops.push({ x, y, v: 5, ph: 0 });
        else if (kind === 'chest') chests.push({ x, y, ph: 0 });
        else if (kind === 'heart') hearts.push({ x, y, ph: 0 });
        else if (kind === 'item') itemDrops.push({ x, y, id: randItem(), ph: 0 });
        else if (kind && kind.indexOf('item:') === 0) itemDrops.push({ x, y, id: kind.slice(5), ph: 0 });   // test: belirli item
        else dropPower(x, y, kind);
      },
      splitter() { const e = spawnEnemy(player.x + 120, player.y, 'splitter'); return e; },
      elite() { spawnElite(); },
      decoy() { decoys.push({ x: player.x + 40, y: player.y, life: 4, pulse: 0 }); },
      evo(id) { const e = EVOS.find(x => x.id === id); if (e) { e.apply(); upLvls[id] = 1; } },
      nohit(t) { noHitT = t; },
      reroll() { rerollUpgrade(); },
      treasure() { const p = { x: player.x + 150, y: player.y }; enemies.push({ type: 'treasure', x: p.x, y: p.y, r: 15, hp: 100, maxHp: 100, speed: 165, dmg: 0, score: 100, xpv: 3, color: '#ffd700', ocd: 0, ph: 0, rot: 0, ang: 0, rFull: 15, spawnT: 0, ttl: 12 }); },
      magnetNow() { dropPower(player.x, player.y, 'magnet'); },
      power(kind) { dropPower(player.x + 20, player.y, kind); },
      dropGold(x, y, v) { goldDrops.push({ x, y, v: v || 10, ph: 0 }); return [x, y]; },
      shop() { openShop(); },
      buyShop(i) { buyShopItem(i); },
      suppressMerchant(v) { merchSuppressed = !!v; },
      merchant() { merchants.push({ x: player.x + 30, y: player.y, ph: 0 }); },
      godhp() { player.maxHp = 100000; player.hp = 100000; },
      // OLCUM ICIN DOKUNULMAZLIK. godhp() maxHp'yi KALICI olarak 100.000 yapiyor
      // ve "oyuncu oluyor mu" / "can calma tavani" olcumlerini gecersiz kiliyor.
      // Bu ise oyunun kendi dokunulmazlik sayacini kullanir: hicbir degeri bozmaz.
      invuln(sn) { invulnT = sn === undefined ? 5 : sn; player.hp = player.maxHp; },
      // ölçüm: gelen hasarın oyuncuya YANSIYAN oranı (zırh + Taş Kabuk, taban 0.4).
      // Denge ölçümünde "düşman kaç vuruşta öldürür" sorusunun cevabı buna bağlı.
      mitig() { return +Math.max(0.4, 1 - (player.armor || 0) - 0.07 * itemLvl('shell')).toFixed(3); },
      // test: seçili dilin biçimlendirme çıktıları (tarih yereli + süre birimi)
      locale() { return { date: DATE_LOCALE[meta.lang || 'en'] || null, play: fmtPlay(65), tarih: fmtDate(0) }; },
      setgoldRun(n) { goldRun = n; },
      // ÖLÇÜM: tek bir düşmanı öldürmek kaç saniye sürüyor (gerçek build, gerçek
      // silahlar). dps() 1e9 canlı bir kuklayla ölçüyor; şifacı düşmanlar ve ölüm
      // patlaması zincirleri o ölçümü bozuyor. Burada sahne her karede temizlenir,
      // yalnızca hedef kalır ve sabit mesafede tutulur.
      // Düşman KENARDAN doğar ve normal şekilde yaklaşır — gerçek koşudaki ömrü budur.
      // Sabit mesafede çivilenirse yörünge küreleri aynı karede üst üste vuruyor ve
      // ölçüm "1 karede öldü" diyor; ekranın uzağına konursa oyun döngüsü onu siliyor.
      // Sahne her karede temizlenir (tek hedef), oyuncunun canı dolu tutulur.
      // DENGE ÖLÇÜMÜ: gerçek koşuda düşman ömürleri (doğum→ölüm), tipe göre.
      // Kukla hedefe vurarak ölçmek çarpıtıyordu: sabit noktaya çivilenen düşmana
      // 8 yörünge küresi aynı karede değiyor ve saniyede 150.000 hasar çıkıyordu;
      // sahneyi temizleyerek "ölene kadar say" ise düşmanın kendisini silebiliyordu.
      // omur(true) sayacı açar/sıfırlar, omur() biriken istatistiği döndürür.
      omur(ac) {
        if (ac !== undefined) { OMUR = ac ? { __t0: time } : null; return !!OMUR; }
        const out = {};
        for (const k in OMUR) {
          if (k.indexOf('__') === 0) continue;
          const a = OMUR[k].slice().sort((x, y) => x - y);
          out[k] = { n: a.length, ort: +(a.reduce((s, v) => s + v, 0) / a.length).toFixed(2),
                     ortanca: +a[a.length >> 1].toFixed(2), enUzun: +a[a.length - 1].toFixed(2) };
        }
        // Oyuncunun saniyedeki TOPLAM hasar üretimi (tüm düşmanlara). Sahnenin
        // dolup dolmayacağını bu belirliyor: gelen toplam can bunu aşarsa tavan
        // dolar ve bir daha boşalmaz.
        // `OMUR.__t0 || time` YANLISTI: sayac kosu basinda aciliyor ve __t0 = 0
        // oluyor; 0 falsy oldugu icin ifade `time`e dusup sn'yi 0.001 yapiyordu.
        // Sonuc: saniyelik hasar 1000 KAT buyuk okunuyordu (47/sn yerine 2.8 milyon)
        // ve "oyuncu absurt hasar veriyor" diye yanlis bir teshise goturuyordu.
        const t0 = OMUR.__t0 === undefined ? time : OMUR.__t0;
        const sn = Math.max(0.001, time - t0);
        out.__hasarSn = Math.round((OMUR.__hasar || 0) / sn);
        out.__altin = OMUR.__altin || {};
        out.__enBuyuk = Math.round(OMUR.__enBuyuk || 0);
        out.__enBuyukTip = OMUR.__enBuyukTip || null;
        return out;
      },
      dps(secs) {                                     // hasar çıktısı ölçümü: tek kukla düşmana X sn ateş
        enemies.length = 0;
        const dummy = spawnEnemy(player.x + 90, player.y, 'brute');
        dummy.hp = dummy.maxHp = 1e9; dummy.spawnT = 0; dummy.speed = 0;
        const before = dummy.hp;
        for (let f = 0; f < secs * 60; f++) { dummy.hp = Math.min(dummy.hp, dummy.maxHp); update(1 / 60); }
        const dealt = before - dummy.hp;
        return Math.round(dealt / secs);
      }
    },
    state() {
      const types = {};
      for (const e of enemies) types[e.type] = (types[e.type] || 0) + 1;
      return {
        state, time: +time.toFixed(1), score, kills, level, hp: Math.ceil(player.hp),
        enemies: enemies.length, types, particles: particles.length,
        upgrades: Object.assign({}, upLvls),
        choices: choices.map(c => c.name),
        kor: meta.gold, gold: meta.gold, goldRun, loadout: meta.loadout.slice(),
        // KUSANILAN degil SAHIP OLUNAN yetenekler: loadout satin alinmamis bir id
        // de tutabiliyor. Test "yetenek gercekten acildi mi" diye buna bakmali,
        // yoksa parasi yetmediginde sessizce bos yere geciyor.
        skills: meta.skills.slice(),
        challengeMul, itemSkips, banishLeft, freeRerolls, revivesLeft,
        banished: Object.keys(banished),
        char: meta.selChar, items: runItems.map(it => it.id + ':' + it.lvl),
        swingT: +Math.max(0,swingT).toFixed(2), swingA: +(swingA||0).toFixed(2), punchT: +Math.max(0,punchT).toFixed(2),
        combo: comboN, warn: +Math.max(0, bossWarnT).toFixed(1), hordeT: +hordeT.toFixed(1), hordeCount,
        noHit: +noHitT.toFixed(1), noHitTier: noHitTier(), decoys: decoys.length,
        diff: (diff || DIFFS.normal).id, bossesKilled, evos: EVOS.filter(e => upLvls[e.id]).map(e => e.id),
        xpNext, crit: +(player.crit || 0).toFixed(2), runBuffs: Object.assign({}, runBuffs),
        merchants: merchants.length,
        perfLevel, fps: Math.round(fpsEMA), shopItems: shopItems.map(s => s.id + (s.sold ? ':sold' : '')),
        maxHp: player.maxHp, orbs: player.orbs, dmg: player.damage,
        introduced: Object.keys(introduced), banner: bannerT > 0 ? bannerTxt : null, flash: +flash.toFixed(2),
        menace: +menace().toFixed(2), shakeMax: 7,
        magnetAll: +Math.max(0, magnetAllT).toFixed(1), rerolls, milestones: Object.keys(milestoneShown),
        powerups: powerups.map(p => p.kind), haste: +Math.max(0, hasteT).toFixed(1), rage: +Math.max(0, rageT).toFixed(1), invuln: +Math.max(0, invulnT).toFixed(1),
        daily: meta.daily ? meta.daily.quests.map(q => q.id + (q.done ? ':done' : '')) : null,
        boss: (() => { const b = liveBosses()[0]; return b ? { name: b.name, hp: Math.ceil(b.hp), mode: b.mode, x: Math.round(b.x), y: Math.round(b.y) } : null; })(),
        bosses: liveBosses().length,
        merchants: merchants.length,
        drops: {
          gold: goldDrops.length, items: itemDrops.length, powerups: powerups.length, hearts: hearts.length, chests: chests.length,
          chestAt: chests[0] ? [Math.round(chests[0].x), Math.round(chests[0].y)] : null,
          itemAt: itemDrops[0] ? [Math.round(itemDrops[0].x), Math.round(itemDrops[0].y)] : null,
          goldAt: goldDrops[0] ? [Math.round(goldDrops[0].x), Math.round(goldDrops[0].y)] : null
        },
        cds: slotCd.map(x => +Math.max(0, x).toFixed(1)),
        fx: { ghost: +Math.max(0, ghostT).toFixed(1), shield: +Math.max(0, shieldT).toFixed(1), freeze: +Math.max(0, freezeT).toFixed(1), zones: trailZones.length, vortices: vortices.length }
      };
    },
    // test/debug: canlı düşman detayları
    // test/debug: BUYUYEN her dizinin boyutu (FPS dususu avciligi icin)
    peekPerf() {
      return { ek: { item: itemDrops.length, kalp: hearts.length, guc: powerups.length,
        sandik: chests.length, is: scorch.length, iz: trailZones.length, girdap: vortices.length,
        halka: rings.length, nova: novas.length, mermi: bullets.length, dmermi: ebullets.length,
        koz: motes.length, toast: toasts.length, trCache: trCache.size } };
    },
    // test: oyuncunun TUM sayisal alanlari. state() yalnizca bir avuc alan
    // gosteriyor; "bu kart gercekten bir sey degistiriyor mu" denetimi eksik
    // alanlar yuzunden yanlislikla KIRMIZI yaniyordu (fireRate, pierce, cdr...).
    peekPlayer() {
      const out = {};
      for (const k in player) { const v = player[k]; if (typeof v === 'number' || typeof v === 'boolean') out[k] = v; }
      return out;
    },
    peek() { return enemies.map((e, i) => ({ i, type: e.type, hp: Math.round(e.hp), maxHp: Math.round(e.maxHp), mod: e.mod || null, gen: e.gen || 0, boss: !!e.boss, x: Math.round(e.x), y: Math.round(e.y), r: Math.round(e.r), dmg: Math.round(e.dmg || 0),
      // spd: kacis botu ileri bakis yaparken dusmanin ne kadar yaklasacagini
      // bilmek zorunda; olmadan dusmanlari SABIT saniyor ve olcum iyimser cikiyor.
      spd: Math.round(e.speed || 0), frz: e.frz > 0 ? 1 : 0 })); },
    // Ucusan DUSMAN MERMILERI. Denge testi mermi hasarini ARITMETIKLE
    // turetiyordu (temas * oran); oran kodda degisince test eski oranla hesap
    // yapip yanlis yuzde uretiyordu. Artik gercek merminin kendi degeri okunur.
    peekEBullets() { return ebullets.map(b => ({ x: Math.round(b.x), y: Math.round(b.y), r: b.r, dmg: b.dmg })); },
    // Ekranda duran BILDIRIMLER (evre geri sayimi gibi akisi bolmeyen duyurular
    // baska turlu dogrulanamiyor: kendi kendine gelip soniyorlar).
    peekToasts() { return toasts.map(t => t.raw); },
    // çizim/simülasyon hatası sayacı — sürüm öncesi regresyon testi için
    errors() { return { count: errCount, last: lastErr }; },
    // test: wrapFit kac kez metni kutusuna SIGDIRAMADI (9 px tabanina ragmen)
    wrapOverflow() { return wrapTasma; },
    cacheSize() { return trCache.size; },
    lang(id) { setLang(id); },
    tr(v) { return tr(v); },                    // test: yerelleştirme
    peekInput() { return textInput ? { title: textInput.title, value: textInput.value } : null; },
    // test: tus alanlari + arayuz olcegi (kucuk pencerede tiklama dogrulugu)
    // W/H = tuslarin CIZILDIGI alan (olcekliyken sanal 1024x700), ekranin kendisi degil.
    // Ikisi karisirsa "tasma yok" testi bos yere gecer; ekran olculeri ayrica veriliyor.
    peekUi() {
      const olcekli = uiScaled() && uiS !== 1;
      return {
        s: uiS, ox: uiOx, oy: uiOy,
        W: olcekli ? UI_W : W, H: olcekli ? UI_H : H,
        ekranW: W, ekranH: H,
        panel: sonPanel && Object.assign({}, sonPanel),
        buttons: uiButtons.map(b => ({ id: b.id, data: b.data, x: b.x, y: b.y, w: b.w, h: b.h })),
        // KARTLAR AYRI BIR LISTE (cardRects) ve tiklama ONCE onlara bakiyor,
        // sonra uiButtons a dusuyor. Yani bir kart bir tusun ustune binerse
        // tiklamayi CALAR. Oyunun en cok tiklanan yuzeyi buydu ve testlere
        // hic gorunmuyordu.
        kartlar: cardRects.map(r => ({ x: r.x, y: r.y, w: r.w, h: r.h }))
      };
    },
    peekChallenges() { return challenges.map(c => ({ x: Math.round(c.x), y: Math.round(c.y), ttl: Math.round(c.ttl) })); },
    peekMotes() {
      let best = 1e9;
      for (const m of motes) best = Math.min(best, Math.hypot(m.x - player.x, m.y - player.y));
      return { n: motes.length, enYakin: motes.length ? Math.round(best) : -1, oyuncuR: player.r,
        magnet: player.magnet, magnetR: Math.round(210 * (1 + 0.45 * player.magnet)), xp, xpNext,
        hiz: Math.round(player.speed), oyuncu: [Math.round(player.x), Math.round(player.y)] };
    },
    // çevrimiçi önbellek (arkadaş listesi / küresel sıralama) — uçtan uca test için
    onlineCache() { return { friends: online.friends, board: online.board, api: API_URL() }; },
    // yerdeki ödüllerin konumu (mıknatıs çekimi testleri için)
    peekDrops() {
      return {
        gold: goldDrops.map(g => ({ x: g.x, y: g.y, v: g.v })),
        powerups: powerups.map(p => ({ x: p.x, y: p.y, kind: p.kind })),
        hearts: hearts.map(h => ({ x: h.x, y: h.y })),
        items: itemDrops.map(d => ({ x: d.x, y: d.y, id: d.id })),
        merchants: merchants.map(m => ({ x: Math.round(m.x), y: Math.round(m.y) }))
      };
    },
    kill(i) { if (enemies[i]) enemies[i].hp = 0; },
    killType(t) { for (const e of enemies) if (e.type === t) e.hp = 0; }
  };
})();
