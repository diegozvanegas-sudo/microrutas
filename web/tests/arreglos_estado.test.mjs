// Fallas de estado en PQR, análisis, horas, requerimientos, cruce, preguntar y usuarios. Uso: npm test
// Las páginas no se pueden importar en node (traen CSS y arrancan solas): se sacan sus funciones del archivo y se
// ejecutan con dobles de lo que usan.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { queBorrador, crearBorradores, cambio, hayAlgo } from '../src/pqr/borrador.js';
import { filasDeLote } from '../src/pqr/lote.js';
import { unoPorUno } from '../src/requerimiento/listos.js';
import { hayContenido } from '../src/requerimiento/plantillas.js';
import { crearListado } from '../src/requerimiento/listado.js';
import { crearGuardado } from '../src/cruce/guardado.js';

const fuente = (p) => readFileSync(new URL('../src/' + p, import.meta.url), 'utf8').replace(/\r/g, '');
// Funciones de primer nivel: desde «function nombre(» hasta la primera «}» en la columna 0
function funciones(p, nombres) {
    const s = fuente(p);
    return nombres.map((n) => {
        const m = new RegExp('^(async )?function ' + n + '\\(', 'm').exec(s);
        assert.ok(m, 'no está la función ' + n + ' en ' + p);
        const r = s.slice(m.index), uno = r.slice(0, r.indexOf('\n'));
        return uno.trimEnd().endsWith('}') ? uno : r.slice(0, r.indexOf('\n}') + 2);
    }).join('\n');
}
const armar = (dobles, codigo) => new Function(...Object.keys(dobles), codigo)(...Object.values(dobles));
function elementos() {
    const m = {};
    return (id) => m[id] || (m[id] = { value: '', textContent: '', innerHTML: '', hidden: false, disabled: false, checked: false, open: false,
        dataset: {}, setAttribute() {}, showModal() { this.open = true; }, close() { this.open = false; } });
}
function almacen() { const d = {}; return { getItem: (k) => (k in d ? d[k] : null), setItem: (k, v) => { d[k] = String(v); }, removeItem: (k) => { delete d[k]; } }; }
const espera = () => new Promise((ok) => setTimeout(ok, 0));
function pendiente() { let resolver; const promesa = new Promise((ok) => { resolver = ok; }); return { promesa, resolver }; }

// ---------- PQR: lo guardado sin señal ----------
const fila = (mas) => ({ radicado: '10', queja: 'Zona verde', respuesta: 'Lista', estado: 'respondido', actualizado: 'a', visita: { fechaCierre: '2026-12-20' }, ...mas });
const enCola = () => ({ fila: fila(), forma: fila({ actualizado: 'b' }), nuevo: true, desde: '', subir: true });
const vacio = { radicado: '', queja: '', visita: {} };

