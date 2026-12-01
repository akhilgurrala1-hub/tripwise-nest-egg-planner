-- Messages from the Contact page. The browser never touches this table: only the server
-- (service role) can add one, through a function that caps how many arrive in a day.
-- Additive: no existing table, policy or row changes. To undo: drop the function and table.
CREATE TABLE public.contact_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  topic text NOT NULL CHECK (topic IN ('problem', 'idea', 'account', 'other')),
  name text NOT NULL DEFAULT '' CHECK (char_length(name) <= 100),
  email text NOT NULL CHECK (char_length(email) BETWEEN 3 AND 320),
  message text NOT NULL CHECK (char_length(message) BETWEEN 10 AND 4000)
);
CREATE INDEX contact_messages_created_idx ON public.contact_messages (created_at);

ALTER TABLE public.contact_messages ENABLE ROW LEVEL SECURITY;
-- No policies and no grants: read messages in the Supabase table editor.
REVOKE ALL ON public.contact_messages FROM anon, authenticated;
GRANT ALL ON public.contact_messages TO service_role;

-- Returns 'ok', or 'full' when today's cap is reached. Messages go after 12 months.
CREATE OR REPLACE FUNCTION public.add_contact_message(
  p_topic text, p_name text, p_email text, p_message text)
RETURNS text LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('add_contact_message'));
  DELETE FROM public.contact_messages WHERE created_at < now() - interval '12 months';
  IF (SELECT count(*) FROM public.contact_messages
       WHERE created_at > now() - interval '1 day') >= 100 THEN
    RETURN 'full';
  END IF;
  INSERT INTO public.contact_messages (topic, name, email, message)
  VALUES (p_topic, p_name, p_email, p_message);
  RETURN 'ok';
END $$;
REVOKE ALL ON FUNCTION public.add_contact_message(text, text, text, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.add_contact_message(text, text, text, text) TO service_role;
