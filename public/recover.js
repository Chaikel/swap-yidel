(() => {
  const form = document.getElementById('reset-form');
  const button = form.querySelector('button[type=submit]');
  const output = form.querySelector('[role=status]');
  form.addEventListener('submit', async event => {
    event.preventDefault();
    button.disabled = true;
    output.className = '';
    output.textContent = 'Resetting password…';
    try {
      const password = form.elements['reset-password'].value;
      if (password !== form.elements['reset-confirm'].value) throw new Error('The new passwords do not match.');
      const response = await fetch('/api/account/recovery/reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: form.elements['reset-email'].value, code: form.elements['reset-code'].value, new_password: password }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      form.reset();
      location.replace('/login?password=reset');
    } catch (error) {
      output.className = 'error';
      output.textContent = error.message || 'Could not reset password. Please try again.';
    } finally {
      button.disabled = false;
    }
  });
  addEventListener('pagehide', () => form.reset());
  button.disabled = false;
})();
