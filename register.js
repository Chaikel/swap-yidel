const bcrypt = require('bcryptjs');
const { permit } = require('./attempts');
const { contactDetails, saveContact } = require('./contact-details');

function validate(email, password) {
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return 'Enter a valid email address.';
  }
  if (typeof password !== 'string' || [...password].length < 12) {
    return 'Use at least 12 characters for your password.';
  }
  if (bcrypt.truncates(password)) {
    return 'Use a shorter password. The limit is 72 bytes.';
  }
}

async function register(req, res) {
  const { email, password } = req.body || {};
  const address = typeof email === 'string' ? email.trim().toLowerCase() : '';
  const error = validate(address, password);
  if (error) return res.status(400).json({ error });

  // Older API clients can still create an email/password account. The new
  // registration form always sends all personal details and a confirmation.
  const body = req.body || {};
  const enhanced = ['first_name', 'last_name', 'phone', 'confirm_password'].some(key => Object.hasOwn(body, key));
  let details;
  if (enhanced) {
    const result = contactDetails(body, { required: true });
    if (result.error) return res.status(400).json({ error: result.error });
    if (body.confirm_password !== password) return res.status(400).json({ error: 'The passwords do not match.' });
    details = result.details;
  }
  if (!permit(req, res, [['sign-up-ip:' + req.ip, req.app.locals.signUpLimit ?? 20]])) return;
  const hash = await bcrypt.hash(password, 12);
  const db = req.app.locals.db;
  db.exec('BEGIN IMMEDIATE');
  try {
    const user = db.prepare(
      'INSERT INTO users (email, password_hash) VALUES (?, ?) ON CONFLICT(email) DO NOTHING RETURNING id'
    ).get(address, hash);
    if (!user) {
      db.exec('ROLLBACK');
      return res.status(409).json({ error: 'That email is already registered.' });
    }
    if (details) {
      saveContact(db, user.id, details);
      const displayName = [...(details.first_name + ' ' + details.last_name)].slice(0, 40).join('').trim();
      db.prepare('INSERT INTO account_profiles (user_id, display_name) VALUES (?, ?)').run(user.id, displayName);
    }
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
  res.status(201).json({ email: address });
}

module.exports = { register, validate };
