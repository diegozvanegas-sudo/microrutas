// Arreglos de guardado: ventanas que se cierran a mitad, colas sin señal y respuestas que llegan tarde. Uso: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bloqueoCierre, atajarEsc } from '../src/subsanaciones/bloqueo.js';
import { subirSN, ponerSN, enSN } from '../src/mapa/cola_sn.js';
import { crearSondeo } from '../src/subsanaciones/sondeo.js';
import { leerRutasPendientes, anotarRuta, rutaSubida, CLAVE as RUTAS } from '../src/subsanaciones/rutas_pendientes.js';
import { mezclarRutas } from '../src/subsanaciones/prerutas.js';
import { encolar, fusionar, tomar, subirPendientes, rechazadas, descartar, esErrorDeRed } from '../src/subsanaciones/cola_visitas.js';
import { guardarVarias } from '../src/subsanaciones/varios.js';
import { dejarEvidencia, leerEvidencias, subirEvidencias, evidenciasSinDestino } from '../src/evidencia_cola.js';
import { crearApi } from '../src/api.js';
import { sinSubir } from '../src/sin_subir.js';
import { mezclarDespacho, eliminarRevision } from '../src/revision/comun.js';
import { sumarDeBase } from '../src/diario/dia_pendiente.js';
import { unaALaVez } from '../src/diario/comun.js';
import { paradaRevisada } from '../src/midia/midia.js';
import { confirmar } from '../src/subsanaciones/ui.js';
import { almacen } from './ayuda_base.mjs';

const fuente = (f) => readFileSync(new URL('../src/' + f, import.meta.url), 'utf8');
function emisor() {
    const o = {};
    return { addEventListener: (t, f) => { (o[t] = o[t] || []).push(f); }, lanzar: (t, ev = {}) => { let parado = false; (o[t] || []).forEach((f) => f({ ...ev, preventDefault: () => { parado = true; } })); return parado; } };
}

test('mientras guarda no se cierra con Esc ni con los botones, y siempre se puede volver a cerrar', async () => {
    const dlg = emisor(), doc = emisor(), x = { disabled: false };
    let tarde = 0;
    const b = bloqueoCierre(dlg, [x], { doc, tope: 15, tarde: () => tarde++ });
    assert.equal(dlg.lanzar('cancel'), false);
    b.poner();
    assert.deepEqual([x.disabled, dlg.lanzar('cancel'), doc.lanzar('keydown', { key: 'Escape' }), doc.lanzar('keydown', { key: 'a' })], [true, true, true, false]);
    b.quitar();
    assert.deepEqual([x.disabled, dlg.lanzar('cancel'), b.puesto()], [false, false, false]);
    b.poner();   // la base no responde nunca: el tope lo suelta
    await new Promise((ok) => setTimeout(ok, 40));
    assert.deepEqual([x.disabled, b.puesto(), tarde], [false, false, 1]);
});

