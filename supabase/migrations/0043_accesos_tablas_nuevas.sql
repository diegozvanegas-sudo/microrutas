-- Paso 43: las tablas y los archivos creados después de 0025 también piden acceso a Microrrutas. Rutina usa las mismas
-- cuentas: sin esto, una cuenta que solo es de Rutina cumplía «con sesión» y pasaba.
-- Es la misma regla RESTRICTIVA de 0025: se suma a las de cada tabla, no las reemplaza. Quien ya entra a Microrrutas
-- (y los administradores) ve y cambia lo mismo de siempre. No toca datos.
-- Una tabla nueva se agrega aquí o en su propia migración; lo vigila web/tests/migraciones_acceso.test.mjs.
-- Va después de 0042. Se puede correr varias veces sin dañar nada.

set search_path = public, extensions;

do $$
declare t text;
begin
  foreach t in array array['descuentos', 'preguntas', 'asistente_latido', 'puntos_especiales', 'programaciones', 'puntos_criticos',
                           'tramos_revisar', 'lotes_revisados', 'lotes_recordatorios', 'base_info', 'preferencias_usuario',
                           'lotes_desc_oficial', 'lotes_desc_revision', 'auditorias_zv_tiempos', 'rutas_version'] loop
    if to_regclass('public.' || t) is null then continue; end if;
    execute format('drop policy if exists "solo con acceso a microrrutas" on public.%I', t);
    execute format('create policy "solo con acceso a microrrutas" on public.%I as restrictive for all to authenticated '
                   'using ((select public.entra_microrutas())) with check ((select public.entra_microrutas()))', t);
  end loop;
end;
$$;

-- Archivos: a los dos buckets de 0025 se suman las fotos de la guía y las de los descuentos. Los demás no cambian
drop policy if exists "solo con acceso a microrrutas" on storage.objects;
create policy "solo con acceso a microrrutas" on storage.objects as restrictive for all to authenticated
  using (bucket_id not in ('anexos-visitas', 'whatsapp-programados', 'fotos-guia', 'fotos-descuentos') or (select public.entra_microrutas()))
  with check (bucket_id not in ('anexos-visitas', 'whatsapp-programados', 'fotos-guia', 'fotos-descuentos') or (select public.entra_microrutas()));
