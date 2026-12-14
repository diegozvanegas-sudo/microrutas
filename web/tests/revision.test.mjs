// Pruebas de Revisión y Despacho: novedades en palabras y textos para WhatsApp.
// Uso: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GUIA, contar, avanceGuia, lineasGuia, revisionRepetida } from '../src/revision/guia.js';
import { zonaDeCodigo, enlaceSeguro, turnoPorHora, novedadesDe, sinMarcar, textoReporte, textoActividades, textoDomingo, textoDetalle, textoRevision, textoDespacho, tieneNovedad, filtrarRevisiones, ordenarRevisiones, resumenVolquetas, textoVolquetas } from '../src/revision/comun.js';

const lv = { tipo: 'lv', ruta: 'Z2R208LAS', zona: '2', items: { r_papeleo: 'no' }, novedad: '', enlace: '',
    operarios: [{ nombre: 'Juan', items: { h_rastrillo: 'no', epp_botas: 'si' }, novedad: '', enlace: 'https://x.co/1' }, { nombre: '', items: { epp_guantes: 'no' }, novedad: 'Llegó tarde', enlace: 'javascript:alert(1)' }] };
const ryt = { tipo: 'ryt', ruta: '0718620', zona: '7', control: '434', items: {}, operarios: [], novedad: '', enlace: '' };

