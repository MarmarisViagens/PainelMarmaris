CREATE TABLE public.chat_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sender_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  recipient_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  content text NOT NULL,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.chat_messages TO authenticated;
GRANT ALL ON public.chat_messages TO service_role;

ALTER TABLE public.chat_messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Ver mensagens próprias" ON public.chat_messages
  FOR SELECT TO authenticated
  USING (sender_id = auth.uid() OR recipient_id = auth.uid());

CREATE POLICY "Enviar mensagens como si mesmo" ON public.chat_messages
  FOR INSERT TO authenticated
  WITH CHECK (sender_id = auth.uid() AND recipient_id <> auth.uid());

CREATE POLICY "Destinatário marca como lida" ON public.chat_messages
  FOR UPDATE TO authenticated
  USING (recipient_id = auth.uid())
  WITH CHECK (recipient_id = auth.uid());

CREATE POLICY "Remetente apaga a própria mensagem" ON public.chat_messages
  FOR DELETE TO authenticated
  USING (sender_id = auth.uid());

CREATE INDEX chat_messages_pair_idx ON public.chat_messages (sender_id, recipient_id, created_at DESC);
CREATE INDEX chat_messages_recipient_idx ON public.chat_messages (recipient_id, created_at DESC);

ALTER PUBLICATION supabase_realtime ADD TABLE public.chat_messages;