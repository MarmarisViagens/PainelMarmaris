CREATE TABLE public.kommo_automation_notes (
  bot_id bigint PRIMARY KEY,
  description text NOT NULL DEFAULT '',
  updated_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.kommo_automation_notes TO authenticated;
GRANT ALL ON public.kommo_automation_notes TO service_role;

ALTER TABLE public.kommo_automation_notes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Autenticados leem descricoes"
  ON public.kommo_automation_notes FOR SELECT TO authenticated USING (true);

CREATE POLICY "Admins escrevem descricoes"
  ON public.kommo_automation_notes FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'super_admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'super_admin'));

CREATE TRIGGER kommo_automation_notes_updated_at
  BEFORE UPDATE ON public.kommo_automation_notes
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();