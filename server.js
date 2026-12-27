const express = require('express');
const path = require('node:path');

const app = express();
app.use(express.static(path.join(__dirname, 'public')));

if (require.main === module) {
  const port = process.env.PORT || 3000;
  app.listen(port, '127.0.0.1', () => {
    console.log(`Tack is running at http://127.0.0.1:${port}`);
  });
}

module.exports = app;
