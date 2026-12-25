-- Paso 45: la hora del último cambio la pone la base, no el reloj de cada equipo (F11 de la auditoría).
-- Los equipos piden solo «lo que cambió desde tal hora»: con un celular atrasado, los demás no veían sus cambios ese día.
-- Las visitas (0002) y la pre-ruta (0042) ya lo hacen; aquí se suman las demás. No toca datos ni permisos.
-- Lo guardado sin señal queda con la hora en que subió, no con la hora en que se escribió.
-- Va después de 0044. Se puede correr varias veces sin dañar nada.

set search_path = public, extensions;

create or replace function public.poner_actualizado()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.actualizado := now();
  return new;
end;
$$;
revoke all on function public.poner_actualizado() from public, anon, authenticated;

do $$
declare t text;
begin
  foreach t in array array['pqrs', 'informes', 'pendientes', 'revisiones', 'reportes_ejecucion', 'descuentos'] loop
    execute format('drop trigger if exists poner_actualizado on public.%I', t);
    execute format('create trigger poner_actualizado before insert or update on public.%I for each row execute function public.poner_actualizado()', t);
  end loop;
end;
$$;
