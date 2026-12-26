// Pruebas de 📝 Revisión de descripciones (Mapa rápido): alerta automática (tools/revdesc_alerta.mjs), reglas
// (src/mapa/revdesc.js) y HTML (src/mapa/revdesc_html.js). Uso: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parecido, alertaDe, normal } from '../tools/revdesc_alerta.mjs';
import { filaRevision, inicial, cuentas, cuadrillas, filtrar, filasExcel, COLUMNAS, resumenDe, difArea, sinMarca } from '../src/mapa/revdesc.js';
import { htmlFicha, htmlForm, htmlLista } from '../src/mapa/revdesc_html.js';

const cerca = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, a + ' ≠ ' + b);

test('parecido: igual a difflib.SequenceMatcher.ratio() de Python, también con «autojunk»', () => {
    cerca(parecido('zona verde lote', 'zona verde del lote'), 0.8823529411764706);
    cerca(parecido('separador central carrera 65', 'parque infantil'), 0.32558139534883723);
    cerca(parecido('a'.repeat(5) + 'b'.repeat(250), 'b'.repeat(240) + 'a'.repeat(5)), 0);
    cerca(parecido('', 'abc'), 0);
    cerca(parecido('', ''), 1);
    assert.equal(normal('Parque Infantil  San Isidro, Cra. 47'), 'parque infantil san isidro cra 47');
    assert.equal(normal('CancÃ³n'), 'cancon');
});

test('alerta: mismas reglas del Excel del piloto', () => {
    const of = { descripcion: 'Separador central de la carrera 65 entre calles 94 y 100', area: 1000, obs: '' };
    const igual = { Descripcio: of.descripcion, Area_m2: 1050 };
    assert.equal(alertaDe(of, [igual]).alerta, 0);
    assert.equal(alertaDe(of, [igual]).motivo, 'Texto y área del mapa cuadran con el contrato');
    // Sin dibujo, o solo uno aproximado: 🔴
    assert.equal(alertaDe(of, []).alerta, 2);
    assert.match(alertaDe(of, [{ ...igual, APROX: 'Ubicado por la dirección' }]).motivo, /Sin mapa oficial/);
    assert.equal(alertaDe(of, [{ ...igual, APROX: 'x' }]).npol, 0);
    // Área: ±20 a ±50 % 🟡; más de ±50 % 🔴
    assert.equal(alertaDe(of, [{ ...igual, Area_m2: 700 }]).alerta, 1);
    assert.equal(alertaDe(of, [{ ...igual, Area_m2: 400 }]).alerta, 2);
    assert.match(alertaDe(of, [{ ...igual, Area_m2: 400 }]).motivo, /Área dibujada -60% frente al contrato/);
    // Texto distinto: 🔴 si el área también se sale de ±20 %, 🟡 si no
    assert.equal(alertaDe(of, [{ Descripcio: 'Parque infantil', Area_m2: 1000 }]).alerta, 1);
    assert.equal(alertaDe(of, [{ Descripcio: 'Parque infantil', Area_m2: 1300 }]).alerta, 2);
    // Varios polígonos: se suman, sin comparar el texto
    const dos = alertaDe(of, [{ Descripcio: 'a', Area_m2: 500 }, { Descripcio: 'b', Area_m2: 520 }]);
    assert.equal(dos.alerta, 0); assert.equal(dos.npol, 2); assert.equal(dos.area_dib, 1020); assert.match(dos.texto_mapa, /^1\) a \| 2\) b$/);
    // La observación de la BD
    assert.equal(alertaDe({ ...of, obs: 'Microrruta deshabilitada' }, [igual]).alerta, 2);
    assert.equal(alertaDe({ ...of, obs: 'Ver anexo 3' }, [igual]).alerta, 1);
    // Sin área en la BD: no se compara el área
    assert.equal(alertaDe({ ...of, area: null }, [{ ...igual, Area_m2: 10 }]).alerta, 0);
});

