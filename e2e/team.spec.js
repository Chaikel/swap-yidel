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

test('assign multiple members, move a card, unassign and revoke membership', async ({ browser, baseURL }) => {
  const owner = await browser.newPage({ baseURL });
  const editor = await browser.newPage({ baseURL });
  for (const page of [owner, editor]) {
    const email = page === owner ? 'lead@example.org' : 'writer@example.org';
    const data = { email, password: 'sample test password' };
    await page.request.post('/api/register', { data });
    await page.request.post('/api/login', { data });
  }
  const post = async (path, data) => (await owner.request.post(path, { data })).json();
  const board = await post('/api/boards', { title: 'Assignments' });
  const api = '/api/boards/' + board.id;
  const invitation = await post(api + '/members', { email: 'writer@example.org', role: 'editor' });
  await editor.request.post('/api/boards/invitations/' + invitation.id, { data: { decision: 'accept' } });
  await post(api + '/lists', { title: 'Plan' });
  await post(api + '/lists', { title: 'Do' });
  const path = '/dashboard?board=' + board.id;
  await owner.goto(path);
  await owner.getByText('+ Add card').first().click();
  await owner.getByLabel('Card title').fill('Draft');
  await owner.getByRole('checkbox', { name: /lead@example/ }).check();
  await owner.getByRole('checkbox', { name: /writer@example/ }).check();
  await owner.locator('#save').click();
  await expect(owner.locator('.assigned')).toHaveText('Assigned to lead@example.org, writer@example.org');
  await owner.locator('.assigned').dragTo(owner.getByText('+ Add card').last());
  await expect(owner.locator('article').last().locator('.assigned')).toBeVisible();
  await editor.goto(path);
  await editor.locator('.assigned').click();
  await editor.getByRole('checkbox', { name: /lead@example/ }).uncheck();
  await editor.locator('#save').click();
  await expect(editor.locator('.assigned')).toHaveText('Assigned to writer@example.org');
  await owner.reload();
  await expect(owner.locator('.assigned')).toHaveText('Assigned to writer@example.org');
  await owner.locator('#share').click();
  owner.once('dialog', dialog => dialog.accept());
  await owner.getByText('Remove', { exact: true }).click();
  await expect(owner.locator('#share-status')).toHaveText('Member removed.');
  await owner.locator('#close-share').click();
  await expect(owner.getByText('Draft', { exact: true })).toBeVisible();
  await expect(owner.locator('.assigned')).toHaveCount(0);
  await editor.close();
  await owner.close();
});
