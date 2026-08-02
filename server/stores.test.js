// Depolama katmani testi: AYNI davranis uc arka uctan da beklenir.
//
// Redis icin kimlik bilgisi gerekmiyor — Redis'in REST protokolunu konusan
// kucuk bir SAHTE sunucu ayaga kaldiriliyor. Boylece "kodu yazdim ama hic
// calistirmadim" durumuna dusmuyoruz.
//
//   node server/stores.test.js
'use strict';
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createFileStore, createRedisStore } = require('./stores');

let pass = 0, fail = 0;
function check(name, ok, extra) {
  if (ok) { pass++; console.log('PASS  ' + name); }
  else { fail++; console.log('FAIL  ' + name + (extra !== undefined ? '  << ' + JSON.stringify(extra) : '')); }
}

// ---------------------------------------------------------------------------
// SAHTE UPSTASH: ihtiyac duyulan komutlari bellekte uygular.
function fakeUpstash() {
  const kv = new Map();          // string -> string
  const sets = new Map();        // key -> Set
  const zsets = new Map();       // key -> Map(member -> score)
  const z = k => zsets.get(k) || (zsets.set(k, new Map()), zsets.get(k));
  const st = k => sets.get(k) || (sets.set(k, new Set()), sets.get(k));

  function run(a) {
    const c = String(a[0]).toUpperCase();
    if (c === 'SET') { kv.set(a[1], String(a[2])); return 'OK'; }
    if (c === 'GET') { return kv.has(a[1]) ? kv.get(a[1]) : null; }
    if (c === 'SADD') { st(a[1]).add(a[2]); return 1; }
    if (c === 'SCARD') { return st(a[1]).size; }
    if (c === 'ZADD') { z(a[1]).set(a[3], Number(a[2])); return 1; }
    if (c === 'ZREM') { z(a[1]).delete(a[2]); return 1; }
    if (c === 'ZRANGE') {
      const rev = a.includes('REV');
      const arr = [...z(a[1]).entries()].sort((x, y) => rev ? y[1] - x[1] : x[1] - y[1]);
      const s = Number(a[2]), e = Number(a[3]);
      return arr.slice(s, e < 0 ? undefined : e + 1).map(x => x[0]);
    }
    if (c === 'INCR') { const v = (Number(kv.get(a[1])) || 0) + 1; kv.set(a[1], String(v)); return v; }
    if (c === 'EXPIRE') return 1;
    if (c === 'DEL') { const vardi = kv.has(a[1]); kv.delete(a[1]); return vardi ? 1 : 0; }
    if (c === 'SREM') { st(a[1]).delete(a[2]); return 1; }
    if (c === 'ZCOUNT') {
      const lo = String(a[2]), hi = String(a[3]);
      const excl = lo.startsWith('(');
      const lv = Number(excl ? lo.slice(1) : lo);
      const hv = hi === '+inf' ? Infinity : Number(hi);
      let n = 0;
      for (const v of z(a[1]).values()) if ((excl ? v > lv : v >= lv) && v <= hv) n++;
      return n;
    }
    throw new Error('sahte upstash bilmiyor: ' + c);
  }

  const srv = http.createServer((req, res) => {
    let raw = '';
    req.on('data', c => { raw += c; });
    req.on('end', () => {
      let body = [];
      try { body = JSON.parse(raw || '[]'); } catch (e) {}
      res.setHeader('content-type', 'application/json');
      try {
        if (req.url.endsWith('/pipeline')) res.end(JSON.stringify(body.map(a => ({ result: run(a) }))));
        else res.end(JSON.stringify({ result: run(body) }));
      } catch (e) {
        res.end(JSON.stringify({ error: e.message }));
      }
    });
  });
  return srv;
}

