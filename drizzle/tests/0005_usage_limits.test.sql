-- Run after 0005 inside one transaction that ends in ROLLBACK: nothing is kept.
-- Account isolation (two made-up accounts) and the durable usage limits.
DO $$
DECLARE
  a uuid := '00000000-0000-4000-8000-00000000000a';
  b uuid := '00000000-0000-4000-8000-00000000000b';
  tid uuid; n int; r text; ok int := 0;
BEGIN
  -- A saves a trip.
  PERFORM set_config('role', 'authenticated', true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  INSERT INTO public.trips (name, data) VALUES ('A trip', '{"setup":{}}') RETURNING id INTO tid;
  SELECT count(*) INTO n FROM public.trips; ASSERT n = 1, 'A sees own trip'; ok := ok + 1;
  INSERT INTO public.traveler_preferences (user_id) VALUES (a);

  -- B can see, change, delete or take over nothing of A's.
  PERFORM set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  SELECT count(*) INTO n FROM public.trips; ASSERT n = 0, 'B sees no trips'; ok := ok + 1;
  UPDATE public.trips SET name = 'stolen' WHERE id = tid; GET DIAGNOSTICS n = ROW_COUNT; ASSERT n = 0, 'B cannot update'; ok := ok + 1;
  DELETE FROM public.trips WHERE id = tid; GET DIAGNOSTICS n = ROW_COUNT; ASSERT n = 0, 'B cannot delete'; ok := ok + 1;
  SELECT count(*) INTO n FROM public.traveler_preferences; ASSERT n = 0, 'B sees no preferences'; ok := ok + 1;
  BEGIN
    INSERT INTO public.trips (user_id, name, data) VALUES (a, 'planted', '{}'); ASSERT false, 'B planted a trip on A';
  EXCEPTION WHEN insufficient_privilege THEN ok := ok + 1; END;
  BEGIN
    PERFORM public.get_shared_trip(tid); ASSERT false, 'B read A trip';
  EXCEPTION WHEN raise_exception THEN ok := ok + 1; END;
  BEGIN
    PERFORM public.create_trip_invite(tid); ASSERT false, 'B invited to A trip';
  EXCEPTION WHEN raise_exception THEN ok := ok + 1; END;
  BEGIN
    PERFORM count(*) FROM public.usage_counters; ASSERT false, 'B read counters';
  EXCEPTION WHEN insufficient_privilege THEN ok := ok + 1; END;
  BEGIN
    UPDATE public.usage_limits SET user_hour = 999999; ASSERT false, 'B raised limits';
  EXCEPTION WHEN insufficient_privilege THEN ok := ok + 1; END;

  -- Limits: per account, per app, kill switch, unknown feature.
  FOR i IN 1..10 LOOP ASSERT public.take_usage('keyTest') = 'ok', 'allowed'; END LOOP; ok := ok + 1;
  ASSERT public.take_usage('keyTest') = 'user_hour', 'hour limit'; ok := ok + 1;
  PERFORM set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  ASSERT public.take_usage('keyTest') = 'ok', 'other account unaffected'; ok := ok + 1;
  PERFORM set_config('role', 'postgres', true);
  UPDATE public.usage_limits SET app_day = 11 WHERE feature = 'keyTest';
  PERFORM set_config('role', 'authenticated', true);
  ASSERT public.take_usage('keyTest') = 'app_day', 'app limit'; ok := ok + 1;
  PERFORM set_config('role', 'postgres', true);
  UPDATE public.usage_limits SET enabled = false WHERE feature = 'aiPlan';
  SELECT count(*) INTO n FROM public.usage_counters WHERE bucket LIKE '%' || a || '%' OR bucket LIKE '%' || b || '%';
  ASSERT n = 0, 'no account ids stored'; ok := ok + 1;
  PERFORM set_config('role', 'authenticated', true);
  ASSERT public.take_usage('aiPlan') = 'off', 'kill switch'; ok := ok + 1;
  BEGIN
    PERFORM public.take_usage('nope'); ASSERT false, 'unknown feature';
  EXCEPTION WHEN raise_exception THEN ok := ok + 1; END;
  BEGIN
    INSERT INTO public.trips (name, data) VALUES ('big', jsonb_build_object('x', repeat('a', 2100000))); ASSERT false, 'huge trip saved';
  EXCEPTION WHEN check_violation THEN ok := ok + 1; END;

  -- Signed out: no table, no function.
  PERFORM set_config('role', 'anon', true);
  PERFORM set_config('request.jwt.claims', '{"role":"anon"}', true);
  BEGIN
    PERFORM count(*) FROM public.trips; ASSERT false, 'anon read trips';
  EXCEPTION WHEN insufficient_privilege THEN ok := ok + 1; END;
  BEGIN
    PERFORM public.take_usage('aiPlan'); ASSERT false, 'anon used';
  EXCEPTION WHEN insufficient_privilege THEN ok := ok + 1; END;
  PERFORM set_config('role', 'postgres', true);
  RAISE EXCEPTION 'ALL PASSED: % checks (rolled back)', ok;
END $$;
