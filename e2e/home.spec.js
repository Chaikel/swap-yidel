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
