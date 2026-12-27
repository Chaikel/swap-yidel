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

function edit(action, item) {
  operation = action;
  target = item;
  const deleting = action === 'Delete';
  find('#action').textContent = action + ' ' + kind;
  find('#field-name').textContent = insideBoard ? 'List name' : 'Board name';
  input.value = item?.title || '';
  input.disabled = deleting;
  input.parentElement.hidden = deleting;
  find('#warning').textContent = deleting
    ? 'Permanently delete “' + item.title + '” and all its ' + (insideBoard ? 'cards?' : 'lists and cards?') : '';
  find('[role=alert]').textContent = '';
  save.textContent = action;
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
    if (operation === 'Create') await api(collection, 'POST', input.value);
    if (operation === 'Rename') await api(collection + '/' + target.id, 'PATCH', input.value);
    if (operation === 'Delete') await api(collection + '/' + target.id, 'DELETE');
    dialog.close();
    await load();
  } catch (error) {
    find('[role=alert]').textContent = error.message;
  } finally {
    save.disabled = find('#cancel').disabled = false;
  }
};

function tile(item) {
  const card = find('#tile').content.cloneNode(true);
  const link = card.querySelector('a');
  if (insideBoard) {
    card.querySelector('small').remove();
    link.replaceWith(item.title);
  } else {
    link.href = '/dashboard?board=' + item.id;
    link.textContent = item.title;
  }
  card.querySelector('.rename').onclick = () => edit('Rename', item);
  card.querySelector('.delete').onclick = () => edit('Delete', item);
  grid.append(card);
}

async function load() {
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
    items.forEach(tile);
    notice.textContent = items.length ? '' : 'Create your first ' + kind + ' to get started.';
    create.disabled = false;
    if (insideBoard && operation === 'Create') grid.scrollLeft = grid.scrollWidth;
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
