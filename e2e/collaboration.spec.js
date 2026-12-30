const { test, expect } = require('@playwright/test');
const { chooseOption } = require('./helpers');
const { readFile } = require('node:fs/promises');

test('attachments, mentions and live board history work across editor and viewer accounts', async ({ browser, baseURL }) => {
  async function account(email, viewport) {
    const page = await browser.newPage({ baseURL, viewport });
    const data = { email, password: 'sample test password' };
    await page.request.post('/api/register', { data });
    await page.request.post('/api/login', { data });
    return page;
  }
  const owner = await account('collab-owner@example.org');
  const editor = await account('collab-editor@example.org', { width: 390, height: 844 });
  const viewer = await account('collab-viewer@example.org');
  const post = async (path, data) => (await owner.request.post(path, { data })).json();
  const board = await post('/api/boards', { title: 'Collaboration demo' });
  const api = '/api/boards/' + board.id;
  for (const [page, email, role] of [[editor, 'collab-editor@example.org', 'editor'], [viewer, 'collab-viewer@example.org', 'viewer']]) {
    const invitation = await post(api + '/members', { email, role });
    await page.request.post('/api/boards/invitations/' + invitation.id, { data: { decision: 'accept' } });
  }
  const list = await post(api + '/lists', { title: 'Design' });
  await post(api + '/lists/' + list.id + '/cards', { title: 'Prototype' });
  for (const page of [owner, editor, viewer]) {
    await page.goto('/dashboard?board=' + board.id);
    await expect(page.locator('#live-state')).toHaveText('Live');
    await expect(page.getByRole('button', {name:'Prototype', exact:true})).toBeVisible();
  }
  await chooseOption(viewer, 'Board options', 'Activity');
  await expect(viewer.locator('#activity-list')).toContainText('Created card · Prototype');
  await editor.getByRole('button', {name:'Prototype', exact:true}).click();
  await editor.locator('#description').fill('Unsaved editor draft');
  await editor.locator('#attachment-file').setInputFiles({ name: 'draft.txt', mimeType: 'text/plain', buffer: Buffer.from('test file bytes') });
  await editor.locator('#upload-attachment').click();
  await expect(editor.locator('#attachment-list').getByRole('link', {name:'draft.txt'})).toBeVisible();
  await expect(editor.locator('#description')).toHaveValue('Unsaved editor draft');
  await expect(viewer.locator('#activity-list')).toContainText('Attached a file · Prototype');
  await viewer.locator('#close-panel').click();
  await viewer.getByRole('button', {name:'Prototype', exact:true}).click();
  await expect(viewer.locator('#attachment-upload')).toBeHidden();
  await expect(viewer.locator('#attachment-list button')).toHaveCount(0);
  const downloadEvent = viewer.waitForEvent('download');
  await viewer.locator('#attachment-list').getByRole('link', {name:'draft.txt'}).click();
  const download = await downloadEvent;
  expect(await readFile(await download.path(), 'utf8')).toBe('test file bytes');
  await expect(viewer.locator('#attachment-list')).toBeVisible();
  await editor.locator('#open-comments').click();
  await editor.locator('#message').fill('Please review');
  await editor.locator('#mention-member').selectOption('collab-owner@example.org');
  await expect(editor.locator('#message')).toHaveValue('Please review @[collab-owner@example.org] ');
  await editor.locator('#post-comment').click();
  await expect(editor.locator('#thread')).toContainText('Please review @[collab-owner@example.org]');
  await expect(owner.locator('#unread')).toHaveText('1');
  await owner.locator('#bell').click();
  await expect(owner.locator('#alert-list')).toContainText('mentioned you on');
  await owner.getByRole('link', { name: /mentioned you on/ }).click();
  await expect(owner.locator('#discussion')).toBeVisible();
  await expect(owner.locator('#thread')).toContainText('Please review');
  await editor.locator('#close-comments').click();
  await expect(editor.locator('#description')).toHaveValue('Unsaved editor draft');
  await editor.locator('#cancel').click();
  await editor.reload();
  await editor.getByRole('button', {name:'Prototype', exact:true}).click();
  await expect(editor.locator('#attachment-list')).toContainText('draft.txt');
  editor.once('dialog', confirm => confirm.accept());
  await editor.getByRole('button', {name:'Remove attachment draft.txt'}).click();
  await expect(viewer.locator('#attachment-list')).not.toContainText('draft.txt');
  for (const page of [owner, editor, viewer]) await page.close();
});
