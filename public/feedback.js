// Questions before something permanent, and a short message with Undo after
// something that can be taken back.
function ask(title, text, yes, danger = true) {
  const box = document.querySelector('#confirm');
  document.querySelector('#confirm-title').textContent = title;
  document.querySelector('#confirm-text').textContent = text;
  const button = document.querySelector('#confirm-yes');
  button.textContent = yes;
  button.classList.toggle('danger', danger);
  box.returnValue = '';
  box.showModal();
  return new Promise(resolve => { box.onclose = () => resolve(box.returnValue === 'yes'); });
}

const toast = (() => {
  const box = document.querySelector('#toast');
  const message = box.querySelector('p');
  const undo = document.querySelector('#toast-undo');
  const dismiss = document.querySelector('#toast-close');
  let timer;

  function hide() {
    clearTimeout(timer);
    box.classList.remove('shown');
    message.textContent = '';
    undo.hidden = dismiss.hidden = true;
    undo.onclick = null;
  }

  function wait() {
    clearTimeout(timer);
    timer = setTimeout(hide, 10000);
  }

  function show(text, action) {
    hide();
    message.textContent = text;
    box.classList.add('shown');
    dismiss.hidden = false;
    undo.hidden = !action;
    undo.onclick = action && (async () => {
      undo.hidden = true;
      try {
        await action();
        show('Undone.');
      } catch (error) {
        show('Could not undo. ' + error.message);
      }
    });
    wait();
  }

  dismiss.onclick = hide;
  // Leave time to reach Undo with a mouse or the keyboard.
  box.onpointerenter = () => clearTimeout(timer);
  box.addEventListener('focusin', () => clearTimeout(timer));
  box.onpointerleave = () => { if (box.classList.contains('shown')) wait(); };
  box.addEventListener('focusout', () => { if (box.classList.contains('shown')) wait(); });
  window.addEventListener('pagehide', hide);
  return { show, hide };
})();
