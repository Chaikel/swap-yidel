const { DatabaseSync } = require('node:sqlite');
const { readFileSync } = require('node:fs');
const path = require('node:path');

function openDatabase(filename = path.join(__dirname, 'tack.sqlite')) {
  const schema = readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
  const db = new DatabaseSync(filename);
  try {
    db.exec('PRAGMA foreign_keys = ON');
    db.exec('BEGIN;\n' + schema + '\nCOMMIT;');
    return db;
  } catch (error) {
    db.close();
    throw error;
  }
}

module.exports = openDatabase;
