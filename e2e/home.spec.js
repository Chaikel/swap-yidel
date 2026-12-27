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
