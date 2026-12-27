const form = document.querySelector('form');
const button = form.querySelector('button');
const message = form.querySelector('[role=status]');

form.addEventListener('submit', async event => {
  event.preventDefault();
  button.disabled = true;
  message.className = '';
  message.textContent = 'Creating your account…';
  try {
    const response = await fetch('/api/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: form.elements.email.value,
        password: form.elements.password.value,
      }),
    });
    const result = await response.json();
    if (!response.ok) {
      message.className = 'error';
      message.textContent = result.error;
      return;
    }
    form.reset();
    message.textContent = 'Account created. Sign-in is coming next.';
  } catch {
    message.className = 'error';
    message.textContent = 'Could not reach Tack. Please try again.';
  } finally {
    button.disabled = false;
  }
});
