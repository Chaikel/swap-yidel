// Starter boards. Each one is a set of lists, with a few first cards where they help.
const templates = {
  todo: [['To do'], ['Doing'], ['Done']],
  project: [['Ideas'], ['To do'], ['In progress'], ['Review'], ['Done']],
  week: [['Monday'], ['Tuesday'], ['Wednesday'], ['Thursday'], ['Friday'], ['Weekend']],
  event: [
    ['To plan', ['Set the date and budget', 'Make the guest list', 'Choose a place', 'Plan food and drinks']],
    ['Booked'], ['On the day'], ['Done'],
  ],
};

const isTemplate = name => typeof name === 'string' && Object.hasOwn(templates, name);

function fillBoard(db, boardId, name) {
  const addList = db.prepare('INSERT INTO lists (board_id, title, position) VALUES (?, ?, ?) RETURNING id');
  const addCard = db.prepare('INSERT INTO cards (list_id, title, position) VALUES (?, ?, ?)');
  templates[name].forEach(([title, cards = []], position) => {
    const list = addList.get(boardId, title, position);
    cards.forEach((card, index) => addCard.run(list.id, card, index));
  });
}

module.exports = { isTemplate, fillBoard };
