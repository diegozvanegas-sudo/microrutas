// 🌱 Documento «CAMBIOS»: la plantilla PRECOODES con lo editado. Uso: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import { filasCambios, notaAlDia, armarLibro, nombreArchivo, OFICIALES } from '../src/mapa/manto_excel.js';

const g = [[[-75550000, 6270000, 1000, 0, 0, 1000, -1000, 0, 0, -1000]]];
const plantilla = [{ n: 2, mr: 'B', fila: [2, 'B', 'NA', 'Desc B', 'Dir B', 500, 1, 2, 3, null] }, { n: 1, mr: 'A', fila: [1, 'A', 10, 'Desc  A', 'Dir A', 12000, 2, 1, 1, 'obs'] }, { n: 3, mr: 'A', fila: [1, 'A', 10, 'Desc  A', 'Dir A', 0, 2, 3, 1, 'obs'] }];
const doc = (o) => ({ descripcion: 'Desc A', direccion: 'Dir A', estado: 'clara', nota: '', secciones: [{ id: 'a', nombre: '', texto: 'Uno', g }, { id: 'b', nombre: 'N', texto: 'Dos', g: [] }], ...o });
const lote = (o, ed) => (mr) => (mr === 'A' ? { doc: doc(o), texto: !!ed, editado: ed } : null);

test('cambios: mismo orden y filas; el área del contrato no se toca ni en la segunda vuelta', () => {
    const f = filasCambios(plantilla, lote({ descripcion: 'Nueva' }, { quien: 'Ana', actualizado: '2026-12-31T15:00:00Z' }));
    assert.deepEqual(f.map((x) => [x.valores[1], x.valores[5], x.valores[7]]), [['A', 12000, 1], ['B', 500, 2], ['A', 0, 3]]);
    for (const x of [f[0], f[2]]) { assert.match(x.valores[3], /^Nueva\n\nSECCIÓN 1 .*: Uno\n\nSECCIÓN 2 · N .*: Dos$/); assert.equal(x.valores[18], 'Desc  A'); assert.equal(x.valores[19], null); assert.ok(Math.abs(x.valores[12]) < 5); }
    assert.equal(f[0].valores[16], 'Ana'); assert.equal(f[0].valores[17], '31/12/2026');
    assert.equal(f[1].valores[3], 'Desc B'); assert.equal(f[1].valores[11], null);
});
test('cambios: sin editar manda el texto oficial; por definir no lleva área; el filtro es por cuadrilla', () => {
    const f = filasCambios(plantilla, lote({ descripcion: 'vieja del mapa', estado: 'sin_dibujo' }, null), '1');
    assert.equal(f.length, 2); assert.match(f[0].valores[3], /^Desc {2}A\n\nSECCIÓN/); assert.equal(f[0].cambio.desc, false); assert.equal(f[0].valores[11], null); assert.equal(f[0].valores[18], null);
});
test('cambios: el Excel abre con la hoja, las columnas y el total de siempre', async () => {
    const wb = armarLibro(ExcelJS, filasCambios(plantilla, lote({}, null))), otro = new ExcelJS.Workbook();
    await otro.xlsx.load(await wb.xlsx.writeBuffer());
    const ws = otro.getWorksheet('COMPILADO');
    assert.deepEqual(ws.getRow(1).values.slice(1, 12), OFICIALES.map((c) => c[0]));
    assert.equal(ws.getCell('K2').value.formula, 'SUM(F2:F4)'); assert.equal(ws.getCell('K2').value.result, 12500);
    assert.ok(ws.autoFilter); assert.equal(ws.getCell('F2').numFmt, '#,##0');
    assert.equal(nombreArchivo('', '2026-12-31'), 'CAMBIOS_PROGRAMACIONES_BD_PRECOODES_2026-12-31.xlsx');
});
test('cambios: con solo un dibujo agregado, el texto oficial no se pierde', () => {
    const x = filasCambios(plantilla, () => ({ doc: doc({ descripcion: '', direccion: '' }), texto: false, editado: { quien: 'Beto', actualizado: '' } }), '1')[0];
    assert.match(x.valores[3], /^Desc {2}A\n\nSECCIÓN/); assert.equal(x.valores[4], 'Dir A'); assert.equal(x.valores[16], 'Beto'); assert.equal(x.valores[18], null);
});
test('cambios: la nota dice el mismo porcentaje que la columna, y lo demás no se toca', () => {
    const n = 'Lote X. Mide 47 % menos que la descripción: confirmar en campo.';
    assert.equal(notaAlDia(n, -59), 'Lote X. Mide 59 % menos que el contrato: confirmar en campo.');
    assert.equal(notaAlDia(n, 8), 'Lote X. Mide 8 % más que el contrato: confirmar en campo.');
    assert.equal(notaAlDia(n, 0), 'Lote X. Mide lo mismo que el contrato: confirmar en campo.');
    assert.equal(notaAlDia(n, null), n); assert.equal(notaAlDia('Mide poco', 5), 'Mide poco'); assert.equal(notaAlDia(null, 5), '');
});
