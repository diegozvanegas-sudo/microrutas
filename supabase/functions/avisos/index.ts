// 🔔 Avisos en el celular (N6): cada mañana le dice a quien los activó cuántas cosas tiene pendientes. Solo cantidades.
// La llama la tarea de la base (scripts/activar_avisos.mjs) con el encabezado x-cron-secreto. Pasos: docs/AVISOS_CELULAR.md
//   supabase secrets set AVISOS_LLAVE_PUBLICA=... AVISOS_LLAVE_PRIVADA=... AVISOS_CONTACTO=mailto:...
//   supabase functions deploy avisos
import { createClient } from 'npm:@supabase/supabase-js@2';
import webpush from 'npm:web-push@3.6.7';
import { textoAviso } from './texto.js';

const PUBLICA = Deno.env.get('AVISOS_LLAVE_PUBLICA') || '';
const PRIVADA = Deno.env.get('AVISOS_LLAVE_PRIVADA') || '';
const CONTACTO = Deno.env.get('AVISOS_CONTACTO') || '';

function json(datos: unknown, status = 200) {
  return new Response(JSON.stringify(datos), { status, headers: { 'Content-Type': 'application/json' } });
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'Use POST' }, 405);
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
  const ok = await admin.rpc('avisos_cron_ok', { secreto: req.headers.get('x-cron-secreto') || '' });
  if (ok.data !== true) return json({ error: 'No autorizado.' }, 401);
  if (!PUBLICA || !PRIVADA || !CONTACTO) return json({ error: 'Faltan las llaves de los avisos en los secretos de Supabase.' }, 500);
  webpush.setVapidDetails(CONTACTO, PUBLICA, PRIVADA);

  const [cuentas, equipos] = await Promise.all([admin.rpc('avisos_del_dia'), admin.from('avisos_equipos').select('direccion, p256dh, auth, usuario')]);
  if (cuentas.error || equipos.error) return json({ error: (cuentas.error || equipos.error)!.message }, 502);
  const texto = new Map((cuentas.data || []).map((c: any) => [c.usuario, textoAviso(c)]));
  const r = { enviados: 0, vencidos: 0, errores: 0 };
  for (const e of (equipos.data || []) as any[]) {
    const cuerpo = texto.get(e.usuario);
    if (!cuerpo) continue;   // nada pendiente: no se molesta
    try {
      await webpush.sendNotification({ endpoint: e.direccion, keys: { p256dh: e.p256dh, auth: e.auth } },
        JSON.stringify({ titulo: 'Microrrutas · su día', cuerpo, abrir: 'mi_dia.html' }), { TTL: 6 * 3600 });
      r.enviados++;
    } catch (err) {
      const estado = (err as any).statusCode;
      // Quitó la app o el permiso: esa dirección ya no sirve
      if (estado === 404 || estado === 410) { await admin.from('avisos_equipos').delete().eq('direccion', e.direccion); r.vencidos++; } else r.errores++;
    }
  }
  return json(r);
});
