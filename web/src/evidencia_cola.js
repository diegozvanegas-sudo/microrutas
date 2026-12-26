// 📷 Evidencia sin señal: el PDF de las fotos queda en este equipo (los bytes en IndexedDB, la lista en localStorage) atado a su
// visita, y se sube a Drive después. La visita se guarda sin esperar las fotos; el enlace se le pone al subir.
import { esErrorDeRed, duenoDe } from './subsanaciones/cola_visitas.js';

export var CLAVE_EV = 'evidencias_cola', PDF = 'evidencia_pdf:';
export function leerEvidencias(almacen) { try { var v = JSON.parse(almacen.getItem(CLAVE_EV)); return Array.isArray(v) ? v : []; } catch (e) { return []; } }
// Solo las de esta cuenta: las fotos de otra persona esperan a que ella entre
export function evidenciasDe(almacen, cuenta) { return leerEvidencias(almacen).filter(function (x) { return !cuenta || duenoDe(almacen, x, cuenta) === cuenta; }); }
function escribir(almacen, l) { if (l.length) almacen.setItem(CLAVE_EV, JSON.stringify(l)); else almacen.removeItem(CLAVE_EV); }
function cambiar(almacen, id, d) { escribir(almacen, leerEvidencias(almacen).map(function (x) { return x.id === id ? Object.assign({}, x, d) : x; })); }

// dep.cuenta: id de quien tiene la sesión (firma lo que deja y solo sube lo suyo)
// dep: { almacen, guardarPdf(clave, bytes), leerPdf(clave), borrarPdf(clave) }
// d: { visita, nombre, fecha, destino, bytes, antes: el enlace que la visita tenía al guardarla (ese sí se reemplaza) }. Primero los bytes: una entrada en la lista siempre tiene su PDF
export async function dejarEvidencia(dep, d, ahora) {
    var id = ahora + '-' + Math.random().toString(36).slice(2, 7);
    await dep.guardarPdf(PDF + id, d.bytes);
    try { escribir(dep.almacen, leerEvidencias(dep.almacen).concat({ id: id, visita: d.visita, nombre: d.nombre, fecha: d.fecha, destino: d.destino, antes: String(d.antes || '').trim(), t: ahora, usuario: dep.cuenta || undefined })); }
    catch (e) { await dep.borrarPdf(PDF + id); throw e; }
    return id;
}
// La visita LOCAL-… ya tiene número de la base: su evidencia pasa a ese número. subidas: [{ id, ok, registro }]
export function pasarEvidencias(almacen, subidas) {
    var a = {};
    (subidas || []).forEach(function (s) { if (s.ok && s.registro && s.registro.ID && s.registro.ID !== s.id) a[s.id] = s.registro.ID; });
    var l = leerEvidencias(almacen);
    if (l.some(function (x) { return a[x.visita]; })) escribir(almacen, l.map(function (x) { return a[x.visita] ? Object.assign({}, x, { visita: a[x.visita] }) : x; }));
}
// Las que no van a subir nunca: la visita ya no existe o el PDF no está. No se borran solas: se ofrece descargar o descartar.
// enEquipo(id) → true si la visita LOCAL-… sigue en la cola · visita(id) → registro o null
export function evidenciasSinDestino(dep) {
    return evidenciasDe(dep.almacen, dep.cuenta).filter(function (x) {
        if (x.sinPdf) return true;
        if (/^LOCAL-/.test(x.visita)) return !!dep.enEquipo && !dep.enEquipo(x.visita);
        return !!x.sinVisita && !(dep.visita && dep.visita(x.visita));   // si se deshizo el borrado, vuelve a subir
    });
}
export async function quitarEvidencia(dep, id) {
    escribir(dep.almacen, leerEvidencias(dep.almacen).filter(function (x) { return x.id !== id; }));
    try { await dep.borrarPdf(PDF + id); } catch (e) { /* queda suelto, no estorba */ }
}
// dep suma: espera(id) → true si la visita está en cola o abierta (al guardarse pisaría el enlace) · subir(bytes, nombre, fecha, destino) → { enlace } · visita(id) → registro o null · actualizar(id, cambio) → registro
// → { subidas: [registro], conEnlace: [visita], esperan, error }. Sin señal se para; otro error no frena a las demás
export async function subirEvidencias(dep) {
    var r = { subidas: [], conEnlace: [], esperan: 0, error: null }, l = evidenciasDe(dep.almacen, dep.cuenta);
    var fuera = evidenciasSinDestino(dep).map(function (x) { return x.id; });
    for (var i = 0; i < l.length; i++) {
        var x = l[i];
        if (fuera.indexOf(x.id) !== -1) continue;
        if (/^LOCAL-/.test(x.visita) || dep.espera(x.visita)) { r.esperan++; continue; }   // primero la visita
        try {
            var enlace = x.enlace;
            if (!enlace) {
                var bytes = await dep.leerPdf(PDF + x.id);
                if (!bytes) cambiar(dep.almacen, x.id, { sinPdf: true });
                if (!bytes) throw new Error('El PDF «' + x.nombre + '» ya no está en este equipo. Vuelva a elegir las fotos en la visita ' + x.visita + '.');
                enlace = (await dep.subir(bytes, x.nombre, x.fecha, x.destino)).enlace;
                cambiar(dep.almacen, x.id, { enlace: enlace });   // si falla lo que sigue, no se sube otra vez
            }
            var v = dep.visita(x.visita), hay = String((v && v.EVIDENCIA) || '').trim();
            // Si alguien le puso otro enlace después, no se pisa: el PDF queda en Drive
            if (hay && hay !== enlace && hay !== x.antes) r.conEnlace.push(x.visita);
            else r.subidas.push(await dep.actualizar(x.visita, { EVIDENCIA: enlace }));
            await quitarEvidencia(dep, x.id);
        } catch (e) {
            r.error = e;
            if (/No existe el registro/.test((e && e.message) || '')) cambiar(dep.almacen, x.id, { sinVisita: true });
            if (esErrorDeRed(e)) break;
        }
    }
    return r;
}
