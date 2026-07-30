// EMBER online server — MongoDB (production) + db.json fallback (dev/test).
//
//   MongoDB:   MONGODB_URI="mongodb+srv://..." node server.js
//   dev/test:  node server.js                  (no URI -> db.json)
//
// Env:
//   PORT          listen port (default 3020)
//   MONGODB_URI   Atlas connection string (or MONGO_URL)
//   MONGODB_DB    database name (default "ember")
//   SERVE_STATIC  "1" to also serve the game files from ../  (local play).
//                 Deliberately OFF by default: on a host like Render the parent
//                 directory is the whole repo and must never be exposed.
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = process.env.PORT || 3020;
const MONGODB_URI = process.env.MONGODB_URI || process.env.MONGO_URL || '';
const DB_NAME = process.env.MONGODB_DB || 'ember';
const DB_FILE = path.join(__dirname, 'db.json');
const SERVE_STATIC = process.env.SERVE_STATIC === '1';

// ---------------------------------------------------------------------------
// STORAGE ABSTRACTION — one interface, two backends (MongoDB or a JSON file)
// Profile doc: { id, secret, code, name, best, bestChar, bestLevel, bestTime,
//                games, friends: [id...], created, seen }
// ---------------------------------------------------------------------------
function createMongoStore() {
  const { MongoClient } = require('mongodb');
  const client = new MongoClient(MONGODB_URI, { maxPoolSize: 10, serverSelectionTimeoutMS: 15000 });
  let col = null;
  const ready = client.connect().then(async () => {
    col = client.db(DB_NAME).collection('profiles');
    await col.createIndex({ id: 1 }, { unique: true });
    await col.createIndex({ code: 1 }, { unique: true });
    await col.createIndex({ best: -1 });
    await col.createIndex({ bestTime: -1 });
    console.log('MongoDB connected -> database:', DB_NAME);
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
    count: () => col.countDocuments()
  };
}

function createFileStore() {
  let db = { profiles: {} };
  try { db = Object.assign(db, JSON.parse(fs.readFileSync(DB_FILE, 'utf8'))); } catch (e) {}
  let dirty = false;
  const flush = () => {
    if (!dirty) return; dirty = false;
    try { fs.writeFileSync(DB_FILE, JSON.stringify(db)); } catch (e) { console.error('db.json write failed:', e.message); }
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
    async count() { return all().length; }
  };
}

const store = MONGODB_URI ? createMongoStore() : createFileStore();

// ---------------------------------------------------------------------------
const newId = () => crypto.randomBytes(12).toString('hex');
const newSecret = () => crypto.randomBytes(16).toString('hex');
async function newCode() {
  for (let i = 0; i < 50; i++) {
    const c = crypto.randomBytes(3).toString('hex').toUpperCase();
    if (!(await store.getByCode(c))) return c;
  }
  return crypto.randomBytes(4).toString('hex').toUpperCase();
}

// Rate limit: 60 requests per IP per minute. The map is swept so a long-running
// server does not accumulate an entry for every IP that ever connected.
const rate = new Map();
function limited(ip) {
  const now = Date.now();
  const r = rate.get(ip) || { n: 0, t: now };
  if (now - r.t > 60000) { r.n = 0; r.t = now; }
  r.n++; rate.set(ip, r);
  return r.n > 60;
}
const sweep = setInterval(() => {
  const cut = Date.now() - 120000;
  for (const [ip, r] of rate) if (r.t < cut) rate.delete(ip);
}, 60000);
sweep.unref();

// Behind Render/Railway/Cloudflare the socket address is the proxy, so every
// player would share one rate-limit bucket. Use the forwarded client IP.
function clientIp(req) {
  const f = req.headers['x-forwarded-for'];
  if (f) return String(f).split(',')[0].trim();
  return req.socket.remoteAddress || '?';
}

async function auth(body) {
  if (!body || !body.id) return null;
  const p = await store.getById(body.id);
  return p && p.secret === body.secret ? p : null;
}

// Leaderboard names are public, so they get filtered. This is not a moral filter,
// it is a store-compliance one: a public list full of slurs is a real problem for
// a Steam release. Matching is done on a de-leetspeaked, symbol-stripped form so
// "f_u_c_k" and "sh1t" do not slip through.
//
// Two lists on purpose. Substring matching alone hits the Scunthorpe problem —
// the English town contains a slur, and so do plenty of real names. So only
// unmistakable strings are matched anywhere; everything else must be a whole word.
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
  // "f_u_c_k" / "f.u.c.k" collapse to one run of letters
  const flat = de.replace(/[^a-z]/g, '');
  if (BANNED_ANY.some(w => flat.includes(w))) return false;
  // whole-word list: split on anything that is not a letter
  const words = de.split(/[^a-z]+/).filter(Boolean);
  if (words.some(w => BANNED_WORD.includes(w))) return false;
  // a single-word name that IS the slur, written without separators
  if (words.length === 0 && BANNED_WORD.includes(flat)) return false;
  return true;
}
function cleanName(n) {
  const s = String(n == null ? '' : n).replace(/[<>"'&\\]/g, '').replace(/\s+/g, ' ').trim().slice(0, 20);
  if (!s) return 'Player';
  return nameIsClean(s) ? s : 'Player';
}

function send(res, status, obj) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
    'Cache-Control': 'no-store'
  });
  res.end(JSON.stringify(obj));
}