test('PQR en cola: abrirlo y volver sin cambiar no lo reescribe', () => {
    const c = enCola();
    assert.equal(queBorrador({ ya: c, enCola: c, alAbrir: vacio, ahora: fila({ actualizado: 'c' }) }), 'nada');
});
test('PQR en cola: deshacer lo escrito le devuelve la marca de subir, con lo que se guardó', () => {
    const c = enCola();
    const editado = queBorrador({ ya: c, enCola: c, alAbrir: vacio, ahora: fila({ queja: 'Otra' }), nuevo: true, estado: 'respondido' });
    assert.equal(editado.mas.subir, undefined);
    const q = queBorrador({ ya: { fila: editado.fila }, enCola: c, alAbrir: vacio, ahora: fila({ actualizado: 'd' }), nuevo: true });
    assert.equal(q.mas.subir, true);
    assert.equal(q.fila.visita.fechaCierre, '2026-12-20');
});
test('PQR en cola: nunca se quita solo, aunque quede igual a lo que hay en la base', () => {
    const c = enCola(), base = fila({ respuesta: '' });
    assert.notEqual(queBorrador({ ya: c, enCola: c, alAbrir: base, ahora: base }), 'quitar');
});
test('PQR sin cola: igual al abrir se quita; cambiado queda de borrador', () => {
    assert.equal(queBorrador({ alAbrir: fila(), ahora: fila() }), 'quitar');
    assert.equal(queBorrador({ alAbrir: vacio, ahora: fila() }).fila.radicado, '10');
});
test('PQR: al abrir el de la cola y volver, conserva la fecha de atención y sigue para subir', () => {
    const $ = elementos(), borradores = crearBorradores(almacen());
    $('resultados').querySelector = () => ({ dataset: { r: 'ejecutado' } });
    borradores.poner('u1', fila(), null, { nuevo: true, subir: true });
    const api = armar({ $, borradores, queBorrador, cambioFila: cambio, hayAlgo }, `
        var actual = null, alAbrir = null, esperaBorrador = null, idNuevo = '', estadoCola = '', enCola = null, cierreBorrador = '', elegidas = {};
        var ES_PODA = /^arbol$/, CAMPOS = { 'f-id': 'radicado' };
        function nuevoTurno() {} function esAjeno() { return false; } function toast() {}
        function ponerFormulario(p) { $('f-id').value = p.radicado || ''; $('texto').value = p.queja || ''; $('respuesta').value = p.respuesta || ''; }
        ${funciones('pqr/main.js', ['resultado', 'datos', 'fila', 'claveBorrador', 'guardarBorrador', 'abrir'])}
        return { abrir: abrir, guardarBorrador: guardarBorrador, fila: fila };`);
    api.abrir(null, borradores.de('u1'));
    assert.equal(api.fila().visita.fechaCierre, '2026-12-20');
    api.guardarBorrador();
    assert.equal(borradores.de('u1').subir, true);
    assert.equal(borradores.de('u1').fila.visita.fechaCierre, '2026-12-20');
});

test('PQR: la foto que se estaba leyendo no escribe en otro PQR ni deja el botón bloqueado', async () => {
    const $ = elementos(), lectura = pendiente(), leidos = [];
    const window = { Tesseract: { createWorker: async () => ({ recognize: () => lectura.promesa, terminate() {} }) } };
    const api = armar({ $, window, leidos }, `
        var turno = 0;
        function agrandar(f) { return f; } function leerTexto() { leidos.push($('texto').value); return true; }
        function textoError() { return ''; } function cargarScript() {}
        ${funciones('pqr/main.js', ['nuevoTurno', 'leerFoto'])}
        return { leerFoto: leerFoto, nuevoTurno: nuevoTurno };`);
    const p = api.leerFoto({});
    await espera();
    api.nuevoTurno();   // se abrió otro PQR
    assert.equal($('btn-foto').disabled, false);
    $('texto').value = 'queja del otro';
    lectura.resolver({ data: { text: 'queja de la foto' } });
    await p;
    assert.equal($('texto').value, 'queja del otro');
    assert.deepEqual(leidos, []);
});

test('PQR, varias fotos: el reintento manda los mismos id', () => {
    let n = 0;
    const items = [{ texto: 'a', campos: {} }, { texto: 'b', campos: {} }], id = () => 'id' + (++n);
    const uno = filasDeLote(items, 'x', id), dos = filasDeLote(items, 'y', id);
    assert.deepEqual(uno.map((f) => f.id), ['id1', 'id2']);
    assert.deepEqual(dos.map((f) => f.id), ['id1', 'id2']);
});

