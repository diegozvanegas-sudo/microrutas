// 📝 Revisión de descripciones (Mapa rápido): arma datos/contrato/descripciones_oficiales.json con la descripción oficial de
// cada microrruta (BD de programaciones PRECOODES, privada) y la alerta automática contra la capa del mapa
// (tools/revdesc_alerta.mjs). Ese JSON lo sube a Supabase (tabla lotes_desc_oficial, 0040) `npm run descripciones` en la raíz.
// Correrlo otra vez cuando cambie la BD o la capa de lotes. Nunca escribe en la base ni en el repositorio.
// Uso (en web/): node tools/generar_descripciones.mjs [BD.xlsx] [salida.json]
//   por defecto ../datos/contrato/programaciones_bd_precoodes_agosto2026.xlsx → ../datos/contrato/descripciones_oficiales.json
import fs from 'node:fs';
import path from 'node:path';
import ExcelJS from 'exceljs';
import { leerZonas } from './lotes.mjs';
import { alertaDe, limpio } from './revdesc_alerta.mjs';

const CONTRATO = path.resolve(process.cwd(), '../datos/contrato');
const fuente = process.argv[2] || path.join(CONTRATO, 'programaciones_bd_precoodes_agosto2026.xlsx');
const salida = process.argv[3] || path.join(CONTRATO, 'descripciones_oficiales.json');
if (!fs.existsSync(fuente)) throw new Error('No está la BD de programaciones: ' + fuente);

// Valor simple de una celda de exceljs (fórmulas, texto enriquecido, hipervínculos)
function valor(v) {
    if (v == null) return null;
    if (typeof v === 'object') {
        if (v instanceof Date) return v;
        if ('result' in v) return valor(v.result);
        if (Array.isArray(v.richText)) return v.richText.map((t) => t.text).join('');
        if ('text' in v) return v.text;
        return null;
    }
    return v;
}
const entero = (v) => (typeof v === 'number' ? String(Math.round(v)) : limpio(v));

const wb = new ExcelJS.Workbook();
await wb.xlsx.readFile(fuente);
const ws = wb.worksheets[0];
const cab = (ws.getRow(1).values || []).map((v) => limpio(valor(v)));
const col = (nombre) => { const i = cab.indexOf(nombre); if (i < 1) throw new Error('La BD no tiene la columna ' + nombre); return i; };
const C = { cuad: col('CUADRILLA'), mr: col('MICRORRUTA'), lote: col('LOTE'), desc: col('DESCRIPCION'), dir: col('DIRECCION'), area: col('AREA m2'),
    frec: col('FRECUENCIA'), sem: col('SEMANA DE EJECUCION'), dia: col('DIA DE EJECUCION'), obs: col('OBSERVACIONES') };

// Una microrruta puede venir en varias filas (una por semana-día): se junta su programación
const porMr = new Map();
let filas = 0;
ws.eachRow((row, n) => {
    if (n === 1) return;
    const v = (k) => valor(row.getCell(C[k]).value), mr = limpio(v('mr')).toUpperCase();
    if (!mr) return;
    filas++;
    const prog = 'S' + (entero(v('sem')) || '?') + '-D' + (entero(v('dia')) || '?');
    const ya = porMr.get(mr);
    if (ya) { if (!ya.prog.includes(prog)) ya.prog.push(prog); return; }
    porMr.set(mr, { mr, cuadrilla: entero(v('cuad')), lote: entero(v('lote')), descripcion: limpio(v('desc')), direccion: limpio(v('dir')),
        area: typeof v('area') === 'number' ? Math.round(v('area')) : null, frecuencia: entero(v('frec')), prog: [prog], obs: limpio(v('obs')) });
});

const capa = new Map();
for (const f of leerZonas()) {
    const p = f.properties || {}, mr = limpio(p.Microruta).toUpperCase();
    if (mr) { if (!capa.has(mr)) capa.set(mr, []); capa.get(mr).push(p); }
}

const lista = [...porMr.values()].map((o) => ({ ...o, prog: o.prog.join(' y '), ...alertaDe(o, capa.get(o.mr)) }));
const cuenta = (k) => lista.filter((o) => o.alerta === k).length;
fs.writeFileSync(salida, JSON.stringify({ fuente: path.basename(fuente), generado: new Date().toISOString().slice(0, 10), microrrutas: lista }));
console.log('BD: ' + filas + ' filas, ' + lista.length + ' microrrutas. 🔴 ' + cuenta(2) + ' · 🟡 ' + cuenta(1) + ' · 🟢 ' + cuenta(0) +
    '. Sin dibujo oficial: ' + lista.filter((o) => !o.npol).length + '.');
console.log('Listo: ' + salida + '\nSúbalo con: npm run descripciones   (en la carpeta de arriba, microrutas/)');
