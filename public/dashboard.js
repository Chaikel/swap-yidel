const find = selector => document.querySelector(selector);
const grid = find('#grid');
const create = find('#create');
const dialog = find('dialog');
const input = find('dialog input');
const save = find('#save');
const description = find('#description');
const due = find('#due');
find('#clear-date').onclick = () => { due.value = ''; };
const notice = find('#notice');
const selected = new URLSearchParams(location.search).get('board');
const insideBoard = selected !== null;
const collection = insideBoard ? 'boards/' + selected + '/lists' : 'boards';
const kind = insideBoard ? 'list' : 'board';
let readOnly = false;
let membersById = new Map();
let boardLists = [];
let boardCards = [];
let me;

function showPeople(ids) {
  const list = find('#people');
  list.replaceChildren();
  for (const member of membersById.values()) {
    if (readOnly && !ids.includes(member.id)) continue;
    const label = document.createElement('label');
    const check = document.createElement('input');
    check.type = 'checkbox';
    check.value = member.id;
    check.checked = ids.includes(member.id);
    const role = document.createElement('small');
    role.textContent = member.role;
    label.title = member.email;
    label.append(check, people.name(member), role);
    list.append(label);
  }
  if (!list.children.length) list.textContent = 'Unassigned';
}
let operation;
let editingBoard = false;
let target;
let cardList;

async function api(path, method = 'GET', title) {
  const response = await fetch('/api/' + path, {
    method,
    headers: { 'Content-Type': 'application/json', 'X-Tack-Connection': connectionId },
    body: title === undefined ? undefined : JSON.stringify(typeof title === 'string' ? { title } : title),
  });
  if (response.status === 401) {
    location.replace('/login');
    throw new Error('Please sign in again.');
  }
  if (response.ok && method !== 'GET' && path.startsWith('boards/')) refreshAlerts();
  if (response.status === 204) return;
  const data = await response.json();
  if (!response.ok) throw new Error(data.error);
  return data;
}

let savedFields = '';
function cardFields() {
  return {
    title: input.value,
    assignees: [...find('#people').querySelectorAll(':checked')].map(box => Number(box.value)),
    description: description.value,
    priority: taskTools.priority(),
    repeat: taskTools.repeat(),
    due_date: due.value || null,
    checklist: [...items.children].map(row => ({
      title: row.querySelector('input[type=text]').value.trim(),
      completed: row.querySelector('input[type=checkbox]').checked,
    })),
    labels: [...labelRows.children].map(row => ({
      name: row.querySelector('input').value.trim(),
      color: row.querySelector('select').value,
    })),
  };
}
const hasUnsavedWork = () => JSON.stringify(cardFields()) !== savedFields || !!message.value.trim();

// Inside a board, wholeBoard edits the board itself instead of one of its lists.
function edit(action, item, listId, wholeBoard = !insideBoard) {
  cardList = listId;
  editingBoard = wholeBoard;
  const type = listId ? 'card' : wholeBoard ? 'board' : 'list';
  operation = action;
  target = item;
  const deleting = action === 'Delete';
  find('#action').textContent = action + ' ' + type;
  find('#field-name').textContent = listId ? 'Card title' : wholeBoard ? 'Board name' : 'List name';
  input.value = item?.title || '';
  find('#templates').hidden = !(wholeBoard && action === 'Create');
  find('#templates input').checked = true;
  find('#assignments').hidden = !listId || deleting;
  if (listId && !deleting) showPeople(item?.assignees || []);
  find('#date-field').hidden = !listId || deleting;
  due.value = item?.due_date || '';
  taskTools.editCard(action, item, listId, deleting);
  find('#labels').hidden = !listId || deleting;
  labelRows.replaceChildren();
  items.replaceChildren();
  find('#checklist').hidden = !listId || deleting;
  if (!deleting) item?.checklist?.forEach(addItemRow);
  updateCount();
  addLabel.disabled = false;
  if (!deleting) item?.labels?.forEach(addLabelRow);
  description.parentElement.hidden = !listId || deleting;
  description.value = item?.description || '';
  input.disabled = deleting;
  input.parentElement.hidden = deleting;
  const contents = listId ? '' : wholeBoard ? ' and all its lists and cards' : ' and all its cards';
  find('#warning').textContent = deleting
    ? 'Permanently delete “' + item.title + '”' + contents + '?' : '';
  find('[role=alert]').textContent = '';
  save.textContent = action === 'Edit' ? 'Save' : action;
  dialog.classList.toggle('confirm-delete', deleting);
  for (const control of dialog.querySelectorAll('.editor-body input, textarea, select, .editor-body button')) {
    if (readOnly) control.disabled = true;
  }
  if (readOnly) {
    find('#action').textContent = 'View card';
    find('#cancel').textContent = 'Close';
    save.hidden = true;
  }
  const saved = listId && action === 'Edit' ? item : null;
  dialog.classList.toggle('card-window', !!saved);
  find('.editor-side').hidden = !saved;
  dialog.showModal();
  voiceControl.showDictation(!!listId && action === 'Create');
  showAttachmentSection(saved);
  showComments(saved);
  for (const pane of dialog.querySelectorAll('.editor-body, .editor-main, .editor-side')) pane.scrollTop = 0;
  savedFields = listId && !deleting ? JSON.stringify(cardFields()) : '';
  if (!deleting && !readOnly) input.select();
}

