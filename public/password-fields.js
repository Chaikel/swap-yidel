// Reveal a single field on request, not all passwords at once. Start masked,
// and mask again on submit/reset/navigation without storing sensitive values.
(() => {
  const eye = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>';
  const closed = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m3 3 18 18M10.6 5.2A10.5 10.5 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3 3.7M6 6.7C3.5 8.9 2 12 2 12s3.6 7 10 7c1.7 0 3.2-.5 4.5-1.2M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>';
  const mask = [];
  for (const input of document.querySelectorAll('input[type=password]')) {
    const label = input.labels?.[0]?.textContent.trim().toLowerCase() || 'password';
    const wrapper = document.createElement('div');
    wrapper.className = 'password-field';
    input.before(wrapper); wrapper.append(input);
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'password-visibility';
    button.setAttribute('aria-controls', input.id);
    function setVisible(visible) {
      input.type = visible ? 'text' : 'password';
      button.setAttribute('aria-label', (visible ? 'Hide ' : 'Show ') + label);
      button.title = (visible ? 'Hide ' : 'Show ') + label;
      button.innerHTML = visible ? closed : eye;
    }
    button.addEventListener('click', () => setVisible(input.type === 'password'));
    wrapper.append(button);
    setVisible(false);
    const reset = () => setVisible(false);
    mask.push(reset);
    input.form?.addEventListener('reset', reset);
    input.form?.addEventListener('submit', reset);
  }
  addEventListener('pagehide', () => mask.forEach(reset => reset()));
})();
