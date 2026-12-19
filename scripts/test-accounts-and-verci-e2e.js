const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { chromium } = require('playwright-core');

const FRONTEND_OUT = path.resolve(__dirname, '..', 'frontend', 'out');

function createToneWav(durationSec = 12, frequency = 440) {
  const sampleRate = 8000;
  const dataLen = sampleRate * 2 * durationSec;
  const buf = Buffer.alloc(44 + dataLen);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + dataLen, 4);
  buf.write('WAVEfmt ', 8);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(dataLen, 40);
  for (let i = 0; i < dataLen / 2; i++) {
    buf.writeInt16LE(Math.round(4000 * Math.sin((2 * Math.PI * frequency * i) / sampleRate)), 44 + i * 2);
  }
  return buf;
}

const MIME_MAP = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.wav': 'audio/wav',
};

function startStaticFrontendServer() {
  const shortWav = createToneWav(12, 440);
  const longWav = createToneWav(12, 554);
  const server = http.createServer((req, res) => {
    const reqUrl = new URL(req.url || '/', 'http://127.0.0.1');
    if (reqUrl.pathname.endsWith('/test-audio/bg-1.wav')) {
      res.writeHead(200, {
        'Content-Type': 'audio/wav',
        'Content-Length': shortWav.length,
        'Accept-Ranges': 'bytes',
      });
      res.end(shortWav);
      return;
    }
    if (reqUrl.pathname.endsWith('/test-audio/bg-2.wav')) {
      res.writeHead(200, {
        'Content-Type': 'audio/wav',
        'Content-Length': longWav.length,
        'Accept-Ranges': 'bytes',
      });
      res.end(longWav);
      return;
    }

    let relPath = decodeURIComponent(reqUrl.pathname).replace(/^\/+/, '');
    if (relPath.startsWith('Spotify-Craft/')) {
      relPath = relPath.slice('Spotify-Craft/'.length);
    }
    let filePath = path.join(FRONTEND_OUT, relPath);
    if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      const idxPath = path.join(filePath, 'index.html');
      if (fs.existsSync(idxPath)) {
        filePath = idxPath;
      } else if (fs.existsSync(`${filePath}.html`)) {
        filePath = `${filePath}.html`;
      } else {
        filePath = path.join(FRONTEND_OUT, 'index.html');
      }
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME_MAP[ext] || 'application/octet-stream' });
    fs.createReadStream(filePath).pipe(res);
  });

  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({
        server,
        url: `http://127.0.0.1:${addr.port}/Spotify-Craft/`,
      });
    });
  });
}

function makeFakeJwt(userId) {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const payload = Buffer.from(
    JSON.stringify({
      sub: userId,
      role: 'authenticated',
      exp: Math.floor(Date.now() / 1000) + 3600,
    }),
  ).toString('base64url');
  return `${header}.${payload}.${crypto.randomBytes(12).toString('base64url')}`;
}

