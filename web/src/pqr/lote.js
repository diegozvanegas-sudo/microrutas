// Varios PQR de una vez (pqr.html · 📷 Varias fotos): cada foto es un PQR distinto. Aquí solo la lógica sin pantalla:
// qué pasa con cada foto leída (nueva, ya guardada, repetida en el mismo lote, sin ID o sin texto) y la fila que se guarda.
import { leerPqr, hablaDeCobro, hablaDeBarrido } from './plantillas.js';

function soloNumeros(s) { return String(s || '').replace(/\D/g, ''); }

// Texto leído de una foto -> { texto, campos: { id, fecha, nombre, telefono, direccion, barrio } }
export function camposDeTexto(texto) {
    var r = leerPqr(texto);
    return { texto: String(texto || ''), campos: { id: r.id, fecha: r.fecha, nombre: r.nombre, telefono: r.telefono, direccion: r.direccion, barrio: r.barrio } };
}

// items: [{ texto, campos, error }] en el orden de las fotos; guardados: los PQR de la lista (con radicado).
// A cada uno le pone estado: 'error' (no se leyó texto) · 'existe' (ese ID ya está guardado: ya, el guardado) ·
// 'repetida' (el mismo ID salió en una foto anterior de este lote: de, el número de esa foto) · 'sinid' · 'nuevo'.
// Y faltan: los datos importantes que no se leyeron (para revisarlos antes de guardar)
export function revisarLote(items, guardados) {
    var vistos = {};
    return items.map(function (it, i) {
        var c = it.campos || {}, id = soloNumeros(c.id), r = { estado: 'nuevo', ya: null, de: 0, faltan: [] };
        if (it.error || !String(it.texto || '').trim()) { r.estado = 'error'; return r; }
        if (!c.direccion) r.faltan.push('dirección');
        if (!c.nombre) r.faltan.push('nombre');
        if (!c.fecha) r.faltan.push('fecha');
        if (!id) { r.estado = 'sinid'; return r; }
        var ya = (guardados || []).find(function (p) { return soloNumeros(p.radicado) === id; });
        if (ya) { r.estado = 'existe'; r.ya = ya; return r; }
        if (vistos[id]) { r.estado = 'repetida'; r.de = vistos[id]; return r; }
        vistos[id] = i + 1;
        return r;
    });
}

// Se puede guardar: nuevo, o sin ID si la persona lo marca a sabiendas
export function sePuedeGuardar(estado) { return estado === 'nuevo' || estado === 'sinid'; }

// Filas para guardar, cada una con su id propio (queda en la foto leída): si el envío llegó pero la respuesta se perdió,
// el reintento manda los mismos id y la base no los crea dos veces
export function filasDeLote(items, ahora, nuevoId) {
    return items.map(function (it) {
        if (!it.id) it.id = nuevoId();
        return Object.assign({ id: it.id }, filaDeLote(it, ahora));
    });
}

// Fila para public.pqrs, como la de un PQR nuevo guardado a mano sin haber hecho la visita: abierto, con la queja leída.
// La visita queda vacía (no se inventa fecha ni resultado); cobro y barrido salen de la queja, como en el formulario
export function filaDeLote(it, ahora) {
    var c = it.campos || {};
    return {
        radicado: String(c.id || '').trim(), fecha_pqr: c.fecha || null, nombre: String(c.nombre || '').trim(),
        telefono: String(c.telefono || '').trim(), direccion: String(c.direccion || '').trim(), barrio: String(c.barrio || '').trim(),
        queja: String(it.texto || '').trim(), visita: { cobro: hablaDeCobro(it.texto), barrido: hablaDeBarrido(it.texto) }, respuesta: '',
        estado: 'abierto', actualizado: ahora || new Date().toISOString(),
    };
}
