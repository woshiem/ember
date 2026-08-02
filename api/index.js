// EMBER online API — Vercel sunucusuz islevi.
//
// Ayni uc noktalar, ayni mantik: her sey server/core.js'ten geliyor. Buradaki
// tek is, Vercel'in istek/yanit nesnelerini core'un bekledigi bicime cevirmek.
//
// Depolama: Redis Redis (REST). Vercel entegrasyonu su degiskenleri projeye
// kendisi enjekte eder:
//   KV_REST_API_URL / KV_REST_API_TOKEN
// Bunlar yoksa islev 503 doner — oyun bunu "cevrimici kapali" olarak gosterir,
// oyuncuyu bos yere bekletmez.
'use strict';
const { pickStore } = require('../server/stores');
const { createCore, createLimiter, clientIp } = require('../server/core');

const HAS_STORE = !!((process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL) &&
  (process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN)) ||
  !!(process.env.MONGODB_URI || process.env.MONGO_URL);

// Sunucusuz islevde modul kapsami sicak cagrilar arasinda paylasilir, soguk
// baslangicta sifirlanir. Hiz siniri bu yuzden "en iyi caba" — asil koruma
// core'daki akil sinirlari ve auth.
let core = null, limited = null;
function boot() {
  if (core) return core;
  const store = pickStore(process.env);
  core = createCore(store);
  limited = createLimiter(60, 60000);
  return core;
}

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Access-Control-Max-Age': '86400',
  'Cache-Control': 'no-store'
};

module.exports = async function handler(req, res) {
  const done = (status, obj) => {
    for (const k in CORS) res.setHeader(k, CORS[k]);
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.status(status).send(JSON.stringify(obj));
  };

  if (req.method === 'OPTIONS') return done(200, {});
  if (!HAS_STORE) return done(503, { error: 'storage not configured' });

  const u = new URL(req.url, 'http://x');
  // Yol ?p= ile geliyor (vercel.json rewrite'i ekliyor). Once dosya adindan
  // okunuyordu ama IC ICE yol (/friends/add) Vercel'in api/ yonlendirmesiyle
  // eslesmiyor ve 404 donuyordu; tek segmentli yollar calisirken o calismiyordu.
  const p = u.searchParams.get('p');
  const pathname = p ? ('/' + String(p).replace(/^\/+/, '')) : (u.pathname.replace(/^\/api/, '') || '/');
  const { routes } = boot();
  const handlerFn = routes[req.method + ' ' + pathname];
  if (!handlerFn) return done(404, { error: 'not found' });

  const ip = clientIp(req.headers, (req.socket && req.socket.remoteAddress) || '?');
  // Bellekteki sinir sunucusuz ortamda "en iyi caba" — asil sinir core icinde,
  // depo uzerinden ve GERCEKTEN paylasilan sayacla uygulaniyor.
  if (limited(ip)) return done(429, { error: 'rate' });

  // Vercel govdeyi cogu zaman ayristirir; dize geldiyse biz ayristiririz.
  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body || '{}'); } catch (e) { body = {}; } }
  if (!body) body = {};

  try {
    const [status, obj] = await handlerFn(body, u.searchParams, ip);
    return done(status, obj);
  } catch (e) {
    console.error('error:', e && e.message);
    return done(500, { error: 'internal' });
  }
};
