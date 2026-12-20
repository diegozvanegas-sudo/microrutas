// 📝 Revisión de descripciones (Mapa rápido): sube la descripción oficial de cada microrruta y su alerta automática a
// public.lotes_desc_oficial (0040) desde datos/contrato/descripciones_oficiales.json (privado, fuera del repositorio; lo arma
// `node tools/generar_descripciones.mjs` en web/). Reemplaza la lista completa: las microrrutas que ya no están se quitan.
// No toca lo revisado (lotes_desc_revision), salvo con --propuestas: agrega como «PROPUESTO (confirmar)» las sugerencias de un
// JSON { microrruta: { obs, propuesta } } solo en las microrrutas que nadie ha revisado todavía.
// No aplica migraciones (la tabla es de 0040_revision_descripciones.sql).
// Uso: npm run descripciones                    (carga)
//      npm run descripciones -- --ver           (solo revisa el archivo y dice qué cargaría, sin conectarse)
//      npm run descripciones -- --forzar        (deja quitar más de 20 microrrutas que ya no están en el archivo)
//      npm run descripciones -- --propuestas datos/contrato/revision_descripciones/propuestas_c4_2026-12-16.json
import fs from 'node:fs';
import { conectar } from './db.mjs';

const archivo = new URL('../datos/contrato/descripciones_oficiales.json', import.meta.url);
if (!fs.existsSync(archivo)) throw new Error('No existe datos/contrato/descripciones_oficiales.json: ármelo con «node tools/generar_descripciones.mjs» en web/.');
const datos = JSON.parse(fs.readFileSync(archivo, 'utf8'));
const lista = datos.microrrutas;
if (!Array.isArray(lista) || !lista.length) throw new Error('El archivo no trae microrrutas.');
const vistas = new Set();
for (const o of lista) {
  if (!o.mr || typeof o.mr !== 'string' || o.mr.length > 40) throw new Error('Microrruta sin código o muy larga: ' + JSON.stringify(o.mr));
  if (vistas.has(o.mr)) throw new Error('Microrruta repetida: ' + o.mr);
  if (![0, 1, 2].includes(o.alerta)) throw new Error('Alerta inválida en ' + o.mr);
  vistas.add(o.mr);
}

const iProp = process.argv.indexOf('--propuestas');
let propuestas = {};
if (iProp !== -1) {
  const ruta = process.argv[iProp + 1];
  if (!ruta || !fs.existsSync(ruta)) throw new Error('No encuentro el archivo de propuestas: ' + ruta);
  propuestas = JSON.parse(fs.readFileSync(ruta, 'utf8'));
  const ajenas = Object.keys(propuestas).filter((m) => !vistas.has(m));
  if (ajenas.length) throw new Error('Propuestas de microrrutas que no están en la BD: ' + ajenas.join(', '));
}
const nProp = Object.keys(propuestas).length;
const cuenta = (k) => lista.filter((o) => o.alerta === k).length;
console.log(datos.fuente + ' (' + datos.generado + '): ' + lista.length + ' microrrutas · 🔴 ' + cuenta(2) + ' · 🟡 ' + cuenta(1) + ' · 🟢 ' + cuenta(0) +
  (nProp ? ' · ' + nProp + ' propuestas para agregar' : '') + '.');
// Freno: si el archivo trae muchas menos microrrutas que la base (p. ej. una BD parcial), no se borran sin --forzar
const TOPE_QUITAR = 20;
if (process.argv.includes('--ver')) { console.log('No se cargó nada.'); process.exit(0); }

const txt = (v) => (v == null ? '' : String(v));
const db = await conectar();
try {
  await db.query('begin');
  // Todas en una sola consulta (la base está lejos: una por una tardaría)
  const filas = lista.map((o) => ({ mr: o.mr, cuadrilla: txt(o.cuadrilla), lote: txt(o.lote), descripcion: txt(o.descripcion), direccion: txt(o.direccion),
    area: o.area ?? null, frecuencia: txt(o.frecuencia), prog: txt(o.prog), obs: txt(o.obs), alerta: o.alerta, motivo: txt(o.motivo), npol: o.npol || 0,
    area_dib: o.area_dib ?? null, texto_mapa: txt(o.texto_mapa), fuente: txt(datos.fuente) }));
  await db.query(
    `insert into public.lotes_desc_oficial (mr, cuadrilla, lote, descripcion, direccion, area, frecuencia, prog, obs, alerta, motivo, npol, area_dib, texto_mapa, fuente, actualizado)
     select mr, cuadrilla, lote, descripcion, direccion, area, frecuencia, prog, obs, alerta, motivo, npol, area_dib, texto_mapa, fuente, now()
     from jsonb_to_recordset($1::jsonb) as x(mr text, cuadrilla text, lote text, descripcion text, direccion text, area numeric, frecuencia text, prog text,
       obs text, alerta smallint, motivo text, npol integer, area_dib numeric, texto_mapa text, fuente text)
     on conflict (mr) do update set cuadrilla = excluded.cuadrilla, lote = excluded.lote, descripcion = excluded.descripcion, direccion = excluded.direccion,
       area = excluded.area, frecuencia = excluded.frecuencia, prog = excluded.prog, obs = excluded.obs, alerta = excluded.alerta, motivo = excluded.motivo,
       npol = excluded.npol, area_dib = excluded.area_dib, texto_mapa = excluded.texto_mapa, fuente = excluded.fuente, actualizado = now()`,
    [JSON.stringify(filas)]);
  const sobran = await db.query('select count(*)::int as n from public.lotes_desc_oficial where not (mr = any($1))', [[...vistas]]);
  if (sobran.rows[0].n > TOPE_QUITAR && !process.argv.includes('--forzar'))
    throw new Error('Se quitarían ' + sobran.rows[0].n + ' microrrutas que ya no están en el archivo (¿BD parcial?). No se cargó nada. Si es correcto, repita con -- --forzar.');
  const quitadas = await db.query('delete from public.lotes_desc_oficial where not (mr = any($1)) returning mr', [[...vistas]]);
  let agregadas = 0;
  for (const [mr, p] of Object.entries(propuestas)) {
    const r = await db.query(
      `insert into public.lotes_desc_revision (mr, obs, propuesta, quien) values ($1, $2, $3, 'Propuesta por confirmar')
       on conflict (mr) do nothing`,
      [mr, ('PROPUESTO (confirmar): ' + txt(p.obs)).slice(0, 2000), p.propuesta ? txt(p.propuesta).slice(0, 3000) : '']);
    agregadas += r.rowCount;
  }
  await db.query('commit');
  console.log('Cargadas ' + lista.length + ' microrrutas' + (quitadas.rowCount ? '; quitadas ' + quitadas.rowCount + ' que ya no están (' + quitadas.rows.map((r) => r.mr).join(', ') + ')' : '') +
    (nProp ? '; propuestas agregadas: ' + agregadas + ' de ' + nProp + ' (las demás ya tenían revisión)' : '') + '.');
} catch (err) {
  await db.query('rollback').catch(() => {});
  throw err;
} finally {
  await db.end();
}
