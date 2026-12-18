CREATE TABLE public.area_maturity (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  area_id uuid NOT NULL REFERENCES public.areas(id) ON DELETE CASCADE,
  month date NOT NULL,
  scores jsonb NOT NULL DEFAULT '{}'::jsonb,
  strengths text NOT NULL DEFAULT '',
  weaknesses text NOT NULL DEFAULT '',
  action_plan text NOT NULL DEFAULT '',
  updated_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (area_id, month)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.area_maturity TO authenticated;
GRANT ALL ON public.area_maturity TO service_role;

ALTER TABLE public.area_maturity ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated can read maturity"
  ON public.area_maturity FOR SELECT TO authenticated USING (true);

CREATE POLICY "Super admin can insert maturity"
  ON public.area_maturity FOR INSERT TO authenticated
  WITH CHECK (public.has_role(auth.uid(), 'super_admin'::public.app_role));

CREATE POLICY "Super admin can update maturity"
  ON public.area_maturity FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin'::public.app_role))
  WITH CHECK (public.has_role(auth.uid(), 'super_admin'::public.app_role));

CREATE POLICY "Super admin can delete maturity"
  ON public.area_maturity FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin'::public.app_role));

CREATE TRIGGER area_maturity_set_updated_at
  BEFORE UPDATE ON public.area_maturity
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();