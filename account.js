const { randomBytes, createHash, timingSafeEqual } = require('node:crypto');
const bcrypt = require('bcryptjs');
const path = require('node:path');
const { validate } = require('./register');
const { contactDetails, readContact, saveContact } = require('./contact-details');
const { requireUser, sessionKey, clearSessionCookie } = require('./auth');

const colors = new Set(['blue', 'violet', 'teal', 'rose', 'amber', 'slate']);
const period = 15 * 60 * 1000;
const digest = value => createHash('sha256').update(value).digest('hex');
const profile = (db, user) => ({
  email: user.email,
  ...readContact(db, user.id),
  ...(db.prepare('SELECT display_name, avatar_color FROM account_profiles WHERE user_id = ?').get(user.id) ||
    { display_name: '', avatar_color: 'blue' }),
});
const verified = (db, req) => db.prepare('SELECT id, email, password_hash FROM users WHERE id = ?').get(req.user.id);
const stillSignedIn = (db, req) => db.prepare('SELECT 1 FROM sessions WHERE token_hash = ? AND user_id = ? AND expires_at > ?')
  .get(sessionKey(req), req.user.id, Date.now());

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

function passwordInput(password) {
  return typeof password === 'string' && password.length > 0 && !bcrypt.truncates(password);
}

function invalidate(db, userId) {
  db.prepare('DELETE FROM account_recovery WHERE user_id = ?').run(userId);
  db.prepare('DELETE FROM sessions WHERE user_id = ?').run(userId);
}

function endSessions(req, res, userId) {
  clearSessionCookie(res);
  // Existing sockets close because their session is revoked, even before the next heartbeat.
  req.app.locals.publish?.(new Set([userId]), { type: 'session-ended' });
  res.json({ ok: true });
}

function atomic(db, run) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = run();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

function validName(name) {
  return typeof name === 'string' && [...name.trim()].length <= 40 && !/[\p{Cc}\p{Cf}]/u.test(name);
}