test('repetida: la misma ruta el mismo día no se revisa dos veces', () => {
    const hecha = { id: 'a', fecha: '2026-11-01', tipo: 'lv', ruta: 'Z7R414NOC', control: '', items: {} };
    const nueva = (c) => Object.assign({ id: 'b', fecha: '2026-11-01', tipo: 'lv', ruta: 'Z7R414NOC', control: '', items: {} }, c);
    assert.equal(revisionRepetida([hecha], nueva()), hecha);
    assert.equal(revisionRepetida([hecha], nueva({ ruta: ' z7r414noc ' })), hecha, 'sin importar mayúsculas ni espacios');
    assert.equal(revisionRepetida([hecha], nueva({ id: 'a' })), null, 'editarla no es repetirla');
    assert.equal(revisionRepetida([hecha], nueva({ fecha: '2026-11-02' })), null, 'otro día');
    assert.equal(revisionRepetida([hecha], nueva({ ruta: 'Z7R408NOC' })), null, 'otra ruta');
    assert.equal(revisionRepetida([hecha], nueva({ tipo: 'ryt' })), null, 'otro servicio');
    assert.equal(revisionRepetida([], nueva()), null);
    const ryt = { id: 'c', fecha: '2026-11-01', tipo: 'ryt', ruta: '0718620', control: '434', items: {} };
    const otraRyt = (c) => Object.assign({ id: 'd', fecha: '2026-11-01', tipo: 'ryt', ruta: '0718620', control: '434', items: {} }, c);
    assert.equal(revisionRepetida([ryt], otraRyt()), ryt);
    assert.equal(revisionRepetida([ryt], otraRyt({ control: '595' })), null, 'otro vehículo');
    assert.equal(revisionRepetida([ryt], otraRyt({ items: { en_despacho: 'si' } })), null, 'en despacho y en la vía van aparte');
    const plan = { id: 'e', fecha: '2026-11-01', tipo: 'plan', ruta: 'CR 45', control: '', items: {} };
    assert.equal(revisionRepetida([plan], Object.assign({}, plan, { id: 'f' })), null, 'el plan de choque se puede repetir');
});
test('zona: sale del código de la ruta', () => {
    assert.equal(zonaDeCodigo('z7R203DOM'), '7');
    assert.equal(zonaDeCodigo('0718620'), '');
});
test('enlace: solo web', () => {
    assert.equal(enlaceSeguro(' https://a.co/x '), 'https://a.co/x');
    assert.equal(enlaceSeguro('javascript:alert(1)'), '');
    assert.equal(enlaceSeguro('https://a.co/x y'), '');
});
test('turno según la hora', () => {
    assert.deepEqual([3, 5, 8, 10, 16, 17, 21].map(turnoPorHora), ['Noche', 'Mañana', 'Diurno', 'Intermedio', 'Intermedio', 'Noche', 'Noche']);
});
test('novedades: por ruta y por operario, y el rastrillo con bolsa', () => {
    assert.deepEqual(novedadesDe(lv), ['Con papeleo', 'Juan: Rastrillo con bolsa o costal', 'Juan, evidencia: https://x.co/1', 'Operario 2: Sin guantes, Llegó tarde']);
});
test('sin marcar: las nuevas cuentan las 8 preguntas del instrumento; las viejas, ruta y cada operario', () => {
    assert.equal(sinMarcar(ryt), 8, 'revisión vacía: formato del instrumento');
    assert.equal(sinMarcar({ tipo: 'lv', items: {}, operarios: [] }), 8);
    assert.equal(sinMarcar({ tipo: 'ryt', items: { r_ruta: 'si' }, operarios: [{ items: {} }] }), 3 + 5, 'vieja: 4 de la ruta (1 marcado) + 5 del tripulante');
});
test('LV: carnet, EPP y herramientas de los anexos de barrido; los puntos nuevos no cuentan en revisiones viejas', () => {
    const op = { nombre: 'Ana', items: { d_carnet: 'no', epp_gafas: 'no', h_palin: 'no', h_cono: 'na', h_rastrillo: 'no' }, novedad: '', enlace: '' };
    const r = { tipo: 'lv', ruta: 'Z5R501', zona: '5', fecha: '2026-11-22', items: { r_bolsas: 'no' }, novedad: '', enlace: '', operarios: [op] };
    assert.deepEqual(novedadesDe(r), ['Bolsas abiertas o fuera de punto visible', 'Ana: Sin carnet visible, Sin gafas, Sin palín, Rastrillo con bolsa o costal']);
    assert.equal(sinMarcar({ tipo: 'lv', fecha: '2026-11-22', items: { r_ruta: 'si' }, operarios: [{ items: {} }] }), 5 + 1 + 7 + 8);
    assert.equal(sinMarcar({ tipo: 'lv', fecha: '2026-11-10', items: { r_ruta: 'si' }, operarios: [{ items: {} }] }), 4 + 0 + 4 + 6, 'antes del cambio: solo los puntos de entonces');
    assert.equal(sinMarcar({ tipo: 'plan', fecha: '2026-11-22', items: {}, operarios: [{ items: {} }] }), 4 + 4 + 6, 'plan de choque sin cambios');
    const t = textoRevision({ ...r, items: { r_ruta: 'si' }, operarios: [{ items: { d_carnet: 'si', epp_botas: 'si', h_escoba: 'si' } }] }, 11);
    assert.ok(t.includes('Documentos: ok\nEPP: ok\nHerramientas: ok'));
    assert.ok(textoRevision(r, 11).includes('Documentos: no'));
});
test('revisión con las preguntas del instrumento: Sí/No, novedades, mensaje y paso a 🧾 Instrumentos', async () => {
    const { itemsNuevos, esFormatoViejo, checklistDe } = await import('../src/revision/comun.js');
    const { desdeRevisionDom } = await import('../src/instrumento/comun.js');
    assert.deepEqual(itemsNuevos('lv'), { formato: 'instrumento', verificacion: 'Operacion' });
    assert.deepEqual(itemsNuevos('plan'), {});
    const r = { tipo: 'lv', ruta: 'Z1R22DOM', zona: '1', fecha: '2026-11-23', turno: 'Mañana', novedad: '', enlace: 'https://drive.google.com/x', operarios: [],
        items: { formato: 'instrumento', verificacion: 'Operacion', contratista: 'FUDEA', p_lugar: 'si', p_uniforme: 'si', p_herramientas: 'si', p_epp_estado: 'no', p_epp_uso: 'no', s_frecuencia: 'si', s_recorrido: 'si', s_calidad: 'si' } };
    assert.equal(esFormatoViejo(r), false); assert.equal(checklistDe(r).grupos.length, 2);
    assert.deepEqual(novedadesDe(r), ['EPP en mal estado', 'No hace uso de los EPP', 'Evidencia: https://drive.google.com/x']);
    assert.equal(sinMarcar(r), 0);
    assert.ok(textoRevision(r, 9).includes('Personal: no\nServicio: ok'));
    assert.deepEqual(desdeRevisionDom(r), { fecha: '2026-11-23', ruta: 'Z1R22DOM', zona: 'Zona 1', instrumento: 'Limpieza vial', verificacion: 'Operacion', contratista: 'FUDEA',
        fotos: 'https://drive.google.com/x', lugar: 'Si', uniforme: 'Si', herramientas: 'Si', eppEstado: 'No', eppUso: 'No', frecuencia: 'Si', recorrido: 'Si', calidad: 'Si' });
    assert.equal(esFormatoViejo(lv), true, 'la de antes (con operarios) sigue con su checklist');
    assert.deepEqual(novedadesDe(lv)[0], 'Con papeleo');
});
test('reporte: por zona y servicio, con novedades al final', () => {
    const t = textoReporte([ryt, lv, lv], { turno: 'Noche' });
    assert.equal(t.split('\n')[0], '*REPORTE PARCIAL DE ACTIVIDADES - TURNO NOCHE*');
    assert.ok(t.indexOf('*ZONA 2*') < t.indexOf('*ZONA 7*'));
    assert.ok(t.includes('limpieza vial en operación:\n• Z2R208LAS\n\n*ZONA 7*'), 'la ruta repetida sale una vez');
    assert.ok(t.includes('• 0718620 (Control 434)'));
    assert.ok(t.includes('*NOVEDADES* 🚨\n• Z2R208LAS - Con papeleo'));
});
test('reporte: sin novedades y final', () => {
    const t = textoReporte([ryt], { final: true });
    assert.ok(t.startsWith('*REPORTE FINAL DE ACTIVIDADES*'));
    assert.ok(t.endsWith('Sin novedades al momento del recorrido.'));
    assert.equal(textoReporte([]), '');
});
test('mensaje de una revisión: como se manda al grupo', () => {
    const r = { tipo: 'lv', ruta: 'Anillo y coliseos', zona: '4', items: { r_mapa: 'si' }, novedad: 'El operario se encontraba en un restaurante', enlace: '',
        operarios: [{ nombre: '', items: { epp_botas: 'si', h_escoba: 'si' }, novedad: '', enlace: '' }] };
    assert.equal(textoRevision(r, 14), 'Buena tarde\n\nSe realiza verificación de ruta de Limpieza Vial Zona 4\n\nRuta: Anillo y coliseos\n\nEPP: ok\nHerramientas: ok\nMapa: ok\n\nEl operario se encontraba en un restaurante');
    assert.ok(textoRevision({ ...r, novedad: '' }, 20).endsWith('Se observa buena prestación del servicio, sector controlado'));
    assert.ok(textoRevision({ ...r, operarios: [{ items: { h_rastrillo: 'no' } }] }, 9).includes('Herramientas: no'));
});
test('lista: filtra por servicio, zona, estado y texto sin tildes', () => {
    const conEvidencia = { tipo: 'plan', ruta: 'Carrera 45', zona: '1', fecha: '2026-11-01', turno: 'Noche', items: {}, novedad: '', enlace: 'https://x.co/1', operarios: [{ nombre: 'José', items: {}, novedad: '', enlace: '' }] };
    const todas = [lv, ryt, conEvidencia];
    assert.equal(tieneNovedad(lv), true);
    assert.equal(tieneNovedad(conEvidencia), false, 'la evidencia sola no es novedad');
    assert.deepEqual(filtrarRevisiones(todas, { tipo: 'ryt' }), [ryt]);
    assert.deepEqual(filtrarRevisiones(todas, { zona: '2' }), [lv]);
    assert.deepEqual(filtrarRevisiones(todas, { estado: 'novedad' }), [lv]);
    assert.equal(filtrarRevisiones(todas, { estado: 'novedad' }, true).length, 3);
    assert.deepEqual(filtrarRevisiones(todas, { texto: 'jose' }), [conEvidencia]);
    assert.deepEqual(filtrarRevisiones(todas, { texto: 'control' }), []);
    assert.deepEqual(filtrarRevisiones(todas, { texto: '434' }), [ryt]);
});
test('lista: la más reciente primero', () => {
    const r = ordenarRevisiones([{ id: 1, fecha: '2026-10-30' }, { id: 2, fecha: '2026-11-01', creado: 'a' }, { id: 3, fecha: '2026-11-01', creado: 'b' }]);
    assert.deepEqual(r.map(x => x.id), [3, 2, 1]);
});
test('volquetas: cumplimiento y texto', () => {
    const f = (zona, control, inicio, fin) => ({ zona, servicio: 'Voluminosos clandestinos', control, inicio, fin, conductor: 'Mauricio', supervisor: 'Jorge', aliado: 'FUDEA', novedad: '' });
    const t = { programadas: '', filas: [f('1', '61', '16:38', '19:36'), f('2', '604', '14:09', '19:32')] };
    assert.deepEqual(resumenVolquetas(t), { programadas: 2, despachadas: 2, cumplimiento: 100 });
    assert.deepEqual(resumenVolquetas({ programadas: '3', filas: [t.filas[0], f('3', '605', '', '')] }), { programadas: 3, despachadas: 1, cumplimiento: 33.3 });
    assert.deepEqual(resumenVolquetas({ filas: [{ servicio: 'Voluminosos clandestinos' }] }), { programadas: 0, despachadas: 0, cumplimiento: null }, 'la fila vacía no cuenta');
    assert.ok(textoVolquetas(t).startsWith('Rutas programadas: 2\nRutas despachadas: 2\nCumplimiento: 100 %\n\n- Zona 1 · Voluminosos clandestinos · Control 61 · 16:38 a 19:36 · Mauricio · Supervisor Jorge · FUDEA'));
    const rep = textoDespacho({ volquetas: { t2: 'Sin retrasos.' }, tabla_volquetas: { t2: t } });
    assert.ok(rep.includes('1. Despacho de volquetas\nSin retrasos.\n\nRutas programadas: 2'));
    assert.equal(textoVolquetas({ filas: [] }), '');
});
test('reporte por actividades: numerado, con cantidades en letras y lo escrito a mano', () => {
    const rv = (ruta, zona, tipo = 'lv', control = '') => ({ tipo, ruta, zona, control, items: {}, operarios: [], novedad: '', enlace: '' });
    const t = textoActividades([rv('Z7R1', '7'), rv('Z7R2', '7'), rv('Z7R1', '7'), rv('Z4R1', '4'), rv('0718620', '7', 'ryt', '434')], { turno: 'Intermedio', final: true, vias: 'Recorrido por Avenida 80.', rcd: 'Novedades en la 80.' });
    assert.equal(t, 'REPORTE FINAL DE ACTIVIDADES – TURNO INTERMEDIO\n\nDurante el turno intermedio se desarrollaron las siguientes actividades de inspección y verificación:\n\n' +
        '1. Verificación de rutas de barrido – Zona 4: Se realizó la inspección de una (1) ruta de barrido: Z4R1.\n' +
        '2. Verificación de rutas de barrido – Zona 7: Se realizó la inspección de dos (2) rutas de barrido: Z7R1, Z7R2.\n' +
        '3. Verificación de vías principales: Recorrido por Avenida 80.\n4. Reporte de novedades RCD y voluminosos: Novedades en la 80.\n' +
        '5. Verificación de vehículos y rutas recolectoras: Se verificó una (1) ruta recolectora. Zona 7: 0718620 (Control 434).');
    assert.ok(textoActividades([rv('A', '1')], { turno: 'Noche' }).includes('Durante lo que va del turno noche se desarrollaron'));
    assert.ok(textoActividades([rv('A', '1')], {}).includes('Durante lo que va de la jornada'));
    assert.ok(textoActividades([{ ...rv('A', '1'), items: { r_papeleo: 'no' } }], {}).includes('Novedades encontradas: A - Con papeleo.'));
    assert.equal(textoActividades([], {}), '');
});
test('domingos y festivos: por zona, con listas y vías principales', () => {
    const rv = (ruta, zona, tipo = 'lv') => ({ tipo, ruta, zona, items: {}, operarios: [], novedad: '', enlace: '' });
    const t = textoDomingo([rv('Z7R212DOM', '7'), rv('Parque Lleras', '5'), rv('Ciudad del Río', '5'), rv('0703319', '7', 'ryt'), rv('0703419', '7', 'ryt')],
        { fecha: '2026-11-01', turno: 'Tarde', vias: 'Av Oriental, Av la Playa\nEl Palo', otras: 'Zona 5: Se realiza verificación de la Av el Poblado (ciclovía)\nEvento en Plaza Mayor' });
    assert.equal(t, '*REPORTE PARCIAL ACTIVIDADES INTERVENTORÍA 01 DE NOVIEMBRE TURNO TARDE*\n\nDurante la jornada se han realizado las siguientes verificaciones:\n\n' +
        '*Zona 5*\n\nSe realiza verificación de la Av el Poblado (ciclovía)\n\nSe verifican 2 rutas de LV:\n- Parque Lleras\n- Ciudad del Río\n\n' +
        '*Zona 7*\n\nSe verifica 1 ruta de LV:\n- Z7R212DOM\n\nSe verifican 2 rutas de RyT:\n- 0703319\n- 0703419\n\n' +
        'Se realizó recorrido por vías principales tales como:\n- Av Oriental\n- Av la Playa\n- El Palo\n\nEvento en Plaza Mayor\n\nSin novedades al momento del recorrido.');
    assert.ok(textoDomingo([rv('A', '1')], { final: true }).startsWith('*REPORTE FINAL ACTIVIDADES INTERVENTORÍA*\n\nDurante la jornada se realizaron'));
    assert.ok(textoDomingo([{ ...rv('A', '1'), items: { r_papeleo: 'no' } }], {}).includes('Novedades:\n- A: Con papeleo\n\nLas novedades encontradas durante la jornada fueron reportadas'));
    assert.equal(textoDomingo([], {}), '');
});
test('guía dominical: las cantidades del documento', () => {
    const metas = (c) => GUIA[c].items.filter(i => i.tipo).map(i => i.id + ':' + i.meta).join(' ');
    assert.equal(metas('am1'), 'despachados:3 lv2:5 lv4:5 lv6:5 ryt2:1 ryt4:1 ryt6:1');
    assert.equal(metas('am2'), 'lv1:5 lv3:5 lv5:5 ryt1:1 ryt3:1 ryt5:1');
    assert.equal(metas('intermedio'), 'lv7:10 ryt7:2 lv4:3 ryt9:1');
    assert.equal(metas('pm'), 'lv7:10 lv5:3 ryt7:2');
    assert.equal(metas('noche'), 'despachados:3 lv5:3 lv4:2 ryt4:1 lv7:10 ryt7:2');
});
test('guía dominical: cuenta rutas distintas y respeta lo marcado', () => {
    const r = (ruta, zona, tipo = 'lv') => ({ tipo, ruta, zona });
    const rev = [r('Z5R1', '5'), r('z5r1 ', '5'), r('Z5R2', '5'), r('Z5R3', '5'), r('0703', '7', 'ryt'), r('Z7R1', '7')];
    assert.equal(contar(rev, 'lv', '5'), 3, 'la misma ruta dos veces cuenta una');
    const a = avanceGuia('pm', rev, { ciclovia: 1 });
    const de = (id) => a.items.find(i => i.id === id);
    assert.equal(de('lv5').hecho, true);
    assert.equal(de('lv7').lleva, 1);
    assert.equal(de('lv7').hecho, false);
    assert.equal(de('ryt7').lleva, 1);
    assert.equal(de('ciclovia').hecho, true);
    assert.equal(de('eventos').hecho, false);
    assert.equal(a.hechos, 2);
    assert.equal(a.total, GUIA.pm.items.length);
});
test('guía: la imagen oficial, y lo del lunes festivo solo cuando aplica', () => {
    const ids = (c, l) => avanceGuia(c, [], {}, l).items.map(i => i.id);
    assert.ok(ids('am2').includes('pn_flores'));
    assert.ok(ids('pm').includes('pn_provenza'));
    assert.ok(!ids('noche', false).includes('pp_provenza'));
    assert.ok(ids('noche', true).includes('pp_provenza'));
    assert.ok(GUIA.am1.items.find(i => i.id === 'ryt2').texto.includes('con GPS'));
});
test('reporte con detalle: como el de la noche', () => {
    const rv = (ruta, zona, tipo = 'lv', control = '') => ({ tipo, ruta, zona, control, items: {}, operarios: [], novedad: '', enlace: '' });
    const t = textoDetalle([rv('Z5R03DOM NOC Provenza', '5'), rv('Z7R411DOM Bolívar 1', '7'), rv('Z4R183LaD', '4', 'ryt', '629'), rv('0703', '7', 'ryt', '565')],
        { turno: 'Noche', final: true, despacho: 'Control 669 Z1\nAlcoholemia negativas', otras: 'Recorrido de la primera Dama', vias: 'San Juan, la Playa' });
    assert.equal(t, '*REPORTE FINAL DE ACTIVIDADES*\nNOCHE _ Despacho, Zonas 4, 5 y 7\n\nDurante la jornada se realizaron las siguientes actividades:\n\n' +
        '*Despacho:*\n* Control 669 Z1\n* Alcoholemia negativas\n\n*Zona 4 RyT*\n* Control 629 Z4R183LaD\n\n*Zona 5*\n* Z5R03DOM NOC Provenza\n\n' +
        '*Zona 7*\n*LV*\n* Z7R411DOM Bolívar 1\n\n*RyT*\n* Control 565 0703\n\n*Adicional*\n* Recorrido de la primera Dama\n\n*Vías principales*:\nSan Juan, la Playa\n\n' +
        'Todas las novedades fueron reportadas para su corrección oportuna.');
    assert.ok(textoDetalle([rv('A', '1')], {}).endsWith('Sin novedades al momento del recorrido.'));
    assert.equal(textoDetalle([], {}), '');
});
test('noche: lo de despacho cuenta y sale aparte', () => {
    const rv = (ruta, zona, tipo = 'lv', control = '', base) => ({ tipo, ruta, zona, control, items: base ? { en_despacho: 'si' } : {}, operarios: [], novedad: '', enlace: '' });
    const lista = [rv('R0119220', '1', 'ryt', '669', true), rv('R0118919', '1', 'ryt', '673', true), rv('0703', '7', 'ryt', '565'), rv('Z7R411', '7')];
    assert.equal(contar(lista, 'despacho', ''), 2);
    assert.equal(contar(lista, 'ryt', '1'), 0, 'lo de despacho no cuenta como recolector en la vía');
    assert.equal(contar(lista, 'ryt', '7'), 1);
    assert.ok(avanceGuia('noche', lista, {}).items.find(i => i.id === 'despachados').lleva === 2);
    const t = textoDetalle(lista, { turno: 'Noche', final: true, alcoholemia: 'Se realiza acompañamiento en pruebas de alcoholemia - negativas' });
    assert.ok(t.includes('NOCHE _ Despacho, Zona 7\n'));
    assert.ok(t.includes('*Despacho:*\n* Control 669 Z1 R0119220\n* Control 673 Z1 R0118919\n* Se realiza acompañamiento en pruebas de alcoholemia - negativas\n\n*Zona 7*\n*LV*\n* Z7R411\n\n*RyT*\n* Control 565 0703'));
});
test('guía: lo marcado se vuelve renglones del reporte', () => {
    const r = lineasGuia('noche', { alcoholemia: 1, alco_neg: 1, despacho: 1, vias5: 1, eventos: 1, instrumentos: 1, recuerda: 1, pp_provenza: 1 }, false);
    assert.deepEqual(r.despacho, ['Se realiza acompañamiento en pruebas de alcoholemia en FUNTRAEV y FUDEA - negativas', 'Se valida el despacho total del turno']);
    assert.deepEqual(r.otras, ['Zona 5: Se verifica la prestación del servicio y las vías principales de la zona', 'Se atienden los eventos especiales']);
    assert.ok(lineasGuia('noche', { pp_provenza: 1 }, true).otras[0].includes('Provenza'));
    assert.deepEqual(lineasGuia('noche', {}, true), { despacho: [], otras: [] });
    assert.deepEqual(lineasGuia('nada', { vias: 1 }), { despacho: [], otras: [] });
});
test('reportes: lo marcado sale en cada formato', () => {
    const rv = (ruta, zona) => ({ tipo: 'lv', ruta, zona, control: '', items: {}, operarios: [], novedad: '', enlace: '' });
    const op = { turno: 'Noche', otras: 'Zona 5: Se verifica la prestación\nSe atienden los eventos especiales', conAdicional: false };
    const det = textoDetalle([rv('Z5R03', '5')], { ...op, despacho: 'Se valida el despacho total del turno' });
    assert.ok(det.includes('*Despacho:*\n* Se valida el despacho total del turno'));
    assert.ok(det.includes('*Zona 5*\n* Se verifica la prestación\n* Z5R03'));
    assert.ok(det.includes('*Adicional*\n* Se atienden los eventos especiales'));
    assert.ok(det.endsWith('Sin novedades al momento del recorrido.'), 'marcar una tarea no es una novedad');
    const dom = textoDomingo([rv('Z5R03', '5')], op);
    assert.ok(dom.includes('*Zona 5*\n\nSe verifica la prestación') && dom.includes('Se atienden los eventos especiales'));
    const act = textoActividades([rv('Z5R03', '5')], op);
    assert.ok(act.includes('\n2. Zona 5: Se verifica la prestación\n3. Otras actividades: Se atienden los eventos especiales'));
    assert.ok(textoReporte([], op).includes('✅ Se atienden los eventos especiales'), 'solo con lo marcado también sale');
    assert.ok(textoDetalle([], { otras: 'Zona 4: Recorrido' }).includes('*Zona 4*\n* Recorrido'));
});
test('despacho: numera solo lo escrito', () => {
    const t = textoDespacho({ asignacion: { t1: ' ', t2: '' }, volquetas: { t2: 'Retraso de 1 hora.' } }, '15 de octubre de 2026');
    assert.ok(t.includes('Fecha: 15 de octubre de 2026'));
    assert.ok(t.includes('1. Despacho de volquetas\nRetraso de 1 hora.'));
    assert.ok(!t.includes('. Seguimiento a la asignación vehicular'));
    assert.equal(textoDespacho({}), '');
});
test('despacho: con los dos turnos escritos, cada uno con su nombre', () => {
    const t = textoDespacho({ motocarros: { t1: 'Sin novedad.', t2: 'Motocarro en taller.' } });
    assert.ok(t.includes('1. Despacho de motocarros\nTurno 1:\nSin novedad.\n\nTurno 2:\nMotocarro en taller.'));
});
test('despacho: el reporte AM como se envía (título con la jornada, otras actividades primero)', () => {
    const datos = {
        otras: { t1: 'Se apoya en la respuesta al derecho de petición allegado a Emvarías, por novedad en el sector que realiza la ruta 0310301 de la Zona 3.' },
        asignacion: { t1: 'El proceso de asignación vehicular se desarrolló con normalidad.' },
        motocarros: { t1: 'No se prestó el servicio de plan de choque para la zona 5 por motocarro asignada en taller.' },
    };
    const t = textoDespacho(datos, '20 de noviembre de 2026', 'AM');
    assert.ok(t.startsWith('*REPORTE DE ACTIVIDADES DE DESPACHO AM*\nFecha: 20 de noviembre de 2026\n\nA continuación, se presenta el consolidado de las actividades desarrolladas y las novedades operativas identificadas durante la jornada, en relación con los procesos de asignación vehicular, seguimiento a retrasos de ruta, despacho de volquetas y motocarros, verificación del personal Stand By, y otras actividades.\n\n1. Otras actividades\nSe apoya'));
    assert.ok(t.includes('\n\n2. Seguimiento a la asignación vehicular\nEl proceso'));
    assert.ok(t.includes('\n\n3. Despacho de motocarros\nNo se prestó'));
    // La jornada elegida en el reporte manda sobre la de la hora
    assert.ok(textoDespacho({ ...datos, jornada: 'PM' }, '', 'AM').startsWith('*REPORTE DE ACTIVIDADES DE DESPACHO PM*'));
    assert.ok(textoDespacho(datos).startsWith('*REPORTE DE ACTIVIDADES DE DESPACHO*\n\nA continuación'));
});

