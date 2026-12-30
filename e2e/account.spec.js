const { test, expect } = require('@playwright/test');
const { openAccountMenu } = require('./helpers');

async function togglePassword(page,id) {
  const input = page.locator('#'+id);
  const toggle = page.locator('button[aria-controls="'+id+'"]');
  await expect(input).toHaveAttribute('type','password');
  const value = await input.inputValue();
  await toggle.click();
  await expect(input).toHaveAttribute('type','text');
  await expect(input).toHaveValue(value);
  await toggle.click();
  await expect(input).toHaveAttribute('type','password');
}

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
  await openAccountMenu(page);
  await page.getByRole('link', { name: 'Account settings' }).click();
  await page.getByLabel('Display name').fill('Alice Example');
  await page.getByLabel('Avatar color').selectOption('violet');
  await page.getByRole('button', { name: 'Save profile' }).click();
  await expect(page.locator('#profile-status')).toHaveText('Profile saved.');
  await expect(page.locator('#avatar-preview')).toHaveText('AE');
  await page.getByLabel('Confirm your current password', { exact: true }).fill(password);
  await togglePassword(page, 'recovery-password');
  await page.getByRole('button', { name: 'Generate recovery code' }).click();
  await expect(page.locator('#recovery-code')).toHaveText(/^[A-Za-z0-9_-]{32}$/);
  const code = await page.locator('#recovery-code').textContent();
  await page.getByRole('button', { name: "I've saved the code" }).click();
  await expect(page.locator('#recovery-code')).toBeEmpty();
  await page.getByRole('link', { name: 'Back to boards' }).click();
  await expect(page.locator('#identity')).toHaveText('Alice Example');
  await expect(page.locator('#workspace-greeting')).toHaveText('Hello, Alice!');
  await expect(page.locator('#profile-avatar')).toHaveAttribute('data-avatar-color', 'violet');
  await openAccountMenu(page);
  await page.getByRole('button', { name: 'Log out' }).click();
  await page.getByRole('link', { name: 'Forgot password?' }).click();
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Recovery code', { exact: true }).fill(code);
  await page.getByLabel('New password', { exact: true }).fill(newPassword);
  await page.getByLabel('Confirm new password', { exact: true }).fill(newPassword);
  for (const id of ['reset-code','reset-password','reset-confirm']) await togglePassword(page,id);
  await page.getByRole('button', { name: 'Reset password' }).click();
  await expect(page).toHaveURL(/login\?password=reset$/);
  await expect(page.getByRole('status')).toContainText('Password updated');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(newPassword);
  await togglePassword(page,'password');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.locator('#identity')).toHaveText('Alice Example');
  await expect(page.locator('#workspace-greeting')).toHaveText('Hello, Alice!');
  await openAccountMenu(page);
  await page.getByRole('link', { name: 'Account settings' }).click();
  await expect(page.locator('#recovery-state')).toHaveText('No recovery code is active.');
  await page.getByLabel('Current password', { exact: true }).fill(newPassword);
  await page.getByLabel('New password', { exact: true }).fill(password);
  await page.getByLabel('Confirm new password', { exact: true }).fill(password);
  for (const id of ['current-password','new-password','confirm-password']) await togglePassword(page,id);
  await page.getByRole('button', { name: 'Update password' }).click();
  await expect(page).toHaveURL(/login\?password=changed$/);
});

test('enhanced registration validates confirmation, saves contact details and hides them at sign-in',async({page})=>{
  await page.setViewportSize({width:360,height:800});
  await page.goto('/');
  const email='new-profile@example.org', password='test strong password';
  await page.getByLabel('First name',{exact:true}).fill('Taylor');
  await page.getByLabel('Last name',{exact:true}).fill('Reed');
  await page.getByLabel('Email',{exact:true}).fill(email);
  await page.locator('#phone').fill('+1 555 010 1234');
  await page.locator('#password').fill(password);
  await page.locator('#register-confirm').fill('test wrong password');
  for (const id of ['password','register-confirm']) await togglePassword(page,id);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(360);
  await page.getByRole('button',{name:'Create account'}).click();
  await expect(page.getByRole('status')).toContainText('do not match');
  await page.locator('#register-confirm').fill(password);
  await page.getByRole('button',{name:'Create account'}).click();
  await expect(page.getByRole('status')).toContainText('Account created');
  await expect(page.locator('#password')).toHaveAttribute('type','password');
  await page.getByRole('link',{name:'Sign in'}).click();
  for (const id of ['first-name','last-name','phone','register-confirm']) await expect(page.locator('#'+id)).toBeHidden();
  await page.getByLabel('Email',{exact:true}).fill(email);
  await page.locator('#password').fill(password);
  await page.getByRole('button',{name:'Sign in',exact:true}).click();
  await expect(page).toHaveURL(/dashboard$/);
  await expect(page.locator('#workspace-greeting')).toHaveText('Hello, Taylor!');
  await openAccountMenu(page);
  await page.getByRole('link',{name:'Account settings'}).click();
  await expect(page.locator('#profile-first-name')).toHaveValue('Taylor');
  await expect(page.locator('#profile-last-name')).toHaveValue('Reed');
  await expect(page.locator('#profile-phone')).toHaveValue('+1 555 010 1234');
  await expect(page.locator('#display-name')).toHaveValue('Taylor Reed');
  await page.locator('#profile-phone').fill('');
  await page.getByRole('button',{name:'Save profile'}).click();
  await expect(page.locator('#profile-status')).toHaveText('Profile saved.');
  await page.reload();
  await expect(page.locator('#profile-phone')).toBeEnabled();
  await expect(page.locator('#profile-phone')).toHaveValue('');
});
