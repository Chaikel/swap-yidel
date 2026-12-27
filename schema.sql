CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY,
  email TEXT NOT NULL COLLATE NOCASE UNIQUE,
  password_hash TEXT NOT NULL
) STRICT;

CREATE TABLE IF NOT EXISTS boards (
  id INTEGER PRIMARY KEY,
  owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL
) STRICT;

CREATE INDEX IF NOT EXISTS boards_by_owner ON boards(owner_id);

CREATE TABLE IF NOT EXISTS lists (
  id INTEGER PRIMARY KEY,
  board_id INTEGER NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  position INTEGER NOT NULL CHECK (position >= 0)
) STRICT;

CREATE INDEX IF NOT EXISTS lists_by_board ON lists(board_id, position);

CREATE TABLE IF NOT EXISTS cards (
  id INTEGER PRIMARY KEY,
  list_id INTEGER NOT NULL REFERENCES lists(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  due_date TEXT,
  position INTEGER NOT NULL CHECK (position >= 0)
) STRICT;

CREATE INDEX IF NOT EXISTS cards_by_list ON cards(list_id, position);

CREATE TABLE IF NOT EXISTS labels (
  id INTEGER PRIMARY KEY,
  card_id INTEGER NOT NULL REFERENCES cards(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  color TEXT NOT NULL,
  UNIQUE (card_id, name)
) STRICT;

CREATE TABLE IF NOT EXISTS checklist_items (
  id INTEGER PRIMARY KEY,
  card_id INTEGER NOT NULL REFERENCES cards(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  completed INTEGER NOT NULL DEFAULT 0 CHECK (completed IN (0, 1)),
  position INTEGER NOT NULL CHECK (position >= 0)
) STRICT;

CREATE INDEX IF NOT EXISTS items_by_card ON checklist_items(card_id, position);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
) STRICT;
CREATE INDEX IF NOT EXISTS session_expiry ON sessions(expires_at);

CREATE TABLE IF NOT EXISTS board_members (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  board_id INTEGER NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('editor','viewer')),
  accepted INTEGER NOT NULL DEFAULT 0 CHECK (accepted IN (0,1)),
  UNIQUE(board_id, user_id)
) STRICT;
CREATE INDEX IF NOT EXISTS member_boards ON board_members(user_id, accepted);

CREATE TABLE IF NOT EXISTS card_assignments (
  card_id INTEGER NOT NULL REFERENCES cards(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  PRIMARY KEY (card_id, user_id)
) STRICT;

CREATE TRIGGER IF NOT EXISTS clear_member_assignments
AFTER DELETE ON board_members WHEN OLD.accepted = 1
BEGIN
  DELETE FROM card_assignments
  WHERE user_id = OLD.user_id AND card_id IN (
    SELECT c.id FROM cards c JOIN lists l ON l.id = c.list_id WHERE l.board_id = OLD.board_id
  );
END;

CREATE TABLE IF NOT EXISTS comments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  card_id INTEGER NOT NULL REFERENCES cards(id) ON DELETE CASCADE,
  author_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  body TEXT NOT NULL CHECK(length(body) BETWEEN 1 AND 2000),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
) STRICT;
CREATE INDEX IF NOT EXISTS comments_by_card ON comments(card_id, id);