create.hidden = insideBoard;
create.onclick = () => edit('Create');
bindMenu(find('#board-menu button'), find('#board-options'));
find('#show-activity').onclick = () => sidePanel.show('activity');
find('#rename-board').onclick = () => edit('Rename', { id: selected, title: find('h1').textContent }, null, true);
find('#delete-board').onclick = () => edit('Delete', { id: selected, title: find('h1').textContent }, null, true);
find('#cancel').onclick = () => dialog.close();
dialog.oncancel = event => { if (save.disabled) event.preventDefault(); };
find('dialog form').onsubmit = async event => {
  event.preventDefault();
  // Saving closes the window, so do not lose a comment that was never posted.
  if (cardList && operation === 'Edit' && message.value.trim()) {
    find('[role=alert]').textContent = 'Post or clear your comment first, then save.';
    return message.focus();
  }
  save.disabled = find('#cancel').disabled = true;
  try {
    const path = cardList ? collection + '/' + cardList + '/cards' : editingBoard ? 'boards' : collection;
    const fields = cardList ? cardFields() : { title: input.value };
    if (operation === 'Create' && editingBoard) fields.template = find('#templates :checked').value || undefined;
    if (operation === 'Create') await api(path, 'POST', fields);
    if (operation === 'Rename' || operation === 'Edit') await api(path + '/' + target.id, 'PATCH', fields);
    if (operation === 'Delete') await api(path + '/' + target.id, 'DELETE');
    if (operation === 'Delete' && editingBoard && insideBoard) return location.assign('/dashboard');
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
  if (!readOnly && !taskTools.isFiltered()) enableDrop(column, stack, listId);
  for (const card of cards) {
    const row = document.createElement('div');
    const title = document.createElement('button');
    title.textContent = card.title;
    const priority = taskTools.priorityBadge(card.priority);
    if (priority) title.append(priority);
    const repeat = taskTools.repeatBadge(card.repeat);
    if (repeat) title.append(repeat);
    if (card.description.trim()) {
      const preview = document.createElement('span');
      preview.className = 'description-preview';
      preview.textContent = card.description;
      title.append(preview);
    }
    if (card.due_date) {
      const badge = document.createElement('time');
      badge.dateTime = card.due_date;
      updateBadge(badge);
      title.append(badge);
    }
    if (card.labels.length) {
      const tags = document.createElement('span');
      tags.className = 'tags';
      for (const label of card.labels) {
        const tag = document.createElement('span');
        tag.textContent = label.name;
        tag.dataset.color = label.color;
        tags.append(tag);
      }
      title.append(tags);
    }
    if (card.checklist.length) {
      const done = card.checklist.filter(item => item.completed).length;
      const total = card.checklist.length;
      const summary = document.createElement('span');
      summary.className = 'completion';
      summary.textContent = done + ' of ' + total + ' done';
      const bar = document.createElement('progress');
      bar.max = total;
      bar.value = done;
      bar.setAttribute('aria-label', 'Checklist progress');
      summary.append(bar);
      title.append(summary);
    }
    if (card.assignees.length) {
      const names = document.createElement('span');
      names.className = 'assigned';
      names.textContent = 'Assigned to ' + card.assignees.map(id => people.name(membersById.get(id))).join(', ');
      title.append(names);
    }
    title.onclick = () => edit('Edit', card, listId);
    const remove = document.createElement('button');
    remove.textContent = '×';
    remove.setAttribute('aria-label', 'Archive card ' + card.title);
    remove.title = 'Archive card';
    remove.onclick = () => taskTools.archive(card).catch(error => { notice.textContent = error.message; });
    row.append(title, remove);
    if (readOnly) {
      remove.remove();
      title.title = 'View card';
    } else if (!taskTools.isFiltered()) {
      enableMove(row, card);
    }
    stack.append(row);
  }
  const add = document.createElement('button');
  add.textContent = '+ Add card';
  add.className = 'add-card';
  add.onclick = () => edit('Create', null, listId);
  column.append(stack);
  if (!readOnly) column.append(add);
}

const search = find('#search');
function filterBoards() {
  const query = search.value.trim().toLowerCase();
  let count = 0;
  for (const board of grid.children) {
    board.hidden = !board.querySelector('h2').textContent.toLowerCase().includes(query);
    if (!board.hidden) count++;
  }
  find('#board-count').textContent = count + (count === 1 ? ' board' : ' boards');
  notice.textContent = count || !query ? '' : 'No matching boards.';
}
search.oninput = filterBoards;

function tile(item, cards) {
  const card = find('#tile').content.cloneNode(true);
  const link = card.querySelector('a');
  if (insideBoard) {
    const count = card.querySelector('small');
    count.textContent = cards.length;
    count.title = cards.length === 1 ? '1 card' : cards.length + ' cards';
    link.replaceWith(item.title);
    const column = card.querySelector('article');
    const head = document.createElement('div');
    head.className = 'list-head';
    head.append(column.querySelector('h2'), count);
    column.prepend(head);
    showCards(column, item.id, cards);
  } else {
    card.querySelector('small').textContent = item.role === 'owner' ? 'Owner' : item.role;
    const tile = card.querySelector('article');
    tile.dataset.cover = item.id % 5;
    tile.dataset.board = item.id;
    const cover = document.createElement('div');
    cover.className = 'cover';
    cover.append(card.querySelector('small'));
    tile.prepend(cover);
    const totals = document.createElement('span');
    totals.className = 'totals';
    totals.textContent = item.list_count + (item.list_count === 1 ? ' list' : ' lists') +
      '  ·  ' + item.card_count + (item.card_count === 1 ? ' card' : ' cards');
    tile.querySelector('h2').after(totals);
    link.href = '/dashboard?board=' + item.id;
    link.textContent = item.title;
  }
  if (insideBoard ? !readOnly : item.role === 'owner') {
    card.querySelector(insideBoard ? '.list-head' : 'article').append(createMenu('Options for ' + item.title, [
      { text: 'Rename', run: () => edit('Rename', item) },
      { text: 'Delete', run: () => edit('Delete', item), danger: true },
    ]));
  }
  grid.append(card);
}

// A screen with nothing on it says what belongs there and how to begin.
function emptyScreen(title, text, label, action) {
  const box = document.createElement('div');
  box.className = 'empty-screen';
  const heading = document.createElement('h2');
  heading.textContent = title;
  const detail = document.createElement('p');
  detail.textContent = text;
  box.append(heading, detail);
  if (label) box.append(actionButton(label, action, notice));
  return box;
}

function firstSteps() {
  if (!insideBoard) {
    return emptyScreen('Create your first board', 'A board holds one plan: a project, your week, an event. Start blank or pick a template.',
      'Create a board', () => edit('Create'));
  }
  if (readOnly) return emptyScreen('No lists yet', 'Lists and cards will show up here when an editor adds them.');
  return emptyScreen('This board is empty', 'Lists are the steps your cards move through. Begin with these three, or add your own list.',
    'Add To do, Doing and Done', async () => {
      for (const title of ['To do', 'Doing', 'Done']) await api(collection, 'POST', { title });
      await load();
    });
}

function showTeam(members) {
  const team = find('#team');
  team.hidden = members.length < 2;
  team.setAttribute('aria-label', members.length + ' people on this board');
  team.title = members.map(people.name).join('\n');
  const initials = members.slice(0, 4).map(member => [...member.name][0].toUpperCase());
  if (members.length > 4) initials.push('+' + (members.length - 4));
  team.replaceChildren(...initials.map(text => {
    const person = document.createElement('span');
    person.textContent = text;
    return person;
  }));
}

let renderQueue = Promise.resolve();
function load() {
  renderQueue = renderQueue.then(renderBoard, renderBoard);
  return renderQueue;
}

async function renderBoard() {
  const scroll = grid.scrollLeft;
  create.textContent = insideBoard ? '+ Add list' : '+ New board';
  grid.classList.toggle('columns', insideBoard);
  if (!grid.children.length) notice.textContent = 'Loading…';
  try {
    const account = await api('me');
    me = account.id;
    await renderAccountIdentity(account.email);
    if (insideBoard) {
      if (!/^[1-9]\d*$/.test(selected)) throw new Error('Board unavailable.');
      const board = await api('boards/' + selected);
      find('h1').textContent = board.title;
      document.title = board.title + ' · Tack';
      const members = await api('boards/' + selected + '/roster');
      membersById = new Map(members.map(member => [member.id, member]));
      readOnly = board.role === 'viewer';
      find('#role').textContent = board.role;
      find('#role').hidden = board.role === 'owner';
      showTeam(members);
      find('#board-menu').hidden = false;
      find('#rename-board').hidden = find('#delete-board').hidden = board.role !== 'owner';
      find('#share').hidden = board.role !== 'owner';
      find('#open-activity').hidden = false;
      create.hidden = readOnly;
      voiceControl.show(!readOnly);
    } else {
      await loadInvitations();
    }
    const items = await api(collection);
    boardLists = insideBoard ? items : [];
    const cards = insideBoard ? await api('boards/' + selected + '/cards') : [];
    boardCards = cards;
    const groups = Map.groupBy(taskTools.filterBoard(cards), card => card.list_id);
    grid.replaceChildren();
    items.forEach(item => tile(item, groups.get(item.id) || []));
    if (insideBoard) grid.append(create);
    notice.textContent = '';
    find('#empty').replaceChildren(...(items.length ? [] : [firstSteps()]));
    if (!insideBoard) {
      if (operation === 'Create' || operation === 'Rename') search.value = '';
      find('#finder').hidden = !items.length;
      filterBoards();
    }
    create.disabled = false;
    if (insideBoard) grid.scrollLeft = operation === 'Create' && !cardList ? grid.scrollWidth : scroll;
    if (!dialog.open) operation = null;
    if (insideBoard) openLinkedCard(cards);
    taskTools.afterRender();
    boardChat.afterRender();
  } catch (error) {
    if (error.message === 'Board unavailable.') clearBoard();
    notice.textContent = error.message;
  }
}

window.addEventListener('pagehide', () => {
  boardChat.reset();
  dialog.close();
  membersById.clear();
  find('#people').replaceChildren();
  find('#confirm').close();
  moveDialog.close();
  find('#empty').replaceChildren();
  find('#sharing').close();
  sidePanel.close();
  find('#open-activity').hidden = true;
  find('#board-menu').hidden = true;
  showTeam([]);
  find('#requests').replaceChildren();
  find('#members').replaceChildren();
  find('#inbox').hidden = true;
  find('#share').hidden = true;
  input.value = '';
  description.value = '';
  due.value = '';
  labelRows.replaceChildren();
  items.replaceChildren();
  find('#warning').textContent = '';
  grid.replaceChildren();
  find('#identity').textContent = '';
  find('h1').textContent = 'My boards';
  create.disabled = true;
});

let dragging;
const marker = document.createElement('div');
marker.className = 'drop-marker';

function finishDrag() {
  marker.remove();
  dragging?.classList.remove('dragging');
  dragging = null;
}

// The card below this one, so Undo can put it back in the same place.
function nextCard(id) {
  const card = boardCards.find(item => item.id === Number(id));
  const list = boardCards.filter(item => item.list_id === card?.list_id);
  return list[list.indexOf(card) + 1]?.id ?? null;
}

function placeCard(id, source, destination, before) {
  return api(collection + '/' + source + '/cards/' + id + '/move', 'POST', { destination, before });
}

// Puts a card back. If the card below it has gone, it goes to the end of the list.
async function returnCard(id, source, destination, before) {
  const cards = await api('boards/' + selected + '/cards');
  const found = cards.some(card => card.id === before && card.list_id === destination);
  await placeCard(id, source, destination, found ? before : null);
  await load();
}

async function relocate(id, source, destination, before) {
  const next = nextCard(id);
  if (source === destination && before === next) return; // Already there.
  await placeCard(id, source, destination, before);
  await load();
  const title = boardCards.find(card => card.id === id)?.title;
  const list = boardLists.find(item => item.id === destination)?.title;
  toast.show('Moved “' + title + '”' + (source === destination ? '.' : ' to ' + list + '.'),
    () => returnCard(id, destination, source, next));
}

async function moveCard(row, stack, before) {
  const id = Number(row.dataset.card);
  grid.inert = true;
  try {
    await relocate(id, Number(row.parentElement.dataset.list), Number(stack.dataset.list), before ? Number(before.dataset.card) : null);
  } catch (error) {
    notice.textContent = error.message;
  } finally {
    grid.inert = false;
    grid.querySelector('[data-card="' + id + '"] button')?.focus();
  }
}

function enableDrop(column, stack, listId) {
  stack.dataset.list = listId;
  column.ondragover = event => {
    if (!dragging) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    const before = [...stack.querySelectorAll('[data-card]')].find(row => {
      const box = row.getBoundingClientRect();
      return row !== dragging && event.clientY < box.top + box.height / 2;
    });
    stack.insertBefore(marker, before || null);
  };
  column.ondrop = event => {
    if (!dragging || marker.parentElement !== stack) return;
    event.preventDefault();
    const row = dragging;
    const before = marker.nextElementSibling;
    finishDrag();
    moveCard(row, stack, before);
  };
}

function enableMove(row, card) {
  row.dataset.card = card.id;
  row.draggable = true;
  row.ondragstart = event => {
    dragging = row;
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', String(card.id));
    row.classList.add('dragging');
  };
  row.ondragend = finishDrag;
  const title = row.firstElementChild;
  title.title = 'Click to edit. Drag or use Alt + arrow keys to move.';
  title.setAttribute('aria-keyshortcuts', 'Alt+ArrowUp Alt+ArrowDown Alt+ArrowLeft Alt+ArrowRight');
  title.onkeydown = event => {
    if (!event.altKey || !event.key.startsWith('Arrow')) return;
    event.preventDefault();
    const stack = row.parentElement;
    if (event.key === 'ArrowUp' && row.previousElementSibling) {
      moveCard(row, stack, row.previousElementSibling);
    }
    if (event.key === 'ArrowDown' && row.nextElementSibling) {
      moveCard(row, stack, row.nextElementSibling.nextElementSibling);
    }
    const column = stack.parentElement;
    const adjacent = event.key === 'ArrowLeft' ? column.previousElementSibling
      : event.key === 'ArrowRight' ? column.nextElementSibling : null;
    if (adjacent?.matches('article')) moveCard(row, adjacent.querySelector('.stack'), null);
  };
}

// Compare calendar days without daylight saving or UTC shifting the selected date.
function updateBadge(badge) {
  const now = new Date();
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const date = new Date(badge.dateTime + 'T00:00:00Z');
  const days = (date.getTime() - today) / 86400000;
  const label = date.toLocaleDateString('en-US', {
    month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC',
  });
  const state = days < 0 ? 'Overdue' : days === 0 ? 'Due today' : days <= 3 ? 'Due soon' : 'Due';
  badge.dataset.state = state;
  badge.textContent = state + ' · ' + label;
}

function refreshDates() {
  grid.querySelectorAll('time').forEach(updateBadge);
}
setInterval(refreshDates, 60000);
document.addEventListener('visibilitychange', refreshDates);

const labelRows = find('#label-rows');
const addLabel = find('#add-label');
const colors = ['green', 'blue', 'red', 'yellow', 'purple', 'orange'];

function addLabelRow(label) {
  const row = document.createElement('div');
  const name = document.createElement('input');
  name.setAttribute('aria-label', 'Label name');
  name.placeholder = 'Label name';
  name.maxLength = 32;
  name.required = true;
  name.value = label?.name || '';

  const color = document.createElement('select');
  color.setAttribute('aria-label', 'Label color');
  for (const value of colors) color.add(new Option(value, value));
  color.value = label?.color || colors[labelRows.children.length % colors.length];
  color.onchange = () => { color.dataset.color = color.value; };
  color.onchange();

  const remove = document.createElement('button');
  remove.type = 'button';
  remove.textContent = '×';
  remove.setAttribute('aria-label', 'Remove label');
  remove.onclick = () => {
    row.remove();
    addLabel.disabled = false;
    addLabel.focus();
  };
  row.append(name, color, remove);
  labelRows.append(row);
  addLabel.disabled = labelRows.children.length >= 8;
  if (!label) name.focus();
}
addLabel.onclick = () => addLabelRow();

const items = find('#items');
const addItem = find('#add-item');

function updateCount() {
  const total = items.children.length;
  const done = items.querySelectorAll(':checked').length;
  find('#count').textContent = total ? done + ' of ' + total + ' done' : '';
  addItem.disabled = total >= 30;
}

function addItemRow(item) {
  const row = document.createElement('div');
  const check = document.createElement('input');
  check.type = 'checkbox';
  check.checked = item?.completed || false;
  check.onchange = updateCount;
  const text = document.createElement('input');
  text.type = 'text';
  text.value = item?.title || '';
  text.placeholder = 'Checklist item';
  text.setAttribute('aria-label', 'Checklist item');
  text.maxLength = 120;
  text.required = true;
  const remove = document.createElement('button');
  remove.type = 'button';
  remove.textContent = '×';
  remove.onclick = () => {
    row.remove();
    updateCount();
    addItem.focus();
  };
  text.oninput = () => {
    const name = text.value.trim() || 'item';
    check.setAttribute('aria-label', 'Complete ' + name);
    remove.setAttribute('aria-label', 'Remove ' + name);
  };
  text.oninput();
  row.append(check, text, remove);
  items.append(row);
  updateCount();
  if (!item) text.focus();
}
addItem.onclick = () => addItemRow();

function memberLine(text) {
  const row = document.createElement('div');
  row.className = 'member-line';
  const label = document.createElement('span');
  label.textContent = text;
  row.append(label);
  return row;
}

function actionButton(label, action, status) {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = label;
  button.onclick = async () => {
    button.disabled = true;
    try {
      await action();
    } catch (error) {
      status.textContent = error.message;
    } finally {
      button.disabled = false;
    }
  };
  return button;
}

async function loadInvitations() {
  const invitations = await api('boards/invitations');
  const requests = find('#requests');
  requests.replaceChildren();
  find('#inbox').hidden = !invitations.length;
  for (const invite of invitations) {
    const row = memberLine(invite.inviter + ' invited you to “' + invite.title + '” as ' + invite.role);
    for (const label of ['Accept', 'Decline']) {
      row.append(actionButton(label, async () => {
        await api('boards/invitations/' + invite.id, 'POST', { decision: label.toLowerCase() });
        await load();
      }, notice));
    }
    requests.append(row);
  }
}

const sharing = find('#sharing');
const memberPath = 'boards/' + selected + '/members';
const shareStatus = find('#share-status');

async function loadMembers() {
  const members = await api(memberPath);
  find('#members').replaceChildren();
  for (const member of members) {
    const row = memberLine(member.email + ' · ' + member.role + (member.accepted ? '' : ' · Pending'));
    const label = member.accepted ? 'Remove' : 'Revoke';
    row.append(actionButton(label, async () => {
      if (!await ask(label + ' access?', member.email + (member.accepted ? ' will no longer be able to open this board.' : ' will no longer be able to accept this invitation.'), label)) return;
      await api(memberPath + '/' + member.id, 'DELETE');
      shareStatus.textContent = member.accepted ? 'Member removed.' : 'Invitation revoked.';
      await loadMembers();
    }, shareStatus));
    find('#members').append(row);
  }
}

find('#share').onclick = async () => {
  find('#sharing form').reset();
  find('#members').replaceChildren();
  shareStatus.textContent = '';
  sharing.showModal();
  try {
    await loadMembers();
  } catch (error) {
    shareStatus.textContent = error.message;
  }
};
find('#close-share').onclick = () => sharing.close();
sharing.onclose = () => { if (!document.hidden) load(); };
find('#sharing form').onsubmit = async event => {
  event.preventDefault();
  find('#invite').disabled = true;
  try {
    const email = find('#invite-email').value.trim();
    await api(memberPath, 'POST', { email, role: find('#access').value });
    shareStatus.textContent = 'Invitation sent to their Tack dashboard.';
    event.target.reset();
    await loadMembers();
  } catch (error) {
    shareStatus.textContent = error.message;
  } finally {
    find('#invite').disabled = false;
  }
};
