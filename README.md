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

## SQLite

Node 24 provides SQLite directly. Starting the server creates tack.sqlite
beside server.js. Git ignores this file and its journals. Keep local data
outside public/. Tests use memory or a temporary file.

Each board belongs to one user. Deleting a board also deletes its lists,
cards, card labels and checklist items. Order lists, cards and checklist
items by position, then id to break ties. Store due dates as YYYY-MM-DD
or NULL. Run `npm run test:integration` to check persistence and constraints.
