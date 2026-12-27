-- Paso 54: cierres de seguridad (revisión «antes de publicar» del 27/12/2026). No borra ni cambia datos.
-- 1. Cambiar la contraseña de alguien cierra sus sesiones abiertas, y una cuenta desactivada deja de leer al instante.
-- 2. El dueño de un descuento o de un reporte de ejecución no se puede cambiar (servía para borrar lo de otro).
-- 3. El número de una visita (SUB-…/OPE-…) lo pone siempre la base; solo «Deshacer» conserva el de una visita propia borrada.
-- 4. Tope de preguntas a Claude: 30 por persona y 100 entre todos, por día.
-- 5. Avisos para el administrador en ☀️ Mi día: permisos cambiados, borrados en cantidad, cuentas sin acceso y topes llenos.
-- Se puede correr varias veces sin dañar nada.
set search_path = public, extensions;

-- ---------- 1. Sesiones ----------
create or replace function public.es_admin()
returns boolean
language sql stable
security definer
set search_path = public, extensions
as $$
  select exists (select 1 from public.perfiles p join auth.users u on u.id = p.id
                 where p.id = auth.uid() and p.rol = 'admin' and (u.banned_until is null or u.banned_until < now()));
$$;
create or replace function public.tiene_app(app text)
returns boolean
language sql stable
security definer
set search_path = public, extensions
as $$
  select exists (select 1 from public.accesos a join auth.users u on u.id = a.usuario
                 where a.usuario = auth.uid() and a.app = tiene_app.app and (u.banned_until is null or u.banned_until < now()));
$$;

-- Igual a la de 0004, más el cierre de sesiones al cambiar la contraseña
create or replace function public.admin_editar_usuario(usuario uuid, correo text default null, nombre text default null,
                                                       rol text default null, clave text default null, activo boolean default null,
                                                       ver_contrato boolean default null)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_correo text := lower(trim(correo));
begin
  perform public.exigir_admin();
  perform public.validar_usuario(v_correo, nullif(clave, ''), rol);
  if not exists (select 1 from auth.users u where u.id = usuario) then
    raise exception 'No existe el usuario';
  end if;
  if usuario = auth.uid() and (rol = 'interventor' or activo = false) then
    raise exception 'No puede quitarse a sí mismo el rol de administrador ni desactivarse';
  end if;
  if v_correo is not null and exists (select 1 from auth.users u where u.email = v_correo and u.id <> usuario) then
    raise exception 'Ya existe otro usuario con el correo %', v_correo;
  end if;

  update auth.users u set
    email = coalesce(v_correo, u.email),
    encrypted_password = case when nullif(clave, '') is null then u.encrypted_password else crypt(clave, gen_salt('bf')) end,
    banned_until = case when activo is null then u.banned_until when activo then null else 'infinity'::timestamptz end,
    updated_at = now()
  where u.id = usuario;
  if v_correo is not null then
    update auth.identities i set identity_data = i.identity_data || jsonb_build_object('email', v_correo), updated_at = now()
    where i.user_id = usuario and i.provider = 'email';
  end if;
  -- Desactivado o con contraseña nueva: se cierran sus sesiones (si el administrador cambia la suya, sigue en la que está)
  if activo = false or nullif(clave, '') is not null then
    delete from auth.sessions s where s.user_id = usuario and s.id::text is distinct from auth.jwt() ->> 'session_id';
  end if;

  update public.perfiles p set
    nombre = coalesce(nullif(trim(admin_editar_usuario.nombre), ''), p.nombre),
    rol = coalesce(admin_editar_usuario.rol, p.rol),
    ver_contrato = coalesce(admin_editar_usuario.ver_contrato, p.ver_contrato)
  where p.id = usuario;
end;
$$;

-- ---------- 2. El dueño no cambia ----------
create or replace function public.dueno_fijo()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then return new; end if;                                      -- scripts, bot y papelera
  if tg_op = 'INSERT' then
    if not public.es_admin() then new.usuario := auth.uid(); end if;
  elsif not (pg_trigger_depth() > 1 and new.usuario is null) then                      -- al eliminar la cuenta sí queda en null
    new.usuario := old.usuario;
  end if;
  return new;
end;
$$;
revoke all on function public.dueno_fijo() from public, anon, authenticated;
drop trigger if exists dueno_fijo on public.descuentos;
create trigger dueno_fijo before insert or update on public.descuentos for each row execute function public.dueno_fijo();
drop trigger if exists dueno_fijo on public.reportes_ejecucion;
create trigger dueno_fijo before insert or update on public.reportes_ejecucion for each row execute function public.dueno_fijo();

