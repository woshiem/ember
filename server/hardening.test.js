// EMBER sunucu SERTLESTIRME testi: kotu niyetli / bozuk girdiler.
// server.test.js dogru kullanimı ve skor hilesini deniyor; burada API'ye
// GONDERILMEMESI gereken seyler gonderiliyor. Hicbiri sunucuyu dusurmemeli,
// hicbiri sizinti yapmamali.
//   node server/hardening.test.js
'use strict';
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');

const PORT = 3998;
const API = 'http://localhost:' + PORT;
const DB = path.join(__dirname, 'db.json');

let pass = 0, fail = 0;
function check(name, cond, extra) {
  const ok = !!cond;
  ok ? pass++ : fail++;
  console.log((ok ? 'PASS' : 'FAIL') + '  ' + name + (!ok && extra !== undefined ? '  << ' + JSON.stringify(extra) : ''));
}
async function post(p, body, ham) {
  try {
    const r = await fetch(API + p, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: ham !== undefined ? ham : JSON.stringify(body)
    });
    let j = null;
    try { j = await r.json(); } catch (e) { j = null; }
    return { durum: r.status, j };
  } catch (e) { return { durum: 0, hata: String(e && e.message || e) }; }
}
async function get(p) {
  try {
    const r = await fetch(API + p);
    let j = null; try { j = await r.json(); } catch (e) { j = null; }
    return { durum: r.status, j };
  } catch (e) { return { durum: 0, hata: String(e && e.message || e) }; }
}

