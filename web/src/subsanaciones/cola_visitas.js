// Visitas que aún no están en la base. La base manda cuando acepta la fila; hasta entonces manda este equipo.
// Cada operación: { accion: 'crear'|'actualizar'|'eliminar', id, registro, tipo, t, pendiente, subiendo, idLocal }.
// Un alta usa id LOCAL-… El id SUB- u OPE- lo pone la base al aceptar.
import { calcularEstado } from './estado.js';
import { aTexto } from './util.js';
import { esCaidaPasajera, esFallaServidor } from '../errores.js';

export var CLAVE = 'subsanaciones_visitas_cola';
export var MARCA = 'En este equipo · se sube al volver la señal';

var FECHAS = ['FECHA DE EJECUCIÓN', 'FECHA DE LA VISITA', 'FECHA SUBSANACIÓN'];

// La cuenta de la copia de visitas de este equipo (subsanaciones/main.js)
export var DUENO = 'subsanaciones_cache_usuario';
function colaEntera(almacen) { try { var c = JSON.parse(almacen.getItem(CLAVE)); return Array.isArray(c) ? c : []; } catch (e) { return []; } }
// De quién es algo sin subir: la cuenta que lo hizo. Lo guardado antes de llevar la firma es de la cuenta de la copia
export function duenoDe(almacen, x, cuenta) {
    if (x && x.usuario) return x.usuario;
    try { return almacen.getItem(DUENO) || cuenta || ''; } catch (e) { return cuenta || ''; }
}
// Cada cuenta solo ve, cambia y sube lo suyo. Al guardar, lo de las demás queda intacto. Sin cuenta no se filtra ni se firma
export function leerColaDe(almacen, cuenta) {
    return colaEntera(almacen).filter(function (op) { return !cuenta || duenoDe(almacen, op, cuenta) === cuenta; });
}
export function guardarColaDe(almacen, cuenta, cola) {
    var ajenas = !cuenta ? [] : colaEntera(almacen).filter(function (op) { return duenoDe(almacen, op, cuenta) !== cuenta; });
    almacen.setItem(CLAVE, JSON.stringify(ajenas.concat((cola || []).map(function (op) { return !cuenta || op.usuario === cuenta ? op : Object.assign({}, op, { usuario: cuenta }); }))));
}
// Antes de cambiar la cuenta de la copia: lo que no tenía firma queda a nombre de quien lo hizo
export function firmarLista(almacen, clave, cuenta) {
    var l;
    try { l = JSON.parse(almacen.getItem(clave)); } catch (e) { return; }
    if (!Array.isArray(l) || !l.some(function (x) { return x && !x.usuario; })) return;
    almacen.setItem(clave, JSON.stringify(l.map(function (x) { return x.usuario ? x : Object.assign({}, x, { usuario: duenoDe(almacen, x, cuenta) }); })));
}

export function esLocal(id) { return /^LOCAL-/.test(String(id || '')); }

export function idLocal(ahora, n) {
    return 'LOCAL-' + (ahora || Date.now()) + (n ? '-' + n : '');
}

// Fallo de red: se puede reintentar. Un rechazo de la base (no existe, permiso, dato inválido) no.
export function esErrorDeRed(err) {
    if (!err) return false;
    if (err.red === true) return true;
    if (err.red === false) return false;
    var nombre = String(err.name || ''), msg = String(err.message || err || '');
    if (nombre === 'TypeError' || /Retryable|Fetch/i.test(nombre)) return true;
    if (esCaidaPasajera(err)) return true;
    return /failed to fetch|network|load failed|offline|timeout|aborted|sin conexión/i.test(msg);
}

// La fila como se muestra en la lista mientras la base no la aceptó.
export function filaPendiente(op, anterior) {
    var r = Object.assign({}, op.registro);
    FECHAS.forEach(function (k) { if (r[k]) r[k] = aTexto(r[k]); });
    r.ID = op.id;
    r.LOCAL = true;
    r.ESTADO = calcularEstado(r, anterior || '');
    return r;
}

// La operación de una visita, se pida con el número de la base o con el LOCAL- que aún tenga la pantalla
export function opDe(cola, id) {
    return (cola || []).find(function (x) { return x.id === id || x.idLocal === id; });
}
export function idReal(cola, id) {
    var op = opDe(cola, id);
    return op && !esLocal(op.id) ? op.id : id;
}
// Se está subiendo ahora (en esta página o en otra): un cambio va a la cola, no directo a la base
export function enVuelo(op, ahora) {
    return !!(op && op.pendiente && op.subiendo && ahora - op.subiendo < 20000);
}
// Un alta con número de la base ya entró: es un cambio de esa visita (colas guardadas antes de este arreglo)
function comoQuedo(op) {
    return op.accion === 'crear' && !esLocal(op.id) ? Object.assign({}, op, { accion: 'actualizar' }) : op;
}
function conClave(registro) {
    if (!registro || registro.CLAVE || !globalThis.crypto || !crypto.randomUUID) return registro;
    return Object.assign({}, registro, { CLAVE: crypto.randomUUID() });
}

