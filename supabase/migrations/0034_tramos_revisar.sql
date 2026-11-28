-- Paso 34: 🚶 Tramos a revisar (menú Aseo, tramos.html).
-- Lo que piden revisar en los recorridos de la Interventoría del Área de Servicio de Aseo: una calle «entre», un cruce o los
-- alrededores de un sitio (La Macarena, el estadio…). Queda pendiente hasta que se revisa; al revisarlo se marcan los
-- hallazgos y queda el mensaje que se mandó al grupo.
-- geo = lo dibujado en el 🗺️ Mapa rápido: { puntos: [[lat, lon]], lineas: [[[lat, lon], …]], areas: [[[lat, lon], …]], auto }
-- (auto: ubicado solo desde el texto, aproximado). La página no toca geo y el mapa solo toca geo y actualizado.
-- quitado = se borró de la lista (deja de verse, pero queda el registro).
-- Es de todo el equipo, como los puntos críticos (0033): cualquiera con sesión agrega, corrige o revisa; queda quién lo
-- cambió por última vez. Se puede correr varias veces sin dañar nada.

set search_path = public, extensions;

create table if not exists public.tramos_revisar (
  id          text primary key check (char_length(id) between 3 and 60),
  fecha       date,
  zona        text not null default '' check (char_length(zona) <= 40),
  tramo       text not null default '' check (char_length(tramo) <= 600),
  tipo        text not null default 'previo' check (tipo in ('previo', 'recorrido', 'evento', 'seguimiento')),
  estado      text not null default 'pendiente' check (estado in ('pendiente', 'revisado')),
  hallazgos   text[] not null default '{}' check (coalesce(array_length(hallazgos, 1), 0) <= 20),
  companero   text not null default '' check (char_length(companero) <= 80),
  menciones   text not null default '' check (char_length(menciones) <= 300),
  admin       boolean not null default false,
  nota        text not null default '' check (char_length(nota) <= 1000),
  mensaje     text not null default '' check (char_length(mensaje) <= 3000),
  geo         jsonb check (geo is null or pg_column_size(geo) <= 60000),
  quitado     boolean not null default false,
  usuario     uuid not null references auth.users (id) on delete cascade default auth.uid(),
  creado      timestamptz not null default now(),
  actualizado timestamptz not null default now()
);

create index if not exists tramos_revisar_fecha on public.tramos_revisar (fecha desc);

alter table public.tramos_revisar enable row level security;

drop policy if exists "ver tramos" on public.tramos_revisar;
create policy "ver tramos" on public.tramos_revisar for select to authenticated using (true);
drop policy if exists "agregar tramo" on public.tramos_revisar;
create policy "agregar tramo" on public.tramos_revisar for insert to authenticated with check (usuario = auth.uid());
drop policy if exists "corregir tramo" on public.tramos_revisar;
create policy "corregir tramo" on public.tramos_revisar for update to authenticated
  using (true) with check (usuario = auth.uid());

grant select, insert, update on public.tramos_revisar to authenticated;
