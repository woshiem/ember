// EMBER online API — SAF mantik. HTTP yok, dosya sistemi yok, sunucu yok.
//
// Neden ayri: ayni uc noktalar iki yerde calisiyor — server/server.js (Node HTTP
// sunucusu, Render/VPS/yerel) ve api/index.js (Vercel sunucusuz islev). Mantigi
// iki kez yazmak, iki surumun birbirinden ayrilmasi demektir; build.py/build.mjs
// ile bunu bir kez yasadik.
'use strict';
const crypto = require('crypto');

// ---------------------------------------------------------------------------
// Isim filtresi. Siralama isimleri herkese acik oldugu icin suzuluyor. Bu ahlaki
// bir filtre degil, magaza uyumu meselesi: kufur dolu herkese acik bir liste
// Steam yayini icin gercek bir sorun. Esleme, leet cozulmus ve simgeleri atilmis
// bicimde yapiliyor ki "f_u_c_k" ve "sh1t" de yakalansin.
//
// Iki liste bilerek. Tek basina alt dize eslemesi Scunthorpe problemine giriyor —
// Ingiltere'deki o kasabanin adinda kufur geciyor, bircok gercek isimde de. Bu
// yuzden yalnizca tartismasiz diziler her yerde eslenir; digerleri TAM KELIME olmali.
const BANNED_ANY = ['nigg', 'faggot', 'fuck', 'orospu', 'pezevenk', 'yarrak',
  'gotveren', 'amcik', 'sikik', 'hitler'];
const BANNED_WORD = ['shit', 'cunt', 'rape', 'nazi', 'bitch', 'whore',
  'penis', 'vagina', 'pussy', 'anal', 'porn', 'slut'];

const deLeet = (s) => String(s).toLowerCase()
  .replace(/[àáâãä]/g, 'a').replace(/[èéêë]/g, 'e').replace(/[ìíîï]/g, 'i')
  .replace(/[òóôõö]/g, 'o').replace(/[ùúûü]/g, 'u').replace(/[çć]/g, 'c')
  .replace(/[ışş]/g, 's').replace(/[ğ]/g, 'g')
  .replace(/0/g, 'o').replace(/1/g, 'i').replace(/3/g, 'e').replace(/4/g, 'a')
  .replace(/5/g, 's').replace(/7/g, 't').replace(/@/g, 'a').replace(/\$/g, 's');

