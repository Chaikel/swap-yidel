const find = selector => document.querySelector(selector);
const grid = find('#grid');
const create = find('#create');
const dialog = find('dialog');
const input = find('dialog input');
const save = find('#save');
const notice = find('#notice');
const selected = new URLSearchParams(location.search).get('board');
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

function edit(action, board) {
  operation = action;
  target = board;
  const deleting = action === 'Delete';
  find('#action').textContent = action + ' board';
  input.value = board?.title || '';
  input.disabled = deleting;
  input.parentElement.hidden = deleting;
  find('#warning').textContent = deleting
    ? 'Permanently delete “' + board.title + '” and all its lists and cards?' : '';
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
    if (operation === 'Create') await api('boards', 'POST', input.value);
    if (operation === 'Rename') await api('boards/' + target.id, 'PATCH', input.value);
    if (operation === 'Delete') await api('boards/' + target.id, 'DELETE');
    dialog.close();
    await load();
  } catch (error) {
    find('[role=alert]').textContent = error.message;
  } finally {
    save.disabled = find('#cancel').disabled = false;
  }
};

function tile(board) {
  const card = find('#tile').content.cloneNode(true);
  const link = card.querySelector('a');
  link.href = '/dashboard?board=' + board.id;
  link.textContent = board.title;
  card.querySelector('.rename').onclick = () => edit('Rename', board);
  card.querySelector('.delete').onclick = () => edit('Delete', board);
  grid.append(card);
}

async function load() {
  grid.replaceChildren();
  create.hidden = selected !== null;
  find('#back').hidden = !create.hidden;
  notice.textContent = 'Loading…';
  try {
    find('#identity').textContent = (await api('me')).email;
    if (selected !== null) {
      if (!/^[1-9]\d*$/.test(selected)) throw new Error('Board unavailable.');
      const board = await api('boards/' + selected);
      find('h1').textContent = board.title;
      notice.textContent = 'No lists yet.';
    } else {
      const boards = await api('boards');
      boards.forEach(tile);
      notice.textContent = boards.length ? '' : 'Create your first board to get started.';
      create.disabled = false;
    }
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
