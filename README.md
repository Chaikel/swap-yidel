# Tack

Tack is a personal Kanban board built with HTML, CSS, JavaScript, Express and SQLite.

## Run locally

Use Node.js 24. From the project folder, run:

```sh
npm ci
npm start
```

Open [Tack](http://127.0.0.1:3000) to register with your first and last name, email, optional phone number, and matching passwords, or [sign in](http://127.0.0.1:3000/login) with email and password. The eye icon shows or hides each password field. Existing accounts can add or edit their private contact details in Account settings; phone numbers are not shared with board members or used for authentication.
Press Ctrl+C in the terminal to stop the server. Set PORT to use a different port.

## Try the Level 1 features

1. Create two private boards. Open one and add lists such as To do, Doing and Done.
2. Add a card, then click its title to edit it. Add a description, due date, colored labels and checklist items. Choose Save.
3. Drag a card to the insertion line within a list or into another list. With keyboard focus on a card title, use Alt (Option on Mac) and the arrow keys. Up and down reorder cards. Left and right move them to the end of the adjacent list.
4. Refresh to check the saved order and checklist progress. A due date uses your local calendar. Due soon means the next three days.
5. Rename a list or board. Try canceling a deletion first. Confirming deletion also removes its contents.
6. Log out, create a second account and verify that its dashboard starts empty.

## Finding your way around

- The **sidebar** opens Boards, My tasks, All cards, Calendar and Archive. Inside a
  board, Calendar and Archive show that board only. On a phone it is a bottom bar.
- **Search**, or Ctrl+K, finds boards and cards across everything you can open.
- A new board can start blank or from a **template**: To-do list, Project, Weekly planner or Event.
- On a phone, open a card and choose **… → Move to…** instead of dragging.
- **Assistant** opens a side panel with Ask AI, Chat and Activity.
- After archiving or moving a card, **Undo** puts it back in the same place.
- The **…** buttons hold less common actions, such as renaming, duplicating and deleting.
- Your **avatar** opens account settings, the theme switch and Log out.
- The connection status appears in the top bar only while Tack is reconnecting.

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
Ten wrong passwords for one account from the same network pause sign-in there for up to 15 minutes.
A network can also make at most 100 failed sign-ins and 20 sign-ups in 15 minutes.
Every response carries a content security policy and other protective browser headers.

This lab runs on localhost. Before a public deployment, configure HTTPS, set `NODE_ENV=production`
for secure cookies, and review duplicate email responses. Behind a proxy, also configure Express's
`trust proxy` setting, or all visitors will share one sign-in limit.

## AI assistant

Select **Assistant**, then **Ask AI**, and type something like "plan a
birthday party". The assistant creates the board, lists and cards and links to them.

To turn it on, copy `.env.example` to `.env`, add your key from the
[Claude Console](https://platform.claude.com/) as `ANTHROPIC_API_KEY` and restart
Tack. Git ignores `.env`. Only the server reads the key. Without one, the panel
says AI is not set up and everything else works.

- It uses the Vercel AI SDK and five tools in `ai-tools.js`: list boards, read a
  board, and create a board, list or card. It cannot edit, delete or share.
- Tools act as the signed-in user and check the session and board role on every
  call. The model has no database access.
- Each message can create up to 1 board, 10 lists and 60 cards. Each person can
  send 10 messages every 10 minutes.
- The conversation stays in the browser tab until you close it, start a new chat
  or log out. Messages and the boards it reads are sent to Anthropic.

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
Tack server. The default
localhost address only works on the computer running Tack.

## Assign cards

Owners and editors can open a card, check one or more people under Assigned to,
then save. Uncheck a person to remove their assignment. The owner and accepted
members are eligible, including viewers. Assignments do not grant edit access.
Board members see each other's display names, or the email when no name is set. Emails
stay visible in the Share window and when pointing at a name.
Removing a member clears their assignments only on that board.

## Card comments

Open a saved card to see its comments beside the details. Owners and editors can post up to
2,000 characters and delete their own comments. Viewers can read the thread.
Each comment shows the author's name and the time in your local zone.

**Post comment** saves it immediately, separately from unsaved card edits.
Canceling card edits does not undo a posted comment. Open threads show new replies automatically. Moving a card retains the thread. Deleting the card removes it.

## Live updates

The browser connects to /live using the existing session. WebSockets signal
changes and the browser requests updated data through the authenticated API.
Open the same board in two signed-in windows. Move a card or post a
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

## Board activity, attachments and mentions

Select **Assistant**, then **Activity**, on a shared board for its latest 100 events (up to 200
summaries retained per board). The feed includes board, list, card, membership,
comment and file changes from the time this feature is introduced. The board
owner and current members can view it. It is a collaboration feed, not an
immutable compliance audit log. No comment bodies or file contents are logged.

Open an existing card to upload or download an attachment. Each file can be up
to 5 MB, with limits of 10 files/20 MB per card, 100 MB per board, and 200 MB
across a board owner's boards. Files are stored in the existing SQLite database;
viewers can download, editors can upload and remove their own files, and owners
can remove files on their boards. Downloads are forced attachments rather than
embedded previews; don't open attachments from untrusted people. Removing a card
or board permanently deletes its files. Include the SQLite database in backups.

In comments, choose a member in the mention selector or type `@email@domain`
(`@[email@domain]` and `@[Display Name]` also work; a name shared by two members does not). Only current board members are eligible.
Mentioned members receive their normal comment notification labeled **mentioned
you**, with its direct link and one unread count rather than duplicate alerts.

## Board chat

Every board has a chat. Select **Assistant**, then **Chat**; the board
stays usable beside it. Owners and editors can post up to 2,000 characters and
delete their own messages. Viewers can read. Enter sends and Shift+Enter starts a
new line. If a message fails to send, Retry never posts it twice.

- **Typing** shows which owner or editor is writing. It is relayed over the live
  connection, never stored, and expires after five seconds.
- **Mentions:** type `@` and choose a member, or type `@email@domain`. Mentioned
  members get a bell alert that links to the message. Other messages do not ring
  the bell.
- **Unread counts** appear on the Assistant button and on each board in My boards.
  Messages count as read when the chat is open, the tab is visible and you have
  scrolled to the latest message. Your own messages never count, and new members
  start with the existing history marked as read.

Each person can send 20 messages every 10 seconds. Deleting a board deletes its
chat, and duplicating a board starts with an empty one.

## Account settings and recovery

Select your avatar, then **Account settings**, to change your display name or avatar
color. Your sign-in email remains unchanged. A password change requires the
current password, signs out all devices and invalidates any previous recovery
code.

Recovery is opt-in: while signed in, generate a private recovery code under
Account settings by confirming your current password. Save the code securely; the
app displays it only once and stores only its SHA-256 hash. Use **Forgot password?**
on the sign-in page, enter the account email and previously saved code, and
choose a new password. Reset consumes the code, signs out all devices and
requires signing in again. Create a replacement recovery code afterward.
Without a previously generated code, Tack cannot recover a forgotten password.
No recovery emails, external services, or account costs are required.

## Appearance

Tack follows your device’s light or dark appearance initially. Use the moon/sun switch in the avatar menu or on the sign-in page to choose a theme; your preference stays on that browser and synchronizes across tabs.

## Voice control

Open a board in Chrome, select **Assistant**, then the microphone in **Ask AI**, and say
"add milk to To Do". The card is
added to the end of that list straight away; **Undo** permanently deletes it. Each
click listens for one command in US English, and selecting the button again cancels.
Say the list's name as it appears on the board. If it isn't recognized, or two lists
share the name, nothing is added. Anything else you say goes into the message box for the
assistant to answer, if AI is on. **Say the title** in the Create card window fills in the title.

Chrome asks for microphone access the first time and may send the audio to Google
to transcribe it. Tack receives only the resulting card. Voice is available to owners
and editors, and is hidden in browsers without speech recognition.

## Recurring cards

Open a card and set **Repeat** to every day, every week on a weekday, or every month
on a date. Months without that date use their last day. When the day starts, the
same card comes back to the end of its **Return to list**, from the archive or any
other list. Its checklist is unticked and its due date, if it has one, becomes that
day. Comments, files, labels and assignees stay.

- Archiving does not stop a repeat. Set Repeat to Never or delete the card.
- The day follows the time zone of the person who last chose the schedule.
- Tack checks at startup and every minute. If it was off, a card returns once at the
  next start, however many days it missed.
- If the return list is deleted, the card returns in whichever list it is in.
- Duplicating a card or board does not copy the repeat.

## Task workspace

- Use **My tasks** to see active cards assigned to your account across boards.
- Use **All cards** to search authorized boards, lists, card titles and descriptions. Filter by priority, assignee, label or due date; board filters temporarily disable drag/reorder to keep hidden cards in position.
- View deadlines in a monthly **Calendar**. Drag a card to another visible day to change its due date, or focus it and use Alt (Option on Mac) with the arrow keys: left and right move it a day, up and down a week. Viewers cannot move cards. On touch screens, open the card to change its date.
- Set a card's priority from No priority, Low, Medium, High or Urgent.
- **Archive card**, in a card's … menu or with its × button, hides it from the active board, counts, My tasks, search and calendar. Restore from **Archive** to the original list, at its end. Archived cards keep their details, attachments, assignments, existing comments and notifications. Restore them before editing, adding comments or changing files. Deleting a list or board still permanently deletes all of its cards, including archived cards.
- **Duplicate card** copies saved title, description, due date, priority, labels and checklist. **Duplicate board**, available to its owner, creates a private copy of its lists and active cards. Copies do not transfer comments, attachments, members, assignments or notifications.

All task details are saved in the same SQLite database, with no new dependencies. Existing cards remain unchanged on upgrade. Owners and editors can archive, restore and duplicate cards within their authorized boards; viewers can see permitted cards but cannot modify them.
