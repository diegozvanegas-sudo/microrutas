// Lotes que caben en el recuadro del mapa, para elegirlos con el teclado. La página solo pinta el resultado.
export function armarLista(items, caja, tope) {
    var max = tope == null ? 40 : Number(tope);
    if (!Number.isFinite(max) || max < 0) max = 40;
    var vistos = Object.create(null);
    var dentro = [];
    (items || []).forEach(function (it) {
        if (!it || it.id == null || vistos[it.id]) return;
        if (!cabe(it, caja)) return;
        vistos[it.id] = true;
        dentro.push({
            id: it.id,
            titulo: it.titulo == null ? '' : String(it.titulo),
            detalle: it.detalle == null ? '' : String(it.detalle),
            lat: Number(it.lat),
            lng: Number(it.lng)
        });
    });
    dentro.sort(function (a, b) { return a.titulo.localeCompare(b.titulo, 'es'); });
    return { items: dentro.slice(0, max), total: dentro.length };
}

function cabe(it, caja) {
    if (!caja) return false;
    var lat = Number(it.lat), lng = Number(it.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false;
    var sur = Number(caja.sur), norte = Number(caja.norte), oeste = Number(caja.oeste), este = Number(caja.este);
    if (![sur, norte, oeste, este].every(Number.isFinite)) return false;
    return lat >= sur && lat <= norte && lng >= oeste && lng <= este;
}