// ---------- Domingo mañana por zonas con despacho (AM-1 Occidente), como el reporte de la interventoría ----------
import { textoZonasDespacho } from '../src/revision/comun.js';
import { mensajeAlcoholemia } from '../src/revision/guia.js';
const rz = (ruta, zona, tipo, control, despacho) => ({ tipo: tipo || 'lv', ruta, zona, control: control || '', items: despacho ? { en_despacho: 'si' } : {}, operarios: [], novedad: '', enlace: '' });
const OCC = [rz('419120', '4', 'ryt', '664', true), rz('919220', '9', 'ryt', 'C584', true), rz('911404', '9', 'ryt', '684', true),
    rz('Z2R03DOM', '2'), rz('Z2R01DOM', '2'), rz('Z2R17DOM', '2'), rz('Z2R08DOM', '2'), rz('Z2R05DOM', '2'), rz('219020', '2', 'ryt'),
    rz('Z4R10DOM', '4'), rz('Z4R19DOM', '4'), rz('Z4R29DOM', '4'), rz('419120', '4', 'ryt')];
const VIAS_OCC = 'Zona 2: Carrera 65, Autopista Norte, Av Regional, La Iguana\nZona 4: Av San Juan, Carrera 70, Av Colombia, Av 80, Calle 48';
const PARCIAL_OCC = `*REPORTE PARCIAL DE ACTIVIDADES OCCIDENTE*

*29/11/2026*
Durante la jornada se han realizado las siguientes verificaciones:

*Despacho*

Se verifican las siguientes tripulaciones en despacho

- Ruta 419120 - C664
- Ruta 919220 - C584
- Ruta 911404 - C684

Además, se verifica la realización de las pruebas de alcoholemia, donde no se encontraron novedades.

*Zona 2*

Se realiza la verificación de las siguientes rutas de limpieza vial:

- Z2R03DOM
- Z2R01DOM
- Z2R17DOM
- Z2R08DOM
- Z2R05DOM

Se realiza verificación de la ruta 219020 de recolección y transporte.

Se realiza recorrido por vías principales del sector, tales como, Carrera 65, Autopista Norte, Av Regional, La Iguana.

*Zona 4*

Se realiza la verificación de las siguientes rutas de limpieza vial:

- Z4R10DOM
- Z4R19DOM
- Z4R29DOM

Se realiza verificación de la ruta 419120 de recolección y transporte.

Se realiza recorrido por vías principales del sector, tales como, Av San Juan, Carrera 70, Av Colombia, Av 80, Calle 48.

Las novedades evidenciadas se han enviado durante la jornada a los grupos correspondientes para la debida corrección por parte del contratista.`;

