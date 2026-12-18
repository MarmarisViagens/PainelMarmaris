CREATE TABLE public.fin_data (
  id text PRIMARY KEY DEFAULT 'default',
  data jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.fin_data TO authenticated;
GRANT ALL ON public.fin_data TO service_role;
ALTER TABLE public.fin_data ENABLE ROW LEVEL SECURITY;
CREATE POLICY "fin ver" ON public.fin_data FOR SELECT TO authenticated
  USING (public.has_module_perm(auth.uid(), 'financeiro', false) OR public.has_role(auth.uid(), 'super_admin'));
CREATE POLICY "fin inserir" ON public.fin_data FOR INSERT TO authenticated
  WITH CHECK (public.has_module_perm(auth.uid(), 'financeiro', true) OR public.has_role(auth.uid(), 'super_admin'));
CREATE POLICY "fin editar" ON public.fin_data FOR UPDATE TO authenticated
  USING (public.has_module_perm(auth.uid(), 'financeiro', true) OR public.has_role(auth.uid(), 'super_admin'))
  WITH CHECK (public.has_module_perm(auth.uid(), 'financeiro', true) OR public.has_role(auth.uid(), 'super_admin'));
INSERT INTO public.role_permissions (role, module_key, can_view, can_edit)
SELECT r.role, 'financeiro', r.role IN ('super_admin','admin'), r.role IN ('super_admin','admin')
FROM (SELECT unnest(enum_range(NULL::public.app_role)) AS role) r
WHERE NOT EXISTS (SELECT 1 FROM public.role_permissions rp WHERE rp.role = r.role AND rp.module_key = 'financeiro');