function startLocalSupabaseMockServer() {
  const state = {
    usersByEmail: new Map(),
    usersById: new Map(),
    profiles: new Map(),
    tokens: new Map(),
    refreshTokens: new Map(),
    otpsByEmail: new Map(), // email -> { type, code, expiresAtMs, attemptsLeft, consumed }
    likes: new Map(), // `${userId}::${trackKey}` -> { ownerId, trackKey, trackPayload, updatedAtMs, deletedAtMs }
    playlists: new Map(), // `${userId}::${plId}` -> { ownerId, id, title, description, coverArt, updatedAtMs, deletedAtMs, items: [] }
    appliedMutations: new Set(),
    failNextRpc: null,
    lastIssuedOtp(email) {
      return state.otpsByEmail.get(email.toLowerCase())?.code || null;
    },
    expireOtp(email) {
      const entry = state.otpsByEmail.get(email.toLowerCase());
      if (entry) entry.expiresAtMs = Date.now() - 5000;
    },
    resetResendCooldown(email) {
      const entry = state.otpsByEmail.get(email.toLowerCase());
      if (entry) entry.issuedAtMs = Date.now() - 120_000;
    },
  };

  function hashPw(pw, salt) {
    return crypto.scryptSync(pw, salt, 32).toString('hex');
  }

  function issueOtp(email, type) {
    const code = String(Math.floor(100000 + crypto.randomInt(0, 900000)));
    state.otpsByEmail.set(email.toLowerCase(), {
      type,
      code,
      issuedAtMs: Date.now(),
      expiresAtMs: Date.now() + 10 * 60 * 1000,
      attemptsLeft: 5,
      consumed: false,
    });
    return code;
  }

  function issueSession(user) {
    const accessToken = makeFakeJwt(user.id);
    const refreshToken = crypto.randomBytes(16).toString('hex');
    state.tokens.set(accessToken, user.id);
    state.refreshTokens.set(refreshToken, user.id);
    return {
      access_token: accessToken,
      token_type: 'bearer',
      expires_in: 3600,
      refresh_token: refreshToken,
      user: {
        id: user.id,
        email: user.email,
        email_confirmed_at: user.confirmedAt,
        created_at: user.createdAt,
        user_metadata: { username: user.username },
        identities: [{ id: user.id }],
      },
    };
  }

  function authUserFromReq(req) {
    const auth = req.headers.authorization || '';
    const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
    const uid = state.tokens.get(token);
    if (!uid) {
      console.error('[mock-supa] auth miss:', req.method, req.url, 'bearerPrefix=', token.slice(0, 16), 'known=', state.tokens.size);
      return null;
    }
    return state.usersById.get(uid) || null;
  }

  function sendJson(res, status, obj) {
    if (status >= 400) {
      console.error(`[mock-supa] HTTP ${status} response:`, obj);
    }
    const raw = JSON.stringify(obj);
    res.writeHead(status, {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': '*',
      'Access-Control-Allow-Methods': '*',
    });
    res.end(raw);
  }

  const server = http.createServer((req, res) => {
    if (req.method === 'OPTIONS') {
      res.writeHead(204, {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': '*',
        'Access-Control-Allow-Methods': '*',
      });
      res.end();
      return;
    }

    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      const rawBody = Buffer.concat(chunks).toString('utf8');
      let body = {};
      try {
        body = rawBody ? JSON.parse(rawBody) : {};
      } catch {}

      const u = new URL(req.url || '/', 'http://127.0.0.1');
      const p = u.pathname;

      // ---- AUTH ENDPOINTS ----
      if (p === '/auth/v1/signup' && req.method === 'POST') {
        const email = String(body.email || '').trim().toLowerCase();
        const password = String(body.password || '');
        const username = String(body.data?.username || '').trim();

        for (const prof of state.profiles.values()) {
          if (prof.username.toLowerCase() === username.toLowerCase()) {
            return sendJson(res, 400, { msg: 'Username already taken' });
          }
        }
        if (state.usersByEmail.has(email)) {
          const existing = state.usersByEmail.get(email);
          return sendJson(res, 200, {
            user: { id: existing.id, email, identities: [] },
            session: null,
          });
        }

        const salt = crypto.randomBytes(16).toString('hex');
        const userId = crypto.randomUUID();
        const user = {
          id: userId,
          email,
          username,
          salt,
          pwHash: hashPw(password, salt),
          confirmedAt: null,
          createdAt: new Date().toISOString(),
        };
        state.usersByEmail.set(email, user);
        state.usersById.set(userId, user);
        issueOtp(email, 'signup');
        return sendJson(res, 200, {
          user: {
            id: user.id,
            email: user.email,
            user_metadata: { username },
            identities: [{ id: user.id }],
          },
          session: null,
        });
      }

      if (p === '/auth/v1/resend' && req.method === 'POST') {
        const email = String(body.email || '').trim().toLowerCase();
        const user = state.usersByEmail.get(email);
        if (!user) return sendJson(res, 404, { msg: 'User not found' });
        issueOtp(email, body.type || 'signup');
        return sendJson(res, 200, {});
      }

      if (p === '/auth/v1/recover' && req.method === 'POST') {
        const email = String(body.email || '').trim().toLowerCase();
        if (state.usersByEmail.has(email)) {
          issueOtp(email, 'recovery');
        }
        return sendJson(res, 200, {});
      }

      if (p === '/auth/v1/verify' && req.method === 'POST') {
        const email = String(body.email || '').trim().toLowerCase();
        const token = String(body.token || body.token_hash || '').trim();
        const type = String(body.type || 'signup');
        const user = state.usersByEmail.get(email);
        const otp = state.otpsByEmail.get(email);
        if (!user || !otp || otp.type !== type) {
          return sendJson(res, 400, { msg: 'Invalid verification code' });
        }
        if (otp.consumed) {
          return sendJson(res, 400, { msg: 'OTP has already been used' });
        }
        if (Date.now() > otp.expiresAtMs) {
          return sendJson(res, 400, { msg: 'Token has expired or is invalid' });
        }
        if (otp.attemptsLeft <= 0) {
          return sendJson(res, 429, { msg: 'Too many incorrect OTP attempts' });
        }
        if (otp.code !== token) {
          otp.attemptsLeft -= 1;
          return sendJson(res, 400, { msg: 'Invalid verification code' });
        }
        otp.consumed = true;
        if (type === 'signup') {
          user.confirmedAt = new Date().toISOString();
          if (!state.profiles.has(user.id)) {
            state.profiles.set(user.id, {
              id: user.id,
              username: user.username,
              watch_time_seconds: 0,
              songs_played_count: 0,
            });
          }
        }
        return sendJson(res, 200, issueSession(user));
      }

      if (p === '/auth/v1/token' && req.method === 'POST') {
        const grantType = u.searchParams.get('grant_type');
        if (grantType === 'password') {
          const email = String(body.email || '').trim().toLowerCase();
          const pw = String(body.password || '');
          const user = state.usersByEmail.get(email);
          if (!user || hashPw(pw, user.salt) !== user.pwHash) {
            return sendJson(res, 400, { error_description: 'Invalid login credentials' });
          }
          if (!user.confirmedAt) {
            return sendJson(res, 400, { error_description: 'Email not confirmed' });
          }
          return sendJson(res, 200, issueSession(user));
        }
        if (grantType === 'refresh_token') {
          const uid = state.refreshTokens.get(body.refresh_token);
          const user = uid ? state.usersById.get(uid) : null;
          if (!user) return sendJson(res, 400, { error_description: 'Invalid refresh token' });
          state.refreshTokens.delete(body.refresh_token);
          return sendJson(res, 200, issueSession(user));
        }
      }

      if (p === '/rest/v1/listener_preferences') return sendJson(res, 200, []);
      if (p === '/auth/v1/user') {
        const user = authUserFromReq(req);
        if (!user) return sendJson(res, 401, { msg: 'Unauthorized' });
        if (req.method === 'PUT' && body.password) {
          const salt = crypto.randomBytes(16).toString('hex');
          user.salt = salt;
          user.pwHash = hashPw(String(body.password), salt);
        }
        return sendJson(res, 200, {
          user: {
            id: user.id,
            email: user.email,
            user_metadata: { username: user.username },
          },
        });
      }

      if (p === '/auth/v1/logout' && req.method === 'POST') {
        const auth = req.headers.authorization || '';
        const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
        state.tokens.delete(token);
        return sendJson(res, 204, {});
      }

      // ---- DELETE ACCOUNT EDGE FUNCTION ----
      if (p === '/functions/v1/delete-account' && req.method === 'POST') {
        const user = authUserFromReq(req);
        if (!user) return sendJson(res, 401, { error: 'Unauthorized' });
        state.profiles.delete(user.id);
        state.usersById.delete(user.id);
        state.usersByEmail.delete(user.email);
        state.otpsByEmail.delete(user.email);
        for (const [k, v] of state.likes.entries()) {
          if (v.ownerId === user.id) state.likes.delete(k);
        }
        for (const [k, v] of state.playlists.entries()) {
          if (v.ownerId === user.id) state.playlists.delete(k);
        }
        for (const [t, uid] of state.tokens.entries()) {
          if (uid === user.id) state.tokens.delete(t);
        }
        return sendJson(res, 200, { deleted: true });
      }

      // ---- REST TABLES (RLS enforced strictly!) ----
      if (p === '/rest/v1/profiles') {
        const user = authUserFromReq(req);
        if (!user) return sendJson(res, 401, { message: 'JWT required' });
        const prof = state.profiles.get(user.id);
        if (req.method === 'GET') {
          const idParam = u.searchParams.get('id');
          if (idParam && idParam !== `eq.${user.id}`) {
            return sendJson(res, 200, null);
          }
          if (!prof) return sendJson(res, 200, null);
          return sendJson(res, 200, prof);
        }
        if (req.method === 'PATCH') {
          const nextUsername = String(body.username || '').trim();
          for (const other of state.profiles.values()) {
            if (
              other.id !== user.id &&
              other.username.toLowerCase() === nextUsername.toLowerCase()
            ) {
              return sendJson(res, 409, { message: 'duplicate key value (23505)' });
            }
          }
          const updated = { ...(prof || { id: user.id }), username: nextUsername };
          user.username = nextUsername;
          state.profiles.set(user.id, updated);
          return sendJson(res, 200, updated);
        }
      }

      if (p === '/rest/v1/playlists' && req.method === 'GET') {
        const user = authUserFromReq(req);
        if (!user) return sendJson(res, 401, { message: 'JWT required' });
        // Strict RLS: only rows where ownerId === authenticated user.id, ignoring client owner_id filters
        const requestedOwner = u.searchParams.get('owner_id');
        const rows = [];
        for (const pl of state.playlists.values()) {
          if (pl.ownerId !== user.id || pl.deletedAtMs) continue;
          if (requestedOwner && requestedOwner !== `eq.${user.id}`) continue;
          rows.push(pl);
        }
        return sendJson(res, 200, rows);
      }

      // ---- RPC ENDPOINTS ----
      if (p.startsWith('/rest/v1/rpc/') && req.method === 'POST') {
        const fn = p.slice('/rest/v1/rpc/'.length);

        if (fn === 'is_username_available') {
          const cand = String(body.p_username || body.candidate || '').trim().toLowerCase();
          if (!/^[a-z0-9_]{3,24}$/.test(cand)) return sendJson(res, 200, false);
          for (const prof of state.profiles.values()) {
            if (prof.username.toLowerCase() === cand) return sendJson(res, 200, false);
          }
          return sendJson(res, 200, true);
        }

        const user = authUserFromReq(req);
        if (!user) return sendJson(res, 401, { message: 'Authentication required' });

        if (state.failNextRpc && (state.failNextRpc === fn || state.failNextRpc === '*')) {
          state.failNextRpc = null;
          return sendJson(res, 503, { message: 'Simulated transient cloud failure' });
        }

        if (fn === 'ensure_profile') {
          const uname = String(body.p_username || '').trim();
          for (const other of state.profiles.values()) {
            if (other.id !== user.id && other.username.toLowerCase() === uname.toLowerCase()) {
              return sendJson(res, 409, { message: 'duplicate key value violates unique constraint (23505)' });
            }
          }
          const prof = state.profiles.get(user.id) || {
            id: user.id,
            username: uname,
            watch_time_seconds: 0,
            songs_played_count: 0,
          };
          state.profiles.set(user.id, prof);
          return sendJson(res, 200, prof);
        }

        if (fn === 'sync_like_mutation') {
          const mutId = `${user.id}::${body.p_mutation_id}`;
          if (state.appliedMutations.has(mutId)) return sendJson(res, 200, { applied: true, idempotent: true });
          const key = `${user.id}::${body.p_track_key}`;
          const existing = state.likes.get(key);
          const clientMs = Date.parse(body.p_client_ts || '') || Date.now();
          if (existing && clientMs < existing.updatedAtMs) {
            return sendJson(res, 200, {
              applied: false,
              staleRejected: true,
              conflict: 'stale_like_rejected',
            });
          }
          state.likes.set(key, {
            ownerId: user.id,
            trackKey: body.p_track_key,
            trackPayload: body.p_track_payload,
            likedAtMs: body.p_liked ? clientMs : existing?.likedAtMs || clientMs,
            updatedAtMs: clientMs,
            deletedAtMs: body.p_liked ? null : clientMs,
          });
          state.appliedMutations.add(mutId);
          return sendJson(res, 200, { applied: true });
        }

        if (fn === 'create_playlist_mutation') {
          const mutId = `${user.id}::${body.p_mutation_id}`;
          if (state.appliedMutations.has(mutId)) return sendJson(res, 200, { applied: true, idempotent: true });
          const plId = String(body.p_id || body.p_playlist_id);
          const key = `${user.id}::${plId}`;
          const clientMs = Date.parse(body.p_client_ts || '') || Date.now();
          const items = Array.isArray(body.p_tracks)
            ? body.p_tracks.map((t, i) => ({ trackKey: t.id, trackPayload: t, position: i }))
            : [];
          state.playlists.set(key, {
            ownerId: user.id,
            id: plId,
            title: String(body.p_title || 'Untitled'),
            description: String(body.p_description || ''),
            coverArt: body.p_artwork_url || items[0]?.trackPayload?.artworkUrl || null,
            createdAt: new Date(clientMs).toISOString(),
            updatedAtMs: clientMs,
            deletedAtMs: null,
            items,
          });
          state.appliedMutations.add(mutId);
          return sendJson(res, 200, { applied: true });
        }

        if (fn === 'rename_playlist_mutation') {
          const mutId = `${user.id}::${body.p_mutation_id}`;
          if (state.appliedMutations.has(mutId)) return sendJson(res, 200, { applied: true, idempotent: true });
          const pl = state.playlists.get(`${user.id}::${body.p_playlist_id}`);
          if (!pl || pl.deletedAtMs) {
            return sendJson(res, 404, { message: 'Playlist not found for owner' });
          }
          const expectedMs = body.p_expected_updated_at ? Date.parse(body.p_expected_updated_at) : null;
          if (expectedMs && pl.updatedAtMs > expectedMs) {
            return sendJson(res, 200, { applied: false, staleRejected: true, conflict: 'stale_rename' });
          }
          pl.title = String(body.p_title || pl.title);
          if (body.p_description !== undefined) pl.description = String(body.p_description || '');
          pl.updatedAtMs = Math.max(Date.now(), pl.updatedAtMs + 1);
          state.appliedMutations.add(mutId);
          return sendJson(res, 200, { applied: true });
        }

        if (fn === 'delete_playlist_mutation') {
          const mutId = `${user.id}::${body.p_mutation_id}`;
          if (state.appliedMutations.has(mutId)) return sendJson(res, 200, { applied: true, idempotent: true });
          const pl = state.playlists.get(`${user.id}::${body.p_playlist_id}`);
          if (pl) {
            pl.deletedAtMs = Date.now();
            pl.updatedAtMs = pl.deletedAtMs;
          }
          state.appliedMutations.add(mutId);
          return sendJson(res, 200, { applied: true });
        }

        if (fn === 'add_playlist_track_mutation') {
          const mutId = `${user.id}::${body.p_mutation_id}`;
          if (state.appliedMutations.has(mutId)) return sendJson(res, 200, { applied: true, idempotent: true });
          const pl = state.playlists.get(`${user.id}::${body.p_playlist_id}`);
          if (!pl || pl.deletedAtMs) return sendJson(res, 200, { applied: false, conflict: 'playlist_deleted' });
          if (!pl.items.some((it) => it.trackKey === body.p_track_key)) {
            pl.items.push({
              trackKey: body.p_track_key,
              trackPayload: body.p_track_payload,
              position: pl.items.length,
            });
            pl.updatedAtMs = Date.now();
          }
          state.appliedMutations.add(mutId);
          return sendJson(res, 200, { applied: true });
        }

        if (fn === 'remove_playlist_track_mutation') {
          const mutId = `${user.id}::${body.p_mutation_id}`;
          if (state.appliedMutations.has(mutId)) return sendJson(res, 200, { applied: true, idempotent: true });
          const pl = state.playlists.get(`${user.id}::${body.p_playlist_id}`);
          if (pl && !pl.deletedAtMs) {
            pl.items = pl.items
              .filter((it) => it.trackKey !== body.p_track_key)
              .map((it, i) => ({ ...it, position: i }));
            pl.updatedAtMs = Date.now();
          }
          state.appliedMutations.add(mutId);
          return sendJson(res, 200, { applied: true });
        }

        if (fn === 'reorder_playlist_items') {
          const mutId = `${user.id}::${body.p_mutation_id}`;
          if (state.appliedMutations.has(mutId)) return sendJson(res, 200, { applied: true, idempotent: true });
          const pl = state.playlists.get(`${user.id}::${body.p_playlist_id}`);
          if (!pl || pl.deletedAtMs) return sendJson(res, 200, { applied: false, staleRejected: true });
          const expectedMs = body.p_expected_updated_at ? Date.parse(body.p_expected_updated_at) : null;
          if (expectedMs && pl.updatedAtMs > expectedMs) {
            return sendJson(res, 200, { applied: false, staleRejected: true, conflict: 'stale_reorder' });
          }
          const order = Array.isArray(body.p_ordered_track_keys) ? body.p_ordered_track_keys : [];
          const byKey = new Map(pl.items.map((it) => [it.trackKey, it]));
          const reordered = [];
          for (const k of order) {
            if (byKey.has(k)) {
              reordered.push({ ...byKey.get(k), position: reordered.length });
              byKey.delete(k);
            }
          }
          for (const leftover of byKey.values()) {
            reordered.push({ ...leftover, position: reordered.length });
          }
          pl.items = reordered;
          pl.updatedAtMs = Date.now();
          state.appliedMutations.add(mutId);
          return sendJson(res, 200, { applied: true });
        }

        if (fn === 'import_local_library') {
          const mutId = `${user.id}::${body.p_mutation_id}`;
          if (state.appliedMutations.has(mutId)) {
            return sendJson(res, 200, { importedLikes: 0, importedPlaylists: 0, idempotent: true });
          }
          let importedLikes = 0;
          let importedPlaylists = 0;
          const likesArr = Array.isArray(body.p_likes) ? body.p_likes : [];
          for (const t of likesArr) {
            const key = `${user.id}::${t.id}`;
            if (!state.likes.has(key) || state.likes.get(key).deletedAtMs) {
              state.likes.set(key, {
                ownerId: user.id,
                trackKey: t.id,
                trackPayload: t,
                likedAtMs: Date.now(),
                updatedAtMs: Date.now(),
                deletedAtMs: null,
              });
              importedLikes += 1;
            }
          }
          const plArr = Array.isArray(body.p_playlists) ? body.p_playlists : [];
          for (const pl of plArr) {
            const key = `${user.id}::${pl.id}`;
            if (!state.playlists.has(key)) {
              const items = Array.isArray(pl.tracks)
                ? pl.tracks.map((t, idx) => ({ trackKey: t.id, trackPayload: t, position: idx }))
                : [];
              state.playlists.set(key, {
                ownerId: user.id,
                id: pl.id,
                title: pl.title,
                description: pl.description || '',
                coverArt: pl.coverArt || items[0]?.trackPayload?.artworkUrl || null,
                createdAt: new Date().toISOString(),
                updatedAtMs: Date.now(),
                deletedAtMs: null,
                items,
              });
              importedPlaylists += 1;
            }
          }
          state.appliedMutations.add(mutId);
          return sendJson(res, 200, { importedLikes, importedPlaylists });
        }

        if (fn === 'get_cloud_library') {
          const activeLikes = [];
          for (const l of state.likes.values()) {
            if (l.ownerId === user.id && !l.deletedAtMs) {
              activeLikes.push(l);
            }
          }
          activeLikes.sort((a, b) => b.likedAtMs - a.likedAtMs);

          const activePlaylists = [];
          for (const pl of state.playlists.values()) {
            if (pl.ownerId === user.id && !pl.deletedAtMs) {
              const sortedItems = [...pl.items].sort((a, b) => a.position - b.position);
              activePlaylists.push({
                id: pl.id,
                title: pl.title,
                description: pl.description,
                coverArt: pl.coverArt,
                createdAt: pl.createdAt,
                updatedAt: new Date(pl.updatedAtMs).toISOString(),
                tracks: sortedItems.map((it) => it.trackPayload),
              });
            }
          }
          activePlaylists.sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
          return sendJson(res, 200, {
            likes: activeLikes.map((l) => l.trackPayload),
            playlists: activePlaylists,
          });
        }
      }

      return sendJson(res, 404, { message: `Unhandled endpoint: ${req.method} ${p}` });
    });
  });

  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({
        server,
        url: `http://127.0.0.1:${addr.port}`,
        state,
      });
    });
  });
}

