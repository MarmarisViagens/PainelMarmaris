-- Liga a sincronização do Kommo no Supabase novo. Rodar uma vez, depois de instalar a função kommo-sync.
-- A senha é gerada aqui dentro e nunca sai do banco. A anterior abria a sincronização do painel no Lovable.
update public.kommo_sync_config
   set secret = encode(extensions.gen_random_bytes(32), 'hex'),
       endpoint = 'https://zjgdqxzeeqvqqenizbws.supabase.co/functions/v1/kommo-sync'
 where id = 'default';

select cron.schedule('kommo-sync-15min', '*/15 * * * *', 'select public.trigger_kommo_sync();');
