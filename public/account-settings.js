(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  let email = '';
  let loaded = false;
  let expired = false;

  async function request(route, method = 'GET', body) {
    const response = await fetch('/api/account/' + route, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: 'no-store',
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      // Password verification failures are JSON; an expired session returns plain text.
      if (response.status === 401 && !result.error) {
        expired = true;
        location.replace('/login');
      }
      throw new Error(result.error || 'Could not complete the request. Please sign in again.');
    }
    return result;
  }

  function preview() {
    const name = $('display-name').value.trim();
    $('profile-name').textContent = name || email;
    const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map(word => [...word][0]).join('');
    $('avatar-preview').textContent = (initials || [...email][0] || '?').toLocaleUpperCase();
    $('avatar-preview').dataset.avatarColor = $('avatar-color').value;
  }
  function status(id, message, error = false) {
    const output = $(id);
    output.classList.toggle('error', error);
    output.textContent = message;
  }
  function state(enabled) {
    $('recovery-state').textContent = enabled ? 'A recovery code is active.' : 'No recovery code is active.';
    $('recovery-form').querySelector('button[type=submit]').textContent = enabled ? 'Replace recovery code' : 'Generate recovery code';
  }
  function clearCode() {
    $('recovery-code').textContent = '';
    $('recovery-result').hidden = true;
  }
  for (const id of ['profile-form', 'password-form', 'recovery-form']) {
    const form = $(id);
    form.querySelector('button[type=submit]').disabled = true;
  }
  async function loadProfile() {
    loaded = false;
    for (const id of ['display-name','avatar-color','profile-first-name','profile-last-name','profile-phone']) $(id).disabled = true;
    for (const id of ['profile-form', 'password-form', 'recovery-form']) $(id).querySelector('button[type=submit]').disabled = true;
    try {
      const info = await request('profile');
      email = info.email;
      $('profile-email').textContent = email;
      $('profile-first-name').value = info.first_name || '';
      $('profile-last-name').value = info.last_name || '';
      $('profile-phone').value = info.phone || '';
      $('display-name').value = info.display_name;
      $('avatar-color').value = info.avatar_color;
      preview();
      state(info.recovery_enabled);
      loaded = true;
      for (const id of ['display-name','avatar-color','profile-first-name','profile-last-name','profile-phone']) $(id).disabled = false;
      for (const id of ['profile-form', 'password-form', 'recovery-form']) $(id).querySelector('button[type=submit]').disabled = false;
    } catch (error) {
      status('profile-status', error.message, true);
    }
  }
  function submit(formId, statusId, action) {
    const form = $(formId);
    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (!loaded) return;
      const button = form.querySelector('button[type=submit]');
      button.disabled = true;
      status(statusId, 'Saving…');
      try {
        await action();
      } catch (error) {
        status(statusId, error.message, true);
      } finally {
        if (!expired) button.disabled = false;
      }
    });
  }
  $('display-name').addEventListener('input', preview);
  $('avatar-color').addEventListener('change', preview);
  submit('profile-form', 'profile-status', async () => {
    await request('profile', 'PATCH', {
      first_name: $('profile-first-name').value,
      last_name: $('profile-last-name').value,
      phone: $('profile-phone').value,
      display_name: $('display-name').value,
      avatar_color: $('avatar-color').value,
    });
    status('profile-status', 'Profile saved.');
  });
  submit('password-form', 'password-status', async () => {
    const password = $('new-password').value;
    if (password !== $('confirm-password').value) throw new Error('The new passwords do not match.');
    await request('password', 'POST', {
      current_password: $('current-password').value,
      new_password: password,
    });
    $('password-form').reset();
    clearCode();
    expired = true;
    location.replace('/login?password=changed');
  });
  submit('recovery-form', 'recovery-status', async () => {
    clearCode();
    const result = await request('recovery', 'POST', { current_password: $('recovery-password').value });
    $('recovery-form').reset();
    $('recovery-code').textContent = result.code;
    $('recovery-result').hidden = false;
    state(true);
    status('recovery-status', '');
  });
  $('hide-code').onclick = clearCode;
  addEventListener('pagehide', () => {
    clearCode();
    $('password-form').reset();
    $('recovery-form').reset();
  });
  addEventListener('pageshow', event => { if (event.persisted) loadProfile(); });
  loadProfile();
})();
