import { test } from 'node:test';
import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import { codigoDe, leerDestinos, ejecuciones, cortes, planLlenado, aplicar, nombreLleno, OBS_ADELANTO } from '../src/cruce/llenar_excel.js';

// Libro de diciembre 2026 en el formato del contratista (Q1 = 30/11 a 12/12, Q2 desde el 14/12)
const CAB_Q = ['CUADRILLA', 'MICRORRUTA', 'LOTE', 'DESCRIPCION', 'DIRECCION', 'AREA m2', 'FRECUENCIA', 'SEMANA DE EJECUCION', 'DIA DE EJECUCION', 'EJECUCIÓN', 'FECHA', 'OBSERVACIÓN'];
function fq(cuad, mr, lote, sem, dia, ej, fecha, obs) { return [cuad, mr, lote, 'desc', 'dir', 100, 2, sem, dia, ej || '', fecha || '', obs || '']; }
function libro() {
    return {
        Q1: [CAB_Q,
            fq(1, 'Z2CC0327', 1105, 1, 1, 'X', '2026-12-01'),       // ya estaba
            fq(1, 'Z2CC0336', 1168, 1, 1),                          // sin dato
            fq(1, 'Z2CC0328', 1113, 1, 2, 'X'),                     // X sin fecha
            fq(2, 'Z2CC0400', 1200, 2, 3)],
        Q2: [CAB_Q,
            fq(1, 'Z2CC0327', 1105, 3, 1),
            fq(1, 'Z2CC0328', 1113, 3, 2, '', '', 'APOYO C9'),
            fq(2, 'Z2CC0401', 1201, 3, 4)],
        SIF_CC: [['CODIFICACIÓN', 'DESCRIPCIÓN', 'DIRECCIÓN', 'ÁREA (m2) BASE', 'FRECUENCIA', 'EJECUCIÓN Q1', 'FECHA Q1', 'EJECUCIÓN Q2', 'FECHA Q2', 'OBSERVACIONES'],
            ['50_01_CC_0024', 'd', 'd', 1, 'Quincenal', '', '', '', '', ''],
            ['03_11_CC_0113', 'd', 'd', 1, 'Mensual', '', '', '', '', '']],
        SIF_ESP: [['ESPARTILLO MECÁNICO'],
            ['CODIFICACIÓN', 'DESCRIPCIÓN', 'DIRECCIÓN', 'ÁREA (m2)', 'FRECUENCIA', 'ZONA ', 'EJECUCIÓN Q1', 'FECHA', 'OBSERVACIONES', 'EJECUCIÓN Q2', 'FECHA', 'OBSERVACIONES'],
            ['04_05_ES_0177', 'd', 'd', 1, 'Mensual', 1, '', '', '', '', '', ''],
            ['90_08_ES_0233', 'd', 'd', 1, 'Mensual', 3, '', '', '', '', '', '']]
    };
}
const ARCHIVO = '2026_12_Diciembre_Programacion_CW394406.xlsx';
function celda(plan, hoja, fila, col) { var c = plan.cambios.filter(function (x) { return x.hoja === hoja && x.fila === fila && x.col === col; }); return c.length ? c[0].valor : undefined; }

test('códigos: microrrutas y rutas SIF', function () {
    assert.equal(codigoDe('z2cc327'), 'Z2CC0327');
    assert.equal(codigoDe('10_Inst16_CC_0009'), '10_INST16_CC_0009');
    assert.equal(codigoDe('04_05_ES_0177'), '04_05_ES_0177');
    assert.equal(codigoDe('1105'), '');
    assert.equal(nombreLleno(ARCHIVO), '2026_12_Diciembre_Programacion_CW394406_lleno.xlsx');
    assert.equal(nombreLleno('2026_12_X_lleno.xlsx'), '2026_12_X_lleno.xlsx');
});

test('destinos: filas de Q1, Q2 y las dos quincenas de cada SIF, con sus columnas', function () {
    var d = leerDestinos(libro(), ARCHIVO);
    assert.equal(d.mes, '2026-12');
    assert.equal(d.q2desde, '2026-12-14');
    assert.deepEqual(d.hojas, { Q1: 4, Q2: 3, SIF_CC: 2, SIF_ESP: 2 });
    var q1 = d.slots.filter(function (s) { return s.hoja === 'Q1'; })[0];
    assert.deepEqual(q1.col, { ej: 10, fecha: 11, obs: 12 });
    assert.equal(q1.fila, 2);
    var cc = d.slots.filter(function (s) { return s.hoja === 'SIF_CC' && s.q === 1; })[0];
    assert.deepEqual(cc.col, { ej: 6, fecha: 7, obs: 10 });   // una sola OBSERVACIONES para las dos quincenas
    var esp2 = d.slots.filter(function (s) { return s.hoja === 'SIF_ESP' && s.q === 2; })[0];
    assert.deepEqual(esp2.col, { ej: 10, fecha: 11, obs: 12 });
    assert.equal(esp2.fila, 3);
    assert.equal(d.loteAMr['1168'], 'Z2CC0336');
});

