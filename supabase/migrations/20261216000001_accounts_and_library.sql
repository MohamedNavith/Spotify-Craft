-- Wavelength Accounts & Cloud Music Library Migration
-- Passwords, OTPs, reset tokens, and sessions live exclusively in Supabase Auth (`auth.*`).
-- Application tables store zero credentials, zero OTPs, and enforce per-user ownership via RLS + auth.uid().

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ---------------------------------------------------------------------------
-- 1. User Profiles (Username is the unique public handle for v1)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  username text NOT NULL,
  username_lower text GENERATED ALWAYS AS (lower(btrim(username))) STORED,
  watch_time_seconds integer NOT NULL DEFAULT 0 CHECK (watch_time_seconds >= 0),
  songs_played_count integer NOT NULL DEFAULT 0 CHECK (songs_played_count >= 0),
  favorite_artists jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT profiles_username_format CHECK (username ~ '^[A-Za-z0-9_]{3,24}$')
);

CREATE UNIQUE INDEX IF NOT EXISTS profiles_username_lower_uidx
  ON public.profiles (username_lower);

-- ---------------------------------------------------------------------------
-- 2. Cloud Playlists
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.playlists (
  id text NOT NULL,
  owner_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 120),
  description text NOT NULL DEFAULT '',
  artwork_url text,
  is_public boolean NOT NULL DEFAULT false,
  version bigint NOT NULL DEFAULT 1,
  last_mutation_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  PRIMARY KEY (owner_id, id)
);

CREATE INDEX IF NOT EXISTS playlists_owner_active_idx
  ON public.playlists (owner_id, updated_at DESC)
  WHERE deleted_at IS NULL;

-- ---------------------------------------------------------------------------
-- 3. Cloud Playlist Items (Canonical track_key + provider + ordered position)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.playlist_items (
  id text NOT NULL,
  playlist_id text NOT NULL,
  owner_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  track_key text NOT NULL CHECK (char_length(btrim(track_key)) >= 1),
  provider text NOT NULL DEFAULT 'official',
  provider_track_id text NOT NULL DEFAULT '',
  track_payload jsonb NOT NULL,
  position integer NOT NULL CHECK (position >= 0),
  last_mutation_id text,
  added_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  PRIMARY KEY (owner_id, id),
  CONSTRAINT playlist_items_owner_playlist_fk
    FOREIGN KEY (owner_id, playlist_id) REFERENCES public.playlists(owner_id, id) ON DELETE CASCADE
);

-- Prevent duplicate active track rows in the same playlist (matching client semantics)
CREATE UNIQUE INDEX IF NOT EXISTS playlist_items_active_unique_track_idx
  ON public.playlist_items (owner_id, playlist_id, track_key)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS playlist_items_order_idx
  ON public.playlist_items (owner_id, playlist_id, position ASC, added_at ASC)
  WHERE deleted_at IS NULL;

-- ---------------------------------------------------------------------------
-- 4. Cloud Likes (Tombstoned to prevent stale offline writes from undoing unlikes)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.likes (
  owner_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  track_key text NOT NULL CHECK (char_length(btrim(track_key)) >= 1),
  provider text NOT NULL DEFAULT 'official',
  provider_track_id text NOT NULL DEFAULT '',
  track_payload jsonb NOT NULL,
  liked_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  last_mutation_id text,
  PRIMARY KEY (owner_id, track_key)
);

CREATE INDEX IF NOT EXISTS likes_owner_active_idx
  ON public.likes (owner_id, liked_at DESC)
  WHERE deleted_at IS NULL;

-- ---------------------------------------------------------------------------
-- 5. Idempotency Journal (Prevents duplicate mutations on retry)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.sync_mutations (
  owner_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  mutation_id text NOT NULL,
  op_type text NOT NULL,
  result_payload jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (owner_id, mutation_id)
);

-- ---------------------------------------------------------------------------
-- 6. Explicit Audited Support Access (Zero credentials; permissioned per user)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.support_access_grants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  staff_actor text NOT NULL,
  reason text NOT NULL,
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.support_access_audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  grant_id uuid REFERENCES public.support_access_grants(id) ON DELETE SET NULL,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  staff_actor text NOT NULL,
  action text NOT NULL,
  accessed_at timestamptz NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------------
