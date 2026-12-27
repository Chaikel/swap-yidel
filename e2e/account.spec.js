const { test, expect } = require('@playwright/test');

test('profile, recovery code and password reset work through the actual pages', async ({ page }) => {
  const email = 'account-profile@example.org';
  const password = 'test old password';
  const newPassword = 'test new password';
  await page.request.post('/api/register', { data: { email, password } });
  await page.request.post('/api/login', { data: { email, password } });
  await page.goto('/dashboard');
  // A slow profile fetch must not overwrite edits made before loading.
  await page.route('**/api/account/profile', async route => {
    if (route.request().method() === 'GET' && route.request().headers().referer?.endsWith('/account')) {
      await new Promise(resolve => setTimeout(resolve, 500));
    }
    await route.continue();
  });
  await page.getByRole('link', { name: 'Account settings' }).click();
  await page.getByLabel('Display name').fill('Alice Example');
  await page.getByLabel('Avatar color').selectOption('violet');
  await page.getByRole('button', { name: 'Save profile' }).click();
  await expect(page.locator('#profile-status')).toHaveText('Profile saved.');
  await expect(page.locator('#avatar-preview')).toHaveText('AE');
  await page.getByLabel('Confirm your current password').fill(password);
  await page.getByRole('button', { name: 'Generate recovery code' }).click();
  await expect(page.locator('#recovery-code')).toHaveText(/^[A-Za-z0-9_-]{32}$/);
  const code = await page.locator('#recovery-code').textContent();
  await page.getByRole('button', { name: "I've saved the code" }).click();
  await expect(page.locator('#recovery-code')).toBeEmpty();
  await page.getByRole('link', { name: 'Back to boards' }).click();
  await expect(page.locator('#identity')).toHaveText('Alice Example');
  await expect(page.locator('#profile-avatar')).toHaveAttribute('data-avatar-color', 'violet');
  await page.getByRole('button', { name: 'Log out' }).click();
  await page.getByRole('link', { name: 'Forgot password?' }).click();
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Recovery code').fill(code);
  await page.getByLabel('New password', { exact: true }).fill(newPassword);
  await page.getByLabel('Confirm new password').fill(newPassword);
  await page.getByRole('button', { name: 'Reset password' }).click();
  await expect(page).toHaveURL(/login\?password=reset$/);
  await expect(page.getByRole('status')).toContainText('Password updated');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(newPassword);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.locator('#identity')).toHaveText('Alice Example');
  await page.getByRole('link', { name: 'Account settings' }).click();
  await expect(page.locator('#recovery-state')).toHaveText('No recovery code is active.');
  await page.getByLabel('Current password', { exact: true }).fill(newPassword);
  await page.getByLabel('New password', { exact: true }).fill(password);
  await page.getByLabel('Confirm new password').fill(password);
  await page.getByRole('button', { name: 'Update password' }).click();
  await expect(page).toHaveURL(/login\?password=changed$/);
});
