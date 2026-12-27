const { test, expect } = require('@playwright/test');

test('a visitor can open and refresh the Tack homepage', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveTitle('Tack');
  const heading = page.getByRole('heading', { name: 'Tack', level: 1 });
  await expect(heading).toBeVisible();
  await page.reload();
  await expect(heading).toBeVisible();
});

test('registers once and reports a duplicate after reload', async ({ page }) => {
  await page.goto('/');
  async function submit() {
    await page.getByLabel('Email').fill('visitor@example.org');
    await page.getByLabel('Password').fill('only for testing');
    await page.getByRole('button', { name: 'Create account' }).click();
  }
  await submit();
  await expect(page.getByRole('status')).toContainText('Account created');
  await page.reload();
  await submit();
  await expect(page.getByRole('status')).toContainText('already registered');
});

test('sign in, revisit the dashboard and log out', async ({ page }) => {
  await page.goto('/dashboard');
  await expect(page).toHaveURL(/\/login$/);
  await page.getByText('Create an account').click();
  const email = 'member@example.org';
  async function submit(password) {
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Password').fill(password);
    await page.getByRole('button').click();
  }
  await submit('my test password');
  await expect(page.getByRole('status')).toContainText('Account created');
  await page.getByRole('link', { name: 'Sign in' }).click();
  await submit('wrong');
  await expect(page.getByRole('status')).toContainText('Incorrect');
  await submit('my test password');
  await expect(page.getByText(email)).toBeVisible();
  await page.reload();
  await expect(page.getByText(email)).toBeVisible();
  await page.getByText('Log out').click();
  await expect(page).toHaveURL(/\/login$/);
  await page.goto('/dashboard');
  await expect(page).toHaveURL(/\/login$/);
});

