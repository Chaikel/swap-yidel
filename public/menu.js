// "…" menus. The browser handles Escape, focus and closing on an outside click.
function bindMenu(button, menu) {
  menu.addEventListener('beforetoggle', event => {
    if (event.newState !== 'open') return;
    const box = button.getBoundingClientRect();
    const above = box.bottom + 170 > innerHeight && box.top > 170;
    menu.style.top = above ? 'auto' : box.bottom + 4 + 'px';
    menu.style.bottom = above ? innerHeight - box.top + 4 + 'px' : 'auto';
    menu.style.right = Math.max(8, document.documentElement.clientWidth - box.right) + 'px';
  });
  menu.addEventListener('click', event => {
    if (event.target.closest('button')) menu.hidePopover();
  });
}

function createMenu(label, choices) {
  const wrap = document.createElement('span');
  wrap.className = 'menu-wrap';
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'menu-button';
  button.textContent = '⋯';
  button.setAttribute('aria-label', label);
  const menu = document.createElement('span');
  menu.className = 'menu';
  menu.popover = 'auto';
  for (const { text, run, danger } of choices) {
    const choice = document.createElement('button');
    choice.type = 'button';
    choice.textContent = text;
    choice.classList.toggle('danger', !!danger);
    choice.onclick = run;
    menu.append(choice);
  }
  button.popoverTargetElement = menu;
  bindMenu(button, menu);
  wrap.append(button, menu);
  return wrap;
}

// Menus stay where they opened, so close them when the page moves underneath.
window.addEventListener('scroll', event => {
  const open = document.querySelector('.menu:popover-open');
  if (open && !open.contains(event.target)) open.hidePopover();
}, true);
