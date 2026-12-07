// Lee los mensajes de WhatsApp de las cuadrillas para armar la pre-ruta.
// "Lotes ejecutados el 14-10-2026 por la cuadrilla #2 \n 532 \n 371" -> fecha, cuadrilla y lotes
// "Buenos días Cuadrilla #4 inicia labores Lote de inicio Z2cc0339" -> tipo 'curso': la cuadrilla está trabajando ahí ahora
// "Terminó el lote 532, pasamos al 371": lo de antes de "pasamos" ya se ejecutó, lo de después está en ejecución
// "Z1cc0074 (80) sin fotos por orden público": el lote va en sinFotos con el motivo (no se le pueden tomar fotos)
// La cuadrilla llega como "cuadrilla #2", "Cuadrilla: 4" o "C4". "Z1cc0062 (68)" es un solo lote: el número entre
// paréntesis se usa si la programación no tiene esa microrruta
// Espartillos: "04_05_ES_0177" (también "04 05 ES 0177") se lee como un código más, tal cual.
// Varias cuadrillas en un mensaje, cada una en su renglón ("Cuadrilla 2 / 05_17_ES_0121 / Cuadrilla 4 / …"): cada lote
// queda con la cuadrilla del encabezado de arriba (porCuad) y cuad queda vacía para que la pre-ruta los reparta.

var RE_HECHO = /ejecutad|terminad|terminamos|termin[oó]|finaliz|culmin|realizad/i;
var RE_SIN_FOTOS = /orden\s+p[uú]blico|sin\s+(registro\s+)?fotogr|sin\s+fotos?\b|no\s+(se\s+)?(pudo|puede|pudieron|permiti\w*)\s+(tomar\s+)?fotos?/i;
var RE_CURSO = /inici|empez|empiez|comenz|comienz|arranc|en ejecuci|ejecutando|trabajando|contin[uú]|seguimos|nos encontramos|pasamos|nos dirigimos|vamos/i;

var RE_FECHA = /(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{4}|\d{2})\b/;
// Horas de WhatsApp ("16:37", "[4:35 p. m., …]"): no son lotes
var RE_HORA = /\b\d{1,2}:\d{2}(?::\d{2})?(?:\s*[ap]\.?\s*m\b\.?)?/gi;
var RE_NOTA_CURSO = /((?:\bZ\d+[A-Z]{2}\d{3,5}(?:\s*\(\s*\d{1,5}\s*\))?|\b\d{1,5}\b(?:\s*\(\s*\d{1,5}\s*\))?)[^\S\n]*)([-–—:,]?[^\S\n]*(?:en\s+ejecuci[oó]n|iniciad[oa]|en\s+curso)[^\S\n]*)$/gim;
// Encabezado de cuadrilla en su propio renglón: "Cuadrilla 2", "Cuadrilla #4", "C4", "Cuadrilla: 3"
var RE_CUAD_LINEA = /^[^\S\n]*\*?(?:cuadrilla|C)[^\S\n]*(?:n[°º.o]*[^\S\n]*)?[#:]?[^\S\n]*(\d{1,2})\*?[^\S\n]*:?[^\S\n]*$/gim;
// Código de espartillo: comuna_barrio_ES_número; en los corregimientos el barrio trae letra (60_E1_ES_0163, 80_C2_ES_0087)
var RE_ESPARTILLO = /^\d{2}_[A-Z0-9]{2}_ES_\d{3,5}$/;
export function esEspartillo(id) { return RE_ESPARTILLO.test(String(id || '')); }
function aIso(m) { return (m[3].length === 2 ? '20' + m[3] : m[3]) + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2); }