// ---------- Análisis de lotes ----------
test('análisis: la marca que termina de guardarse no devuelve la ficha al polígono anterior', async () => {
    const $ = elementos(), guardadas = [];
    const supabase = { from: () => ({ upsert: (o) => ({ select: () => ({ single: async () => { await espera(); guardadas.push(o.fid); return { data: o }; } }) }) }) };
    const api = armar({ $, supabase }, `
        var filtrada = [1, 2].map(function (f) { return { x: { f: f }, m: null }; }), fichaI = -1, guardando = false, MARCAS = { bien: 'Bien' };
        function abrirFicha(p) { fichaI = p; $('fi-titulo').textContent = 'polígono ' + filtrada[p].x.f; botonesMarca(false); }
        function rotulo(x) { return 'polígono ' + x.f; } function n(v) { return String(v); } function pintar() {} function toast() {}
        function textoError() { return ''; } function aMarca(d) { return d; } function pintarMarca() { botonesMarca(false); }
        ${funciones('analisis/main.js', ['botonesMarca', 'marcar'])}
        return { abrirFicha: abrirFicha, marcar: marcar, viendo: function () { return fichaI; } };`);
    api.abrirFicha(0);
    const p = api.marcar('bien');
    api.abrirFicha(1);
    await p;
    assert.equal(api.viendo(), 1);
    assert.equal($('fi-bien').disabled, false);
    await api.marcar('bien');
    assert.deepEqual(guardadas, [1, 2]);
});

// ---------- Horas extras ----------
test('horas: lo corregido a mano se vuelve a poner después de recalcular', () => {
    const api = armar({}, `
        var aMano = {};
        function cambiarHora(f, v) { f.real = v; f.usar = !!v; } function sePuedeEscribir(f) { return !!f.real; }
        ${funciones('horas/main.js', ['ponerLoHechoAMano', 'marcarEscribir', 'escribirHora'])}
        return { poner: ponerLoHechoAMano, marcar: marcarEscribir, escribir: escribirHora };`);
    const calculadas = () => [{ fila: 2, real: null, usar: false }, { fila: 3, real: '14:00', usar: true }, { fila: 4, real: '15:00', usar: true }];
    const antes = calculadas();
    api.marcar(antes[0], false);
    api.escribir(antes[0], '13:30');   // escribir la hora vuelve a marcar la casilla
    api.marcar(antes[1], false);
    const despues = calculadas();
    despues.forEach(api.poner);
    assert.deepEqual(despues, [{ fila: 2, real: '13:30', usar: true }, { fila: 3, real: '14:00', usar: false }, { fila: 4, real: '15:00', usar: true }]);
});

// ---------- Requerimientos ----------
test('requerimientos: para reintentar quedan las que fallaron, no las últimas', async () => {
    const r = await unoPorUno(['A', 'B', 'C'], async (x) => { if (x === 'A') throw new Error('sin señal'); });
    assert.deepEqual(r, { bien: 2, fallidas: ['A'], error: 'sin señal' });
});
test('requerimientos: un borrador recién abierto no tiene contenido; con algo escrito sí', () => {
    const nuevo = { tipo: 'Hallazgo', fecha: '2026-12-25', plazo: 5, zonas: [], novedades: [], evidencias: [{ titulo: 'Evidencia', texto: '' }] };
    assert.equal(hayContenido(null), false);
    assert.equal(hayContenido(nuevo), false);
    assert.equal(hayContenido({ ...nuevo, radicado: '12' }), true);
    assert.equal(hayContenido({ ...nuevo, novedades: [{ micro: 'Z1CC0001' }] }), true);
    assert.equal(hayContenido({ ...nuevo, evidencias: [{ titulo: 'x', texto: 'visto' }] }), true);
});
test('requerimientos: un envío que falla no frena los demás y devuelve el motivo', async () => {
    const subidos = [];
    const supabase = { from: () => ({
        select: () => ({ order: () => ({ order: () => ({ range: async () => ({ data: [] }) }) }) }),
        upsert: (f) => ({ select: () => ({ single: async () => {
            if (f.id === 'R1') return { error: { message: 'no cabe' } };
            subidos.push(f.id);
            return { data: { ...f, actualizado: 'h' } };
        } }) }),
    }) };
    const local = [{ id: 'R1', creado: '2' }, { id: 'R2', creado: '1' }];
    const l = crearListado({ supabase, leer: () => local, guardar: () => true });
    const r = await l.sincronizar();
    assert.deepEqual(subidos, ['R2']);
    assert.match(r.error, /no cabe/);
    assert.equal(l.lista().find((x) => x.id === 'R1').pendiente, true);
});

