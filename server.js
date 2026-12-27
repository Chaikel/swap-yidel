const openDatabase = require('./database');
const parsePort = require('./port');
const express = require('express');
const path = require('node:path');

const app = express();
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
