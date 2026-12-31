-- Paso 56: ✏️ editar los lotes en 🌱 Manto Verde y sacar la plantilla PRECOODES con los cambios.
--   manto_lotes            un lote (microrruta) editado: descripción general, dirección, y sus secciones con nombre, texto y
--                          dibujo. Una fila por microrruta y solo de las editadas; las demás salen de los archivos del mapa.
--   manto_lotes_historial  cómo estaba antes de cada cambio. Nadie lo escribe a mano.
--   manto_plantilla        las filas del Excel oficial (privado), en su orden. Las carga `npm run plantilla`.
-- Ve, edita y descarga todo el que tenga acceso a Manto Verde (pedido de la interventoría, 31/12/2026).
-- Es una propuesta: no cambia los lotes, las áreas ni los descuentos de las demás secciones.
-- version: quien guarda dice sobre cuál trabajó; si otro guardó antes, no lo pisa.
-- Va después de 0055. Se puede correr varias veces sin dañar nada.

set search_path = public, extensions;

-- La misma regla de la página (src/secciones.js): «manto» va dentro de «mapa», y el administrador siempre entra
create or replace function public.entra_manto()
returns boolean
language sql stable
security definer
set search_path = public, extensions
as $$
  select public.es_admin() or (public.entra_microrutas()
    and not coalesce((select p.ocultas && array['manto', 'mapa'] from public.perfiles p where p.id = auth.uid()), false));
$$;
revoke all on function public.entra_manto() from public, anon;
grant execute on function public.entra_manto() to authenticated;

-- ¿Las secciones tienen la forma que lee la página? Una mal armada, mandada directo a la base, dañaría el mapa de los demás.
-- g = lista de partes; parte = lista de anillos; anillo = lista de enteros (pares, mínimo 4 puntos)
create or replace function public.manto_secciones_validas(s jsonb)
returns boolean
language plpgsql immutable
set search_path = public
as $$
declare x jsonb; p jsonb; r jsonb;
begin
  if s is null or jsonb_typeof(s) <> 'array' or jsonb_array_length(s) > 250 or octet_length(s::text) > 1000000 then return false; end if;
  for x in select * from jsonb_array_elements(s) loop
    if jsonb_typeof(x) <> 'object' or jsonb_typeof(x -> 'id') is distinct from 'string' or jsonb_typeof(x -> 'nombre') is distinct from 'string'
       or jsonb_typeof(x -> 'texto') is distinct from 'string' or jsonb_typeof(x -> 'g') is distinct from 'array' then return false; end if;
    if x ->> 'id' !~ '^[a-z0-9]{1,20}$' or char_length(x ->> 'nombre') > 80 or char_length(x ->> 'texto') > 4000 then return false; end if;
    for p in select * from jsonb_array_elements(x -> 'g') loop
      if jsonb_typeof(p) <> 'array' or jsonb_array_length(p) = 0 then return false; end if;
      for r in select * from jsonb_array_elements(p) loop
        if jsonb_typeof(r) <> 'array' or jsonb_array_length(r) < 8 or jsonb_array_length(r) % 2 <> 0
           or exists (select 1 from jsonb_array_elements(r) n where jsonb_typeof(n) <> 'number' or n::text !~ '^-?[0-9]{1,9}$') then return false; end if;
      end loop;
    end loop;
  end loop;
  return true;
end;
$$;
revoke all on function public.manto_secciones_validas(jsonb) from public, anon;
grant execute on function public.manto_secciones_validas(jsonb) to authenticated;

-- No se repite ni al volver un lote al original y editarlo de nuevo
create sequence if not exists public.manto_lotes_version;
revoke all on sequence public.manto_lotes_version from public, anon, authenticated;

create table if not exists public.manto_lotes (
  mr          text primary key check (mr ~ '^[A-Z0-9_]{3,40}$'),
  cuadrilla   text not null check (cuadrilla ~ '^[0-9]{1,2}$'),
  descripcion text not null check (char_length(descripcion) between 1 and 6000),
  direccion   text not null default '' check (char_length(direccion) <= 3000),
  estado      text not null default 'revisar' check (estado in ('revisar', 'clara', 'confirmar', 'sin_dibujo')),
  nota        text not null default '' check (char_length(nota) <= 1000),
  secciones   jsonb not null check (public.manto_secciones_validas(secciones)),
  dibujos     uuid[] not null default '{}' check (coalesce(array_length(dibujos, 1), 0) <= 1000),   -- los de manto_dibujos ya incluidos
  area        numeric not null default 0 check (area >= 0),
  version     bigint not null default 1,
  quien       text not null default '',
  usuario     uuid references auth.users (id) on delete set null,
  creado      timestamptz not null default now(),
  actualizado timestamptz not null default now()
);
create index if not exists manto_lotes_cuadrilla on public.manto_lotes (cuadrilla);