function routes(app) {
  app.get('/account', requireUser, (req, res) => res.sendFile(path.join(__dirname, 'account.html')));
  app.get('/recover', (req, res) => {
    res.set('Cache-Control', 'no-store').sendFile(path.join(__dirname, 'recover.html'));
  });

  app.get('/api/account/profile', requireUser, (req, res) => {
    const db = req.app.locals.db;
    res.set('Cache-Control', 'no-store').json({
      ...profile(db, req.user),
      recovery_enabled: !!db.prepare('SELECT 1 FROM account_recovery WHERE user_id = ?').get(req.user.id),
    });
  });
  app.patch('/api/account/profile', requireUser, (req, res) => {
    const { display_name: name, avatar_color: color } = req.body || {};
    if (!validName(name) || !colors.has(color)) {
      return res.status(400).json({ error: 'Use a display name of up to 40 characters and choose an available color.' });
    }
    const db = req.app.locals.db;
    const body = req.body || {};
    const existing = readContact(db, req.user.id);
    const supplied = Object.fromEntries(['first_name', 'last_name', 'phone'].filter(key => Object.hasOwn(body, key)).map(key => [key, body[key]]));
    const result = contactDetails({ ...existing, ...supplied });
    if (result.error) return res.status(400).json({ error: result.error });
    atomic(db, () => {
      db.prepare(`
        INSERT INTO account_profiles (user_id, display_name, avatar_color) VALUES (?, ?, ?)
        ON CONFLICT(user_id) DO UPDATE SET display_name = excluded.display_name, avatar_color = excluded.avatar_color
      `).run(req.user.id, name.trim(), color);
      if (Object.keys(supplied).length) saveContact(db, req.user.id, result.details);
    });
    res.set('Cache-Control', 'no-store').json(profile(db, req.user));
  });

  app.post('/api/account/password', requireUser, async (req, res) => {
    const { current_password: current, new_password: next } = req.body || {};
    const db = req.app.locals.db;
    if (!permit(req, res, [['confirm-password:' + req.user.id, 5]])) return;
    const user = verified(db, req);
    const error = validate(user.email, next);
    if (error) return res.status(400).json({ error });
    if (!passwordInput(current) || !(await bcrypt.compare(current, user.password_hash))) {
      return res.status(401).json({ error: 'Incorrect current password.' });
    }
    if (current === next) return res.status(400).json({ error: 'Choose a different password.' });
    const hash = await bcrypt.hash(next, 12);
    const changed = atomic(db, () => {
      if (!stillSignedIn(db, req)) return false;
      if (!db.prepare('UPDATE users SET password_hash = ? WHERE id = ? AND password_hash = ?').run(hash, user.id, user.password_hash).changes) return false;
      invalidate(db, user.id);
      return true;
    });
    if (!changed) return res.status(401).json({ error: 'Your session has changed. Sign in again.' });
    endSessions(req, res, user.id);
  });

  // Generate or replace a single recovery code only with an authenticated session and current password.
  app.post('/api/account/recovery', requireUser, async (req, res) => {
    const { current_password: password } = req.body || {};
    const db = req.app.locals.db;
    if (!permit(req, res, [['confirm-password:' + req.user.id, 5]])) return;
    const user = verified(db, req);
    if (!passwordInput(password) || !(await bcrypt.compare(password, user.password_hash))) {
      return res.status(401).json({ error: 'Incorrect current password.' });
    }
    const code = randomBytes(24).toString('base64url');
    const created = atomic(db, () => {
      if (!stillSignedIn(db, req) || verified(db, req).password_hash !== user.password_hash) return false;
      db.prepare(`
        INSERT INTO account_recovery (user_id, code_hash) VALUES (?, ?)
        ON CONFLICT(user_id) DO UPDATE SET code_hash = excluded.code_hash
      `).run(user.id, digest(code));
      return true;
    });
    if (!created) return res.status(401).json({ error: 'Your session has changed. Sign in again.' });
    res.json({ code });
  });

  app.post('/api/account/recovery/reset', async (req, res) => {
    res.set('Cache-Control', 'no-store');
    const { email, code, new_password: next } = req.body || {};
    const address = typeof email === 'string' ? email.trim().toLowerCase() : '';
    // Limit both network origin and account. req.ip uses the real peer by default.
    if (!permit(req, res, [['recovery-ip:' + req.ip, 20], ['recovery-account:' + address, 5]])) return;
    const error = validate(address, next);
    if (error) return res.status(400).json({ error });
    const db = req.app.locals.db;
    const user = db.prepare(`
      SELECT u.id, u.password_hash, r.code_hash
      FROM users u LEFT JOIN account_recovery r ON u.id = r.user_id WHERE u.email = ?
    `).get(address);
    const input = typeof code === 'string' && /^[A-Za-z0-9_-]{32}$/.test(code.trim()) ? code.trim() : '';
    const codeHash = digest(input);
    const matches = timingSafeEqual(Buffer.from(codeHash), Buffer.from(user?.code_hash || digest('not-a-recovery-code')));
    if (!input || !user?.code_hash || !matches) return res.status(401).json({ error: 'Incorrect email or recovery code.' });
    const hash = await bcrypt.hash(next, 12);
    const changed = atomic(db, () => {
      // Consume the code conditionally. Concurrent resets or a regenerated code cannot succeed.
      if (!db.prepare(`
        UPDATE users SET password_hash = ? WHERE id = ? AND password_hash = ?
        AND EXISTS (SELECT 1 FROM account_recovery WHERE user_id = ? AND code_hash = ?)
      `).run(hash, user.id, user.password_hash, user.id, codeHash).changes) return false;
      invalidate(db, user.id);
      return true;
    });
    if (!changed) return res.status(401).json({ error: 'Incorrect email or recovery code.' });
    endSessions(req, res, user.id);
  });
}

module.exports = { routes };
