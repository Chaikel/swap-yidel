const test = require('node:test');
const assert = require('node:assert/strict');
const openDatabase = require('./database');
const { createBoard } = require('./board-actions');

test('templates fill a new board, and unknown ones create nothing', () => {
  const db = openDatabase(':memory:');
  db.exec("INSERT INTO users VALUES (1, 'a@test.org', 'x')");
  const lists = id => db.prepare('SELECT title FROM lists WHERE board_id = ? ORDER BY position').all(id).map(row => row.title);
  assert.deepEqual(lists(createBoard(db, 1, 'Blank').id), []);
  assert.deepEqual(lists(createBoard(db, 1, 'Chores', 'todo').id), ['To do', 'Doing', 'Done']);
  assert.equal(lists(createBoard(db, 1, 'Week', 'week').id).length, 6);
  const party = createBoard(db, 1, 'Party', 'event');
  const cards = db.prepare('SELECT c.title FROM cards c JOIN lists l ON l.id = c.list_id WHERE l.board_id = ? ORDER BY c.position').all(party.id);
  assert.equal(cards[0].title, 'Set the date and budget');
  for (const bad of ['nope', 'constructor', 7, null]) {
    assert.throws(() => createBoard(db, 1, 'Bad', bad), { status: 400 });
  }
  assert.equal(db.prepare('SELECT count(*) AS n FROM boards').get().n, 4);
  db.close();
});
