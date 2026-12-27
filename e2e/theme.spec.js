const { test, expect } = require('@playwright/test');

test('theme follows system, persists on account and workspace, and syncs across tabs', async ({ page, context }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/');
  const theme = page.getByRole('switch', { name: 'Dark theme' });
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await theme.check();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.reload();
  await expect(theme).toBeChecked();
  await page.goto('/login');
  await expect(theme).toBeChecked();
  const data = { email: 'theme@example.org', password: 'sample test password' };
  await page.request.post('/api/register', { data });
  await page.request.post('/api/login', { data });
  await page.goto('/dashboard');
  await expect(theme).toBeChecked();
  await page.setViewportSize({ width: 360, height: 740 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
  const another = await context.newPage();
  await another.goto('/dashboard');
  await expect(another.getByRole('switch', { name: 'Dark theme' })).toBeChecked();
  await theme.uncheck();
  await expect(another.locator('html')).toHaveAttribute('data-theme', 'light');
  await page.reload();
  await expect(theme).not.toBeChecked();
  await another.close();
});
