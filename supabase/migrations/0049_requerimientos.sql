-- Paso 49: el listado de Requerimientos en la base (N13 de la auditoría). Hasta ahora vivía en un solo navegador, con tope de
-- 200: en otro equipo no aparecía y se perdía al limpiar el navegador.
-- datos: lo mismo que se guardaba en el equipo (sin fotos ni firmas). Solo con permiso de contrato (0007): esas personas ven
-- y corrigen el listado; borrar, quien lo hizo o el administrador. Quién y cuándo lo pone la base.
-- Va después de 0048. Se puede correr varias veces sin dañar nada.

set search_path = public, extensions;

create table if not exists public.requerimientos (
  id          text primary key check (id ~ '^[A-Za-z0-9_-]{3,60}$'),
  datos       jsonb not null check (jsonb_typeof(datos) = 'object' and pg_column_size(datos) <= 200000),
  estado      text not null default 'Borrador' check (estado in ('Borrador', 'En revisión', 'Enviado')),
  quien       text not null default '',
  usuario     uuid references auth.users (id) on delete set null default auth.uid(),
  creado      timestamptz not null default now(),
  actualizado timestamptz not null default now()
);

create or replace function public.requerimiento_firma()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    -- Con sesión, el dueño es quien guarda. Sin sesión (recuperar de la papelera) se respeta el que traiga la fila
    if auth.uid() is not null then
      new.usuario := auth.uid();
      new.quien := coalesce(public.nombre_usuario(auth.uid()), '');
    end if;
    new.creado := coalesce(new.creado, now());
  else
    if pg_trigger_depth() > 1 and new.usuario is null then return new; end if;
    new.usuario := old.usuario;
    new.quien := old.quien;
    new.creado := old.creado;
  end if;
  new.actualizado := now();
  return new;
end;
$$;
revoke all on function public.requerimiento_firma() from public, anon, authenticated;
drop trigger if exists requerimiento_firma on public.requerimientos;
create trigger requerimiento_firma before insert or update on public.requerimientos
for each row execute function public.requerimiento_firma();

alter table public.requerimientos enable row level security;
drop policy if exists "ver requerimientos" on public.requerimientos;
create policy "ver requerimientos" on public.requerimientos for select to authenticated using ((select public.puede_ver_contrato()));
drop policy if exists "crear requerimiento" on public.requerimientos;
create policy "crear requerimiento" on public.requerimientos for insert to authenticated with check ((select public.puede_ver_contrato()));
drop policy if exists "corregir requerimiento" on public.requerimientos;
create policy "corregir requerimiento" on public.requerimientos for update to authenticated
  using ((select public.puede_ver_contrato())) with check ((select public.puede_ver_contrato()));
drop policy if exists "borrar requerimiento" on public.requerimientos;
create policy "borrar requerimiento" on public.requerimientos for delete to authenticated
  using ((select public.puede_ver_contrato()) and (usuario = auth.uid() or public.es_admin()));

-- La misma regla restrictiva de 0025 y 0043
do $$
declare t text;
begin
  foreach t in array array['requerimientos'] loop
    execute format('drop policy if exists "solo con acceso a microrrutas" on public.%I', t);
    execute format('create policy "solo con acceso a microrrutas" on public.%I as restrictive for all to authenticated '
                   'using ((select public.entra_microrutas())) with check ((select public.entra_microrutas()))', t);
  end loop;
end;
$$;

revoke all on public.requerimientos from public, anon, authenticated;
grant select, insert, update, delete on public.requerimientos to authenticated;
