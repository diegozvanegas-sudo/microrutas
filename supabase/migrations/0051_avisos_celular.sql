-- Paso 51: 🔔 avisos en el celular (N6 de la auditoría). Cada persona activa los avisos en su equipo y aquí queda la dirección
-- que da el navegador para mandárselos. La función «avisos» la usa cada mañana.
-- Cada uno ve y quita solo los suyos. Si se elimina la cuenta, se borran.
-- Sola no manda nada: falta desplegar la función y programarla (docs/AVISOS_CELULAR.md).
-- Va después de 0050. Se puede correr varias veces sin dañar nada.

set search_path = public, extensions;

create table if not exists public.avisos_equipos (
  direccion   text primary key check (direccion ~ '^https://' and char_length(direccion) <= 1000),
  p256dh      text not null check (char_length(p256dh) between 20 and 200),
  auth        text not null check (char_length(auth) between 8 and 100),
  usuario     uuid not null references auth.users (id) on delete cascade default auth.uid(),
  creado      timestamptz not null default now()
);
create index if not exists avisos_equipos_usuario_idx on public.avisos_equipos (usuario);

alter table public.avisos_equipos enable row level security;
drop policy if exists "ver mis avisos" on public.avisos_equipos;
create policy "ver mis avisos" on public.avisos_equipos for select to authenticated using (usuario = auth.uid());
drop policy if exists "activar avisos" on public.avisos_equipos;
create policy "activar avisos" on public.avisos_equipos for insert to authenticated with check (usuario = auth.uid());
drop policy if exists "quitar mis avisos" on public.avisos_equipos;
create policy "quitar mis avisos" on public.avisos_equipos for delete to authenticated using (usuario = auth.uid());

-- La misma regla restrictiva de 0025 y 0043
do $$
declare t text;
begin
  foreach t in array array['avisos_equipos'] loop
    execute format('drop policy if exists "solo con acceso a microrrutas" on public.%I', t);
    execute format('create policy "solo con acceso a microrrutas" on public.%I as restrictive for all to authenticated '
                   'using ((select public.entra_microrutas())) with check ((select public.entra_microrutas()))', t);
  end loop;
end;
$$;

revoke all on public.avisos_equipos from public, anon, authenticated;
grant select, insert, delete on public.avisos_equipos to authenticated;
grant select, delete on public.avisos_equipos to service_role;

-- Lo que se le dice a cada quien: solo cantidades, sin nombres, direcciones ni lotes (el aviso se ve con el celular bloqueado).
-- Solo cuenta a quien activó los avisos. La usa la función «avisos» con la llave de servicio.
create or replace function public.avisos_del_dia()
returns table (usuario uuid, visitas bigint, pqr bigint, recordatorios bigint)
language sql
stable
security definer
set search_path = public, extensions
as $$
  select u.usuario,
    (select count(*) from public.visitas v where v.creado_por = u.usuario and v.estado = 'PENDIENTE'),
    (select count(*) from public.pqrs p where p.usuario = u.usuario and p.estado = 'abierto'),
    (select count(*) from public.lotes_recordatorios r where r.usuario = u.usuario and r.estado = 'pendiente'
       and r.fecha_limite <= (now() at time zone 'America/Bogota')::date)
  from (select distinct a.usuario from public.avisos_equipos a) u;
$$;
revoke all on function public.avisos_del_dia() from public, anon, authenticated;
grant execute on function public.avisos_del_dia() to service_role;

-- La tarea programada se identifica con un secreto de Vault, como la de WhatsApp (0020)
create or replace function public.avisos_cron_ok(secreto text)
returns boolean
language sql
security definer
set search_path = public, extensions
as $$
  select exists (select 1 from vault.decrypted_secrets s where s.name = 'avisos_cron' and s.decrypted_secret = secreto and coalesce(secreto, '') <> '');
$$;
revoke all on function public.avisos_cron_ok(text) from public, anon, authenticated;
grant execute on function public.avisos_cron_ok(text) to service_role;
