-- Paso 57: ✏️ «Dibujar parte» (manto_dibujos, 0044) solo para quien entra a 🌱 Manto Verde.
-- Hasta aquí bastaba con entrar a Microrrutas: alguien con Manto Verde apagado podía ver esos dibujos y agregar otros
-- (desde 📝 Revisar la descripción en el Mapa rápido), y entran en el lote y en el documento CAMBIOS.
-- Se suma una regla restrictiva: las de antes siguen (cada uno corrige y borra lo suyo; el administrador, todo).
-- No borra ni cambia ningún dibujo: si a la persona se le vuelve a prender Manto Verde, los ve otra vez.
-- Va después de 0056 (usa entra_manto()). Se puede correr varias veces sin dañar nada.

set search_path = public, extensions;

drop policy if exists "solo con acceso a manto verde" on public.manto_dibujos;
create policy "solo con acceso a manto verde" on public.manto_dibujos as restrictive for all to authenticated
  using ((select public.entra_manto())) with check ((select public.entra_manto()));
