// Vercel sunucusuz islevinin testi: yol eslemesi, CORS, depo yokken davranis.
// Gercek Vercel'e ihtiyac yok — islev duz bir (req, res) fonksiyonu.
//
//   node server/api.test.js
'use strict';
const os = require('os');
const path = require('path');

let pass = 0, fail = 0;
function check(name, ok, extra) {
  if (ok) { pass++; console.log('PASS  ' + name); }
  else { fail++; console.log('FAIL  ' + name + (extra !== undefined ? '  << ' + JSON.stringify(extra) : '')); }
}

// Vercel'in req/res nesnelerinin ihtiyac duyulan kadari
function fakeRes() {
  const r = { headers: {}, code: 0, body: null };
  r.setHeader = (k, v) => { r.headers[k.toLowerCase()] = v; };
  r.status = (c) => { r.code = c; return r; };
  r.send = (b) => { r.body = b; return r; };
  return r;
}
const call = async (handler, method, url, body) => {
  const req = { method, url, headers: { 'x-forwarded-for': '9.9.9.9' }, socket: {}, body };
  const res = fakeRes();
  await handler(req, res);
  let json = null;
  try { json = JSON.parse(res.body); } catch (e) {}
  return { code: res.code, json, headers: res.headers };
};

const API = path.join(__dirname, '..', 'api', 'index.js');

