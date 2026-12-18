CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;

CREATE TABLE public.kommo_sync_config (
  id text PRIMARY KEY,
  secret text NOT NULL,
  endpoint text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.kommo_sync_config TO service_role;
ALTER TABLE public.kommo_sync_config ENABLE ROW LEVEL SECURITY;

INSERT INTO public.kommo_sync_config (id, secret, endpoint)
VALUES (
  'default',
  encode(gen_random_bytes(32), 'hex'),
  'https://project--0acfe1f6-97c7-47f5-a94b-812207b90554.lovable.app/api/public/kommo-sync'
);

CREATE OR REPLACE FUNCTION public.trigger_kommo_sync()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE cfg public.kommo_sync_config%ROWTYPE;
BEGIN
  SELECT * INTO cfg FROM public.kommo_sync_config WHERE id = 'default';
  IF cfg.id IS NULL THEN RETURN; END IF;
  PERFORM net.http_post(
    url := cfg.endpoint,
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-kommo-sync-secret', cfg.secret
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 120000
  );
END;
$$;
REVOKE EXECUTE ON FUNCTION public.trigger_kommo_sync() FROM PUBLIC, anon, authenticated;

SELECT cron.schedule('kommo-sync-15min', '*/15 * * * *', $$SELECT public.trigger_kommo_sync();$$);