const { test, expect } = require('@playwright/test');
const { chooseOption } = require('./helpers');

async function signUp(browser, baseURL, email, options) {
  const page = await browser.newPage({ baseURL, ...options });
  const data = { email, password: 'sample test password' };
  await page.request.post('/api/register', { data });
  await page.request.post('/api/login', { data });
  return page;
}
const send = async (page, path, data) => (await page.request.post(path, { data })).json();
const titles = (page, column) => page.locator('article').nth(column).locator('.stack button:first-child');

test('a new account is guided from an empty screen to a board from a template', async ({ browser, baseURL }) => {
  const page = await signUp(browser, baseURL, 'starter@example.org');
  await page.goto('/dashboard?view=mine');
  await expect(page.getByRole('heading', { name: 'No cards assigned to you yet.' })).toBeVisible();
  await page.getByRole('button', { name: 'Go to your boards' }).click();
  await page.getByRole('button', { name: 'Create a board', exact: true }).click();
  await expect(page.getByRole('radio', { name: /Blank board/ })).toBeChecked();
  await page.getByLabel('Board name').fill('Party');
  await page.getByRole('radio', { name: /Event/ }).check();
  await page.locator('#save').click();
  await page.getByRole('link', { name: 'Party' }).click();
  await expect(page.locator('article h2')).toHaveText(['To plan', 'Booked', 'On the day', 'Done']);
  await expect(titles(page, 0)).toHaveCount(4);
  // Templates are for boards only.
  await page.getByText('+ Add list').click();
  await expect(page.locator('#templates')).toBeHidden();
  await page.locator('#cancel').click();

  const board = await send(page, '/api/boards', { title: 'Plain' });
  await page.goto('/dashboard?board=' + board.id);
  await page.getByRole('button', { name: 'Add To do, Doing and Done' }).click();
  await expect(page.locator('article h2')).toHaveText(['To do', 'Doing', 'Done']);
  await expect(page.locator('#empty')).toBeHidden();
  await page.close();
});

test('search opens with Ctrl+K, works by keyboard and never shows other people’s cards', async ({ browser, baseURL }) => {
  const page = await signUp(browser, baseURL, 'searcher@example.org');
  const other = await signUp(browser, baseURL, 'stranger@example.org');
  for (const [person, card] of [[page, 'Order printer ink'], [other, 'Secret printer plan']]) {
    const board = await send(person, '/api/boards', { title: 'Office' });
    const list = await send(person, '/api/boards/' + board.id + '/lists', { title: 'Buy' });
    await send(person, '/api/boards/' + board.id + '/lists/' + list.id + '/cards', { title: card });
    await send(person, '/api/boards/' + board.id + '/lists/' + list.id + '/cards', { title: 'Paper', description: 'For the printer' });
  }
  await page.goto('/dashboard');
  await expect(page.getByRole('link', { name: 'Office' })).toBeVisible();
  await page.keyboard.press('Control+k');
  await expect(page.getByRole('option')).toHaveText(['OfficeBoard']);
  await page.keyboard.type('PRINTER');
  await expect(page.getByRole('option')).toHaveText(['Order printer inkOffice · Buy', 'PaperOffice · Buy']);
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(page.locator('dialog.card-window')).toBeVisible();
  await expect(page.getByLabel('Card title')).toHaveValue('Paper');
  await page.keyboard.press('Control+k'); // Another window is open, so nothing happens.
  await expect(page.locator('#quick-search')).toBeHidden();
  await page.locator('#cancel').click();
  await page.locator('#open-search').click();
  await page.locator('#quick-input').fill('zzz');
  await expect(page.locator('#quick-status')).toHaveText('Nothing found.');
  await page.keyboard.press('Escape');
  await expect(page.locator('#quick-search')).toBeHidden();
  await expect(page.locator('#open-search')).toBeFocused();
  await page.close();
  await other.close();
});

test('cards move by touch with Move to…, and the move can be undone', async ({ browser, baseURL }) => {
  const page = await signUp(browser, baseURL, 'touch@example.org', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const board = await send(page, '/api/boards', { title: 'Errands' });
  const lists = [];
  for (const title of ['Now', 'Later']) lists.push(await send(page, '/api/boards/' + board.id + '/lists', { title }));
  for (const [list, title] of [[0, 'Milk'], [1, 'Bank'], [1, 'Post']]) {
    await send(page, '/api/boards/' + board.id + '/lists/' + lists[list].id + '/cards', { title });
  }
  await page.goto('/dashboard?board=' + board.id);
  await titles(page, 0).first().tap();
  await chooseOption(page, 'Card options', 'Move to…');
  await page.locator('#move-list').selectOption('Later');
  await page.locator('#move-position').selectOption({ label: 'After “Bank”' });
  await page.locator('#move-save').tap();
  await expect(titles(page, 1)).toHaveText(['Bank', 'Milk', 'Post']);
  await expect(titles(page, 1).nth(1)).toBeFocused();
  await expect(page.locator('#toast')).toContainText('Moved “Milk” to Later.');
  await page.locator('#toast-undo').tap();
  await expect(titles(page, 0)).toHaveText(['Milk']);
  await expect(titles(page, 1)).toHaveText(['Bank', 'Post']);
  await page.close();
});
