const { test, expect } = require('@playwright/test');

test('owner invites a viewer and editor, with decline, re-invite and removal', async ({ browser, baseURL }) => {
  async function account(name) {
    const page = await browser.newPage({ baseURL });
    const data = { email: name + '@example.org', password: 'sample test password' };
    await page.request.post('/api/register', { data });
    await page.request.post('/api/login', { data });
    return page;
  }
  const owner = await account('owner');
  const viewer = await account('viewer');
  const editor = await account('editor');
  const board = await (await owner.request.post('/api/boards', { data: { title: 'Team work' } })).json();
  const path = '/dashboard?board=' + board.id;
  await owner.goto(path);
  await owner.getByText('Share', { exact: true }).click();
  async function invite(role) {
    await owner.getByLabel('Registered email').fill(role + '@example.org');
    await owner.getByLabel('Board role').selectOption(role);
    await owner.locator('#invite').click();
    await expect(owner.locator('#members')).toContainText(role + '@example.org');
  }
  await invite('viewer');
  await viewer.goto('/dashboard');
  await viewer.getByText('Decline').click();
  await expect(viewer.locator('#inbox')).toBeHidden();
  await expect(viewer.locator('article')).toHaveCount(0);
  await owner.locator('#close-share').click();
  await owner.locator('#share').click();
  await invite('viewer');
  await invite('editor');
  for (const page of [editor, viewer]) {
    await page.goto('/dashboard');
    await page.getByText('Accept').click();
    await page.getByRole('link', { name: 'Team work' }).click();
    await expect(page.locator('#role')).toHaveText(page === editor ? 'editor' : 'viewer');
    await expect(page.locator('#share')).toBeHidden();
  }
  await editor.locator('#create').click();
  await editor.getByLabel('List name').fill('Ideas');
  await editor.locator('#save').click();
  await editor.getByText('+ Add card').click();
  await editor.getByLabel('Card title').fill('Design');
  await editor.locator('#description').fill('Shared plan');
  await editor.locator('#save').click();
  await expect(editor.locator('.description-preview')).toBeVisible();
  await viewer.reload();
  await viewer.getByText('Shared plan').click();
  await expect(viewer.locator('#description')).toBeDisabled();
  await expect(viewer.locator('#save')).toBeHidden();
  await expect(viewer.locator('#create')).toBeHidden();
  await owner.locator('#close-share').click();
  await owner.locator('#share').click();
  owner.once('dialog', dialog => dialog.accept());
  await owner.locator('.member-line').filter({ hasText: 'viewer@example.org' }).getByText('Remove').click();
  await expect(owner.locator('#share-status')).toHaveText('Member removed.');
  await viewer.reload();
  await expect(viewer.locator('#notice')).toHaveText('Board unavailable.');
  for (const page of [owner, editor, viewer]) await page.close();
});
