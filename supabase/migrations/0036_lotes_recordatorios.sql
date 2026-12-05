-- Paso 36: 🔔 Recordatorios de lote (mapa rápido y Subsanaciones): «tengo que visitar este lote para…» (p. ej. evaluar si
-- se agranda). Cada recordatorio es de quien lo crea: nadie más lo ve ni lo cambia.
-- lote_id = el mismo identificador del mapa y de la pre-ruta (número de lote o, si no tiene, la microrruta).
-- lat/lon = el centro del lote cuando se creó (para poner la 🔔 en el mapa sin cargar la cuadrilla).
-- motivo = código corto de la lista de la página (agrandar, area, limites, otro…); la lista vive en la página.
-- Al cerrarlo: estado «hecho», resultado (qué se encontró) y evidencia (enlace al PDF de fotos en Drive).
-- Quién y cuándo lo pone la base. Se puede correr varias veces sin dañar nada.

set search_path = public, extensions;

create table if not exists public.lotes_recordatorios (
  id           uuid primary key default gen_random_uuid(),
  lote_id      text not null check (char_length(lote_id) between 1 and 40),
  mr           text not null default '' check (char_length(mr) <= 40),
  lote         text not null default '' check (char_length(lote) <= 40),
  lat          double precision check (lat is null or lat between -90 and 90),
  lon          double precision check (lon is null or lon between -180 and 180),
  motivo       text not null default 'otro' check (char_length(motivo) between 1 and 40),
  texto        text not null default '' check (char_length(texto) <= 1000),
  fecha_limite date,
  estado       text not null default 'pendiente' check (estado in ('pendiente', 'hecho')),
  resultado    text not null default '' check (char_length(resultado) <= 2000),
  evidencia    text not null default '' check (char_length(evidencia) <= 500),
  cerrado      timestamptz,
  usuario      uuid not null references auth.users (id) on delete cascade default auth.uid(),
  creado       timestamptz not null default now(),
  actualizado  timestamptz not null default now()
);

create index if not exists lotes_recordatorios_usuario on public.lotes_recordatorios (usuario, estado);

-- Quién y cuándo: siempre el de la sesión
create or replace function public.lote_recordatorio_firma()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.usuario := auth.uid();
  new.actualizado := now();
  if tg_op = 'INSERT' then new.creado := now(); else new.creado := old.creado; end if;
  return new;
end;
$$;

drop trigger if exists lote_recordatorio_firma on public.lotes_recordatorios;
create trigger lote_recordatorio_firma before insert or update on public.lotes_recordatorios
for each row execute function public.lote_recordatorio_firma();

alter table public.lotes_recordatorios enable row level security;

-- Solo los propios
drop policy if exists "ver mis recordatorios" on public.lotes_recordatorios;
create policy "ver mis recordatorios" on public.lotes_recordatorios for select to authenticated using (usuario = auth.uid());
drop policy if exists "crear recordatorio" on public.lotes_recordatorios;
create policy "crear recordatorio" on public.lotes_recordatorios for insert to authenticated with check (auth.uid() is not null);
drop policy if exists "cambiar mi recordatorio" on public.lotes_recordatorios;
create policy "cambiar mi recordatorio" on public.lotes_recordatorios for update to authenticated using (usuario = auth.uid()) with check (usuario = auth.uid());
drop policy if exists "borrar mi recordatorio" on public.lotes_recordatorios;
create policy "borrar mi recordatorio" on public.lotes_recordatorios for delete to authenticated using (usuario = auth.uid());

grant select, insert, update, delete on public.lotes_recordatorios to authenticated;