test('ejecuciones: reportes, revisiones y pre-ruta (por número de lote o código)', function () {
    var e = ejecuciones({
        reportes: [{ fecha: '2026-12-02', cuad: '1', items: [{ mr: 'Z2CC0336', lote: '1168' }] }],
        visitas: [{ microrruta: '', lote: '1113', cuadrilla: 'C1', fecha_ejecucion: '2026-12-03' }, { microrruta: 'Z2CC0400', lote: null, cuadrilla: '2', fecha_ejecucion: null }],
        rutas: [{ lote: '04_05_ES_0177', cuadrilla: '4', fecha_ejecucion: '2026-12-15' }]
    }, { 1113: 'Z2CC0328' });
    assert.deepEqual(e.map(function (x) { return [x.codigo, x.fecha, x.cuad, x.fuente]; }), [
        ['Z2CC0336', '2026-12-02', '1', 'reporte'], ['Z2CC0328', '2026-12-03', '1', 'revisión'], ['04_05_ES_0177', '2026-12-15', '4', 'pre-ruta']]);
});

test('cortes: fechas a 4 días o menos son el mismo corte; fuera del mes no cuentan', function () {
    var r = cortes([
        { codigo: 'A', fecha: '2026-12-02', cuad: '1', fuente: 'reporte' }, { codigo: 'A', fecha: '2026-12-01', cuad: '1', fuente: 'pre-ruta' },
        { codigo: 'A', fecha: '2026-12-12', cuad: '1', fuente: 'reporte' }, { codigo: 'A', fecha: '2026-11-20', cuad: '1', fuente: 'reporte' }
    ], '2026-11-30', '2027-01-02');
    assert.equal(r.fuera, 1);
    assert.deepEqual(r.por.A.map(function (c) { return c.dias; }), [['2026-12-01', '2026-12-02'], ['2026-12-12']]);
});

test('plan: no cambia lo escrito, llena lo que falta y no inventa fechas', function () {
    var d = leerDestinos(libro(), ARCHIVO);
    var p = planLlenado(d, [
        { codigo: 'Z2CC0327', fecha: '2026-12-01', cuad: '1', fuente: 'reporte' },   // ya está en Q1
        { codigo: 'Z2CC0327', fecha: '2026-12-12', cuad: '1', fuente: 'reporte' },   // segundo corte en fechas de Q1 → Q2 adelantado
        { codigo: 'Z2CC0328', fecha: '2026-12-02', cuad: '9', fuente: 'revisión' },  // completa la X sin fecha de Q1
        { codigo: 'Z2CC0328', fecha: '2026-12-15', cuad: '1', fuente: 'reporte' },   // Q2 con observación ya escrita: no se toca
        { codigo: 'Z2CC0400', fecha: '2026-12-16', cuad: '2', fuente: 'reporte' },   // de Q1 hecho en Q2 (tarde) → fila de Q1, sin observación
        { codigo: 'Z2CC0401', fecha: '2026-12-15', cuad: '2', fuente: 'reporte' },
        { codigo: 'Z2CC0401', fecha: '2026-12-24', cuad: '2', fuente: 'reporte' }    // no tiene dónde ir: sobra
    ]);
    // Q1 fila 2 ya estaba: nada
    assert.equal(celda(p, 'Q1', 2, 10), undefined);
    assert.equal(celda(p, 'Q1', 2, 11), undefined);
    // Q1 fila 3 sin dato: queda vacía
    assert.equal(celda(p, 'Q1', 3, 11), undefined);
    // Q1 fila 4 tenía X: solo la fecha
    assert.equal(celda(p, 'Q1', 4, 10), undefined);
    assert.equal(celda(p, 'Q1', 4, 11), '2026-12-02');
    // Q2 fila 2: X, fecha y ADELANTADO Q1
    assert.equal(celda(p, 'Q2', 2, 10), 'X');
    assert.equal(celda(p, 'Q2', 2, 11), '2026-12-12');
    assert.equal(celda(p, 'Q2', 2, 12), OBS_ADELANTO);
    // Q2 fila 3: X y fecha, la observación que había se respeta
    assert.equal(celda(p, 'Q2', 3, 11), '2026-12-15');
    assert.equal(celda(p, 'Q2', 3, 12), undefined);
    // Q1 fila 5: hecho tarde, en su fila de Q1
    assert.equal(celda(p, 'Q1', 5, 11), '2026-12-16');
    assert.equal(celda(p, 'Q1', 5, 12), undefined);
    assert.equal(celda(p, 'Q2', 4, 11), '2026-12-15');
    assert.deepEqual(p.sobran.map(function (c) { return c.codigo + ' ' + c.fecha; }), ['Z2CC0401 2026-12-24']);
    assert.deepEqual(p.otraCuad.map(function (x) { return x.slot.codigo + ' C' + x.corte.cuad; }), ['Z2CC0328 C9']);
    var q1 = p.resumen.filter(function (r) { return r.hoja === 'Q1'; })[0];
    assert.deepEqual([q1.total, q1.excel, q1.nueva, q1.completa, q1.vacia], [4, 1, 1, 1, 1]);
});

