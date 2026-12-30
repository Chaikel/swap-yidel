const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const bcrypt = require('bcryptjs');
const app = require('./server');
const openDatabase = require('./database');

let server, url;
const password = 'fixture password';
const hash = bcrypt.hashSync(password, 4);

before(async () => {
  server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  url = 'http://127.0.0.1:' + server.address().port;
});
after(() => server.close());

function fixture(t) {
  const db = openDatabase(':memory:');
  app.locals.db = db;
  t.after(() => db.close());
  for (const email of ['alice@example.org', 'bob@example.org']) {
    db.prepare('INSERT INTO users (email, password_hash) VALUES (?, ?)').run(email, hash);
  }
  return db;
}
const post = (route, body) => fetch(url + route, {
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
});
const login = (email, attempt = 'wrong') => post('/api/login', { email, password: attempt });

test('repeated wrong passwords pause sign-in for that account only, until the window ends', async t => {
  const db = fixture(t);
  for (let index = 0; index < 10; index++) assert.equal((await login('alice@example.org')).status, 401);
  const blocked = await login(' ALICE@example.org ', password);
  assert.equal(blocked.status, 429);
  assert.ok(Number(blocked.headers.get('retry-after')) > 0);
  assert.equal(blocked.headers.get('set-cookie'), null);
  assert.equal((await login('bob@example.org', password)).status, 200);
  db.exec('UPDATE account_attempts SET expires_at = 0');
  assert.equal((await login('alice@example.org', password)).status, 200);
});

test('parallel guesses cannot pass the limit and unknown accounts behave the same', async t => {
  fixture(t);
  const statuses = (await Promise.all(Array.from({ length: 14 }, () => login('nobody@example.org')))).map(r => r.status);
  assert.equal(statuses.filter(status => status === 401).length, 10);
  assert.equal(statuses.filter(status => status === 429).length, 4);
});

test('a correct password clears earlier mistakes and does not use up the network limit', async t => {
  const db = fixture(t);
  for (let round = 0; round < 3; round++) {
    for (let index = 0; index < 6; index++) assert.equal((await login('alice@example.org')).status, 401);
    assert.equal((await login('alice@example.org', password)).status, 200);
  }
  assert.deepEqual(db.prepare('SELECT attempts FROM account_attempts').all().map(row => row.attempts), [18]);
  db.exec('UPDATE account_attempts SET attempts = 100');
  assert.equal((await login('bob@example.org', password)).status, 429);
});

test('sign-ups from one network are limited, but invalid forms do not count', async t => {
  fixture(t);
  app.locals.signUpLimit = 2;
  t.after(() => { delete app.locals.signUpLimit; });
  const join = (email, secret = password) => post('/api/register', { email, password: secret });
  assert.equal((await join('one@example.org', 'short')).status, 400);
  assert.equal((await join('one@example.org')).status, 201);
  assert.equal((await join('two@example.org')).status, 201);
  assert.equal((await join('three@example.org')).status, 429);
});

test('pages and API responses carry protective headers', async t => {
  fixture(t);
  for (const route of ['/', '/login', '/recover', '/api/me', '/dashboard.js']) {
    const { headers } = await fetch(url + route);
    const policy = headers.get('content-security-policy');
    assert.match(policy, /frame-ancestors 'none'/, route);
    assert.match(policy, /script-src 'self'(;|$)/, route);
    assert.doesNotMatch(policy, /unsafe/, route);
    assert.equal(headers.get('x-content-type-options'), 'nosniff', route);
    assert.equal(headers.get('x-powered-by'), null, route);
  }
});
