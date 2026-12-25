# 🔔 Avisos en el celular: cómo activarlos

El código está listo, pero **apagado**: sin la llave pública el botón no sale. Es gratis (usa el servicio de avisos del propio
navegador). Cada mañana, de lunes a sábado a las 6:00, llega algo como «Tiene 1 recordatorio para hoy y 3 visitas por subsanar».
Solo lleva cantidades. A quien no tiene nada pendiente no le llega.

1. Aplicar la migración `0051_avisos_celular.sql` (una por una y con confirmación).
2. `node scripts/activar_avisos.mjs --llaves` crea dos llaves. La **pública** va en `web/src/avisos.js` (`LLAVE_PUBLICA`).
   La **privada** nunca va en el código ni en un chat.
3. Guardar los secretos en Supabase (Edge Functions › Secrets): `AVISOS_LLAVE_PUBLICA`, `AVISOS_LLAVE_PRIVADA` y
   `AVISOS_CONTACTO` (`mailto:` y un correo de contacto, lo exige el estándar).
4. `supabase functions deploy avisos`
5. `node scripts/activar_avisos.mjs --url https://<ref>.supabase.co --anon <llave anon pública>` programa la hora.
6. Subir la app. En ☀️ Mi día sale «🔔 Avisarme cada mañana»: cada persona lo toca en su celular.

En iPhone solo funciona con la app agregada a la pantalla de inicio. Para apagar todo: `node scripts/activar_avisos.mjs --apagar`.
Si se cambian las llaves, cada persona debe activar los avisos otra vez.
