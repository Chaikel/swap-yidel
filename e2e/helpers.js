// Shared steps for controls that live in the side panel and menus.
async function openPanel(page, tab) {
  if (await page.locator('#panel').isHidden()) await page.locator('#assistant').click();
  await page.locator('#open-' + tab).click();
}

async function chooseOption(page, menu, option) {
  await page.getByRole('button', { name: menu, exact: true }).click();
  await page.getByRole('button', { name: option, exact: true }).click();
}

const openAccountMenu = page => page.locator('#account-button').click();

// Answers one of the app's own confirmation windows.
const confirm = page => page.locator('#confirm-yes').click();

module.exports = { confirm, openPanel, chooseOption, openAccountMenu };
