# Tack
A Kanban board app built with JavaScript, Express and SQLite.

## Run locally

Use Node.js 24. From the project folder, run `npm ci` and then `npm start`.
Open http://127.0.0.1:3000 to see the starter page. Press Ctrl+C to stop the server.

## Tests

Run `npm test` for all three suites. The browser test needs Google Chrome
installed and port 4173 free. Playwright starts and stops its own server.

- `npm run test:unit` checks how the app reads PORT (default 3000, range 1–65535).
- `npm run test:integration` checks the homepage and verifies that Express
  does not serve server.js.
- `npm run test:e2e` opens and refreshes the homepage in headless Chrome.
