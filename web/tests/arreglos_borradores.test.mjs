// Tramos sin subir, «Nueva PQR», filas y borradores de otra fecha, y llegada antes del turno. Uso: npm test
// Las páginas no se pueden importar en node: se sacan sus funciones del archivo y se ejecutan con dobles.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { hayContenido } from '../src/radicar/datos.js';
import { leerReporte, conservarFilas, sinTerminarDeOtraFecha, cargarBorrador, preguntarBorradores, aplicarRevision, fechaCorta } from '../src/instrumento/lote.js';
import { vacio, vacioDom, desdeRevisionDom } from '../src/instrumento/comun.js';
import { distribuir } from '../src/horas/distribucion.js';

const fuente = (p) => readFileSync(new URL('../src/' + p, import.meta.url), 'utf8').replace(/\r/g, '');
function funciones(p, nombres) {
    const s = fuente(p);
    return nombres.map((n) => {
        const m = new RegExp('^(async )?function ' + n + '\\(', 'm').exec(s);
        assert.ok(m, 'no está la función ' + n + ' en ' + p);
        const r = s.slice(m.index);
        return r.slice(0, r.indexOf('\n}') + 2);
    }).join('\n');
}
const armar = (dobles, codigo) => new Function(...Object.keys(dobles), codigo)(...Object.values(dobles));

// ---------- Tramos ----------
function tramos() {
    const subidos = [], esperas = [];
    const supabase = { from: () => ({ upsert: (f) => new Promise((ok) => { subidos.push(f.nota); esperas.push(() => ok({})); }) }) };
    const api = armar({ supabase }, `
        var subiendo = false, configurado = true, usuarioId = 'u', sinTabla = false, base = {}, locales = {}, LOCALES = 'l', BASE = 'b';
        function aFilaTramo(t) { return Object.assign({}, t); } function normalTramo(t) { return t; }
        function guardarLS() {} function pintar() {} function toast() {}
        ${funciones('tramos/main.js', ['subir', 'guardarTramo'])}
        return { subir: subir, guardar: guardarTramo, pendientes: function () { return Object.keys(locales); } };`);
    return { api, subidos, esperas };
}
const vuelta = () => new Promise((ok) => setImmediate(ok));

test('tramos: subir sin nada pendiente no deja la subida bloqueada', async () => {
    const { api, subidos, esperas } = tramos();
    await api.subir();
    const p = api.guardar({ id: 't1', nota: 'uno' }, 'ok');
    await vuelta();
    assert.deepEqual(subidos, ['uno']);
    esperas.shift()();
    await p;
    assert.deepEqual(api.pendientes(), []);
});
test('tramos: lo editado mientras se sube también sube', async () => {
    const { api, subidos, esperas } = tramos();
    await api.subir();
    const a = api.guardar({ id: 't1', nota: 'uno' }, 'ok');
    await vuelta();
    await new Promise((ok) => setTimeout(ok, 5));   // otra hora: es otra versión
    const b = api.guardar({ id: 't1', nota: 'dos' }, 'ok');
    esperas.shift()();
    await vuelta();
    esperas.shift()();
    await Promise.all([a, b]);
    assert.deepEqual(subidos, ['uno', 'dos']);
    assert.deepEqual(api.pendientes(), []);
});

// ---------- Radicar ----------
test('radicar: «Nueva PQR» con el formulario vacío pregunta si hay un borrador guardado', async () => {
    const borrados = [];
    let preguntas = 0, respuesta = false;
    const nueva = armar({ hayContenido, confirmar: async () => { preguntas++; return respuesta; }, localStorage: { removeItem: (k) => borrados.push(k) } }, `
        var BORRADOR = 'radicar_borrador', tBorrador = null;
        function datos() { return { mismaNotificacion: true, contenido: '' }; } function leer() { return { contenido: 'sin terminar' }; } function verForm() {}
        ${funciones('radicar/main.js', ['nuevaPqr'])}
        return nuevaPqr;`);
    await nueva();
    assert.equal(preguntas, 1);
    assert.deepEqual(borrados, []);
    respuesta = true;
    await nueva();
    assert.deepEqual(borrados, ['radicar_borrador']);
});