test('la pantalla de visitas y la de revisiones usan el bloqueo y el turno de la ventana', () => {
    const app = fuente('subsanaciones/app.js'), rev = fuente('revision/main.js');
    assert.match(app, /if \(sigue\(\)\) cerrarTrasGuardar/);
    assert.match(app, /if \(!sigue\(\)\) return perdida\(pdf/);
    assert.match(rev, /var f = form;/);
    assert.match(rev, /subirFotos\(f, fotosForm\)/);
});

test('pre-ruta sin señal: sobrevive al cierre de la página, es de su cuenta y se quita al subir', () => {
    const a = almacen(), cambio = { t: 10, filas: [{ cuadrilla: '2', lote: '400' }], paradas: [{ lote: '400' }], pendiente: true };
    anotarRuta(a, 'yo', '2', cambio);
    assert.equal(sinSubir(a)[0].texto, '1 pre-ruta');
    assert.deepEqual(leerRutasPendientes(a, 'otra'), {});
    const leido = leerRutasPendientes(a, 'yo');
    assert.equal(leido['2'].pendiente, true);
    // la base trae lo viejo: manda lo del equipo
    assert.deepEqual(mezclarRutas([{ cuadrilla: '2', lote: '1' }, { cuadrilla: '3', lote: '9' }], leido, 9999).map((f) => f.lote), ['9', '400']);
    rutaSubida(a, '2', 9);   // respuesta de un cambio anterior: el nuevo sigue
    assert.ok(a.getItem(RUTAS));
    rutaSubida(a, '2', 10);
    assert.equal(a.getItem(RUTAS), null);
});

test('evidencias: un error que no es de señal no frena a las demás; la huérfana no se borra sola', async () => {
    const pdf = new Map(), cola = [{ id: 'LOCAL-9' }];
    const dep = { almacen: almacen(), guardarPdf: async (k, b) => { pdf.set(k, b); }, leerPdf: async (k) => pdf.get(k), borrarPdf: async (k) => { pdf.delete(k); },
        espera: () => false, visita: () => null, enEquipo: (id) => cola.some((o) => o.id === id), subir: async (b, n) => ({ enlace: 'https://d/' + n }),
        actualizar: async (id, c) => { if (id === 'S-1') throw new Error('No existe el registro S-1'); return { ID: id, ...c }; } };
    const una = (visita, nombre) => ({ visita, nombre, fecha: '2026-12-24', destino: 'x', bytes: new Uint8Array([1]) });
    await dejarEvidencia(dep, una('S-1', 'a.pdf'), 1);
    await dejarEvidencia(dep, una('S-2', 'b.pdf'), 2);
    await dejarEvidencia(dep, una('LOCAL-borrada', 'c.pdf'), 3);
    const r = await subirEvidencias(dep);
    assert.deepEqual(r.subidas.map((x) => x.ID), ['S-2']);
    assert.deepEqual(evidenciasSinDestino(dep).map((x) => x.nombre), ['a.pdf', 'c.pdf']);
    assert.equal(leerEvidencias(dep.almacen).length, 2);
    assert.equal(pdf.size, 2);
    const otra = await subirEvidencias(dep);
    assert.deepEqual([otra.error, otra.esperan], [null, 0]);
});

function baseVisitas(filas, visibles) {
    return { auth: { getUser: async () => ({ data: { user: { id: 'yo' } } }) }, from: () => {
        let borrando = false;
        const q = { delete: () => { borrando = true; return q; }, select: () => q, eq: () => q, maybeSingle: async () => ({ data: visibles[0] || null, error: null }),
            then: (ok, mal) => Promise.resolve({ data: borrando ? filas : visibles, error: null }).then(ok, mal) };
        return q;
    } };
}
test('eliminar lo que ya no existe es un éxito; si la fila se sigue viendo, es un error', async () => {
    const r = await crearApi(baseVisitas([], [])).enviar('eliminar', { id: 'SUB-1' });
    assert.deepEqual([r.eliminado, r.fila, r.propia], ['SUB-1', null, false]);
    await assert.rejects(crearApi(baseVisitas([], [{ id: 'SUB-1' }])).enviar('eliminar', { id: 'SUB-1' }), /permiso/);
});

test('un cambio que la base rechaza queda marcado y se puede descartar; uno sin señal no', async () => {
    const intento = async (error) => {
        let cola = encolar([], { accion: 'actualizar', id: 'SUB-3', registro: {}, t: 1 });
        const tomada = tomar(cola, 50), res = await subirPendientes(tomada, 50, async () => { throw error; });
        return fusionar(cola, tomada, res.subidas);
    };
    const mala = await intento({ red: false, message: 'No existe el registro SUB-3' });
    assert.equal(rechazadas(mala)[0].rechazo, 'No existe el registro SUB-3');
    assert.deepEqual(descartar(mala, 'SUB-3'), []);
    assert.equal(rechazadas(await intento({ message: 'Failed to fetch' })).length, 0);
    assert.equal(rechazadas(encolar(mala, { accion: 'actualizar', id: 'SUB-3', registro: {}, t: 2 })).length, 0);
});

test('varios lotes: sin señal quedan en el equipo, sin repetir las ya guardadas', async () => {
    const enviados = [], cola = [];
    const r = await guardarVarias(['a', 'b', 'c', 'd'], {
        registro: (mr) => ({ MR: mr }),
        enviar: async (reg) => { reg.CLAVE = 'k-' + reg.MR; if (reg.MR === 'a') { enviados.push('a'); return { ID: 'S-1' }; } if (reg.MR === 'd') throw new Error('dato inválido'); throw new Error('Failed to fetch'); },
        encolar: (reg, n) => cola.push([reg.MR, reg.CLAVE, n]),
        esRed: (e) => /fetch/.test(e.message),
    });
    assert.deepEqual(r.guardados.map((g) => g.mr), ['a']);
    assert.deepEqual(cola, [['b', 'k-b', 2], ['c', 'k-c', 3]]);
    assert.deepEqual(r.mal.map((m) => m.mr), ['d']);
    const lleno = await guardarVarias(['a'], { registro: () => ({}), enviar: async () => { throw new Error('x'); }, encolar: () => { throw new Error('quota'); }, esRed: () => true });
    assert.match(lleno.mal[0].error.message, /lleno/);
});

test('despacho: lo escrito mientras llegaba la base va encima, sin borrar lo demás', () => {
    const base = { barrido: { t1: 'de la base', t2: 'otro' }, lv: { t1: 'x' } };
    assert.deepEqual(mezclarDespacho(base, {}, { barrido: { t2: 'escrito' } }), { barrido: { t1: 'de la base', t2: 'escrito' }, lv: { t1: 'x' } });
    // una copia vieja del equipo no pisa lo nuevo de la base
    assert.deepEqual(mezclarDespacho(base, { lv: { t1: 'viejo' } }, { lv: { t1: 'viejo' }, jornada: 'PM' }), { ...base, jornada: 'PM' });
    assert.deepEqual(mezclarDespacho(null, {}, { jornada: 'AM' }), { jornada: 'AM' });
    assert.deepEqual(mezclarDespacho({ filas: [1] }, { filas: [] }, { filas: [2] }), { filas: [1, 2] });
});

test('eliminar revisión: la copia sin subir solo se borra si la base aceptó', async () => {
    let borradas = 0;
    const dep = (enBase, borrar) => ({ enBase: () => enBase, borrarEnBase: borrar, borrarEnCola: () => borradas++ });
    await assert.rejects(eliminarRevision(dep(true, async () => { throw new Error('Failed to fetch'); }), 1));
    assert.equal(await eliminarRevision(dep(true, async () => 'ajeno'), 1), 'ajeno');
    assert.equal(borradas, 0);
    await eliminarRevision(dep(true, async () => 'borrada'), 1);
    await eliminarRevision(dep(false, async () => { throw new Error('no se llama'); }), 2);
    assert.equal(borradas, 2);
});

test('informe: lo de la base se suma sin quitar lo escrito después', () => {
    assert.deepEqual(sumarDeBase(['mía', 'mía 2 escrita después'], ['mía'], ['de la base', 'mía']), ['de la base', 'mía', 'mía 2 escrita después']);
    assert.deepEqual(sumarDeBase(['de la base', 'mía'], ['mía'], ['de la base', 'mía']), ['de la base', 'mía']);
});

test('pendientes: repetir Ctrl+Enter no vuelve a guardar; al terminar sí se puede', async () => {
    let n = 0, soltar;
    const f = unaALaVez(() => { n++; return new Promise((ok) => { soltar = ok; }); });
    const uno = f(); await f();
    assert.equal(n, 1);
    soltar(); await uno;
    f();
    assert.equal(n, 2);
});

test('mi día: la hora de carga se corta en Colombia, no en UTC', () => {
    const p = { lote: '5', cargada: '2026-12-25T01:30:00+00:00' };   // 24/12 a las 8:30 p. m.
    assert.equal(paradaRevisada(p, [{ lote: '5', fecha_visita: '2026-12-24' }]), true);
    assert.equal(paradaRevisada(p, [{ lote: '5', fecha_visita: '2026-12-23' }]), false);
});

test('confirmar: el aviso tardío de cierre no responde la pregunta siguiente', async () => {
    const els = {}, el = (id) => els[id] || (els[id] = { textContent: '', focus() {} });
    const d = el('dlg-confirmar');
    Object.assign(d, { open: false, showModal() { this.open = true; }, close() { this.open = false; } });
    globalThis.document = { getElementById: el };
    try {
        const primera = confirmar('uno'); els['conf-si'].onclick();
        assert.equal(await primera, true);
        let segunda = 'sin responder';
        const p = confirmar('dos'); p.then((v) => { segunda = v; });
        d.onclose();   // llega el «close» de la primera, con la segunda abierta
        await new Promise((ok) => setImmediate(ok));
        assert.equal(segunda, 'sin responder');
        els['conf-si'].onclick();
        assert.equal(await p, true);
    } finally { delete globalThis.document; }
});

test('sondeo: un solo turno vivo; el viejo no programa otra consulta', () => {
    const puestas = new Map(); let n = 0;
    const s = crearSondeo({ poner: (f) => { puestas.set(++n, f); return n; }, quitar: (id) => puestas.delete(id) });
    const a = s.nuevo(), b = s.nuevo();
    s.programar(a, () => {}, 1); s.programar(b, () => {}, 1); s.programar(b, () => {}, 1);
    assert.equal(puestas.size, 1);
    s.parar();
    assert.deepEqual([puestas.size, s.vigente(b)], [0, false]);
    assert.match(fuente('subsanaciones/auditoria.js'), /catch \(e\) \{ sondeo\.programar\(turno, seguir, 5000\)/);
});

test('quitar y deshacer: solo lo que tiene algo, y vuelve a su puesto', async () => {
    const { tieneDatos, filaVolqueta, operarioVacio } = await import('../src/revision/comun.js');
    const { reponerEn } = await import('../src/diario/comun.js');
    assert.equal(tieneDatos(filaVolqueta(), filaVolqueta()), false);
    assert.equal(tieneDatos({ ...filaVolqueta(), control: '595' }, filaVolqueta()), true);
    assert.equal(tieneDatos(operarioVacio(), operarioVacio()), false);
    assert.equal(tieneDatos({ ...operarioVacio(), items: { casco: 'no' } }, operarioVacio()), true);
    assert.deepEqual(reponerEn(['a', 'c'], 1, 'b'), ['a', 'b', 'c']);
    assert.deepEqual(reponerEn([], 3, 'z'), ['z']);
});

// Base falsa de una sola tabla de visitas: «fallo» es lo que responde al insertar ({ error, status, entra })
function baseFalsa(fallo) {
    const visitas = [];
    const b = { visitas, fallo, auth: { getUser: async () => ({ data: { user: { id: 'yo', email: 'yo@ejemplo.invalid' } } }) }, from(tabla) {
        const f = []; let nueva = null, cambia = null;
        const correr = () => {
            if (tabla === 'items') return { data: [], error: null };
            if (nueva) {
                if (nueva.clave && visitas.some((v) => v.clave === nueva.clave)) return { data: null, error: { code: '23505', message: 'duplicate key value violates "visitas_clave_unica"' } };
                const v = { id: 'SUB-' + (visitas.length + 1), creado_por: 'yo', ...nueva }, m = b.fallo;
                if (!m || m.entra) visitas.push(v);
                return m ? { data: null, error: { ...m.error }, status: m.status } : { data: v, error: null };
            }
            const hay = visitas.filter((v) => f.every((g) => g(v)));
            if (cambia) return { data: Object.assign(hay[0], cambia), error: null };
            return { data: hay, error: null };
        };
        const una = async () => { const r = correr(); return Array.isArray(r.data) ? { ...r, data: r.data[0] || null } : r; };
        const q = { select: () => q, order: () => q, range: () => q, gte: () => q, insert: (x) => { nueva = x; return q; }, update: (x) => { cambia = x; return q; },
            eq: (c, v) => { f.push((r) => String(r[c]) === String(v)); return q; }, single: una, maybeSingle: una, then: (ok, mal) => Promise.resolve(correr()).then(ok, mal) };
        return q;
    } };
    return b;
}
const visita = (lote) => ({ LOTE: lote, 'FECHA DE LA VISITA': '24/12/2026' });
async function vuelta(api, cola) {
    const marca = Date.now(), tomada = tomar(cola, marca, 1);
    let enviadas = 0;
    const r = await subirPendientes(tomada, marca, (op) => { enviadas++; return api.enviar('crear', { registro: op.registro, tipo: 'EJECUCIÓN', unaVez: true }); });
    return { cola: fusionar(tomada, tomada, r.subidas), subidas: r.subidas, enviadas };
}
const dosAltas = () => encolar(encolar([], { accion: 'crear', id: 'LOCAL-1', registro: visita('1'), t: 1 }), { accion: 'crear', id: 'LOCAL-2', registro: visita('2'), t: 2 });

test('una caída pasajera cuenta como falta de señal: corta la vuelta, se queda en la cola y no ofrece «Descartar»', async () => {
    const casos = [
        { status: 502, error: { message: '<html>error</html>' } }, { status: 503, error: { message: 'x' } }, { error: { message: 'Bad Gateway' } },
        { error: { message: 'Service Unavailable' } }, { error: { code: '57P01', message: 'terminating connection' } }, { error: { code: '53300', message: 'too many connections' } },
        { error: { code: '08006', message: 'connection failure' } }, { error: { code: 'PGRST001', message: 'could not connect' } },
    ];
    for (const c of casos) {
        const v = await vuelta(crearApi(baseFalsa(c)), dosAltas());
        const caso = JSON.stringify(c);
        assert.equal(v.subidas[0].red, true, caso);
        assert.equal(v.enviadas, 1, caso);
        assert.equal(rechazadas(v.cola).length, 0, caso);
        assert.equal(v.cola.filter((o) => o.pendiente).length, 2, caso);
        assert.ok(v.cola.every((o) => !o.subiendo), 'la que no se alcanzó a enviar queda libre para el siguiente intento');
    }
});

test('una falla interna fija no es señal ni rechazo: se conserva, sin «Descartar», y se reintenta', async () => {
    for (const c of [{ status: 500, error: { code: 'XX000', message: 'Internal Server Error' } }, { status: 500, error: { message: 'x' } }]) {
        const b = baseFalsa(c), api = crearApi(b);
        const v = await vuelta(api, dosAltas());
        assert.equal(v.subidas[0].red, false);
        assert.equal(v.enviadas, 2, 'sigue con las demás, una vez cada una');
        assert.equal(rechazadas(v.cola).length, 0);
        assert.equal(v.cola.filter((o) => o.pendiente).length, 2);
        b.fallo = null;
        await new Promise((r) => setTimeout(r, 3));
        const otra = await vuelta(api, v.cola);
        assert.equal(otra.cola.filter((o) => o.pendiente).length, 0);
    }
    const v = await vuelta(crearApi(baseFalsa({ status: 400, error: { code: 'P0001', message: 'Fecha no válida' } })), dosAltas());
    assert.equal(rechazadas(v.cola).length, 2, 'un rechazo del dato sí se puede descartar');
    assert.equal(esErrorDeRed({ code: '23505', message: 'duplicate key' }), false);
});

test('si entró y la respuesta se perdió, el reintento lleva el mismo identificador y no la repite', async () => {
    const b = baseFalsa({ status: 503, entra: true, error: { message: 'Service Unavailable' } }), api = crearApi(b);
    const v = await vuelta(api, encolar([], { accion: 'crear', id: 'LOCAL-1', registro: visita('1'), t: 1 }));
    assert.ok(v.cola[0].registro.CLAVE, 'el identificador quedó guardado en la cola');
    // Se corrige en el equipo antes del reintento: ya no es «idéntica», solo el identificador la reconoce
    const cola = encolar(v.cola, { accion: 'crear', id: 'LOCAL-1', registro: { ...visita('1'), 'OBSERVACIONES NOVEDADES': 'corregida' }, t: 2 });
    b.fallo = null;
    const otra = await vuelta(api, cola);
    assert.equal(b.visitas.length, 1);
    assert.equal(b.visitas[0].observaciones, 'corregida');
    assert.equal(otra.cola[0].pendiente, false);
});

test('«Sin novedad» del mapa: un 503 corta la vuelta y lo deja en el equipo sin avisar rechazo', async () => {
    const eq = almacen(); let n = 0;
    ponerSN(eq, 'rev', { id: 'a' }); ponerSN(eq, 'rev', { id: 'b' });
    const supabase = { from: () => ({ upsert: () => ({ select: () => ({ single: async () => { n++; return { error: { message: 'x' }, status: 503 }; } }) }) }) };
    const r = await subirSN(eq, supabase, 'yo');
    assert.deepEqual([n, r.error, enSN(eq, 'rev', 'a'), enSN(eq, 'rev', 'b')], [1, '', true, true]);
});

test('datos de la ficha: lo que respondió con error se vuelve a pedir, lo que llegó no', async () => {
    const t = fuente('mapa/main.js'), trozo = t.slice(t.indexOf('var pedidaBase'), t.indexOf('function cuandoSeVea'));
    const veces = { reportes: 0, descuentos: 0, auditorias: 0 }, base = {};
    let falla = true, avisos = 0;
    const fuenteDe = (k) => async () => { veces[k]++; return k === 'descuentos' && falla ? { error: { message: 'x' } } : { data: [k] }; };
    const deLaBase = new Function('configurado', 'supabase', 'window', 'leer', 'base', 'Event', 'reportesDeLaBase', 'descuentosDeLaBase', 'auditoriasDeLaBase', trozo + '\nreturn deLaBase;')(
        true, { auth: { getSession: async () => ({ data: { session: { user: { id: 'yo' } } } }) } }, { dispatchEvent: () => { avisos++; } }, () => 'todo', base,
        class {}, fuenteDe('reportes'), fuenteDe('descuentos'), fuenteDe('auditorias'));
    await deLaBase();
    assert.deepEqual([Object.keys(base).sort(), avisos], [['auditorias', 'reportes'], 1]);
    falla = false;
    await deLaBase();
    await deLaBase();
    assert.deepEqual(veces, { reportes: 1, descuentos: 2, auditorias: 1 });
    assert.deepEqual(base.descuentos, ['descuentos']);
});

test('al volver la señal, el mapa no sube dos veces a la vez el mismo punto o tramo', async () => {
    const t = readFileSync(new URL('../mapa_rapido.html', import.meta.url), 'utf8');
    const unaALaVezMapa = new Function(/var enCamino = \{\};\s*function unaALaVez\([^\n]*/.exec(t)[0] + '\nreturn unaALaVez;')();
    const orden = [];
    const tarea = (n) => () => new Promise((r) => { orden.push('entra ' + n); setTimeout(() => { orden.push('sale ' + n); r(n); }, 5); });
    await Promise.all([unaALaVezMapa('pc:1', tarea(1)), unaALaVezMapa('pc:1', tarea(2))]);
    assert.deepEqual(orden, ['entra 1', 'sale 1', 'entra 2', 'sale 2']);
    assert.match(t, /addEventListener\('online', function \(\) \{[^}]*subirPendientesMapa\(\);/);
});

test('un segundo Esc no cierra la ventana del mapa mientras guarda', () => {
    const doc = emisor(); let ocupado = true;
    atajarEsc(doc, () => ocupado);
    assert.equal(doc.lanzar('keydown', { key: 'Escape' }), true);
    assert.equal(doc.lanzar('keydown', { key: 'Enter' }), false);
    ocupado = false;
    assert.equal(doc.lanzar('keydown', { key: 'Escape' }), false);
    assert.match(fuente('mapa/rapido.js'), /atajarEsc\(document, function \(\) \{ return ocupado && dlg\.open; \}\)/);
});
