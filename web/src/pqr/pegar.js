// PQR · pegar un pantallazo de la queja: saca la imagen de lo que se pegó (Ctrl+V) o del portapapeles (botón 📋 Pegar)

// Del evento paste (clipboardData): la primera imagen, o null si lo pegado es solo texto
export function imagenDePegado(datos) {
    if (!datos) return null;
    var items = Array.prototype.slice.call(datos.items || []);
    for (var i = 0; i < items.length; i++) {
        if (items[i].kind === 'file' && /^image\//.test(items[i].type)) {
            var f = items[i].getAsFile();
            if (f) return f;
        }
    }
    var files = Array.prototype.slice.call(datos.files || []);
    return files.find(function (f) { return /^image\//.test(f.type); }) || null;
}

// De navigator.clipboard.read(): { imagen: Blob } si hay imagen, si no { texto } (o null si no hay nada)
export async function leerPortapapeles(items) {
    for (var i = 0; i < items.length; i++) {
        var tipo = (items[i].types || []).find(function (t) { return /^image\//.test(t); });
        if (tipo) return { imagen: await items[i].getType(tipo) };
    }
    for (var j = 0; j < items.length; j++) {
        if ((items[j].types || []).indexOf('text/plain') >= 0) {
            var t = await (await items[j].getType('text/plain')).text();
            if (t.trim()) return { texto: t };
        }
    }
    return null;
}
