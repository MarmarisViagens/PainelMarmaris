CREATE TABLE public.kommo_issues (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'aberto',
  priority text NOT NULL DEFAULT 'media',
  assignee_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  resolved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.kommo_issues TO authenticated;
GRANT ALL ON public.kommo_issues TO service_role;
ALTER TABLE public.kommo_issues ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Autenticados veem chamados" ON public.kommo_issues FOR SELECT TO authenticated USING (true);
CREATE POLICY "Criar chamados" ON public.kommo_issues FOR INSERT TO authenticated WITH CHECK (created_by = auth.uid());
CREATE POLICY "Editar chamados" ON public.kommo_issues FOR UPDATE TO authenticated
  USING (created_by = auth.uid() OR assignee_id = auth.uid() OR public.has_role(auth.uid(), 'admin'::public.app_role))
  WITH CHECK (created_by = auth.uid() OR assignee_id = auth.uid() OR public.has_role(auth.uid(), 'admin'::public.app_role));
CREATE POLICY "Apagar chamados" ON public.kommo_issues FOR DELETE TO authenticated
  USING (created_by = auth.uid() OR public.has_role(auth.uid(), 'admin'::public.app_role));
CREATE TRIGGER kommo_issues_set_updated_at BEFORE UPDATE ON public.kommo_issues
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.kommo_issue_comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  issue_id uuid NOT NULL REFERENCES public.kommo_issues(id) ON DELETE CASCADE,
  author_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  content text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.kommo_issue_comments TO authenticated;
GRANT ALL ON public.kommo_issue_comments TO service_role;
ALTER TABLE public.kommo_issue_comments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Autenticados veem comentarios" ON public.kommo_issue_comments FOR SELECT TO authenticated USING (true);
CREATE POLICY "Comentar" ON public.kommo_issue_comments FOR INSERT TO authenticated WITH CHECK (author_id = auth.uid());
CREATE POLICY "Editar proprio comentario" ON public.kommo_issue_comments FOR UPDATE TO authenticated
  USING (author_id = auth.uid()) WITH CHECK (author_id = auth.uid());
CREATE POLICY "Apagar proprio comentario" ON public.kommo_issue_comments FOR DELETE TO authenticated
  USING (author_id = auth.uid() OR public.has_role(auth.uid(), 'admin'::public.app_role));
CREATE TRIGGER kommo_issue_comments_set_updated_at BEFORE UPDATE ON public.kommo_issue_comments
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.kommo_issue_occurrences (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  issue_id uuid NOT NULL REFERENCES public.kommo_issues(id) ON DELETE CASCADE,
  reported_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  description text NOT NULL DEFAULT '',
  occurred_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.kommo_issue_occurrences TO authenticated;
GRANT ALL ON public.kommo_issue_occurrences TO service_role;
ALTER TABLE public.kommo_issue_occurrences ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Autenticados veem ocorrencias" ON public.kommo_issue_occurrences FOR SELECT TO authenticated USING (true);
CREATE POLICY "Registrar ocorrencia" ON public.kommo_issue_occurrences FOR INSERT TO authenticated WITH CHECK (reported_by = auth.uid());
CREATE POLICY "Apagar propria ocorrencia" ON public.kommo_issue_occurrences FOR DELETE TO authenticated
  USING (reported_by = auth.uid() OR public.has_role(auth.uid(), 'admin'::public.app_role));

INSERT INTO public.role_permissions (role, module_key, can_view, can_edit)
SELECT r, 'kommo_ajustes', true, r IN ('admin','super_admin','gestor')
FROM unnest(ARRAY['admin','super_admin','gestor','vendedor']::public.app_role[]) AS r
ON CONFLICT DO NOTHING;