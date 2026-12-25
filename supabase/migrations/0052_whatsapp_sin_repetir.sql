-- F12 · Un WhatsApp programado que quedó a medias (se tomó hace más de 15 minutos y no se supo cómo terminó) ya no se manda otra
-- vez solo: pudo haber salido. Queda en «error» con la explicación, para mirar el chat y decidir.
-- Se puede correr dos veces. Solo hace falta cuando se monte WhatsApp (docs/WHATSAPP_PENDIENTE.md).
create or replace function public.whatsapp_tomar_pendientes(cuantos integer default 20)
returns setof public.whatsapp_programados
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  update public.whatsapp_programados
  set estado = 'error', error = 'No se sabe si salió: mire el chat antes de enviarlo otra vez.'
  where estado = 'enviando' and tomado < now() - interval '15 minutes';
  return query
  update public.whatsapp_programados w set estado = 'enviando', intentos = w.intentos + 1, tomado = now()
  where w.id in (select id from public.whatsapp_programados
                 where estado = 'pendiente' and enviar_en <= now()
                 order by enviar_en limit greatest(1, least(cuantos, 50))
                 for update skip locked)
  returning w.*;
end;
$$;
revoke all on function public.whatsapp_tomar_pendientes(integer) from public, anon, authenticated;
grant execute on function public.whatsapp_tomar_pendientes(integer) to service_role;
