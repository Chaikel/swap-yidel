const { test } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { once } = require('node:events');
const WebSocket = require('ws');
const { attachLive } = require('./live');
const { sessionKey } = require('./auth');

test('live connections require same-origin sessions and stop on session expiry', async t => {
  const db = require('./database')(':memory:');
  const server = http.createServer();
  const publish = attachLive(server, db);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const host = '127.0.0.1:' + server.address().port;
  const origin = 'http://' + host;
  const cookie = 'tack=test';
  const key = sessionKey({ headers: { cookie } });
  db.exec("INSERT INTO users VALUES (1,'a@example.org','test')");
  db.prepare('INSERT INTO sessions VALUES (?,1,?)').run(key, Date.now() + 60000);
  const connect = (site, token) => new WebSocket('ws://' + host + '/live', {
    origin: site, headers: { cookie: token },
  });
  t.after(() => { server.close(); db.close(); });
  for (const [site, token, status] of [['https://example.org', cookie, 403], [origin, '', 401]]) {
    const rejected = connect(site, token);
    const [error] = await once(rejected, 'error');
    assert.match(error.message, new RegExp(String(status)));
  }
  const ws = connect(origin, cookie);
  t.after(() => ws.terminate());
  assert.equal(JSON.parse((await once(ws, 'message'))[0]).type, 'ready');
  publish(new Set([2]), { type: 'private' });
  publish(new Set([1]), { type: 'content' });
  assert.equal(JSON.parse((await once(ws, 'message'))[0]).type, 'content');
  db.exec('DELETE FROM sessions');
  publish(new Set([1]), { type: 'content' });
  assert.equal((await once(ws, 'close'))[0], 4001);
});
