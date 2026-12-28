-- Paso 55: cierres de la revisión de permisos del 27/12/2026. No borra ni cambia datos guardados.
-- 1. Las fotos de un descuento no las puede borrar otro cambiando el número interno (id) del descuento o reusándolo.
-- 2. Una visita nueva no puede decir que la subsanó otra persona ni traer otra fecha de registro; «Deshacer» la repone
--    tal como estaba en el historial de la base, no como la mande el navegador.
-- 3. Al eliminar una cuenta, sus revisiones de descripciones y sus filas de la Base no quedan a nombre del administrador,
--    ni sus visitas como modificadas por él.
-- 4. Las reglas de «ver» revisan el permiso una vez por consulta y no por cada fila (mismas personas, mismas filas).
-- Va después de 0054. Se puede correr varias veces sin dañar nada.
set search_path = public, extensions;

-- ---------- 1. Fotos de los descuentos ----------
-- Con sesión, el id no cambia y la fecha de creación la pone la base (la página no manda ni muestra esa fecha)
create or replace function public.descuento_fijo()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if auth.uid() is null then return new; end if;                                      -- scripts y papelera
  if tg_op = 'INSERT' then
    new.creado := now();
  else
    new.id := old.id;
    new.creado := old.creado;
  end if;
  return new;
end;
$$;
revoke all on function public.descuento_fijo() from public, anon, authenticated;
drop trigger if exists descuento_fijo on public.descuentos;
create trigger descuento_fijo before insert or update on public.descuentos for each row execute function public.descuento_fijo();

-- Quien creó el descuento borra las fotos que otros subieron DESPUÉS de crearlo: así no sirve crear uno con el id de una
-- carpeta que ya tenía fotos. Las propias las borra siempre quien las subió
drop policy if exists "borrar foto de descuento" on storage.objects;
create policy "borrar foto de descuento" on storage.objects for delete to authenticated
  using (bucket_id = 'fotos-descuentos' and (
    owner = (select auth.uid())
    or (select public.es_admin())
    or exists (select 1 from public.descuentos d where d.id::text = split_part(objects.name, '/', 1)
               and d.usuario = (select auth.uid()) and d.creado <= objects.created_at)
  ));

-- ---------- 2. Firmas de una visita nueva ----------
-- Igual a la de 0054, pero «Deshacer» toma la visita del historial
create or replace function public.visitas_asignar_id()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  guardada jsonb;
begin
  if auth.uid() is null then return new; end if;                                      -- scripts y papelera: traen su número
  if new.id is not null then
    select c.antes into guardada from public.cambios c
    where c.tabla = 'visitas' and c.accion = 'borrar' and c.fila = new.id and c.dueno = auth.uid()
    order by c.cuando desc, c.id desc limit 1;
  end if;
  if guardada is not null then
    new := jsonb_populate_record(new, guardada);
    if new.subsanado_por_id is not null and not exists (select 1 from auth.users u where u.id = new.subsanado_por_id) then
      new.subsanado_por_id := null;                                                    -- esa cuenta ya no existe; queda el nombre
    end if;
    return new;
  end if;
  loop
    new.id := case new.tipo
      when 'OPERACION' then 'OPE-' || lpad(nextval('public.visitas_ope_seq')::text, 5, '0')
      else 'SUB-' || lpad(nextval('public.visitas_sub_seq')::text, 5, '0') end;
    exit when not exists (select 1 from public.visitas v where v.id = new.id);         -- salta los apartados antes de 0054
  end loop;
  new.creado := now();
  new.subsanado_por := null;                                                           -- si nace SUBSANADA, la firma visitas_usuario
  new.subsanado_por_id := null;
  new.modificado_por := null;
  return new;
end;
$$;
revoke all on function public.visitas_asignar_id() from public, anon, authenticated;

-- Igual a la de 0004, pero al reponer una visita («Deshacer») se conserva quién la había subsanado, y eliminar una cuenta no
-- cuenta como modificación
create or replace function public.visitas_usuario()
returns trigger
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  uid uuid := auth.uid();
  nombre text := public.nombre_usuario(uid);
begin
  -- Quién registró y quién subsanó no se cambian; los id solo quedan en null cuando se elimina ese usuario
  -- (on delete set null corre después de borrarlo, así que ya no está en auth.users)
  if tg_op = 'UPDATE' then
    new.creado_por := case when new.creado_por is null and not exists (select 1 from auth.users u where u.id = old.creado_por)
                           then null else old.creado_por end;
    new.registrado_por := old.registrado_por;
    new.subsanado_por_id := case when new.subsanado_por_id is null and not exists (select 1 from auth.users u where u.id = old.subsanado_por_id)
                                 then null else old.subsanado_por_id end;
    new.subsanado_por := old.subsanado_por;
  end if;
  if uid is null then return new; end if;
  -- Al eliminar una cuenta, la base vacía estos id: no es una corrección de quien la eliminó
  if tg_op = 'UPDATE' and pg_trigger_depth() > 1
     and (new.creado_por is distinct from old.creado_por or new.subsanado_por_id is distinct from old.subsanado_por_id) then
    return new;
  end if;

  if tg_op = 'INSERT' then
    new.creado_por := uid;
    new.registrado_por := nombre;
  else
    new.modificado_por := nombre;
  end if;
  -- En una visita nueva, visitas_asignar_id ya vació la firma: si trae una, viene del historial
  if new.estado = 'SUBSANADO' and ((tg_op = 'INSERT' and new.subsanado_por is null) or (tg_op = 'UPDATE' and old.estado is distinct from 'SUBSANADO')) then
    new.subsanado_por_id := uid;
    new.subsanado_por := nombre;
  end if;
  return new;
end;
$$;

-- ---------- 3. Autoría al eliminar una cuenta ----------
-- La llave foránea deja «usuario» vacío (un cambio hecho por la base, no por una persona): se respeta y no se vuelve a firmar
create or replace function public.lote_desc_revision_firma()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'UPDATE' and pg_trigger_depth() > 1 and new.usuario is null then return new; end if;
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

create or replace function public.base_info_firma()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'UPDATE' and pg_trigger_depth() > 1 and new.usuario is null then return new; end if;
  if tg_op = 'UPDATE' and new.activo is distinct from old.activo and not public.es_admin() then
    raise exception 'Solo el administrador oculta o vuelve a mostrar filas de la base' using errcode = '42501';
  end if;
  new.usuario := auth.uid();
  new.actualizado := now();
  return new;
end;
$$;

-- ---------- 4. Reglas de «ver» más rápidas ----------
alter policy "ver visitas propias" on public.visitas using (creado_por = (select auth.uid()) or (select public.es_admin()));
alter policy "ver pqr propios" on public.pqrs using (usuario = (select auth.uid()) or (select public.es_admin()));
alter policy "ver revisiones propias" on public.revisiones using (usuario = (select auth.uid()) or (select public.es_admin()));
alter policy "ver informes propios" on public.informes using (usuario = (select auth.uid()) or (select public.es_admin()));
alter policy "ver pendientes propios" on public.pendientes using (usuario = (select auth.uid()) or (select public.es_admin()));
alter policy "ver auditorias propias" on public.auditorias_zv using (usuario = (select auth.uid()) or (select public.es_admin()));
alter policy "ver tiempos propios" on public.auditorias_zv_tiempos using (usuario = (select auth.uid()) or (select public.es_admin()));
alter policy "ver descripciones oficiales" on public.lotes_desc_oficial using ((select public.puede_ver_contrato()));
alter policy "ver revisiones de descripcion" on public.lotes_desc_revision using ((select public.puede_ver_contrato()));
notify pgrst, 'reload schema';
