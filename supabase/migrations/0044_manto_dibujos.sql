-- Paso 44: ✏️ Dibujar parte en 🌱 Manto Verde (manto_verde.html). Lo que el equipo dibuja sobre el mapa: una parte que
-- también es del lote («agregar») o un pedazo que sobra («quitar»). Es una propuesta: no cambia lotes, áreas ni descuentos.
-- forma = [[lon, lat], …], sin repetir el primer punto.
-- Todos con acceso a Microrrutas ven y dibujan; cada uno corrige y borra lo suyo, y el administrador, todo.
-- Quién y cuándo lo pone la base. Si se elimina una cuenta, sus dibujos quedan (con el nombre).
-- Va después de 0043. Se puede correr varias veces sin dañar nada.

set search_path = public, extensions;

create table if not exists public.manto_dibujos (
  id          uuid primary key default gen_random_uuid(),
  mr          text not null check (mr ~ '^[A-Z0-9_]{3,40}$'),
  tipo        text not null check (tipo in ('agregar', 'quitar')),
  forma       jsonb not null check (case when jsonb_typeof(forma) = 'array' then jsonb_array_length(forma) between 3 and 200 else false end
                                    and pg_column_size(forma) <= 20000),
  quien       text not null default '',
  usuario     uuid references auth.users (id) on delete set null default auth.uid(),
  creado      timestamptz not null default now(),
  actualizado timestamptz not null default now()
);

create or replace function public.manto_dibujo_firma()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    new.usuario := auth.uid();
    new.quien := coalesce(public.nombre_usuario(auth.uid()), '');
    new.creado := now();
  else
    -- Al eliminar la cuenta, la llave foránea deja «usuario» vacío: ese cambio se respeta
    if pg_trigger_depth() > 1 and new.usuario is null then return new; end if;
    -- Aunque lo corrija el administrador, sigue siendo de quien lo dibujó
    new.usuario := old.usuario;
    new.quien := old.quien;
    new.creado := old.creado;
  end if;
  new.actualizado := now();
  return new;
end;
$$;
revoke all on function public.manto_dibujo_firma() from public, anon, authenticated;

drop trigger if exists manto_dibujo_firma on public.manto_dibujos;
create trigger manto_dibujo_firma before insert or update on public.manto_dibujos
for each row execute function public.manto_dibujo_firma();

alter table public.manto_dibujos enable row level security;

drop policy if exists "ver dibujos" on public.manto_dibujos;
create policy "ver dibujos" on public.manto_dibujos for select to authenticated using (true);
drop policy if exists "dibujar" on public.manto_dibujos;
create policy "dibujar" on public.manto_dibujos for insert to authenticated with check (usuario = auth.uid());
drop policy if exists "corregir dibujo" on public.manto_dibujos;
create policy "corregir dibujo" on public.manto_dibujos for update to authenticated
  using (usuario = auth.uid() or public.es_admin()) with check (usuario = auth.uid() or public.es_admin());
drop policy if exists "borrar dibujo" on public.manto_dibujos;
create policy "borrar dibujo" on public.manto_dibujos for delete to authenticated
  using (usuario = auth.uid() or public.es_admin());

-- La misma regla restrictiva de 0025 y 0043
do $$
declare t text;
begin
  foreach t in array array['manto_dibujos'] loop
    execute format('drop policy if exists "solo con acceso a microrrutas" on public.%I', t);
    execute format('create policy "solo con acceso a microrrutas" on public.%I as restrictive for all to authenticated '
                   'using ((select public.entra_microrutas())) with check ((select public.entra_microrutas()))', t);
  end loop;
end;
$$;

revoke all on public.manto_dibujos from public, anon, authenticated;
grant select, insert, update, delete on public.manto_dibujos to authenticated;
