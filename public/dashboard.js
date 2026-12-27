const identity = document.querySelector('#identity');
window.addEventListener('pageshow', async () => {
  try {
    const response = await fetch('/api/me');
    if (response.status === 401) return location.replace('/login');
    identity.textContent = (await response.json()).email;
  } catch {
    identity.textContent = 'Could not load your account.';
  }
});
window.addEventListener('pagehide', () => { identity.textContent = ''; });
