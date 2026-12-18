CREATE TABLE public.commission_data (
  id text PRIMARY KEY,
  data jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.commission_data TO authenticated;
GRANT ALL ON public.commission_data TO service_role;
ALTER TABLE public.commission_data ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Super admin le comissoes" ON public.commission_data FOR SELECT TO authenticated USING (public.has_role(auth.uid(),'super_admin'));
CREATE POLICY "Super admin cria comissoes" ON public.commission_data FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(),'super_admin'));
CREATE POLICY "Super admin edita comissoes" ON public.commission_data FOR UPDATE TO authenticated USING (public.has_role(auth.uid(),'super_admin')) WITH CHECK (public.has_role(auth.uid(),'super_admin'));