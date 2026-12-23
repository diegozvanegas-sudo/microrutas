-- Paso 41: cuánto se demora cada lectura de 🔍 Auditar ZIP.
-- La página (con la sesión de quien está leyendo) escribe una fila por lectura y la va actualizando.
-- El motor del PC no tiene sesión de Supabase, así que no escribe aquí.
-- Sirve para comparar modelo, llamadas a la vez y fotos por llamada. No guarda fotos ni rutas del PC.
-- Cada quien ve y cambia las suyas; el administrador ve todas. Se puede correr varias veces sin dañar nada.

set search_path = public, extensions;

create table if not exists public.auditorias_zv_tiempos (
  id            uuid primary key default gen_random_uuid(),
  corrida       text not null check (char_length(corrida) between 3 and 80),  -- id del ZIP en el motor + inicio, para actualizar la misma lectura
  quincena      text not null default '' check (char_length(quincena) <= 160),
  fuente        text not null default '' check (char_length(fuente) <= 200),  -- nombre del ZIP, sin ruta
  tipo          text not null default 'lectura' check (char_length(tipo) <= 20),
  prueba        boolean not null default false,
  modelo        text not null default '' check (char_length(modelo) <= 80),
  paralelo      smallint check (paralelo is null or paralelo >= 1),            -- llamadas a Claude a la vez
  lote          smallint check (lote is null or lote >= 1),                    -- fotos que mira cada llamada
  fotos_total   integer check (fotos_total is null or fotos_total >= 0),
  fotos_leidas  integer not null default 0 check (fotos_leidas >= 0),
  inicio        timestamptz,
  fin           timestamptz,
  segundos      integer check (segundos is null or segundos >= 0),
  fotos_por_min numeric(8,1) check (fotos_por_min is null or fotos_por_min >= 0),
  tokens_entrada bigint check (tokens_entrada is null or tokens_entrada >= 0),
  tokens_salida  bigint check (tokens_salida is null or tokens_salida >= 0),
  tokens_cache   bigint check (tokens_cache is null or tokens_cache >= 0),
  estado        text not null default '' check (char_length(estado) <= 20),
  usuario       uuid not null references auth.users (id) on delete cascade default auth.uid(),
  actualizado   timestamptz not null default now(),
  unique (usuario, corrida)
);
create index if not exists auditorias_zv_tiempos_usuario_idx on public.auditorias_zv_tiempos (usuario, inicio desc);

alter table public.auditorias_zv_tiempos enable row level security;

drop policy if exists "ver tiempos propios" on public.auditorias_zv_tiempos;
create policy "ver tiempos propios" on public.auditorias_zv_tiempos for select to authenticated
  using (usuario = auth.uid() or public.es_admin());
drop policy if exists "crear tiempo" on public.auditorias_zv_tiempos;
create policy "crear tiempo" on public.auditorias_zv_tiempos for insert to authenticated
  with check (usuario = auth.uid());
drop policy if exists "cambiar tiempos propios" on public.auditorias_zv_tiempos;
create policy "cambiar tiempos propios" on public.auditorias_zv_tiempos for update to authenticated
  using (usuario = auth.uid()) with check (usuario = auth.uid());
drop policy if exists "eliminar tiempos propios" on public.auditorias_zv_tiempos;
create policy "eliminar tiempos propios" on public.auditorias_zv_tiempos for delete to authenticated
  using (usuario = auth.uid());

revoke all on public.auditorias_zv_tiempos from anon;
grant select, insert, update, delete on public.auditorias_zv_tiempos to authenticated;

alter table public.auditorias_zv_tiempos
  add column if not exists tokens_entrada bigint check (tokens_entrada is null or tokens_entrada >= 0),
  add column if not exists tokens_salida bigint check (tokens_salida is null or tokens_salida >= 0),
  add column if not exists tokens_cache bigint check (tokens_cache is null or tokens_cache >= 0);
