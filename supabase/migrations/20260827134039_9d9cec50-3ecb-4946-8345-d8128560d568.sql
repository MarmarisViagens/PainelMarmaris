CREATE TABLE public.kommo_pipelines (
  id bigint PRIMARY KEY,
  name text NOT NULL DEFAULT '',
  sort integer NOT NULL DEFAULT 0,
  is_main boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.kommo_pipelines TO authenticated;
GRANT ALL ON public.kommo_pipelines TO service_role;
ALTER TABLE public.kommo_pipelines ENABLE ROW LEVEL SECURITY;
CREATE POLICY "kommo_pipelines_read" ON public.kommo_pipelines FOR SELECT TO authenticated USING (true);

CREATE TABLE public.kommo_statuses (
  id bigint NOT NULL,
  pipeline_id bigint NOT NULL,
  name text NOT NULL DEFAULT '',
  sort integer NOT NULL DEFAULT 0,
  type integer NOT NULL DEFAULT 0,
  color text,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (pipeline_id, id)
);
GRANT SELECT ON public.kommo_statuses TO authenticated;
GRANT ALL ON public.kommo_statuses TO service_role;
ALTER TABLE public.kommo_statuses ENABLE ROW LEVEL SECURITY;
CREATE POLICY "kommo_statuses_read" ON public.kommo_statuses FOR SELECT TO authenticated USING (true);

CREATE TABLE public.kommo_users (
  id bigint PRIMARY KEY,
  name text NOT NULL DEFAULT '',
  email text NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.kommo_users TO authenticated;
GRANT ALL ON public.kommo_users TO service_role;
ALTER TABLE public.kommo_users ENABLE ROW LEVEL SECURITY;
CREATE POLICY "kommo_users_read" ON public.kommo_users FOR SELECT TO authenticated USING (true);

CREATE TABLE public.kommo_loss_reasons (
  id bigint PRIMARY KEY,
  name text NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.kommo_loss_reasons TO authenticated;
GRANT ALL ON public.kommo_loss_reasons TO service_role;
ALTER TABLE public.kommo_loss_reasons ENABLE ROW LEVEL SECURITY;
CREATE POLICY "kommo_loss_reasons_read" ON public.kommo_loss_reasons FOR SELECT TO authenticated USING (true);

CREATE TABLE public.kommo_leads (
  id bigint PRIMARY KEY,
  name text NOT NULL DEFAULT '',
  price numeric NOT NULL DEFAULT 0,
  pipeline_id bigint,
  status_id bigint,
  responsible_user_id bigint,
  loss_reason_id bigint,
  is_won boolean NOT NULL DEFAULT false,
  is_lost boolean NOT NULL DEFAULT false,
  created_at_kommo timestamptz,
  updated_at_kommo timestamptz,
  closed_at timestamptz,
  synced_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX kommo_leads_created_idx ON public.kommo_leads (created_at_kommo);
CREATE INDEX kommo_leads_closed_idx ON public.kommo_leads (closed_at);
CREATE INDEX kommo_leads_resp_idx ON public.kommo_leads (responsible_user_id);
GRANT SELECT ON public.kommo_leads TO authenticated;
GRANT ALL ON public.kommo_leads TO service_role;
ALTER TABLE public.kommo_leads ENABLE ROW LEVEL SECURITY;
CREATE POLICY "kommo_leads_read" ON public.kommo_leads FOR SELECT TO authenticated USING (true);

CREATE TABLE public.kommo_sync_state (
  id text PRIMARY KEY,
  last_synced_at timestamptz,
  cursor_updated_at bigint NOT NULL DEFAULT 0,
  locked_until timestamptz,
  status text NOT NULL DEFAULT 'idle',
  last_error text,
  leads_count integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.kommo_sync_state TO authenticated;
GRANT ALL ON public.kommo_sync_state TO service_role;
ALTER TABLE public.kommo_sync_state ENABLE ROW LEVEL SECURITY;
CREATE POLICY "kommo_sync_state_read" ON public.kommo_sync_state FOR SELECT TO authenticated USING (true);
INSERT INTO public.kommo_sync_state (id) VALUES ('default');