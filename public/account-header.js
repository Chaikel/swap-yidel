(() => {
  let pending;
  // Fetch once per dashboard load; always preserve the old email-only fallback.
  window.renderAccountIdentity = async email => {
    const identity = document.getElementById('identity');
    const avatar = document.getElementById('profile-avatar');
    const link = document.getElementById('profile-link');
    const greeting = document.getElementById('workspace-greeting');
    const home = greeting && !new URLSearchParams(location.search).has('board');
    if (home && !greeting.classList.contains('personal-greeting')) {
      greeting.classList.add('personal-greeting');
      greeting.textContent = 'Hello!';
    }
    identity.textContent = email;
    if (!avatar || !link) return;
    const safeInitials = value => value.trim().split(/\s+/).slice(0, 2).map(word => [...word][0] || '').join('').toLocaleUpperCase();
    avatar.textContent = safeInitials(email);
    try {
      pending ||= fetch('/api/account/profile', { cache: 'no-store' }).then(async result => {
        if (!result.ok) throw new Error('Profile unavailable');
        return result.json();
      });
      const profile = await pending;
      if (!identity.textContent) return;
      const name = profile.display_name || email;
      if (home) {
        // Existing profiles may have a display name but no saved first name.
        const first = profile.first_name?.trim() || profile.display_name?.trim().split(/\s+/)[0];
        greeting.textContent = first ? 'Hello, ' + first + '!' : 'Hello!';
      }
      identity.textContent = name;
      avatar.textContent = profile.display_name ? safeInitials(name) : safeInitials(email);
      avatar.dataset.avatarColor = profile.avatar_color;
      link.title = name + ' · Account settings';
    } catch {
      pending = null;
    }
  };
})();