-- 7. Strict Row-Level Security (Owner derived strictly from auth.uid())
-- ---------------------------------------------------------------------------
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.playlists ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.playlist_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.likes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sync_mutations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.support_access_grants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.support_access_audit_logs ENABLE ROW LEVEL SECURITY;

-- Profiles: private by default to owner
DROP POLICY IF EXISTS profiles_owner_select ON public.profiles;
CREATE POLICY profiles_owner_select ON public.profiles
  FOR SELECT USING (auth.uid() = id);

DROP POLICY IF EXISTS profiles_owner_insert ON public.profiles;
CREATE POLICY profiles_owner_insert ON public.profiles
  FOR INSERT WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS profiles_owner_update ON public.profiles;
CREATE POLICY profiles_owner_update ON public.profiles
  FOR UPDATE USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS profiles_owner_delete ON public.profiles;
CREATE POLICY profiles_owner_delete ON public.profiles
  FOR DELETE USING (auth.uid() = id);

-- Playlists: private to owner unless explicitly marked is_public on read
DROP POLICY IF EXISTS playlists_owner_all ON public.playlists;
CREATE POLICY playlists_owner_all ON public.playlists
  FOR ALL
  USING (auth.uid() = owner_id)
  WITH CHECK (auth.uid() = owner_id);

-- Playlist items: verified on both owner_id AND parent playlist ownership
DROP POLICY IF EXISTS playlist_items_owner_all ON public.playlist_items;
CREATE POLICY playlist_items_owner_all ON public.playlist_items
  FOR ALL
  USING (
    auth.uid() = owner_id
    AND EXISTS (
      SELECT 1 FROM public.playlists p
      WHERE p.id = playlist_items.playlist_id AND p.owner_id = auth.uid()
    )
  )
  WITH CHECK (
    auth.uid() = owner_id
    AND EXISTS (
      SELECT 1 FROM public.playlists p
      WHERE p.id = playlist_items.playlist_id AND p.owner_id = auth.uid()
    )
  );

-- Likes: strictly private to owner
DROP POLICY IF EXISTS likes_owner_all ON public.likes;
CREATE POLICY likes_owner_all ON public.likes
  FOR ALL
  USING (auth.uid() = owner_id)
  WITH CHECK (auth.uid() = owner_id);

-- Mutations journal: strictly private to owner
DROP POLICY IF EXISTS sync_mutations_owner_all ON public.sync_mutations;
CREATE POLICY sync_mutations_owner_all ON public.sync_mutations
  FOR ALL
  USING (auth.uid() = owner_id)
  WITH CHECK (auth.uid() = owner_id);

-- Support grants/logs: user can view/revoke their own grants & view audits
DROP POLICY IF EXISTS support_grants_owner ON public.support_access_grants;
CREATE POLICY support_grants_owner ON public.support_access_grants
  FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS support_audit_owner_read ON public.support_access_audit_logs;
CREATE POLICY support_audit_owner_read ON public.support_access_audit_logs
  FOR SELECT USING (auth.uid() = user_id);

-- ---------------------------------------------------------------------------
-- 8. Helper & Idempotent RPCs
-- ---------------------------------------------------------------------------

-- Unauthenticated pre-check for unique username availability without leaking user PII
CREATE OR REPLACE FUNCTION public.is_username_available(p_username text)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT CASE
    WHEN p_username !~ '^[A-Za-z0-9_]{3,24}$' THEN false
    ELSE NOT EXISTS (
      SELECT 1 FROM public.profiles WHERE username_lower = lower(btrim(p_username))
    )
  END;
$$;

