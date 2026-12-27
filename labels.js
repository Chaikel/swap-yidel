const { saveAssignments } = require('./assignments');
const { replaceChecklist, checklistItem } = require('./checklist');
const colors = ['green', 'blue', 'red', 'yellow', 'purple', 'orange'];

function validLabels(labels) {
  if (!Array.isArray(labels) || labels.length > 8) return false;
  const names = new Set();
  for (const label of labels) {
    if (typeof label?.name !== 'string' || !colors.includes(label.color)) return false;
    const name = label.name.trim().toLowerCase();
    if (!name || label.name.length > 32 || name.includes('\0') || names.has(name)) return false;
    names.add(name);
  }
  return true;
}

// Save card fields, labels and checklist together so a failed insert leaves the old card intact.
function saveCard(db, { labels, checklist, assignees }, actor, writeCard) {
  db.exec('BEGIN');
  try {
    const card = writeCard();
    if (card && labels !== undefined) {
      db.prepare('DELETE FROM labels WHERE card_id = ?').run(card.id);
      const insert = db.prepare('INSERT INTO labels (card_id, name, color) VALUES (?, ?, ?)');
      for (const label of labels) insert.run(card.id, label.name.trim(), label.color);
    }
    if (card) {
      saveAssignments(db, card, assignees, actor);
      if (checklist !== undefined) replaceChecklist(db, card.id, checklist);
      card.checklist = db.prepare(
        'SELECT title, completed FROM checklist_items WHERE card_id = ? ORDER BY position, id'
      ).all(card.id).map(checklistItem);
      card.labels = db.prepare('SELECT name, color FROM labels WHERE card_id = ? ORDER BY id').all(card.id);
    }
    db.exec('COMMIT');
    return card;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

module.exports = { validLabels, saveCard };
