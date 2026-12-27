const { test } = require('node:test');
const assert = require('node:assert/strict');
const { mkdtempSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const path = require('node:path');
const openDatabase = require('./database');

function sampleBoard(t, filename = ':memory:') {
  const db = openDatabase(filename);
  t.after(() => { if (db.isOpen) db.close(); });
  db.exec(`
    INSERT INTO users VALUES (1, 'test@example.org', 'fake-hash');
    INSERT INTO boards VALUES (1, 1, 'School'), (2, 1, 'Home');
    INSERT INTO lists VALUES (1, 1, 'Today', 0);
    INSERT INTO cards (id, list_id, title, position)
      VALUES (1, 1, 'Submit', 1), (2, 1, 'Review', 0);
    INSERT INTO labels VALUES (1, 1, 'Urgent', 'red');
    INSERT INTO checklist_items VALUES (1, 1, 'Proofread', 0, 0);
  `);
  return db;
}

test('email uniqueness ignores case', t => {
  const db = sampleBoard(t);
  assert.throws(() => db.exec("INSERT INTO users VALUES (2, 'TEST@example.org', 'hash')"), /UNIQUE/);
});

test('a board needs an existing owner', t => {
  const db = sampleBoard(t);
  assert.throws(() => db.exec("INSERT INTO boards VALUES (3, 99, 'Work')"), /FOREIGN KEY/);
});

test('deleting one board removes its contents and keeps the other board', t => {
  const db = sampleBoard(t);
  db.exec('DELETE FROM boards WHERE id = 1');
  for (const table of ['lists', 'cards', 'labels', 'checklist_items']) {
    assert.equal(db.prepare(`SELECT count(*) AS n FROM ${table}`).get().n, 0);
  }
  assert.equal(db.prepare('SELECT title FROM boards').get().title, 'Home');
});

test('saved card order survives reopening the database', t => {
  const dir = mkdtempSync(path.join(tmpdir(), 'tack-'));
  t.after(() => rmSync(dir, { recursive: true }));
  const file = path.join(dir, 'test.sqlite');
  sampleBoard(t, file).close();
  const db = openDatabase(file);
  try {
    const cards = db.prepare('SELECT title FROM cards WHERE list_id = 1 ORDER BY position, id').all();
    assert.deepEqual(cards.map(card => card.title), ['Review', 'Submit']);
  } finally {
    db.close();
  }
});
