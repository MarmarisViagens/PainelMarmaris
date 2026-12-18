REVOKE EXECUTE ON FUNCTION public.is_board_owner(uuid, uuid) FROM public, anon;
REVOKE EXECUTE ON FUNCTION public.is_board_member(uuid, uuid) FROM public, anon;
REVOKE EXECUTE ON FUNCTION public.is_board_related(uuid, uuid) FROM public, anon;
REVOKE EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.is_board_owner(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_board_member(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_board_related(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated;