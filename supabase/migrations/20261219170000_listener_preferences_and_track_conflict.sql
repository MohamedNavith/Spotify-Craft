-- Preference changes are merged by key. Listening history stays on the device.
CREATE TABLE public.listener_preferences (
  owner_id uuid PRIMARY KEY DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  settings jsonb NOT NULL DEFAULT '{}'::jsonb
    CHECK (jsonb_typeof(settings) = 'object' AND octet_length(settings::text) <= 16384)
);
ALTER TABLE public.listener_preferences ENABLE ROW LEVEL SECURITY;
CREATE POLICY listener_owns_settings ON public.listener_preferences
  FOR ALL TO authenticated USING (owner_id = auth.uid()) WITH CHECK (owner_id = auth.uid());
REVOKE ALL ON public.listener_preferences FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.listener_preferences TO authenticated;

CREATE FUNCTION public.patch_listener_preferences(p_owner uuid, p_settings jsonb)
RETURNS void LANGUAGE sql SECURITY INVOKER SET search_path = '' AS $$
  INSERT INTO public.listener_preferences(owner_id, settings) VALUES (p_owner, p_settings)
  ON CONFLICT (owner_id) DO UPDATE SET settings = listener_preferences.settings || excluded.settings
$$;
REVOKE ALL ON FUNCTION public.patch_listener_preferences(uuid,jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.patch_listener_preferences(uuid,jsonb) TO authenticated;

-- Include the owner in the conflict target of the partial unique index.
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
    ON CONFLICT (owner_id, playlist_id, track_key) WHERE deleted_at IS NULL DO NOTHING;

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
