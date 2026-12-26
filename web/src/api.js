// API de subsanaciones sobre Supabase.
// Responde con la misma forma que el Apps Script anterior (columnas en español, fechas dd/mm/aaaa),
// así la página y el mapa rápido (que lee la copia guardada en el celular) funcionan sin cambios.
//
//   var api = crearApi(supabase);
//   api.leer()                       -> { items, itemsOperacion, recordatorios, registros, rutas, marca, rutasBajadas, versionRutas }
//   api.leer({ desde })              -> visitas solo con actualizado >= desde (marca: el más nuevo de esas)
//   api.leer({ rutasVersion })       -> si rutas_version sigue en esa hora, rutas es null (se queda la copia)
//   api.enviar('crear', { registro, tipo })      -> { registro }
//     con unaVez: true (cola sin señal), si ya hay una idéntica de la misma persona devuelve esa y no crea otra
//   api.enviar('actualizar', { id, registro })   -> { registro }
//   api.enviar('eliminar', { id })               -> { eliminado, fila, propia }
//   api.enviar('restaurar', { fila })            -> { registro }   (la fila que devolvió «eliminar»; solo las propias)
//   api.enviar('guardar_ruta', { cuadrilla, paradas }) -> { act: hora que le puso la base }
//     con espero: { t, vista } (cambio que se quedó sin subir): si la base tiene algo más nuevo no guarda -> { superada, igual }

import { marcaDe, porPartes } from './delta.js';
import { esFallaServidor, esCaidaPasajera, SIN_RESPUESTA } from './errores.js';
import { esErrorDeRed } from './subsanaciones/cola_visitas.js';
import { rutaSuperada, mismaRuta, vistaDe } from './subsanaciones/prerutas.js';

var TZ = 'America/Bogota';
var PAGINA = { EJECUCION: 'EJECUCIÓN', OPERACION: 'OPERACIÓN' };
var POR_PAGINA = 1000; // Supabase entrega como máximo 1.000 filas por consulta

// Columna de la página -> columna de la tabla visitas, con su conversión al guardar
var CAMPOS = {
    'MICRORRUTA': ['microrruta', function (v) { return texto(v) && texto(v).toUpperCase(); }],
    'LOTE': ['lote', texto],
    'ÁREA M2': ['area_m2', numero],
    'ZONA': ['zona', function (v) { var m = String(v || '').match(/\d+/); return m ? Number(m[0]) : null; }],
    'CUADRILLA': ['cuadrilla', function (v) { return texto(String(v || '').replace(/^C\s*/i, '')); }],
    'FECHA DE EJECUCIÓN': ['fecha_ejecucion', fechaIso],
    'FECHA DE LA VISITA': ['fecha_visita', fechaIso],
    'INTERVENTOR': ['interventor', texto],
    'OBSERVACIONES NOVEDADES': ['observaciones', texto],
    'FECHA SUBSANACIÓN': ['fecha_subsanacion', fechaIso],
    'OBSERVACIÓN SUBSANACIÓN': ['observacion_subsanacion', texto],
    'EVIDENCIA': ['evidencia', function (v) { return String(v || '').split(/[\s,]+/).filter(Boolean); }],
    'REGISTRADO POR': ['registrado_por', texto],
};

// fila: la de la base; f: la que se va a crear
export function mismaVisita(fila, f) {
    var igual = function (k) { return String(fila[k] == null ? '' : fila[k]) === String(f[k] == null ? '' : f[k]); };
    var orden = function (r) { return JSON.stringify(Object.keys(r || {}).filter(function (k) { return r[k]; }).sort().map(function (k) { return [k, r[k]]; })); };
    return ['microrruta', 'lote', 'fecha_visita', 'fecha_ejecucion', 'observaciones'].every(igual) && orden(fila.respuestas) === orden(f.respuestas);
}

// ---------- Conversiones ----------
function texto(v) { var s = String(v == null ? '' : v).trim(); return s === '' ? null : s; }