function makeTestTracks(frontUrl) {
  return [
    {
      id: 'official:e2e-1',
      provider: 'official',
      providerTrackId: 'e2e-1',
      title: 'Midnight Telemetry',
      artistName: 'Halsey & G-Eazy',
      albumName: 'Live Route',
      duration: 2,
      streamFormat: 'wav',
      license: '',
      explicit: false,
      streamUrl: new URL('test-audio/bg-1.wav', frontUrl).href,
      artworkUrl: new URL('icon-192.png', frontUrl).href,
    },
    {
      id: 'official:e2e-2',
      provider: 'official',
      providerTrackId: 'e2e-2',
      title: 'Copacabana Signal',
      artistName: 'Charlie Puth',
      albumName: 'Voicenotes',
      duration: 3,
      streamFormat: 'wav',
      license: '',
      explicit: false,
      streamUrl: new URL('test-audio/bg-2.wav', frontUrl).href,
      artworkUrl: new URL('icon-192.png', frontUrl).href,
    },
    {
      id: 'official:e2e-3',
      provider: 'official',
      providerTrackId: 'e2e-3',
      title: 'Marina Bay Lights',
      artistName: 'Sean Paul',
      albumName: 'Mad Love',
      duration: 2,
      streamFormat: 'wav',
      license: '',
      explicit: false,
      streamUrl: new URL('test-audio/bg-1.wav', frontUrl).href,
      artworkUrl: new URL('icon-192.png', frontUrl).href,
    },
  ];
}

