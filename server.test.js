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