// ---------- Cruce ----------
const sinSenal = () => ({ from: () => { throw new Error('Failed to fetch'); } });
const rep = { fecha: '2026-12-20', cuad: '3', items: [], texto: '' };
const conCopia = (r) => { const a = almacen(); a.setItem('cruce_reportes', JSON.stringify([r])); return a; };

test('cruce: sin señal no se quita un reporte que está en la base', async () => {
    const a = conCopia(rep);
    await assert.rejects(crearGuardado(sinSenal(), a).borrar(rep), /No se quitó/);
    assert.equal(JSON.parse(a.getItem('cruce_reportes')).length, 1);
    const conError = { from: () => ({ delete: () => ({ eq: () => ({ eq: () => ({ select: async () => ({ error: { message: 'Failed to fetch' } }) }) }) }) }) };
    await assert.rejects(crearGuardado(conError, a).borrar(rep), /No se quitó/);
});
test('cruce: el que solo está en el equipo sí se quita sin señal', async () => {
    const solo = { ...rep, pendiente: true };
    assert.equal((await crearGuardado(sinSenal(), conCopia(solo)).borrar(solo)).reportes.length, 0);
});
test('cruce: la corrección sin señal de uno que está en la base tampoco se quita', async () => {
    const g = crearGuardado(sinSenal(), conCopia(rep));
    const r = await g.guardar([{ ...rep, texto: 'corregido' }]);
    await assert.rejects(g.borrar(r.reportes[0]), /No se quitó/);
});

// ---------- Preguntar ----------
test('preguntar: un fallo de red deja un solo sondeo programado', async () => {
    const $ = elementos(), vivos = new Set();
    let n = 0;
    const supabase = { from: () => ({ select: () => ({ order: () => ({ limit: async () => ({ error: { message: 'Failed to fetch' } }) }) }) }) };
    const cargar = armar({ $, supabase, setTimeout: () => { vivos.add(++n); return n; }, clearTimeout: (id) => vivos.delete(id) }, `
        var preguntas = [], sondeo = null;
        function textoError() { return 'sin conexión'; } function hayEnCurso() { return false; }
        ${funciones('preguntar/main.js', ['cargar', 'programarSondeo'])}
        return cargar;`);
    await cargar();
    await cargar();
    assert.equal(vivos.size, 1);
});

// ---------- Usuarios ----------
test('usuarios: si falla un paso después de crear, el reintento no lo crea otra vez', async () => {
    const $ = elementos(), llamadas = [];
    let falla = true;
    const llamar = async (f) => {
        llamadas.push(f);
        if (f === 'admin_secciones' && falla) { falla = false; throw new Error('sin señal'); }
        return 'u9';
    };
    const form = { clave: { value: 'clave-larga-123' }, nombre: { value: 'Ana' }, correo: { value: 'ana@x.co' }, rol: { value: 'interventor' }, contrato: { checked: false, disabled: false } };
    const guardar = armar({ $, llamar, form }, `
        var editando = null, creado = null, dlg = { close: function () {} };
        function ocultasDelFormulario() { return ['mapa']; } function appsDelFormulario() { return ['microrutas']; }
        function mismas(a, b) { return a.join() === b.join(); } function toast() {} function cargar() {}
        async function guardarSecciones(id, o) { await llamar('admin_secciones'); } async function guardarApps() {}
        ${funciones('usuarios/main.js', ['guardar'])}
        return guardar;`);
    await guardar({ preventDefault() {} });
    assert.match($('form-error').textContent, /ya quedó creado/);
    await guardar({ preventDefault() {} });
    assert.equal(llamadas.filter((f) => f === 'admin_crear_usuario').length, 1);
});
