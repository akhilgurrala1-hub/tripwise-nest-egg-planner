-- Viewers of a shared trip no longer receive the owner's airport-ride cost.
-- Additive: replaces one function, changes no rows. Roll back by re-running the
-- strip_private_trip definition in 0004.
CREATE OR REPLACE FUNCTION public.strip_private_trip(d jsonb)
RETURNS jsonb LANGUAGE plpgsql IMMUTABLE SET search_path = public AS $$
DECLARE plan jsonb;
BEGIN
  IF d IS NULL OR jsonb_typeof(d) <> 'object' THEN RETURN '{}'::jsonb; END IF;
  plan := d - 'bookings' - 'spending' - 'live' - 'cloud' - 'id' - 'isSample'
            - 'emergencyFund' - 'appliedSavings' - 'overrides' - 'inputs' - 'roadTrip';
  IF jsonb_typeof(plan -> 'setup') = 'object' THEN
    plan := jsonb_set(plan, '{setup}',
      (plan -> 'setup') - 'totalBudget' - 'emergencyFund' - 'budgetAuto' - 'originPoint' - 'passport');
  END IF;
  -- The ride from the owner's door hints at where they live, and it is part of their budget.
  IF jsonb_typeof(plan #> '{setup,coverage}') = 'object' THEN
    plan := plan #- '{setup,coverage,transfer}';
  END IF;
  IF jsonb_typeof(plan #> '{itinerary,days}') = 'array' THEN
    plan := jsonb_set(plan, '{itinerary,days}', COALESCE((
      SELECT jsonb_agg(
        CASE WHEN jsonb_typeof(day -> 'items') = 'array' THEN
          jsonb_set(day, '{items}', COALESCE((
            SELECT jsonb_agg(item - 'costPerPerson' - 'priceText' - 'costSource')
            FROM jsonb_array_elements(day -> 'items') AS item
          ), '[]'::jsonb))
        ELSE day END)
      FROM jsonb_array_elements(plan #> '{itinerary,days}') AS day
    ), '[]'::jsonb));
  END IF;
  RETURN plan;
END $$;