// Sustituye la operación de ese id. Borrar un LOCAL- lo quita de la cola y no llama a la base.
// Editar un alta local sigue siendo un alta (mismo id).
export function encolar(cola, op) {
    cola = (cola || []).slice();
    var i = cola.findIndex(function (x) { return x.id === op.id || x.idLocal === op.id; });
    var ant = i === -1 ? null : comoQuedo(cola[i]);
    // Si ya tiene número de la base, ese manda, aunque la pantalla todavía muestre el LOCAL-
    var id = ant && !esLocal(ant.id) ? ant.id : op.id, idLocalDe = ant ? ant.idLocal : undefined;
    var alta = !!ant && ant.accion === 'crear' && ant.pendiente;
    var item;
    if (op.accion === 'eliminar') {
        // Un alta que nunca salió del equipo se quita y ya. Si se envió, pudo entrar: se sube con la marca y luego se borra
        if (alta && (ant.enviada || ant.subiendo)) item = Object.assign({}, ant, { borrar: true, t: op.t, rechazo: undefined });
        else if (esLocal(id)) return cola.filter(function (x) { return x.id !== op.id && x.idLocal !== op.id; });
        else item = { accion: 'eliminar', id: id, idLocal: idLocalDe, t: op.t, pendiente: true, subiendo: 0 };
    } else if (alta) {
        var clave = (ant.registro || {}).CLAVE;   // el identificador de la visita no cambia al corregirla (0047)
        // «subiendo» se conserva: mientras ese envío no responda no sale otro
        item = Object.assign({}, ant, {
            registro: clave ? Object.assign({}, op.registro, { CLAVE: clave }) : op.registro, tipo: op.tipo || ant.tipo, t: op.t, borrar: undefined, rechazo: undefined
        });
    } else {
        var accion = esLocal(id) ? op.accion : 'actualizar';
        var registro = accion === 'crear' ? conClave(op.registro) : op.registro && Object.assign({}, op.registro, id !== op.id ? { ID: id } : {});
        item = { accion: accion, id: id, idLocal: idLocalDe, registro: registro, tipo: op.tipo || (ant && ant.tipo), t: op.t, pendiente: true, subiendo: 0 };
    }
    if (i === -1) cola.push(item); else cola[i] = item;
    return cola;
}

// La base aceptó la operación. Se conserva un rato (t) para que una lectura que ya iba en camino no la borre.
export function confirmar(cola, id, registro) {
    return (cola || []).map(function (op) {
        if (op.id !== id && op.idLocal !== id) return op;
        if (op.accion === 'eliminar') return Object.assign({}, op, { pendiente: false, subiendo: 0 });
        var nid = registro && registro.ID ? registro.ID : op.id;
        // Se eliminó mientras subía: ya se sabe el número, falta borrarla
        if (op.borrar && !esLocal(nid)) return { accion: 'eliminar', id: nid, idLocal: op.id !== nid ? op.id : op.idLocal, t: op.t, pendiente: true, subiendo: 0 };
        return {
            accion: 'crear', id: nid, idLocal: op.id !== nid ? op.id : op.idLocal,
            registro: registro || op.registro, tipo: op.tipo, t: op.t, pendiente: false, subiendo: 0
        };
    });
}

// registros: lo que llegó de la base (o la copia del equipo). desde: hora en que salió la lectura.
// desde null: es la copia del equipo, se conserva toda la cola. Si no, una operación ya subida
// solo se mantiene cuando la lectura salió antes del cambio.
export function mezclar(registros, cola, desde) {
    var vivas = (cola || []).filter(function (op) {
        if (op.pendiente) return true;
        if (desde == null) return true;
        return op.t >= desde;
    });
    var lista = (registros || []).filter(function (r) {
        if (!esLocal(r.ID)) return true;
        return vivas.some(function (op) { return op.id === r.ID; });
    });
    vivas.forEach(function (op) {
        if (op.accion === 'eliminar' || op.borrar) {
            lista = lista.filter(function (r) { return r.ID !== op.id; });
            return;
        }
        var i = lista.findIndex(function (r) { return r.ID === op.id; });
        var row = op.pendiente ? filaPendiente(op, i === -1 ? '' : lista[i].ESTADO) : Object.assign({}, op.registro);
        if (i === -1) lista.unshift(row); else lista[i] = row;
    });
    return { registros: lista, cola: vivas };
}

export function pendientes(cola) {
    return (cola || []).filter(function (op) { return op.pendiente; }).length;
}

