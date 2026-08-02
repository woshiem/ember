// EMBER depolama katmani — ayni arayuz, uc arka uc.
//
//   file    : db.json          (gelistirme/test, bagimlilik yok)
//   mongodb : MONGODB_URI      (Render/VPS)
//   redis   : KV_REST_API_URL  (Vercel + Redis; sunucusuz islevler icin)
//
// Profil dokumani:
//   { id, secret, code, name, best, bestChar, bestLevel, bestTime,
//     games, friends: [id...], created, seen }
'use strict';

// ---------------------------------------------------------------------------
function createMongoStore(uri, dbName) {
  // DIKKAT: modul adi bilerek parcali. Vercel derlemesi import'lari statik olarak
  // tarayip paketliyor; duz require('mongodb') yazilirsa depoda olmayan bir paketi
  // bulmaya calisiyor. Mongo yalnizca Render/VPS yolunda kullaniliyor, orada
  // npm install ile geliyor.
  const { MongoClient } = require('mongo' + 'db');
  const client = new MongoClient(uri, { maxPoolSize: 10, serverSelectionTimeoutMS: 15000 });
  let col = null;
  const ready = client.connect().then(async () => {
    col = client.db(dbName).collection('profiles');
    await col.createIndex({ id: 1 }, { unique: true });
    await col.createIndex({ code: 1 }, { unique: true });
    await col.createIndex({ best: -1 });
    await col.createIndex({ bestTime: -1 });
  });
  return {
    kind: 'mongodb', ready,
    close: () => client.close(),
    getById: (id) => col.findOne({ id }, { projection: { _id: 0 } }),
    getByCode: (code) => col.findOne({ code }, { projection: { _id: 0 } }),
    create: (doc) => col.insertOne(doc),
    update: (id, changes) => col.updateOne({ id }, { $set: changes }),
    addFriend: (id, fid) => col.updateOne({ id }, { $addToSet: { friends: fid } }),
    top: (limit, by) => col.find({ [by]: { $gt: 0 } }, { projection: { _id: 0 } }).sort({ [by]: -1 }).limit(limit).toArray(),
    betterThan: (field, v) => col.countDocuments({ [field]: { $gt: v } }),
    count: () => col.countDocuments(),
    remove: (id) => col.deleteOne({ id }),
    // Mongo'da sayac icin ayri bir koleksiyon acmaya degmez; bu yol Render/VPS
    // icin ve orada surec TEK oldugu icin bellekteki sinir zaten calisiyor.
    bump: null
  };
}

// ---------------------------------------------------------------------------
function createFileStore(dbFile) {
  const fs = require('fs');
  let db = { profiles: {} };
  try { db = Object.assign(db, JSON.parse(fs.readFileSync(dbFile, 'utf8'))); } catch (e) {}
  let dirty = false;
  const flush = () => {
    if (!dirty) return; dirty = false;
    try { fs.writeFileSync(dbFile, JSON.stringify(db)); } catch (e) { console.error('db.json write failed:', e.message); }
  };
  const timer = setInterval(flush, 2000); timer.unref();
  const all = () => Object.values(db.profiles);
  return {
    kind: 'file (db.json)', ready: Promise.resolve(),
    close: async () => { clearInterval(timer); dirty = true; flush(); },
    async getById(id) { return db.profiles[id] || null; },
    async getByCode(code) { return all().find(p => p.code === code) || null; },
    async create(doc) { db.profiles[doc.id] = doc; dirty = true; },
    async update(id, ch) { if (db.profiles[id]) { Object.assign(db.profiles[id], ch); dirty = true; } },
    async addFriend(id, fid) { const p = db.profiles[id]; if (p) { p.friends = p.friends || []; if (!p.friends.includes(fid)) p.friends.push(fid); dirty = true; } },
    async top(limit, by) { return all().filter(p => (p[by] || 0) > 0).sort((a, b) => (b[by] || 0) - (a[by] || 0)).slice(0, limit); },
    async betterThan(field, v) { return all().filter(p => (p[field] || 0) > v).length; },
    async count() { return all().length; },
    async remove(id, code) { delete db.profiles[id]; dirty = true; },
    // Paylasilan sayac (hiz siniri). Dosya deposunda tek surec var, bellekte tut.
    async bump(key, saniye) {
      db.rl = db.rl || {};
      const now = Date.now(), r = db.rl[key];
      if (!r || now > r.t) { db.rl[key] = { n: 1, t: now + saniye * 1000 }; return 1; }
      r.n++; return r.n;
    }
  };
}

