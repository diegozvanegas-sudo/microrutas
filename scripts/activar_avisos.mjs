// 🔔 Avisos en el celular (docs/AVISOS_CELULAR.md). Uso, en la carpeta del proyecto:
//   node scripts/activar_avisos.mjs --llaves                      (crea el par de llaves; no toca nada)
//   node scripts/activar_avisos.mjs --ver                         (dice qué haría, sin tocar nada)
//   node scripts/activar_avisos.mjs --url <proyecto> --anon <llave anon pública>   (activa: lunes a sábado, 6:00 a. m. de Colombia)
//   node scripts/activar_avisos.mjs --apagar
// Activar y apagar necesitan DATABASE_URL en .env, la 0051 aplicada y la función «avisos» publicada.
import crypto from 'node:crypto';

const arg = (n) => { const i = process.argv.indexOf(n); return i === -1 ? '' : process.argv[i + 1] || ''; };
const TAREA = 'avisos-celular', HORA = '0 11 * * 1-6';   // 11:00 UTC = 6:00 a. m. en Colombia

if (process.argv.includes('--llaves')) {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const p = publicKey.export({ format: 'jwk' });
  console.log('Pública (va en web/src/avisos.js, LLAVE_PUBLICA):\n  ' + Buffer.concat([Buffer.from([4]), Buffer.from(p.x, 'base64url'), Buffer.from(p.y, 'base64url')]).toString('base64url'));
  console.log('Privada (solo en los secretos de Supabase; no la pegue en el código ni en un chat):\n  ' + privateKey.export({ format: 'jwk' }).d);
  process.exit(0);
}
const url = arg('--url').replace(/\/+$/, ''), anon = arg('--anon'), apagar = process.argv.includes('--apagar');
if (process.argv.includes('--ver') || (!apagar && (!/^https:\/\/[a-z0-9.-]+$/.test(url) || !/^[\w.-]+$/.test(anon)))) {
  console.log('Tarea «' + TAREA + '»: ' + HORA + ' (UTC), POST ' + (url || '<proyecto>') + '/functions/v1/avisos\nNo se cambió nada. Para activarla: --url https://<ref>.supabase.co --anon <llave anon pública>');
  process.exit(0);
}
const { conectar } = await import('./db.mjs');
const db = await conectar();
try {
  if (apagar) {
    const r = await db.query('select cron.unschedule(jobid) from cron.job where jobname = $1', [TAREA]);
    console.log(r.rowCount ? 'Avisos apagados.' : 'La tarea no estaba activa.');
  } else {
    const hay = await db.query("select 1 from vault.secrets where name = 'avisos_cron'");
    if (!hay.rowCount) await db.query("select vault.create_secret($1, 'avisos_cron', 'Identifica la tarea de los avisos en el celular')", [crypto.randomBytes(32).toString('hex')]);
    await db.query('select cron.schedule($1, $2, $3)', [TAREA, HORA, `select net.http_post(
      url := '${url}/functions/v1/avisos',
      headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ${anon}',
                 'x-cron-secreto', (select decrypted_secret from vault.decrypted_secrets where name = 'avisos_cron')),
      body := '{}'::jsonb, timeout_milliseconds := 60000)`]);
    console.log('Listo: los avisos salen de lunes a sábado a las 6:00 a. m.');
  }
} finally { await db.end(); }
