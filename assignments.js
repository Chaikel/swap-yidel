const { shownName } = require('./names');

function roster(db, boardId) {
  return db.prepare(`
    SELECT u.id, u.email, ${shownName()} AS name, 'owner' AS role
    FROM boards b JOIN users u ON u.id = b.owner_id WHERE b.id = ?
    UNION ALL
    SELECT u.id, u.email, ${shownName()} AS name, m.role
    FROM board_members m JOIN users u ON u.id = m.user_id
    WHERE m.board_id = ? AND m.accepted = 1
    ORDER BY email
  `).all(boardId, boardId);
}

function validAssignees(ids, members) {
  if (!Array.isArray(ids) || ids.length > members.length) return false;
  const allowed = new Set(members.map(member => member.id));
  return ids.every(id => allowed.delete(id));
}

function saveAssignments(db, card, ids, actor) {
  if (ids !== undefined) {
    const previous = db.prepare('SELECT user_id FROM card_assignments WHERE card_id = ?')
      .all(card.id).map(row => row.user_id);
    const notify = db.prepare(`
      INSERT INTO notifications(recipient, actor, board_id, card_id, kind)
      SELECT ?, ?, board_id, ?, 'assignment' FROM lists WHERE id = ?
    `);
    for (const id of previous) {
      if (!ids.includes(id)) {
        db.prepare("DELETE FROM notifications WHERE card_id = ? AND recipient = ? AND kind = 'assignment'")
          .run(card.id, id);
      }
    }
    for (const id of ids) {
      if (id !== actor && !previous.includes(id)) notify.run(id, actor, card.id, card.list_id);
    }
    db.prepare('DELETE FROM card_assignments WHERE card_id = ?').run(card.id);
    const insert = db.prepare('INSERT INTO card_assignments VALUES (?, ?)');
    for (const id of ids) insert.run(card.id, id);
  }
  card.assignees = db.prepare('SELECT user_id FROM card_assignments WHERE card_id = ? ORDER BY user_id')
    .all(card.id).map(row => row.user_id);
}

module.exports = { roster, validAssignees, saveAssignments };