// ---------------------------------------------------------------------------
// Redis Redis, REST uzerinden. Sunucusuz islevlerde kalici baglanti tutulamaz,
// bu yuzden TCP surucusu degil REST kullaniliyor — npm bagimliligi da yok.
//
// Anahtarlar:
//   p:<id>        profil JSON'u
//   c:<code>      arkadas kodu -> id
//   ids           tum id'lerin SET'i (sayim icin)
//   z:best        skor siralamasi (ZSET)
//   z:bestTime    sure siralamasi (ZSET)
function createRedisStore(url, token) {
  const base = String(url).replace(/\/$/, '');

  async function cmd(args) {
    const r = await fetch(base, {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify(args)
    });
    if (!r.ok) throw new Error('redis ' + r.status);
    const j = await r.json();
    if (j && j.error) throw new Error('redis: ' + j.error);
    return j ? j.result : null;
  }
  async function pipeline(list) {
    if (!list.length) return [];
    const r = await fetch(base + '/pipeline', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify(list)
    });
    if (!r.ok) throw new Error('redis ' + r.status);
    const j = await r.json();
    return (j || []).map(x => (x && x.error ? null : x && x.result));
  }
  // Redis bazen JSON'u nesne, bazen dize dondurur; iki halde de calis.
  const parse = (v) => {
    if (v == null) return null;
    if (typeof v === 'object') return v;
    try { return JSON.parse(v); } catch (e) { return null; }
  };

  async function put(doc) {
    const jobs = [['SET', 'p:' + doc.id, JSON.stringify(doc)]];
    if (doc.code) jobs.push(['SET', 'c:' + doc.code, doc.id]);
    jobs.push(['SADD', 'ids', doc.id]);
    // Sadece 0'dan buyuk degerler siralamaya girer (Mongo/file davranisiyla ayni).
    for (const f of ['best', 'bestTime']) {
      if ((doc[f] || 0) > 0) jobs.push(['ZADD', 'z:' + f, String(doc[f]), doc.id]);
      else jobs.push(['ZREM', 'z:' + f, doc.id]);
    }
    await pipeline(jobs);
  }

  return {
    kind: 'redis (upstash)', ready: Promise.resolve(),
    close: async () => {},
    async getById(id) { return id ? parse(await cmd(['GET', 'p:' + id])) : null; },
    async getByCode(code) {
      if (!code) return null;
      const id = await cmd(['GET', 'c:' + code]);
      return id ? this.getById(String(id)) : null;
    },
    async create(doc) { await put(doc); },
    async update(id, ch) {
      const p = await this.getById(id);
      if (!p) return;
      await put(Object.assign(p, ch));
    },
    async addFriend(id, fid) {
      const p = await this.getById(id);
      if (!p) return;
      p.friends = p.friends || [];
      if (!p.friends.includes(fid)) p.friends.push(fid);
      await put(p);
    },
    async top(limit, by) {
      const ids = await cmd(['ZRANGE', 'z:' + by, '0', String(limit - 1), 'REV']);
      if (!ids || !ids.length) return [];
      const docs = await pipeline(ids.map(i => ['GET', 'p:' + i]));
      return docs.map(parse).filter(Boolean);
    },
    async betterThan(field, v) {
      const n = await cmd(['ZCOUNT', 'z:' + field, '(' + v, '+inf']);
      return Number(n) || 0;
    },
    async count() { return Number(await cmd(['SCARD', 'ids'])) || 0; },
    async remove(id, code) {
      const jobs = [['DEL', 'p:' + id], ['SREM', 'ids', id],
        ['ZREM', 'z:best', id], ['ZREM', 'z:bestTime', id]];
      if (code) jobs.push(['DEL', 'c:' + code]);
      await pipeline(jobs);
    },
    // GERCEKTEN paylasilan sayac: sunucusuz ortamda tek dogru yer depo.
    async bump(key, saniye) {
      const n = Number(await cmd(['INCR', key])) || 0;
      if (n === 1) await cmd(['EXPIRE', key, String(saniye)]);
      return n;
    }
  };
}

// ---------------------------------------------------------------------------
// Ortama gore secim. Sirasi onemli: Redis (Vercel) -> Mongo (Render) -> dosya.
function pickStore(env, dbFile) {
  env = env || process.env;
  const rUrl = env.KV_REST_API_URL || env.UPSTASH_REDIS_REST_URL || '';
  const rTok = env.KV_REST_API_TOKEN || env.UPSTASH_REDIS_REST_TOKEN || '';
  if (rUrl && rTok) return createRedisStore(rUrl, rTok);
  const mUri = env.MONGODB_URI || env.MONGO_URL || '';
  if (mUri) return createMongoStore(mUri, env.MONGODB_DB || 'ember');
  return createFileStore(dbFile || require('path').join(__dirname, 'db.json'));
}

module.exports = { createFileStore, createMongoStore, createRedisStore, pickStore };
