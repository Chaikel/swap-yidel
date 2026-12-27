const form = document.querySelector('form');
const button = form.querySelector('button[type=submit]');
const message = form.querySelector('[role=status]');
const signingIn = location.pathname === '/login';
if (signingIn) {
  document.title = 'Sign in · Tack';
  form.querySelector('h2').textContent = 'Welcome back';
  button.textContent = 'Sign in';
  form.elements.password.autocomplete = 'current-password';
  form.elements.password.removeAttribute('minlength');
  document.querySelector('#hint').hidden = true;
  for (const group of document.querySelectorAll('.registration-only')) {
    group.hidden = true;
    for (const input of group.querySelectorAll('input')) { input.disabled = true; input.required = false; }
  }
  const link = document.querySelector('#switch a');
  link.href = '/';
  link.textContent = 'Create an account';
  document.querySelector('#switch').replaceChildren('New to Tack? ', link);
  const recover = document.createElement('a');
  recover.href = '/recover';
  recover.textContent = 'Forgot password?';
  recover.className = 'forgot-password';
  document.querySelector('#switch').append(document.createElement('br'), recover);
  if (['changed', 'reset'].includes(new URLSearchParams(location.search).get('password'))) {
    message.textContent = 'Password updated. Sign in with your new password.';
  }
}

form.addEventListener('submit', async event => {
  event.preventDefault();
  button.disabled = true;
  message.className = '';
  message.textContent = signingIn ? 'Signing in…' : 'Creating your account…';
  try {
    const fields = { email: form.elements.email.value, password: form.elements.password.value };
    if (!signingIn) {
      fields.first_name = form.elements['first-name'].value;
      fields.last_name = form.elements['last-name'].value;
      fields.phone = form.elements.phone.value;
      fields.confirm_password = form.elements['register-confirm'].value;
      if (fields.password !== fields.confirm_password) {
        message.className = 'error';
        message.textContent = 'The passwords do not match.';
        return;
      }
    }
    const response = await fetch(signingIn ? '/api/login' : '/api/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(fields),
    });
    const result = await response.json();
    if (!response.ok) {
      message.className = 'error';
      message.textContent = result.error;
      return;
    }
    if (signingIn) return location.replace('/dashboard');
    form.reset();
    message.textContent = 'Account created. You can now sign in.';
  } catch {
    message.className = 'error';
    message.textContent = 'Could not reach Tack. Please try again.';
  } finally {
    button.disabled = false;
  }
});

// Keep native form submission disabled until our JSON handler is attached.
button.disabled = false;
