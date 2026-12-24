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

// «z2cc327», «z2 cc 0327» o «Z2-CC-0327» → Z2CC0327. Un código de barrido (Z7R191) no coincide.
export function codigoMicrorruta(v) {
    var s = String(v || '').trim().toUpperCase().replace(/[\s._-]+/g, '');
    var m = /^Z(\d+)CC0*(\d+)$/.exec(s);
    if (!m) return '';
    var n = String(Number(m[2]));
    if (n.length > 4) return '';
    return 'Z' + Number(m[1]) + 'CC' + ('0000' + n).slice(-4);
}

// «lote 532» o «L532» → 532. Un número pelado no entra: eso lo resuelve quien busca.
export function numeroLote(v) {
    var m = String(v || '').trim().toUpperCase().match(/^(?:LOTE|L)\s*0*(\d+)$/);
    return m ? String(Number(m[1])) : '';
}

function claveToken(v) {
    v = String(v || '').trim().toUpperCase();
    return /^\d+$/.test(v) ? String(+v) : v;
}

// Parte lo escrito en lotes, microrrutas o palabras. «lote 532, z2 cc 0327» son dos búsquedas.
export function partesBusqueda(texto) {
    var t = String(texto || '').trim();
    if (!t) return [];
    var una = codigoMicrorruta(t);
    if (una) return [una];
    var unLote = numeroLote(t);
    if (unLote) return [unLote];
    var trozos = t.split(/\s*,\s*/);
    if (trozos.length > 1) {
        var junto = [];
        trozos.forEach(function (x) { partesBusqueda(x).forEach(function (p) { junto.push(p); }); });
        return junto;
    }
    var palabras = t.split(/\s+/), res = [], i = 0;
    while (i < palabras.length) {
        var tres = palabras.slice(i, i + 3).join(' ');
        var dos = palabras.slice(i, i + 2).join(' ');
        var mr3 = i + 2 < palabras.length && codigoMicrorruta(tres);
        var mr2 = i + 1 < palabras.length && codigoMicrorruta(dos);
        var mr1 = codigoMicrorruta(palabras[i]);
        var l2 = i + 1 < palabras.length && numeroLote(dos);
        var l1 = numeroLote(palabras[i]);
        if (mr3) { res.push(mr3); i += 3; }
        else if (mr2) { res.push(mr2); i += 2; }
        else if (mr1) { res.push(mr1); i += 1; }
        else if (l2) { res.push(l2); i += 2; }
        else if (l1) { res.push(l1); i += 1; }
        else { res.push(claveToken(palabras[i])); i += 1; }
    }
    return res;
}

function detalleCuad(c) { return 'Cuadrilla ' + (c === 'sin' ? 'sin número' : c); }

// Hasta 8 sugerencias: lote, microrruta o barrio, sin importar tildes ni mayúsculas.
// datos: { lotes: { "532": "2" }, mrs: { "Z2CC0327": "1" }, barrios: [{ t, cuads }], textos: [] }
export function sugerir(consulta, datos) {
    datos = datos || {};
    var q = String(consulta || '').trim();
    if (q.length < 2) return [];
    var partes = partesBusqueda(q);
    var palabras = sinTildes(q).split(/[\s,]+/).filter(Boolean);
    var esCodigo = partes.length === 1 && (/^\d+$/.test(partes[0]) || /^Z\d/.test(partes[0]) || !!codigoBarrido(partes[0]) || !!codigoRuta(partes[0]));
    var salida = [];
    function poner(item) {
        if (salida.length >= 8) return;
        if (salida.some(function (x) { return x.tipo === item.tipo && x.valor === item.valor; })) return;
        salida.push(item);
    }
    partes.forEach(function (p) {
        if (/^Z\d+CC\d{4}$/.test(p) && datos.mrs && datos.mrs[p]) poner({ tipo: 'mr', valor: p, etiqueta: p, detalle: detalleCuad(datos.mrs[p]) });
        if (/^\d+$/.test(p) && datos.lotes && datos.lotes[p]) poner({ tipo: 'lote', valor: p, etiqueta: 'Lote ' + p, detalle: detalleCuad(datos.lotes[p]) });
    });
    if (!esCodigo) (datos.barrios || []).forEach(function (b) {
        if (palabras.length && todasLasPalabras(b.t, palabras)) poner({ tipo: 'barrio', valor: b.t, etiqueta: b.t, detalle: 'Comuna o corregimiento', cuads: b.cuads || [] });
    });
    var pref = codigoMicrorruta(q) || q.toUpperCase().replace(/[\s._-]+/g, '');
    if (/^Z\d/.test(pref) && datos.mrs) Object.keys(datos.mrs).sort().forEach(function (k) {
        if (k.indexOf(pref) === 0) poner({ tipo: 'mr', valor: k, etiqueta: k, detalle: detalleCuad(datos.mrs[k]) });
    });
    var num = numeroLote(q) || (/^\d+$/.test(q) ? String(+q) : (partes.length === 1 && /^\d+$/.test(partes[0]) ? partes[0] : ''));
    if (num && datos.lotes) Object.keys(datos.lotes).sort(function (a, b) { return (+a) - (+b); }).forEach(function (k) {
        if (k.indexOf(num) === 0) poner({ tipo: 'lote', valor: k, etiqueta: 'Lote ' + k, detalle: detalleCuad(datos.lotes[k]) });
    });
    if (!esCodigo) (datos.textos || []).forEach(function (x) {
        if (palabras.length && todasLasPalabras(x.t, palabras)) poner({ tipo: x.tipo || 'texto', valor: x.valor, etiqueta: x.etiqueta || x.t, detalle: x.detalle || '', cuads: x.cuads });
    });
    return salida;
}
