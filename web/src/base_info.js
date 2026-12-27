// 📚 Base de información: la fuente única de las vías principales por zona y de los mensajes que se repiten en los
// reportes (RCD, voluminosos, material vegetal, otras actividades). Tabla public.base_info (0037): la leen todos los
// que tienen sesión y solo el administrador la cambia (base.html). La usan Revisión, Informe diario y Tramos a revisar.
// Sin señal (o sin la tabla todavía) se usa la última copia del equipo.
//
//   leerBase(supabase)              -> filas activas [{ id, clase, zona, texto, orden }] (o la copia del equipo)
//   viasPorZona(filas)              -> { '2': ['Carrera 65', …], … } en su orden
//   mensajesDe(filas, clase, zonas) -> textos de esa clase, primero los de esas zonas y luego los de cualquier zona
//   viasMarcadas(texto, zona)       -> vías que ya están en el renglón «Zona N: …» del texto
//   viaMarcada(texto, zona, via)    -> si esa vía ya está en su renglón
//   marcarVia(texto, zona, via, si) -> el texto con la vía puesta o quitada de su renglón «Zona N: …»
//   marcarVias(texto, zona, vias, si) -> lo mismo con varias a la vez («Marcar todas» y «Quitar todas»)
//   listaVias(texto)                -> las vías de todo el texto, una vez cada una y sin el «Zona N:»
//   viasSinRepetir(texto)           -> el texto sin vías repetidas en cada renglón «Zona N: …» (lo demás no se toca)
//   agregarRenglon(texto, frase)    -> el texto con la frase en un renglón aparte (si no estaba)

export var CLASES = [
    ['via', '🛣️ Vías principales', 'Una vía por renglón, de la zona elegida'],
    ['rcd', '🧱 RCD', 'Frases de RCD (escombros) como salen en el reporte'],
    ['voluminosos', '🛋️ Voluminosos', 'Frases de voluminosos como salen en el reporte'],
    ['vegetal', '🌿 Material vegetal', 'Frases de material vegetal como salen en el reporte'],
    ['otras', '📝 Otras actividades', 'Frases de otras actividades que se repiten']
];
export var CLASES_MENSAJE = CLASES.filter(function (c) { return c[0] !== 'via'; });
var CACHE = 'base_info_cache';

function limpio(t) { return String(t || '').trim(); }
function sinTildes(t) { return limpio(t).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' '); }
function porOrden(a, b) { return (a.orden || 0) - (b.orden || 0) || limpio(a.texto).localeCompare(limpio(b.texto)); }
export function ordenZonas(a, b) { return (Number(a) || 999) - (Number(b) || 999) || String(a).localeCompare(String(b)); }

export function copiaBase() {
    try { return JSON.parse(localStorage.getItem(CACHE)) || []; } catch (e) { return []; }
}
export async function leerBase(supabase, todas) {
    try {
        var q = supabase.from('base_info').select('id, clase, zona, texto, orden, activo').order('orden');
        var res = await q;
        if (res.error) throw res.error;
        var filas = res.data || [];
        try { localStorage.setItem(CACHE, JSON.stringify(filas)); } catch (e) { /* sin espacio: se sigue sin copia */ }
        return todas ? filas : filas.filter(function (f) { return f.activo !== false; });
    } catch (e) {
        var copia = copiaBase();
        return todas ? copia : copia.filter(function (f) { return f.activo !== false; });
    }
}

export function viasPorZona(filas) {
    var out = {};
    (filas || []).filter(function (f) { return f.clase === 'via' && f.activo !== false && limpio(f.texto); }).sort(porOrden).forEach(function (f) {
        var z = limpio(f.zona);
        (out[z] = out[z] || []).push(limpio(f.texto));
    });
    return out;
}
export function mensajesDe(filas, clase, zonas) {
    zonas = (zonas || []).map(String);
    var de = (filas || []).filter(function (f) { return f.clase === clase && f.activo !== false && limpio(f.texto); });
    var propias = de.filter(function (f) { return zonas.indexOf(limpio(f.zona)) !== -1; }).sort(porOrden);
    var generales = de.filter(function (f) { return !limpio(f.zona); }).sort(porOrden);
    var resto = de.filter(function (f) { return limpio(f.zona) && zonas.indexOf(limpio(f.zona)) === -1; }).sort(porOrden);
    var vistos = {};
    return propias.concat(generales, resto).map(function (f) { return limpio(f.texto); }).filter(function (t) {
        var k = sinTildes(t); if (vistos[k]) return false; vistos[k] = 1; return true;
    });
}