const routes = {
  async 'POST /register'(body) {
    const id = newId(), secret = newSecret(), code = await newCode();
    await store.create({
      id, secret, code, name: cleanName(body.name),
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

  async 'POST /score'(body) {
    const p = await auth(body);
    if (!p) return [403, { error: 'auth' }];
    const score = Math.floor(Number(body.score) || 0);
    const level = Math.floor(Number(body.level) || 1);
    const time = Math.floor(Number(body.time) || 0);
    const kills = Math.floor(Number(body.kills) || 0);
    // Sanity bounds. These are not anti-cheat (a local game can always be edited),
    // they only stop absurd values from destroying the public board.
    if (score < 0 || score > 50000000) return [400, { error: 'sanity' }];
    if (level < 1 || level > 500) return [400, { error: 'sanity' }];
    if (time < 0 || time > 86400) return [400, { error: 'sanity' }];
    if (kills < 0 || kills > 2000000) return [400, { error: 'sanity' }];
    // A run cannot produce more score than is physically reachable in its duration.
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

  // ?by=time ranks by survival time (the game's real metric); default is score.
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

  async 'POST /friends/add'(body) {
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
    const list = [];
    for (const fid of (p.friends || [])) {
      const f = await store.getById(fid);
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

  // Render/UptimeRobot health probe. Kept cheap on purpose.
  async 'GET /health'() {
    return [200, { ok: true, storage: store.kind, profiles: await store.count(), uptime: Math.round(process.uptime()) }];
  }
};

// ---------------------------------------------------------------------------
// STATIC FILES (opt-in, local play only).
// Opening index.html over file:// stops the browser from drawing local PNGs into
// the canvas, so BASLAT.bat serves the game from this server instead. On a public
// host this stays off — WEB_ROOT is the parent directory, i.e. the whole project.
// ---------------------------------------------------------------------------
const WEB_ROOT = path.join(__dirname, '..');
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.webp': 'image/webp', '.ico': 'image/x-icon', '.json': 'application/json',
  '.woff2': 'font/woff2', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.svg': 'image/svg+xml'
};

function serveStatic(pathname, res) {
  let rel = decodeURIComponent(pathname);
  if (rel === '/' || rel === '') rel = '/index.html';
  const fp = path.join(WEB_ROOT, rel);
  if (path.relative(WEB_ROOT, fp).startsWith('..')) return send(res, 403, { error: 'forbidden' });
  fs.stat(fp, (err, st) => {
    if (err || !st.isFile()) return send(res, 404, { error: 'not found' });
    res.writeHead(200, {
      'Content-Type': MIME[path.extname(fp).toLowerCase()] || 'application/octet-stream',
      'Content-Length': st.size,
      'Cache-Control': 'no-cache'
    });
    fs.createReadStream(fp).pipe(res);
  });
}

const server = http.createServer((req, res) => {
  if (req.method === 'OPTIONS') return send(res, 200, {});
  const u = new URL(req.url, 'http://x');
  const handler = routes[req.method + ' ' + u.pathname];
  if (!handler) {
    // Static files skip the rate limit — one page load pulls 80+ images.
    if (req.method === 'GET' && SERVE_STATIC) return serveStatic(u.pathname, res);
    return send(res, 404, { error: 'not found' });
  }
  if (limited(clientIp(req))) return send(res, 429, { error: 'rate' });
  const run = (body) => Promise.resolve()
    .then(() => handler(body, u.searchParams))
    .then(([st, obj]) => send(res, st, obj))
    .catch(e => { console.error('error:', e.message); send(res, 500, { error: 'internal' }); });
  if (req.method === 'GET') return run(null);
  let raw = '';
  req.on('data', c => { raw += c; if (raw.length > 10000) req.destroy(); });
  req.on('end', () => { let body = {}; try { body = JSON.parse(raw || '{}'); } catch (e) {} run(body); });
});

server.keepAliveTimeout = 65000;   // above typical proxy idle timeouts

store.ready
  .then(() => server.listen(PORT, () => {
    console.log('EMBER server up (' + store.kind + ') on port ' + PORT +
      (SERVE_STATIC ? ' — serving game files' : ''));
  }))
  .catch(e => { console.error('Startup failed (storage):', e.message); process.exit(1); });

// Hosts send SIGTERM on redeploy; finish in-flight requests and flush the file store.
let closing = false;
function shutdown(sig) {
  if (closing) return; closing = true;
  console.log(sig + ' received, shutting down');
  server.close(() => {
    Promise.resolve(store.close && store.close()).finally(() => process.exit(0));
  });
  setTimeout(() => process.exit(0), 8000).unref();
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
