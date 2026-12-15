-- Paso 39: 📚 Base de información para todo el equipo, con ficha.
-- Cada fila (una vía o una frase) puede llevar, además del texto, un mensaje largo, una dirección y el enlace a una foto
-- (Drive, Google Fotos…; la foto no se guarda aquí, solo su enlace https).
-- Permisos: cualquiera con sesión agrega y corrige (texto, ficha, zona y orden); solo el administrador oculta, vuelve a
-- mostrar y borra. La base lo comprueba (políticas y disparador), no solo la página. usuario y actualizado quedan con
-- quién hizo el último cambio. Se puede correr varias veces sin dañar nada.

set search_path = public, extensions;

alter table public.base_info add column if not exists mensaje text not null default '';
alter table public.base_info add column if not exists direccion text not null default '';
alter table public.base_info add column if not exists foto text not null default '';

alter table public.base_info drop constraint if exists base_info_mensaje_largo;
alter table public.base_info add constraint base_info_mensaje_largo check (char_length(mensaje) <= 2000);
alter table public.base_info drop constraint if exists base_info_direccion_largo;
alter table public.base_info add constraint base_info_direccion_largo check (char_length(direccion) <= 300);
alter table public.base_info drop constraint if exists base_info_foto_enlace;
alter table public.base_info add constraint base_info_foto_enlace check (foto = '' or (foto ~* '^https://[^\s]+$' and char_length(foto) <= 1000));

-- Firma de cada cambio y, si no es el administrador, no puede ocultar ni volver a mostrar
create or replace function public.base_info_firma()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'UPDATE' and new.activo is distinct from old.activo and not public.es_admin() then
    raise exception 'Solo el administrador oculta o vuelve a mostrar filas de la base' using errcode = '42501';
  end if;
  new.usuario := auth.uid();
  new.actualizado := now();
  return new;
end;
$$;

-- Agregar: cualquiera con sesión (una fila oculta desde el principio, solo el administrador)
drop policy if exists "agregar base info" on public.base_info;
create policy "agregar base info" on public.base_info for insert to authenticated with check (activo or public.es_admin());
-- Corregir: cualquiera con sesión (ocultar lo frena el disparador de arriba)
drop policy if exists "cambiar base info" on public.base_info;
create policy "cambiar base info" on public.base_info for update to authenticated using (true) with check (true);
-- Borrar: solo el administrador (igual que en 0037)
drop policy if exists "borrar base info" on public.base_info;
create policy "borrar base info" on public.base_info for delete to authenticated using (public.es_admin());
