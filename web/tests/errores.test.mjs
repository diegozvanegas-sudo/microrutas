// Errores en palabras (web/src/errores.js). Uso: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import { textoError, EXCEL_DANIADO } from '../src/errores.js';

test('textoError: un Excel dañado de verdad (vacío, texto, cortado) se explica en español', async () => {
    const bueno = new ExcelJS.Workbook(); bueno.addWorksheet('Hoja').addRow(['a']);
    const bytes = Buffer.from(await bueno.xlsx.writeBuffer());
    for (const malo of [Buffer.from('esto no es un Excel'), Buffer.alloc(0), bytes.subarray(0, bytes.length / 2 | 0)]) {
        let err = null;
        try { await new ExcelJS.Workbook().xlsx.load(malo); } catch (e) { err = e; }
        assert.ok(err, 'debe fallar');
        assert.equal(textoError(err), EXCEL_DANIADO, err.message);
    }
});
test('textoError: sesión vencida, sin señal, sin permiso, fila ajena y descarga fallida', () => {
    assert.match(textoError({ code: 'PGRST301', message: 'JWT expired' }), /sesión venció/);
    assert.match(textoError(new TypeError('Failed to fetch')), /no hay conexión/);
    assert.match(textoError({ message: 'new row violates row-level security policy' }), /permiso/);
    assert.match(textoError({ code: 'PGRST116', message: 'JSON object requested, multiple (or no) rows returned' }), /otra persona/);
    assert.match(textoError({ type: 'error', target: {} }), /no se pudo descargar/);
});
test('textoError: lo que ya está en palabras queda igual; nada sale como [object Object]', () => {
    assert.equal(textoError(new Error('No se encontró la hoja Q1')), 'No se encontró la hoja Q1');
    assert.equal(textoError('texto'), 'texto');
    [null, undefined, {}, { type: 'x' }].forEach((x) => assert.equal(textoError(x), 'error desconocido'));
});