-- ---------- 3. Número de la visita ----------
-- Va antes de visitas_calcular (los disparadores corren en orden alfabético)
create or replace function public.visitas_asignar_id()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then return new; end if;                                      -- scripts y papelera: traen su número
  if new.id is not null and exists (
    select 1 from public.cambios c where c.tabla = 'visitas' and c.accion = 'borrar' and c.fila = new.id and c.dueno = auth.uid()) then
    return new;
  end if;
  loop
    new.id := case new.tipo
      when 'OPERACION' then 'OPE-' || lpad(nextval('public.visitas_ope_seq')::text, 5, '0')
      else 'SUB-' || lpad(nextval('public.visitas_sub_seq')::text, 5, '0') end;
    exit when not exists (select 1 from public.visitas v where v.id = new.id);         -- salta los apartados antes de este arreglo
  end loop;
  return new;
end;
$$;
revoke all on function public.visitas_asignar_id() from public, anon, authenticated;
drop trigger if exists visitas_asignar_id on public.visitas;
create trigger visitas_asignar_id before insert on public.visitas for each row execute function public.visitas_asignar_id();

-- ---------- 4. Tope de preguntas ----------
-- Se cuenta aparte: borrar las preguntas no devuelve cupo
create table if not exists public.preguntas_uso (
  usuario  uuid not null references auth.users (id) on delete cascade,
  dia      date not null,
  n        integer not null default 0,
  primary key (usuario, dia)
);
alter table public.preguntas_uso enable row level security;
do $$
declare t text;
begin
  foreach t in array array['preguntas_uso'] loop
    execute format('drop policy if exists "solo con acceso a microrrutas" on public.%I', t);
    execute format('create policy "solo con acceso a microrrutas" on public.%I as restrictive for all to authenticated '
                   'using ((select public.entra_microrutas())) with check ((select public.entra_microrutas()))', t);
  end loop;
end;
$$;
revoke all on public.preguntas_uso from public, anon, authenticated;
create or replace function public.preguntas_tope()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  hoy date := (now() at time zone 'America/Bogota')::date;
  van integer;
begin
  if auth.uid() is null then return new; end if;
  insert into public.preguntas_uso as u (usuario, dia, n) values (auth.uid(), hoy, 1)
  on conflict (usuario, dia) do update set n = u.n + 1 returning u.n into van;
  if van > 30 then raise exception 'Ya hizo 30 preguntas hoy, el máximo por persona. Mañana puede seguir'; end if;
  if (select sum(u.n) from public.preguntas_uso u where u.dia = hoy) > 100 then
    raise exception 'El equipo ya hizo 100 preguntas hoy, el máximo entre todos. Mañana puede seguir';
  end if;
  return new;
end;
$$;
revoke all on function public.preguntas_tope() from public, anon, authenticated;
drop trigger if exists preguntas_tope on public.preguntas;
create trigger preguntas_tope before insert on public.preguntas for each row execute function public.preguntas_tope();

-- ---------- 5. Avisos al administrador ----------
drop trigger if exists registrar_cambio on public.perfiles;
create trigger registrar_cambio after update on public.perfiles for each row execute function public.registrar_cambio('id');
create or replace function public.admin_alertas()
returns table (clase text, texto text, cuando timestamptz)
language plpgsql stable
security definer
set search_path = public
as $$
begin
  perform public.exigir_admin();
  return query
  select 'permiso', 'Cambiaron los permisos de ' || coalesce(public.nombre_usuario(c.dueno), 'una cuenta') ||
         case when c.despues ? 'rol' then ': ahora es ' || (c.despues ->> 'rol') else '' end || '. Lo hizo ' || coalesce(nullif(c.quien, ''), 'alguien desde Supabase'), c.cuando
  from public.cambios c
  where c.tabla = 'perfiles' and c.cuando > now() - interval '3 days' and c.despues ?| array['rol', 'ver_contrato', 'cargar_horarios']
  union all
  select 'borrados', coalesce(nullif(c.quien, ''), 'Alguien') || ' borró ' || count(*) || ' registros en un día', max(c.cuando)
  from public.cambios c
  where c.accion = 'borrar' and c.cuando > now() - interval '3 days'
  group by c.usuario, c.quien, (c.cuando at time zone 'America/Bogota')::date having count(*) >= 10
  union all
  select 'cuenta', '¿Creó usted esta cuenta? Está sin acceso: ' || u.email, u.created_at
  from auth.users u
  where u.created_at > now() - interval '3 days' and not exists (select 1 from public.accesos a where a.usuario = u.id)
    and not exists (select 1 from public.perfiles p where p.id = u.id and p.rol = 'admin')
  union all
  select 'tope', coalesce(public.nombre_usuario(u.usuario), 'Alguien') || ' llegó al tope de preguntas a Claude', u.dia::timestamp at time zone 'America/Bogota'
  from public.preguntas_uso u
  where u.dia > (now() at time zone 'America/Bogota')::date - 3 and u.n >= 30
  order by 3 desc limit 50;
end;
$$;
revoke all on function public.admin_alertas() from public, anon;
grant execute on function public.admin_alertas() to authenticated;
notify pgrst, 'reload schema';
