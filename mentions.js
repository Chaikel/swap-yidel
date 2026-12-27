const { roster } = require('./assignments');

function mentionedMembers(text, members, actor) {
  // Bracket syntax is unambiguous; support ordinary @full-email too. Match
  // only known accepted board members, case-insensitively, with boundaries.
  const found = new Set();
  for (const match of text.matchAll(/(?:^|[\s(,;:])@(?:\[([^\]\r\n]{1,254})\]|([^\s()[\]<>;,!?]{1,254}))/g)) {
    const candidate = (match[1] || match[2].replace(/[.:]+$/, '')).toLowerCase();
    const member = members.find(person => person.email.toLowerCase() === candidate);
    if (member && member.id !== actor) found.add(member.id);
  }
  return [...found];
}

function saveMentions(db, commentId, boardId, body, actor) {
  const insert = db.prepare('INSERT INTO comment_mentions (comment_id, recipient) VALUES (?, ?)');
  for (const member of mentionedMembers(body, roster(db, boardId), actor)) insert.run(commentId, member);
}

module.exports = { mentionedMembers, saveMentions };