test('plan: fecha del Excel distinta de la del reporte se deja y se avisa', function () {
    var d = leerDestinos(libro(), ARCHIVO);
    var p = planLlenado(d, [{ codigo: 'Z2CC0327', fecha: '2026-12-03', cuad: '1', fuente: 'reporte' }]);
    assert.equal(p.cambios.length, 0);
    assert.equal(p.choques.length, 1);
    assert.equal(p.choques[0].excel, '2026-12-01');
    assert.equal(p.choques[0].app, '2026-12-03');
});

test('plan SIF: mensual por orden (Q1 primero aunque sea de la Q2), quincenal por fecha; observación con la cuadrilla', function () {
    var d = leerDestinos(libro(), ARCHIVO);
    var p = planLlenado(d, [
        { codigo: '04_05_ES_0177', fecha: '2026-12-15', cuad: '4', fuente: 'pre-ruta' },  // mensual hecho en Q2 → columna Q1
        { codigo: '90_08_ES_0233', fecha: '2026-12-04', cuad: '5', fuente: 'revisión' },
        { codigo: '90_08_ES_0233', fecha: '2026-12-11', cuad: '5', fuente: 'revisión' },  // segunda vez, en fechas de Q1 → Q2 adelantado
        { codigo: '50_01_CC_0024', fecha: '2026-12-16', cuad: '6', fuente: 'revisión' },  // quincenal en Q2 → columna Q2
        { codigo: '03_11_CC_0113', fecha: '2026-12-05', cuad: '4', fuente: 'revisión' },
        { codigo: '03_11_CC_0113', fecha: '2026-12-20', cuad: '7', fuente: 'revisión' }   // obs compartida: no se escribe dos veces
    ]);
    assert.equal(celda(p, 'SIF_ESP', 3, 7), 'X');
    assert.equal(celda(p, 'SIF_ESP', 3, 8), '2026-12-15');
    assert.equal(celda(p, 'SIF_ESP', 3, 9), 'C4');
    assert.equal(celda(p, 'SIF_ESP', 4, 8), '2026-12-04');
    assert.equal(celda(p, 'SIF_ESP', 4, 11), '2026-12-11');
    assert.equal(celda(p, 'SIF_ESP', 4, 12), 'C5 ' + OBS_ADELANTO);
    assert.equal(celda(p, 'SIF_CC', 2, 7), undefined);
    assert.equal(celda(p, 'SIF_CC', 2, 9), '2026-12-16');
    assert.equal(celda(p, 'SIF_CC', 2, 10), 'C6');
    assert.equal(celda(p, 'SIF_CC', 3, 7), '2026-12-05');
    assert.equal(celda(p, 'SIF_CC', 3, 9), '2026-12-20');
    assert.equal(p.cambios.filter(function (x) { return x.hoja === 'SIF_CC' && x.fila === 3 && x.col === 10; }).length, 1);
});

test('plan: código repetido en la misma hoja se avisa', function () {
    var l = libro();
    l.SIF_ESP.push(['ESPARTILLO MANUAL'], ['04_05_ES_0177', 'd', 'd', 1, 'Trimestral', 1, '', '', '', '', '', '']);
    var p = planLlenado(leerDestinos(l, ARCHIVO), []);
    assert.deepEqual(p.repetidos, [{ codigo: '04_05_ES_0177', hoja: 'SIF_ESP', filas: [3, 6] }]);
});

test('aplicar: escribe X, fecha (con el formato de la columna) y texto en el libro', async function () {
    var wb = new ExcelJS.Workbook(), ws = wb.addWorksheet('Q2');
    ws.addRow(CAB_Q);
    ws.addRow(fq(1, 'Z2CC0327', 1105, 3, 1, 'X', new Date(Date.UTC(2026, 11, 12))));
    ws.getCell('K2').numFmt = 'd/m/yyyy';
    ws.addRow(fq(1, 'Z2CC0328', 1113, 3, 2));
    var n = aplicar(wb, [{ hoja: 'Q2', fila: 3, col: 10, valor: 'X', tipo: 'x' }, { hoja: 'Q2', fila: 3, col: 11, valor: '2026-12-15', tipo: 'fecha' },
        { hoja: 'Q2', fila: 3, col: 12, valor: OBS_ADELANTO, tipo: 'obs' }, { hoja: 'NO_EXISTE', fila: 1, col: 1, valor: 'X', tipo: 'x' }]);
    assert.equal(n, 3);
    var buf = await wb.xlsx.writeBuffer(), wb2 = new ExcelJS.Workbook();
    await wb2.xlsx.load(buf);
    var w = wb2.getWorksheet('Q2');
    assert.equal(w.getCell('J3').value, 'X');
    assert.equal(w.getCell('K3').value.toISOString().slice(0, 10), '2026-12-15');
    assert.equal(w.getCell('K3').numFmt, 'd/m/yyyy');
    assert.equal(w.getCell('L3').value, OBS_ADELANTO);
    assert.equal(w.getCell('K2').value.toISOString().slice(0, 10), '2026-12-12');
});