// ---------- Renglones «Zona N: vía, vía» (así los lee el reporte por zonas) ----------
var RENGLON_ZONA = /^\s*zona\s*(\d+)\s*[:-]\s*(.*)$/i;
// La coma dentro de un paréntesis es parte de la vía: «Carabobo (Carrera 52, costados oriental y occidental)».
// Un paréntesis sin cerrar cuenta como una letra más, para que no se trague las vías que siguen
function sinRepetir(vias) {
    var vistas = {};
    return vias.map(limpio).filter(function (v) { var k = sinTildes(v); if (!k || vistas[k]) return false; vistas[k] = 1; return true; });
}
function partesVia(resto) { return sinRepetir(String(resto || '').match(/(?:\([^()\n]*\)|[^,])+?(?=,|$)/g) || []); }
export function listaVias(texto) {
    return sinRepetir([].concat.apply([], String(texto || '').split('\n').map(function (l) {
        var m = RENGLON_ZONA.exec(l);
        return (m ? m[2] : l).match(/(?:\([^()]*\)|[^,;])+?(?=[,;]|$)/g) || [];
    })));
}
export function viasSinRepetir(texto) {
    return String(texto || '').split('\n').map(function (l) {
        var m = RENGLON_ZONA.exec(l);
        return m ? 'Zona ' + m[1] + ': ' + partesVia(m[2]).join(', ') : l;
    }).join('\n');
}
export function viasMarcadas(texto, zona) {
    var out = [];
    String(texto || '').split('\n').forEach(function (l) {
        var m = RENGLON_ZONA.exec(l);
        if (m && m[1] === String(zona)) out = out.concat(partesVia(m[2]));
    });
    return out;
}
// Una vía escrita con coma suelta («Calle 10, costado norte») queda en dos partes: está marcada si están todas
export function viaMarcada(texto, zona, via) {
    var ya = viasMarcadas(texto, zona).map(sinTildes), partes = partesVia(via);
    return !!partes.length && partes.every(function (p) { return ya.indexOf(sinTildes(p)) !== -1; });
}
export function marcarVias(texto, zona, vias, si) {
    return (vias || []).reduce(function (t, v) { return marcarVia(t, zona, v, si); }, texto || '');
}
export function marcarVia(texto, zona, via, si) {
    zona = String(zona); via = limpio(via);
    var suyas = partesVia(via).map(sinTildes);
    var lineas = String(texto || '').split('\n'), hecho = false;
    lineas = lineas.map(function (l) {
        var m = RENGLON_ZONA.exec(l);
        if (!m || m[1] !== zona || hecho) return l;
        hecho = true;
        var vias = partesVia(m[2]);
        if (si) vias = partesVia(vias.concat(via).join(', '));
        else vias = vias.filter(function (v) { return suyas.indexOf(sinTildes(v)) === -1; });
        return vias.length ? 'Zona ' + zona + ': ' + vias.join(', ') : null;
    }).filter(function (l) { return l !== null; });
    if (!hecho && si) {
        // Va en el orden de las zonas, antes de lo escrito a mano que no es de una zona
        var nueva = 'Zona ' + zona + ': ' + via, i = lineas.findIndex(function (l) { var m = RENGLON_ZONA.exec(l); return !m || ordenZonas(m[1], zona) > 0; });
        if (lineas.length === 1 && !limpio(lineas[0])) lineas = [nueva];
        else if (i === -1) lineas.push(nueva);
        else lineas.splice(i, 0, nueva);
    }
    return lineas.join('\n').replace(/^\n+|\n+$/g, '');
}
export function agregarRenglon(texto, frase) {
    frase = limpio(frase);
    var lineas = String(texto || '').split('\n').filter(function (l) { return limpio(l); });
    if (!frase || lineas.some(function (l) { return sinTildes(l) === sinTildes(frase); })) return lineas.join('\n');
    return lineas.concat(frase).join('\n');
}
export function tieneRenglon(texto, frase) {
    return String(texto || '').split('\n').some(function (l) { return sinTildes(l) === sinTildes(frase); });
}
// Tocar una frase: la pone si no estaba y la quita si ya estaba
export function alternarRenglon(texto, frase) {
    if (!tieneRenglon(texto, frase)) return agregarRenglon(texto, frase);
    return String(texto || '').split('\n').filter(function (l) { return limpio(l) && sinTildes(l) !== sinTildes(frase); }).join('\n');
}
