// Lo que no se borra ni se pisa sin preguntar, y lo que no se cruza mientras algo está en curso
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { avisoVaciar } from '../src/instrumento/lote.js';
import { loQueSePierde, sinTocar } from '../src/descuentos/descuentos.js';
import { textoReemplazo, preguntaReemplazo, crearProgBase } from '../src/programacion_base.js';
import { textoCancelar } from '../src/whatsapp/programados.js';
import { hayContenido } from '../src/radicar/datos.js';
import { normalTramo, aFilaTramo } from '../src/tramos/tramos.js';

const leer = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8').replace(/\r/g, '');
// Una función de primer nivel de una página, para correrla con dobles de lo que usa
function fn(f, nombre) {
    const s = leer(f), m = new RegExp('^(async )?function ' + nombre + '\\(', 'm').exec(s);
    assert.ok(m, f + ': ' + nombre);
    const r = s.slice(m.index), primera = r.slice(0, r.indexOf('\n'));
    return primera.trimEnd().endsWith('}') ? primera : r.slice(0, r.indexOf('\n}') + 2);
}
const pantalla = () => { const m = {}; return (id) => m[id] || (m[id] = { value: '', textContent: '', disabled: false, hidden: false, open: false, dataset: {} }); };
const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

test('«Vaciar lista» dice cuántas filas, enlaces y fotos se pierden, y no pregunta si no hay nada', () => {
    assert.equal(avisoVaciar({ filas: [], carpeta: '' }, []), '');
    assert.equal(avisoVaciar({ filas: [{ enlace: 'a' }, {}], carpeta: 'c' }, [1]), 'Se pierden 2 filas, 2 enlaces y 1 foto.');
    assert.match(avisoVaciar({ filas: [], carpeta: 'c' }, []), /1 enlace/);
    assert.match(leer('src/instrumento/lote_ui.js'), /avisoVaciar\(estado, fotos\);\n\s*if \(pierde && !\(await confirmar\(/);
});

test('quitar un lote de un descuento pregunta solo si tiene dibujo o fotos', () => {
    assert.equal(loQueSePierde({ dibujo: [] }, { fotos: [] }), '');
    assert.equal(loQueSePierde({ todo: true }, undefined), '');
    assert.equal(loQueSePierde({ dibujo: [[1, 2]] }, { fotos: [{}, {}] }), 'el área dibujada, 2 fotos');
    assert.equal(loQueSePierde({ otras: [[1]], fotos: [{ ruta: 'r' }] }, {}), 'el área dibujada, 1 foto');
    assert.match(loQueSePierde({}, { actual: { propia: true } }), /1 imagen puesta a mano/);
});

test('quitar un lote tras la pregunta quita ese lote aunque la lista haya cambiado', async () => {
    const api = new Function('loQueSePierde', 'confirmar', '$',
        'var d, medios, activa = 0; function nombreFila(f) { return f.mr; } function rearmar() {} function abrirDibujo() {} function pintarFilas() {}\n' +
        fn('src/descuentos/main.js', 'quitarLote') +
        '\nreturn { quitarLote, poner(a, m) { d = a; medios = m; }, ver: () => d.filas.map((f) => f.mr) };')(loQueSePierde, async () => { await espera(5); return true; }, pantalla());
    const d = { filas: [{ mr: 'A' }, { mr: 'B', dibujo: [[1, 1]] }, { mr: 'C' }] };
    api.poner(d, [{}, {}, {}]);
    const p = api.quitarLote(1);
    d.filas.shift();
    await p;
    assert.deepEqual(api.ver(), ['C']);
});

test('reemplazar la programación dice el archivo y el mes de hoy y de la nueva', () => {
    const hoy = { archivo: 'nov.xlsx', prog: { mes: '2026-11' } };
    assert.equal(textoReemplazo(null, hoy), '');
    assert.equal(textoReemplazo({}, hoy), '');
    const t = textoReemplazo(hoy, { archivo: 'dic.xlsx', prog: { mes: '2026-12' } });
    for (const x of ['nov.xlsx', '2026-11', 'dic.xlsx', '2026-12']) assert.ok(t.includes(x), x);
    assert.match(textoReemplazo(hoy, hoy), /para todo el equipo/);
    // En las tres páginas se pregunta antes de guardar nada
    for (const f of ['src/espartillos/main.js', 'src/optimizar/main.js', 'src/cruce/main.js']) {
        const c = fn(f, 'cargarProg');
        assert.ok(c.indexOf('preguntaReemplazo(') !== -1 && c.indexOf('confirmar(') < c.indexOf('guardarProgLocal('), f);
        assert.ok(c.indexOf('confirmar(') < c.indexOf('progBase.guardar('), f);
    }
});

test('cancelar un envío pregunta antes, con «Volver» para no hacerlo, y avisa que borra el adjunto', () => {
    const t = textoCancelar({ para_nombre: 'Grupo PQR', enviar_en: '2026-12-26T10:00:00Z', archivo_nombre: 'informe.pdf' });
    assert.match(t, /Grupo PQR/);
    assert.match(t, /informe\.pdf/);
    assert.doesNotMatch(textoCancelar({ para: '300' }), /adjunto/);
    for (const f of ['src/whatsapp/envios.js', 'src/whatsapp/programar.js']) {
        assert.match(leer(f), /if \(!\(await confirmar\('¿Cancelar este envío\?', textoCancelar\(fila\), 'Cancelar el envío', 'Volver'\)\)\) return;[\s\S]*?cancelarProgramado\(b\.dataset\.cancelar\)/, f);
    }
});

test('mientras sube un envío programado la ventana no se cierra', () => {
    const t = leer('src/whatsapp/programar.js');
    assert.match(t, /'#wap-cerrar'\)\.onclick = function \(\) \{ if \(!ocupado\) dlg\.close\(\); \}/);
    assert.match(t, /ev\.key === 'Escape' && ocupado\) ev\.preventDefault\(\)/);
    assert.match(t, /finally \{ ocupado = false; b\.disabled = q\('#wap-cerrar'\)\.disabled = false;/);
});

function descuento(subir) {
    const log = [], $ = pantalla();
    const api = new Function('$', 'log', 'subir',
        `var d = { id: 'A', filas: [{ mr: 'Z1' }] }, medios = [{ fotos: [] }], historial = [], fotosBase = null, BORRADOR = 'b', guardandoDoc = false;
        var guardado = { guardar: async (x) => { log.push({ id: x.id, filas: x.filas.length }); return { donde: 'equipo', lista: [] }; } };
        function leerForm() {} function toast(m) { log.push(m); } function plural(n) { return n; } function metaDeMedios() { return { fotos: [] }; }
        function donde() {} function guardar(k, v) { log.push('borrador ' + v.id); } function tipo() { return { nombre: 'x' }; } function contarFotos() { return 0; }
        function pintarMedios() {} function rutasDe() { return []; } function textoError(e) { return e.message; }
        var subirMedios = subir;
        ${fn('src/descuentos/main.js', 'ocupadoGuardando')}
        ${fn('src/descuentos/main.js', 'guardarHistorial')}
        return { guardarHistorial, ocupadoGuardando, cambiar() { d = { id: 'B', filas: [] }; medios = []; } };`)($, log, subir);
    return { api, log };
}
test('guardar un descuento guarda el documento de cuando se tocó «Guardar», no el que haya al terminar', async () => {
    const { api, log } = descuento(async () => { await espera(10); return null; });
    const p = api.guardarHistorial();
    assert.equal(api.ocupadoGuardando(), true, 'mientras guarda no se cambia de documento');
    api.cambiar();
    await p;
    assert.deepEqual(log.find((x) => x.id), { id: 'A', filas: 1 });
    assert.ok(!log.includes('borrador A'), 'no pisa el borrador del documento nuevo');
    assert.equal(api.ocupadoGuardando(), false);
});
test('si guardar el descuento falla, se desbloquea', async () => {
    const { api } = descuento(async () => { throw new Error('sin señal'); });
    await api.guardarHistorial();
    assert.equal(api.ocupadoGuardando(), false);
});
test('empezar, abrir, duplicar y traer una visita esperan a que termine de guardar', () => {
    for (const n of ['empezarOtro', 'abrirHistorial', 'duplicar', 'abrirDeVisita']) assert.match(fn('src/descuentos/main.js', n), /ocupadoGuardando\(\)/, n);
});

test('una foto agregada o quitada mientras llegan las guardadas no se cruza', async () => {
    const api = new Function('$', 'espera',
        `var d = { filas: [{ fotos: [{ ruta: '1' }, { ruta: '2' }, { ruta: '3' }] }] }, medios = [{ fotos: [] }], vezFotos = 0;
        var fotosBase = { bajar: async () => { await espera(10); return { arrayBuffer: async () => new ArrayBuffer(1) }; } };
        var URL = { createObjectURL: () => 'blob:y' };
        function rutasDe(f) { return f.flatMap((x) => x.fotos.map((y) => y.ruta)); } function pintarMedios() {} function plural(n) { return n; }
        ${fn('src/descuentos/main.js', 'cargarFotosGuardadas')}
        return { cargarFotosGuardadas, fotos: () => medios[0].fotos };`)(pantalla(), espera);
    const p = api.cargarFotosGuardadas();
    api.fotos().splice(1, 1);                    // quita la segunda
    api.fotos().unshift({ nombre: 'NUEVA' });    // y agrega una al principio
    await p;
    assert.deepEqual(api.fotos().map((x) => x.nombre || x.ruta), ['NUEVA', '1', '3']);
    assert.ok(api.fotos().every((x) => !x.falta && !x.cargando));
});

test('agregar o quitar un lote no pisa los textos escritos a mano', () => {
    const armados = { titulo: 'T', intro: 'uno\ndos', conclusion: '', localizacion: 'L', sitio: 'S' };
    assert.equal(sinTocar({ ...armados, intro: 'uno dos' }, armados), true);
    assert.equal(sinTocar({ ...armados, intro: 'a mano' }, armados), false);
    assert.equal(sinTocar(armados, undefined), false);
    const api = new Function('sinTocar',
        `var d, avisos = []; function leerForm() {} function pintarTextos() {} function cambio() {} function toast(m) { avisos.push(m); }
        function textosDeTipo(t, x) { return { titulo: 'lotes: ' + x.filas.length }; }
        ${fn('src/descuentos/main.js', 'rearmar')}
        return { rearmar, poner(x) { d = x; }, avisos };`)(sinTocar);
    const d = { filas: [1], textos: { titulo: 'lotes: 0' }, armados: { titulo: 'lotes: 0' } };
    api.poner(d);
    api.rearmar();
    assert.equal(d.textos.titulo, 'lotes: 1');
    d.textos = { titulo: 'escrito a mano' }; d.filas.push(2);
    api.rearmar();
    assert.equal(d.textos.titulo, 'escrito a mano');
    assert.equal(api.avisos.length, 1);
    api.rearmar(true);
    assert.equal(d.textos.titulo, 'lotes: 2');
});

test('la segunda edición de un tramo hecha mientras sube la primera no se pierde', async () => {
    const subidas = [];
    const api = new Function('normalTramo', 'aFilaTramo', 'subidas', 'espera',
        `var base = {}, locales = {}, subiendo = false, configurado = true, usuarioId = 'u', sinTabla = false, LOCALES = 'l', BASE = 'b', avisos = [];
        var supabase = { from: () => ({ upsert: async (f) => { await espera(20); subidas.push(f.nota); return {}; } }) };
        function guardarLS() {} function pintar() {} function toast(m) { avisos.push(m); }
        ${fn('src/tramos/main.js', 'subir')}
        ${fn('src/tramos/main.js', 'guardarTramo')}
        return { guardarTramo, estado: () => ({ pendientes: Object.keys(locales).length, nota: base.t1.nota, avisos }) };`)(normalTramo, aFilaTramo, subidas, espera);
    const a = api.guardarTramo({ id: 't1', tramo: 'x', nota: 'primera' }, 'ok1');
    await espera(5);
    const b = api.guardarTramo({ id: 't1', tramo: 'x', nota: 'segunda' }, 'ok2');
    await Promise.all([a, b]);
    assert.deepEqual(subidas, ['primera', 'segunda']);
    assert.deepEqual(api.estado(), { pendientes: 0, nota: 'segunda', avisos: ['ok1', 'ok2'] });
});

test('«Nueva» en Radicar pregunta si hay algo escrito y detiene el guardado pendiente', () => {
    const vacio = { id: null, pais: 'COLOMBIA', departamento: 'Antioquia', municipio: 'MEDELLÍN', mismaNotificacion: true, prestacion: { via: '' }, contenido: '', radicado: '' };
    assert.equal(hayContenido(vacio), false);
    assert.equal(hayContenido({ ...vacio, contenido: 'algo' }), true);
    assert.equal(hayContenido({ ...vacio, prestacion: { num1: '90' } }), true);
    assert.equal(hayContenido({ ...vacio, municipio: 'BELLO' }), true);
    assert.match(leer('src/radicar/main.js'), /hayContenido\(datos\(\)\) && !\(await confirmar\([\s\S]{0,300}clearTimeout\(tBorrador\)[\s\S]{0,120}removeItem\(BORRADOR\)/);
});

test('Base conserva la zona elegida al volver a pintar las opciones', () => {
    const $ = (() => {
        const sel = { dataset: {}, _v: '', set innerHTML(x) { this._v = ''; }, get value() { return this._v; }, set value(v) { this._v = v; } }, resto = pantalla();
        return (id) => (id === 'bi-zona' ? sel : resto(id));
    })();
    const api = new Function('$',
        `var clase = 'rcd', zona = '2', filas = [], conSesion = true, admin = false, conFicha = false, CLASES = [['via', 'Vías', ''], ['rcd', 'RCD', '']], ZONAS = ['1', '2', '3'];
        function esc(x) { return x; } function esVia() { return clase === 'via'; } function info() { return ['', '', '']; }
        ${fn('src/base/main.js', 'pintarOpciones')}
        return { pintarOpciones, clase(c) { clase = c; } };`)($);
    api.pintarOpciones();
    $('bi-zona').value = '3';
    api.pintarOpciones();
    assert.equal($('bi-zona').value, '3');
    api.clase('via'); api.pintarOpciones(); api.clase('rcd'); api.pintarOpciones();
    assert.equal($('bi-zona').value, '', 'la zona de las vías no se hereda a las frases');
});

test('Tramos: ningún id repetido y el campo Zona apunta a su lista de sugerencias', () => {
    const t = leer('tramos.html'), ids = [...t.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
    assert.deepEqual(ids.filter((x, i) => ids.indexOf(x) !== i), []);
    const lista = /id="tr-zona" list="([^"]+)"/.exec(t)[1];
    assert.match(t, new RegExp('<datalist id="' + lista + '">'));
    assert.ok(leer('src/tramos/main.js').includes("$('" + lista + "').innerHTML"));
});

// Base con sesión y las filas dadas; anota lo que se escribe
function baseProg(filas, escrito) {
    const escribe = () => { escrito.push(1); throw new Error('solo lectura'); };
    return crearProgBase({ auth: { getSession: async () => ({ data: { session: { user: { id: 'u' } } } }) },
        from: () => ({ select: async () => filas(), upsert: escribe, update: escribe }) });
}

test('sin copia en el equipo se pregunta por lo que hay en la base, sin escribir; sin señal, como antes', async () => {
    const guardado = {}, escrito = [];
    globalThis.localStorage = { getItem: (k) => guardado[k] || null, setItem: (k, v) => { guardado[k] = v; } };
    const nuevo = { archivo: 'dic.xlsx', prog: { mes: '2026-12' } };
    const con = (data) => baseProg(() => ({ data, error: null }), escrito);
    assert.match(await preguntaReemplazo(con([{ mes: '2026-11', archivo: 'n.xlsx' }, { mes: '2026-12', archivo: 'viejo.xlsx' }]), nuevo), /viejo\.xlsx/);
    assert.match(await preguntaReemplazo(con([{ mes: '2026-11', archivo: 'n.xlsx' }]), nuevo), /n\.xlsx.*2026-11/);
    assert.equal(await preguntaReemplazo(con([]), nuevo), '');
    assert.equal(await preguntaReemplazo(baseProg(() => ({ error: {} }), escrito), nuevo), '');
    assert.equal(await preguntaReemplazo(baseProg(() => { throw new Error('red'); }, escrito), nuevo), '');
    assert.equal(await preguntaReemplazo(crearProgBase(null), nuevo), '');
    assert.equal(await preguntaReemplazo({ enBase: () => new Promise(() => {}) }, nuevo, 5), '');
    assert.deepEqual(escrito, []);
    // Con copia en el equipo manda esa y no se consulta
    guardado.programacion_cache = JSON.stringify({ archivo: 'local.xlsx', prog: { mes: '2026-12' } });
    assert.match(await preguntaReemplazo({ enBase: () => { throw new Error('no'); } }, nuevo), /local\.xlsx/);
});

test('Subsanaciones: cancelar el reemplazo no guarda ni sube y limpia el archivo elegido', async () => {
    const s = leer('src/subsanaciones/app.js'), r = s.slice(s.indexOf('    async function cargarProg('));
    const codigo = r.slice(0, r.indexOf('\n    }') + 6).replace("await import('exceljs')", 'await excel()');
    for (const acepta of [false, true]) {
        const $ = pantalla(), hechos = [];
        $('prog-archivo').value = 'dic.xlsx';
        const dobles = {
            $, excel: async () => ({ default: { Workbook: class { constructor() { this.worksheets = []; this.xlsx = { load: async () => {} }; } } } }),
            leerProgramacion: () => ({ mes: '2026-12', q1: [{ dir: 'x' }], q2: [] }), mesDeFechas: () => '2026-12', filasHoja: () => [],
            aTexto: (x) => x, hoy: () => '2026-12-25', toast: () => {}, esc: (x) => x, textoError: (e) => e.message,
            progBase: null, preguntaReemplazo: async () => 'Hoy: a', confirmar: async () => acepta,
            guardarProgLocal: () => { hechos.push('local'); return true; }, subirProg: () => hechos.push('subir'),
            agregarExcel: () => hechos.push('historial'), guardarHist: () => {}, predHist: [], pintarProg: () => {}
        };
        await new Function(...Object.keys(dobles), 'var progDatos = null;' + codigo + '; return cargarProg;')(...Object.values(dobles))({ name: 'dic.xlsx', arrayBuffer: async () => null });
        assert.equal($('prog-estado').innerHTML || '', '');
        assert.deepEqual(hechos, acepta ? ['local', 'subir', 'historial'] : []);
        assert.equal($('prog-archivo').value, acepta ? 'dic.xlsx' : '');
        assert.equal($('prog-elegir').disabled, false);
    }
});