(async () => {
  // ---- 1) DEPO TANIMLI DEGIL: 503 donmeli.
  // Bu onemli — oyun bunu "cevrimici kapali" diye okuyup oyuncuyu bekletmiyor.
  // 404 donseydi oyun "sunucu var ama yol yok" sanip soguk baslangic beklerdi.
  delete process.env.KV_REST_API_URL; delete process.env.KV_REST_API_TOKEN;
  delete process.env.UPSTASH_REDIS_REST_URL; delete process.env.UPSTASH_REDIS_REST_TOKEN;
  delete process.env.MONGODB_URI; delete process.env.MONGO_URL;
  delete require.cache[require.resolve(API)];
  let handler = require(API);

  let r = await call(handler, 'GET', '/api/health');
  check('depo yokken 503', r.code === 503 && r.json && r.json.error === 'storage not configured', r);
  check('depo yokken bile CORS var', r.headers['access-control-allow-origin'] === '*', r.headers);

  r = await call(handler, 'OPTIONS', '/api/health');
  check('OPTIONS 200 (on ucus)', r.code === 200, r);

  // ---- 2) DEPO TANIMLI: gercek yollar calismali (dosya deposu uzerinden).
  // Not: pickStore Redis/Mongo yoksa dosyaya duser; MONGODB_URI vermeden
  // HAS_STORE'u acmak icin sahte bir Redis adresi yerine dosya deposunu
  // dogrudan kullanacagimizi belirtmek adina MONGO degil KV degiskeni veriyoruz.
  const srv = require('http').createServer((rq, rs) => {
    let raw = ''; rq.on('data', c => { raw += c; });
    rq.on('end', () => {
      const kv = srv.__kv || (srv.__kv = new Map());
      const sets = srv.__sets || (srv.__sets = new Map());
      const zs = srv.__zs || (srv.__zs = new Map());
      const z = k => zs.get(k) || (zs.set(k, new Map()), zs.get(k));
      const st = k => sets.get(k) || (sets.set(k, new Set()), sets.get(k));
      const run = a => {
        const c = String(a[0]).toUpperCase();
        if (c === 'SET') { kv.set(a[1], String(a[2])); return 'OK'; }
        if (c === 'GET') return kv.has(a[1]) ? kv.get(a[1]) : null;
        if (c === 'SADD') { st(a[1]).add(a[2]); return 1; }
        if (c === 'SCARD') return st(a[1]).size;
        if (c === 'ZADD') { z(a[1]).set(a[3], Number(a[2])); return 1; }
        if (c === 'ZREM') { z(a[1]).delete(a[2]); return 1; }
        if (c === 'ZRANGE') {
          const rev = a.includes('REV');
          const arr = [...z(a[1]).entries()].sort((x, y) => rev ? y[1] - x[1] : x[1] - y[1]);
          return arr.slice(Number(a[2]), Number(a[3]) < 0 ? undefined : Number(a[3]) + 1).map(x => x[0]);
        }
        if (c === 'INCR') { const v = (Number(kv.get(a[1])) || 0) + 1; kv.set(a[1], String(v)); return v; }
        if (c === 'EXPIRE') return 1;
        if (c === 'DEL') { const vardi = kv.has(a[1]); kv.delete(a[1]); return vardi ? 1 : 0; }
        if (c === 'SREM') { st(a[1]).delete(a[2]); return 1; }
        if (c === 'ZCOUNT') {
          const lo = String(a[2]); const excl = lo.startsWith('(');
          const lv = Number(excl ? lo.slice(1) : lo);
          let n = 0; for (const v of z(a[1]).values()) if (excl ? v > lv : v >= lv) n++;
          return n;
        }
        throw new Error('bilinmeyen: ' + c);
      };
      let body = []; try { body = JSON.parse(raw || '[]'); } catch (e) {}
      rs.setHeader('content-type', 'application/json');
      try {
        if (rq.url.endsWith('/pipeline')) rs.end(JSON.stringify(body.map(a => ({ result: run(a) }))));
        else rs.end(JSON.stringify({ result: run(body) }));
      } catch (e) { rs.end(JSON.stringify({ error: e.message })); }
    });
  });
  await new Promise(res2 => srv.listen(0, res2));
  process.env.KV_REST_API_URL = 'http://127.0.0.1:' + srv.address().port;
  process.env.KV_REST_API_TOKEN = 'sahte';
  delete require.cache[require.resolve(API)];
  delete require.cache[require.resolve(path.join(__dirname, 'stores.js'))];
  delete require.cache[require.resolve(path.join(__dirname, 'core.js'))];
  handler = require(API);

  r = await call(handler, 'GET', '/api/health');
  check('health 200', r.code === 200 && r.json && r.json.ok === true, r);
  check('health depo turunu bildiriyor', r.json && /redis/.test(r.json.storage), r.json);

  r = await call(handler, 'POST', '/api/register', { name: 'Alex' });
  check('kayit acildi', r.code === 200 && r.json && r.json.id && r.json.code, r.json);
  const prof = r.json;

  r = await call(handler, 'POST', '/api/score',
    { id: prof.id, secret: prof.secret, name: 'Alex', score: 1234, char: 'ember', level: 5, time: 90, kills: 40 });
  check('skor yazildi ve sira dondu', r.code === 200 && r.json.rank === 1 && r.json.best === 1234, r.json);

  r = await call(handler, 'GET', '/api/leaderboard');
  check('siralama okunuyor', r.code === 200 && r.json.top.length === 1 && r.json.top[0].name === 'Alex', r.json);

  r = await call(handler, 'GET', '/api?p=leaderboard&by=time');
  check('sureye gore siralama', r.code === 200 && r.json.by === 'time' && r.json.top[0].time === 90, r.json);

  r = await call(handler, 'POST', '/api/score', { id: prof.id, secret: 'YANLIS', score: 5 });
  check('yanlis secret 403', r.code === 403, r);

  r = await call(handler, 'POST', '/api/score',
    { id: prof.id, secret: prof.secret, score: 999999999, time: 5 });
  check('sacma skor reddedildi', r.code === 400 && r.json.error === 'sanity', r.json);

  // IC ICE YOL — canlida yakalandi: /friends/add 404 donuyordu. Yol artik
  // dosya adindan degil ?p= parametresinden okunuyor; iki bicim de calismali.
  const r2 = await call(handler, 'POST', '/api?p=register', { name: 'Kanka' });
  check('?p= ile kayit', r2.code === 200 && r2.json.code, r2.json);
  r = await call(handler, 'POST', '/api?p=friends/add', { id: prof.id, secret: prof.secret, code: r2.json.code });
  check('ic ice yol eslendi (?p=friends/add)', r.code === 200 && r.json.friend && r.json.friend.name === 'Kanka', r.json);
  const r3 = await call(handler, 'POST', '/api/register', { name: 'Eski' });
  check('eski bicim (/api/register) da calisiyor', r3.code === 200 && r3.json.code, r3.json);

  r = await call(handler, 'GET', '/api?p=friends&id=' + prof.id);
  check('arkadas listesi', r.code === 200 && r.json.friends.length === 1, r.json);

  r = await call(handler, 'GET', '/api/bilinmeyen');
  check('bilinmeyen yol 404', r.code === 404, r);

  // kufur filtresi islevden de gecmeli
  r = await call(handler, 'POST', '/api/register', { name: 'fuck' });
  const p3 = await call(handler, 'GET', '/api/profile?id=' + r.json.id);
  check('kufurlu isim temizlendi', p3.json.name === 'Player', p3.json);
  r = await call(handler, 'POST', '/api/register', { name: 'Scunthorpe' });
  const p4 = await call(handler, 'GET', '/api/profile?id=' + r.json.id);
  check('Scunthorpe engellenmedi', p4.json.name === 'Scunthorpe', p4.json);

  // ---- 3) PAYLASILAN HIZ SINIRI: /register kimlik dogrulamasiz TEK yazma yolu.
  // Sinirsiz kayit, Redis gunluk kotasini bitirip siralamayi komple kapatabilir.
  // (Ayni IP'den 5'ten fazla kayit reddedilmeli.)
  {
    let redVar = false, kod = 0;
    for (let i = 0; i < 9; i++) {
      const x = await call(handler, 'POST', '/api?p=register', { name: 'Spam' + i });
      if (x.code === 429) { redVar = true; kod = x.code; break; }
    }
    check('kayit spami engellendi (429)', redVar, { kod });
  }

  // ---- 4) "BENI UNUT": oyuncu kendi profilini silebilmeli
  {
    // yeni IP -> sinira takilmasin
    const req2 = async (m, u2, b) => {
      const rq = { method: m, url: u2, headers: { 'x-forwarded-for': '5.5.5.5' }, socket: {}, body: b };
      const rs = fakeRes(); await handler(rq, rs);
      let j = null; try { j = JSON.parse(rs.body); } catch (e) {}
      return { code: rs.code, json: j };
    };
    const p = await req2('POST', '/api?p=register', { name: 'Gidecek' });
    check('silinecek profil olustu', p.code === 200, p.json);
    let f = await req2('POST', '/api?p=forget', { id: p.json.id, secret: 'YANLIS' });
    check('yanlis secret ile silinemez', f.code === 403, f);
    f = await req2('POST', '/api?p=forget', { id: p.json.id, secret: p.json.secret });
    check('profil silindi', f.code === 200 && f.json.ok === true, f.json);
    const g = await req2('GET', '/api?p=profile&id=' + p.json.id);
    check('silinen profil artik yok', g.code === 404, g);
  }

  // ---- 5) DAGITIM AYARI ILE KOD AYNI FIKIRDE MI?
  // Vercel yollari vercel.json'daki rewrite listesinden esliyor. Yeni bir uc nokta
  // yazip listeye eklemeyi unutmak CANLIDA sessiz 404 demek — /forget tam boyle
  // kacti: butun testler geciyordu, canlida yol yoktu. Liste artik koddan dogrulaniyor.
  {
    const fs = require('fs');
    const { createCore } = require('./core');
    const { createFileStore } = require('./stores');
    const vj = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'vercel.json'), 'utf8'));
    const rw = vj.rewrites || [];
    const { routes } = createCore(createFileStore(path.join(os.tmpdir(), 'ember-rw-' + Date.now() + '.json')));
    const yollar = [...new Set(Object.keys(routes).map(k => k.split(' ')[1]))];

    const eksik = yollar.filter(y => !rw.some(r => r.source === y));
    check('her uc noktanin vercel.json eslesmesi var', eksik.length === 0, { eksik });

    const yanlis = rw.filter(r => '/api?p=' + String(r.source).slice(1) !== r.destination);
    check('rewrite hedefi kaynakla ayni', yanlis.length === 0, yanlis);

    const olu = rw.filter(r => !yollar.includes(r.source));
    check('vercel.json icinde olu yol yok', olu.length === 0, olu.map(r => r.source));
  }

  srv.close();
  console.log('\n==== API: ' + pass + ' PASS, ' + fail + ' FAIL ====');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