async function setupContextRoutes(context, supaConfig) {
  await context.addInitScript((cfg) => {
    window.__WL_SUPABASE_CONFIG__ = cfg;
  }, supaConfig);

  await context.route('https://**',route=>route.abort());
  await context.route('https://api.github.com/**', (route) => {
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: '[]',
    });
  });

  await context.route('https://lrclib.net/**', (route) => {
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        syncedLyrics: [
          '[00:00.10] Midnight Telemetry across Marina Bay',
          '[00:00.80] Said, "Be true," I swear I will try',
          '[00:01.40] Speeding up the PCH down the live route',
          '[00:02.00] Holding onto you so tight in Copacabana',
        ].join('\n'),
        plainLyrics: 'Midnight Telemetry\nSaid, "Be true"\nSpeeding up the PCH\nHolding onto you',
      }),
    });
  });
}

(async () => {
  const front = await startStaticFrontendServer();
  const supa = await startLocalSupabaseMockServer();
  const supaCfg = { url: supa.url, anonKey: 'wl-local-test-anon-key' };
  const tracks = makeTestTracks(front.url);
  const chromePath = process.env.CHROME_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
  const browser = await chromium.launch({
    headless: true,
    ...(fs.existsSync(chromePath) ? { executablePath: chromePath } : {}),
  });

  try {
    // =========================================================================
    // 1. Signup, Wrong/Expired/Resend/Valid OTP, Local Import Fail & Safe Retry
    // =========================================================================
    console.log('1. Testing signup with username + wrong/expired/resend/valid OTP...');
    const ctxA = await browser.newContext();
    await setupContextRoutes(ctxA, supaCfg);
    const pageA = await ctxA.newPage();

    // Seed local guest library BEFORE signing up so we verify safe local import
    await pageA.goto(front.url, { waitUntil: 'networkidle' });
    await pageA.evaluate((seeded) => {
      localStorage.setItem('wavelength_liked_tracks_full', JSON.stringify([seeded[0]]));
      localStorage.setItem(
        'wavelength_user_playlists',
        JSON.stringify([
          {
            id: 'pl-guest-init',
            title: 'Guest Roadmix',
            description: 'Offline seed',
            tracks: [seeded[0], seeded[1]],
            createdAt: Date.now(),
          },
        ]),
      );
    }, tracks);

    await pageA.goto(new URL('register/', front.url).href, { waitUntil: 'networkidle' });
    await pageA.getByLabel('Username').fill('alice_wave');
    await pageA.getByText('@alice_wave is available').waitFor();
    await pageA.getByLabel('Email address').fill('alice@wavelength.test');
    await pageA.getByLabel('Password',{exact:true}).fill('StrongPass123!');
    await pageA.getByRole('button', { name: /Send Verification Code/ }).click();
    await pageA.getByLabel('Email Verification Code').waitFor();

    // Incorrect OTP check
    const firstOtp = supa.state.lastIssuedOtp('alice@wavelength.test');
    assert(firstOtp && firstOtp.length === 6, 'Server must generate 6-digit OTP');
    const wrongOtp = firstOtp === '000000' ? '111111' : '000000';
    await pageA.getByLabel('Email Verification Code').fill(wrongOtp);
    await pageA.getByRole('button', { name: /Verify & Create Account/ }).click();
    await pageA.getByRole('alert').filter({ hasText: /Invalid/i }).waitFor();
    await pageA.getByText(/Attempts remaining: 4 \/ 5/).waitFor();

    // Expired OTP check + Resend invalidating old OTP
    supa.state.expireOtp('alice@wavelength.test');
    supa.state.resetResendCooldown('alice@wavelength.test');
    await pageA.getByLabel('Email Verification Code').fill(firstOtp);
    await pageA.getByRole('button', { name: /Verify & Create Account/ }).click();
    await pageA.getByRole('alert').filter({ hasText: /expired/i }).waitFor();

    // Force resend & confirm fresh OTP works while old OTP would not
    await pageA.getByRole('button', { name: 'Resend OTP' }).click();
    await pageA.getByText(/A fresh 6-digit OTP/).waitFor();
    const secondOtp = supa.state.lastIssuedOtp('alice@wavelength.test');
    assert.notEqual(secondOtp, firstOtp, 'Resend must issue fresh single-use OTP');

    await pageA.getByLabel('Email Verification Code').fill(secondOtp);
    await pageA.getByRole('button', { name: /Verify & Create Account/ }).click();
    await pageA.waitForURL(url=>url.pathname.replace(/\/$/,'') === '/Spotify-Craft');
    console.log('   ✓ Signup OTP lifecycle passed');

    // =========================================================================
    // 2. Local Import Interrupted Failure + Safe Idempotent Retry + Cloud Ops
    // =========================================================================
    console.log('2. Testing interrupted local import recovery, rename, reorder & likes...');
    await pageA.goto(new URL('library/', front.url).href, { waitUntil: 'networkidle' });
    await pageA.getByText('Import device library into @alice_wave').waitFor();

    // Simulate network/server failure on first import attempt
    supa.state.failNextRpc = 'import_local_library';
    await pageA.getByRole('button', { name: 'Import Local Library' }).click();
    await pageA.getByRole('button', { name: 'Retry Import' }).waitFor();
    await pageA.getByText(/Simulated transient cloud failure|Import interrupted/).first().waitFor();
    await pageA.getByRole('button', { name: 'Retry Import' }).click();
    await pageA.getByText('Guest Roadmix').first().waitFor();

    // Ensure duplicate mutation retry with identical mutationId produces zero duplicate tracks
    await pageA.waitForFunction(() =>
      Boolean(Object.keys(localStorage).find((k) => k.endsWith('-auth-token'))),
    );
    await pageA.evaluate(async ([cfg, t, firstPlId]) => {
      const tokenKey = Object.keys(localStorage).find((k) => k.endsWith('-auth-token'));
      const raw = tokenKey ? localStorage.getItem(tokenKey) : null;
      const sess = raw ? JSON.parse(raw) : {};
      const jwt = sess.access_token || sess?.currentSession?.access_token || '';
      const body = {
        p_playlist_id: firstPlId,
        p_track_key: t.id,
        p_provider: t.provider,
        p_provider_track_id: t.providerTrackId,
        p_track_payload: t,
        p_client_ts: new Date().toISOString(),
        p_mutation_id: 'dup-retry-check-1',
      };
      for (let i = 0; i < 2; i++) {
        await fetch(`${cfg.url}/rest/v1/rpc/add_playlist_track_mutation`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            apikey: cfg.anonKey,
            Authorization: `Bearer ${jwt}`,
          },
          body: JSON.stringify(body),
        });
      }
    }, [supaCfg, tracks[2], 'pl-guest-init']);

    await pageA.goto(new URL('playlist/?id=pl-guest-init', front.url).href, { waitUntil: 'networkidle' });
    await pageA.getByText('Marina Bay Lights').waitFor();
    assert.equal(
      await pageA.locator('ol li').count(),
      3,
      'Duplicate mutation retry must keep exactly 3 tracks without duplicates',
    );

    // Rename & Reorder
    await pageA.getByRole('button', { name: 'Rename playlist' }).click();
    await pageA.getByLabel('Playlist name').fill('Alice Cloud Mix');
    await pageA.getByRole('button', { name: 'Save name' }).click();
    await pageA.getByRole('heading', { name: 'Alice Cloud Mix' }).waitFor();

    await pageA.getByRole('button', { name: 'Move up Marina Bay Lights' }).click();
    await pageA.waitForTimeout(250);
    const secondTitleA = await pageA.locator('ol li strong').nth(1).textContent();
    assert.equal(secondTitleA?.trim(), 'Marina Bay Lights', 'Reorder must move 3rd track to 2nd position');
    console.log('   ✓ Import retry, duplicate-safe add, rename, reorder passed');

    // =========================================================================
    // 3. Second Device Sync, Stale Write Protection & Clean Install Restore
    // =========================================================================
    console.log('3. Verifying 2nd browser profile sync, stale write defense & clean reinstall...');
    const ctxDevice2 = await browser.newContext();
    await setupContextRoutes(ctxDevice2, supaCfg);
    const pageDev2 = await ctxDevice2.newPage();

    await pageDev2.goto(new URL('login/', front.url).href, { waitUntil: 'networkidle' });
    await pageDev2.getByLabel('Email address').fill('alice@wavelength.test');
    await pageDev2.getByLabel('Password',{exact:true}).fill('StrongPass123!');
    await pageDev2.getByRole('button', { name: 'Log In' }).click();
    await pageDev2.waitForURL(url=>url.pathname.replace(/\/$/,'') === '/Spotify-Craft');

    await pageDev2.goto(new URL('playlist/?id=pl-guest-init', front.url).href, { waitUntil: 'networkidle' });
    await pageDev2.getByRole('heading', { name: 'Alice Cloud Mix' }).waitFor();
    const dev2Order = await pageDev2.locator('ol li strong').allTextContents();
    assert.deepEqual(
      dev2Order.map((s) => s.trim()),
      ['Midnight Telemetry', 'Marina Bay Lights', 'Copacabana Signal'],
      '2nd device must restore identical ordered playlist without overwriting cloud',
    );

    // Simulate stale like resurrection attempt from old timestamp BEFORE deleting/unliking
    await pageDev2.getByRole('button', { name: 'Remove Copacabana Signal', exact: true }).click();
    await pageDev2.waitForTimeout(200);
    const staleResp = await pageA.evaluate(async ([cfg, t]) => {
      const tokenKey = Object.keys(localStorage).find((k) => k.endsWith('-auth-token'));
      const sess = JSON.parse(localStorage.getItem(tokenKey));
      const res = await fetch(`${cfg.url}/rest/v1/rpc/sync_like_mutation`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: cfg.anonKey,
          Authorization: `Bearer ${sess.access_token}`,
        },
        body: JSON.stringify({
          p_track_key: t.id,
          p_provider: t.provider,
          p_provider_track_id: t.providerTrackId,
          p_track_payload: t,
          p_liked: false,
          p_client_ts: new Date(Date.now() - 3600_000).toISOString(),
          p_mutation_id: 'stale-unlike-check',
        }),
      });
      return res.json();
    }, [supaCfg, tracks[0]]);
    assert.equal(staleResp.staleRejected, true, 'Stale offline mutation must not overwrite newer state');

    // Clean Reinstall check in Device 2 (clear localStorage + reload + login)
    await pageDev2.evaluate(() => localStorage.clear());
    await pageDev2.goto(new URL('login/', front.url).href, { waitUntil: 'networkidle' });
    await pageDev2.getByLabel('Email address').fill('alice@wavelength.test');
    await pageDev2.getByLabel('Password',{exact:true}).fill('StrongPass123!');
    await pageDev2.getByRole('button', { name: 'Log In' }).click();
    await pageDev2.waitForURL(url=>url.pathname.replace(/\/$/,'') === '/Spotify-Craft');
    await pageDev2.goto(new URL('playlist/?id=pl-guest-init', front.url).href, { waitUntil: 'networkidle' });
    const restoredOrder = await pageDev2.locator('ol li strong').allTextContents();
    assert.deepEqual(
      restoredOrder.map((s) => s.trim()),
      ['Midnight Telemetry', 'Marina Bay Lights'],
      'Clean reinstall sign-in must restore exact cloud state',
    );
    await ctxDevice2.close();
    console.log('   ✓ Multi-device restore, stale write defense & clean reinstall passed');

    // =========================================================================
    // 4. Sign-out Privacy, Account B Cross-Account Isolation & Password Reset
    // =========================================================================
    console.log('4. Testing sign-out cache isolation, Account B isolation & password reset...');
    await pageA.evaluate(() => {
      // Sign out cleanly via auth modal
    });
    await pageA.getByTitle(/alice_wave/i).first().click();
    const aliceAccessTokenBeforeSignOut = await pageA.evaluate(() => {
      const k = Object.keys(localStorage).find((x) => x.endsWith('-auth-token'));
      return k ? JSON.parse(localStorage.getItem(k)).access_token : null;
    });
    await pageA.getByRole('button', { name: /Sign out/ }).click();
    await pageA.getByRole('button', { name: 'Log In',exact:true }).waitFor();
    const scopedKeysRemaining = await pageA.evaluate(() =>
      Object.keys(localStorage).filter(
        (k) => k.startsWith('wl_cloud_') || k.startsWith('wl_sync_outbox:'),
      ),
    );
    assert.equal(scopedKeysRemaining.length, 0, 'Sign-out must keep previous account cache private');

    // Register Account B
    await pageA.goto(new URL('register/', front.url).href, { waitUntil: 'networkidle' });
    await pageA.getByLabel('Username').fill('bob_hires');
    await pageA.getByLabel('Email address').fill('bob@wavelength.test');
    await pageA.getByLabel('Password',{exact:true}).fill('BobInitial123!');
    await pageA.getByRole('button', { name: /Send Verification Code/ }).click();
    await pageA.getByLabel('Email Verification Code').waitFor();
    await pageA.getByLabel('Email Verification Code').fill(supa.state.lastIssuedOtp('bob@wavelength.test'));
    await pageA.getByRole('button', { name: /Verify & Create Account/ }).click();
    await pageA.waitForURL(url=>url.pathname.replace(/\/$/,'') === '/Spotify-Craft');
    await pageA.getByTitle(/bob_hires/i).first().waitFor();

    // Cross-account access test: Account B attempts to read or mutate Account A's playlist
    const crossAccountAttempt = await pageA.evaluate(async (cfg) => {
      const k = Object.keys(localStorage).find((x) => x.endsWith('-auth-token'));
      const bobJwt = k ? JSON.parse(localStorage.getItem(k)).access_token : '';
      const readRes = await fetch(`${cfg.url}/rest/v1/playlists?id=eq.pl-guest-init`, {
        headers: { apikey: cfg.anonKey, Authorization: `Bearer ${bobJwt}` },
      });
      const readRows = await readRes.json();
      const mutateRes = await fetch(`${cfg.url}/rest/v1/rpc/rename_playlist_mutation`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: cfg.anonKey,
          Authorization: `Bearer ${bobJwt}`,
        },
        body: JSON.stringify({
          p_playlist_id: 'pl-guest-init',
          p_title: 'Pwned Title',
          p_mutation_id: 'bob-attack-1',
        }),
      });
      return {
        readStatus: readRes.status,
        readCount: Array.isArray(readRows) ? readRows.length : readRows,
        mutateStatus: mutateRes.status,
      };
    }, supaCfg);
    assert.equal(crossAccountAttempt.readStatus, 200, 'RLS filtered read must return 200 empty array');
    assert.equal(crossAccountAttempt.readCount, 0, 'Account B must receive 0 playlists owned by Account A');
    assert.equal(crossAccountAttempt.mutateStatus, 404, 'Account B must be blocked from mutating Account A playlist');

    // Sign out Bob & test Password Reset OTP flow
    await pageA.getByTitle(/bob_hires/i).first().click();
    await pageA.getByRole('button', { name: /Sign out/ }).click();
    await pageA.getByRole('button', { name: 'Log In',exact:true }).waitFor();
    await pageA.goto(new URL('login/', front.url).href, { waitUntil: 'networkidle' });
    await pageA.getByRole('button', { name: 'Forgot password?' }).click();
    await pageA.getByLabel('Account Email').fill('bob@wavelength.test');
    await pageA.getByRole('button', { name: 'Send Reset OTP' }).click();
    await pageA.getByLabel('Reset OTP Code').waitFor();
    await pageA.getByLabel('Reset OTP Code').fill(supa.state.lastIssuedOtp('bob@wavelength.test'));
    await pageA.getByLabel('New Password',{exact:true}).fill('BobResetPass99!');
    await pageA.getByRole('button', { name: 'Reset Password & Log In' }).click();
    await pageA.waitForURL(url=>url.pathname.replace(/\/$/,'') === '/Spotify-Craft');
    await pageA.getByTitle(/bob_hires/i).first().waitFor();

    // Sign back into Alice & test Account Deletion
    await pageA.getByTitle(/bob_hires/i).first().click();
    await pageA.getByRole('button', { name: /Sign out/ }).click();
    await pageA.getByRole('button', { name: 'Log In',exact:true }).waitFor();
    await pageA.goto(new URL('login/', front.url).href, { waitUntil: 'networkidle' });
    await pageA.getByLabel('Email address').fill('alice@wavelength.test');
    await pageA.getByLabel('Password',{exact:true}).fill('StrongPass123!');
    await pageA.getByRole('button', { name: 'Log In' }).click();
    await pageA.waitForURL(url=>url.pathname.replace(/\/$/,'') === '/Spotify-Craft');
    await pageA.getByTitle(/alice_wave/i).first().click();
    await pageA.getByRole('button', { name: 'Delete Account' }).click();
    await pageA.getByLabel('Confirm account deletion').fill('alice_wave');
    await pageA.getByRole('button', { name: 'Confirm Delete' }).click();
    await pageA.getByText(/permanently deleted/i).waitFor();
    assert(!aliceAccessTokenBeforeSignOut || !supa.state.usersByEmail.has('alice@wavelength.test'));
    console.log('   ✓ Sign-out privacy, Account A/B isolation, password reset & delete account passed');

    // =========================================================================
    // 5. Verci Conversations & Native Design + Background Playback with Wave BG
    // =========================================================================
    console.log('5. Verifying Verci Conversations, Native Design & background tab next-track audio...');
    // The deleted account must not retain access. Sign back into B and use
    // the explicit device import flow for the two synthetic tracks.
    await pageA.getByLabel('Email address').fill('bob@wavelength.test');
    await pageA.getByLabel('Password',{exact:true}).fill('BobResetPass99!');
    await pageA.getByRole('button', {name:'Log In',exact:true}).click();
    await pageA.getByTitle(/bob_hires/i).first().waitFor();
    await pageA.evaluate((frontHref) => {
      const localTracks = [
        {
          id: 'offline-verci-1',
          provider: 'upload',
          providerTrackId: 'verci-1',
          title: 'Midnight Telemetry',
          artistName: 'Halsey & G-Eazy',
          albumName: 'Live Route',
          duration: 12,
          streamFormat: 'wav',
          license: '',
          explicit: false,
          streamUrl: new URL('test-audio/bg-1.wav', frontHref).href,
          artworkUrl: new URL('icon-192.png', frontHref).href,
        },
        {
          id: 'offline-verci-2',
          provider: 'upload',
          providerTrackId: 'verci-2',
          title: 'Copacabana Signal',
          artistName: 'Charlie Puth',
          albumName: 'Voicenotes',
          duration: 12,
          streamFormat: 'wav',
          license: '',
          explicit: false,
          streamUrl: new URL('test-audio/bg-2.wav', frontHref).href,
          artworkUrl: new URL('icon-192.png', frontHref).href,
        },
      ];
      localStorage.setItem(
        'wavelength_user_playlists',
        JSON.stringify([
          {
            id: 'verci-e2e-pl',
            title: 'Verci Stage Check',
            tracks: localTracks,
            createdAt: Date.now(),
          },
        ]),
      );
    }, front.url);
    await pageA.goto(new URL('library/',front.url).href);
    await pageA.getByRole('button',{name:'Import Local Library'}).click();
    await pageA.getByText('Verci Stage Check').first().waitFor();
    await pageA.goto(new URL('playlist/?id=verci-e2e-pl', front.url).href, { waitUntil: 'networkidle' });
    await pageA.locator('main').getByRole('button', { name: 'Play playlist', exact: true }).click();
    await pageA.waitForFunction(() => Boolean(document.querySelector('audio')?.currentSrc));

    // Confirm --wl-art background variable on #main-content is applied
    await pageA.waitForFunction(
      () => {
        const el = document.getElementById('main-content');
        return Boolean(el && el.style.getPropertyValue('--wl-art').trim().length > 0);
      },
      null,
      { timeout: 10000 },
    );
    const hasArtVar = await pageA.evaluate(() => {
      const el = document.getElementById('main-content');
      return Boolean(el && el.style.getPropertyValue('--wl-art').trim().length > 0);
    });
    assert(hasArtVar, 'Visual wavelength background (--wl-art) must remain active');

    // Open Conversations via Chat quick button (starts with Lockscreen Backdrop & Dock active)
    await pageA.getByRole('button', { name: 'Chat', exact: true }).click();
    await pageA.getByText(/Midnight Telemetry across Marina Bay|Synced conversation lyrics/i).waitFor();
    await pageA.getByLabel('Lockscreen player dock').waitFor();

    // Open Studio menu inside Verci & toggle Lockscreen Backdrop & Dock off -> pure black OLED -> back on
    await pageA.getByRole('button', { name: 'conversations', exact: true }).click();
    await pageA.getByText('Lockscreen Backdrop & Dock').click();
    await pageA.getByLabel('Lockscreen player dock').waitFor({ state: 'detached' });
    await pageA.getByText('Lockscreen Backdrop & Dock').click();
    await pageA.getByLabel('Lockscreen player dock').waitFor();

    // Switch to Native Design Money inside the open Studio menu
    await pageA.getByRole('button', { name: /Native Design Money/i }).click();
    await pageA.getByText(/Wallet Pay|Cash/i).first().waitFor();

    // Seek close to end of bg-1 while still on Verci + --wl-art, then switch away so bgPage is in front
    await pageA.evaluate(() => {
      const el = document.querySelector('audio');
      if (el && Number.isFinite(el.duration) && el.duration > 1.5) {
        el.currentTime = el.duration - 0.8;
      }
    });
    const bgPage = await ctxA.newPage();
    await bgPage.bringToFront();
    try {
      await pageA.waitForFunction(
        () => {
          const el = document.querySelector('audio');
          return Boolean(el && el.currentSrc.includes('bg-2.wav') && !el.paused);
        },
        null,
        { timeout: 10000 },
      );
    } catch (err) {
      const snap = await pageA.evaluate(() => {
        const el = document.querySelector('audio');
        return el
          ? {
              src: el.currentSrc,
              t: el.currentTime,
              d: el.duration,
              p: el.paused,
              e: el.ended,
              vis: document.visibilityState,
            }
          : null;
      });
      throw new Error(`Background advance check failed: ${JSON.stringify(snap)}; inner=${err.message}`);
    }
    await bgPage.close();
    await pageA.bringToFront();

    // Exit Verci cleanly via Exit button and confirm playback stays intact on underlying route
    await pageA.getByTitle('Exit Verci Mode (Esc)').click();
    await pageA.getByTitle('Exit Verci Mode (Esc)').waitFor({ state: 'detached' });
    assert.match(pageA.url(), /\/playlist\/?\?id=verci-e2e-pl/);
    console.log('   ✓ Conversations, Native Design, Lockscreen Dock, Exit & background audio passed');

    await ctxA.close();
    console.log('\nALL WEB E2E ACCOUNT, CLOUD LIBRARY & VERCI CHECKS PASSED');
  } finally {
    await browser.close();
    front.server.close();
    supa.server.close();
  }
})();
