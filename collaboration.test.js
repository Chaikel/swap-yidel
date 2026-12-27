const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const app = require('./server');
const openDatabase = require('./database');
const { sessionKey } = require('./auth');
const { mentionedMembers } = require('./mentions');
const { parseFilename } = require('./attachments');
let server, base;
before(async () => {
  server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  base = 'http://127.0.0.1:' + server.address().port + '/api/';
});
after(() => server.close());

function fixture(t) {
  const db = openDatabase(':memory:');
  app.locals.db = db;
  t.after(() => db.close());
  for (const id of [1,2,3,4,5]) {
    db.prepare('INSERT INTO users (id, email, password_hash) VALUES (?, ?, ?)').run(id, id + '@test.org', 'hash');
    db.prepare('INSERT INTO sessions VALUES (?, ?, ?)').run(sessionKey({ headers: { cookie: 'tack=' + id } }), id, Date.now() + 60000);
  }
  db.exec(`INSERT INTO boards VALUES (1,1,'Demo board'), (2,4,'Private board');
    INSERT INTO lists VALUES (1,1,'Todo',0), (2,2,'Private list',0);
    INSERT INTO cards (id,list_id,title,position) VALUES (1,1,'Finish design',0), (2,2,'Hidden card',0);
    INSERT INTO board_members(board_id,user_id,role,accepted) VALUES (1,2,'editor',1),(1,3,'viewer',1),(1,5,'editor',0);`);
  function request(user, path, method = 'GET', body, headers = {}) {
    return fetch(base + path, { method, headers: { cookie: 'tack=' + user, 'Content-Type': 'application/json', ...headers },
      body: body === undefined ? undefined : Buffer.isBuffer(body) ? body : JSON.stringify(body) });
  }
  return { db, request };
}

test('mention parser only matches exact board members and deduplicates', () => {
  const members = [{id:1,email:'one@example.org'},{id:2,email:'two@example.org'}];
  assert.deepEqual(mentionedMembers('Hi @[TWO@example.org] @two@example.org. @one@example.org @else@example.org x@two@example.org @two@example.org.fake', members, 1), [2]);
  assert.deepEqual(mentionedMembers('person@two@example.org', members, 1), []);
});

test('file metadata and downloads require current card membership; only uploader or owner can remove', async t => {
  const { db, request } = fixture(t);
  const route = 'boards/1/cards/1/attachments';
  const bytes = Buffer.from('<html><script>not executable from this origin</script></html>');
  const upload = (user, path, data = bytes, name = 'budget résumé.html') => request(user, path, 'POST', data, {
    'Content-Type': 'application/octet-stream', 'X-Tack-Filename': encodeURIComponent(name),
  });
  assert.equal(parseFilename('%'), null);
  for (const user of [0,4,5]) assert.equal((await request(user, route)).status, user === 0 ? 401 : 404);
  assert.equal((await upload(3, route)).status, 403);
  assert.equal((await upload(4, route)).status, 404);
  assert.equal((await upload(1, 'boards/1/cards/2/attachments')).status, 404);
  assert.equal((await upload(2, route, bytes, '../unsafe')).status, 400);
  assert.equal((await upload(2, route, Buffer.alloc(0))).status, 400);
  assert.equal((await upload(2, route, Buffer.alloc(5 * 1024 * 1024 + 1))).status, 413);
  assert.equal((await request(2, route, 'POST', {filename:'x'})).status, 400);
  const uploaded = await upload(2, route);
  assert.equal(uploaded.status, 201);
  const file = await uploaded.json();
  assert.equal(file.filename, 'budget résumé.html');
  assert.equal(file.size, bytes.length);
  assert.equal(file.can_delete, true);
  const viewerFiles = await (await request(3, route)).json();
  assert.equal(viewerFiles[0].can_delete, false);
  assert.equal(Object.hasOwn(viewerFiles[0], 'content'), false);
  const filePath = route + '/' + file.id;
  assert.equal((await request(4, filePath)).status, 404);
  assert.equal((await request(3, filePath, 'DELETE')).status, 403);
  const download = await request(3, filePath);
  assert.equal(download.status, 200);
  assert.match(download.headers.get('content-disposition'), /^attachment;/i);
  assert.match(download.headers.get('content-type'), /^application\/octet-stream/i);
  assert.equal(download.headers.get('x-content-type-options'), 'nosniff');
  assert.deepEqual(Buffer.from(await download.arrayBuffer()), bytes);
  db.exec('DELETE FROM board_members WHERE user_id=2 AND board_id=1');
  assert.equal((await request(2, filePath)).status, 404);
  assert.equal((await request(1, filePath, 'DELETE')).status, 204);
  assert.equal((await request(1, filePath)).status, 404);
  const events = await (await request(3, 'boards/1/activity')).json();
  assert.deepEqual(events.map(event => event.action), ['Removed a file', 'Attached a file']);
  assert.equal(events[1].actor, '2@test.org');
  assert.equal(events[1].subject, 'Finish design');
});

