import { test } from 'node:test';
import assert from 'node:assert/strict';
import { htmlCuenta, htmlFaltaDato, htmlFilasVarios, htmlPreruta, esc } from '../src/mapa/rapido_html.js';

test('ventana rápida del mapa: contadores en singular y plural', () => {
    assert.equal(htmlCuenta({ total: 1, marcados: 1, listos: 1, sinFecha: 0, hoy: 1, pendientes: 0 }),
        '<b>1 lote</b> · 1 elegido · <span class="mr-ok">1 listo</span> · 1 ya revisado hoy');
    assert.ok(/3 listos/.test(htmlCuenta({ total: 3, marcados: 3, listos: 3, sinFecha: 0, hoy: 0, pendientes: 0 })));
});

test('ventana rápida del mapa: pide solo lo que falta y escapa los nombres', () => {
    var h = htmlFaltaDato({ nombre: 'Lote <1>', interventor: '', ejec: '', hoy: '2026-12-03', falta: ['el interventor'] });
    assert.ok(/data-mr="interventor"/.test(h));
    assert.ok(!/data-mr="ejec"/.test(h));
    assert.ok(/Lote &#60;1&#62;/.test(h));
    assert.ok(/faltan el interventor y la fecha/.test(htmlFaltaDato({ nombre: 'L', hoy: '2026-12-03', falta: ['el interventor', 'la fecha de ejecución'] })));
    assert.equal(esc('"a"'), '&#34;a&#34;');
});

test('ventana rápida del mapa: los lotes con pendientes no se pueden elegir y «ver solo» esconde los listos', () => {
    var filas = [{ nombre: 'Lote 1', estado: 'listo', marcado: true, fecha: '2026-12-01' }, { nombre: 'Lote 2', estado: 'pendiente', marcado: false, fecha: '' }];
    var h = htmlFilasVarios(filas, { hoy: '2026-12-03' });
    assert.ok(/data-mr-i="1" disabled/.test(h));
    assert.ok(!/Lote 1/.test(htmlFilasVarios(filas, { hoy: '2026-12-03', solo: true })));
    assert.ok(/max="2026-12-03"/.test(htmlPreruta([{ nombre: 'Lote 1', cuad: '2', fecha: '2026-12-03' }], { hoy: '2026-12-03', enlace: 'x' })));
});
