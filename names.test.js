const test = require('node:test');
const assert = require('node:assert/strict');
const openDatabase = require('./database');
const { roster } = require('./assignments');
const { mentionedMembers } = require('./mentions');

test('teammates see display names, with the email as a fallback', () => {
  const db = openDatabase(':memory:');
  const user = db.prepare("INSERT INTO users (email, password_hash) VALUES (?, 'x') RETURNING id");
  const named = db.prepare('INSERT INTO account_profiles (user_id, display_name) VALUES (?, ?)');
  const ids = ['ann@test.org', 'bob@test.org', 'cy@test.org', 'dee@test.org'].map(email => user.get(email).id);
  named.run(ids[0], 'Ann Lee');
  named.run(ids[1], '');
  named.run(ids[2], 'ann@test.org'); // Posing as someone's email is ignored.
  db.prepare("INSERT INTO boards (id, owner_id, title) VALUES (1, ?, 'B')").run(ids[0]);
  for (const id of ids.slice(1)) {
    db.prepare("INSERT INTO board_members (board_id, user_id, role, accepted) VALUES (1, ?, 'editor', 1)").run(id);
  }
  assert.deepEqual(roster(db, 1).map(member => member.name), ['Ann Lee', 'bob@test.org', 'cy@test.org', 'dee@test.org']);
  db.close();
});

test('mentions match an email or a name that only one member has', () => {
  const members = [
    { id: 1, email: 'ann@test.org', name: 'Ann Lee' },
    { id: 2, email: 'bob@test.org', name: 'Sam' },
    { id: 3, email: 'cy@test.org', name: 'sam' },
  ];
  const found = text => mentionedMembers(text, members, 9);
  assert.deepEqual(found('Hi @[ann lee], thanks'), [1]);
  assert.deepEqual(found('Hi @[ann@test.org] and @bob@test.org.'), [1, 2]);
  assert.deepEqual(found('Hi @[Sam]'), []); // Two people share this name.
  assert.deepEqual(found('Hi @Sam and @[Nobody]'), []);
  assert.deepEqual(mentionedMembers('@[Ann Lee]', members, 1), []);
});
