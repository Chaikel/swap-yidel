const { test, expect } = require('@playwright/test');

test('a visitor can open and refresh the Tack homepage', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveTitle('Tack');
  const heading = page.getByRole('heading', { name: 'Tack', level: 1 });
  await expect(heading).toBeVisible();
  await page.reload();
  await expect(heading).toBeVisible();
});
