-- Paso 46: al eliminar una cuenta, su trabajo se queda (F4 de la auditoría). Antes se borraban con ella sus PQR, revisiones
-- e informes, y también programaciones del mes, tramos y puntos críticos que usa todo el equipo.
-- Queda sin dueño: lo compartido lo ve el equipo, como siempre; lo que era solo suyo lo ve y lo corrige el administrador.
-- Se siguen borrando con la cuenta: pendientes, recordatorios, pre-ruta, preguntas y preferencias, que son personales.
-- No borra ni cambia ninguna fila. Va después de 0045. Se puede correr varias veces sin dañar nada.

set search_path = public, extensions;

do $$
declare t text; c text;
begin
  foreach t in array array['pqrs', 'informes', 'revisiones', 'reportes_despacho', 'auditorias_zv', 'lugares', 'puntos_especiales',
                           'programaciones', 'puntos_criticos', 'tramos_revisar', 'lotes_revisados'] loop
    execute format('alter table public.%I alter column usuario drop not null', t);
    for c in select k.conname from pg_constraint k
             join pg_attribute a on a.attrelid = k.conrelid and a.attnum = k.conkey[1]
             where k.conrelid = ('public.' || t)::regclass and k.contype = 'f'
               and k.confrelid = 'auth.users'::regclass and array_length(k.conkey, 1) = 1 and a.attname = 'usuario' loop
      execute format('alter table public.%I drop constraint %I', t, c);
    end loop;
    execute format('alter table public.%I add constraint %I foreign key (usuario) references auth.users (id) on delete set null',
                   t, t || '_usuario_fkey');
  end loop;
end;
$$;

-- Lo que solo veía y corregía su dueño: si quedó sin dueño, lo corrige o lo borra el administrador (verlo ya podía)
do $$
declare t text;
begin
  foreach t in array array['pqrs', 'informes', 'revisiones', 'reportes_despacho', 'auditorias_zv'] loop
    execute format('drop policy if exists "corregir sin dueño" on public.%I', t);
    execute format('create policy "corregir sin dueño" on public.%I for update to authenticated '
                   'using (usuario is null and public.es_admin()) with check (public.es_admin() and (usuario is null or usuario = auth.uid()))', t);
    execute format('drop policy if exists "borrar sin dueño" on public.%I', t);
    execute format('create policy "borrar sin dueño" on public.%I for delete to authenticated using (usuario is null and public.es_admin())', t);
  end loop;
end;
$$;

-- 🔎 Mi revisión (0035): su firma ponía a quien elimina la cuenta como autor. Ahora se respeta el vacío y queda el nombre
create or replace function public.lote_revisado_firma()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'UPDATE' and pg_trigger_depth() > 1 and new.usuario is null then return new; end if;
  new.usuario := auth.uid();
  new.quien := coalesce(public.nombre_usuario(auth.uid()), '');
  new.actualizado := now();
  if tg_op = 'INSERT' then new.creado := now(); else new.creado := old.creado; end if;
  return new;
end;
$$;

-- La página de Usuarios lo pregunta para decir la verdad antes de eliminar una cuenta
create or replace function public.trabajo_se_conserva()
returns boolean language sql immutable as $$ select true $$;
revoke all on function public.trabajo_se_conserva() from public, anon;
grant execute on function public.trabajo_se_conserva() to authenticated;