// ---------- Instrumentos ----------
const vieja = { id: 'Z1R19DOM', ruta: 'Z1R19DOM', fecha: '2026-12-20', enlace: 'https://d/x', cambios: { verificacion: 'No' } };
function lote(filas, respuesta) {
    const estado = { filas: filas, carpeta: 'https://d/carpeta' }, preguntas = [];
    const armarFilas = armar({ leerReporte, conservarFilas, sinTerminarDeOtraFecha, fechaCorta, estado,
        confirmar: async (t) => { preguntas.push(t); return respuesta; } }, `
        var ctx = { base: function () { return { fecha: '2026-12-27' }; }, revisiones: function () { return []; } };
        var PERSONAL = [], SERVICIO = [];
        function $() { return { value: '- Z1R19DOM' }; } function toast() {} function guardar() {} function asignar() {} function pintar() {}
        ${funciones('instrumento/lote_ui.js', ['armar'])}
        return armar;`);
    return { armar: armarFilas, estado, preguntas };
}
test('instrumentos: las filas de otra fecha no pasan lo abierto, los enlaces ni los «No»', async () => {
    const l = lote([{ ...vieja, abierto: true }], true);
    await l.armar();
    assert.deepEqual(l.preguntas, []);
    assert.equal(l.estado.filas[0].fecha, '2026-12-27');
    assert.equal(l.estado.filas[0].abierto, undefined);
    assert.equal(l.estado.filas[0].enlace, undefined);
    assert.equal(l.estado.filas[0].cambios, undefined);
    assert.equal(l.estado.carpeta, '');
});
test('instrumentos: con filas de otra fecha sin abrir se pregunta, y si se cancela no se toca nada', async () => {
    const l = lote([vieja], false);
    await l.armar();
    assert.equal(l.preguntas.length, 1);
    assert.deepEqual(l.estado.filas, [vieja]);
    assert.equal(l.estado.carpeta, 'https://d/carpeta');
});
test('instrumentos: el mismo día todo se conserva y no se pregunta', async () => {
    const hoy = { ...vieja, fecha: '2026-12-27' };
    const l = lote([hoy], false);
    await l.armar();
    assert.deepEqual(l.preguntas, []);
    assert.equal(l.estado.filas[0], hoy);
    assert.equal(l.estado.carpeta, 'https://d/carpeta');
});
// El domingo 27 se abre el formulario con lo que quedó del domingo 20
const PREF = { inspectorDom: 'Ana', inspector: 'Ana' };
const delDomingo = () => ({ ...vacioDom('2026-12-20', PREF), zona: 'Zona 3', contratista: 'FUDEA', ruta: 'Z3R17DOM', fotos: 'https://d/fotos-20', calidad: 'No' });
const delChoque = () => ({ ...vacio('2026-12-20', PREF), zona: 'Zona 3', evento: 'Aguacatala', bolsas: '37', novedades: ['Bajo rendimiento'], fotos: 'https://d/choque-20' });
const cargar = (choque, dom) => [cargarBorrador(choque, vacio('2026-12-27', PREF)), cargarBorrador(dom, vacioDom('2026-12-27', PREF))];
function pregunta(respuesta) { const veces = []; return { veces, confirmar: async (...x) => { veces.push(x); return respuesta; } }; }

