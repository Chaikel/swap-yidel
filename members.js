const { recordActivity } = require('./activity-history');
const visibleBoards = `
  SELECT b.id, b.title, CASE WHEN b.owner_id = :user THEN 'owner' ELSE m.role END AS role
  FROM boards b LEFT JOIN board_members m
    ON m.board_id = b.id AND m.user_id = :user AND m.accepted = 1
  WHERE (b.owner_id = :user OR m.id IS NOT NULL)
`;

function ownerOnly(req, res, next) {
  if (req.board.role === 'owner') return next();
  res.status(403).json({ error: 'Only the board owner can do that.' });
}

function teamRoutes(router) {
  router.get('/invitations', (req, res) => {
    res.json(req.app.locals.db.prepare(`
      SELECT m.id, b.title, m.role, u.email AS inviter
      FROM board_members m JOIN boards b ON b.id = m.board_id
      JOIN users u ON u.id = b.owner_id
      WHERE m.user_id = ? AND m.accepted = 0 ORDER BY m.id DESC
    `).all(req.user.id));
  });

  router.post('/invitations/:inviteId', (req, res) => {
    const decision = req.body?.decision;
    if (!['accept', 'decline'].includes(decision)) {
      return res.status(400).json({ error: 'Choose accept or decline.' });
    }
    const db = req.app.locals.db;
    const board = db.prepare('SELECT b.id, b.title FROM board_members m JOIN boards b ON b.id = m.board_id WHERE m.id = ? AND m.user_id = ? AND m.accepted = 0').get(req.params.inviteId, req.user.id);
    const action = decision === 'accept' ? 'UPDATE board_members SET accepted = 1' : 'DELETE FROM board_members';
    const result = req.app.locals.db.prepare(action + ' WHERE id = ? AND user_id = ? AND accepted = 0')
      .run(req.params.inviteId, req.user.id);
    if (!result.changes) return res.status(404).json({ error: 'Invitation unavailable.' });
    if (decision === 'accept') recordActivity(db, board.id, req.user.id, 'Joined board', board.title);
    res.sendStatus(204);
  });

  router.get('/:id/members', ownerOnly, (req, res) => {
    res.json(req.app.locals.db.prepare(`
      SELECT m.id, u.email, m.role, m.accepted FROM board_members m
      JOIN users u ON u.id = m.user_id WHERE m.board_id = ? ORDER BY m.id
    `).all(req.board.id));
  });

  router.post('/:id/members', ownerOnly, (req, res) => {
    const { email, role } = req.body || {};
    if (typeof email !== 'string' || !['viewer', 'editor'].includes(role)) {
      return res.status(400).json({ error: 'Enter an email and choose a role.' });
    }
    const db = req.app.locals.db;
    const user = db.prepare('SELECT id FROM users WHERE email = ?').get(email.trim().toLowerCase());
    if (!user) return res.status(404).json({ error: 'No Tack account has that email.' });
    if (user.id === req.user.id) return res.status(400).json({ error: 'You already own this board.' });
    const result = db.prepare(`
      INSERT INTO board_members (board_id, user_id, role) VALUES (?, ?, ?)
      ON CONFLICT(board_id, user_id) DO NOTHING
    `).run(req.board.id, user.id, role);
    if (!result.changes) return res.status(409).json({ error: 'This person already has an invitation or access.' });
    recordActivity(db, req.board.id, req.user.id, 'Sent an invitation', req.board.title);
    res.status(201).json({ id: result.lastInsertRowid });
  });

  router.delete('/:id/members/:memberId', ownerOnly, (req, res) => {
    const result = req.app.locals.db.prepare('DELETE FROM board_members WHERE board_id = ? AND id = ?')
      .run(req.board.id, req.params.memberId);
    if (!result.changes) return res.status(404).json({ error: 'Member unavailable.' });
    recordActivity(req.app.locals.db, req.board.id, req.user.id, 'Removed access', req.board.title);
    res.sendStatus(204);
  });
}

module.exports = { visibleBoards, ownerOnly, teamRoutes };