// Marca las que se van a subir ahora. Otra pestaña no toma una que ya se está subiendo (subiendo reciente).
export function tomar(cola, ahora, espera) {
    espera = espera || 20000;
    return (cola || []).map(function (op) {
        if (!op.pendiente) return op;
        if (op.subiendo && ahora - op.subiendo < espera) return op;
        var lista = Object.assign({}, comoQuedo(op), { subiendo: ahora });
        if (lista.accion === 'crear') lista.enviada = true;
        // El identificador se pone antes de enviar y queda guardado: si la base la recibe y no alcanza a responder,
        // el reintento manda el mismo y no se crea dos veces (0047)
        if (lista.accion === 'crear') lista.registro = conClave(lista.registro);
        return lista;
    });
}

// Junta el resultado de una subida con la cola guardada, que pudo cambiar mientras subía (otra pestaña, el mapa u otra edición).
// Lo que no se envió queda igual; lo que se corrigió mientras subía sigue pendiente, ya con el id de la base.
export function fusionar(actual, enviadas, subidas) {
    var cola = (actual || []).slice();
    // Si un fallo cortó la vuelta, lo que no se alcanzó a enviar se suelta: el siguiente intento no tiene que esperar
    var probadas = (subidas || []).map(function (s) { return s.id; });
    var marca = ((enviadas || []).find(function (x) { return probadas.indexOf(x.id) !== -1; }) || {}).subiendo;
    if (marca) cola = cola.map(function (x) { return x.subiendo === marca && probadas.indexOf(x.id) === -1 ? Object.assign({}, x, { subiendo: 0 }) : x; });
    (subidas || []).forEach(function (s) {
        var op = (enviadas || []).find(function (x) { return x.id === s.id; });
        var i = cola.findIndex(function (x) { return x.id === s.id || x.idLocal === s.id; });
        if (!op || i === -1) return;
        var igual = cola[i].t === op.t;
        if (!s.ok) {
            // Rechazo de la base (no es la señal): queda anotado para que el usuario pueda descartar el cambio.
            // Una falla interna del servidor no es un rechazo: se conserva y se reintenta luego
            var falla = s.error && (s.error.interna || esFallaServidor(s.error));
            var motivo = s.red === false && s.error && !falla ? String(s.error.message || s.error) : '';
            if (/sesión venció/i.test(motivo)) motivo = '';
            // Se había eliminado y la base rechazó el alta: no hay nada que borrar
            if (motivo && cola[i].borrar) { cola.splice(i, 1); return; }
            cola[i] = Object.assign({}, cola[i], { subiendo: 0 }, igual && motivo ? { rechazo: motivo } : {});
            return;
        }
        if (igual || !cola[i].pendiente) { cola = confirmar(cola, s.id, s.registro); return; }
        var nid = (s.registro && s.registro.ID) || s.id, sigue = cola[i], antes = s.id !== nid ? s.id : sigue.idLocal;
        cola[i] = sigue.accion === 'eliminar' || sigue.borrar ? { accion: 'eliminar', id: nid, idLocal: antes, t: sigue.t, pendiente: true, subiendo: 0 }
            : { accion: 'actualizar', id: nid, idLocal: antes, registro: sigue.registro && Object.assign({}, sigue.registro, { ID: nid }), tipo: sigue.tipo, t: sigue.t, pendiente: true, subiendo: 0 };
    });
    return cola;
}

// Todo salió bien y quedó algo que se hizo mientras subía: se manda en otra vuelta. Con un fallo no, para no girar sin parar
export function quedaPorSubir(cola, subidas) {
    return !!(subidas || []).length && subidas.every(function (s) { return s.ok; }) && (cola || []).some(function (op) { return op.pendiente && !op.subiendo && !op.rechazo; });
}
// Cambios que la base rechazó y siguen en el equipo
export function rechazadas(cola) {
    return (cola || []).filter(function (op) { return op.pendiente && op.rechazo; });
}
export function descartar(cola, id) {
    return (cola || []).filter(function (op) { return op.id !== id; });
}

export async function subirPendientes(cola, marca, enviar) {
    var actual = (cola || []).slice();
    var subidas = [];
    var lote = actual.filter(function (op) { return op.pendiente && op.subiendo === marca; });
    for (var i = 0; i < lote.length; i++) {
        var op = lote[i];
        try {
            var d = await enviar(op);
            actual = confirmar(actual, op.id, d && d.registro);
            subidas.push({ id: op.id, ok: true, registro: d && d.registro });
        } catch (e) {
            actual = actual.map(function (x) { return x.id === op.id ? Object.assign({}, x, { subiendo: 0 }) : x; });
            subidas.push({ id: op.id, ok: false, red: esErrorDeRed(e), error: e });
            if (esErrorDeRed(e)) break;
        }
    }
    return { cola: actual, subidas: subidas };
}
