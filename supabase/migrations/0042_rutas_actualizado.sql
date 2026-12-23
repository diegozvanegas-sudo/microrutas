-- Paso 42: la pre-ruta avisa en todos los equipos del mismo usuario (celular y PC).
-- Cada parada lleva «actualizado» (lo pone la base, no el reloj del equipo). Guardar una cuadrilla borra sus
-- paradas y las vuelve a crear, así que una fila borrada ya no puede avisar: «rutas_version» guarda una hora
-- por usuario y se mueve en cada alta, cambio o borrado. Si esa hora no cambió, el equipo no vuelve a bajar
-- las paradas. Se puede correr varias veces sin dañar nada.

set search_path = public, extensions;

alter table public.rutas add column if not exists actualizado timestamptz;
update public.rutas set actualizado = now() where actualizado is null;
alter table public.rutas alter column actualizado set default now();
alter table public.rutas alter column actualizado set not null;

create index if not exists rutas_usuario_actualizado_idx on public.rutas (usuario, actualizado);

-- La hora la pone la base. Un equipo con el reloj mal no adelanta ni atrasa la marca.
create or replace function public.rutas_poner_actualizado()
returns trigger
language plpgsql
as $$
begin
  new.actualizado := now();
  return new;
end;
$$;

drop trigger if exists rutas_poner_actualizado on public.rutas;
create trigger rutas_poner_actualizado before insert or update on public.rutas
for each row execute function public.rutas_poner_actualizado();

-- Una hora por usuario. Sigue existiendo aunque la cuadrilla se haya quitado por completo.
create table if not exists public.rutas_version (
  usuario     uuid primary key references auth.users (id) on delete cascade,
  actualizado timestamptz not null default now()
);

create or replace function public.rutas_tocar_version()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  quien uuid := coalesce(new.usuario, old.usuario);
begin
  if quien is not null then
    insert into public.rutas_version (usuario, actualizado) values (quien, now())
    on conflict (usuario) do update set actualizado = now();
  end if;
  return coalesce(new, old);
end;
$$;

drop trigger if exists rutas_tocar_version on public.rutas;
create trigger rutas_tocar_version after insert or update or delete on public.rutas
for each row execute function public.rutas_tocar_version();

insert into public.rutas_version (usuario, actualizado)
select usuario, max(actualizado) from public.rutas where usuario is not null group by usuario
on conflict (usuario) do update set actualizado = excluded.actualizado;

alter table public.rutas_version enable row level security;

drop policy if exists "ver mi version de pre-ruta" on public.rutas_version;
create policy "ver mi version de pre-ruta" on public.rutas_version
  for select to authenticated using (usuario = auth.uid());

revoke all on public.rutas_version from public, anon, authenticated;
grant select on public.rutas_version to authenticated;