test('create, revisit, rename and delete private boards', async ({ page }) => {
  const account = { email: 'boards@example.org', password: 'sample test password' };
  await page.request.post('/api/register', { data: account });
  await page.request.post('/api/login', { data: account });
  await page.goto('/dashboard');
  const click = name => page.getByRole('button', { name, exact: true }).click();
  for (const name of ['Lab', 'Home']) {
    await click('+ New board');
    await page.getByLabel('Board name').fill(name);
    await click('Create');
    await expect(page.getByRole('link', { name })).toBeVisible();
  }
  await page.reload();
  await page.getByText('Lab', { exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Lab' })).toBeVisible();
  await page.getByText('← My boards').click();
  const lab = page.locator('article').filter({ hasText: 'Lab' });
  await lab.getByText('Rename').click();
  await page.getByLabel('Board name').fill('Lab 2');
  await page.locator('#save').click();
  await expect(page.getByText('Lab 2')).toBeVisible();
  await lab.getByText('Delete').click();
  await click('Cancel');
  await lab.getByText('Delete').click();
  await page.locator('#save').click();
  await expect(lab).toHaveCount(0);
  await expect(page.getByText('Home', { exact: true })).toBeVisible();
});

test('manage ordered lists and confirm deletion', async ({ page }) => {
  const data = { email: 'lists@example.org', password: 'sample test password' };
  await page.request.post('/api/register', { data });
  await page.request.post('/api/login', { data });
  const response = await page.request.post('/api/boards', { data: { title: 'School' } });
  const board = await response.json();
  await page.goto('/dashboard?board=' + board.id);
  const titles = page.locator('article h2');
  for (const name of ['To do', 'Doing', 'Done']) {
    await page.getByText('+ Add list').click();
    await page.getByLabel('List name').fill(name);
    await page.locator('#save').click();
    await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
  }
  await page.locator('article').nth(1).getByText('Rename').click();
  await page.getByLabel('List name').fill('In progress');
  await page.locator('#save').click();
  await expect(titles).toHaveText(['To do', 'In progress', 'Done']);
  await page.reload();
  await expect(titles).toHaveText(['To do', 'In progress', 'Done']);
  const remove = page.locator('article').first().getByText('Delete');
  await remove.click();
  await page.getByText('Cancel').click();
  await expect(titles).toHaveCount(3);
  await remove.click();
  await page.locator('#save').click();
  await expect(titles).toHaveText(['In progress', 'Done']);
});

test('create, edit and delete cards without disturbing neighboring cards', async ({ page }) => {
  const data = { email: 'cards@example.org', password: 'sample test password' };
  await page.request.post('/api/register', { data });
  await page.request.post('/api/login', { data });
  const post = async (path, title) => {
    const response = await page.request.post(path, { data: { title } });
    return response.json();
  };
  const board = await post('/api/boards', 'Projects');
  const path = '/api/boards/' + board.id + '/lists';
  await post(path, 'Today');
  await post(path, 'Later');
  await page.goto('/dashboard?board=' + board.id);
  const today = page.locator('article').first();
  const later = page.locator('article').last();
  const save = async title => {
    await page.getByLabel('Card title').fill(title);
    await page.locator('#save').click();
    await expect(today.getByText(title, { exact: true })).toBeVisible();
  };
  for (const name of ['Write draft', 'Review']) {
    await today.getByText('+ Add card').click();
    await save(name);
  }
  await today.getByText('Write draft').click();
  await save('Write report');
  await page.reload();
  await expect(today.locator('.stack button:first-child')).toHaveText(['Write report', 'Review']);
  await expect(later.locator('.stack')).toBeEmpty();
  const remove = today.getByRole('button', { name: 'Delete card Review' });
  await remove.click();
  await page.getByText('Cancel').click();
  await remove.click();
  await page.locator('#save').click();
  await expect(today.locator('.stack button:first-child')).toHaveText(['Write report']);
});

test('drag cards within a list and into an empty list, then reload', async ({ page }) => {
  const data = { email: 'moves@example.org', password: 'sample test password' };
  await page.request.post('/api/register', { data });
  await page.request.post('/api/login', { data });
  const post = async (path, title) => {
    const response = await page.request.post(path, { data: { title } });
    return response.json();
  };
  const board = await post('/api/boards', 'Moving');
  const path = '/api/boards/' + board.id + '/lists';
  const first = await post(path, 'Now');
  await post(path, 'Next');
  for (const name of ['Alpha', 'Beta', 'Gamma']) {
    await post(path + '/' + first.id + '/cards', name);
  }
  await page.goto('/dashboard?board=' + board.id);
  const left = page.locator('article').first();
  const right = page.locator('article').last();
  const titles = column => column.locator('.stack button:first-child');
  await left.getByText('Gamma').dragTo(left.getByText('Alpha'), { targetPosition: { x: 15, y: 5 } });
  await expect(titles(left)).toHaveText(['Gamma', 'Alpha', 'Beta']);
  await left.getByText('Alpha').dragTo(right.getByText('+ Add card'));
  await expect(titles(right)).toHaveText(['Alpha']);
  await page.reload();
  await expect(titles(left)).toHaveText(['Gamma', 'Beta']);
  await expect(titles(right)).toHaveText(['Alpha']);
  await right.getByText('Alpha').press('Alt+ArrowLeft');
  await expect(titles(left)).toHaveText(['Gamma', 'Beta', 'Alpha']);
  await left.getByText('Alpha').press('Alt+ArrowUp');
  await expect(titles(left)).toHaveText(['Gamma', 'Alpha', 'Beta']);
});

test('descriptions survive edits, moving lists and refresh, and can be cleared', async ({ page }) => {
  const data = { email: 'notes@example.org', password: 'sample test password' };
  await page.request.post('/api/register', { data });
  await page.request.post('/api/login', { data });
  const post = async (path, title) => {
    const response = await page.request.post(path, { data: { title } });
    return response.json();
  };
  const board = await post('/api/boards', 'Notes');
  const path = '/api/boards/' + board.id + '/lists';
  await post(path, 'First');
  await post(path, 'Second');
  await page.goto('/dashboard?board=' + board.id);
  await page.getByText('+ Add card').first().click();
  await page.getByLabel('Card title').fill('Read');
  const field = page.getByLabel(/Description/);
  const save = page.locator('#save');
  const preview = page.locator('.description-preview');
  await field.fill('Chapter 1');
  await save.click();
  await expect(preview).toHaveText('Chapter 1');
  await preview.click();
  const text = 'Chapter 2\n<b>Take notes</b>';
  await field.fill(text);
  await save.click();
  await expect(preview).toHaveText(text);
  const right = page.locator('article').last();
  await preview.dragTo(right.getByText('+ Add card'));
  await expect(right.locator('.description-preview')).toHaveText(text);
  await page.reload();
  await right.locator('.description-preview').click();
  await expect(field).toHaveValue(text);
  await field.fill('');
  await save.click();
  await expect(right.getByText('Read', { exact: true })).toBeVisible();
  await page.reload();
  await expect(right.getByText('Read', { exact: true })).toBeVisible();
  await expect(preview).toHaveCount(0);
});
