REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.set_updated_at() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.can_access_chat_file(text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.can_access_task_file(text) FROM PUBLIC, anon;