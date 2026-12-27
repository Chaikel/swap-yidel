// Use the system appearance until the visitor chooses a theme. The early
// script applies the saved preference before the stylesheets paint.
(() => {
  const key = 'tack.theme';
  const media = window.matchMedia('(prefers-color-scheme: dark)');
  const read = () => {
    try {
      const value = localStorage.getItem(key);
      return value === 'light' || value === 'dark' ? value : null;
    } catch { return null; }
  };
  let preference = read();
  function apply() {
    const theme = preference || (media.matches ? 'dark' : 'light');
    document.documentElement.dataset.theme = theme;
    const control = document.getElementById('theme-toggle');
    if (control) control.checked = theme === 'dark';
  }
  apply();
  document.addEventListener('DOMContentLoaded', () => {
    const control = document.getElementById('theme-toggle');
    if (!control) return;
    control.addEventListener('change', () => {
      preference = control.checked ? 'dark' : 'light';
      try { localStorage.setItem(key, preference); } catch {}
      apply();
    });
    apply();
  });
  media.addEventListener('change', () => { if (!preference) apply(); });
  window.addEventListener('storage', event => {
    if (event.key === key || event.key === null) {
      preference = read();
      apply();
    }
  });
})();
