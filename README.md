# Tack

Tack is a personal Kanban board built with HTML, CSS, JavaScript, Express and SQLite.

## Run locally

Use Node.js 24. From the project folder, run:

```sh
npm ci
npm start
```

Open [Tack](http://127.0.0.1:3000) to register or [sign in](http://127.0.0.1:3000/login).
Press Ctrl+C in the terminal to stop the server. Set PORT to use a different port.

## Try the Level 1 features

1. Create two private boards. Open one and add lists such as To do, Doing and Done.
2. Add a card, then click its title to edit it. Add a description, due date, colored labels and checklist items. Choose Save.
3. Drag a card to the insertion line within a list or into another list. With keyboard focus on a card title, use Alt (Option on Mac) and the arrow keys. Up and down reorder cards. Left and right move them to the end of the adjacent list.
4. Refresh to check the saved order and checklist progress. A due date uses your local calendar. Due soon means the next three days.
5. Rename a list or board. Try canceling a deletion first. Confirming deletion also removes its contents.
6. Log out, create a second account and verify that its dashboard starts empty.

## Tests

Run `npm test` for all suites. Google Chrome must be installed and port 4173 free for browser tests. Playwright starts and stops its own server.

- `npm run test:unit` checks input rules and session key handling.
- `npm run test:integration` exercises SQLite and the HTTP API, including access across accounts.
- `npm run test:e2e` runs the user flows in Chrome, including time zones and a phone-sized viewport.

## Data and sessions

Node 24 provides SQLite. Starting the app creates tack.sqlite beside server.js.
Git ignores this file and its journals. Keep local data outside public/.
Tests use memory or temporary files.

Passwords are hashed with bcrypt. Sessions expire after seven days or when you log out.
This lab runs on localhost. Before a public deployment, configure HTTPS and secure cookies,
add rate limiting to account endpoints and review duplicate email responses.

## Sharing a board

Open a board you own and select Share. Enter the email of a registered Tack user
and choose Viewer or Editor. This creates an in-app invitation. No email is sent.
The recipient opens My boards to accept or decline. Pending
invitations grant no board access.

- Owners control sharing, board names and board deletion. Use Share to revoke a
  pending invitation or remove a member.
- Editors can manage lists and cards, including deleting them.
- Viewers can read the board and open card details.

For local testing, use separate browser profiles for two accounts on the same
Tack server. Look for Live in the header. The default
localhost address only works on the computer running Tack.

## Assign cards

Owners and editors can open a card, check one or more people under Assigned to,
then save. Uncheck a person to remove their assignment. The owner and accepted
members are eligible, including viewers. Assignments do not grant edit access.
Board members can see member emails.
Removing a member clears their assignments only on that board.

## Card comments

Open a saved card and select Comments. Owners and editors can post up to
2,000 characters and delete their own comments. Viewers can read the thread.
Each comment shows the author's account email and the time in your local zone.

Post saves the comment immediately. Back to card keeps unsaved card edits.
Canceling card edits does not undo a posted comment. Open threads show new replies automatically. Moving a card retains the thread. Deleting the card removes it.

## Live updates

The browser connects to /live using the existing session. WebSockets signal
changes and the browser requests updated data through the authenticated API.
Check the Live indicator in two signed-in windows. Move a card or post a
comment and watch the other window update. If the connection drops, Tack
reconnects and fetches current data.

An open card editor keeps its draft and defers board refresh until closed.
Concurrent edits to the same card are not merged. The last save wins.
This local setup runs one Node process and keeps connections in memory.

## Notifications

The bell shows the unread count and the 50 most recent alerts. Invitations,
new assignments and comments from other members of your boards arrive live.
Your own actions do not generate alerts for you. Opening the panel leaves alerts
unread. Follow a link to mark it read and open the invitation, card or comment
thread. You can also mark one or all as read. The count syncs between tabs
and stays in SQLite when you sign out.

Resolved invitations, removed assignments and deleted comments disappear
from the panel. Removing board access clears that board's notifications.
