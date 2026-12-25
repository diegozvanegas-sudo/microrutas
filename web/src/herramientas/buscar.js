// Buscar en todo: textos de la búsqueda, sin nada de la página, para probarlo con npm test.

// Filtro "or" de Supabase con lo escrito tal cual: comas, comillas, % y _ no cambian la consulta
export function filtroContiene(columnas, q) {
    var seguro = String(q).replace(/[\\%_]/g, '\\$&').replace(/["\\]/g, '\\$&');
    return columnas.map(function (c) { return c + '.ilike."%' + seguro + '%"'; }).join(',');
}
// Descuentos: el lote está dentro de las filas (jsonb), así que se busca aquí. Un número = lote exacto; si no, por texto
export function descuentosCon(lista, q) {
    var num = esNumeroLote(q), t = plano(q);
    return (lista || []).filter(function (d) {
        var filas = d.filas || [];
        if (num) return filas.some(function (f) { return f.lote && sinCeros(f.lote) === sinCeros(q); });
        var c = d.campos || {}, tit = (d.textos || {}).titulo;
        return plano([d.sector, tit].concat(Object.keys(c).map(function (k) { return c[k]; }), filas.map(function (f) { return f.mr; })).join(' ')).indexOf(t) !== -1;
    });
}
// Puntos críticos (los del plano y los agregados en campo), por texto y sin tildes
export function criticosCon(lista, q) {
    var t = plano(q);
    return (lista || []).filter(function (p) { return !p.quitado && plano([p.nombre, p.direccion, p.descripcion].join(' ')).indexOf(t) !== -1; });
}
function plano(s) { return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim(); }
// Un número puede ser un lote: se busca exacto para que "45" no traiga también el 145 y el 450
export function esNumeroLote(q) { return /^\d+$/.test(String(q).trim()); }
export function sinCeros(q) { return String(+q); }
