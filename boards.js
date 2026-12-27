const router = require('express').Router();

function validateTitle(req, res, next) {
  const title = req.body?.title;
  if (typeof title !== 'string' || !title.trim() || title.trim().length > 80 || title.includes('\0')) {
    return res.status(400).json({ error: 'Enter a board name between 1 and 80 characters.' });
  }
  req.title = title.trim();
  next();
}

router.get('/', (req, res) => {
  const db = req.app.locals.db;
  res.json(db.prepare('SELECT id, title FROM boards WHERE owner_id = ? ORDER BY id DESC')
    .all(req.user.id));
});

router.post('/', validateTitle, (req, res) => {
  const db = req.app.locals.db;
  const board = db.prepare('INSERT INTO boards (owner_id, title) VALUES (?, ?) RETURNING id, title')
    .get(req.user.id, req.title);
  res.status(201).json(board);
});

router.param('id', (req, res, next, id) => {
  const db = req.app.locals.db;
  req.board = db.prepare('SELECT id, title FROM boards WHERE id = ? AND owner_id = ?')
    .get(id, req.user.id);
  if (!req.board) return res.status(404).json({ error: 'Board unavailable.' });
  next();
});

router.get('/:id', (req, res) => res.json(req.board));

router.patch('/:id', validateTitle, (req, res) => {
  req.app.locals.db.prepare('UPDATE boards SET title = ? WHERE id = ? AND owner_id = ?')
    .run(req.title, req.board.id, req.user.id);
  res.json({ id: req.board.id, title: req.title });
});

router.delete('/:id', (req, res) => {
  req.app.locals.db.prepare('DELETE FROM boards WHERE id = ? AND owner_id = ?')
    .run(req.board.id, req.user.id);
  res.sendStatus(204);
});

module.exports = router;
