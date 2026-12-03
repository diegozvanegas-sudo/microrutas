import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planSubsanar, cambioSubsanar, nombrePdf } from '../src/mapa/subsanar.js';
import { revisionSinNovedad, repetidaDe, filaRevision, mensajeRevision, tramoSinNovedad } from '../src/mapa/revisar.js';
import { CHECKLIST } from '../src/revision/comun.js';

test('subsanar desde el mapa: pasan a SI los ítems en NO menos los árboles', () => {
    var items = ['Corte de césped', 'Bordeo', 'Afectación a árboles'];
    var r = { ID: 'SUB-00042', MICRORRUTA: 'z2cc0092', LOTE: '289', 'Corte de césped': 'NO', Bordeo: 'SI', 'Afectación a árboles': 'NO' };
    var p = planSubsanar(r, items, []);
    assert.ok(p.pasan.indexOf('Corte de césped') !== -1);
    assert.equal(p.pasan.indexOf('Bordeo'), -1);
    var c = cambioSubsanar(p.pasan, { fecha: '2026-12-03', obs: ' corregido ', evidencia: '' });
    assert.equal(c['FECHA SUBSANACIÓN'], '2026-12-03');
    assert.equal(c['OBSERVACIÓN SUBSANACIÓN'], 'corregido');
    assert.equal(c['Corte de césped'], 'SI');
    assert.ok(!('EVIDENCIA' in c));
    assert.equal(nombrePdf(r, '2026-12-03'), 'Z2CC0092_Lote289_subsanacion_03-12-2026');
    assert.equal(nombrePdf({ MICRORRUTA: 'Z1CC0001', LOTE: 'NA' }, '2026-12-03'), 'Z1CC0001_subsanacion_03-12-2026');
});

test('LV/RyT sin novedad: todos los puntos del instrumento en si, zona de la ruta y verificación en operación', () => {
    var r = revisionSinNovedad({ id: 'a1', tipo: 'lv', ruta: 'Z2R208LAS', hoy: '2026-12-03', hora: 8 });
    CHECKLIST.lv.ruta.forEach(function (i) { assert.equal(r.items[i[0]], 'si'); });
    assert.equal(r.items.verificacion, 'Operacion');
    assert.equal(r.zona, '2');
    assert.equal(r.fecha, '2026-12-03');
    assert.ok(r.turno);
    assert.equal(revisionSinNovedad({ tipo: 'ryt', ruta: 'X', hoy: '2026-12-03', turno: 'Noche' }).turno, 'Noche');
    assert.equal(filaRevision(r).ruta, 'Z2R208LAS');
    var m = mensajeRevision(r, '', 8);
    assert.ok(/Z2R208LAS/.test(m));
    assert.ok(!/❌/.test(m));
    // Misma ruta, servicio y día: repetida
    assert.ok(repetidaDe([Object.assign({}, r, { id: 'b2' })], r));
    assert.equal(repetidaDe([Object.assign({}, r, { id: 'b2', fecha: '2026-12-02' })], r), null);
});

test('tramo sin novedades: revisado, con el compañero de siempre y su mensaje', () => {
    var t = tramoSinNovedad({ id: 't:1', zona: 'Zona 5', tramo: 'Calle 50 entre carreras 40 y 45', tipo: 'previo', estado: 'pendiente', hallazgos: [] },
        { companeros: ['juan'], menciones: '@super' }, '2026-12-03', 9);
    assert.equal(t.estado, 'revisado');
    assert.deepEqual(t.hallazgos, ['sin']);
    assert.equal(t.companero, 'juan');
    assert.equal(t.fecha, '2026-12-03');
    assert.ok(/@juan/.test(t.mensaje));
    assert.ok(/Calle 50/.test(t.mensaje));
});
