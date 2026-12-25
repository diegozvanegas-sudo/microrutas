-- Paso 53: arregla la 0045. Le puso a «pendientes» el disparador que llena la hora del cambio, pero esa tabla no tiene la
-- columna «actualizado»: no se podía crear ni corregir ningún pendiente. Se quita solo ese disparador.
-- No toca datos ni permisos. Se puede correr varias veces sin dañar nada.
drop trigger if exists poner_actualizado on public.pendientes;
