CREATE TABLE public.kommo_negotiation_daily (
  pipeline_id bigint NOT NULL,
  day date NOT NULL,
  checked_at timestamptz NOT NULL,
  stages jsonb NOT NULL,
  rows jsonb NOT NULL,
  PRIMARY KEY (pipeline_id, day)
);
GRANT SELECT ON public.kommo_negotiation_daily TO authenticated;
GRANT ALL ON public.kommo_negotiation_daily TO service_role;
ALTER TABLE public.kommo_negotiation_daily ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Funnel users read daily negotiations" ON public.kommo_negotiation_daily FOR SELECT TO authenticated USING (public.has_module_perm(auth.uid(), 'funnel', false));
COMMENT ON TABLE public.kommo_negotiation_daily IS 'Latest complete live Kommo open-lead snapshot per Sao Paulo day. Missing days are unknown, not zero. Only the authorized Kommo sync writes snapshots.';