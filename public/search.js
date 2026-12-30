// Search across every board this account can open. The server decides which
// boards and cards those are; this only filters what it returns.
(() => {
  const box = find('#quick-search');
  const field = find('#quick-input');
  const list = find('#quick-results');
  const status = find('#quick-status');
  let entries = [];
  let version = 0;
  let current = 0;

  async function open() {
    if (document.querySelector('dialog[open]')) return;
    const view = ++version;
    entries = [];
    field.value = '';
    list.replaceChildren();
    status.textContent = 'Loading…';
    box.showModal();
    try {
      const [boards, cards] = await Promise.all([api('boards'), api('tasks')]);
      if (view !== version) return;
      entries = [
        ...boards.map(board => ({ title: board.title, detail: 'Board', words: board.title, href: '/dashboard?board=' + board.id })),
        ...cards.map(card => ({
          title: card.title, detail: card.board + ' · ' + card.list,
          words: [card.title, card.description, card.board, card.list, ...card.labels.map(label => label.name)].join(' '),
          href: '/dashboard?board=' + card.board_id + '&card=' + card.id,
        })),
      ].map(entry => ({ ...entry, words: entry.words.toLowerCase() }));
      show();
    } catch (error) {
      if (view === version) status.textContent = error.message;
    }
  }

  function show() {
    const terms = field.value.toLowerCase().split(/\s+/).filter(Boolean);
    const inTitle = entry => terms.every(term => entry.title.toLowerCase().includes(term));
    const found = terms.length
      ? entries.filter(entry => terms.every(term => entry.words.includes(term))).sort((a, b) => inTitle(b) - inTitle(a))
      : entries.filter(entry => entry.detail === 'Board');
    list.replaceChildren(...found.slice(0, 20).map((entry, index) => {
      const row = document.createElement('li');
      row.id = 'quick-result-' + index;
      row.setAttribute('role', 'option');
      const link = document.createElement('a');
      link.href = entry.href;
      link.tabIndex = -1;
      const title = document.createElement('strong');
      title.textContent = entry.title;
      const detail = document.createElement('small');
      detail.textContent = entry.detail;
      link.append(title, detail);
      row.append(link);
      return row;
    }));
    highlight(0);
    status.textContent = !found.length ? (terms.length ? 'Nothing found.' : 'No boards yet.')
      : found.length > 20 ? 'Showing 20 of ' + found.length + '. Type more to narrow it down.' : terms.length ? found.length + ' found' : 'Your boards';
  }

  function highlight(index) {
    const rows = [...list.children];
    if (!rows.length) return field.removeAttribute('aria-activedescendant');
    current = (index + rows.length) % rows.length;
    rows.forEach((row, i) => row.setAttribute('aria-selected', String(i === current)));
    rows[current].scrollIntoView({ block: 'nearest' });
    field.setAttribute('aria-activedescendant', rows[current].id);
  }

  field.oninput = () => { if (entries.length) show(); };
  field.onkeydown = event => {
    if (event.isComposing) return;
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (step) {
      event.preventDefault();
      highlight(current + step);
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      list.children[current]?.querySelector('a').click();
    }
    // Clear nothing first: Escape always closes the search.
    if (event.key === 'Escape') {
      event.preventDefault();
      box.close();
    }
  };
  box.onclick = event => { if (event.target === box) box.close(); };
  box.onclose = () => {
    version++;
    entries = [];
    list.replaceChildren();
  };
  find('#open-search').onclick = open;
  document.addEventListener('keydown', event => {
    if ((event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      open();
    }
  });
  window.addEventListener('pagehide', () => box.close());
})();
