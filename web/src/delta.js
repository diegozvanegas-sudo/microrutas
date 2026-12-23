// Bajar solo lo que cambió. La pantalla pinta la copia del equipo; la base se pide por «actualizado».
// Una vez al día, si cambia la cuenta o si no hay copia, se baja todo: así se entera de lo que borraron.
// La marca guarda el «actualizado» tal cual llega de la base (no la fecha ya escrita para mostrar).
//
//   plan(marca, usuario, hoy, copia) -> { completo, desde }
//   aplicar(copia, llegaron, completo, marca, usuario, hoy, clave, marcaLlegada) -> { filas, marca }
//   mezclar(viejas, nuevas, clave)    -> las viejas con las nuevas encima, por id, sin tope
//   marcaDe(filas, campo)             -> el actualizado más nuevo, tal cual, o null
//   porPartes(pedir, tam)             -> junta las páginas (Supabase entrega 1.000)

export function pideCompleto(marca, usuario, hoy) {
    return !marca || !marca.desde || marca.usuario !== usuario || marca.completo !== hoy;
}

export function plan(marca, usuario, hoy, copia) {
    var hay = Array.isArray(copia) && copia.length > 0;
    var completo = !hay || pideCompleto(marca, usuario, hoy);
    return { completo: completo, desde: completo ? null : marca.desde };
}

// De dos textos de fecha de la base, el más nuevo. Si uno no se puede leer, se queda el otro.
export function masNueva(a, b) {
    if (!a) return b || null;
    if (!b) return a;
    var ta = Date.parse(a), tb = Date.parse(b);
    if (isNaN(ta)) return isNaN(tb) ? a : b;
    if (isNaN(tb)) return a;
    return ta >= tb ? a : b;
}

export function marcaDe(filas, campo) {
    campo = campo || 'actualizado';
    var mejor = null;
    (filas || []).forEach(function (f) {
        var v = f && f[campo];
        if (v && (!mejor || masNueva(v, mejor) === v)) mejor = v;
    });
    return mejor;
}

// clave: nombre del id ('id' en la base, 'ID' en la visita ya armada para la pantalla). Sin tope: el historial se conserva.
export function mezclar(viejas, nuevas, clave) {
    clave = clave || 'id';
    var porId = {}, sinId = [], orden = [];
    (viejas || []).concat(nuevas || []).forEach(function (f) {
        if (!f) return;
        var id = f[clave];
        if (id == null || id === '') { sinId.push(f); return; }
        var k = String(id);
        if (!Object.prototype.hasOwnProperty.call(porId, k)) orden.push(k);
        porId[k] = f;
    });
    return orden.map(function (k) { return porId[k]; }).concat(sinId);
}

// marcaLlegada: el actualizado crudo de lo que acaba de llegar, cuando la fila de la pantalla ya no lo trae (visitas).
export function aplicar(copia, llegaron, completo, marca, usuario, hoy, clave, marcaLlegada) {
    var filas = completo ? (llegaron || []).slice() : mezclar(copia, llegaron, clave);
    var desde = marcaLlegada || null;
    if (!completo) desde = masNueva(desde, marca && marca.desde);
    if (!desde) desde = marcaDe(filas);
    return {
        filas: filas,
        marca: desde ? {
            desde: desde,
            usuario: usuario || '',
            completo: completo ? hoy : (marca && marca.completo) || hoy
        } : null
    };
}

export async function porPartes(pedir, tam) {
    tam = tam || 1000;
    var filas = [];
    for (var desde = 0; ; desde += tam) {
        var pagina = await pedir(desde, desde + tam - 1);
        pagina = pagina || [];
        filas = filas.concat(pagina);
        if (pagina.length < tam) return filas;
    }
}