test('guardar: ESTADO obligatorio y criterio del piloto', () => {
    assert.match(filaRevision({ mr: 'z1cc0002' }).error, /ESTADO/);
    const ok = filaRevision({ mr: ' z1cc0002 ', estado: 'coincide', mapa: 'falta', obs: '  ' });
    assert.deepEqual(ok.fila, { mr: 'Z1CC0002', dir_ok: '', area_ok: '', mapa: 'falta', claridad: '', estado: 'coincide', obs: '', propuesta: '' });
    // Vaga = 🔴 No coincide, con propuesta
    assert.equal(filaRevision({ mr: 'Z1', claridad: 'vaga', estado: 'coincide' }).campo, 'estado');
    assert.equal(filaRevision({ mr: 'Z1', estado: 'no_coincide' }).campo, 'propuesta');
    assert.ok(filaRevision({ mr: 'Z1', claridad: 'vaga', estado: 'no_coincide', propuesta: 'Sardineles del liceo' }).fila);
    assert.equal(filaRevision({ mr: 'Z1', estado: 'campo' }).campo, 'obs');
    assert.match(filaRevision({ mr: 'Z1', estado: 'raro' }).error, /no válida/);
    assert.equal(filaRevision({ mr: 'Z1', estado: 'coincide', obs: 'x'.repeat(2001) }).campo, 'obs');
    // Al guardar se quita la marca de propuesta
    assert.equal(filaRevision({ mr: 'Z1', estado: 'campo', obs: 'PROPUESTO (confirmar): 🟡 Ir a campo. Mirar la cancha' }).fila.obs, '🟡 Ir a campo. Mirar la cancha');
    assert.equal(sinMarca('PROPUESTO: Sardineles'), 'Sardineles');
    assert.equal(sinMarca('Lo PROPUESTO: queda'), 'Lo PROPUESTO: queda');
});

const lista = [
    { mr: 'Z1CC0001', cuadrilla: '4', lote: '10', alerta: 0, motivo: 'ok', npol: 1 },
    { mr: 'Z1CC0002', cuadrilla: '4', lote: '11', alerta: 2, motivo: 'vaga', npol: 1 },
    { mr: 'Z1CC0009', cuadrilla: '4', lote: 'NA', alerta: 2, motivo: 'Sin mapa oficial', npol: 0 },
    { mr: 'Z2CC0100', cuadrilla: '10', lote: '500', alerta: 1, motivo: 'área', npol: 2 }
];
const revs = { Z1CC0001: { mr: 'Z1CC0001', estado: 'coincide' }, Z1CC0002: { mr: 'Z1CC0002', estado: '', obs: 'PROPUESTO (confirmar): x' }, Z2CC0100: { mr: 'Z2CC0100', estado: 'no_coincide', propuesta: 'p' } };

test('cuentas, cuadrillas y filtros de la lista', () => {
    const c4 = cuentas(lista, revs, '4');
    assert.equal(c4.total, 3); assert.equal(c4.revisadas, 1); assert.equal(c4.sin, 2); assert.equal(c4.propuestas, 1); assert.equal(c4.sinMapa, 1);
    assert.deepEqual(c4.al, [1, 0, 2]);
    assert.equal(cuentas(lista, revs, '').total, 4);
    assert.deepEqual(cuadrillas(lista), ['4', '10']);
    const mrs = (f) => filtrar(lista, revs, f).map((o) => o.mr);
    assert.deepEqual(mrs({ ver: 'pendientes' }), ['Z1CC0002', 'Z1CC0009']);
    assert.deepEqual(mrs({ ver: 'todas' }), ['Z1CC0002', 'Z1CC0009', 'Z2CC0100', 'Z1CC0001']);
    assert.deepEqual(mrs({ ver: 'todas', cuad: '10' }), ['Z2CC0100']);
    assert.deepEqual(mrs({ ver: 'no_coincide' }), ['Z2CC0100']);
    assert.deepEqual(mrs({ ver: 'sinmapa' }), ['Z1CC0009']);
    assert.deepEqual(mrs({ ver: 'todas', texto: 'lote 11' }), ['Z1CC0002']);
    assert.deepEqual(mrs({ ver: 'todas', texto: 'cc0009' }), ['Z1CC0009']);
});

