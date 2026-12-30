const { shownName } = require('./names');
const express = require('express');
const { recordActivity } = require('./activity-history');
const { requireUser } = require('./auth');
const { visibleBoards } = require('./members');
const LIMIT = 5 * 1024 * 1024;
const CARD_QUOTA = 20 * 1024 * 1024;
const BOARD_QUOTA = 100 * 1024 * 1024;
const USER_QUOTA = 200 * 1024 * 1024;
const MAX_FILES = 10;

function parseFilename(value) {
  if (typeof value !== 'string') return null;
  let name;
  try { name = decodeURIComponent(value).trim(); } catch { return null; }
  // Reject path components and control characters, not just slash traversal.
  if (!name || name.length > 180 || /[\\/\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/.test(name) || ['.', '..'].includes(name)) return null;
  return name;
}

function attachmentRoutes(router) {
  const route = '/:id/cards/:cardId/attachments';
  function requireCard(req, res, next) {
    req.attachmentCard = req.app.locals.db.prepare(`
      SELECT c.id, c.title, COALESCE(d.archived, 0) AS archived FROM cards c JOIN lists l ON l.id = c.list_id
      LEFT JOIN card_task_details d ON d.card_id = c.id
      WHERE c.id = ? AND l.board_id = ?
    `).get(req.params.cardId, req.board.id);
    if (!req.attachmentCard) return res.status(404).json({ error: 'Card unavailable.' });
    if (req.attachmentCard.archived && !['GET', 'HEAD'].includes(req.method)) {
      return res.status(409).json({ error: 'Restore this card before making changes.' });
    }
    next();
  }
  const metadata = `a.id, a.filename, length(a.content) AS size, a.created_at, a.uploader, ${shownName()} AS uploaded_by`;
  const responseRow = (row, req) => {
    const { uploader, ...file } = row;
    return { ...file, can_delete: !req.attachmentCard.archived && (req.board.role === 'owner' || (req.board.role === 'editor' && uploader === req.user.id)) };
  };

  router.get(route, requireCard, (req, res) => {
    const rows = req.app.locals.db.prepare(`SELECT ${metadata} FROM card_attachments a
      LEFT JOIN users u ON u.id = a.uploader WHERE a.card_id = ? ORDER BY a.id DESC`)
      .all(req.attachmentCard.id);
    res.json(rows.map(row => responseRow(row, req)));
  });

  function verifyUploadType(req, res, next) {
    if (!req.is('application/octet-stream') || !['identity', undefined].includes(req.get('Content-Encoding')?.toLowerCase())) {
      return res.status(400).json({ error: 'Upload an uncompressed file.' });
    }
    next();
  }
  // A slow upload may finish after access was revoked. Authenticate and check
  // current membership again after the asynchronous request body is complete.
  function recheckUpload(req, res, next) {
    const db = req.app.locals.db;
    req.board = db.prepare(visibleBoards + ' AND b.id = :id').get({ user: req.user.id, id: req.params.id });
    if (!req.board) return res.status(404).json({ error: 'Board unavailable.' });
    if (req.board.role === 'viewer') return res.status(403).json({ error: 'This board is read-only.' });
    requireCard(req, res, next);
  }
  router.post(route, requireCard, verifyUploadType,
    express.raw({ type: 'application/octet-stream', limit: LIMIT, inflate: false }),
    requireUser, recheckUpload, (req, res) => {
    const filename = parseFilename(req.get('X-Tack-Filename'));
    if (!filename || !Buffer.isBuffer(req.body) || !req.body.length || req.body.length > LIMIT) {
      return res.status(400).json({ error: 'Choose a named file between 1 byte and 5 MB.' });
    }
    const db = req.app.locals.db;
    const card = req.attachmentCard;
    const files = db.prepare('SELECT count(*) AS n, coalesce(sum(length(content)), 0) AS bytes FROM card_attachments WHERE card_id = ?').get(card.id);
    if (files.n >= MAX_FILES || files.bytes + req.body.length > CARD_QUOTA) {
      return res.status(409).json({ error: 'Card attachment limit: 10 files or 20 MB total.' });
    }
    const boardBytes = db.prepare(`SELECT coalesce(sum(length(a.content)),0) AS bytes
      FROM card_attachments a JOIN cards c ON c.id = a.card_id JOIN lists l ON l.id = c.list_id
      WHERE l.board_id = ?`).get(req.board.id).bytes;
    if (boardBytes + req.body.length > BOARD_QUOTA) return res.status(409).json({ error: 'This board has reached its 100 MB attachment limit.' });
    const ownerBytes = db.prepare(`SELECT coalesce(sum(length(a.content)),0) AS bytes
      FROM card_attachments a JOIN cards c ON c.id = a.card_id JOIN lists l ON l.id = c.list_id
      JOIN boards b ON b.id = l.board_id WHERE b.owner_id = (SELECT owner_id FROM boards WHERE id = ?)`)
      .get(req.board.id).bytes;
    if (ownerBytes + req.body.length > USER_QUOTA) return res.status(409).json({ error: 'The board owner has reached their 200 MB attachment limit.' });
    let attachment;
    db.exec('BEGIN');
    try {
      const { id } = db.prepare(`INSERT INTO card_attachments (card_id, uploader, filename, content)
        VALUES (?, ?, ?, ?) RETURNING id`).get(card.id, req.user.id, filename, req.body);
      attachment = db.prepare(`SELECT ${metadata} FROM card_attachments a LEFT JOIN users u ON u.id = a.uploader WHERE a.id = ?`).get(id);
      recordActivity(db, req.board.id, req.user.id, 'Attached a file', card.title);
      db.exec('COMMIT');
    } catch (error) { db.exec('ROLLBACK'); throw error; }
    res.status(201).json(responseRow(attachment, req));
  });

  router.get(route + '/:attachmentId', requireCard, (req, res) => {
    const file = req.app.locals.db.prepare('SELECT filename, content FROM card_attachments WHERE id = ? AND card_id = ?')
      .get(req.params.attachmentId, req.attachmentCard.id);
    if (!file) return res.status(404).json({ error: 'Attachment unavailable.' });
    // Never render uploaded HTML/SVG/etc. in the app's origin: always download.
    res.attachment(file.filename);
    res.set({ 'Content-Type': 'application/octet-stream', 'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': 'sandbox; default-src \'none\'', 'Cache-Control': 'private, no-store' });
    res.send(Buffer.from(file.content));
  });

  router.delete(route + '/:attachmentId', requireCard, (req, res) => {
    const db = req.app.locals.db;
    const file = db.prepare('SELECT uploader FROM card_attachments WHERE id = ? AND card_id = ?')
      .get(req.params.attachmentId, req.attachmentCard.id);
    if (!file) return res.status(404).json({ error: 'Attachment unavailable.' });
    if (req.board.role !== 'owner' && file.uploader !== req.user.id) {
      return res.status(403).json({ error: 'Only the uploader or board owner can remove this attachment.' });
    }
    db.exec('BEGIN');
    try {
      db.prepare('DELETE FROM card_attachments WHERE id = ? AND card_id = ?').run(req.params.attachmentId, req.attachmentCard.id);
      recordActivity(db, req.board.id, req.user.id, 'Removed a file', req.attachmentCard.title);
      db.exec('COMMIT');
    } catch (error) { db.exec('ROLLBACK'); throw error; }
    res.sendStatus(204);
  });
}

module.exports = { attachmentRoutes, parseFilename };
