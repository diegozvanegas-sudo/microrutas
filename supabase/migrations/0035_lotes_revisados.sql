-- Paso 35: 📐 Análisis de lotes (analisis.html) · marcar un polígono como ya revisado, para que no salga una y otra vez.
-- Una marca por polígono de la capa (fid): «bien» (se miró y la delimitación cumple, aunque el análisis dude) o
-- «corregir» (hay que corregir el dibujo o la descripción), con una nota.
-- area = área dibujada (m²) cuando se marcó: si después cambia la capa y el dibujo cambia, la página avisa que hay que
-- volver a mirarlo.
-- Es de todo el equipo, como los tramos (0034): cualquiera con sesión marca, cambia o quita la marca. Quién y cuándo lo
-- pone la base (no la página). Se puede correr varias veces sin dañar nada.

set search_path = public, extensions;

create table if not exists public.lotes_revisados (
  fid         integer primary key check (fid >= 0),
  lote        text not null default '' check (char_length(lote) <= 40),
  mr          text not null default '' check (char_length(mr) <= 40),
  veredicto   text not null check (veredicto in ('bien', 'corregir')),
  nota        text not null default '' check (char_length(nota) <= 1000),
  area        numeric check (area is null or area >= 0),
  quien       text not null default '',
  usuario     uuid not null references auth.users (id) on delete cascade default auth.uid(),
  creado      timestamptz not null default now(),
  actualizado timestamptz not null default now()
);

-- Quién y cuándo: siempre el de la sesión
create or replace function public.lote_revisado_firma()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.usuario := auth.uid();
  new.quien := coalesce(public.nombre_usuario(auth.uid()), '');
  new.actualizado := now();
  if tg_op = 'INSERT' then new.creado := now(); else new.creado := old.creado; end if;
  return new;
end;
$$;

drop trigger if exists lote_revisado_firma on public.lotes_revisados;
create trigger lote_revisado_firma before insert or update on public.lotes_revisados
for each row execute function public.lote_revisado_firma();

alter table public.lotes_revisados enable row level security;

drop policy if exists "ver revisados" on public.lotes_revisados;
create policy "ver revisados" on public.lotes_revisados for select to authenticated using (true);
drop policy if exists "marcar revisado" on public.lotes_revisados;
create policy "marcar revisado" on public.lotes_revisados for insert to authenticated with check (auth.uid() is not null);
drop policy if exists "cambiar revisado" on public.lotes_revisados;
create policy "cambiar revisado" on public.lotes_revisados for update to authenticated using (true) with check (auth.uid() is not null);
drop policy if exists "quitar revisado" on public.lotes_revisados;
create policy "quitar revisado" on public.lotes_revisados for delete to authenticated using (true);

grant select, insert, update, delete on public.lotes_revisados to authenticated;
