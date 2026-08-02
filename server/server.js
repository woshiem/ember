// EMBER online sunucusu — Node HTTP sarmalayicisi.
//
//   yerel/test:  node server.js                        (db.json)
//   MongoDB:     MONGODB_URI="mongodb+srv://..." node server.js
//   Redis:     KV_REST_API_URL=... KV_REST_API_TOKEN=... node server.js
//
// Uc noktalarin MANTIGI burada degil, core.js'te — ayni mantik Vercel sunucusuz
// islevinde de (api/index.js) calisiyor ve tek kaynaktan gelmeli.
//
// Env:
//   PORT          dinlenecek port (varsayilan 3020)
//   SERVE_STATIC  "1" ise oyun dosyalarini da ../ altindan sunar (yerel oynama).
//                 Bilerek KAPALI: Render gibi bir barindiricida ust dizin tum
//                 depo demek ve asla disari acilmamali.
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');

const { pickStore } = require('./stores');
const { createCore, createLimiter, clientIp } = require('./core');

const PORT = process.env.PORT || 3020;
const SERVE_STATIC = process.env.SERVE_STATIC === '1';

const store = pickStore(process.env, path.join(__dirname, 'db.json'));
const { routes } = createCore(store);
const limited = createLimiter(60, 60000);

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

// ---------------------------------------------------------------------------
// STATIK DOSYALAR (istege bagli, yalnizca yerel oynama).
// index.html'i file:// ile acmak tarayicinin yerel PNG'leri canvas'a cizmesini
// engelliyor, bu yuzden BASLAT.bat oyunu bu sunucudan servis ediyor. Herkese
// acik bir barindiricida bu KAPALI kalir — WEB_ROOT ust dizin, yani tum proje.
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
    // Statik dosyalar hiz sinirina takilmaz — tek sayfa yuklemesi 80+ gorsel ceker.
    if (req.method === 'GET' && SERVE_STATIC) return serveStatic(u.pathname, res);
    return send(res, 404, { error: 'not found' });
  }
  const ip = clientIp(req.headers, req.socket.remoteAddress);
  if (limited(ip)) return send(res, 429, { error: 'rate' });
  const run = (body) => Promise.resolve()
    .then(() => handler(body, u.searchParams, ip))
    .then(([st, obj]) => send(res, st, obj))
    .catch(e => { console.error('error:', e.message); send(res, 500, { error: 'internal' }); });
  if (req.method === 'GET') return run(null);
  let raw = '';
  req.on('data', c => { raw += c; if (raw.length > 10000) req.destroy(); });
  req.on('end', () => { let body = {}; try { body = JSON.parse(raw || '{}'); } catch (e) {} run(body); });
});

server.keepAliveTimeout = 65000;   // tipik vekil bosta kalma sureleri uzerinde

store.ready
  .then(() => server.listen(PORT, () => {
    console.log('EMBER server up (' + store.kind + ') on port ' + PORT +
      (SERVE_STATIC ? ' — serving game files' : ''));
  }))
  .catch(e => { console.error('Startup failed (storage):', e.message); process.exit(1); });

// Barindiricilar yeniden dagitimda SIGTERM gonderir; ucusan istekleri bitir ve
// dosya deposunu diske yaz.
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