test('mention uses one existing alert, differentiates recipient, ignores pending/foreign/self and cascades', async t => {
  const { db, request } = fixture(t);
  const route = 'boards/1/cards/1/comments';
  const reply = await request(1, route, 'POST', {body: 'Hi @[2@TEST.ORG] @2@test.org and @1@test.org @4@test.org @5@test.org'});
  assert.equal(reply.status, 201);
  const comment = await reply.json();
  const editor = await (await request(2, 'notifications')).json();
  const viewer = await (await request(3, 'notifications')).json();
  assert.equal(editor.unread, 1);
  assert.equal(editor.items[0].kind, 'mention');
  assert.equal(viewer.unread, 1);
  assert.equal(viewer.items[0].kind, 'comment');
  assert.equal((await (await request(4, 'notifications')).json()).unread, 0);
  assert.equal((await (await request(5, 'notifications')).json()).items.some(item => item.kind === 'mention'), false);
  assert.equal((await (await request(1, 'notifications')).json()).unread, 0);
  assert.equal(db.prepare('SELECT count(*) AS n FROM comment_mentions').get().n, 1);
  assert.equal((await request(1, route + '/' + comment.id, 'DELETE')).status, 204);
  assert.equal(db.prepare('SELECT count(*) AS n FROM comment_mentions').get().n, 0);
  assert.equal((await (await request(2, 'notifications')).json()).unread, 0);
  const second = await request(1, route, 'POST', {body: 'Hi @[2@test.org]'});
  assert.equal(second.status, 201);
  await request(1, 'boards/1/members/1', 'DELETE');
  assert.equal((await (await request(2, 'notifications')).json()).unread, 0);
  assert.equal(db.prepare('SELECT count(*) AS n FROM comment_mentions').get().n, 0);
});

test('board history records actual create, update, move and deletion; is private and bounded', async t => {
  const { db, request } = fixture(t);
  const listResponse = await request(2, 'boards/1/lists', 'POST', {title:'Review'});
  assert.equal(listResponse.status, 201);
  const list = await listResponse.json();
  const cardRoute = 'boards/1/lists/' + list.id + '/cards';
  const card = await (await request(2, cardRoute, 'POST', {title:'Checklist'})).json();
  assert.equal((await request(3, cardRoute, 'POST', {title:'Invalid'})).status, 403);
  assert.equal((await request(2, cardRoute + '/' + card.id, 'PATCH', {title:'Updated'})).status, 200);
  assert.equal((await request(2, cardRoute + '/' + card.id + '/move', 'POST', {destination:1,before:null})).status, 204);
  assert.equal((await request(2, 'boards/1/lists/1/cards/' + card.id, 'DELETE')).status, 204);
  assert.equal((await request(4, 'boards/1/activity')).status, 404);
  const events = await (await request(3, 'boards/1/activity')).json();
  assert.deepEqual(events.map(event => event.action), ['Deleted card','Moved card','Updated card','Created card','Created list']);
  assert.ok(events.every(event => event.actor === '2@test.org'));
  const { recordActivity } = require('./activity-history');
  for (let index=0;index<210;index++) recordActivity(db, 1, 1, 'Updated card', String(index));
  assert.equal(db.prepare('SELECT count(*) AS n FROM board_activity').get().n, 200);
  assert.equal((await (await request(1, 'boards/1/activity')).json()).length, 100);
});

test('attachment count limit and card/board deletion cascade', async t => {
  const { db, request } = fixture(t);
  const route = 'boards/1/cards/1/attachments';
  for (let n = 0; n < 10; n++) {
    assert.equal((await request(2, route, 'POST', Buffer.from('x'), {'Content-Type':'application/octet-stream','X-Tack-Filename':'x.txt'})).status, 201);
  }
  assert.equal((await request(2, route, 'POST', Buffer.from('x'), {'Content-Type':'application/octet-stream','X-Tack-Filename':'x.txt'})).status, 409);
  assert.equal((await request(1, 'boards/1/lists/1/cards/1', 'DELETE')).status, 204);
  assert.equal(db.prepare('SELECT count(*) AS n FROM card_attachments').get().n, 0);
  assert.equal((await request(1, 'boards/1', 'DELETE')).status, 204);
  assert.equal(db.prepare('SELECT count(*) AS n FROM board_activity').get().n, 0);
});

test('a partially received upload cannot finish after the editor loses access', async t => {
  const { db, request } = fixture(t);
  const http = require('node:http');
  const route = 'boards/1/cards/1/attachments';
  const response = new Promise((resolve, reject) => {
    const upload = http.request(base + route, { method:'POST', headers: {
      cookie:'tack=2', 'Content-Type':'application/octet-stream', 'X-Tack-Filename':'slow.txt', 'Content-Length':2,
    } }, res => { res.resume(); res.once('end', () => resolve(res.statusCode)); });
    upload.on('error', reject);
    upload.write('x', async () => {
      try {
        // Give the body parser time to receive the first chunk without ending.
        await new Promise(done => setTimeout(done, 30));
        const revoked = await request(1, 'boards/1/members/1', 'DELETE');
        assert.equal(revoked.status, 204);
        upload.end('y');
      } catch (error) { upload.destroy(); reject(error); }
    });
  });
  assert.equal(await response, 404);
  assert.equal(db.prepare('SELECT count(*) AS n FROM card_attachments').get().n, 0);
});
