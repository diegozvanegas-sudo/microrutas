-- Paso 40: 📝 Revisión de descripciones de lotes en el Mapa rápido (piloto Cuadrilla 4, 15/12/2026; antes en Excel).
-- Dos tablas, las dos solo para quien puede ver el contrato (puede_ver_contrato(), 0007: admin o perfiles.ver_contrato):
--   lotes_desc_oficial  la descripción oficial de cada microrruta (BD de programaciones PRECOODES, privada) y la alerta
--                       automática contra la capa del mapa. La carga `npm run descripciones` (scripts/cargar_descripciones.mjs)
--                       desde datos/contrato/descripciones_oficiales.json; desde la página solo se lee.
--   lotes_desc_revision lo que el equipo revisó, una fila por microrruta (así se marcan también las que no tienen mapa):
--                       las 3 preguntas, la claridad del texto, el ESTADO de la descripción (solo el texto; el dibujo va en
--                       «mapa»), observaciones y la descripción propuesta. Es de todo el equipo con permiso de contrato, como
--                       lotes_revisados (0035): el último que guarda queda. Quién y cuándo lo pone la base.
-- Lo propuesto no cambia la descripción oficial: es el soporte para pedir el cambio a EMVARIAS.
-- Se puede correr varias veces sin dañar nada.

set search_path = public, extensions;

create table if not exists public.lotes_desc_oficial (
  mr          text primary key check (char_length(mr) between 1 and 40),
  cuadrilla   text not null default '' check (char_length(cuadrilla) <= 10),
  lote        text not null default '' check (char_length(lote) <= 40),
  descripcion text not null default '',
  direccion   text not null default '',
  area        numeric check (area is null or area >= 0),          -- área del contrato (m²)
  frecuencia  text not null default '',
  prog        text not null default '',                           -- semana-día, p. ej. «S1-D2 y S3-D2»
  obs         text not null default '',                           -- observación de la BD
  alerta      smallint not null default 0 check (alerta between 0 and 2),   -- 0 🟢 · 1 🟡 · 2 🔴 (solo para priorizar)
  motivo      text not null default '',
  npol        integer not null default 0 check (npol >= 0),       -- polígonos oficiales (sin los APROX)
  area_dib    numeric check (area_dib is null or area_dib >= 0),  -- área dibujada (m²)
  texto_mapa  text not null default '',
  fuente      text not null default '',
  actualizado timestamptz not null default now()
);
create index if not exists lotes_desc_oficial_cuadrilla on public.lotes_desc_oficial (cuadrilla);

alter table public.lotes_desc_oficial enable row level security;
drop policy if exists "ver descripciones oficiales" on public.lotes_desc_oficial;
create policy "ver descripciones oficiales" on public.lotes_desc_oficial for select to authenticated
  using (public.puede_ver_contrato());
revoke all on public.lotes_desc_oficial from public, anon, authenticated;
grant select on public.lotes_desc_oficial to authenticated;

create table if not exists public.lotes_desc_revision (
  mr          text primary key check (char_length(mr) between 1 and 40),
  dir_ok      text not null default '' check (dir_ok in ('', 'si', 'no', 'parcial')),
  area_ok     text not null default '' check (area_ok in ('', 'si', 'no')),
  mapa        text not null default '' check (mapa in ('', 'completo', 'falta', 'sobra', 'no_corresponde', 'sin_oficial')),
  claridad    text not null default '' check (claridad in ('', 'clara', 'vaga')),
  estado      text not null default '' check (estado in ('', 'coincide', 'no_coincide', 'campo')),   -- '' = sin calificar
  obs         text not null default '' check (char_length(obs) <= 2000),
  propuesta   text not null default '' check (char_length(propuesta) <= 3000),
  quien       text not null default '',
  usuario     uuid references auth.users (id) on delete set null,
  creado      timestamptz not null default now(),
  actualizado timestamptz not null default now()
);

-- Quién y cuándo: el de la sesión. Sin sesión (solo la carga de propuestas de scripts/cargar_descripciones.mjs, con la
-- conexión directa) se respeta lo que trae.
create or replace function public.lote_desc_revision_firma()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null then
    new.usuario := auth.uid();
    new.quien := coalesce(public.nombre_usuario(auth.uid()), '');
  end if;
  new.actualizado := now();
  if tg_op = 'INSERT' then new.creado := now(); else new.creado := old.creado; end if;
  return new;
end;
$$;
revoke all on function public.lote_desc_revision_firma() from public, anon, authenticated;

drop trigger if exists lote_desc_revision_firma on public.lotes_desc_revision;
create trigger lote_desc_revision_firma before insert or update on public.lotes_desc_revision
for each row execute function public.lote_desc_revision_firma();

alter table public.lotes_desc_revision enable row level security;
drop policy if exists "ver revisiones de descripcion" on public.lotes_desc_revision;
create policy "ver revisiones de descripcion" on public.lotes_desc_revision for select to authenticated
  using (public.puede_ver_contrato());
drop policy if exists "revisar descripcion" on public.lotes_desc_revision;
create policy "revisar descripcion" on public.lotes_desc_revision for insert to authenticated
  with check (public.puede_ver_contrato());
drop policy if exists "cambiar revision de descripcion" on public.lotes_desc_revision;
create policy "cambiar revision de descripcion" on public.lotes_desc_revision for update to authenticated
  using (public.puede_ver_contrato()) with check (public.puede_ver_contrato());
drop policy if exists "quitar revision de descripcion" on public.lotes_desc_revision;
create policy "quitar revision de descripcion" on public.lotes_desc_revision for delete to authenticated
  using (public.puede_ver_contrato());

revoke all on public.lotes_desc_revision from public, anon, authenticated;
grant select, insert, update, delete on public.lotes_desc_revision to authenticated;