test('sugerencias, resumen, área y Excel', () => {
    assert.equal(inicial({ mr: 'Z1CC0009', npol: 0 }, null).mapa, 'sin_oficial');
    assert.equal(inicial({ mr: 'Z1CC0001', npol: 1 }, null).mapa, '');
    assert.equal(inicial({ mr: 'Z1' }, revs.Z1CC0001), revs.Z1CC0001);
    assert.match(resumenDe(lista[1], revs.Z1CC0002).texto, /^Propuesta por confirmar · 🔴 Prioridad/);
    assert.match(resumenDe(lista[2], null).texto, /^Sin revisar · 🔴/);
    assert.equal(resumenDe(lista[0], revs.Z1CC0001).clase, 'rd-coincide');
    assert.equal(difArea({ area: 1000, area_dib: 150, npol: 1 }), '−85 %');
    assert.equal(difArea({ area: 1000, area_dib: 1000, npol: 1 }), '0 %');
    assert.equal(difArea({ area: 1000, area_dib: null, npol: 0 }), '');
    const filas = filasExcel([{ ...lista[3], descripcion: 'd', area: 100, area_dib: 150 }, { ...lista[1], descripcion: 'e' }],
        { ...revs, Z2CC0100: { ...revs.Z2CC0100, quien: 'Diego', actualizado: '2026-12-20T10:00:00Z' } });
    assert.equal(filas[0].length, COLUMNAS.length);
    assert.deepEqual(filas.map((f) => f[3]), ['Z1CC0002', 'Z2CC0100']);   // por cuadrilla: la 4 antes que la 10
    assert.equal(filas[0][19], 'Propuesta por confirmar');
    assert.equal(filas[1][19], '🔴 No coincide'); assert.equal(filas[1][9], '+50 %'); assert.equal(filas[1][23], '20/12/2026');
});

test('HTML: escapa lo escrito y muestra lo que corresponde', () => {
    const malo = { ...lista[1], motivo: '<img src=x onerror=alert(1)>' };
    assert.ok(!htmlFicha(malo, null).includes('<img'));
    assert.match(htmlFicha(lista[1], null), /data-rd-revisar="Z1CC0002"/);
    assert.match(htmlFicha(lista[0], { ...revs.Z1CC0001, quien: 'Ana', actualizado: '2026-12-19' }), /Revisó Ana el 19\/12\/2026/);
    const of = { mr: 'Z1CC0009', alerta: 2, motivo: 'Sin mapa oficial', npol: 0, descripcion: 'Zona <b>verde</b>', area: 500, area_dib: null, texto_mapa: '' };
    const form = htmlForm(of, inicial(of, null), { rev: null });
    assert.ok(form.includes('Zona &#60;b&#62;verde&#60;/b&#62;'));
    assert.match(form, /value="sin_oficial" checked/);
    assert.match(form, /sin dibujo oficial/);
    assert.match(htmlForm(of, revs.Z1CC0002, { rev: revs.Z1CC0002 }), /propuesta por confirmar/);
    const l = htmlLista(filtrar(lista, revs, { ver: 'pendientes', cuad: '4' }), cuentas(lista, revs, '4'), { revs, ver: 'pendientes' });
    assert.match(l, /1 de 3 revisadas \(33 %\)/);
    assert.match(l, /Sin mapa oficial<\/span>/);           // sin mapa: no hay «Ver en el mapa»
    assert.match(l, /data-rd-ir="Z1CC0002"/);
    assert.match(htmlLista([], cuentas([], {}, ''), { revs: {}, ver: 'pendientes' }), /No queda nada por revisar/);
});

