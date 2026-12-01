-- Apply after the app that calls count_usage is live. A signed-in browser could call
-- take_usage directly and use up the shared allowance. To undo: grant it back to authenticated.
REVOKE ALL ON FUNCTION public.take_usage(text, integer) FROM PUBLIC, anon, authenticated;