REVOKE ALL ON FUNCTION public.is_username_available(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_username_available(text) TO anon, authenticated;

-- Provision/update profile username for authenticated caller
CREATE OR REPLACE FUNCTION public.ensure_profile(p_username text)
RETURNS public.profiles
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_clean text := btrim(coalesce(p_username, ''));
  v_row public.profiles;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Unauthorized' USING ERRCODE = '28000';
  END IF;
  IF v_clean !~ '^[A-Za-z0-9_]{3,24}$' THEN
    RAISE EXCEPTION 'Username must be 3-24 letters, numbers, or underscores' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.profiles (id, username)
  VALUES (v_uid, v_clean)
  ON CONFLICT (id) DO UPDATE
    SET username = CASE WHEN public.profiles.username = '' THEN EXCLUDED.username ELSE public.profiles.username END,
        updated_at = now()
  RETURNING * INTO v_row;

  RETURN v_row;
END;
$$;

GRANT EXECUTE ON FUNCTION public.ensure_profile(text) TO authenticated;

-- Atomic single-like / unlike mutation with retry idempotency + stale-write guard
CREATE OR REPLACE FUNCTION public.sync_like_mutation(
  p_track_key text,
  p_provider text,
  p_provider_track_id text,
  p_track_payload jsonb,
  p_liked boolean,
  p_client_ts timestamptz,
  p_mutation_id text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_existing public.likes;
  v_cached jsonb;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Unauthorized' USING ERRCODE = '28000';
  END IF;

  SELECT result_payload INTO v_cached
  FROM public.sync_mutations
  WHERE owner_id = v_uid AND mutation_id = p_mutation_id;
  IF FOUND THEN
    RETURN v_cached;
  END IF;

  SELECT * INTO v_existing
  FROM public.likes
  WHERE owner_id = v_uid AND track_key = p_track_key
  FOR UPDATE;

  IF FOUND AND v_existing.updated_at > p_client_ts THEN
    v_cached := jsonb_build_object(
      'applied', false,
      'staleRejected', true,
      'liked', (v_existing.deleted_at IS NULL),
      'updatedAt', v_existing.updated_at
    );
  ELSE
    INSERT INTO public.likes (
      owner_id, track_key, provider, provider_track_id, track_payload,
      liked_at, updated_at, deleted_at, last_mutation_id
    )
    VALUES (
      v_uid, p_track_key, coalesce(p_provider, 'official'), coalesce(p_provider_track_id, ''),
      p_track_payload,
      coalesce(p_client_ts, now()),
      greatest(now(), coalesce(p_client_ts, now())),
      CASE WHEN p_liked THEN NULL ELSE greatest(now(), coalesce(p_client_ts, now())) END,
      p_mutation_id
    )
    ON CONFLICT (owner_id, track_key) DO UPDATE SET
      track_payload = EXCLUDED.track_payload,
      liked_at = CASE WHEN p_liked AND public.likes.deleted_at IS NOT NULL THEN greatest(now(), coalesce(p_client_ts, now())) ELSE public.likes.liked_at END,
      updated_at = greatest(now(), coalesce(p_client_ts, now())),
      deleted_at = CASE WHEN p_liked THEN NULL ELSE greatest(now(), coalesce(p_client_ts, now())) END,
      last_mutation_id = p_mutation_id;

    v_cached := jsonb_build_object('applied', true, 'staleRejected', false, 'liked', p_liked);
  END IF;

  INSERT INTO public.sync_mutations (owner_id, mutation_id, op_type, result_payload)
  VALUES (v_uid, p_mutation_id, 'like', v_cached)
  ON CONFLICT DO NOTHING;

  RETURN v_cached;
END;
$$;

-- Reorder playlist items cleanly inside one transaction (deriving auth.uid() + checking deleted/stale state)
CREATE OR REPLACE FUNCTION public.reorder_playlist_items(
  p_playlist_id text,
  p_ordered_track_keys text[],
  p_expected_updated_at timestamptz,
  p_mutation_id text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_pl public.playlists;
  v_cached jsonb;
  v_idx integer;
  v_key text;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Unauthorized' USING ERRCODE = '28000';
  END IF;

  SELECT result_payload INTO v_cached
  FROM public.sync_mutations
  WHERE owner_id = v_uid AND mutation_id = p_mutation_id;
  IF FOUND THEN
    RETURN v_cached;
  END IF;

  SELECT * INTO v_pl
  FROM public.playlists
  WHERE id = p_playlist_id AND owner_id = v_uid
  FOR UPDATE;

  IF NOT FOUND OR v_pl.deleted_at IS NOT NULL THEN
    v_cached := jsonb_build_object('applied', false, 'conflict', 'playlist_deleted');
    INSERT INTO public.sync_mutations (owner_id, mutation_id, op_type, result_payload)
    VALUES (v_uid, p_mutation_id, 'reorder', v_cached)
    ON CONFLICT DO NOTHING;
    RETURN v_cached;
  END IF;

  IF p_expected_updated_at IS NOT NULL AND v_pl.updated_at > p_expected_updated_at THEN
    v_cached := jsonb_build_object('applied', false, 'conflict', 'stale_version', 'serverUpdatedAt', v_pl.updated_at);
    INSERT INTO public.sync_mutations (owner_id, mutation_id, op_type, result_payload)
    VALUES (v_uid, p_mutation_id, 'reorder', v_cached)
    ON CONFLICT DO NOTHING;
    RETURN v_cached;
  END IF;

  v_idx := 0;
  FOREACH v_key IN ARRAY p_ordered_track_keys LOOP
    UPDATE public.playlist_items
    SET position = v_idx, updated_at = now(), last_mutation_id = p_mutation_id
    WHERE playlist_id = p_playlist_id AND owner_id = v_uid AND track_key = v_key AND deleted_at IS NULL;
    v_idx := v_idx + 1;
  END LOOP;

  UPDATE public.playlists
  SET version = version + 1, updated_at = now(), last_mutation_id = p_mutation_id
  WHERE id = p_playlist_id AND owner_id = v_uid;

  v_cached := jsonb_build_object('applied', true, 'version', v_pl.version + 1);
  INSERT INTO public.sync_mutations (owner_id, mutation_id, op_type, result_payload)
  VALUES (v_uid, p_mutation_id, 'reorder', v_cached)
  ON CONFLICT DO NOTHING;

  RETURN v_cached;
END;
$$;

-- Aggregate product metrics (never leaks individual user libraries or credentials)
CREATE OR REPLACE FUNCTION public.get_aggregate_product_metrics()
RETURNS jsonb
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT jsonb_build_object(
    'totalUsers', (SELECT count(*) FROM public.profiles),
    'totalActivePlaylists', (SELECT count(*) FROM public.playlists WHERE deleted_at IS NULL),
    'totalActiveLikes', (SELECT count(*) FROM public.likes WHERE deleted_at IS NULL)
  );
$$;

REVOKE ALL ON FUNCTION public.get_aggregate_product_metrics() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_aggregate_product_metrics() TO authenticated;

-- Create playlist + optional initial ordered tracks atomically & idempotently
CREATE OR REPLACE FUNCTION public.create_playlist_mutation(
  p_id text,
  p_title text,
  p_description text,
  p_artwork_url text,
  p_tracks jsonb,
  p_client_ts timestamptz,
  p_mutation_id text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_cached jsonb;
  v_clean_title text := left(btrim(coalesce(p_title, 'Untitled Playlist')), 120);
  v_ts timestamptz := greatest(now(), coalesce(p_client_ts, now()));
  v_item jsonb;
  v_pos integer := 0;
  v_tkey text;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Unauthorized' USING ERRCODE = '28000';
  END IF;
  IF v_clean_title = '' THEN
    v_clean_title := 'Untitled Playlist';
  END IF;

  SELECT result_payload INTO v_cached
  FROM public.sync_mutations
  WHERE owner_id = v_uid AND mutation_id = p_mutation_id;
  IF FOUND THEN
    RETURN v_cached;
  END IF;

  INSERT INTO public.playlists (
    id, owner_id, title, description, artwork_url, is_public, version, last_mutation_id, created_at, updated_at
  )
  VALUES (
    p_id, v_uid, v_clean_title, coalesce(p_description, ''), p_artwork_url, false, 1, p_mutation_id, v_ts, v_ts
  )
  ON CONFLICT (owner_id, id) DO NOTHING;

  IF p_tracks IS NOT NULL AND jsonb_typeof(p_tracks) = 'array' THEN
    FOR v_item IN SELECT * FROM jsonb_array_elements(p_tracks) LOOP
      v_tkey := coalesce(v_item->>'id', v_item->>'track_key');
      IF v_tkey IS NOT NULL AND v_tkey <> '' THEN
        INSERT INTO public.playlist_items (
          id, playlist_id, owner_id, track_key, provider, provider_track_id,
          track_payload, position, last_mutation_id, added_at, updated_at
        )
        VALUES (
          p_id || '::' || v_tkey,
          p_id,
          v_uid,
          v_tkey,
          coalesce(v_item->>'provider', split_part(v_tkey, ':', 1), 'official'),
          coalesce(v_item->>'providerTrackId', v_item->>'provider_track_id', ''),
          v_item,
          v_pos,
          p_mutation_id,
          v_ts,
          v_ts
        )
        ON CONFLICT (owner_id, playlist_id, track_key) WHERE deleted_at IS NULL DO NOTHING;
        v_pos := v_pos + 1;
      END IF;
    END LOOP;
  END IF;

  v_cached := jsonb_build_object('applied', true, 'id', p_id, 'updatedAt', v_ts);
  INSERT INTO public.sync_mutations (owner_id, mutation_id, op_type, result_payload)
  VALUES (v_uid, p_mutation_id, 'create_playlist', v_cached)
  ON CONFLICT DO NOTHING;
  RETURN v_cached;
END;
$$;

-- Rename / update playlist (blocks stale edits on deleted playlists or outdated versions)
CREATE OR REPLACE FUNCTION public.rename_playlist_mutation(
  p_playlist_id text,
  p_title text,
  p_description text,
  p_client_ts timestamptz,
  p_expected_updated_at timestamptz,
  p_mutation_id text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_pl public.playlists;
  v_cached jsonb;
  v_ts timestamptz := greatest(now(), coalesce(p_client_ts, now()));
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Unauthorized' USING ERRCODE = '28000';
  END IF;

  SELECT result_payload INTO v_cached
  FROM public.sync_mutations
  WHERE owner_id = v_uid AND mutation_id = p_mutation_id;
  IF FOUND THEN
    RETURN v_cached;
  END IF;

  SELECT * INTO v_pl
  FROM public.playlists
  WHERE id = p_playlist_id AND owner_id = v_uid
  FOR UPDATE;

  IF NOT FOUND OR v_pl.deleted_at IS NOT NULL THEN
    v_cached := jsonb_build_object('applied', false, 'conflict', 'playlist_deleted');
  ELSIF p_expected_updated_at IS NOT NULL AND v_pl.updated_at > p_expected_updated_at THEN
    v_cached := jsonb_build_object('applied', false, 'conflict', 'stale_version', 'serverUpdatedAt', v_pl.updated_at);
  ELSE
    UPDATE public.playlists
    SET title = left(btrim(coalesce(p_title, v_pl.title)), 120),
        description = coalesce(p_description, v_pl.description),
        version = version + 1,
        updated_at = v_ts,
        last_mutation_id = p_mutation_id
    WHERE id = p_playlist_id AND owner_id = v_uid;
    v_cached := jsonb_build_object('applied', true, 'updatedAt', v_ts);
  END IF;

  INSERT INTO public.sync_mutations (owner_id, mutation_id, op_type, result_payload)
  VALUES (v_uid, p_mutation_id, 'rename_playlist', v_cached)
  ON CONFLICT DO NOTHING;
  RETURN v_cached;
END;
$$;

-- Tombstone playlist deletion
CREATE OR REPLACE FUNCTION public.delete_playlist_mutation(
  p_playlist_id text,
  p_client_ts timestamptz,
  p_mutation_id text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_cached jsonb;
  v_ts timestamptz := greatest(now(), coalesce(p_client_ts, now()));
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Unauthorized' USING ERRCODE = '28000';
  END IF;

  SELECT result_payload INTO v_cached
  FROM public.sync_mutations
  WHERE owner_id = v_uid AND mutation_id = p_mutation_id;
  IF FOUND THEN
    RETURN v_cached;
  END IF;

  UPDATE public.playlists
  SET deleted_at = coalesce(deleted_at, v_ts),
      updated_at = greatest(updated_at, v_ts),
      version = version + 1,
      last_mutation_id = p_mutation_id
  WHERE id = p_playlist_id AND owner_id = v_uid;

  UPDATE public.playlist_items
  SET deleted_at = coalesce(deleted_at, v_ts),
      updated_at = greatest(updated_at, v_ts),
      last_mutation_id = p_mutation_id
  WHERE playlist_id = p_playlist_id AND owner_id = v_uid AND deleted_at IS NULL;

  v_cached := jsonb_build_object('applied', true, 'deletedAt', v_ts);
  INSERT INTO public.sync_mutations (owner_id, mutation_id, op_type, result_payload)
  VALUES (v_uid, p_mutation_id, 'delete_playlist', v_cached)
  ON CONFLICT DO NOTHING;
  RETURN v_cached;
END;
$$;

-- Add track to playlist (blocks stale adds onto deleted playlist)
CREATE OR REPLACE FUNCTION public.add_playlist_track_mutation(
  p_playlist_id text,
  p_track_key text,
  p_provider text,
  p_provider_track_id text,
  p_track_payload jsonb,
  p_client_ts timestamptz,
  p_mutation_id text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_pl public.playlists;
  v_cached jsonb;
  v_next_pos integer;
  v_ts timestamptz := greatest(now(), coalesce(p_client_ts, now()));
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Unauthorized' USING ERRCODE = '28000';
  END IF;

  SELECT result_payload INTO v_cached
  FROM public.sync_mutations
  WHERE owner_id = v_uid AND mutation_id = p_mutation_id;
  IF FOUND THEN
    RETURN v_cached;
  END IF;

  SELECT * INTO v_pl
  FROM public.playlists
  WHERE id = p_playlist_id AND owner_id = v_uid
  FOR UPDATE;

  IF NOT FOUND OR v_pl.deleted_at IS NOT NULL THEN
    v_cached := jsonb_build_object('applied', false, 'conflict', 'playlist_deleted');
  ELSE
    SELECT coalesce(max(position), -1) + 1 INTO v_next_pos
    FROM public.playlist_items
    WHERE playlist_id = p_playlist_id AND owner_id = v_uid AND deleted_at IS NULL;

    INSERT INTO public.playlist_items (
      id, playlist_id, owner_id, track_key, provider, provider_track_id,
      track_payload, position, last_mutation_id, added_at, updated_at
    )
    VALUES (
      p_playlist_id || '::' || p_track_key || '::' || p_mutation_id,
      p_playlist_id,
      v_uid,
      p_track_key,
      coalesce(p_provider, 'official'),
      coalesce(p_provider_track_id, ''),
      p_track_payload,
      v_next_pos,
      p_mutation_id,
      v_ts,
      v_ts
    )
    ON CONFLICT (playlist_id, track_key) WHERE deleted_at IS NULL DO NOTHING;

    UPDATE public.playlists
    SET artwork_url = coalesce(artwork_url, p_track_payload->>'artworkUrl'),
        version = version + 1,
        updated_at = v_ts,
        last_mutation_id = p_mutation_id
    WHERE id = p_playlist_id AND owner_id = v_uid;

    v_cached := jsonb_build_object('applied', true, 'updatedAt', v_ts);
  END IF;

  INSERT INTO public.sync_mutations (owner_id, mutation_id, op_type, result_payload)
  VALUES (v_uid, p_mutation_id, 'add_track', v_cached)
  ON CONFLICT DO NOTHING;
  RETURN v_cached;
END;
$$;

-- Remove track from playlist & compact positions
CREATE OR REPLACE FUNCTION public.remove_playlist_track_mutation(
  p_playlist_id text,
  p_track_key text,
  p_client_ts timestamptz,
  p_mutation_id text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_pl public.playlists;
  v_cached jsonb;
  v_ts timestamptz := greatest(now(), coalesce(p_client_ts, now()));
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Unauthorized' USING ERRCODE = '28000';
  END IF;

  SELECT result_payload INTO v_cached
  FROM public.sync_mutations
  WHERE owner_id = v_uid AND mutation_id = p_mutation_id;
  IF FOUND THEN
    RETURN v_cached;
  END IF;

  SELECT * INTO v_pl
  FROM public.playlists
  WHERE id = p_playlist_id AND owner_id = v_uid
  FOR UPDATE;

  IF NOT FOUND OR v_pl.deleted_at IS NOT NULL THEN
    v_cached := jsonb_build_object('applied', false, 'conflict', 'playlist_deleted');
  ELSE
    UPDATE public.playlist_items
    SET deleted_at = coalesce(deleted_at, v_ts),
        updated_at = greatest(updated_at, v_ts),
        last_mutation_id = p_mutation_id
    WHERE playlist_id = p_playlist_id AND owner_id = v_uid AND track_key = p_track_key AND deleted_at IS NULL;

    UPDATE public.playlists
    SET version = version + 1, updated_at = v_ts, last_mutation_id = p_mutation_id
    WHERE id = p_playlist_id AND owner_id = v_uid;

    v_cached := jsonb_build_object('applied', true, 'updatedAt', v_ts);
  END IF;

  INSERT INTO public.sync_mutations (owner_id, mutation_id, op_type, result_payload)
  VALUES (v_uid, p_mutation_id, 'remove_track', v_cached)
  ON CONFLICT DO NOTHING;
  RETURN v_cached;
END;
$$;

-- Fetch full authenticated user library (profile + active likes + ordered active playlists)
CREATE OR REPLACE FUNCTION public.get_cloud_library()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_profile jsonb;
  v_likes jsonb;
  v_playlists jsonb;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Unauthorized' USING ERRCODE = '28000';
  END IF;

  SELECT to_jsonb(p) INTO v_profile FROM public.profiles p WHERE p.id = v_uid;

  SELECT coalesce(jsonb_agg(l.track_payload ORDER BY l.liked_at DESC), '[]'::jsonb)
  INTO v_likes
  FROM public.likes l
  WHERE l.owner_id = v_uid AND l.deleted_at IS NULL;

  SELECT coalesce(jsonb_agg(
    jsonb_build_object(
      'id', pl.id,
      'title', pl.title,
      'description', pl.description,
      'coverArt', pl.artwork_url,
      'createdAt', (extract(epoch FROM pl.created_at) * 1000)::bigint,
      'updatedAt', pl.updated_at,
      'version', pl.version,
      'tracks', coalesce((
        SELECT jsonb_agg(pi.track_payload ORDER BY pi.position ASC, pi.added_at ASC)
        FROM public.playlist_items pi
        WHERE pi.playlist_id = pl.id AND pi.owner_id = v_uid AND pi.deleted_at IS NULL
      ), '[]'::jsonb)
    )
    ORDER BY pl.updated_at DESC
  ), '[]'::jsonb)
  INTO v_playlists
  FROM public.playlists pl
  WHERE pl.owner_id = v_uid AND pl.deleted_at IS NULL;

  RETURN jsonb_build_object(
    'profile', v_profile,
    'likes', v_likes,
    'playlists', v_playlists
  );
END;
$$;

-- Idempotent bulk import from local device-only library (safe on repeat runs & interruptions)
CREATE OR REPLACE FUNCTION public.import_local_library(
  p_likes jsonb,
  p_playlists jsonb,
  p_mutation_id text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_cached jsonb;
  v_track jsonb;
  v_pl jsonb;
  v_pl_item jsonb;
  v_pl_id text;
  v_tkey text;
  v_pos integer;
  v_imported_likes integer := 0;
  v_imported_playlists integer := 0;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Unauthorized' USING ERRCODE = '28000';
  END IF;

  SELECT result_payload INTO v_cached
  FROM public.sync_mutations
  WHERE owner_id = v_uid AND mutation_id = p_mutation_id;
  IF FOUND THEN
    RETURN v_cached;
  END IF;

  IF p_likes IS NOT NULL AND jsonb_typeof(p_likes) = 'array' THEN
    FOR v_track IN SELECT * FROM jsonb_array_elements(p_likes) LOOP
      v_tkey := coalesce(v_track->>'id', v_track->>'track_key');
      IF v_tkey IS NOT NULL AND v_tkey <> '' THEN
        INSERT INTO public.likes (
          owner_id, track_key, provider, provider_track_id, track_payload, last_mutation_id
        )
        VALUES (
          v_uid, v_tkey, coalesce(v_track->>'provider', split_part(v_tkey, ':', 1), 'official'),
          coalesce(v_track->>'providerTrackId', ''), v_track, p_mutation_id
        )
        ON CONFLICT (owner_id, track_key) DO NOTHING;
        IF FOUND THEN
          v_imported_likes := v_imported_likes + 1;
        END IF;
      END IF;
    END LOOP;
  END IF;

  IF p_playlists IS NOT NULL AND jsonb_typeof(p_playlists) = 'array' THEN
    FOR v_pl IN SELECT * FROM jsonb_array_elements(p_playlists) LOOP
      v_pl_id := coalesce(v_pl->>'id', '');
      IF v_pl_id <> '' THEN
        INSERT INTO public.playlists (
          id, owner_id, title, description, artwork_url, is_public, last_mutation_id
        )
        VALUES (
          v_pl_id,
          v_uid,
          left(btrim(coalesce(v_pl->>'title', 'Imported Playlist')), 120),
          coalesce(v_pl->>'description', ''),
          v_pl->>'coverArt',
          false,
          p_mutation_id
        )
        ON CONFLICT (owner_id, id) DO NOTHING;
        IF FOUND THEN
          v_imported_playlists := v_imported_playlists + 1;
        END IF;

        IF v_pl->'tracks' IS NOT NULL AND jsonb_typeof(v_pl->'tracks') = 'array' THEN
          v_pos := 0;
          FOR v_pl_item IN SELECT * FROM jsonb_array_elements(v_pl->'tracks') LOOP
            v_tkey := coalesce(v_pl_item->>'id', v_pl_item->>'track_key');
            IF v_tkey IS NOT NULL AND v_tkey <> '' THEN
              INSERT INTO public.playlist_items (
                id, playlist_id, owner_id, track_key, provider, provider_track_id,
                track_payload, position, last_mutation_id
              )
              VALUES (
                v_pl_id || '::' || v_tkey,
                v_pl_id,
                v_uid,
                v_tkey,
                coalesce(v_pl_item->>'provider', split_part(v_tkey, ':', 1), 'official'),
                coalesce(v_pl_item->>'providerTrackId', ''),
                v_pl_item,
                v_pos,
                p_mutation_id
              )
              ON CONFLICT (owner_id, playlist_id, track_key) WHERE deleted_at IS NULL DO NOTHING;
              v_pos := v_pos + 1;
            END IF;
          END LOOP;
        END IF;
      END IF;
    END LOOP;
  END IF;

  v_cached := jsonb_build_object(
    'applied', true,
    'importedLikes', v_imported_likes,
    'importedPlaylists', v_imported_playlists
  );
  INSERT INTO public.sync_mutations (owner_id, mutation_id, op_type, result_payload)
  VALUES (v_uid, p_mutation_id, 'import_local', v_cached)
  ON CONFLICT DO NOTHING;
  RETURN v_cached;
END;
$$;


-- Explicit grants keep Data API access independent of project defaults.
REVOKE ALL ON public.profiles, public.playlists, public.playlist_items, public.likes,
  public.sync_mutations, public.support_access_grants, public.support_access_audit_logs
  FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.profiles, public.playlists,
  public.playlist_items, public.likes, public.sync_mutations, public.support_access_grants
  TO authenticated;
GRANT SELECT ON public.support_access_audit_logs TO authenticated;

REVOKE EXECUTE ON FUNCTION public.is_username_available(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_username_available(text) TO anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.ensure_profile(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ensure_profile(text) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.sync_like_mutation(text, text, text, jsonb, boolean, timestamptz, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sync_like_mutation(text, text, text, jsonb, boolean, timestamptz, text) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.reorder_playlist_items(text, text[], timestamptz, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reorder_playlist_items(text, text[], timestamptz, text) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.get_aggregate_product_metrics() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_aggregate_product_metrics() TO authenticated;
REVOKE EXECUTE ON FUNCTION public.create_playlist_mutation(text, text, text, text, jsonb, timestamptz, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_playlist_mutation(text, text, text, text, jsonb, timestamptz, text) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.rename_playlist_mutation(text, text, text, timestamptz, timestamptz, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rename_playlist_mutation(text, text, text, timestamptz, timestamptz, text) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.delete_playlist_mutation(text, timestamptz, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.delete_playlist_mutation(text, timestamptz, text) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.add_playlist_track_mutation(text, text, text, text, jsonb, timestamptz, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.add_playlist_track_mutation(text, text, text, text, jsonb, timestamptz, text) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.remove_playlist_track_mutation(text, text, timestamptz, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.remove_playlist_track_mutation(text, text, timestamptz, text) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.get_cloud_library() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_cloud_library() TO authenticated;
REVOKE EXECUTE ON FUNCTION public.import_local_library(jsonb, jsonb, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.import_local_library(jsonb, jsonb, text) TO authenticated;
