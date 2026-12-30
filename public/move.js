// "Move to…" does the same as dragging, for touch screens and the keyboard.
const moveDialog = (() => {
  const box = find('#move-card');
  const listSelect = find('#move-list');
  const position = find('#move-position');
  const status = find('#move-status');
  const save = find('#move-save');
  let card;

  function showPositions() {
    const listId = Number(listSelect.value);
    const others = boardCards.filter(item => item.list_id === listId && item.id !== card.id);
    // Each value is the card that will sit below the moved one. Empty means the end.
    position.replaceChildren(...others.map((item, index) =>
      new Option(index ? 'After “' + others[index - 1].title + '”' : 'Top', item.id)));
    position.add(new Option(others.length ? 'Bottom' : 'Only card in the list', ''));
    position.value = listId === card.list_id ? nextCard(card.id) ?? '' : '';
  }

  function open(item) {
    card = item;
    status.textContent = '';
    find('#move-title').textContent = 'Move “' + card.title + '”';
    listSelect.replaceChildren(...boardLists.map(list => new Option(list.title, list.id)));
    listSelect.value = card.list_id;
    showPositions();
    box.showModal();
  }

  listSelect.onchange = showPositions;
  find('#move-cancel').onclick = () => box.close();
  box.querySelector('form').onsubmit = async event => {
    event.preventDefault();
    save.disabled = true;
    try {
      await relocate(card.id, card.list_id, Number(listSelect.value), Number(position.value) || null);
      box.close();
      grid.querySelector('[data-card="' + card.id + '"] button')?.focus();
    } catch (error) {
      status.textContent = error.message;
    } finally {
      save.disabled = false;
    }
  };
  return { open, close: () => box.close() };
})();
