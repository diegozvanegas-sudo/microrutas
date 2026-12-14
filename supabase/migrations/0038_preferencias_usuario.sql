-- Paso 38: preferencias de cada usuario guardadas en su cuenta (las mismas en su computador y su celular).
-- clave = qué preferencia ('mapa_defecto': lo que el ⭐ Mapa rápido abre prendido: cuadrillas, capas, herramientas y el
-- filtro de la ruta). datos = el contenido, como lo guarda la página. Cada fila es de su dueño: nadie más la ve ni la cambia.
-- Se puede correr varias veces sin dañar nada.

set search_path = public, extensions;

create table if not exists public.preferencias_usuario (
  usuario     uuid not null references auth.users (id) on delete cascade default auth.uid(),
  clave       text not null check (clave ~ '^[a-z_]{2,40}$'),
  datos       jsonb not null default '{}'::jsonb check (pg_column_size(datos) <= 20000),
  actualizado timestamptz not null default now(),
  primary key (usuario, clave)
);

create or replace function public.preferencia_firma()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.usuario := auth.uid();
  new.actualizado := now();
  return new;
end;
$$;

drop trigger if exists preferencia_firma on public.preferencias_usuario;
create trigger preferencia_firma before insert or update on public.preferencias_usuario
for each row execute function public.preferencia_firma();

alter table public.preferencias_usuario enable row level security;

drop policy if exists "ver mis preferencias" on public.preferencias_usuario;
create policy "ver mis preferencias" on public.preferencias_usuario for select to authenticated using (usuario = auth.uid());
drop policy if exists "crear mi preferencia" on public.preferencias_usuario;
create policy "crear mi preferencia" on public.preferencias_usuario for insert to authenticated with check (auth.uid() is not null);
drop policy if exists "cambiar mi preferencia" on public.preferencias_usuario;
create policy "cambiar mi preferencia" on public.preferencias_usuario for update to authenticated using (usuario = auth.uid()) with check (usuario = auth.uid());
drop policy if exists "borrar mi preferencia" on public.preferencias_usuario;
create policy "borrar mi preferencia" on public.preferencias_usuario for delete to authenticated using (usuario = auth.uid());
