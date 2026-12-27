const bcrypt = require('bcryptjs');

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

  const hash = await bcrypt.hash(password, 12);
  const result = req.app.locals.db.prepare(
    'INSERT INTO users (email, password_hash) VALUES (?, ?) ON CONFLICT(email) DO NOTHING'
  ).run(address, hash);

  if (!result.changes) {
    return res.status(409).json({ error: 'That email is already registered.' });
  }
  res.status(201).json({ email: address });
}

module.exports = { register, validate };
