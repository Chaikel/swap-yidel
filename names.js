// SQL for the name teammates see: the display name, or the email without one.
// A display name with "@" is ignored, so nobody can pose as another account's email.
const shownName = (user = 'u') => `COALESCE((
  SELECT display_name FROM account_profiles
  WHERE user_id = ${user}.id AND display_name <> '' AND instr(display_name, '@') = 0
), ${user}.email)`;

module.exports = { shownName };
