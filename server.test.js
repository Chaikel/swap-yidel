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

test('sessions expire, survive a new request and are revoked on logout', async t => {
  const db = require('./database')(':memory:');
  app.locals.db = db;
  t.after(() => db.close());
  const email = 'person@example.org';
  const hash = await require('bcryptjs').hash('test password', 4);
  db.prepare('INSERT INTO users (email, password_hash) VALUES (?, ?)').run(email, hash);
  const login = password => fetch(url + '/api/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  const me = cookie => fetch(url + '/api/me', { headers: { cookie } });
  assert.equal((await me('')).status, 401);
  assert.equal((await login('wrong')).status, 401);
  const header = (await login('test password')).headers.get('set-cookie');
  assert.match(header, /HttpOnly/);
  assert.match(header, /Max-Age=604800/);
  const cookie = header.split(';')[0];
  assert.deepEqual(await (await me(cookie)).json(), { id: 1, email });
  await fetch(url + '/logout', { method: 'POST', headers: { cookie }, redirect: 'manual' });
  assert.equal((await me(cookie)).status, 401);
  const fresh = (await login('test password')).headers.get('set-cookie').split(';')[0];
  db.exec('UPDATE sessions SET expires_at = 0');
  assert.equal((await me(fresh)).status, 401);
});

test('boards are private even if another user knows the board ID', async t => {
  const db = require('./database')(':memory:');
  app.locals.db = db;
  t.after(() => db.close());
  const { sessionKey } = require('./auth');
  for (const id of [1, 2]) {
    db.prepare('INSERT INTO users VALUES (?, ?, ?)').run(id, id + '@example.org', 'test');
    const key = sessionKey({ headers: { cookie: 'tack=' + id } });
    db.prepare('INSERT INTO sessions VALUES (?, ?, ?)').run(key, id, Date.now() + 60000);
  }
  function request(user, method = 'GET', path = '', title) {
    return fetch(url + '/api/boards' + path, {
      method, headers: { cookie: 'tack=' + user, 'Content-Type': 'application/json' },
      body: title === undefined ? undefined : JSON.stringify({ title, owner_id: 2 }),
    });
  }
  assert.equal((await request(0)).status, 401);
  for (const name of [' ', 'a'.repeat(81), 123]) {
    assert.equal((await request(1, 'POST', '', name)).status, 400);
  }
  const board = await (await request(1, 'POST', '', ' School ')).json();
  assert.equal(board.title, 'School');
  const path = '/' + board.id;
  assert.deepEqual(await (await request(2)).json(), []);
  for (const method of ['GET', 'PATCH', 'DELETE']) {
    assert.equal((await request(2, method, path, method === 'PATCH' ? 'Other' : undefined)).status, 404);
  }
  assert.deepEqual(await (await request(1, 'GET', path)).json(), board);
  assert.equal((await request(1, 'PATCH', path, 'Lab')).status, 200);
  assert.equal((await request(1, 'DELETE', path)).status, 204);
  assert.deepEqual(await (await request(1)).json(), []);
});

test('lists belong to the specified board and only its owner can manage them', async t => {
  const db = require('./database')(':memory:');
  app.locals.db = db;
  t.after(() => db.close());
  const { sessionKey } = require('./auth');
  for (const id of [1, 2]) {
    db.prepare('INSERT INTO users VALUES (?, ?, ?)').run(id, id + '@example.org', 'test');
    const key = sessionKey({ headers: { cookie: 'tack=' + id } });
    db.prepare('INSERT INTO sessions VALUES (?, ?, ?)').run(key, id, Date.now() + 60000);
  }
  db.exec("INSERT INTO boards VALUES (1,1,'School'), (2,1,'Home')");
  function lists(user, board, method = 'GET', id = '', title) {
    return fetch(url + '/api/boards/' + board + '/lists' + (id ? '/' + id : ''), {
      method, headers: { cookie: 'tack=' + user, 'Content-Type': 'application/json' },
      body: title === undefined ? undefined : JSON.stringify({ title }),
    });
  }
  assert.equal((await lists(0, 1)).status, 401);
  assert.equal((await lists(1, 1, 'POST', '', ' ')).status, 400);
  const first = await (await lists(1, 1, 'POST', '', ' To do ')).json();
  assert.equal(first.title, 'To do');
  assert.equal((await lists(2, 1)).status, 404);
  assert.equal((await lists(2, 1, 'POST', '', 'Other')).status, 404);
  for (const method of ['PATCH', 'DELETE']) {
    assert.equal((await lists(2, 1, method, first.id, 'Other')).status, 404);
    assert.equal((await lists(1, 2, method, first.id, 'Other')).status, 404);
  }
  assert.deepEqual(await (await lists(1, 2)).json(), []);
  assert.deepEqual(await (await lists(1, 1)).json(), [first]);
  db.prepare("INSERT INTO cards (list_id, title, position) VALUES (?, 'Sample', 0)").run(first.id);
  assert.equal((await lists(1, 1, 'DELETE', first.id)).status, 204);
  assert.equal(db.prepare('SELECT count(*) AS n FROM cards').get().n, 0);
});

test('card changes require the correct owner, board and list', async t => {
  const db = require('./database')(':memory:');
  app.locals.db = db;
  t.after(() => db.close());
  const { sessionKey } = require('./auth');
  for (const id of [1, 2]) {
    db.prepare('INSERT INTO users VALUES (?, ?, ?)').run(id, id + '@example.org', 'test');
    const key = sessionKey({ headers: { cookie: 'tack=' + id } });
    db.prepare('INSERT INTO sessions VALUES (?, ?, ?)').run(key, id, Date.now() + 60000);
  }
  db.exec(`
    INSERT INTO boards VALUES (1,1,'School'), (2,1,'Home');
    INSERT INTO lists VALUES (1,1,'Today',0), (2,1,'Tomorrow',1);
  `);
  function request(user, path, method = 'GET', title, description, due_date, labels, checklist) {
    return fetch(url + '/api/boards/' + path, {
      method, headers: { cookie: 'tack=' + user, 'Content-Type': 'application/json' },
      body: title === undefined ? undefined : JSON.stringify({ title, description, due_date, labels, checklist }),
    });
  }
  const path = '1/lists/1/cards';
  assert.equal((await request(0, '1/cards')).status, 401);
  assert.equal((await request(2, '1/cards')).status, 404);
  assert.equal((await request(1, path, 'POST', ' ')).status, 400);
  assert.equal((await request(2, path, 'POST', 'Other')).status, 404);
  assert.equal((await request(1, '2/lists/1/cards', 'POST', 'Other')).status, 404);
  const labels = [{ name: 'Lab', color: 'green' }];
  const checklist = [{ title: 'Read', completed: true }, { title: 'Write', completed: false }];
  const card = await (await request(1, path, 'POST', ' Essay ', 'Draft\nOutline', '2028-02-29', labels, checklist)).json();
  assert.deepEqual(card.labels, labels);
  assert.equal(card.title, 'Essay');
  assert.equal(card.description, 'Draft\nOutline');
  const editPath = path + '/' + card.id;
  for (const invalid of [null, 42, 'x'.repeat(2001)]) {
    assert.equal((await request(1, editPath, 'PATCH', 'Essay', invalid)).status, 400);
  }
  assert.equal((await request(2, editPath, 'PATCH', 'Essay', 'Other')).status, 404);
  const edited = await (await request(1, editPath, 'PATCH', 'Essay')).json();
  assert.equal(edited.description, card.description);
  assert.equal(edited.due_date, '2028-02-29');
  assert.deepEqual(edited.labels, labels);
  assert.deepEqual(edited.checklist, checklist);
  const changeItems = (user, items) => request(user, editPath, 'PATCH', 'Essay', undefined, undefined, undefined, items);
  assert.equal((await changeItems(2, [])).status, 404);
  assert.equal((await changeItems(1, [{ title: 'Bad', completed: 2 }])).status, 400);
  assert.equal((await request(2, editPath, 'PATCH', 'Essay', undefined, undefined, [])).status, 404);
  assert.equal((await request(1, editPath, 'PATCH', 'Other', undefined, undefined, [null])).status, 400);
  for (const date of ['2027-02-29', '2026-04-31', 'bad', '2026-13-01', 123]) {
    assert.equal((await request(1, editPath, 'PATCH', 'Essay', undefined, date)).status, 400);
  }
  for (const method of ['PATCH', 'DELETE']) {
    for (const [user, route] of [[2, path], [1, '2/lists/1/cards'], [1, '1/lists/2/cards']]) {
      const result = await request(user, route + '/' + card.id, method, 'Other');
      assert.equal(result.status, 404);
    }
  }
  assert.deepEqual(await (await request(1, '1/cards')).json(), [card]);
  assert.deepEqual(await (await request(1, '2/cards')).json(), []);
});

test('moves preserve order and reject foreign boards, users and stale targets', async t => {
  const db = require('./database')(':memory:');
  app.locals.db = db;
  t.after(() => db.close());
  const { sessionKey } = require('./auth');
  for (const id of [1, 2]) {
    db.prepare('INSERT INTO users VALUES (?, ?, ?)').run(id, id + '@example.org', 'test');
    const key = sessionKey({ headers: { cookie: 'tack=' + id } });
    db.prepare('INSERT INTO sessions VALUES (?, ?, ?)').run(key, id, Date.now() + 60000);
  }
  db.exec(`
    INSERT INTO boards VALUES (1,1,'School'), (2,2,'Home'), (3,1,'Other');
    INSERT INTO lists VALUES (1,1,'A',0),(2,1,'B',1),(3,2,'C',0),(4,3,'D',0);
    INSERT INTO cards (id,list_id,title,position) VALUES (1,1,'a',0),(2,1,'b',1),(3,2,'c',0);
  `);
  async function move(destination, before, user = 1) {
    const response = await fetch(url + '/api/boards/1/lists/1/cards/2/move', {
      method: 'POST', headers: { cookie: 'tack=' + user, 'Content-Type': 'application/json' },
      body: JSON.stringify({ destination, before }),
    });
    return response.status;
  }
  const order = () => db.prepare('SELECT id FROM cards ORDER BY list_id, position').all().map(r => r.id);
  assert.equal(await move(2, null, 2), 404);
  assert.equal(await move(3, null), 404);
  assert.equal(await move(4, null), 404);
  assert.equal(await move(2, 1), 409);
  assert.equal(await move(2, -1), 400);
  assert.deepEqual(order(), [1, 2, 3]);
  assert.equal(await move(1, 1), 204);
  assert.deepEqual(order(), [2, 1, 3]);
  assert.equal(await move(2, null), 204);
  assert.deepEqual(order(), [1, 3, 2]);
  assert.equal(db.prepare('SELECT position FROM cards WHERE id = 1').get().position, 0);
});

test('invitations require consent and enforce roles and revocation', async t => {
  const db = require('./database')(':memory:');
  app.locals.db = db;
  t.after(() => db.close());
  const { sessionKey } = require('./auth');
  for (const id of [1, 2, 3]) {
    db.prepare('INSERT INTO users VALUES (?, ?, ?)').run(id, id + '@example.org', 'test');
    const key = sessionKey({ headers: { cookie: 'tack=' + id } });
    db.prepare('INSERT INTO sessions VALUES (?, ?, ?)').run(key, id, Date.now() + 60000);
  }
  db.exec("INSERT INTO boards VALUES (1,1,'Shared'), (2,1,'Private')");
  function call(user, path, method = 'GET', data) {
    return fetch(url + '/api/boards/' + path, {
      method, headers: { cookie: 'tack=' + user, 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
  }
  const invite = (email, role) => call(1, '1/members', 'POST', { email, role });
  const reply = (user, id, decision) => call(user, 'invitations/' + id, 'POST', { decision });
  assert.equal((await invite('1@example.org', 'editor')).status, 400);
  assert.equal((await invite('2@example.org', 'owner')).status, 400);
  assert.equal((await invite('missing@example.org', 'editor')).status, 404);
  const { id } = await (await invite('2@example.org', 'viewer')).json();
  assert.equal((await invite('2@example.org', 'editor')).status, 409);
  assert.equal((await call(2, '1')).status, 404);
  assert.equal((await reply(3, id, 'accept')).status, 404);
  assert.equal((await reply(2, id, 'decline')).status, 204);
  assert.equal((await reply(2, id, 'accept')).status, 404);
  for (const [user, role] of [[2, 'viewer'], [3, 'editor']]) {
    const invitation = await (await invite(user + '@example.org', role)).json();
    assert.equal((await reply(user, invitation.id, 'accept')).status, 204);
    assert.equal((await reply(user, invitation.id, 'decline')).status, 404);
    assert.equal((await call(user, '1')).status, 200);
    assert.equal((await call(user, '2')).status, 404);
    assert.equal((await call(user, '1/members', 'POST', {})).status, 403);
    assert.equal((await call(user, '1', 'DELETE')).status, 403);
    assert.equal((await call(user, '1', 'PATCH', { title: 'Other' })).status, 403);
    const created = await call(user, '1/lists', 'POST', { title: 'Today' });
    assert.equal(created.status, role === 'viewer' ? 403 : 201);
  }
  assert.equal((await call(3, '1/lists/1/cards', 'POST', { title: 'Report' })).status, 201);
  assert.equal((await call(2, '1/lists/1/cards/1', 'DELETE')).status, 403);
  assert.equal((await call(2, '1/cards')).status, 200);
  const members = await (await call(1, '1/members')).json();
  assert.equal((await call(1, '1/members/' + members[1].id, 'DELETE')).status, 204);
  assert.equal((await call(3, '1/cards')).status, 404);
});

test('assignments respect membership, role and board boundaries', async t => {
  const db = require('./database')(':memory:');
  app.locals.db = db;
  t.after(() => db.close());
  const { sessionKey } = require('./auth');
  for (const id of [1, 2, 3, 4]) {
    db.prepare('INSERT INTO users VALUES (?, ?, ?)').run(id, id + '@example.org', 'test');
    const key = sessionKey({ headers: { cookie: 'tack=' + id } });
    db.prepare('INSERT INTO sessions VALUES (?, ?, ?)').run(key, id, Date.now() + 60000);
  }
  db.exec(`
    INSERT INTO boards VALUES (1,1,'Shared'),(2,1,'Other');
    INSERT INTO lists VALUES (1,1,'Today',0),(2,2,'Later',0);
    INSERT INTO board_members VALUES (1,1,2,'editor',1),(2,1,3,'viewer',1),
      (3,1,4,'editor',0),(4,2,2,'editor',1);
  `);
  function call(user, path, method = 'GET', data) {
    return fetch(url + '/api/boards/' + path, {
      method, headers: { cookie: 'tack=' + user, 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
  }
  assert.equal((await call(4, '1/roster')).status, 404);
  const members = await (await call(2, '1/roster')).json();
  assert.deepEqual(members.map(m => m.id), [1, 2, 3]);
  const path = '1/lists/1/cards';
  const data = { title: 'Task', assignees: [1, 2] };
  assert.equal((await call(1, path, 'POST', data)).status, 201);
  assert.equal((await call(1, '2/lists/2/cards', 'POST', data)).status, 201);
  const patch = (user, assignees) => call(user, path + '/1', 'PATCH', { title: 'Task', assignees });
  assert.equal((await patch(3, [])).status, 403);
  assert.equal((await patch(2, [4])).status, 400);
  assert.equal((await patch(2, [2, 99])).status, 400);
  assert.deepEqual((await (await patch(2)).json()).assignees, [1, 2]);
  assert.equal((await patch(2, [2, 3])).status, 200);
  assert.equal((await call(1, '1/members/1', 'DELETE')).status, 204);
  const getIds = async id => (await (await call(1, id + '/cards')).json())[0].assignees;
  assert.deepEqual(await getIds(1), [3]);
  assert.deepEqual(await getIds(2), [1, 2]);
  assert.equal((await patch(1, [])).status, 200);
  assert.deepEqual(await getIds(1), []);
});

test('comments enforce board access, authorship and card deletion', async t => {
  const db = require('./database')(':memory:');
  app.locals.db = db;
  t.after(() => db.close());
  const { sessionKey } = require('./auth');
  for (const id of [1, 2, 3, 4]) {
    db.prepare('INSERT INTO users VALUES (?, ?, ?)').run(id, id + '@example.org', 'test');
    const key = sessionKey({ headers: { cookie: 'tack=' + id } });
    db.prepare('INSERT INTO sessions VALUES (?, ?, ?)').run(key, id, Date.now() + 60000);
  }
  db.exec(`
    INSERT INTO boards VALUES (1,1,'Shared'),(2,1,'Private');
    INSERT INTO lists VALUES (1,1,'First',0),(2,2,'Other',0);
    INSERT INTO cards (id,list_id,title,position) VALUES (1,1,'Report',0),(2,2,'Notes',0);
    INSERT INTO board_members VALUES (1,1,2,'editor',1),(2,1,3,'viewer',1),(3,1,4,'viewer',0);
  `);
  const path = '1/cards/1/comments';
  function call(user, method = 'GET', route = path, body) {
    return fetch(url + '/api/boards/' + route, {
      method, headers: { cookie: 'tack=' + user, 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify({ body, author_id: 1 }),
    });
  }
  assert.equal((await call(0)).status, 401);
  assert.equal((await call(4)).status, 404);
  assert.equal((await call(2, 'GET', '1/cards/2/comments')).status, 404);
  assert.equal((await call(3, 'POST', path, 'test')).status, 403);
  assert.equal((await call(1, 'POST', path, '  ')).status, 400);
  const comment = await (await call(2, 'POST', path, 'First')).json();
  assert.equal(comment.author, '2@example.org');
  assert.ok(Number.isFinite(Date.parse(comment.created_at)));
  await call(1, 'POST', path, 'Second');
  const rows = await (await call(3)).json();
  assert.deepEqual(rows.map(row => row.body), ['First', 'Second']);
  assert.equal(rows[0].mine, false);
  assert.equal((await call(1, 'DELETE', path + '/' + comment.id)).status, 404);
  assert.equal((await call(2, 'DELETE', path + '/' + comment.id)).status, 204);
  db.exec('DELETE FROM board_members WHERE user_id = 2');
  assert.equal((await call(2)).status, 404);
  db.exec('DELETE FROM cards WHERE id = 1');
  assert.equal(db.prepare('SELECT count(*) AS n FROM comments').get().n, 0);
});

test('notifications are private, skip self and duplicate events, and follow access changes', async t => {
  const db = require('./database')(':memory:');
  app.locals.db = db;
  t.after(() => db.close());
  const { sessionKey } = require('./auth');
  for (const id of [1, 2, 3]) {
    db.prepare('INSERT INTO users VALUES (?, ?, ?)').run(id, id + '@example.org', 'test');
    const key = sessionKey({ headers: { cookie: 'tack=' + id } });
    db.prepare('INSERT INTO sessions VALUES (?, ?, ?)').run(key, id, Date.now() + 60000);
  }
  db.exec("INSERT INTO boards VALUES(1,1,'Lab'); INSERT INTO lists VALUES(1,1,'Next',0)");
  function call(user, path, method = 'GET', data) {
    return fetch(url + '/api/' + path, {
      method, headers: { cookie: 'tack=' + user, 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
  }
  const inbox = async id => (await call(id, 'notifications')).json();
  assert.equal((await call(0, 'notifications')).status, 401);
  for (const id of [2, 3]) {
    await call(1, 'boards/1/members', 'POST', { email: id + '@example.org', role: 'editor' });
    assert.equal((await inbox(id)).items[0].kind, 'invite');
  }
  await call(2, 'boards/invitations/1', 'POST', { decision: 'accept' });
  assert.equal((await inbox(2)).unread, 0);
  const path = 'boards/1/lists/1/cards';
  const fields = { title: 'Demo', assignees: [1, 2] };
  await call(1, path, 'POST', fields);
  await call(1, path + '/1', 'PATCH', fields);
  await call(1, 'boards/1/cards/1/comments', 'POST', { body: 'Ready?' });
  const alerts = await inbox(2);
  assert.deepEqual(alerts.items.map(item => item.kind), ['comment', 'assignment']);
  assert.equal(alerts.unread, 2);
  assert.equal((await inbox(1)).unread, 0);
  assert.equal((await inbox(3)).unread, 1);
  const read = 'notifications/' + alerts.items[0].id + '/read';
  assert.equal((await call(3, read, 'PATCH')).status, 404);
  assert.equal((await call(2, read, 'PATCH')).status, 204);
  assert.equal((await inbox(2)).unread, 1);
  await call(2, 'notifications/all/read', 'PATCH');
  assert.equal((await inbox(2)).unread, 0);
  assert.equal((await inbox(3)).unread, 1);
  await call(1, 'boards/1/members/1', 'DELETE');
  assert.deepEqual((await inbox(2)).items, []);
  await call(3, 'boards/invitations/2', 'POST', { decision: 'decline' });
  assert.equal((await inbox(3)).unread, 0);
});
