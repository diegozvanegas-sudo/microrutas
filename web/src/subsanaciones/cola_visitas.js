// Visitas que aún no están en la base. La base manda cuando acepta la fila; hasta entonces manda este equipo.
// Cada operación: { accion: 'crear'|'actualizar'|'eliminar', id, registro, tipo, t, pendiente, subiendo, idLocal }.
// Un alta usa id LOCAL-… El id SUB- u OPE- lo pone la base al aceptar.
import { calcularEstado } from './estado.js';
import { aTexto } from './util.js';

export var CLAVE = 'subsanaciones_visitas_cola';
export var MARCA = 'En este equipo · se sube al volver la señal';

var FECHAS = ['FECHA DE EJECUCIÓN', 'FECHA DE LA VISITA', 'FECHA SUBSANACIÓN'];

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

// Sustituye la operación de ese id. Borrar un LOCAL- lo quita de la cola y no llama a la base.
// Editar un alta local sigue siendo un alta (mismo id).
export function encolar(cola, op) {
    cola = (cola || []).slice();
    var id = op.id;
    var i = cola.findIndex(function (x) { return x.id === id || x.idLocal === id; });
    if (op.accion === 'eliminar' && esLocal(id)) return cola.filter(function (x) { return x.id !== id && x.idLocal !== id; });
    if (op.accion === 'eliminar') {
        var baja = { accion: 'eliminar', id: id, t: op.t, pendiente: true, subiendo: 0 };
        if (i === -1) cola.push(baja); else cola[i] = baja;
        return cola;
    }
    if (i !== -1 && cola[i].accion === 'crear') {
        var clave = (cola[i].registro || {}).CLAVE;   // el identificador de la visita no cambia al corregirla (0047)
        cola[i] = Object.assign({}, cola[i], {
            registro: clave ? Object.assign({}, op.registro, { CLAVE: clave }) : op.registro, tipo: op.tipo || cola[i].tipo, t: op.t, pendiente: true, subiendo: 0
        });
        return cola;
    }
    var item = {
        accion: op.accion, id: id, registro: op.registro, tipo: op.tipo, t: op.t, pendiente: true, subiendo: 0
    };
    if (i === -1) cola.push(item); else cola[i] = item;
    return cola;
}

// La base aceptó la operación. Se conserva un rato (t) para que una lectura que ya iba en camino no la borre.
export function confirmar(cola, id, registro) {
    return (cola || []).map(function (op) {
        if (op.id !== id && op.idLocal !== id) return op;
        if (op.accion === 'eliminar') return Object.assign({}, op, { pendiente: false, subiendo: 0 });
        var nid = registro && registro.ID ? registro.ID : op.id;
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
        if (op.accion === 'eliminar') {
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
        return Object.assign({}, op, { subiendo: ahora });
    });
}

// Junta el resultado de una subida con la cola guardada, que pudo cambiar mientras subía (otra pestaña, el mapa u otra edición).
// Lo que no se envió queda igual; lo que se corrigió mientras subía sigue pendiente, ya con el id de la base.
export function fusionar(actual, enviadas, subidas) {
    var cola = (actual || []).slice();
    (subidas || []).forEach(function (s) {
        var op = (enviadas || []).find(function (x) { return x.id === s.id; });
        var i = cola.findIndex(function (x) { return x.id === s.id || x.idLocal === s.id; });
        if (!op || i === -1) return;
        var igual = cola[i].t === op.t;
        if (!s.ok) { if (igual) cola[i] = Object.assign({}, cola[i], { subiendo: 0 }); return; }
        if (igual || !cola[i].pendiente) { cola = confirmar(cola, s.id, s.registro); return; }
        var nid = (s.registro && s.registro.ID) || s.id, sigue = cola[i];
        cola[i] = sigue.accion === 'eliminar' ? Object.assign({}, sigue, { id: nid, subiendo: 0 })
            : { accion: 'actualizar', id: nid, idLocal: s.id !== nid ? s.id : undefined, registro: sigue.registro, tipo: sigue.tipo, t: sigue.t, pendiente: true, subiendo: 0 };
    });
    return cola;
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
