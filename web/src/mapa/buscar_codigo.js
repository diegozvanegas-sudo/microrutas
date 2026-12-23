// Código de barrido, código de ruta y el filtro de palabras. El dibujo de la ruta se queda en la página.

// "Z7R191B_DOM", "Z7R191B", "R191B" o "R191" (trae la A y la B). Un lote es solo número: no coincide.
export function codigoBarrido(v) {
    var m = /^(?:Z\d+)?R(\d{3})([A-Z]?)(?:_[A-Z]+)?$/.exec(String(v).trim().toUpperCase().replace(/\s+/g, ''));
    return m && { n: m[1], l: m[2] };
}

// Código completo de LV, RyT o barrido nocturno (Z2R91LJ, Z7R215_DOM, Z7R417NOC).
export function codigoRuta(v) {
    v = String(v).trim().toUpperCase();
    return /^Z\d+R\d+[A-Z]*(?:_DOM)?$/.test(v) && v;
}

export function sinTildes(t) {
    return String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();
}

// Todas las palabras tienen que estar en el texto. Da igual la tilde y la mayúscula.
export function todasLasPalabras(texto, palabras) {
    var todo = sinTildes(texto);
    return (palabras || []).every(function (w) { return todo.indexOf(sinTildes(w)) !== -1; });
}
