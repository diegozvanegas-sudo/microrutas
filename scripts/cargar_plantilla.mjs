// 🌱 Manto Verde: sube las filas del Excel oficial de programaciones (BD PRECOODES, privado) a public.manto_plantilla (0056).
// De ahí sale, con el mismo formato y orden, el documento «CAMBIOS» que descarga Manto Verde. Reemplaza la lista completa.
// Correrlo otra vez cuando EMVARIAS entregue una programación nueva. No toca lo editado (manto_lotes).
// Uso: npm run plantilla                          (datos/contrato/programaciones_bd_precoodes_agosto2026.xlsx)
//      npm run plantilla -- "<otro archivo.xlsx>"
//      npm run plantilla -- --ver                 (solo lee el archivo y dice qué cargaría)
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const ExcelJS = createRequire(new URL('../web/package.json', import.meta.url))('exceljs');
const COLUMNAS = ['CUADRILLA', 'MICRORRUTA', 'LOTE', 'DESCRIPCION', 'DIRECCION', 'AREA m2', 'FRECUENCIA', 'SEMANA DE EJECUCION', 'DIA DE EJECUCION', 'OBSERVACIONES'];
const args = process.argv.slice(2), archivo = args.find((a) => !a.startsWith('--')) ||
  fileURLToPath(new URL('../datos/contrato/programaciones_bd_precoodes_agosto2026.xlsx', import.meta.url));
if (!fs.existsSync(archivo)) throw new Error('No está el archivo: ' + archivo);

const valor = (v) => {
  if (v == null || typeof v !== 'object') return v ?? null;
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (v.richText) return v.richText.map((t) => t.text).join('');
  if ('result' in v) return valor(v.result);
  return v.text ?? null;
};
const wb = new ExcelJS.Workbook();
await wb.xlsx.readFile(archivo);
const ws = wb.getWorksheet('COMPILADO') || wb.worksheets[0];
COLUMNAS.forEach((c, i) => { const h = String(valor(ws.getRow(1).getCell(i + 1).value) ?? '').trim(); if (h !== c) throw new Error('La columna ' + (i + 1) + ' debería ser «' + c + '» y es «' + h + '».'); });
const filas = [];
ws.eachRow((r, n) => {
  if (n === 1) return;
  const fila = COLUMNAS.map((c, i) => valor(r.getCell(i + 1).value)), mr = String(fila[1] ?? '').trim().toUpperCase();
  if (mr) filas.push({ n: filas.length + 1, mr, fila });
});
console.log(filas.length + ' filas · ' + new Set(filas.map((f) => f.mr)).size + ' microrrutas.');
if (filas.length < 1000 && !args.includes('--forzar')) throw new Error('Son muy pocas filas (¿archivo parcial?). Si es correcto, repita con -- --forzar.');
if (args.includes('--ver')) { console.log('No se cargó nada.'); process.exit(0); }

const { conectar } = await import('./db.mjs');
const db = await conectar();
try {
  await db.query('begin');
  await db.query('delete from public.manto_plantilla');
  await db.query('insert into public.manto_plantilla (n, mr, fila) select n, mr, fila from jsonb_to_recordset($1::jsonb) as x(n integer, mr text, fila jsonb)', [JSON.stringify(filas)]);
  await db.query('commit');
  console.log('Plantilla cargada.');
} catch (e) { await db.query('rollback').catch(() => {}); throw e; } finally { await db.end(); }
