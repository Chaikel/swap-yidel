// These fields belong to the account holder only, never to a board roster.
const emptyDetails = { first_name: '', last_name: '', phone: '' };
function contactDetails(input, { required = false } = {}) {
  const details = {};
  for (const key of ['first_name', 'last_name']) {
    const value = input[key];
    if (typeof value !== 'string' || [...value.trim()].length > 60 ||
        /[\p{Cc}\p{Cf}]/u.test(value) || (required && !value.trim())) {
      return { error: 'Enter a first and last name of up to 60 characters each.' };
    }
    details[key] = value.trim();
  }
  const phone = input.phone ?? '';
  if (typeof phone !== 'string' || phone.length > 32 ||
      (phone.trim() && (!/^\+?[\d ().-]+$/.test(phone.trim()) || !/^\d{7,15}$/.test(phone.replace(/\D/g, ''))))) {
    return { error: 'Enter a valid phone number, including country code if needed, or leave it blank.' };
  }
  details.phone = phone.trim();
  return { details };
}
function readContact(db, userId) {
  return db.prepare('SELECT first_name, last_name, phone FROM account_contact_details WHERE user_id = ?').get(userId) || { ...emptyDetails };
}
function saveContact(db, userId, details) {
  db.prepare(`INSERT INTO account_contact_details (user_id, first_name, last_name, phone) VALUES (?, ?, ?, ?)
    ON CONFLICT(user_id) DO UPDATE SET first_name=excluded.first_name,last_name=excluded.last_name,phone=excluded.phone`)
    .run(userId, details.first_name, details.last_name, details.phone);
}
module.exports = { emptyDetails, contactDetails, readContact, saveContact };
