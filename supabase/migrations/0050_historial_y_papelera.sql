-- Paso 50: 🕘 historial de cambios (N7) y 🗑 papelera de 30 días (N8 de la auditoría).
-- Historial: de visitas y descuentos queda quién cambió qué y cuándo (solo lo que cambió), por un año.
-- Papelera: al borrar una visita, un descuento, un PQR, una revisión o un requerimiento, la fila se guarda 30 días y el
-- administrador la recupera con restaurar_borrado. Las fotos de un descuento se borran aparte: esas no vuelven.
-- Lo ven el dueño de la fila y el administrador. Nadie lo escribe ni lo cambia a mano. Lo vencido se borra solo.
-- Va después de 0049. Se puede correr varias veces sin dañar nada.

set search_path = public, extensions;

create table if not exists public.cambios (
  id          bigint generated always as identity primary key,
  tabla       text not null,
  fila        text not null,                       -- id de la visita, del descuento…
  accion      text not null check (accion in ('cambiar', 'borrar')),
  antes       jsonb not null,                      -- cambiar: solo los campos que cambiaron · borrar: la fila completa
  despues     jsonb,
  dueno       uuid references auth.users (id) on delete set null,
  usuario     uuid references auth.users (id) on delete set null,
  quien       text not null default '',
  cuando      timestamptz not null default now(),
  restaurado  timestamptz
);
create index if not exists cambios_fila_idx on public.cambios (tabla, fila, cuando desc);
create index if not exists cambios_cuando_idx on public.cambios (accion, cuando);

-- Argumentos del disparador: columna del dueño
create or replace function public.registrar_cambio()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  a jsonb := to_jsonb(old);
  d jsonb;
  v_antes jsonb;
  v_despues jsonb;
begin
  if tg_op = 'UPDATE' then
    d := to_jsonb(new);
    select jsonb_object_agg(k.key, k.value), jsonb_object_agg(k.key, d -> k.key) into v_antes, v_despues
    from jsonb_each(a) k
    where k.value is distinct from d -> k.key and k.key not in ('actualizado', 'modificado_por', 'subsanado_por_id', 'clave', tg_argv[0]);
    if v_antes is null then return null; end if;
  else
    v_antes := a;
  end if;
  insert into public.cambios (tabla, fila, accion, antes, despues, dueno, usuario, quien)
  values (tg_table_name, a ->> 'id', case tg_op when 'UPDATE' then 'cambiar' else 'borrar' end, v_antes, v_despues,
          (select u.id from auth.users u where u.id = (a ->> tg_argv[0])::uuid), auth.uid(), coalesce(public.nombre_usuario(auth.uid()), ''));
  if tg_op = 'DELETE' then
    delete from public.cambios where accion = 'borrar' and cuando < now() - interval '30 days';
    delete from public.cambios where accion = 'cambiar' and cuando < now() - interval '1 year';
  end if;
  return null;
end;
$$;
revoke all on function public.registrar_cambio() from public, anon, authenticated;

drop trigger if exists registrar_cambio on public.visitas;
create trigger registrar_cambio after update or delete on public.visitas for each row execute function public.registrar_cambio('creado_por');
drop trigger if exists registrar_cambio on public.descuentos;
create trigger registrar_cambio after update or delete on public.descuentos for each row execute function public.registrar_cambio('usuario');
drop trigger if exists registrar_cambio on public.pqrs;
create trigger registrar_cambio after delete on public.pqrs for each row execute function public.registrar_cambio('usuario');
drop trigger if exists registrar_cambio on public.revisiones;
create trigger registrar_cambio after delete on public.revisiones for each row execute function public.registrar_cambio('usuario');
drop trigger if exists registrar_cambio on public.requerimientos;
create trigger registrar_cambio after delete on public.requerimientos for each row execute function public.registrar_cambio('usuario');

alter table public.cambios enable row level security;
-- Los requerimientos piden además el permiso de contrato, como su tabla
drop policy if exists "ver cambios" on public.cambios;
create policy "ver cambios" on public.cambios for select to authenticated
  using ((dueno = auth.uid() or (select public.es_admin())) and (tabla <> 'requerimientos' or (select public.puede_ver_contrato()))
         and cuando > now() - case accion when 'borrar' then interval '30 days' else interval '1 year' end);

-- Recupera una fila borrada, con su dueño de antes (sin dueño, si esa cuenta ya no existe). Solo el administrador.
create or replace function public.restaurar_borrado(cambio bigint)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  c public.cambios;
  f jsonb;
  k text;
  hay boolean;
begin
  if not public.es_admin() then raise exception 'Solo el administrador puede recuperar lo borrado'; end if;
  select * into c from public.cambios where id = cambio and accion = 'borrar' for update;
  if c.id is null or c.cuando < now() - interval '30 days' then raise exception 'Ya no está en la papelera'; end if;
  if c.restaurado is not null then raise exception 'Ya se había recuperado'; end if;
  if c.tabla not in ('visitas', 'descuentos', 'pqrs', 'revisiones', 'requerimientos') then raise exception 'No se puede recuperar'; end if;
  execute format('select exists (select 1 from public.%I where id::text = $1)', c.tabla) into hay using c.fila;
  if hay then raise exception 'Ya existe: no hace falta recuperarlo'; end if;

  f := c.antes;
  foreach k in array array['usuario', 'creado_por', 'subsanado_por_id'] loop
    if f ->> k is not null and not exists (select 1 from auth.users u where u.id = (f ->> k)::uuid) then
      f := jsonb_set(f, array[k], 'null');
    end if;
  end loop;
  -- Las firmas ponen como dueño a quien guarda: por esta operación se recupera sin sesión, para que siga siendo de su dueño
  perform set_config('request.jwt.claims', '', true), set_config('request.jwt.claim.sub', '', true);
  execute format('insert into public.%I select * from jsonb_populate_record(null::public.%I, $1)', c.tabla, c.tabla) using f;
  update public.cambios set restaurado = now() where id = c.id;
  return c.fila;
end;
$$;
revoke all on function public.restaurar_borrado(bigint) from public, anon;
grant execute on function public.restaurar_borrado(bigint) to authenticated;

-- La misma regla restrictiva de 0025 y 0043
do $$
declare t text;
begin
  foreach t in array array['cambios'] loop
    execute format('drop policy if exists "solo con acceso a microrrutas" on public.%I', t);
    execute format('create policy "solo con acceso a microrrutas" on public.%I as restrictive for all to authenticated '
                   'using ((select public.entra_microrutas())) with check ((select public.entra_microrutas()))', t);
  end loop;
end;
$$;

revoke all on public.cambios from public, anon, authenticated;
grant select on public.cambios to authenticated;
