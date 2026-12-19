// Test transport only. Production still uses Supabase Auth and RLS on every route.
async function browserAccount(page, signedIn = true) {
  const user = {
    id: 'qa',
    email: 'listener@example.invalid',
    user_metadata: { username: 'Wavelength' },
    email_confirmed_at: '2026-01-01',
  };
  const session = {
    access_token: 'fixture',
    refresh_token: 'refresh',
    token_type: 'bearer',
    expires_in: 3600,
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    user,
  };
  await page.addInitScript(
    ({ signedIn, session }) => {
      window.__WL_SUPABASE_CONFIG__ = { url: 'https://fixture.invalid', anonKey: 'public-fixture' };
      if (signedIn && !sessionStorage.getItem('seeded')) {
        sessionStorage.setItem('seeded', '1');
        localStorage.setItem('sb-fixture-auth-token', JSON.stringify(session));
      }
    },
    { signedIn, session },
  );
  await page.route('https://fixture.invalid/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    const reply = (json) => route.fulfill({ json, headers: { 'access-control-allow-origin': '*' } });
    if (path === '/auth/v1/user') return reply(user);
    if (path === '/auth/v1/token') return reply(session);
    if (path === '/rest/v1/profiles') return reply([{ id: 'qa', username: 'Wavelength' }]);
    if (path === '/rest/v1/listener_preferences') return reply([]);
    if (path.endsWith('/get_cloud_library')) {
      const snapshot = await page
        .evaluate(() => ({
          playlists: JSON.parse(localStorage.getItem('wl_cloud_playlists:qa') || '[]'),
          likes: JSON.parse(localStorage.getItem('wl_cloud_likes:qa') || '[]'),
          profile: { id: 'qa' },
        }))
        .catch(() => null);
      if (!snapshot) return route.abort();
      return reply(snapshot);
    }
    return reply({ applied: true });
  });
}
module.exports = { browserAccount };