test('zonas con despacho: sale igual al reporte parcial de occidente del 29/11/2026', () => {
    assert.equal(textoZonasDespacho(OCC, { fecha: '2026-11-29', region: 'Occidente', alcoholemiaRes: 'neg', vias: VIAS_OCC }), PARCIAL_OCC);
});
test('zonas con despacho: el final dice «se realizaron» y suma la zona 6', () => {
    const todas = OCC.concat([rz('Z4R17DOM', '4'), rz('Z4R24DOM', '4'), rz('Z6R15DOM', '6'), rz('Z6R10DOM', '6'), rz('615920', '6', 'ryt')]);
    const t = textoZonasDespacho(todas, { final: true, fecha: '2026-11-29', region: 'Occidente', alcoholemiaRes: 'neg', vias: VIAS_OCC + '\nZona 6: Carrera 70, Av 80, Carrera 76, Calle 30' });
    assert.ok(t.startsWith('*REPORTE FINAL DE ACTIVIDADES OCCIDENTE*'));
    assert.match(t, /Durante la jornada se realizaron las siguientes verificaciones:/);
    assert.match(t, /- Z4R29DOM\n- Z4R17DOM\n- Z4R24DOM/);
    assert.match(t, /\*Zona 6\*\n\nSe realiza la verificación de las siguientes rutas de limpieza vial:\n\n- Z6R15DOM\n- Z6R10DOM\n\nSe realiza verificación de la ruta 615920 de recolección y transporte\.\n\nSe realiza recorrido por vías principales del sector, tales como, Carrera 70, Av 80, Carrera 76, Calle 30\./);
    assert.equal((t.match(/Ruta 419120 - C664/g) || []).length, 1, 'la RyT en despacho no se repite en la zona como tripulación');
});
test('zonas con despacho: casos sueltos', () => {
    const una = textoZonasDespacho([rz('Z2R03DOM', '2'), rz('219020', '2', 'ryt'), rz('219030', '2', 'ryt')], { alcoholemiaRes: 'si' });
    assert.match(una, /siguiente ruta de limpieza vial:\n\n- Z2R03DOM/);
    assert.match(una, /de las rutas 219020 y 219030 de recolección y transporte\./);
    assert.match(una, /\*Despacho\*\n\nAdemás, se verifica la realización de las pruebas de alcoholemia\./, 'sin «todas negativas» no dice que no hubo novedades');
    assert.ok(!/OCCIDENTE|\*\d\d\//.test(una), 'sin región ni fecha no inventa título');
    assert.equal(textoZonasDespacho([], {}), '');
    const otras = textoZonasDespacho([], { despacho: 'Ruta 111 - C1', vias: 'Calle 10', otras: 'Zona 2: Se verifica el Punto Naranja\nCiclovía' });
    assert.match(otras, /- Ruta 111 - C1/);
    assert.match(otras, /\*Zona 2\*\n\nSe verifica el Punto Naranja\./);
    assert.match(otras, /Se realiza recorrido por vías principales, tales como, Calle 10\./);
    assert.match(otras, /\*Otras actividades\*\n\n- Ciclovía/);
});
test('guía AM-1: alcoholemia y tripulaciones en despacho; mensaje de inicio', () => {
    const ids = GUIA.am1.items.map((i) => i.id);
    assert.ok(ids.includes('alcoholemia') && ids.includes('alco_neg') && ids.includes('despachados'));
    assert.equal(GUIA.am1.region, 'Occidente');
    assert.equal(mensajeAlcoholemia('Mañana', true), 'Buenos días, la Interventoría del Área de Servicios de Aseo realizó verificación de pruebas de alcoholemia en despacho, ambas fundaciones las realizaron y no se encontraron novedades.');
    assert.match(mensajeAlcoholemia('Noche', false), /^Buenas noches, .*se encontraron novedades/);
    const a = avanceGuia('am1', [rz('419120', '4', 'ryt', '664', true)], {}, false);
    assert.equal(a.items.find((i) => i.id === 'despachados').lleva, 1);
});

import { nombreRevision, etiquetaRuta } from '../src/revision/comun.js';
import { mensaje } from '../src/revision/mensajes.js';
test('RyT sin ruta: basta el control; cuenta en la guía y sale bien en reportes', () => {
    const sin = { tipo: 'ryt', ruta: '', zona: '2', control: '584', fecha: '2026-12-13', items: { formato: 'instrumento' }, operarios: [], novedad: '', enlace: '' };
    assert.equal(etiquetaRuta(sin), 'Control 584');
    assert.equal(nombreRevision(sin), 'Control 584');
    assert.equal(nombreRevision(ryt), '0718620 (Control 434)', 'con ruta, igual que antes');
    assert.equal(avanceGuia('am1', [sin], {}, false).items.find((i) => i.id === 'ryt2').lleva, 1);
    const otra = Object.assign({}, sin, { id: 'b' }), hecha = Object.assign({}, sin, { id: 'a' });
    assert.equal(revisionRepetida([hecha], otra), hecha, 'el mismo control sin ruta el mismo día es repetida');
    assert.equal(revisionRepetida([hecha], Object.assign({}, otra, { control: '570' })), null);
    assert.doesNotMatch(mensaje(sin, 'ryt', { placa: 'wmq328' }), /Ruta:/);
    const t = textoZonasDespacho([sin, rz('', '', 'ryt', 'WMQ314 c570', true)], { fecha: '2026-12-13', region: 'Occidente' });
    assert.match(t, /Control WMQ314 C570/);
    assert.match(t, /Control 584/);
    assert.doesNotMatch(t, /Ruta {2}|Ruta - /);
});
