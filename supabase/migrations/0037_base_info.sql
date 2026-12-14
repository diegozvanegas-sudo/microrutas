-- Paso 37: 📚 Base de información: la fuente única de las vías principales por zona y de los mensajes que se repiten
-- en los reportes (RCD, voluminosos, material vegetal…). La usan Revisión, Informe diario y Tramos a revisar.
-- clase = 'via' (una vía principal de una zona) o el tipo de mensaje ('rcd', 'voluminosos', 'vegetal' u otro corto).
-- zona  = número de zona ('' = cualquier zona). texto = el nombre de la vía o la frase tal como sale en el reporte.
-- orden = posición en la lista; activo = false la esconde sin borrarla (lo ya escrito en reportes no cambia).
-- La ven todos los que tienen sesión; solo el administrador la cambia. Se puede correr varias veces sin dañar nada.

set search_path = public, extensions;

create table if not exists public.base_info (
  id          uuid primary key default gen_random_uuid(),
  clase       text not null check (clase ~ '^[a-z_]{2,30}$'),
  zona        text not null default '' check (char_length(zona) <= 10),
  texto       text not null check (char_length(texto) between 1 and 600),
  orden       integer not null default 0,
  activo      boolean not null default true,
  usuario     uuid references auth.users (id) on delete set null default auth.uid(),
  actualizado timestamptz not null default now()
);

create index if not exists base_info_clase on public.base_info (clase, zona, orden);

create or replace function public.base_info_firma()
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

drop trigger if exists base_info_firma on public.base_info;
create trigger base_info_firma before insert or update on public.base_info
for each row execute function public.base_info_firma();

alter table public.base_info enable row level security;

drop policy if exists "ver base info" on public.base_info;
create policy "ver base info" on public.base_info for select to authenticated using (true);
drop policy if exists "agregar base info" on public.base_info;
create policy "agregar base info" on public.base_info for insert to authenticated with check (public.es_admin());
drop policy if exists "cambiar base info" on public.base_info;
create policy "cambiar base info" on public.base_info for update to authenticated using (public.es_admin()) with check (public.es_admin());
drop policy if exists "borrar base info" on public.base_info;
create policy "borrar base info" on public.base_info for delete to authenticated using (public.es_admin());

-- Para empezar: las vías del reporte parcial de Occidente del 29/11/2026 (solo si la tabla está vacía)
insert into public.base_info (clase, zona, texto, orden)
select 'via', v.zona, v.texto, v.orden
from (values
  ('2', 'Carrera 65', 1), ('2', 'Autopista Norte', 2), ('2', 'Av Regional', 3), ('2', 'La Iguana', 4),
  ('4', 'Av San Juan', 1), ('4', 'Carrera 70', 2), ('4', 'Av Colombia', 3), ('4', 'Av 80', 4), ('4', 'Calle 48', 5)
) as v (zona, texto, orden)
where not exists (select 1 from public.base_info);
