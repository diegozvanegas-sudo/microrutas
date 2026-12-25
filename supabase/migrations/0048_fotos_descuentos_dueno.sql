-- Paso 48: las fotos de los descuentos solo las borra quien las subió, quien creó el descuento o el administrador (F14 de la
-- auditoría). Hasta ahora (0032) podía borrarlas cualquiera del equipo. Verlas y subirlas sigue igual.
-- Carpeta: <id del descuento>/<microrruta>-<lote>/<archivo>.jpg
-- Va después de 0047. Se puede correr varias veces sin dañar nada.

drop policy if exists "borrar foto de descuento" on storage.objects;
create policy "borrar foto de descuento" on storage.objects for delete to authenticated
  using (bucket_id = 'fotos-descuentos' and (
    owner = auth.uid()
    or public.es_admin()
    or exists (select 1 from public.descuentos d where d.id::text = split_part(name, '/', 1) and d.usuario = auth.uid())
  ));
