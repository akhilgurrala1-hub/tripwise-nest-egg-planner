-- No one person, network or batch of new accounts can use up the shared allowance.
-- Counting moves to `count_usage`, which only the server may call (a browser could call
-- `take_usage` and burn the allowance without using the feature; 0009 closes it once the
-- app no longer needs it). Additive: new columns, one function, lower per-account limits.
-- To undo: drop count_usage and the three columns; the older app keeps using take_usage.
ALTER TABLE public.usage_limits
  ADD COLUMN user_month integer NOT NULL DEFAULT 1000000 CHECK (user_month >= 0),
  ADD COLUMN new_user_day integer NOT NULL DEFAULT 1000000 CHECK (new_user_day >= 0),
  -- The most of the app's day or month that one network, or all accounts under a day old, may use.
  ADD COLUMN shared_part numeric NOT NULL DEFAULT 0.5 CHECK (shared_part > 0 AND shared_part <= 1);

-- A year-long trip takes about 40 planner requests, so a day still covers one.
UPDATE public.usage_limits SET user_day = 60,  new_user_day = 45, user_month = 600  WHERE feature = 'aiPlan';
UPDATE public.usage_limits SET user_day = 100, new_user_day = 60, user_month = 1500 WHERE feature = 'aiChat';
-- A five-city trip takes 11 searches.
UPDATE public.usage_limits SET user_day = 15,  new_user_day = 12, user_month = 40   WHERE feature = 'prices';
UPDATE public.usage_limits SET user_day = 10,  new_user_day = 5,  user_month = 60   WHERE feature = 'keyTest';

-- `p_network` is a keyed hash made by the server (never an address), or null when unknown.
CREATE OR REPLACE FUNCTION public.count_usage(
  p_user uuid, p_network text, p_feature text, p_units integer DEFAULT 1)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  lim public.usage_limits%ROWTYPE;
  units integer := least(greatest(coalesce(p_units, 1), 1), 20);
  t timestamptz := now();
  d timestamptz := date_trunc('day', t);
  m timestamptz := date_trunc('month', t);
  is_new boolean;
  who text;
  net text;
  hits record;
BEGIN
  IF p_user IS NULL THEN RAISE EXCEPTION 'not_signed_in'; END IF;
  SELECT * INTO lim FROM public.usage_limits WHERE feature = p_feature;
  IF NOT FOUND THEN RAISE EXCEPTION 'unknown_feature'; END IF;
  IF NOT lim.enabled THEN RETURN 'off'; END IF;

  -- One at a time per feature, so two requests can never both take the last use.
  PERFORM pg_advisory_xact_lock(hashtext('take_usage:' || p_feature));
  is_new := NOT EXISTS (
    SELECT 1 FROM auth.users u WHERE u.id = p_user AND u.created_at < t - interval '1 day');
  who := p_feature || ':' || left(encode(sha256(convert_to(p_user::text || p_feature, 'utf8')), 'hex'), 24);
  IF p_network ~ '^[0-9a-f]{24}$' THEN net := p_feature || ':n:' || p_network; END IF;

  FOR hits IN
    WITH checks(reason, bucket, win, max) AS (VALUES
      ('user_hour',     who || ':h',           date_trunc('hour', t), lim.user_hour),
      ('user_day',      who || ':d',           d, CASE WHEN is_new THEN lim.new_user_day ELSE lim.user_day END),
      ('user_month',    who || ':m',           m, lim.user_month),
      ('network_day',   net || ':d',           d, ceil(lim.app_day * lim.shared_part)::integer),
      ('network_month', net || ':m',           m, ceil(lim.app_month * lim.shared_part)::integer),
      ('new_day',       CASE WHEN is_new THEN p_feature || ':new:d' END, d, ceil(lim.app_day * lim.shared_part)::integer),
      ('new_month',     CASE WHEN is_new THEN p_feature || ':new:m' END, m, ceil(lim.app_month * lim.shared_part)::integer),
      ('app_day',       p_feature || ':d',     d, lim.app_day),
      ('app_month',     p_feature || ':m',     m, lim.app_month))
    SELECT c.reason FROM checks c
      LEFT JOIN public.usage_counters u ON u.bucket = c.bucket AND u.window_start = c.win
     WHERE c.bucket IS NOT NULL AND coalesce(u.used, 0) + units > c.max
  LOOP
    RETURN hits.reason;
  END LOOP;

  INSERT INTO public.usage_counters AS c (bucket, window_start, used)
  SELECT v.bucket, v.win, units FROM (VALUES
      (who || ':h', date_trunc('hour', t)), (who || ':d', d), (who || ':m', m),
      (net || ':d', d), (net || ':m', m),
      (CASE WHEN is_new THEN p_feature || ':new:d' END, d),
      (CASE WHEN is_new THEN p_feature || ':new:m' END, m),
      (p_feature || ':d', d), (p_feature || ':m', m)) AS v(bucket, win)
   WHERE v.bucket IS NOT NULL
  ON CONFLICT (bucket, window_start) DO UPDATE SET used = c.used + excluded.used;

  -- Account and network rows go once their window is over; app totals stay 13 months.
  IF random() < 0.02 THEN
    DELETE FROM public.usage_counters
     WHERE (bucket ~ ':[0-9a-f]{24}:[hd]$' AND window_start < t - interval '2 days')
        OR (bucket ~ ':[0-9a-f]{24}:m$' AND window_start < t - interval '32 days')
        OR window_start < t - interval '13 months';
  END IF;
  RETURN 'ok';
END $$;
REVOKE ALL ON FUNCTION public.count_usage(uuid, text, text, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.count_usage(uuid, text, text, integer) TO service_role;