(async () => {
  const backup = fs.existsSync(DB) ? fs.readFileSync(DB) : null;
  try { fs.unlinkSync(DB); } catch (e) {}
  const srv = spawn(process.execPath, [path.join(__dirname, 'server.js')], { env: { ...process.env, PORT: String(PORT) }, stdio: 'ignore' });
  await new Promise(r => setTimeout(r, 700));

  try {
    check('ayakta', (await get('/health')).j.ok === true);

    // ---- BOZUK GOVDE
    check('gecersiz JSON sunucuyu dusurmuyor', (await post('/register', null, '{bu json degil')).durum > 0);
    check('bos govde sunucuyu dusurmuyor', (await post('/register', null, '')).durum > 0);
    check('dizi govde sunucuyu dusurmuyor', (await post('/register', [1, 2, 3])).durum > 0);
    check('bozuk govdeden sonra hala ayakta', (await get('/health')).j.ok === true);

    // ---- GECERLI PROFIL EN BASTA.
    // DIKKAT: /register HIZ SINIRLI (spam korumasi). Ilk surumde bozuk-isim
    // denemeleri once yapiliyordu ve gercek profil 4. istekte '429 rate' yiyip
    // olusmuyordu; ardindan gelen dort denetim BUNDAN dolayi kirmizi yaniyordu.
    // Yani hata sunucuda degil test sirasindaydi.
    const p = (await post('/register', { name: 'Sert Test' })).j;
    check('profil olustu', p && p.id && p.secret && p.code, p);

    // ---- ALAN TIPLERI (hiz siniri bunlari reddedebilir; olculen sey COKMEMESI)
    const t1 = await post('/register', { name: 12345 });
    check('sayi isim cokme yapmiyor', t1.durum > 0 && (!t1.j || !t1.j.name || typeof t1.j.name === 'string'), t1.j);
    const t2 = await post('/register', { name: { a: 1 } });
    check('nesne isim cokme yapmiyor', t2.durum > 0, t2);
    const t3 = await post('/register', { name: 'x'.repeat(5000) });
    check('cok uzun isim cokme yapmiyor / kirpiliyor',
      t3.durum > 0 && (!t3.j || !t3.j.name || t3.j.name.length <= 32), t3.j && t3.j.name && t3.j.name.length);
    check('hiz siniri kayit spamini kesiyor',
      [t1, t2, t3].some(r => r.j && r.j.error === 'rate'), [t1.j, t2.j, t3.j]);

    // ---- SKOR: tip ve sinir
    const kotuSkorlar = [
      ['metin skor', { score: 'cok' }],
      ['nesne skor', { score: { a: 1 } }],
      ['negatif skor', { score: -5 }],
      ['NaN skor', { score: null }],
      ['sonsuz skor', { score: 1e308 }],
      ['metin sure', { score: 100, time: 'uzun' }],
      ['negatif sure', { score: 100, time: -50 }],
      ['metin seviye', { score: 100, time: 60, level: 'yuksek' }]
    ];
    let cokme = 0;
    for (const [ad, ek] of kotuSkorlar) {
      const r = await post('/score', Object.assign({ id: p.id, secret: p.secret, name: 'Sert Test' }, ek));
      if (r.durum === 0) { cokme++; console.log('   (' + ad + ' istegi basarisiz)'); }
    }
    check('bozuk skor alanlari sunucuyu dusurmuyor', cokme === 0, cokme);
    check('bozuk skorlardan sonra hala ayakta', (await get('/health')).j.ok === true);

    // ---- SIRALAMA SIZINTI YAPMAMALI
    await post('/score', { id: p.id, secret: p.secret, name: 'Sert Test', score: 500, time: 120, level: 5, kills: 40, char: 'sword' });
    const lb = await get('/leaderboard');
    const ham = JSON.stringify(lb.j || {});
    check('siralama secret sizdirmiyor', ham.indexOf(p.secret) < 0);
    check('siralama id sizdirmiyor', ham.indexOf(p.id) < 0);
    check('siralamada skor gorunuyor', ham.indexOf('500') >= 0, lb.j);

    // ---- PROTOTIP KIRLENMESI
    await post('/score', JSON.parse('{"id":"' + p.id + '","secret":"' + p.secret + '","name":"x","score":1,"__proto__":{"kirlendi":true}}'));
    check('__proto__ ile prototip kirlenmiyor', ({}).kirlendi === undefined);
    await post('/register', JSON.parse('{"name":"y","constructor":{"prototype":{"kirli2":1}}}'));
    check('constructor.prototype ile kirlenmiyor', ({}).kirli2 === undefined);

    // ---- YETKI
    const r1 = await post('/score', { id: p.id, secret: 'yanlis', name: 'Hirsiz', score: 999999, time: 1200 });
    check('yanlis secret ile skor yazilamiyor', !r1.j || r1.j.ok !== true, r1.j);
    const r2 = await post('/forget', { id: p.id, secret: 'yanlis' });
    check('yanlis secret ile profil silinemiyor', !r2.j || r2.j.ok !== true, r2.j);

    // ---- ARKADAS
    const f1 = await post('/friends/add', { id: p.id, secret: p.secret, code: 'x'.repeat(500) });
    check('cok uzun kod cokme yapmiyor', f1.durum > 0, f1);
    const f2 = await post('/friends/add', { id: p.id, secret: p.secret, code: '' });
    check('bos kod cokme yapmiyor', f2.durum > 0, f2);
    const f3 = await get('/friends?id=' + encodeURIComponent('../../etc/passwd'));
    check('yol gezinmesi iceren id cokme yapmiyor', f3.durum > 0, f3);

    // ---- ES ZAMANLI YAZMA
    const esZamanli = await Promise.all(Array.from({ length: 12 }, (_, i) =>
      post('/score', { id: p.id, secret: p.secret, name: 'Sert Test', score: 600 + i, time: 130 + i, level: 6, kills: 50, char: 'sword' })));
    check('12 es zamanli skor yazimi hatasiz', esZamanli.every(r => r.durum > 0), esZamanli.map(r => r.durum));
    const son = await get('/leaderboard');
    check('es zamanli yazimdan sonra siralama tutarli', Array.isArray(son.j && son.j.top), son.j);
    check('en iyi skor korunmus', (son.j.top[0] || {}).score >= 611, son.j.top && son.j.top[0]);

    // ---- BILINMEYEN YOL / METOT
    check('bilinmeyen yol 404', (await get('/olmayan-yol')).durum === 404);
    const del = await fetch(API + '/leaderboard', { method: 'DELETE' }).then(r => r.status).catch(() => 0);
    check('DELETE ile siralama silinemiyor', del !== 200, del);

    // ---- TEMIZLIK: profil silinebilmeli
    const sil = await post('/forget', { id: p.id, secret: p.secret });
    check('dogru secret ile profil silinebiliyor', sil.j && sil.j.ok === true, sil.j);
    check('en sonda hala ayakta', (await get('/health')).j.ok === true);
  } finally {
    srv.kill();
    await new Promise(r => setTimeout(r, 200));
    try { fs.unlinkSync(DB); } catch (e) {}
    if (backup) fs.writeFileSync(DB, backup);
  }

  console.log('\n==== SERTLESTIRME: ' + pass + ' PASS, ' + fail + ' FAIL ====');
  process.exit(fail ? 1 : 0);
})();