test('guardar: la oficial copiada sin cambios no cuenta como propuesta', () => {
    const oficial = 'Zona verde peatonal  y franja a lo largo de la carrera 40';
    const igual = { mr: 'Z1', oficial, propuesta: ' zona verde peatonal y franja a lo largo de la carrera 40 ' };
    const e = filaRevision({ ...igual, estado: 'no_coincide' });
    assert.equal(e.campo, 'propuesta'); assert.match(e.error, /igual a la oficial/);
    assert.equal(filaRevision({ ...igual, estado: 'coincide' }).fila.propuesta, '');
    const f = filaRevision({ ...igual, propuesta: oficial + ' entre calles 70 y 71A', estado: 'no_coincide' }).fila;
    assert.equal(f.propuesta, oficial + ' entre calles 70 y 71A');
    assert.ok(!('oficial' in f));                                          // no se manda a la base
    assert.match(filaRevision({ mr: 'Z1', oficial: '', propuesta: '', estado: 'no_coincide' }).error, /escriba la descripción propuesta/);
});

test('formulario: el texto y el dibujo van antes de las preguntas; la cuadrilla 4 se dibuja en Manto Verde', () => {
    const of = { mr: 'Z1CC0055', cuadrilla: '4', alerta: 2, npol: 2, descripcion: 'Zona verde', area: 1408, area_dib: 2377 };
    const f = htmlForm(of, { ...inicial(of, null), estado: 'campo', propuesta: '</textarea><img src=x>' }, { rev: null, enManto: false });
    assert.ok(f.indexOf('data-mr="propuesta"') < f.indexOf('data-mr="dibujo"') && f.indexOf('data-mr="dibujo"') < f.indexOf('data-mr="rd-dir_ok"'));
    assert.ok(!f.includes('data-mr="estado"'));                             // ese nombre es de la línea de mensajes de la ventana
    assert.equal(f.split('data-mr="propuesta"').length, 2);
    assert.ok(!f.includes('<img'));
    assert.match(f, /data-rd-txt="copiar"/); assert.match(f, /data-rd-limpiar/);
    assert.match(f, /value="campo" checked data-puesta="1"/);
    assert.ok(!f.includes('manto_verde.html'));
    const m = htmlForm(of, inicial(of, null), { rev: null, enManto: true });
    assert.match(m, /data-seccion="manto"/); assert.match(m, /manto_verde\.html\?mr=Z1CC0055&revisar=Z1CC0055/);
    assert.ok(!m.includes('data-mr="dibujo"'));
    assert.ok(!htmlForm({ ...of, descripcion: '' }, inicial(of, null), { rev: null }).includes('data-rd-txt="copiar"'));   // nada que copiar
});

test('formulario: el aviso no cae encima de las preguntas y sale junto a la que falta', () => {
    const leer = (f) => readFileSync(new URL('../src/mapa/' + f, import.meta.url), 'utf8').replace(/\r/g, '');
    const css = leer('rapido.css'), ui = leer('revdesc_ui.js');
    assert.match(css, /\.mr-cont:has\(> \.rd-comp\), \.mr-cont:has\(> \.rd-comp\) \+ \.mr-estado \{ flex: none; \}/);   // sin esto la ventana encoge el formulario y el mensaje
    assert.match(css, /\.rd-error \{/);
    assert.match(ui, /if \(a\.error\) return ponerError\(a\.campo, a\.error\)/);
    // Todo campo que puede fallar existe en el formulario: ahí se pone el error
    const of = { mr: 'Z1CC0055', cuadrilla: '1', alerta: 0, npol: 1, descripcion: 'Zona verde' };
    const html = htmlForm(of, inicial(of, null), { rev: null }), base = { mr: of.mr, oficial: of.descripcion };
    const malos = [{}, { mr: '' }, { estado: 'x' }, { dir_ok: 'x' }, { area_ok: 'x' }, { mapa: 'x' }, { claridad: 'x' }, { claridad: 'vaga', estado: 'coincide' }, { estado: 'no_coincide' },
        { estado: 'no_coincide', propuesta: of.descripcion }, { estado: 'campo' }, { estado: 'coincide', obs: 'a'.repeat(5000) }, { estado: 'coincide', propuesta: 'a'.repeat(5000) }];
    malos.forEach((m) => {
        const r = filaRevision({ ...base, ...m });
        assert.ok(r.error, JSON.stringify(m).slice(0, 80));
        assert.ok(html.includes('data-mr="' + (['obs', 'propuesta'].includes(r.campo) ? '' : 'rd-') + r.campo + '"'), r.campo);
    });
});