// "1.234,5" (como lo escribe el formulario), "1234.5" o "1.234" -> 1234.5 / 1234.5 / 1234
function numero(v) {
    var s = String(v == null ? '' : v).trim().replace(/\s/g, '');
    if (!s) return null;
    if (s.indexOf(',') !== -1) s = s.replace(/\./g, '').replace(',', '.');
    else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
    var n = Number(s);
    return isNaN(n) ? null : n;
}

// dd/mm/aaaa o aaaa-mm-dd -> aaaa-mm-dd
function fechaIso(v) {
    var s = String(v || '').trim(), m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
    if (m) return m[3] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2);
    m = s.match(/^\d{4}-\d{2}-\d{2}/);
    return m ? m[0] : null;
}
// aaaa-mm-dd -> dd/mm/aaaa
function fechaTexto(v) { var m = String(v || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? m[3] + '/' + m[2] + '/' + m[1] : ''; }

// "dd/mm/aaaa HH:mm[:ss]" o "dd/mm/aaaa" (hora de Colombia) -> marca de tiempo con zona
function momentoIso(v) {
    var m = String(v || '').trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
    if (!m) return null;
    var z = function (n) { return ('0' + (n || 0)).slice(-2); };
    return m[3] + '-' + z(m[2]) + '-' + z(m[1]) + 'T' + z(m[4]) + ':' + z(m[5]) + ':' + z(m[6]) + '-05:00';
}
// marca de tiempo -> "dd/mm/aaaa HH:mm[:ss]" en hora de Colombia
var formato = new Intl.DateTimeFormat('en-GB', {
    timeZone: TZ, day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
});
function momentoTexto(v, conSegundos) {
    if (!v) return '';
    var p = {};
    formato.formatToParts(new Date(v)).forEach(function (x) { p[x.type] = x.value; });
    return p.day + '/' + p.month + '/' + p.year + ' ' + p.hour + ':' + p.minute + (conSegundos ? ':' + p.second : '');
}

function tipoBase(tipo) { return /OPERACI/i.test(String(tipo || '')) ? 'OPERACION' : 'EJECUCION'; }

// Fila de la tabla visitas -> registro como lo entregaba la hoja
export function aRegistro(v) {
    var r = {
        'ID': v.id,
        'TIPO': PAGINA[v.tipo],
        'MICRORRUTA': v.microrruta || '',
        'LOTE': v.lote || '',
        'ÁREA M2': v.area_m2 == null ? '' : Number(v.area_m2).toLocaleString('es-CO'),
        'ZONA': v.zona == null ? '' : String(v.zona),
        'CUADRILLA': v.cuadrilla || '',
        'FECHA DE EJECUCIÓN': fechaTexto(v.fecha_ejecucion),
        'FECHA DE LA VISITA': fechaTexto(v.fecha_visita),
        'INTERVENTOR': v.interventor || '',
        'OBSERVACIONES NOVEDADES': v.observaciones || '',
        'CANTIDAD DE NOVEDADES': String(v.cantidad_novedades || 0),
        'ESTADO': v.estado,
        'FECHA SUBSANACIÓN': fechaTexto(v.fecha_subsanacion),
        'OBSERVACIÓN SUBSANACIÓN': v.observacion_subsanacion || '',
        'EVIDENCIA': (v.evidencia || []).join(' '),
        'REGISTRADO POR': v.registrado_por || '',
        // Los pone la base de datos con el usuario de la sesión (0004_usuarios.sql); no se envían al guardar
        'SUBSANADO POR': v.subsanado_por || '',
        'MODIFICADO POR': v.modificado_por || '',
        'USUARIO': v.creado_por || '',   // id del usuario dueño de la visita (filtro del administrador)
        'ÚLTIMA MODIFICACIÓN': momentoTexto(v.actualizado, false),
        'ÍTEMS SUBSANADOS': (v.items_subsanados || []).join(' | '),
        'FECHA DE REGISTRO': momentoTexto(v.creado, true),
    };
    Object.keys(v.respuestas || {}).forEach(function (k) { r[k] = v.respuestas[k]; });
    return r;
}

// Fila de la tabla rutas -> como la entregaba la hoja "Rutas"
function aRuta(f) {
    return {
        cuadrilla: f.cuadrilla, lote: f.lote, fecha: fechaTexto(f.fecha_ejecucion), orden: f.orden == null ? '' : String(f.orden),
        cargada: momentoTexto(f.cargada, true), encurso: momentoTexto(f.en_curso, true),
        // Sin la migración 0008 la columna no existe: undefined, y se usa la marca guardada en el celular
        sinfotos: f.sin_fotos === undefined ? undefined : f.sin_fotos || '',
        // Sin la migración 0019: undefined, y «Para después» / «por llegada» se toman de este equipo
        despues: f.despues === undefined ? undefined : !!f.despues,
        llegada: f.por_llegada === undefined ? undefined : !!f.por_llegada,
        act: f.actualizado || '',
    };
}

function error(e, estado) {
    if (!e) return null;
    if (estado && !e.status) e.status = estado;   // la respuesta trae el 502/503 aparte del error
    var msg = e.message || String(e);
    if (e.code === 'PGRST301' || /JWT|not authenticated/i.test(msg)) msg = 'Su sesión venció; recargue la página e inicie sesión de nuevo';
    else if (e.code === '42501') msg = 'Su usuario no tiene permiso para esta acción';
    else if (/Failed to fetch|NetworkError|Load failed/i.test(msg)) msg = 'Sin conexión con la base de datos';
    else if (esFallaServidor(e)) msg = SIN_RESPUESTA;
    var salida = new Error(msg);
    // El mensaje en palabras ya no dice «timeout»: se marca, para que la visita quede en la cola de este equipo y no se pierda.
    // La falla interna se marca aparte: no va sola a la cola, pero tampoco es un rechazo que se pueda «Descartar»
    if (msg === SIN_RESPUESTA) {
        if (e.interna || (e.red !== true && esFallaServidor(e) && !esCaidaPasajera(e))) salida.interna = true;
        else if (esErrorDeRed(e)) salida.red = true;
    }
    return salida;
}
function revisar(res) { if (res.error) throw error(res.error, res.status); return res.data; }
// Sin red no se intenta: la librería reintenta varias veces y la página tardaría en mostrar lo guardado
function conRed() { if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new Error('Sin conexión con la base de datos'); }

export function crearApi(supabase) {
    // Nombres de todos los ítems (activos o no) por tipo: sirven para separar las respuestas del resto del registro
    var nombres = null;
    var sinClave = false;

    async function cargarItems() {
        var filas = revisar(await supabase.from('items').select('tipo, nombre, activo, orden').order('orden'));
        nombres = { EJECUCION: [], OPERACION: [] };
        filas.forEach(function (i) { nombres[i.tipo].push(i.nombre); });
        return filas;
    }

    // desdeIso: solo las visitas cambiadas desde esa marca. Sin ella, todas. La marca es el actualizado crudo
    // (aRegistro lo convierte en texto de pantalla y ya no sirve para la siguiente consulta).
    async function leerVisitas(desdeIso) {
        return porPartes(async function (a, b) {
            var q = supabase.from('visitas').select('*').order(desdeIso ? 'actualizado' : 'creado').order('id');
            if (desdeIso) q = q.gte('actualizado', desdeIso);
            return revisar(await q.range(a, b));
        }, POR_PAGINA);
    }

    function faltaVersion(e) {
        return !!e && (e.code === '42P01' || e.code === 'PGRST205' || /does not exist|could not find the table|rutas_version/i.test(e.message || ''));
    }
    // La hora de la pre-ruta de este usuario. Si la tabla todavía no existe, se bajan las paradas como antes.
    async function leerVersionRutas() {
        var res = await supabase.from('rutas_version').select('actualizado').maybeSingle();
        if (res.error) {
            if (faltaVersion(res.error)) return { falta: true };
            throw error(res.error);
        }
        return { version: res.data ? res.data.actualizado : null };
    }
    async function leerRutas() {
        return porPartes(async function (a, b) {
            return revisar(await supabase.from('rutas').select('*').order('cuadrilla').order('orden').order('id').range(a, b));
        }, POR_PAGINA);
    }
    // rutasVersion: hora ya confirmada en este equipo. Si la base sigue en esa hora, no se bajan las paradas.
    async function leer(opciones) {
        var desde = opciones && opciones.desde;
        var conocida = opciones && Object.prototype.hasOwnProperty.call(opciones, 'rutasVersion') ? opciones.rutasVersion : undefined;
        var r = await Promise.all([
            cargarItems(),
            supabase.from('recordatorios').select('texto').eq('activo', true).order('orden').then(revisar),
            leerVisitas(desde || null),
            leerVersionRutas().then(function (v) {
                if (!v.falta && conocida !== undefined && conocida === v.version) return { rutas: null, bajadas: false, version: v.version };
                return leerRutas().then(function (filas) {
                    var out = { rutas: filas.map(aRuta), bajadas: true };
                    if (!v.falta) out.version = v.version;
                    return out;
                });
            }),
        ]);
        var activos = function (tipo) { return r[0].filter(function (i) { return i.tipo === tipo && i.activo; }).map(function (i) { return i.nombre; }); };
        var pre = r[3];
        var salida = {
            items: activos('EJECUCION'), columnas: [],
            itemsOperacion: activos('OPERACION'), columnasOperacion: [],
            recordatorios: r[1].map(function (x) { return x.texto; }),
            registros: r[2].map(aRegistro),
            marca: marcaDe(r[2]),
            rutas: pre.rutas,
            rutasBajadas: pre.bajadas,
        };
        if (Object.prototype.hasOwnProperty.call(pre, 'version')) salida.versionRutas = pre.version;
        return salida;
    }

    // Registro de la página -> columnas de la tabla. Solo lo que viene en el registro (al editar no borra lo demás).
    function aFila(registro, tipo) {
        var f = {}, respuestas = {};
        Object.keys(registro).forEach(function (k) {
            if (CAMPOS[k]) f[CAMPOS[k][0]] = CAMPOS[k][1](registro[k]);
            else if (nombres[tipo].indexOf(k) !== -1 && texto(registro[k])) respuestas[k] = texto(registro[k]);
        });
        f.respuestas = respuestas;
        return f;
    }

    // Una visita que se quiso guardar y se quedó sin respuesta pudo haber entrado: antes de subirla otra vez desde la cola
    // se busca una idéntica de esta misma persona (tipo, lote, fechas, respuestas y observación)
    async function yaGuardada(f) {
        if (!f.fecha_visita || !(f.microrruta || f.lote)) return null;
        var u = (await supabase.auth.getUser()).data.user;
        if (!u) return null;
        var campo = f.microrruta ? 'microrruta' : 'lote';
        var filas = revisar(await supabase.from('visitas').select('*').eq('tipo', f.tipo).eq('fecha_visita', f.fecha_visita).eq('creado_por', u.id).eq(campo, f[campo]));
        return (filas || []).find(function (v) { return mismaVisita(v, f); }) || null;
    }

    async function crear(registro, tipoPagina, unaVez) {
        if (!nombres) await cargarItems();
        var tipo = tipoBase(tipoPagina || registro.TIPO), f = aFila(registro, tipo);
        f.tipo = tipo;
        var ya = unaVez ? await yaGuardada(f) : null;
        if (ya) return { registro: aRegistro(ya) };
        if (!f.registrado_por) {
            var u = (await supabase.auth.getUser()).data.user;
            if (u) f.registrado_por = u.email;
        }
        // Identificador del equipo (0047): queda en el registro, así la cola manda el mismo y la base no acepta dos
        if (!registro.CLAVE) registro.CLAVE = crypto.randomUUID();
        if (!sinClave) f.clave = registro.CLAVE;
        var res = await supabase.from('visitas').insert(f).select().single();
        if (res.error && f.clave && (res.error.code === 'PGRST204' || res.error.code === '42703') && /clave/.test(res.error.message || '')) {
            sinClave = true;   // la base todavía no tiene la 0047
            delete f.clave;
            res = await supabase.from('visitas').insert(f).select().single();
        }
        if (res.error && res.error.code === '23505' && /visitas_clave/.test(res.error.message || '')) {
            // Ya había entrado. Si después se corrigió en el equipo, queda lo último
            res = await supabase.from('visitas').select('*').eq('clave', f.clave).single();
            if (res.data && !mismaVisita(res.data, f)) res = await supabase.from('visitas').update(f).eq('id', res.data.id).select().single();
        }
        return { registro: aRegistro(revisar(res)) };
    }

    async function actualizar(id, registro) {
        if (!nombres) await cargarItems();
        var actual = revisar(await supabase.from('visitas').select('tipo, respuestas').eq('id', id).maybeSingle());
        if (!actual) throw new Error('No existe el registro ' + id);
        var f = aFila(registro, actual.tipo);
        // Respuestas de ítems que ya no están en el formulario (desactivados) se conservan
        f.respuestas = Object.assign({}, actual.respuestas, f.respuestas);
        return { registro: aRegistro(revisar(await supabase.from('visitas').update(f).eq('id', id).select().single())) };
    }

    async function eliminar(id) {
        var filas = revisar(await supabase.from('visitas').delete().eq('id', id).select('*'));
        if (!filas.length) {
            // Borrar lo que ya no está es un éxito (si no, la cola sin señal lo reintentaría para siempre). Si la fila se
            // sigue viendo, es que la base no dejó borrarla
            if (revisar(await supabase.from('visitas').select('id').eq('id', id).maybeSingle())) throw new Error('No se pudo eliminar ' + id + ': su usuario no tiene permiso para borrarlo');
            return { eliminado: id, fila: null, propia: false };
        }
        var u = (await supabase.auth.getUser()).data.user;
        return { eliminado: id, fila: filas[0], propia: !!u && filas[0].creado_por === u.id };
    }
    // ↶ Deshacer: la misma visita, con su número. La base pone como dueña a quien guarda: solo se ofrece con las propias
    async function restaurar(fila) {
        var u = (await supabase.auth.getUser()).data.user;
        if (!u || fila.creado_por !== u.id) throw new Error('La registró otra persona');
        return { registro: aRegistro(revisar(await supabase.from('visitas').insert(fila).select().single())) };
    }

    async function guardarRuta(cuadrilla, paradas, espero) {
        if (espero) {
            // Las reglas de la base solo dejan ver las propias
            var hay = revisar(await supabase.from('rutas').select('*').eq('cuadrilla', String(cuadrilla || '').trim().replace(/^C\s*/i, '')).order('orden')).map(aRuta);
            if (rutaSuperada(hay, espero)) return { superada: true, igual: mismaRuta(hay, paradas) };
        }
        var filas = revisar(await supabase.rpc('guardar_ruta', {
            cuadrilla: String(cuadrilla || ''),
            paradas: (paradas || []).map(function (p) {
                return { lote: String(p.lote || ''), fecha: fechaIso(p.fecha) || '', cargada: momentoIso(p.cargada) || '', encurso: momentoIso(p.encurso) || '', sinfotos: String(p.sinfotos || ''),
                    despues: !!p.despues, llegada: !!p.llegada };
            }),
        }));
        return { act: vistaDe((Array.isArray(filas) ? filas : []).map(aRuta)) };
    }

    async function enviar(accion, datos) {
        try {
            if (accion === 'crear') return await crear(datos.registro || {}, datos.tipo, datos.unaVez);
            if (accion === 'actualizar') return await actualizar(datos.id, datos.registro || {});
            if (accion === 'eliminar') return await eliminar(datos.id);
            if (accion === 'restaurar') return await restaurar(datos.fila);
            if (accion === 'guardar_ruta') return await guardarRuta(datos.cuadrilla, datos.paradas, datos.espero);
        } catch (e) { throw error(e); }
        throw new Error('Acción no válida: ' + accion);
    }

    return {
        leer: function (opciones) { return Promise.resolve().then(conRed).then(function () { return leer(opciones || null); }).catch(function (e) { throw error(e); }); },
        enviar: function (accion, datos) { return Promise.resolve().then(conRed).then(function () { return enviar(accion, datos); }); },
    };
}
