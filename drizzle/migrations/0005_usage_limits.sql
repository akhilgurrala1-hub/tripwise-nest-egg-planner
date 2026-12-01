-- Durable usage limits for the features that spend a shared allowance (Gemini's free quota,
-- SerpApi's monthly searches). One atomic call counts a use against four limits: the account's
-- hour and day, and the whole app's day and month. `enabled = false` is the kill switch.
-- Counters hold a one-way hash of the account id, never the id, and old rows are cleared.
-- Additive: no existing table, policy or row changes. To undo: drop the function and both tables.

CREATE TABLE public.usage_limits (
  feature text PRIMARY KEY,
  enabled boolean NOT NULL DEFAULT true,
  user_hour integer NOT NULL CHECK (user_hour >= 0),
  user_day integer NOT NULL CHECK (user_day >= 0),
  app_day integer NOT NULL CHECK (app_day >= 0),
  app_month integer NOT NULL CHECK (app_month >= 0)
);

CREATE TABLE public.usage_counters (
  bucket text NOT NULL,
  window_start timestamptz NOT NULL,
  used integer NOT NULL DEFAULT 0,
  PRIMARY KEY (bucket, window_start)
);
CREATE INDEX usage_counters_window_idx ON public.usage_counters (window_start);

ALTER TABLE public.usage_limits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.usage_counters ENABLE ROW LEVEL SECURITY;
-- No policies and no grants: only the function below (and the project owner) touches them.
REVOKE ALL ON public.usage_limits FROM anon, authenticated;
REVOKE ALL ON public.usage_counters FROM anon, authenticated;
GRANT ALL ON public.usage_limits TO service_role;
GRANT ALL ON public.usage_counters TO service_role;

INSERT INTO public.usage_limits (feature, user_hour, user_day, app_day, app_month) VALUES
  ('aiPlan',  60, 120, 400,  8000),
  ('aiChat',  80, 240, 900, 18000),
  -- Counted in searches: SerpApi's free plan is a monthly allowance shared by everyone.
  ('prices',  20,  30,  60,   200),
  ('keyTest', 10,  20, 100,  1000);

-- Counts `p_units` of `p_feature` for the signed-in account.
-- Returns 'ok', or why not: 'off', 'user_hour', 'user_day', 'app_day', 'app_month'.
CREATE OR REPLACE FUNCTION public.take_usage(p_feature text, p_units integer DEFAULT 1)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  uid uuid := auth.uid();
  lim public.usage_limits%ROWTYPE;
  units integer := least(greatest(coalesce(p_units, 1), 1), 20);
  t timestamptz := now();
  who text;
  b record;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'not_signed_in'; END IF;
  SELECT * INTO lim FROM public.usage_limits WHERE feature = p_feature;
  IF NOT FOUND THEN RAISE EXCEPTION 'unknown_feature'; END IF;
  IF NOT lim.enabled THEN RETURN 'off'; END IF;

  -- One at a time per feature, so two requests can never both take the last use.
  PERFORM pg_advisory_xact_lock(hashtext('take_usage:' || p_feature));
  who := p_feature || ':' || left(encode(sha256(convert_to(uid::text || p_feature, 'utf8')), 'hex'), 24);

  FOR b IN
    SELECT * FROM (VALUES
      ('user_hour', who || ':h',       date_trunc('hour', t),  lim.user_hour),
      ('user_day',  who || ':d',       date_trunc('day', t),   lim.user_day),
      ('app_day',   p_feature || ':d', date_trunc('day', t),   lim.app_day),
      ('app_month', p_feature || ':m', date_trunc('month', t), lim.app_month)
    ) AS v(reason, bucket, win, max)
  LOOP
    IF coalesce((SELECT c.used FROM public.usage_counters c
                  WHERE c.bucket = b.bucket AND c.window_start = b.win), 0) + units > b.max THEN
      RETURN b.reason;
    END IF;
  END LOOP;

  INSERT INTO public.usage_counters AS c (bucket, window_start, used) VALUES
      (who || ':h',       date_trunc('hour', t),  units),
      (who || ':d',       date_trunc('day', t),   units),
      (p_feature || ':d', date_trunc('day', t),   units),
      (p_feature || ':m', date_trunc('month', t), units)
    ON CONFLICT (bucket, window_start) DO UPDATE SET used = c.used + excluded.used;

  -- Per-account rows are only needed for a day; app totals are kept for 13 months of history.
  IF random() < 0.02 THEN
    DELETE FROM public.usage_counters
     WHERE (window_start < t - interval '2 days' AND bucket ~ ':[0-9a-f]{24}:')
        OR window_start < t - interval '13 months';
  END IF;
  RETURN 'ok';
END $$;

REVOKE ALL ON FUNCTION public.take_usage(text, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.take_usage(text, integer) TO authenticated;

-- A saved trip is a few dozen KB; a cap keeps one account from filling the database.
ALTER TABLE public.trips ADD CONSTRAINT trips_data_size CHECK (octet_length(data::text) <= 2000000);
