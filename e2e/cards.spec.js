const { test, expect } = require('@playwright/test');
const { chooseOption, openPanel, confirm } = require('./helpers');

async function signUp(browser, baseURL, email, name) {
  const page = await browser.newPage({ baseURL });
  const data = { email, password: 'sample test password' };
  await page.request.post('/api/register', { data });
  await page.request.post('/api/login', { data });
  if (name) await page.request.patch('/api/account/profile', { data: { display_name: name, avatar_color: 'blue' } });
  return page;
}

async function makeBoard(page, cards = ['One', 'Two', 'Three']) {
  const post = async (path, data) => (await page.request.post(path, { data })).json();
  const board = await post('/api/boards', { title: 'Plans' });
  const api = '/api/boards/' + board.id;
  const list = await post(api + '/lists', { title: 'To do' });
  await post(api + '/lists', { title: 'Done' });
  for (const title of cards) await post(api + '/lists/' + list.id + '/cards', { title });
  return { board, api, path: '/dashboard?board=' + board.id };
}

const titles = (page, column) => page.locator('article').nth(column).locator('.stack button:first-child');

test('archiving and moving cards can be undone, back to the same place', async ({ browser, baseURL }) => {
  const page = await signUp(browser, baseURL, 'undo@example.org');
  const { path } = await makeBoard(page);
  await page.goto(path);
  await page.getByRole('button', { name: 'Archive card One', exact: true }).click();
  await expect(titles(page, 0)).toHaveText(['Two', 'Three']);
  await expect(titles(page, 0).first()).toBeFocused();
  await expect(page.locator('#toast')).toContainText('Archived “One”.');
  await page.locator('#toast-undo').click();
  await expect(titles(page, 0)).toHaveText(['One', 'Two', 'Three']);

  await titles(page, 0).nth(1).press('Alt+ArrowRight');
  await expect(titles(page, 1)).toHaveText(['Two']);
  await expect(page.locator('#toast')).toContainText('Moved “Two” to Done.');
  await page.locator('#toast-undo').click();
  await expect(titles(page, 0)).toHaveText(['One', 'Two', 'Three']);
  await page.reload();
  await expect(titles(page, 0)).toHaveText(['One', 'Two', 'Three']);
  await page.close();
});

test('the card window keeps details and comments side by side and protects unsaved work', async ({ browser, baseURL }) => {
  const page = await signUp(browser, baseURL, 'window@example.org');
  const { path } = await makeBoard(page, ['Report']);
  await page.setViewportSize({ width: 1280, height: 760 });
  await page.goto(path);
  await titles(page, 0).click();
  const main = await page.locator('.editor-main').boundingBox();
  const side = await page.locator('.editor-side').boundingBox();
  expect(side.x).toBeGreaterThanOrEqual(main.x + main.width - 1);
  await expect(page.locator('#save')).toBeInViewport({ ratio: 1 });

  await page.locator('#description').fill('Not saved yet');
  await page.getByLabel('Add a comment').fill('Almost forgot this');
  await page.locator('#save').click();
  await expect(page.locator('dialog [role=alert]')).toContainText('Post or clear your comment first');
  await chooseOption(page, 'Card options', 'Archive card');
  await expect(page.locator('#confirm')).toContainText('Discard your changes?');
  await page.locator('#confirm-no').click();
  await expect(page.locator('#description')).toHaveValue('Not saved yet');
  await page.locator('#post-comment').click();
  await expect(page.locator('#thread p')).toHaveText('Almost forgot this');
  await page.locator('#save').click();
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  await expect(page.locator('.description-preview')).toHaveText('Not saved yet');

  await page.locator('.description-preview').click();
  await chooseOption(page, 'Card options', 'Delete card');
  await expect(page.locator('#warning')).toContainText('Permanently delete “Report”');
  await expect(page.locator('.editor-side')).toBeHidden();
  await page.locator('#save').click();
  await expect(titles(page, 0)).toHaveCount(0);
  await page.close();
});

test('people see names in cards, comments, chat, activity and alerts', async ({ browser, baseURL }) => {
  const owner = await signUp(browser, baseURL, 'names-owner@example.org', 'Rivka Stern');
  const editor = await signUp(browser, baseURL, 'names-editor@example.org', 'Noam');
  const { path, api } = await makeBoard(owner, ['Flyer']);
  const invite = await (await owner.request.post(api + '/members', { data: { email: 'names-editor@example.org', role: 'editor' } })).json();
  await editor.request.post('/api/boards/invitations/' + invite.id, { data: { decision: 'accept' } });
  await owner.goto(path);
  await editor.goto(path);
  await expect(owner.locator('#live-state')).toHaveText('Live');

  await owner.getByText('Flyer', { exact: true }).click();
  await owner.getByRole('checkbox', { name: /Noam/ }).check();
  await owner.locator('#save').click();
  await expect(owner.locator('.assigned')).toHaveText('Assigned to Noam');

  await editor.getByRole('button', { name: /^Flyer/ }).click();
  await expect(editor.locator('#mention-member option')).toHaveText(['Mention someone…', 'Rivka Stern']);
  await editor.locator('#mention-member').selectOption({ label: 'Rivka Stern' });
  await expect(editor.locator('#message')).toHaveValue('@[Rivka Stern] ');
  await editor.locator('#post-comment').click();
  await expect(editor.locator('#thread p')).toContainText('@Rivka Stern');
  await expect(editor.locator('#thread strong')).toHaveText('Noam');
  await editor.locator('#cancel').click();
  await owner.locator('#bell').click();
  await expect(owner.locator('#alert-list')).toContainText('Noam mentioned you on “Flyer”');
  await owner.keyboard.press('Escape');

  await openPanel(owner, 'chat');
  await openPanel(editor, 'chat');
  await editor.locator('#chat-message').pressSequentially('Hi @riv');
  await expect(owner.locator('#chat-typing')).toHaveText('Noam is typing…');
  await expect(editor.locator('#chat-picker li')).toHaveText(['Rivka Stern']);
  await editor.keyboard.press('Enter');
  await editor.keyboard.press('Enter');
  await expect(owner.locator('.chat-author strong')).toHaveText('Noam');
  await expect(owner.locator('.mentions-me .chat-mention')).toHaveText('@Rivka Stern');
  await openPanel(owner, 'activity');
  await expect(owner.locator('#activity-list')).toContainText('Noam');
  await expect(owner.locator('#panel')).not.toContainText('@example.org');

  // The Share window still says exactly who has access.
  await owner.locator('#share').click();
  await expect(owner.locator('#members')).toContainText('names-editor@example.org');
  await owner.locator('#members').getByText('Remove', { exact: true }).click();
  await owner.locator('#confirm-no').click();
  await expect(owner.locator('#members')).toContainText('names-editor@example.org');
  await owner.locator('#members').getByText('Remove', { exact: true }).click();
  await confirm(owner);
  await expect(owner.locator('#share-status')).toHaveText('Member removed.');
  await owner.close();
  await editor.close();
});
