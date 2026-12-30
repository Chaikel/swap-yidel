const { createHash } = require('node:crypto');

const period = 15 * 60 * 1000;
const digest = value => createHash('sha256').update(value).digest('hex');

// Fixed-window attempt limits persist across server restarts; never store raw addresses.
function permit(req, res, keys) {
  const db = req.app.locals.db;
  const now = Date.now();
  db.prepare('DELETE FROM account_attempts WHERE expires_at <= ?').run(now);
  const rows = keys.map(([key, limit]) => ({ key: digest(key), limit }));
  for (const { key, limit } of rows) {
    const row = db.prepare('SELECT attempts, expires_at FROM account_attempts WHERE attempt_key = ?').get(key);
    if (row?.attempts >= limit) {
      res.set('Retry-After', String(Math.max(1, Math.ceil((row.expires_at - now) / 1000))));
      res.status(429).json({ error: 'Too many attempts. Please try again in 15 minutes.' });
      return false;
    }
  }
  const record = db.prepare(`
    INSERT INTO account_attempts (attempt_key, attempts, expires_at) VALUES (?, 1, ?)
    ON CONFLICT(attempt_key) DO UPDATE SET attempts = attempts + 1
  `);
  for (const { key } of rows) record.run(key, now + period);
  return true;
}

// Attempts are counted before the slow password check, so parallel guesses cannot
// slip through. A correct password then takes its own attempt back.
function refund(db, key) {
  db.prepare('UPDATE account_attempts SET attempts = attempts - 1 WHERE attempt_key = ? AND attempts > 0').run(digest(key));
}

function forget(db, key) {
  db.prepare('DELETE FROM account_attempts WHERE attempt_key = ?').run(digest(key));
}

module.exports = { permit, refund, forget };
