// A fresh in-memory PostgreSQL instance. Only the Supabase role/identity plumbing is stubbed.
const { PGlite } = require('@electric-sql/pglite');
const { pgcrypto } = require('@electric-sql/pglite/contrib/pgcrypto');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const a = '00000000-0000-4000-8000-000000000001';
const b = '00000000-0000-4000-8000-000000000002';

async function run() {
  const db = new PGlite({ extensions: { pgcrypto } });
  try {
    const sql = (text) => db.exec(text);
    const value = async (text) => Object.values((await db.query(text)).rows[0])[0];
    await sql(`CREATE ROLE anon; CREATE ROLE authenticated;
      CREATE SCHEMA auth; CREATE TABLE auth.users(id uuid primary key);
      CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
        $$ SELECT current_setting('request.jwt.claim.sub',true)::uuid $$;
      GRANT USAGE ON SCHEMA auth TO authenticated, anon;
      INSERT INTO auth.users VALUES ('${a}'), ('${b}');`);
    for (const file of fs
      .readdirSync('supabase/migrations')
      .filter((f) => f.endsWith('.sql'))
      .sort()) {
      await sql(fs.readFileSync('supabase/migrations/' + file, 'utf8'));
      if (process.argv.includes('--baseline')) break;
    }
    await sql('SET ROLE anon');
    await assert.rejects(sql('SELECT * FROM public.playlists'), { code: '42501' });
    await assert.rejects(sql('SELECT public.get_cloud_library()'), { code: '42501' });
    const login = (uid) => sql(`SET ROLE authenticated; SET request.jwt.claim.sub = '${uid}'`);
    const add =
      "SELECT add_playlist_track_mutation('mix','local:1','local','1','{\"id\":\"local:1\"}',now(),'add')";
    for (const [uid, name] of [
      [a, 'first'],
      [b, 'second'],
    ]) {
      await login(uid);
      assert.equal(await value('SELECT count(*)::int FROM playlists'), 0);
      await sql(`SELECT ensure_profile('${name}');
        SELECT create_playlist_mutation('mix','${name}',null,null,'[]',now(),'create');
        SELECT sync_like_mutation('local:1','local','1','{"id":"local:1"}',true,now(),'like');
        SELECT sync_like_mutation('local:2','local','2','{"id":"local:2"}',true,now(),'like2');`);
      await sql(add);
      await sql(add);
      assert.equal(await value('SELECT count(*)::int FROM playlist_items'), 1);
      await sql(`INSERT INTO listener_preferences(owner_id,settings) VALUES ('${uid}', '{"theme":"dark"}')`);
      await sql(`SELECT patch_listener_preferences('${uid}', '{"repeat":"all"}')`);
      assert.deepEqual(await value('SELECT settings FROM listener_preferences'), {
        theme: 'dark',
        repeat: 'all',
      });
      const lib = await value('SELECT get_cloud_library()');
      assert.equal(lib.playlists[0].title, name);
      assert.equal(lib.likes.length, 2);
      assert.equal(lib.profile.id, uid);
    }
    for (const table of [
      'likes',
      'playlists',
      'playlist_items',
      'sync_mutations',
      'listener_preferences',
      'profiles',
    ]) {
      const key = table === 'profiles' ? 'id' : 'owner_id';
      assert.equal(await value(`SELECT count(*)::int FROM ${table} WHERE ${key}='${a}'`), 0);
      assert.equal((await db.query(`DELETE FROM ${table} WHERE ${key}='${a}' returning *`)).rows.length, 0);
    }
    await assert.rejects(sql(`INSERT INTO playlists(id,owner_id,title) VALUES ('other','${a}','other')`), {
      code: '42501',
    });
    await assert.rejects(sql(`UPDATE listener_preferences SET owner_id='${a}'`), { code: '42501' });
    await login(a);
    assert.equal(await value('SELECT title FROM playlists'), 'first');
    assert.equal(
      (await value("SELECT rename_playlist_mutation('mix','old',null,now(),'2000-01-01','old')")).conflict,
      'stale_version',
    );
    await sql(`RESET ROLE; DELETE FROM auth.users WHERE id='${a}'`);
    for (const table of ['likes', 'playlists', 'playlist_items', 'listener_preferences', 'sync_mutations'])
      assert.equal(await value(`SELECT count(*)::int FROM ${table} WHERE owner_id='${a}'`), 0);
    await login(b);
    assert.equal(await value('SELECT title FROM playlists'), 'second');
    console.log('PostgreSQL owner policies, replay, stale edit and account cascade passed');
  } finally {
    await db.close();
  }
}
run().catch((e) => {
  console.error(e.message, e.code, e.where);
  process.exitCode = 1;
});
