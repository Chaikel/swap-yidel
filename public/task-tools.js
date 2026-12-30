// Task tools share the dashboard's permission-checked APIs and rendering lifecycle.
const taskTools = (() => {
  const priorities = ['none','low','medium','high','urgent'];
  const titleCase = value => value.charAt(0).toUpperCase() + value.slice(1);
  const section = document.createElement('section');
  section.id = 'task-tools';
  section.className = 'task-tools';
  section.setAttribute('aria-label','Task navigation and filters');
  section.innerHTML = `
    <div class="task-toolbar">
    <div class="task-filter-bar" hidden>
      <div class="task-search-wrap">
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 4.4 4.4" stroke-linecap="round"/></svg>
        <input type="search" id="task-search" aria-label="Search cards" placeholder="Search cards…">
      </div>
      <button type="button" id="task-filter-toggle" aria-expanded="false" aria-controls="task-filter-panel">
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h16"/><circle cx="9" cy="7" r="2" fill="var(--surface)"/><circle cx="15" cy="12" r="2" fill="var(--surface)"/><circle cx="9" cy="17" r="2" fill="var(--surface)"/></svg>
        Filters <span id="task-filter-count" hidden></span>
      </button>
      <button type="button" id="task-clear" hidden>Clear filters</button>
    </div>
    </div>
    <div id="task-filter-panel" class="task-filter-panel" hidden>
      <label>Priority<select id="task-priority" aria-label="Filter by priority"><option value="">Any priority</option></select></label>
      <label>Assignee<select id="task-assignee" aria-label="Filter by assignee"><option value="">Anyone</option></select></label>
      <label>Label<select id="task-label" aria-label="Filter by label"><option value="">Any label</option></select></label>
      <label>Due date<select id="task-due" aria-label="Filter by due date">
        <option value="">Any due date</option><option value="overdue">Overdue</option><option value="today">Due today</option>
        <option value="upcoming">Upcoming</option><option value="no-date">No due date</option>
      </select></label>
    </div>
    <p class="task-filter-note" hidden></p>`;
  find('#finder').after(section);
  // Search and filters share the page's heading row.
  const filterBar = section.querySelector('.task-filter-bar');
  find('.board-actions').prepend(filterBar);
  section.querySelector('.task-toolbar').remove();

  const icons = {
    boards: '<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>',
    board: '<rect x="4" y="4" width="4.5" height="16" rx="1.5"/><rect x="10" y="4" width="4.5" height="11" rx="1.5"/><rect x="16" y="4" width="4.5" height="7" rx="1.5"/>',
    mine: '<circle cx="12" cy="8" r="3.5"/><path d="M5 20c0-4 3-6 7-6s7 2 7 6"/>',
    all: '<path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01"/>',
    calendar: '<rect x="4" y="5" width="16" height="15" rx="2.5"/><path d="M4 10h16M8.5 3v4M15.5 3v4"/>',
    archive: '<rect x="3.5" y="4.5" width="17" height="4.5" rx="1.5"/><path d="M5 9v9.5A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5V9M10 13h4"/>',
  };
  const inside = (icon, text) => '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'
    + icons[icon] + '</svg><span>' + text + '</span>';
  const viewTab = (name, text, icon = name) => '<button type="button" data-task-view="' + name + '">' + inside(icon, text) + '</button>';
  const pageLink = (href, text, icon) => '<a href="' + href + '">' + inside(icon, text) + '</a>';
  // Inside a board, the calendar and archive show that board only.
  find('#sidebar').innerHTML = insideBoard
    ? pageLink('/dashboard','Boards','boards') + pageLink('/dashboard?view=mine','My tasks','mine') + pageLink('/dashboard?view=all','All cards','all') +
      '<p>This board</p>' + viewTab('boards','Board','board') + viewTab('calendar','Calendar') + viewTab('archive','Archive')
    : viewTab('boards','Boards') + viewTab('mine','My tasks') + viewTab('all','All cards') + viewTab('calendar','Calendar') + viewTab('archive','Archive');
  const pane = document.createElement('section');
  pane.id = 'task-workspace';
  pane.hidden = true;
  pane.setAttribute('aria-label','Task workspace');
  find('#grid').before(pane);
  const priorityField = document.createElement('label');
  priorityField.id = 'priority-field';
  priorityField.hidden = true;
  priorityField.innerHTML = 'Priority <select id="card-priority" aria-label="Priority"></select>';
  find('#date-field').before(priorityField);
  for (const p of priorities) {
    find('#card-priority').add(new Option(p === 'none' ? 'No priority' : titleCase(p),p));
    find('#task-priority').add(new Option(p === 'none' ? 'No priority' : titleCase(p),p));
  }
  const weekdays = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
  const repeatField = document.createElement('fieldset');
  repeatField.id = 'repeat-field';
  repeatField.hidden = true;
  repeatField.innerHTML = `<legend>Repeat</legend>
    <div class="repeat-controls">
      <select id="card-repeat" aria-label="Repeat">
        <option value="">Never</option><option value="daily">Every day</option>
        <option value="weekly">Every week</option><option value="monthly">Every month</option>
      </select>
      <label id="repeat-weekday-field">on <select id="repeat-weekday" aria-label="Repeat weekday"></select></label>
      <label id="repeat-date-field">on day <select id="repeat-date" aria-label="Repeat day of month"></select></label>
    </div>
    <label id="repeat-list-field">Return to list <select id="repeat-list" aria-label="Return to list"></select></label>
    <small id="repeat-hint"></small>`;
  find('#date-field').after(repeatField);
  for (const day of [1,2,3,4,5,6,0]) find('#repeat-weekday').add(new Option(weekdays[day],day));
  for (let day = 1; day <= 31; day++) find('#repeat-date').add(new Option(day,day));
  const repeatSelect = find('#card-repeat');
  const returnText = date => 'Returns ' + new Date(date+'T00:00:00Z').toLocaleDateString('en-US',
    { weekday:'short', month:'short', day:'numeric', timeZone:'UTC' });
  function syncRepeat() {
    const frequency = repeatSelect.value;
    find('#repeat-weekday-field').hidden = frequency !== 'weekly';
    find('#repeat-date-field').hidden = frequency !== 'monthly';
    find('#repeat-list-field').hidden = find('#repeat-hint').hidden = !frequency;
    find('#repeat-hint').textContent = 'The card comes back with its checklist unticked.' +
      (frequency === 'monthly' && Number(find('#repeat-date').value) > 28 ? ' Short months use their last day.' : '');
  }
  repeatSelect.onchange = find('#repeat-date').onchange = syncRepeat;
  function showRepeat(repeat, listId) {
    // Suggest the due date's weekday and day of the month, or today's.
    const start = due.value ? new Date(due.value+'T00:00:00') : new Date();
    repeatSelect.value = repeat?.frequency || '';
    find('#repeat-weekday').value = repeat?.frequency === 'weekly' ? repeat.day : start.getDay();
    find('#repeat-date').value = repeat?.frequency === 'monthly' ? repeat.day : start.getDate();
    find('#repeat-list').replaceChildren(...boardLists.map(list => new Option(list.title,list.id)));
    find('#repeat-list').value = repeat?.list_id ?? listId;
    syncRepeat();
  }
  function repeatValue() {
    const frequency = repeatSelect.value;
    if (!frequency) return null;
    return {
      frequency,
      day: frequency === 'weekly' ? Number(find('#repeat-weekday').value)
        : frequency === 'monthly' ? Number(find('#repeat-date').value) : null,
      list_id: Number(find('#repeat-list').value) || null,
      time_zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    };
  }
  function ordinal(day) {
    const suffix = day > 10 && day < 14 ? 'th' : ['th','st','nd','rd'][day % 10] || 'th';
    return day + suffix;
  }
  function repeatBadge(repeat, archived = false) {
    if (!repeat) return null;
    const badge = document.createElement('span'); badge.className = 'task-repeat-badge';
    badge.textContent = archived ? returnText(repeat.next_date) : repeat.frequency === 'daily' ? 'Repeats daily'
      : repeat.frequency === 'weekly' ? 'Repeats ' + weekdays[repeat.day] + 's'
      : 'Repeats monthly on the ' + ordinal(repeat.day);
    badge.title = returnText(repeat.next_date);
    return badge;
  }
  // Leaving the card window drops edits that were not saved, so ask before that.
  const leaveCard = async () => !hasUnsavedWork() ||
    ask('Discard your changes?', 'This card has edits or a comment you have not saved.', 'Discard changes');
  const cardMenu = createMenu('Card options', [
    { text: 'Move to…', run: () => fromWindow((card, done) => { done(); moveDialog.open(card); }) },
    { text: 'Duplicate card', run: () => fromWindow(duplicate) },
    { text: 'Archive card', run: () => fromWindow(archive) },
    { text: 'Delete card', danger: true, run: () => {
      const [card, listId] = [target, cardList];
      dialog.close();
      edit('Delete', card, listId);
    } },
  ]);
  cardMenu.hidden = true;
  find('.dialog-head').append(cardMenu);
  const duplicateBoard = document.createElement('button');
  duplicateBoard.type = 'button'; duplicateBoard.id = 'duplicate-board'; duplicateBoard.textContent = 'Duplicate board'; duplicateBoard.hidden = true;
  find('#rename-board').after(duplicateBoard);
  const tabs = Array.from(document.querySelectorAll('[data-task-view]'));
  const filters = ['task-search','task-priority','task-assignee','task-label','task-due'].map(id => find('#'+id));
  const filterNote = section.querySelector('.task-filter-note');
  const filterPanel = find('#task-filter-panel');
  const filterToggle = find('#task-filter-toggle');
  const filterCount = find('#task-filter-count');
  const clearButton = find('#task-clear');
  function setFilterPanel(open) {
    filterPanel.hidden = !open;
    filterToggle.setAttribute('aria-expanded', String(open));
  }
  function syncFilterControls() {
    const count = filters.slice(1).filter(control => !!control.value).length;
    filterCount.textContent = count;
    filterCount.hidden = !count;
    filterToggle.classList.toggle('has-filters', count > 0);
    clearButton.hidden = !isFiltered();
  }
  filterToggle.onclick = () => setFilterPanel(filterPanel.hidden);
  for (const area of [section, filterBar]) area.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !filterPanel.hidden &&
        (filterPanel.contains(event.target) || filterToggle === event.target || filterToggle.contains(event.target))) {
      event.preventDefault(); setFilterPanel(false); filterToggle.focus();
    }
  });
  const titles = { boards:'My boards', mine:'My tasks', all:'All cards', calendar:'Calendar', archive:'Archive' };
  const requestedView = new URLSearchParams(location.search).get('view');
  let view = !insideBoard && Object.hasOwn(titles,requestedView) ? requestedView : 'boards';
  let taskData = [];
  let month = new Date(); month = new Date(month.getFullYear(),month.getMonth(),1);
  let loadVersion = 0;
  let timer;
  let linkedRequested = new URLSearchParams(location.search).get('card');

  const dateKey = date => [date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-');
  const today = () => dateKey(new Date());
  const isFiltered = () => filters.some(control => !!control.value);
  const clearFilters = () => { filters.forEach(control => { control.value = ''; }); syncFilterControls(); };
  function setOptions(control, options, first) {
    const prev = control.value;
    control.replaceChildren(new Option(first,''),...options.map(([value,text]) => new Option(text,value)));
    if (options.some(([value]) => String(value) === prev)) control.value = prev;
  }
  function updateOptions(cards, roster) {
    const names = new Map();
    if (roster) for (const member of roster.values()) names.set(String(member.id),people.name(member));
    else for (const card of cards) for (const person of card.assignees || []) names.set(String(person.id),person.name);
    const labels = new Map();
    for (const card of cards) for (const label of card.labels || []) labels.set(label.name.toLowerCase(),label.name);
    setOptions(find('#task-assignee'),[...names].sort((a,b)=>a[1].localeCompare(b[1])), 'Anyone');
    setOptions(find('#task-label'),[...labels].sort((a,b)=>a[1].localeCompare(b[1])),'Any label');
    syncFilterControls();
  }
  function matches(card) {
    const [search,priority,assignee,label,due] = filters.map(control=>control.value);
    const query = search.trim().toLowerCase();
    const terms = [card.title,card.description,card.board,card.list,...(card.labels||[]).map(l=>l.name)].filter(Boolean).join(' ').toLowerCase();
    if (query && !terms.includes(query)) return false;
    if (priority && (card.priority || 'none') !== priority) return false;
    if (assignee && !card.assignees?.some(person=>String(person.id ?? person)===assignee)) return false;
    if (label && !card.labels?.some(l=>l.name.toLowerCase()===label)) return false;
    if (due==='no-date' && card.due_date) return false;
    if (due==='overdue' && (!card.due_date || card.due_date >= today())) return false;
    if (due==='today' && card.due_date !== today()) return false;
    if (due==='upcoming' && (!card.due_date || card.due_date <= today())) return false;
    return true;
  }
  function priorityBadge(priority) {
    if (!priority || priority==='none') return null;
    const badge = document.createElement('span'); badge.className = 'task-priority-badge';
    badge.dataset.priority = priority; badge.textContent = titleCase(priority) + ' priority'; return badge;
  }
  function filterBoard(cards) {
    if (!insideBoard || view !== 'boards') return cards;
    updateOptions(cards,membersById);
    filterNote.hidden = !isFiltered();
    filterNote.textContent = isFiltered() ? 'Clear filters to rearrange cards.' : '';
    return cards.filter(matches);
  }
  function editCard(action,item,listId,deleting) {
    const mode = !!listId && action === 'Edit' && !readOnly;
    priorityField.hidden = !listId || deleting;
    const priority = find('#card-priority');
    priority.value = item?.priority || 'none'; priority.disabled = readOnly;
    repeatField.hidden = !listId || deleting;
    if (listId && !deleting) showRepeat(item?.repeat, listId);
    cardMenu.hidden = !mode;
  }
  const cardPath = card => 'boards/' + selected + '/lists/' + card.list_id + '/cards/' + card.id;
  async function fromWindow(action) {
    const card = target;
    if (!await leaveCard() || target !== card) return;
    const button = cardMenu.querySelector('.menu-button');
    button.disabled = true;
    try { await action(card, () => dialog.close()); }
    catch (error) { find('[role=alert]').textContent = error.message; }
    finally { button.disabled = false; }
  }
  async function archive(card, done) {
    const next = nextCard(card.id);
    await api(cardPath(card) + '/archive','PATCH',{ archived:true });
    done?.();
    await load();
    // Keep the keyboard near the card that went away.
    if (document.activeElement === document.body) {
      const near = grid.querySelector('[data-card="' + next + '"] button') || grid.querySelector('.stack[data-list="' + card.list_id + '"] + .add-card');
      near?.focus({ preventScroll:true });
    }
    toast.show('Archived “' + card.title + '”.' + (card.repeat ? ' ' + returnText(card.repeat.next_date) + ' because it repeats.' : ''), async () => {
      await api(cardPath(card) + '/archive','PATCH',{ archived:false });
      await returnCard(card.id, card.list_id, card.list_id, next);
    });
  }
  async function duplicate(card, done) {
    await api(cardPath(card) + '/duplicate','POST',{});
    done?.();
    await load();
    toast.show('Duplicated “' + card.title + '”. Comments, people, files and repeats are not copied.');
  }
  duplicateBoard.onclick = async () => {
    if (!await ask('Duplicate board?', 'You get a private copy of this board with its active lists and cards. Members, comments, assignments and attachments are not copied.', 'Duplicate board', false)) return;
    duplicateBoard.disabled = true;
    try { const board=await api('boards/'+selected+'/duplicate','POST',{}); location.assign('/dashboard?board='+board.id); }
    catch(error) { notice.textContent=error.message; duplicateBoard.disabled=false; }
  };
  function linkCard(card) {
    const link=document.createElement('a'); link.href='/dashboard?board='+card.board_id+'&card='+card.id;
    link.textContent=card.title; return link;
  }
  function showList(cards) {
    const heading = document.createElement('div'); heading.className='task-results-heading';
    const label = document.createElement('h2'); label.textContent = ({ mine:'Assigned to me', all:'All cards', archive:'Archived cards' })[view];
    const count = document.createElement('span'); count.textContent=cards.length + (cards.length===1?' card':' cards');
    heading.append(label,count); pane.append(heading);
    if (!cards.length) {
      const toBoards=insideBoard?null:'Go to your boards';
      const screens={
        mine:['No cards assigned to you yet.','When someone picks you under “Assigned to” on a card, it shows up here.',toBoards],
        all:['No cards yet.','Cards from every board you can open are listed here. Add the first one on a board.',toBoards],
        archive:['No archived cards.','Archive a card you are done with. It waits here, and you can restore it any time.'],
      };
      pane.append(isFiltered()?emptyScreen('No matching cards.','Try other words, or clear the filters.')
        :emptyScreen(...screens[view],()=>tabs.find(tab=>tab.dataset.taskView==='boards').click())); return;
    }
    const list=document.createElement('div'); list.className='task-results';
    for (const card of cards) {
      const row=document.createElement('div'); row.className='task-result';
      const main=document.createElement('div'); main.className='task-result-main';
      if (view==='archive') { const name=document.createElement('strong'); name.textContent=card.title; main.append(name); }
      else main.append(linkCard(card));
      const metadata=document.createElement('small'); metadata.textContent=card.board+' · '+card.list; main.append(metadata);
      const tags=document.createElement('div'); tags.className='task-result-tags';
      const priority=priorityBadge(card.priority); if(priority) tags.append(priority);
      const repeat=repeatBadge(card.repeat,view==='archive'); if(repeat) tags.append(repeat);
      if(card.due_date) { const date=document.createElement('time'); date.dateTime=card.due_date; updateBadge(date); tags.append(date); }
      for(const label of card.labels) { const tag=document.createElement('span'); tag.className='task-label-pill'; tag.dataset.color=label.color; tag.textContent=label.name; tags.append(tag); }
      if(card.assignees.length) { const names=document.createElement('small'); names.textContent=card.assignees.map(p=>p.name).join(', '); main.append(names); }
      row.append(main,tags);
      if(view==='archive'&&card.role!=='viewer') {
        const restore=document.createElement('button'); restore.type='button'; restore.textContent='Restore'; restore.setAttribute('aria-label','Restore '+card.title);
        restore.onclick=async()=>{ restore.disabled=true;try { await api('boards/'+card.board_id+'/lists/'+card.list_id+'/cards/'+card.id+'/archive','PATCH',{archived:false}); await load(); } catch(error){ notice.textContent=error.message; restore.disabled=false; } };
        row.append(restore);
      }
      list.append(row);
    }
    pane.append(list);
  }
  let dropDay;
  function markDay(cell) {
    if (dropDay === cell) return;
    dropDay?.classList.remove('drop-day');
    dropDay = cell;
    dropDay?.classList.add('drop-day');
  }
  const monthOf = key => { const [year,number] = key.split('-').map(Number); return new Date(year,number-1,1); };
  const focusCard = card => pane.querySelector('[data-card="'+card.id+'"]')?.focus();
  function showMoved(card) {
    if (view !== 'calendar') return;
    renderExplorer();
    focusCard(card);
  }
  const unsavedDates = new Map();
  let savingDates = false;
  function changeDate(card, date, follow) {
    if (card.due_date === date) return;
    if (!unsavedDates.has(card)) unsavedDates.set(card,{ date:card.due_date, month });
    loadVersion++; // Discard reads that started before this change.
    notice.textContent = '';
    card.due_date = date;
    if (follow) month = monthOf(date);
    showMoved(card);
    if (!savingDates) saveDates();
  }
  // Save in order. Moves made while saving are kept, and only the latest date is sent.
  async function saveDates() {
    savingDates = true;
    let problem = '';
    let last;
    while (unsavedDates.size) {
      const [card,saved] = unsavedDates.entries().next().value;
      const date = card.due_date;
      last = card;
      try {
        if (date !== saved.date) await api('boards/'+card.board_id+'/lists/'+card.list_id+'/cards/'+card.id+'/due-date','PATCH',{ due_date:date });
        saved.date = date;
        if (card.due_date === date) unsavedDates.delete(card);
      } catch (error) {
        problem = error.message;
        card.due_date = saved.date;
        month = saved.month;
        unsavedDates.delete(card);
        showMoved(card);
      }
    }
    savingDates = false;
    if (view === 'calendar') {
      await refreshExplorer(true);
      if (view === 'calendar' && document.activeElement === document.body) focusCard(last);
    }
    if (problem) notice.textContent = problem;
  }
  function enableDateMove(link, card) {
    link.dataset.card = card.id;
    link.draggable = card.role !== 'viewer';
    if (!link.draggable) return;
    link.title += ' (drag or use Alt + arrow keys to change the due date)';
    link.setAttribute('aria-keyshortcuts','Alt+ArrowUp Alt+ArrowDown Alt+ArrowLeft Alt+ArrowRight');
    link.ondragstart = event => {
      dragging = link;
      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData('text/plain',card.title);
      link.classList.add('dragging');
    };
    link.ondragend = () => { markDay(null); finishDrag(); };
    link.onkeydown = event => {
      const days = { ArrowLeft:-1, ArrowRight:1, ArrowUp:-7, ArrowDown:7 }[event.key];
      if (!event.altKey || !days) return;
      event.preventDefault();
      const date = new Date(card.due_date+'T00:00:00Z');
      date.setUTCDate(date.getUTCDate()+days);
      changeDate(card,date.toISOString().slice(0,10),true);
    };
  }
  function enableDateDrop(cell, key, cards) {
    cell.ondragover = event => {
      if (!dragging) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = 'move';
      markDay(cell);
    };
    cell.ondragleave = event => { if (!cell.contains(event.relatedTarget)) markDay(null); };
    cell.ondrop = event => {
      if (!dragging) return;
      event.preventDefault();
      const card = cards.find(item => String(item.id) === dragging.dataset.card);
      markDay(null); finishDrag();
      if (card) changeDate(card,key);
    };
  }
  function showCalendar(cards) {
    const head=document.createElement('div'); head.className='task-results-heading';
    const heading=document.createElement('h2'); heading.textContent=month.toLocaleDateString(undefined,{month:'long',year:'numeric'});
    const controls=document.createElement('div'); controls.className='task-month-controls';
    for (const [label,action] of [['Previous month',()=>month=new Date(month.getFullYear(),month.getMonth()-1,1)],['Today',()=>{const n=new Date();month=new Date(n.getFullYear(),n.getMonth(),1)}],['Next month',()=>month=new Date(month.getFullYear(),month.getMonth()+1,1)]]) {
      const button=document.createElement('button');button.type='button';button.textContent=label==='Previous month'?'‹':label==='Next month'?'›':label;button.setAttribute('aria-label',label);button.onclick=()=>{action();renderExplorer()};controls.append(button);
    }
    head.append(heading,controls);pane.append(head);
    const calendar=document.createElement('div'); calendar.className='task-calendar';calendar.setAttribute('aria-label','Monthly deadline calendar');
    for(const day of ['Mon','Tue','Wed','Thu','Fri','Sat','Sun']){const name=document.createElement('div');name.className='task-weekday';name.textContent=day;calendar.append(name)}
    const start=new Date(month);start.setDate(1-(month.getDay()+6)%7);
    for(let i=0;i<42;i++) {
      const date=new Date(start.getFullYear(),start.getMonth(),start.getDate()+i);
      const key=dateKey(date);const cell=document.createElement('div');cell.className='task-day';cell.setAttribute('aria-label',date.toLocaleDateString());
      if(date.getMonth()!==month.getMonth()) cell.classList.add('outside-month');
      if(key===today()) cell.classList.add('task-today');
      const day=document.createElement('time');day.dateTime=key;day.textContent=date.getDate();cell.append(day);
      for(const card of cards.filter(c=>c.due_date===key)){const link=linkCard(card);link.title=card.title+' · '+card.board;link.dataset.priority=card.priority;enableDateMove(link,card);cell.append(link)}
      enableDateDrop(cell,key,cards);
      calendar.append(cell);
    }
    pane.append(calendar);
  }
  function renderExplorer() {
    pane.replaceChildren(); const found=taskData.filter(matches);
    if(view==='calendar') showCalendar(found); else showList(found);
  }
  async function refreshExplorer(quiet=false) {
    if(dragging || savingDates) return refreshBoard();
    const version=++loadVersion;
    const current=view;
    if(!quiet) pane.textContent='Loading tasks…';
    try {
      const cards=await api('tasks?view='+current);
      if(version!==loadVersion || view!==current) return;
      if(dragging) return refreshBoard();
      taskData=(insideBoard && ['calendar','archive'].includes(current))?cards.filter(card=>String(card.board_id)===selected):cards;
      updateOptions(taskData);renderExplorer();
    } catch(error) { if(version===loadVersion && !quiet) pane.textContent=error.message; }
  }
  function showView(refresh=true) {
    const boardView=view==='boards';
    tabs.forEach(tab=>tab.setAttribute('aria-pressed',String(tab.dataset.taskView===view)));
    filterBar.hidden=boardView&&!insideBoard;
    if(filterBar.hidden) setFilterPanel(false);
    syncFilterControls();
    filterNote.hidden=!boardView || !insideBoard || !isFiltered();
    grid.hidden=!boardView;
    pane.hidden=boardView;
    create.hidden=!boardView||insideBoard&&readOnly;
    find('#share').hidden=!boardView||!insideBoard||find('#role').textContent!=='owner';
    if(!insideBoard) {
      find('h1').textContent=titles[view]; document.title=titles[view]+' · Tack';
      find('#workspace-greeting').hidden=!boardView;
    }
    if(!boardView) { find('#finder').hidden=true; notice.textContent=''; if(refresh) refreshExplorer(); }
    else { loadVersion++; taskData=[]; pane.replaceChildren(); }
  }
  tabs.forEach(tab=>{ tab.onclick=()=>{ if(view===tab.dataset.taskView)return; view=tab.dataset.taskView; if(!insideBoard) history.replaceState(null,'',view==='boards'?'/dashboard':'/dashboard?view='+view); clearFilters();setFilterPanel(false);showView(false);load(); }; });
  function filterChanged() {
    syncFilterControls();
    clearTimeout(timer);
    if(view==='boards') timer=setTimeout(()=>load(),150);else renderExplorer();
  }
  for(const control of filters) control.addEventListener(control.type==='search'?'input':'change',filterChanged);
  clearButton.onclick=()=>{ clearFilters();filterChanged(); filterToggle.focus(); };
  window.addEventListener('pagehide',()=>{ loadVersion++;taskData=[];pane.replaceChildren();clearTimeout(timer);clearFilters(); });
  async function archivedLink() {
    const requested=linkedRequested; linkedRequested=null;
    if(!insideBoard||!requested||notice.textContent!=='That card is no longer available.') return;
    try {
      const cards=await api('tasks?view=archive');
      if(view==='boards' && !section.hidden && !dialog.open && cards.some(card=>String(card.id)===requested&&String(card.board_id)===selected)) {
        view='archive';clearFilters();setFilterPanel(false);showView();notice.textContent='This card is archived. Restore it to reopen.';
      }
    } catch { /* Preserve the normal unavailable message if access changed. */ }
  }
  function clearBoardTasks() {
    loadVersion++;taskData=[];pane.replaceChildren();pane.hidden=true;section.hidden=filterBar.hidden=true;duplicateBoard.hidden=true;
  }
  showView(false);
  return {
    clearBoard:clearBoardTasks,filterBoard,isFiltered:()=>view==='boards'&&insideBoard&&isFiltered(),editCard,priorityBadge,repeatBadge,repeat:repeatValue,archive,
    priority:()=>find('#card-priority').value,
    afterRender:()=>{ section.hidden=false;duplicateBoard.hidden=!insideBoard||find('#role').textContent!=='owner'||view!=='boards';showView(); if(linkedRequested) archivedLink(); },
  };
})();