test('instrumentos, domingo siguiente: seguir el de esa fecha restaura todo, con su fecha', async () => {
    const c = cargar(delChoque(), delDomingo()), p = pregunta(false);
    assert.equal(await preguntarBorradores(c, p.confirmar), false);
    assert.equal(p.veces.length, 1);   // una sola pregunta para los dos
    assert.match(p.veces[0][0], /del 20\/12/);
    assert.deepEqual(c[0].datos, delChoque());
    assert.deepEqual(c[1].datos, delDomingo());
});
test('instrumentos, domingo siguiente: cerrar sin elegir no pierde nada', async () => {
    const c = cargar(delChoque(), delDomingo());
    assert.equal(await preguntarBorradores(c, pregunta(null).confirmar), false);
    assert.deepEqual(c[0].datos, delChoque());
    assert.deepEqual(c[1].datos, delDomingo());
});
test('instrumentos, domingo siguiente: empezar uno de hoy limpia lo del día y conserva las preferencias', async () => {
    const c = cargar(delChoque(), delDomingo());
    assert.equal(await preguntarBorradores(c, pregunta(true).confirmar), true);
    const [choque, dom] = c.map((x) => x.datos);
    assert.deepEqual([dom.fecha, dom.fotos, dom.ruta, dom.calidad], ['2026-12-27', '', '', 'Si']);
    assert.deepEqual([dom.inspector, dom.zona, dom.contratista], ['Ana', 'Zona 3', 'FUDEA']);
    assert.deepEqual([choque.fecha, choque.fotos, choque.evento, choque.bolsas, choque.novedades], ['2026-12-27', '', '', '', []]);
    assert.deepEqual([choque.inspector, choque.zona], ['Ana', 'Zona 3']);
});
test('instrumentos: sin nada propio del día, o del mismo día, no se pregunta', async () => {
    const p = pregunta(true);
    const c = cargar({ ...vacio('2026-12-20', PREF), zona: 'Zona 3' }, { ...delDomingo(), fecha: '2026-12-27' });
    assert.equal(await preguntarBorradores(c, p.confirmar), false);
    assert.equal(p.veces.length, 0);
    assert.equal(c[0].datos.fecha, '2026-12-27');
    assert.equal(c[0].datos.zona, 'Zona 3');
    assert.equal(c[1].datos.fotos, 'https://d/fotos-20');
});
test('instrumentos: una revisión de otra fecha no hereda el enlace de fotos; de la misma, sí', () => {
    const revision = { fecha: '2026-12-27', tipo: 'lv', zona: '3', ruta: 'Z3R01DOM', items: {}, operarios: [] };
    const x = delDomingo();
    aplicarRevision(x, desdeRevisionDom(revision));
    assert.deepEqual([x.fecha, x.ruta, x.fotos], ['2026-12-27', 'Z3R01DOM', '']);
    const y = delDomingo();
    aplicarRevision(y, desdeRevisionDom({ ...revision, fecha: '2026-12-20' }));
    assert.equal(y.fotos, 'https://d/fotos-20');
});

// ---------- Horas extras ----------
test('horas: llegar antes de que empiece el turno no es extra; los turnos de noche siguen igual', () => {
    const h = (x) => { const [a, b] = x.split(':'); return +a * 60 + +b; };
    assert.equal(distribuir('2026-12-22', h('06:00'), h('14:00'), h('05:50')).total, 0);
    assert.equal(distribuir('2026-12-22', h('22:00'), h('06:00'), h('21:50')).total, 0);
    assert.equal(distribuir('2026-12-22', h('22:00'), h('06:00'), h('07:00')).total, 60);
    assert.equal(distribuir('2026-12-22', h('15:00'), h('23:00'), h('00:30')).total, 90);
    assert.equal(distribuir('2026-12-22', h('06:00'), h('14:00'), h('22:00')).total, 480);
});

test('horas: la columna de extras y el reparto dicen lo mismo, también al cruzar la medianoche', async () => {
    const { extra } = await import('../src/horas/cruce.js'), { distribuir } = await import('../src/horas/distribucion.js');
    const h = (x) => { const [a, b] = x.split(':'); return +a * 60 + +b; };
    [['06:00', '14:00', '05:50', 0], ['06:00', '14:00', '13:30', 0], ['06:00', '14:00', '16:30', 150], ['21:00', '05:00', '06:55', 115], ['14:00', '22:00', '00:30', 150], ['14:00', '22:00', '21:00', 0]].forEach(([hi, hf, ll, min]) => {
        assert.equal(extra(h(hi), h(hf), h(ll)), min, hi + ' a ' + hf + ', llega ' + ll);
        assert.equal(distribuir('2026-12-22', h(hi), h(hf), h(ll)).total, min, 'reparto ' + ll);
    });
});

test('instrumentos: una revisión de otra fecha no hereda bolsas ni novedades en plan de choque; la de la misma fecha sí', () => {
    const lleno = () => ({ fecha: '2026-12-20', inspector: 'Ana', bolsas: '40', novedades: ['Bajo rendimiento'], otra: 'lluvia', fotos: 'https://x' });
    const a = lleno();
    assert.equal(aplicarRevision(a, { fecha: '2026-12-21', novedades: [], otra: '' }), '2026-12-20');
    assert.deepEqual(a, { fecha: '2026-12-21', inspector: 'Ana', bolsas: '', novedades: [], otra: '', fotos: '' });
    const b = lleno();
    assert.equal(aplicarRevision(b, { fecha: '2026-12-20', novedades: [], otra: '' }), '');
    assert.deepEqual(b, lleno());
});
