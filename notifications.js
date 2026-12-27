const router = require('express').Router();

router.get('/', (req, res) => {
  const db = req.app.locals.db;
  const rows = db.prepare(`
    SELECT n.id, CASE WHEN n.kind = 'comment' AND EXISTS (
        SELECT 1 FROM comment_mentions cm WHERE cm.comment_id = n.comment_id AND cm.recipient = n.recipient
      ) THEN 'mention' ELSE n.kind END AS kind, n.created_at, n.unread, n.board_id, n.card_id,
      u.email AS actor, b.title AS board, c.title AS card
    FROM notifications n
    JOIN boards b ON b.id = n.board_id
    LEFT JOIN users u ON u.id = n.actor
    LEFT JOIN cards c ON c.id = n.card_id
    WHERE n.recipient = ? ORDER BY n.id DESC LIMIT 50
  `).all(req.user.id);
  const { unread } = db.prepare(
    'SELECT count(*) AS unread FROM notifications WHERE recipient = ? AND unread = 1'
  ).get(req.user.id);
  res.set('Cache-Control', 'no-store').json({ unread, items: rows });
});

router.patch('/:id/read', (req, res) => {
  const db = req.app.locals.db;
  if (req.params.id === 'all') {
    db.prepare('UPDATE notifications SET unread = 0 WHERE recipient = ? AND unread = 1').run(req.user.id);
  } else {
    const result = db.prepare('UPDATE notifications SET unread = 0 WHERE id = ? AND recipient = ?')
      .run(req.params.id, req.user.id);
    if (!result.changes) return res.status(404).json({ error: 'Notification unavailable.' });
  }
  req.app.locals.publish?.(new Set([req.user.id]), { type: 'notifications' }, req.get('X-Tack-Connection'));
  res.sendStatus(204);
});

module.exports = router;
