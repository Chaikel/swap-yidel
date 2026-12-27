const find = selector => document.querySelector(selector);
const grid = find('#grid');
const create = find('#create');
const dialog = find('dialog');
const input = find('dialog input');
const save = find('#save');
const notice = find('#notice');
const selected = new URLSearchParams(location.search).get('board');
const insideBoard = selected !== null;
const collection = insideBoard ? 'boards/' + selected + '/lists' : 'boards';
const kind = insideBoard ? 'list' : 'board';
let operation;
let target;
let cardList;

async function api(path, method = 'GET', title) {
  const response = await fetch('/api/' + path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: title === undefined ? undefined : JSON.stringify({ title }),
  });
  if (response.status === 401) {
    location.replace('/login');
    throw new Error('Please sign in again.');
  }
  if (response.status === 204) return;
  const data = await response.json();
  if (!response.ok) throw new Error(data.error);
  return data;
}

function edit(action, item, listId) {
  cardList = listId;
  const type = listId ? 'card' : kind;
  operation = action;
  target = item;
  const deleting = action === 'Delete';
  find('#action').textContent = action + ' ' + type;
  find('#field-name').textContent = listId ? 'Card title' : insideBoard ? 'List name' : 'Board name';
  input.value = item?.title || '';
  input.disabled = deleting;
  input.parentElement.hidden = deleting;
  const contents = listId ? '' : insideBoard ? ' and all its cards' : ' and all its lists and cards';
  find('#warning').textContent = deleting
    ? 'Permanently delete “' + item.title + '”' + contents + '?' : '';
  find('[role=alert]').textContent = '';
  save.textContent = action === 'Edit' ? 'Save' : action;
  dialog.showModal();
  if (!deleting) input.select();
}

create.onclick = () => edit('Create');
find('#cancel').onclick = () => dialog.close();
dialog.oncancel = event => { if (save.disabled) event.preventDefault(); };
find('dialog form').onsubmit = async event => {
  event.preventDefault();
  save.disabled = find('#cancel').disabled = true;
  try {
    const path = cardList ? collection + '/' + cardList + '/cards' : collection;
    if (operation === 'Create') await api(path, 'POST', input.value);
    if (operation === 'Rename' || operation === 'Edit') await api(path + '/' + target.id, 'PATCH', input.value);
    if (operation === 'Delete') await api(path + '/' + target.id, 'DELETE');
    dialog.close();
    await load();
  } catch (error) {
    find('[role=alert]').textContent = error.message;
  } finally {
    save.disabled = find('#cancel').disabled = false;
  }
};

function showCards(column, listId, cards) {
  const stack = document.createElement('div');
  stack.className = 'stack';
  for (const card of cards) {
    const row = document.createElement('div');
    const title = document.createElement('button');
    title.textContent = card.title;
    title.title = 'Edit card';
    title.onclick = () => edit('Edit', card, listId);
    const remove = document.createElement('button');
    remove.textContent = '×';
    remove.setAttribute('aria-label', 'Delete card ' + card.title);
    remove.title = 'Delete card';
    remove.onclick = () => edit('Delete', card, listId);
    row.append(title, remove);
    stack.append(row);
  }
  const add = document.createElement('button');
  add.textContent = '+ Add card';
  add.className = 'add-card';
  add.onclick = () => edit('Create', null, listId);
  column.append(stack, add);
}

function tile(item, cards) {
  const card = find('#tile').content.cloneNode(true);
  const link = card.querySelector('a');
  if (insideBoard) {
    card.querySelector('small').remove();
    link.replaceWith(item.title);
    showCards(card.querySelector("article"), item.id, cards);
  } else {
    link.href = '/dashboard?board=' + item.id;
    link.textContent = item.title;
  }
  card.querySelector('.rename').onclick = () => edit('Rename', item);
  card.querySelector('.delete').onclick = () => edit('Delete', item);
  grid.append(card);
}

async function load() {
  const scroll = grid.scrollLeft;
  grid.replaceChildren();
  create.disabled = true;
  create.textContent = insideBoard ? '+ Add list' : '+ New board';
  grid.classList.toggle('columns', insideBoard);
  find('#back').hidden = !insideBoard;
  notice.textContent = 'Loading…';
  try {
    find('#identity').textContent = (await api('me')).email;
    if (insideBoard) {
      if (!/^[1-9]\d*$/.test(selected)) throw new Error('Board unavailable.');
      const board = await api('boards/' + selected);
      find('h1').textContent = board.title;
    }
    const items = await api(collection);
    const cards = insideBoard ? await api('boards/' + selected + '/cards') : [];
    const groups = Map.groupBy(cards, card => card.list_id);
    items.forEach(item => tile(item, groups.get(item.id) || []));
    notice.textContent = items.length ? '' : 'Create your first ' + kind + ' to get started.';
    create.disabled = false;
    if (insideBoard) grid.scrollLeft = operation === 'Create' && !cardList ? grid.scrollWidth : scroll;
    operation = null;
  } catch (error) {
    notice.textContent = error.message;
  }
}

window.addEventListener('pageshow', load);
window.addEventListener('pagehide', () => {
  dialog.close();
  input.value = '';
  find('#warning').textContent = '';
  grid.replaceChildren();
  find('#identity').textContent = '';
  find('h1').textContent = 'My boards';
  create.disabled = true;
});
