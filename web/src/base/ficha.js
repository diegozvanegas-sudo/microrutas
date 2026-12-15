// Ficha de una fila de la 📚 Base de información (0039): además del texto que sale en los reportes, un mensaje largo,
// una dirección y el enlace a una foto (la foto no se guarda en la app, solo su enlace https).
//   limpiarFicha(x)        -> { datos: { texto, mensaje, direccion, foto } } o { error: 'qué corregir' }
//   enlaceMapa(direccion)  -> Google Maps de esa dirección (o de esas coordenadas) en Medellín; '' sin dirección
//   tieneFicha(f)          -> true si tiene mensaje, dirección o foto
//   recorte(t, n)          -> el texto en un renglón, de hasta n letras (con «…»)

export var MAX = { texto: 600, mensaje: 2000, direccion: 300, foto: 1000 };

function limpio(t) { return String(t == null ? '' : t).trim(); }

export function limpiarFicha(x) {
    x = x || {};
    var d = {
        texto: limpio(x.texto).replace(/\s+/g, ' '),
        mensaje: limpio(x.mensaje).replace(/\r\n?/g, '\n').replace(/\n{3,}/g, '\n\n'),
        direccion: limpio(x.direccion).replace(/\s+/g, ' '),
        foto: limpio(x.foto)
    };
    if (!d.texto) return { error: 'Escriba el texto, tal como va a salir en el reporte.' };
    if (d.texto.length > MAX.texto) return { error: 'El texto es muy largo (máximo ' + MAX.texto + ' letras). Lo demás puede ir en el mensaje.' };
    if (d.mensaje.length > MAX.mensaje) return { error: 'El mensaje es muy largo (máximo ' + MAX.mensaje + ' letras).' };
    if (d.direccion.length > MAX.direccion) return { error: 'La dirección es muy larga (máximo ' + MAX.direccion + ' letras).' };
    if (d.foto) {
        if (/^http:\/\//i.test(d.foto)) d.foto = 'https://' + d.foto.slice(7);
        else if (!/^https:\/\//i.test(d.foto) && /^[\w-]+(\.[\w-]+)+\//.test(d.foto)) d.foto = 'https://' + d.foto;
        if (!/^https:\/\/\S+$/i.test(d.foto) || d.foto.length > MAX.foto) return { error: 'El enlace de la foto debe ser una dirección web que empiece por https:// (por ejemplo, el enlace para compartir de Drive o Google Fotos).' };
    }
    return { datos: d };
}

export function enlaceMapa(direccion) {
    var t = limpio(direccion);
    if (!t) return '';
    var c = t.match(/^(-?\d{1,2}\.\d+)\s*[,;\s]\s*(-?\d{1,3}\.\d+)$/);
    var q = c ? c[1] + ',' + c[2] : /medell[ií]n/i.test(t) ? t : t + ', Medellín, Antioquia';
    return 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(q);
}

export function tieneFicha(f) { return !!(f && (limpio(f.mensaje) || limpio(f.direccion) || limpio(f.foto))); }

export function recorte(t, n) {
    var s = limpio(t).replace(/\s+/g, ' ');
    return s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s;
}
