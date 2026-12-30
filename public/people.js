// How board members are named on screen and in @mentions.
const people = (() => {
  const all = () => [...membersById.values()];
  const same = (a, b) => a.toLowerCase() === b.toLowerCase();
  const unique = member => all().filter(other => same(other.name, member.name)).length === 1;

  // Two members with one name are told apart by email.
  function name(member) {
    if (!member) return 'Member';
    return member.name === member.email || unique(member) ? member.name : member.name + ' (' + member.email + ')';
  }

  const byEmail = email => all().find(member => same(member.email, email));
  const nameFor = email => byEmail(email) ? name(byEmail(email)) : email;

  function mention(member) {
    const plain = unique(member) && !/[[\]\r\n]/.test(member.name);
    return '@[' + (plain ? member.name : member.email) + '] ';
  }

  // Writes text safely, showing @[…] and @email mentions as names.
  const pattern = /(^|[\s(,;:])@(?:\[([^\]\r\n]{1,254})\]|([^\s()[\]<>;,!?]{1,254}))/g;
  function write(element, text) {
    let end = 0;
    for (const match of text.matchAll(pattern)) {
      const who = match[2] || match[3].replace(/[.:]+$/, '');
      const isEmail = /^[^\s@]+@[^\s@]+$/.test(who);
      const known = isEmail || (match[2] && all().some(member => same(member.name, who)));
      if (!known) continue;
      const start = match.index + match[1].length;
      const mention = document.createElement('span');
      mention.className = 'chat-mention';
      mention.textContent = '@' + (isEmail ? nameFor(who) : who);
      if (isEmail) mention.title = who;
      element.append(text.slice(end, start), mention);
      end = start + 1 + (match[2] ? who.length + 2 : who.length);
    }
    element.append(text.slice(end));
  }

  return { name, nameFor, mention, write };
})();
