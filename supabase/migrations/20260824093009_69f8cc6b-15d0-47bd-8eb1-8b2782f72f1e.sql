
CREATE OR REPLACE FUNCTION public.can_access_chat_file(_name text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT auth.uid() IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.chat_messages m
    WHERE m.attachment_url = _name
      AND (m.sender_id = auth.uid() OR m.recipient_id = auth.uid()
           OR (m.group_id IS NOT NULL AND public.is_chat_group_member(m.group_id, auth.uid())))
  )
$$;
REVOKE ALL ON FUNCTION public.can_access_chat_file(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_access_chat_file(text) TO authenticated, service_role;

CREATE POLICY "Chat: enviar anexo na propria pasta" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'chat-files' AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY "Chat: ver anexos permitidos" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'chat-files' AND ((storage.foldername(name))[1] = auth.uid()::text OR public.can_access_chat_file(name)));
CREATE POLICY "Chat: apagar proprios anexos" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'chat-files' AND (storage.foldername(name))[1] = auth.uid()::text);