// LOTES: programación por microrruta (data/direcciones_lotes.js), para pasar códigos Z..CC.... a número de lote
export function parsearMensaje(texto, LOTES) {
    var t = String(texto || '').replace(RE_HORA, ' '), fecha = '', cuad = '', m, lotes = [], enCurso = [];
    m = t.match(RE_FECHA);
    if (m) { fecha = aIso(m); t = t.replace(new RegExp(RE_FECHA.source, 'g'), ' '); }   // la primera fecha manda; ninguna es lote
    // Varias cuadrillas, cada una en su renglón: se guarda dónde empieza cada una y el número se borra (no es un lote)
    var cabezas = [], cuads = [];
    t = t.replace(RE_CUAD_LINEA, function (x, n, pos) {
        cabezas.push({ pos: pos, cuad: String(+n) });
        if (cuads.indexOf(String(+n)) === -1) cuads.push(String(+n));
        return x.replace(/[^\n]/g, ' ');
    });
    if (cuads.length === 1) cuad = cuads[0];
    else if (!cuads.length) {
        m = t.match(/cuadrilla\s*(?:n[°º.o]*\s*)?[#:]?\s*(\d+)/i) || t.match(/\bC\s?(\d{1,2})\b/i);
        if (m) { cuad = String(+m[1]); t = t.replace(m[0], ' '); }
    }
    var cuadEn = function (i) {
        var c = '';
        cabezas.forEach(function (h) { if (h.pos <= i) c = h.cuad; });
        return c;
    };
    // Nota al final del renglón de un lote ("Z2CC0106 (295) – en ejecución"): solo ese lote está en ejecución. La nota se
    // borra (con espacios, para no mover las posiciones) para que no ponga en ejecución a todo el mensaje.
    var notas = [];
    t = t.replace(RE_NOTA_CURSO, function (x, lote, nota, pos) {
        notas.push([pos, pos + x.length]);
        return lote + nota.replace(/[^\n]/g, ' ');
    });
    var pc = t.search(RE_CURSO), ph = t.search(RE_HECHO);
    // ¿El lote que está en la posición i del mensaje está en ejecución?
    var esCurso = function (i) {
        if (notas.some(function (n) { return i >= n[0] && i < n[1]; })) return true;
        if (pc === -1) return false;
        if (ph === -1) return true;
        return ph < pc ? i > pc : i < ph;
    };
    // Motivo por renglón: la nota va en el mismo renglón del lote
    var sinFotos = {}, motivo = function (i) {
        var fin = t.indexOf('\n', i), linea = t.slice(t.lastIndexOf('\n', i) + 1, fin === -1 ? t.length : fin);
        return !RE_SIN_FOTOS.test(linea) ? '' : /orden\s+p[uú]blico/i.test(linea) ? 'Orden público' : 'Sin fotos';
    };
    var re = /\b(\d{2})[_ ]([A-Z0-9]{2})[_ ]ES[_ ](\d{3,5})\b|\b(Z\d+[A-Z]{2}\d{3,5})\b(?:\s*\(\s*(\d{1,5})\s*\))?|\b\d{1,5}\b/gi;
    var porCuad = {};
    while ((m = re.exec(t))) {
        var v = m[0].toUpperCase();
        if (m[1]) v = m[1] + '_' + m[2].toUpperCase() + '_ES_' + m[3];
        else if (m[4]) {
            var z = m[4].toUpperCase();
            v = LOTES[z] && LOTES[z].lote && LOTES[z].lote !== 'NA' ? LOTES[z].lote : m[5] ? String(+m[5]) : z;
        } else v = String(+v);
        if (lotes.indexOf(v) !== -1) continue;
        lotes.push(v);
        if (cuads.length > 1 && cuadEn(m.index)) porCuad[v] = cuadEn(m.index);
        if (esCurso(m.index)) enCurso.push(v);
        if (motivo(m.index)) sinFotos[v] = motivo(m.index);
    }
    var tipo = !enCurso.length ? 'hecho' : enCurso.length === lotes.length ? 'curso' : 'mixto';
    return { fecha: fecha, cuad: cuad, lotes: lotes, enCurso: enCurso, tipo: tipo, sinFotos: sinFotos,
             porCuad: porCuad, cuads: cuads.length > 1 ? cuads : [] };
}

// Un texto con varios días ("Martes 01/12/2026 … Miércoles 02/12/2026 …"): un bloque por fecha, en orden de fecha.
// Cada renglón con fecha abre un bloque; lo de antes de la primera fecha va con el primero; la misma fecha dos veces se junta.
// Con una sola fecha (o ninguna) devuelve un solo bloque: la ventana sigue como siempre.
// -> [{ fecha: 'aaaa-mm-dd', texto }]
export function separarDias(texto) {
    var lineas = String(texto || '').split(/\r?\n/), antes = [], bloques = [], act = null;
    lineas.forEach(function (l) {
        var m = l.replace(RE_HORA, ' ').match(RE_FECHA);
        if (m) {
            var f = aIso(m);
            act = bloques.find(function (b) { return b.fecha === f; });
            if (!act) bloques.push(act = { fecha: f, lineas: [] });
        }
        (act ? act.lineas : antes).push(l);
    });
    if (bloques.length < 2) return [{ fecha: bloques.length ? bloques[0].fecha : '', texto: String(texto || '') }];
    bloques[0].lineas = antes.concat(bloques[0].lineas);
    return bloques.sort(function (a, b) { return a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : 0; })
        .map(function (b) { return { fecha: b.fecha, texto: b.lineas.join('\n') }; });
}

// Lo que el lector de imágenes confunde en los códigos de microrruta: "Z2CCO1O0" -> "Z2CC0100", "ZlCC0042" -> "Z1CC0042"
var OCR_DIGITO = { O: '0', o: '0', Q: '0', D: '0', I: '1', l: '1', i: '1', '|': '1', S: '5', s: '5', B: '8' };
export function limpiarOcr(texto) {
    var dig = function (s) { return s.replace(/[OoQDIli|SsB]/g, function (c) { return OCR_DIGITO[c]; }); };
    return String(texto || '').replace(/\b[Zz2]\s?([0-9Il|])\s?[Cc]\s?[Cc]\s?([0-9OoQDIli|SsB]{4})(?![0-9A-Za-z])/g, function (x, zona, num) {
        return 'Z' + dig(zona) + 'CC' + dig(num);
    });
}
