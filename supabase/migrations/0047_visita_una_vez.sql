-- Paso 47: cada visita lleva un identificador del equipo que la registró, y la base no acepta dos con el mismo (F6 de la
-- auditoría). Si la señal se cae justo después de guardar, el equipo la vuelve a mandar y ya no queda repetida.
-- Las visitas que ya existen quedan sin identificador y no cambian.
-- Va después de 0046. Se puede correr varias veces sin dañar nada.

set search_path = public, extensions;

alter table public.visitas add column if not exists clave uuid;
create unique index if not exists visitas_clave_unica on public.visitas (clave) where clave is not null;
