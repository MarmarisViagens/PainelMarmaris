CREATE POLICY "Autenticados veem anexos de tarefas" ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'task-files');
CREATE POLICY "Autenticados enviam anexos de tarefas" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'task-files');
CREATE POLICY "Autenticados atualizam anexos de tarefas" ON storage.objects FOR UPDATE TO authenticated USING (bucket_id = 'task-files') WITH CHECK (bucket_id = 'task-files');
CREATE POLICY "Autenticados removem anexos de tarefas" ON storage.objects FOR DELETE TO authenticated USING (bucket_id = 'task-files');