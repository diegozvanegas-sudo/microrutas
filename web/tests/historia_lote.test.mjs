// 🕘 Historia del lote en la ficha del mapa. Uso: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { infoLote, htmlMas } from '../src/mapa/ficha.js';
import { historiaLote } from '../src/mapa/historia.js';

const v = (ID, f, ESTADO, mas) => ({ ID, TIPO: 'EJECUCIÓN', MICRORRUTA: 'Z1CC0125', LOTE: '98', 'FECHA DE LA VISITA': f, ESTADO, ...mas });
const fuentes = {
    visitas: [v('SUB-1', '20/12/2025', 'SIN NOVEDAD'), v('SUB-2', '10/11/2026', 'SUBSANADO', { 'FECHA SUBSANACIÓN': '12/11/2026' }), v('SUB-3', '01/12/2026', 'PENDIENTE'), v('SUB-4', '02/12/2026', 'CERRADO'), v('SUB-5', '03/12/2026', 'SIN NOVEDAD'), v('SUB-9', '03/12/2026', 'PENDIENTE', { LOTE: '7', MICRORRUTA: 'Z1CC0001' })],
    reportes: [{ fecha: '2026-11-08', cuad: '1', items: [{ mr: 'Z1CC0125', lote: '98' }] }],
    descuentos: [{ id: 'd', tipo: 'cerramiento', fecha: '2026-12-05', filas: [{ mr: 'Z1CC0125', lote: '98', areaDescontar: 1200 }] }, { id: 'e', tipo: 'adicion_zona', fecha: '', filas: [{ mr: 'Z1CC0125', lote: '98', areaDescontar: 5 }] }],
    requerimientos: [{ radicado: 'INT-1', fecha: '2026-12-10', estado: 'Enviado', novedades: [{ micro: 'Z1CC0125', lote: '98' }] }],
    pqrs: [{ radicado: '441181', fecha_pqr: '2026-12-08', estado: 'abierto', queja: 'pasto alto en el lote 98' }]
};
test('junta todo lo del lote, de lo último a lo primero, sin lo de otros lotes ni lo que no tiene fecha', () => {
    const h = historiaLote(infoLote({ mr: 'Z1CC0125', lote: '98' }, fuentes, '2026-12-24'));
    assert.deepEqual(h.map((x) => x.fecha + ' ' + x.texto), ['2026-12-10 Requerimiento INT-1 · Enviado', '2026-12-08 PQR 441181 · Abierto', '2026-12-05 ' + h[2].texto, '2026-12-03 Visita · Sin novedad', '2026-12-02 Visita · Cerrado',
        '2026-12-01 Visita · Pendiente', '2026-11-12 Novedad subsanada', '2026-11-10 Visita · Subsanado', '2026-11-08 Corte reportado por la cuadrilla', '2025-12-20 Visita · Sin novedad']);
    assert.match(h[2].texto, /^Descuento · .+ · 1\.200 m²$/);
});
test('en la ficha: con un solo hecho no sale; las últimas visitas siguen siendo cuatro; el texto va escapado', () => {
    const info = infoLote({ mr: 'Z1CC0125', lote: '98' }, fuentes, '2026-12-24');
    assert.equal(info.visitas.length, 4);
    const h = htmlMas(info, false);
    assert.match(h, /Toda la historia del lote.*10 hechos/s);
    assert.ok(h.indexOf('2026</li>') < h.indexOf('2025</li>'));
    const uno = htmlMas(infoLote({ mr: 'Z1CC0125', lote: '98' }, { visitas: [fuentes.visitas[0]] }, '2026-12-24'), false);
    assert.ok(uno && !/Toda la historia/.test(uno));
    const malo = htmlMas(infoLote({ mr: 'Z1CC0125', lote: '98' }, { ...fuentes, requerimientos: [{ ...fuentes.requerimientos[0], radicado: '<img src=x>' }] }, '2026-12-24'), false);
    assert.ok(!malo.includes('<img'));
});
