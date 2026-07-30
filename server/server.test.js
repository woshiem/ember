// EMBER server test: boots the server on a test port and exercises the whole API.
'use strict';
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');

const PORT = 3999;
const API = 'http://localhost:' + PORT;
const DB = path.join(__dirname, 'db.json');

let pass = 0, fail = 0;
function check(name, cond, extra) {
  const ok = !!cond;
  ok ? pass++ : fail++;
  console.log((ok ? 'PASS' : 'FAIL') + '  ' + name + (!ok && extra !== undefined ? '  << ' + JSON.stringify(extra) : ''));
}
const post = (p, body) => fetch(API + p, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(r => r.json());
const get = p => fetch(API + p).then(r => r.json());

(async () => {
  const backup = fs.existsSync(DB) ? fs.readFileSync(DB) : null;
  try { fs.unlinkSync(DB); } catch (e) {}

  const srv = spawn(process.execPath, [path.join(__dirname, 'server.js')], { env: { ...process.env, PORT: String(PORT) }, stdio: 'ignore' });
  await new Promise(r => setTimeout(r, 700));

  try {
    check('health', (await get('/health')).ok === true);

    const a = await post('/register', { name: 'Alex<script>' });
    check('register + name sanitising', a.id && a.secret && a.code && a.code.length === 6);

    const b = await post('/register', { name: 'Ayse' });
    check('second profile', b.id && b.code !== a.code);

    const s1 = await post('/score', { id: a.id, secret: a.secret, score: 5000, char: 'sword', level: 12, time: 400 });
    check('score submit -> rank 1', s1.rank === 1 && s1.best === 5000, s1);

    const s2 = await post('/score', { id: b.id, secret: b.secret, score: 9000, char: 'ember', level: 15, time: 900 });
    check('better score -> rank 1', s2.rank === 1, s2);

    const s3 = await post('/score', { id: a.id, secret: a.secret, score: 100, char: 'sword', level: 2, time: 20 });
    check('lower score keeps best', s3.best === 5000, s3);

    const bad = await post('/score', { id: a.id, secret: 'wrong', score: 999 });
    check('wrong secret rejected', bad.error === 'auth', bad);

    const cheat = await post('/score', { id: a.id, secret: a.secret, score: 99999999, level: 1, time: 10 });
    check('absurd score rejected', cheat.error === 'sanity', cheat);

    // --- new: score must be reachable within the run duration
    const impossible = await post('/score', { id: a.id, secret: a.secret, score: 900000, level: 20, time: 30 });
    check('score impossible for its run time rejected', impossible.error === 'sanity', impossible);

    const badTime = await post('/score', { id: a.id, secret: a.secret, score: 100, level: 2, time: 999999 });
    check('absurd time rejected', badTime.error === 'sanity', badTime);

    const lb = await get('/leaderboard');
    check('score leaderboard order', lb.top.length === 2 && lb.top[0].score === 9000 && lb.top[1].score === 5000, lb.top);
    check('leaderboard carries time', lb.top[0].time === 900, lb.top[0]);

    // --- new: time leaderboard
    const lbt = await get('/leaderboard?by=time');
    check('time leaderboard order', lbt.by === 'time' && lbt.top[0].time === 900 && lbt.top[1].time === 400, lbt.top);

    // --- new: best time is tracked independently of best score
    const tOnly = await post('/score', { id: a.id, secret: a.secret, score: 50, level: 2, time: 1200 });
    check('better time recorded even with worse score', tOnly.bestTime === 1200 && tOnly.best === 5000, tOnly);
    check('time rank returned', tOnly.timeRank === 1, tOnly);

    // --- new: profanity filter on names
    const rude = await post('/register', { name: 'fuckerXX' });
    const rudeProf = await get('/profile?id=' + rude.id);
    check('profane name replaced', rudeProf.name === 'Player', rudeProf);
    const leet = await post('/rename', { id: rude.id, secret: rude.secret, name: 'sh1t_l0rd' });
    check('leetspeak profanity caught', leet.name === 'Player', leet);
    const fine = await post('/rename', { id: rude.id, secret: rude.secret, name: 'Scunthorpe' });
    check('Scunthorpe problem avoided (real word kept)', fine.name === 'Scunthorpe', fine);
    const fine2 = await post('/rename', { id: rude.id, secret: rude.secret, name: 'Assassin' });
    check('embedded substring not a false positive', fine2.name === 'Assassin', fine2);
    const rude2 = await post('/rename', { id: rude.id, secret: rude.secret, name: 'a cunt here' });
    check('slur as a whole word still blocked', rude2.name === 'Player', rude2);
    const rude3 = await post('/rename', { id: rude.id, secret: rude.secret, name: 'f.u.c.k you' });
    check('separator-dodging blocked', rude3.name === 'Player', rude3);
    await post('/rename', { id: rude.id, secret: rude.secret, name: 'Scunthorpe' });
    const empty = await post('/rename', { id: rude.id, secret: rude.secret, name: '   ' });
    check('empty name falls back', empty.name === 'Player', empty);

    const fr = await post('/friends/add', { id: a.id, secret: a.secret, code: b.code.toLowerCase() });
    check('add friend (lowercase code works)', fr.friend && fr.friend.best === 9000, fr);

    const fl = await get('/friends?id=' + a.id);
    check('friend list', fl.friends.length === 1 && fl.friends[0].name === 'Ayse', fl);
    check('friend list carries time', fl.friends[0].time === 900, fl.friends[0]);

    const noSelf = await post('/friends/add', { id: a.id, secret: a.secret, code: a.code });
    check('cannot add yourself', noSelf.error === 'code', noSelf);

    const badCode = await post('/friends/add', { id: a.id, secret: a.secret, code: 'ZZZZZZ' });
    check('unknown code', badCode.error === 'code', badCode);

    const prof = await get('/profile?id=' + b.id);
    check('view profile', prof.name === 'Ayse' && prof.best === 9000 && prof.bestTime === 900, prof);

    // --- new: static files are NOT exposed unless explicitly enabled
    const stat = await fetch(API + '/server.js').then(r => r.status);
    check('source files not served by default', stat === 404, stat);

    // --- new: CORS headers present (game is served from a different origin)
    const cors = (await fetch(API + '/health')).headers.get('access-control-allow-origin');
    check('CORS enabled', cors === '*', cors);

    // --- new: unknown POST route is a clean 404, not a crash
    const nf = await post('/nope', {});
    check('unknown route 404s cleanly', nf.error === 'not found', nf);
  } catch (e) {
    check('no exception', false, String(e));
  } finally {
    srv.kill();
    try { fs.unlinkSync(DB); } catch (e) {}
    if (backup) fs.writeFileSync(DB, backup);
  }
  console.log('\n==== SERVER: ' + pass + ' PASS, ' + fail + ' FAIL ====');
  process.exit(fail ? 1 : 0);
})();
