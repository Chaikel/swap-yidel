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
      SELECT c.id FROM cards c JOIN lists l ON l.id = c.list_id
      WHERE c.id = ? AND l.board_id = ?
    `).get(req.params.cardId, req.board.id);
    if (!card) return res.status(404).json({ error: 'Card unavailable.' });
    req.cardId = card.id;
    next();
  }

  router.get(path, requireCard, (req, res) => {
    const rows = req.app.locals.db.prepare(`
      SELECT c.id, c.body, c.created_at, u.email AS author, c.author_id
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
    const comment = req.app.locals.db.prepare(`
      INSERT INTO comments (card_id, author_id, body) VALUES (?, ?, ?)
      RETURNING id, body, created_at
    `).get(req.cardId, req.user.id, body);
    res.status(201).json({ ...comment, author: req.user.email, mine: true });
  });

  router.delete(path + '/:commentId', requireCard, (req, res) => {
    const result = req.app.locals.db.prepare(`
      DELETE FROM comments WHERE id = ? AND card_id = ? AND author_id = ?
    `).run(req.params.commentId, req.cardId, req.user.id);
    if (!result.changes) return res.status(404).json({ error: 'Comment unavailable.' });
    res.sendStatus(204);
  });
}

module.exports = { commentText, commentRoutes };
