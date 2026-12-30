const { recordActivity } = require('./activity-history');
const { saveMentions } = require('./mentions');
const { shownName } = require('./names');

function commentText(value) {
  if (typeof value !== 'string' || value.includes('\0')) return null;
  const text = value.trim();
  return text && text.length <= 2000 ? text : null;
}

function commentRoutes(router) {
  const path = '/:id/cards/:cardId/comments';

  // The parent board router checks membership and rejects viewer writes.
  function requireCard(req, res, next) {
    const card = req.app.locals.db.prepare(`
      SELECT c.id, c.title, COALESCE(d.archived, 0) AS archived FROM cards c JOIN lists l ON l.id = c.list_id
      LEFT JOIN card_task_details d ON d.card_id = c.id
      WHERE c.id = ? AND l.board_id = ?
    `).get(req.params.cardId, req.board.id);
    if (!card) return res.status(404).json({ error: 'Card unavailable.' });
    if (card.archived && !['GET', 'HEAD'].includes(req.method)) {
      return res.status(409).json({ error: 'Restore this card before making changes.' });
    }
    req.cardId = card.id;
    req.commentCardTitle = card.title;
    next();
  }

  router.get(path, requireCard, (req, res) => {
    const rows = req.app.locals.db.prepare(`
      SELECT c.id, c.body, c.created_at, ${shownName()} AS author, u.email AS author_email, c.author_id
      FROM comments c LEFT JOIN users u ON u.id = c.author_id
      WHERE c.card_id = ? ORDER BY c.id
    `).all(req.cardId);
    res.json(rows.map(({ author_id, ...comment }) => ({
      ...comment, mine: author_id === req.user.id,
    })));
  });

  router.post(path, requireCard, (req, res) => {
    const body = commentText(req.body?.body);
    if (!body) return res.status(400).json({ error: 'Enter a comment of 1–2,000 characters.' });
    const db = req.app.locals.db;
    let comment;
    db.exec('BEGIN');
    try {
      comment = db.prepare(`
        INSERT INTO comments (card_id, author_id, body) VALUES (?, ?, ?)
        RETURNING id, body, created_at
      `).get(req.cardId, req.user.id, body);
      saveMentions(db, comment.id, req.board.id, body, req.user.id);
      recordActivity(db, req.board.id, req.user.id, 'Commented on card', req.commentCardTitle);
      db.exec('COMMIT');
    } catch (error) { db.exec('ROLLBACK'); throw error; }
    const { name } = db.prepare(`SELECT ${shownName()} AS name FROM users u WHERE u.id = ?`).get(req.user.id);
    res.status(201).json({ ...comment, author: name, author_email: req.user.email, mine: true });
  });

  router.delete(path + '/:commentId', requireCard, (req, res) => {
    const result = req.app.locals.db.prepare(`
      DELETE FROM comments WHERE id = ? AND card_id = ? AND author_id = ?
    `).run(req.params.commentId, req.cardId, req.user.id);
    if (!result.changes) return res.status(404).json({ error: 'Comment unavailable.' });
    recordActivity(req.app.locals.db, req.board.id, req.user.id, 'Removed a comment', req.commentCardTitle);
    res.sendStatus(204);
  });
}

module.exports = { commentText, commentRoutes };
