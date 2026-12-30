// One side panel holds the assistant, board chat and activity as tabs.
// Each feature registers what to do when its tab opens and closes.
const sidePanel = (() => {
  const panel = find('#panel');
  const opener = find('#assistant');
  const tabs = [...panel.querySelectorAll('[role=tab]')];
  const views = {};
  let current = null;
  let last = 'ai';

  const tabFor = name => find('#open-' + name);

  function show(name, focus = true) {
    if (current === name) return;
    if (current) leave();
    current = last = name;
    panel.hidden = find('#' + name).hidden = false;
    document.body.classList.add('panel-open');
    opener.setAttribute('aria-expanded', 'true');
    for (const tab of tabs) {
      tab.setAttribute('aria-selected', String(tab === tabFor(name)));
      tab.tabIndex = tab === tabFor(name) ? 0 : -1;
    }
    views[name].open(focus);
  }

  function leave() {
    views[current].close();
    find('#' + current).hidden = true;
    current = null;
  }

  function close() {
    if (!current) return;
    const focused = panel.contains(document.activeElement);
    leave();
    panel.hidden = true;
    document.body.classList.remove('panel-open');
    opener.setAttribute('aria-expanded', 'false');
    if (focused) opener.focus();
  }

  opener.onclick = () => {
    if (current) return close();
    // Unread messages are the likeliest reason to open the panel.
    const wanted = find('#chat-badge').hidden ? last : 'chat';
    show(tabFor(wanted).hidden ? 'ai' : wanted);
  };
  find('#close-panel').onclick = close;
  for (const tab of tabs) tab.onclick = () => show(tab.getAttribute('aria-controls'));
  panel.addEventListener('keydown', event => {
    if (event.key === 'Escape') return close();
    const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!step || event.target.getAttribute('role') !== 'tab') return;
    event.preventDefault();
    const visible = tabs.filter(tab => !tab.hidden);
    const next = visible[(visible.indexOf(event.target) + step + visible.length) % visible.length];
    show(next.getAttribute('aria-controls'), false);
    next.focus();
  });

  return { show, close, register: (name, view) => { views[name] = view; } };
})();