create table if not exists public.manto_lotes_historial (
  id      bigint generated always as identity primary key,
  mr      text not null,
  fila    jsonb not null,
  accion  text not null check (accion in ('cambiar', 'quitar')),
  quien   text not null default '',                  -- quién hizo el cambio que reemplazó esa versión
  usuario uuid references auth.users (id) on delete set null,
  cuando  timestamptz not null default now()
);
create index if not exists manto_lotes_historial_mr on public.manto_lotes_historial (mr, id desc);

create table if not exists public.manto_plantilla (
  n    integer primary key check (n > 0),            -- fila del Excel, sin contar el encabezado
  mr   text not null,
  fila jsonb not null check (jsonb_typeof(fila) = 'array')
);

create or replace function public.manto_lote_firma()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'UPDATE' then
    -- Al eliminar la cuenta, la llave foránea deja «usuario» vacío: no es un cambio del lote
    if pg_trigger_depth() > 1 and new.usuario is null then return new; end if;
    insert into public.manto_lotes_historial (mr, fila, accion, quien, usuario)
    values (old.mr, to_jsonb(old), 'cambiar', coalesce(public.nombre_usuario(auth.uid()), ''), auth.uid());
    new.mr := old.mr;
    new.creado := old.creado;
    new.cuadrilla := old.cuadrilla;
    new.version := nextval('public.manto_lotes_version');
    -- Quedan las últimas 50 versiones de cada lote
    delete from public.manto_lotes_historial h where h.mr = old.mr and h.id <= (select x.id from public.manto_lotes_historial x where x.mr = old.mr order by x.id desc offset 50 limit 1);
  elsif tg_op = 'DELETE' then
    insert into public.manto_lotes_historial (mr, fila, accion, quien, usuario)
    values (old.mr, to_jsonb(old), 'quitar', coalesce(public.nombre_usuario(auth.uid()), ''), auth.uid());
    return old;
  else
    new.creado := now();
    new.version := nextval('public.manto_lotes_version');
  end if;
  new.usuario := auth.uid();
  new.quien := coalesce(public.nombre_usuario(auth.uid()), '');
  new.actualizado := now();
  return new;
end;
$$;
revoke all on function public.manto_lote_firma() from public, anon, authenticated;
drop trigger if exists manto_lote_firma on public.manto_lotes;
create trigger manto_lote_firma before insert or update or delete on public.manto_lotes
for each row execute function public.manto_lote_firma();

alter table public.manto_lotes enable row level security;
alter table public.manto_lotes_historial enable row level security;
alter table public.manto_plantilla enable row level security;

drop policy if exists "ver lotes de manto" on public.manto_lotes;
create policy "ver lotes de manto" on public.manto_lotes for select to authenticated using ((select public.entra_manto()));
drop policy if exists "crear lotes de manto" on public.manto_lotes;
create policy "crear lotes de manto" on public.manto_lotes for insert to authenticated with check ((select public.entra_manto()));
drop policy if exists "editar lotes de manto" on public.manto_lotes;
create policy "editar lotes de manto" on public.manto_lotes for update to authenticated
  using ((select public.entra_manto())) with check ((select public.entra_manto()));
drop policy if exists "quitar lotes de manto" on public.manto_lotes;
create policy "quitar lotes de manto" on public.manto_lotes for delete to authenticated using ((select public.entra_manto()));
drop policy if exists "ver historial de manto" on public.manto_lotes_historial;
create policy "ver historial de manto" on public.manto_lotes_historial for select to authenticated using ((select public.entra_manto()));
drop policy if exists "ver plantilla de manto" on public.manto_plantilla;
create policy "ver plantilla de manto" on public.manto_plantilla for select to authenticated using ((select public.entra_manto()));

-- La misma regla restrictiva de 0025 y 0043
do $$
declare t text;
begin
  foreach t in array array['manto_lotes', 'manto_lotes_historial', 'manto_plantilla'] loop
    execute format('drop policy if exists "solo con acceso a microrrutas" on public.%I', t);
    execute format('create policy "solo con acceso a microrrutas" on public.%I as restrictive for all to authenticated '
                   'using ((select public.entra_microrutas())) with check ((select public.entra_microrutas()))', t);
  end loop;
end;
$$;

revoke all on public.manto_lotes, public.manto_lotes_historial, public.manto_plantilla from public, anon, authenticated;
grant select, insert, update, delete on public.manto_lotes to authenticated;
grant select on public.manto_lotes_historial, public.manto_plantilla to authenticated;
