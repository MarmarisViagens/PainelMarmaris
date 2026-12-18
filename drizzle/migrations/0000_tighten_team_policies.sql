CREATE OR REPLACE FUNCTION public.is_active_member(_user uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT _user IS NOT NULL AND _user = auth.uid() AND EXISTS (
    SELECT 1 FROM public.profiles WHERE id = _user AND active = true)
$$;

DO $$
DECLARE r record;
BEGIN
  FOR r IN SELECT tablename, policyname FROM pg_policies
    WHERE schemaname='public' AND cmd='SELECT' AND qual='true'
      AND tablename IN ('area_maturity','areas','content_comments','content_items','content_reactions',
        'kommo_automation_notes','kommo_issue_comments','kommo_issue_occurrences','kommo_issues',
        'kommo_lead_stage_events','kommo_leads','kommo_loss_reasons','kommo_pipelines','kommo_statuses',
        'kommo_sync_state','kommo_users','org_settings','role_permissions')
  LOOP
    EXECUTE format('ALTER POLICY %I ON public.%I USING (public.is_active_member(auth.uid()))', r.policyname, r.tablename);
  END LOOP;
END $$;

ALTER POLICY content_items_update ON public.content_items
  USING (public.is_active_member(auth.uid())) WITH CHECK (public.is_active_member(auth.uid()));
ALTER POLICY "Autenticados criam notificações" ON public.notifications
  WITH CHECK (public.is_active_member(auth.uid()));

ALTER POLICY content_files_select ON storage.objects
  USING (bucket_id = 'content-files' AND public.is_active_member(auth.uid()));
ALTER POLICY content_files_insert ON storage.objects
  WITH CHECK (bucket_id = 'content-files' AND public.is_active_member(auth.uid()) AND owner = auth.uid());
ALTER POLICY content_files_update ON storage.objects
  USING (bucket_id = 'content-files' AND public.is_active_member(auth.uid()) AND (owner = auth.uid() OR public.has_role(auth.uid(),'admin')));
ALTER POLICY content_files_delete ON storage.objects
  USING (bucket_id = 'content-files' AND public.is_active_member(auth.uid()) AND (owner = auth.uid() OR public.has_role(auth.uid(),'admin')));