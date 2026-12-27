// 📋 Guía dominical conectada con el Mapa rápido (src/revision/guia.js)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GUIA, turnoGuia, diaGuia, nombreFestivo, vistaGuia, enVista, enlaceMapa, zonaPlano } from '../src/revision/guia.js';

const t = readFileSync(new URL('../public/data/rapido/capa_barrido_dom.js', import.meta.url), 'utf8');
const RUTAS = JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1)).items;
const cuantas = (v) => RUTAS.filter((d) => enVista(v, d)).length;
const con = (o) => (k, d) => (k in o ? o[k] : d);

test('cada actividad LV de la guía muestra rutas del plano real, y solo se dice «plano» si las hay', () => {
    for (const c of Object.keys(GUIA)) for (const x of vistaGuia(c).rutas) assert.equal(cuantas(vistaGuia(c, x.id)) > 0, x.plano, c + ' ' + x.id);
    assert.equal(cuantas(vistaGuia('pm', 'lv7')), 80, 'la tarde de la Zona 7 va numerada Z8 en el plano');
    assert.equal(cuantas(vistaGuia('pm', 'lv5')), 3);
    assert.equal(cuantas(vistaGuia('pm')), 83);
    // Intermedio: Zona 7 de la mañana y Zona 4 de la tarde, sin mezclar las jornadas
    assert.equal(cuantas(vistaGuia('intermedio')), 99 + 8);
    assert.equal(zonaPlano({ n: 'Z8R150_DOM' }), '7');
    assert.equal(zonaPlano({}), '');
});

test('enlaces: del turno, de una zona y de vías; lo que no tiene plano o no existe no lleva enlace', () => {
    assert.equal(enlaceMapa('pm'), 'mapa_rapido.html?modo=aseo&guiadom=pm');
    assert.equal(enlaceMapa('pm', 'lv7'), 'mapa_rapido.html?modo=aseo&guiadom=pm&ver=lv7');
    assert.ok(enlaceMapa('pm', 'vias') && enlaceMapa('noche', 'vias5'));
    for (const id of ['ryt7', 'ciclovia', 'recuerda', 'xx']) assert.equal(enlaceMapa('pm', id), '', id);
    assert.equal(enlaceMapa('noche', 'lv4'), '', 'la Zona 4 no tiene plano de noche');
    assert.equal(vistaGuia('constructor'), null);
    assert.equal(vistaGuia('pm', 'vias4'), null);
    assert.deepEqual(vistaGuia('noche', 'vias5').zonas, ['5']);
});

test('festivos: nombre de cada uno y nada en día corriente', () => {
    const n = { '2026-12-25': 'Navidad', '2027-01-01': 'Año Nuevo', '2027-01-11': 'Reyes Magos', '2027-03-26': 'Viernes Santo', '2027-05-10': 'Ascensión del Señor',
        '2027-05-31': 'Corpus Christi', '2027-06-07': 'Sagrado Corazón', '2027-07-05': 'San Pedro y San Pablo', '2027-11-01': 'Todos los Santos', '2026-12-27': 'Domingo', '2026-12-28': '' };
    for (const f in n) assert.equal(nombreFestivo(f), n[f], f);
});

test('de madrugada sigue la guía de la noche en que empezó el turno, y solo la de la noche', () => {
    const noche = con({ 'revision_guia_turno_2026-12-27': 'noche' });
    assert.equal(diaGuia(noche, '2026-12-28', 1), '2026-12-27');
    assert.equal(diaGuia(noche, '2026-12-28', 5), '2026-12-28');
    assert.equal(diaGuia(con({ 'revision_guia_turno_2026-12-27': 'pm' }), '2026-12-28', 1), '2026-12-28');
    assert.equal(diaGuia(con({ 'revision_guia_turno_2026-12-28': 'noche' }), '2026-12-29', 1), '2026-12-29', 'el 28 no fue festivo');
    assert.equal(turnoGuia(con({ revision_guia_turno: 'am1' }), '2026-12-27'), 'am1');
    assert.equal(turnoGuia(con({ revision_guia_turno: 'nada' }), '2026-12-27'), '');
});
