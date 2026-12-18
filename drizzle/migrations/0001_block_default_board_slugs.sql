CREATE OR REPLACE FUNCTION public.block_default_board_slugs()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.slug IN ('comercial','direcao','financeiro','marketing','operacional') THEN
    RAISE EXCEPTION 'Listas padrão não podem mais ser criadas automaticamente';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER task_boards_block_default_slugs BEFORE INSERT ON public.task_boards
FOR EACH ROW EXECUTE FUNCTION public.block_default_board_slugs();