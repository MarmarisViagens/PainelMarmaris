CREATE TABLE public.kommo_lead_stage_events (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  lead_id bigint NOT NULL,
  pipeline_id bigint,
  from_status_id bigint,
  to_status_id bigint NOT NULL,
  responsible_user_id bigint,
  changed_at timestamp with time zone NOT NULL,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  UNIQUE (lead_id, changed_at, to_status_id)
);

GRANT SELECT ON public.kommo_lead_stage_events TO authenticated;
GRANT ALL ON public.kommo_lead_stage_events TO service_role;

ALTER TABLE public.kommo_lead_stage_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Autenticados leem historico de etapas"
  ON public.kommo_lead_stage_events FOR SELECT TO authenticated USING (true);

CREATE INDEX kommo_lead_stage_events_lead_idx ON public.kommo_lead_stage_events (lead_id, changed_at);
CREATE INDEX kommo_lead_stage_events_to_idx ON public.kommo_lead_stage_events (to_status_id, changed_at);

ALTER TABLE public.kommo_sync_state
  ADD COLUMN IF NOT EXISTS events_cursor_at bigint NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS events_backfill_done boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS events_count integer NOT NULL DEFAULT 0;