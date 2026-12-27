const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const app = require('./server');

let server;
let url;

before(async () => {
  server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  url = 'http://127.0.0.1:' + server.address().port;
});

after(() => server.close());

test('the home page displays Tack', async () => {
  const response = await fetch(url);
  assert.equal(response.status, 200);
  assert.match(await response.text(), /<h1>Tack<\/h1>/);
});

test('server files stay outside the public folder', async () => {
  const response = await fetch(url + '/server.js');
  assert.equal(response.status, 404);
});

test('registration stores a hash and rejects duplicate or invalid input', async t => {
  const db = require('./database')(':memory:');
  app.locals.db = db;
  t.after(() => db.close());
  const password = 'sample test phrase';
  function submit(email) {
    return fetch(url + '/api/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
  }

  assert.equal((await submit('bad')).status, 400);
  const response = await submit(' Sam@Example.org ');
  assert.equal(response.status, 201);
  assert.deepEqual(await response.json(), { email: 'sam@example.org' });
  assert.equal((await submit('sam@example.org')).status, 409);
  const rows = db.prepare('SELECT password_hash FROM users').all();
  assert.equal(rows.length, 1);
  assert.ok(await require('bcryptjs').compare(password, rows[0].password_hash));
});