// ---------------------------------------------------------------------------
// Her iki depoda da AYNI senaryo kosulur ve ayni sonuc beklenir.
async function senaryo(store, etiket) {
  const mk = (id, code, name, best, bestTime) => ({
    id, secret: 's-' + id, code, name, best, bestChar: 'ember', bestLevel: 3,
    bestTime, games: 1, friends: [], created: Date.now(), seen: Date.now()
  });

  await store.create(mk('a1', 'AAA111', 'Ada', 500, 120));
  await store.create(mk('b2', 'BBB222', 'Bora', 1500, 60));
  await store.create(mk('c3', 'CCC333', 'Cem', 0, 0));      // hic oynamamis

  const a = await store.getById('a1');
  check(etiket + ': id ile okunuyor', a && a.name === 'Ada' && a.best === 500, a);
  const b = await store.getByCode('BBB222');
  check(etiket + ': kod ile okunuyor', b && b.id === 'b2', b);
  check(etiket + ': olmayan id null', (await store.getById('yok')) === null);
  check(etiket + ': olmayan kod null', (await store.getByCode('ZZZ999')) === null);

  await store.update('a1', { best: 3000, bestLevel: 9 });
  const a2 = await store.getById('a1');
  check(etiket + ': guncelleme yaziliyor', a2.best === 3000 && a2.bestLevel === 9 && a2.name === 'Ada', a2);

  const topScore = await store.top(10, 'best');
  check(etiket + ': skor siralamasi dogru', topScore.map(p => p.id).join(',') === 'a1,b2',
    topScore.map(p => p.id + ':' + p.best));
  check(etiket + ': skorsuz profil listede yok', !topScore.some(p => p.id === 'c3'));

  const topTime = await store.top(10, 'bestTime');
  check(etiket + ': sure siralamasi dogru', topTime.map(p => p.id).join(',') === 'a1,b2',
    topTime.map(p => p.id + ':' + p.bestTime));

  // a1=3000, b2=1500, c3=0 -> 1000'den buyuk IKI profil var
  check(etiket + ': betterThan (skor)', (await store.betterThan('best', 1000)) === 2, await store.betterThan('best', 1000));
  check(etiket + ': betterThan (esit sayilmaz)', (await store.betterThan('best', 3000)) === 0, await store.betterThan('best', 3000));
  check(etiket + ': betterThan (sure)', (await store.betterThan('bestTime', 30)) === 2, await store.betterThan('bestTime', 30));
  check(etiket + ': sayim', (await store.count()) === 3, await store.count());

  await store.addFriend('a1', 'b2');
  await store.addFriend('a1', 'b2');            // tekrarlanmamali
  const a3 = await store.getById('a1');
  check(etiket + ': arkadas eklendi ve tekrarlanmadi', a3.friends.length === 1 && a3.friends[0] === 'b2', a3.friends);

  await store.update('c3', { best: 9999 });
  const top2 = await store.top(10, 'best');
  check(etiket + ': skor kazaninca siralamaya girer', top2[0].id === 'c3', top2.map(p => p.id));

  // PROFIL SILME ("beni unut")
  await store.remove('b2', 'BBB222');
  check(etiket + ': profil silindi', (await store.getById('b2')) === null);
  check(etiket + ': silinen profilin kodu da gitti', (await store.getByCode('BBB222')) === null);
  check(etiket + ': silinen profil siralamada yok', !(await store.top(10, 'best')).some(p => p.id === 'b2'));
  check(etiket + ': sayim dustu', (await store.count()) === 2, await store.count());

  // PAYLASILAN SAYAC (hiz siniri) — sunucusuz ortamda bellekteki sayac ise yaramaz
  if (store.bump) {
    const a1 = await store.bump('t:deneme', 60);
    const a2 = await store.bump('t:deneme', 60);
    const a3 = await store.bump('t:deneme', 60);
    check(etiket + ': sayac artiyor', a1 === 1 && a2 === 2 && a3 === 3, [a1, a2, a3]);
    check(etiket + ': ayri anahtar ayri sayac', (await store.bump('t:baska', 60)) === 1);
  }
}

// ---------------------------------------------------------------------------
(async () => {
  const tmp = path.join(os.tmpdir(), 'ember-store-test-' + Date.now() + '.json');
  const fileStore = createFileStore(tmp);
  await senaryo(fileStore, 'file');
  await fileStore.close();
  try { fs.unlinkSync(tmp); } catch (e) {}

  const srv = fakeUpstash();
  await new Promise(r => srv.listen(0, r));
  const port = srv.address().port;
  const redisStore = createRedisStore('http://127.0.0.1:' + port, 'sahte-token');
  await senaryo(redisStore, 'redis');
  srv.close();

  console.log('\n==== SONUC: ' + pass + ' PASS, ' + fail + ' FAIL ====');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