function nameIsClean(n) {
  const de = deLeet(n);
  const flat = de.replace(/[^a-z]/g, '');            // "f_u_c_k" tek diziye iner
  if (BANNED_ANY.some(w => flat.includes(w))) return false;
  const words = de.split(/[^a-z]+/).filter(Boolean);
  if (words.some(w => BANNED_WORD.includes(w))) return false;
  if (words.length === 0 && BANNED_WORD.includes(flat)) return false;
  return true;
}
function cleanName(n) {
  const s = String(n == null ? '' : n).replace(/[<>"'&\\]/g, '').replace(/\s+/g, ' ').trim().slice(0, 20);
  if (!s) return 'Player';
  return nameIsClean(s) ? s : 'Player';
}

// ---------------------------------------------------------------------------
// Hiz siniri: IP basina dakikada 60 istek. Harita suptulyor ki uzun calisan bir
// sunucu, baglanan her IP icin sonsuza dek kayit tutmasin.
function createLimiter(max, windowMs) {
  max = max || 60; windowMs = windowMs || 60000;
  const rate = new Map();
  const sweep = setInterval(() => {
    const cut = Date.now() - windowMs * 2;
    for (const [ip, r] of rate) if (r.t < cut) rate.delete(ip);
  }, windowMs);
  if (sweep.unref) sweep.unref();
  return function limited(ip) {
    const now = Date.now();
    const r = rate.get(ip) || { n: 0, t: now };
    if (now - r.t > windowMs) { r.n = 0; r.t = now; }
    r.n++; rate.set(ip, r);
    return r.n > max;
  };
}

// Render/Railway/Cloudflare arkasinda soket adresi vekil sunucununki olur, yani
// tum oyuncular tek bir hiz siniri kovasini paylasirdi. Iletilen istemci IP'sini kullan.
function clientIp(headers, fallback) {
  const f = headers && (headers['x-forwarded-for'] || headers['X-Forwarded-For']);
  if (f) return String(f).split(',')[0].trim();
  return fallback || '?';
}

// ---------------------------------------------------------------------------
const newId = () => crypto.randomBytes(12).toString('hex');
const newSecret = () => crypto.randomBytes(16).toString('hex');

function createCore(store) {
  // PAYLASILAN hiz siniri. Bellekteki sayac sunucusuz ortamda ise yaramiyor
  // (her istek baska bir ornege dusebilir); sayac deponun kendisinde tutulunca
  // sinir gercekten global oluyor. Depo desteklemiyorsa sessizce devre disi.
  async function shared(anahtar, tavan, saniye) {
    if (!store.bump) return false;
    try {
      const n = await store.bump('rl:' + anahtar, saniye);
      return n > tavan;
    } catch (e) { return false; }   // sayac calismiyorsa istegi ENGELLEME
  }
  async function newCode() {
    for (let i = 0; i < 50; i++) {
      const c = crypto.randomBytes(3).toString('hex').toUpperCase();
      if (!(await store.getByCode(c))) return c;
    }
    return crypto.randomBytes(4).toString('hex').toUpperCase();
  }

  async function auth(body) {
    if (!body || !body.id) return null;
    const p = await store.getById(body.id);
    return p && p.secret === body.secret ? p : null;
  }

  const routes = {
    async 'POST /register'(body, q, ip) {
      // Kimlik dogrulamasi olmayan TEK yazma yolu, yani kotuye kullanimin
      // gelecegi yer burasi. IP basina gunde 5 profil fazlasiyla yeterli.
      if (await shared('reg:' + (ip || '?'), 5, 86400)) return [429, { error: 'rate' }];
      const id = newId(), secret = newSecret(), code = await newCode();
      await store.create({
        id, secret, code, name: cleanName(body && body.name),
        best: 0, bestChar: '', bestLevel: 1, bestTime: 0, games: 0,
        friends: [], created: Date.now(), seen: Date.now()
      });
      return [200, { id, secret, code }];
    },

    async 'POST /rename'(body) {
      const p = await auth(body);
      if (!p) return [403, { error: 'auth' }];
      const name = cleanName(body.name);
      await store.update(p.id, { name });
      return [200, { ok: true, name }];
    },

    async 'POST /score'(body, q, ip) {
      if (await shared('w:' + (ip || '?'), 120, 3600)) return [429, { error: 'rate' }];
      const p = await auth(body);
      if (!p) return [403, { error: 'auth' }];
      const score = Math.floor(Number(body.score) || 0);
      const level = Math.floor(Number(body.level) || 1);
      const time = Math.floor(Number(body.time) || 0);
      const kills = Math.floor(Number(body.kills) || 0);
      // Akil siniri. Bunlar hile korumasi DEGIL (yerel bir oyun her zaman
      // duzenlenebilir), yalnizca sacma degerlerin herkese acik listeyi
      // mahvetmesini engeller.
      if (score < 0 || score > 50000000) return [400, { error: 'sanity' }];
      if (level < 1 || level > 500) return [400, { error: 'sanity' }];
      if (time < 0 || time > 86400) return [400, { error: 'sanity' }];
      if (kills < 0 || kills > 2000000) return [400, { error: 'sanity' }];
      // Bir kosu, suresinde fiziken ulasilabilecekten fazla skor uretemez.
      if (score > 20000 + time * 3000) return [400, { error: 'sanity' }];

      const ch = { seen: Date.now(), games: (p.games || 0) + 1 };
      if (body.name) ch.name = cleanName(body.name);
      if (score > (p.best || 0)) {
        ch.best = score;
        ch.bestChar = String(body.char || '').replace(/[^a-z]/gi, '').slice(0, 16);
        ch.bestLevel = level;
      }
      if (time > (p.bestTime || 0)) ch.bestTime = time;
      await store.update(p.id, ch);

      const best = ch.best !== undefined ? ch.best : (p.best || 0);
      const bestTime = ch.bestTime !== undefined ? ch.bestTime : (p.bestTime || 0);
      const [rank, timeRank] = await Promise.all([
        store.betterThan('best', best),
        store.betterThan('bestTime', bestTime)
      ]);
      return [200, { rank: rank + 1, timeRank: timeRank + 1, best, bestTime }];
    },

    // ?by=time sureye gore siralar (oyunun gercek olcusu); varsayilan skor.
    async 'GET /leaderboard'(body, q) {
      const by = (q && q.get('by')) === 'time' ? 'bestTime' : 'best';
      const rows = await store.top(50, by);
      return [200, {
        by: by === 'bestTime' ? 'time' : 'score',
        top: rows.map(p => ({
          name: p.name, score: p.best || 0, time: p.bestTime || 0,
          char: p.bestChar || '', level: p.bestLevel || 1, when: p.seen
        }))
      }];
    },

    async 'POST /friends/add'(body, q, ip) {
      if (await shared('w:' + (ip || '?'), 120, 3600)) return [429, { error: 'rate' }];
      const p = await auth(body);
      if (!p) return [403, { error: 'auth' }];
      const f = await store.getByCode(String(body.code || '').toUpperCase().replace(/[^0-9A-F]/g, ''));
      if (!f || f.id === p.id) return [404, { error: 'code' }];
      if ((p.friends || []).length >= 100) return [400, { error: 'full' }];
      await store.addFriend(p.id, f.id);
      return [200, { friend: { name: f.name, best: f.best, time: f.bestTime || 0, code: f.code } }];
    },

    async 'GET /friends'(body, q) {
      const p = await store.getById(q.get('id'));
      if (!p) return [404, { error: 'profile' }];
      // Arkadaslar PARALEL cekiliyor. Sirali dongude 100 arkadas 100 ardisik
      // Redis gidis-donusu demekti; oyuncu Profil ekranini acar acmaz bekliyordu.
      const kayitlar = await Promise.all((p.friends || []).map(fid => store.getById(fid)));
      const list = [];
      for (const f of kayitlar) {
        if (f) list.push({ name: f.name, best: f.best || 0, time: f.bestTime || 0, code: f.code, seen: f.seen });
      }
      list.sort((a, b) => b.best - a.best);
      return [200, { friends: list }];
    },

    async 'GET /profile'(body, q) {
      const p = await store.getById(q.get('id'));
      if (!p) return [404, { error: 'profile' }];
      return [200, {
        name: p.name, best: p.best || 0, bestTime: p.bestTime || 0,
        bestLevel: p.bestLevel || 1, games: p.games || 0, code: p.code
      }];
    },

    // "Beni unut": oyuncu kendi profilini silebilir. id + secret ister, yani
    // yalnizca profilin sahibi calistirabilir.
    async 'POST /forget'(body) {
      const p = await auth(body);
      if (!p) return [403, { error: 'auth' }];
      if (!store.remove) return [501, { error: 'unsupported' }];
      await store.remove(p.id, p.code);
      return [200, { ok: true }];
    },

    // Saglik yoklamasi. Oyun da bunu kullaniyor: cevrimici bolumun acik mi kapali
    // mi oldugunu bundan anliyor, bu yuzden UCUZ kalmali.
    async 'GET /health'() {
      return [200, {
        ok: true, storage: store.kind, profiles: await store.count(),
        uptime: Math.round(typeof process !== 'undefined' && process.uptime ? process.uptime() : 0)
      }];
    }
  };

  return { routes, auth, newCode };
}

module.exports = { createCore, createLimiter, clientIp, cleanName, nameIsClean };
