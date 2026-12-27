function validChecklist(items) {
  return Array.isArray(items) && items.length <= 30 && items.every(item =>
    typeof item?.title === 'string' && item.title.trim().length > 0 &&
    item.title.length <= 120 && !item.title.includes('\0') && typeof item.completed === 'boolean'
  );
}

function replaceChecklist(db, cardId, items) {
  db.prepare('DELETE FROM checklist_items WHERE card_id = ?').run(cardId);
  const insert = db.prepare(`
    INSERT INTO checklist_items (card_id, title, completed, position) VALUES (?, ?, ?, ?)
  `);
  items.forEach((item, index) => insert.run(cardId, item.title.trim(), Number(item.completed), index));
}

function checklistItem(row) {
  return { title: row.title, completed: Boolean(row.completed) };
}

module.exports = { validChecklist, replaceChecklist, checklistItem };
