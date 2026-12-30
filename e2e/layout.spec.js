const { test, expect } = require('@playwright/test');
const { openPanel, chooseOption, openAccountMenu } = require('./helpers');

async function setUp(page, name, lists = ['To do', 'Doing']) {
  const data = { email: name + '@example.org', password: 'sample test password' };
  await page.request.post('/api/register', { data });
  await page.request.post('/api/login', { data });
  const board = await (await page.request.post('/api/boards', { data: { title: 'Website launch' } })).json();
  for (const title of lists) await page.request.post('/api/boards/' + board.id + '/lists', { data: { title } });
  return board;
}

test('the board stays clear: one heading row, a sidebar and a panel beside the lists', async ({ page }) => {
  const errors = [];
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  page.on('pageerror', error => errors.push(error.message));
  await page.setViewportSize({ width: 1366, height: 768 });
  const board = await setUp(page, 'layout-desktop');
  await page.goto('/dashboard?board=' + board.id);
  await expect(page.locator('article')).toHaveCount(2);
  const lists = await page.locator('#grid').boundingBox();
  expect(lists.y).toBeLessThan(170);
  const actions = page.locator('.board-actions button:visible');
  await expect(actions).toHaveCount(4);
  const rows = await actions.evaluateAll(buttons => new Set(buttons.map(button => Math.round(button.getBoundingClientRect().top))).size);
  expect(rows).toBe(1);

  await page.locator('#assistant').click();
  await expect(page.locator('#ai')).toBeVisible();
  const panel = await page.locator('#panel').boundingBox();
  const grid = await page.locator('#grid').boundingBox();
  expect(grid.x + grid.width).toBeLessThanOrEqual(panel.x);
  // Tabs work with the arrow keys, and Escape returns to the button.
  await page.locator('#open-ai').press('ArrowRight');
  await expect(page.locator('#open-chat')).toBeFocused();
  await expect(page.locator('#chat')).toBeVisible();
  await expect(page.locator('#ai')).toBeHidden();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('#activity-list')).toContainText('Created list');
  await page.keyboard.press('Escape');
  await expect(page.locator('#panel')).toBeHidden();
  await expect(page.locator('#assistant')).toBeFocused();
  // No console errors also means nothing broke the content security policy.
  expect(errors).toEqual([]);
});

test('phones get a bottom bar, a full-screen panel and no sideways scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  const board = await setUp(page, 'layout-phone');
  await page.goto('/dashboard?board=' + board.id);
  await expect(page.locator('article')).toHaveCount(2);
  const bar = await page.locator('#sidebar').boundingBox();
  expect(Math.round(bar.y + bar.height)).toBe(740);
  expect((await page.locator('#grid').boundingBox()).y).toBeLessThan(200);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
  await page.getByRole('button', { name: 'Calendar', exact: true }).click();
  await expect(page.locator('.task-calendar')).toBeVisible();
  await openPanel(page, 'activity');
  expect((await page.locator('#panel').boundingBox()).width).toBe(360);
});

test('views have their own address, and the board menu renames and deletes the board', async ({ page }) => {
  const board = await setUp(page, 'layout-views');
  await page.goto('/dashboard?board=' + board.id);
  await page.getByRole('link', { name: 'My tasks', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'My tasks', level: 1 })).toBeVisible();
  await page.getByRole('button', { name: 'Calendar', exact: true }).click();
  await expect(page).toHaveURL(/view=calendar$/);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Calendar', level: 1 })).toBeVisible();
  await page.goto('/dashboard?board=' + board.id);
  await chooseOption(page, 'Board options', 'Rename board');
  await page.getByLabel('Board name').fill('Shop launch');
  await page.locator('#save').click();
  await expect(page.getByRole('heading', { name: 'Shop launch', level: 1 })).toBeVisible();
  await expect(page.locator('article h2')).toHaveText(['To do', 'Doing']);
  await chooseOption(page, 'Board options', 'Delete board');
  await expect(page.locator('#warning')).toContainText('Permanently delete “Shop launch” and all its lists and cards?');
  await page.locator('#save').click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.locator('article')).toHaveCount(0);
});

test('speech fills in a new card title', async ({ page }) => {
  await page.addInitScript(() => {
    window.SpeechRecognition = class {
      start() { window.voice = this; }
      abort() {}
    };
  });
  const board = await setUp(page, 'layout-dictate');
  await page.goto('/dashboard?board=' + board.id);
  await page.getByText('+ Add card').first().click();
  await page.locator('#dictate').click();
  await expect(page.locator('#dictate-status')).toContainText('Listening');
  await page.evaluate(() => window.voice.onresult({ results: [Object.assign([{ transcript: 'call the printer' }], { isFinal: true })] }));
  await expect(page.getByLabel('Card title')).toHaveValue('Call the printer');
  await page.locator('#save').click();
  await expect(page.locator('.stack')).toHaveText([/Call the printer/, '']);
});
