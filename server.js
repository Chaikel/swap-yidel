const { register } = require('./register');
const openDatabase = require('./database');
const parsePort = require('./port');
const express = require('express');
const path = require('node:path');

const app = express();
app.post('/api/register', express.json({ limit: '4kb' }), register);
app.use((err, req, res, next) => {
  const status = err.status === 400 || err.status === 413 ? err.status : 500;
  res.status(status).json({ error: status === 500 ? 'Registration failed.' : 'Invalid request.' });
});
app.use(express.static(path.join(__dirname, 'public')));

if (require.main === module) {
  const port = parsePort(process.env.PORT);
  const db = openDatabase(process.env.TACK_DB);
  app.locals.db = db;
  const server = app.listen(port, '127.0.0.1', () => {
    console.log(`Tack is running at http://127.0.0.1:${port}`);
  });
  server.on('close', () => db.close());
}

module.exports = app;
