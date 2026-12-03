// «✅ Sin novedad» de un toque desde la ficha del mapa (mapa_rapido.html): rutas LV/RyT (✅ Revisión, tabla revisiones) y
// tramos a revisar (🧹 Aseo › 🚶 Tramos, tabla tramos_revisar). Arma la revisión con todo en OK y el mensaje para el grupo
// con las mismas funciones de esas secciones, así sale igual que si se hubiera llenado allá.
import { CHECKLIST, itemsNuevos, zonaDeCodigo, turnoPorHora } from '../revision/comun.js';
import { revisionRepetida } from '../revision/guia.js';
import { mensaje, sugerido, FORMATOS } from '../revision/mensajes.js';
import { normalTramo, mensajeTramo } from '../tramos/tramos.js';

function txt(v) { return String(v == null ? '' : v).trim(); }

// d: { id, tipo ('lv' | 'ryt'), ruta, hoy (aaaa-mm-dd), hora (0-23), turno (el elegido hoy en ✅ Revisión, si hay) }
// -> revisión como la guarda ✅ Revisión: el instrumento con cada punto de la ruta en 'si', verificación en operación
export function revisionSinNovedad(d) {
    d = d || {};
    var tipo = d.tipo === 'ryt' ? 'ryt' : 'lv', items = itemsNuevos(tipo);
    CHECKLIST[tipo].ruta.forEach(function (i) { items[i[0]] = 'si'; });
    return { id: txt(d.id), fecha: txt(d.hoy), turno: txt(d.turno) || turnoPorHora(d.hora == null ? 12 : d.hora), tipo: tipo, ruta: txt(d.ruta),
        zona: zonaDeCodigo(d.ruta), control: '', items: items, operarios: [], novedad: '', enlace: '' };
}
// Revisión de hoy de la misma ruta y servicio que ya está (la regla de ✅ Revisión) o null
export function repetidaDe(lista, r) { return revisionRepetida(lista || [], r); }
// Fila para la tabla revisiones (igual que fila() en src/revision/main.js)
export function filaRevision(r) {
    return { id: r.id, fecha: r.fecha, turno: r.turno, tipo: r.tipo, ruta: txt(r.ruta), zona: txt(r.zona), control: txt(r.control),
        items: r.items, operarios: r.operarios, novedad: r.novedad, enlace: r.enlace, actualizado: new Date().toISOString() };
}
// Mensaje para el grupo con el formato que se usó la última vez en ✅ Revisión (o el sugerido para el servicio)
export function mensajeRevision(r, formatoGuardado, hora) {
    var f = txt(formatoGuardado) || sugerido(r);
    if (!FORMATOS.some(function (x) { return x[0] === f; })) f = 'corto';
    return mensaje(r, f, {}, hora);
}

// Tramo revisado sin novedades: compañero y menciones de la última revisión (tramos_pref), fecha de hoy si no tenía
export function tramoSinNovedad(t, pref, hoy, hora) {
    pref = pref || {};
    var n = normalTramo(Object.assign({}, t, {
        estado: 'revisado', hallazgos: ['sin'], admin: false,
        companero: (pref.companeros || [])[0] || '', menciones: txt(pref.menciones), fecha: (t && t.fecha) || hoy, hora: Date.now()
    }));
    n.mensaje = mensajeTramo(n, hora);
    return n;
}
