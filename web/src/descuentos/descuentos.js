// 💸 Descuentos: lógica sin pantalla. Un descuento (documento) tiene un tipo, la fecha de la verificación, el sector, los
// campos del tipo, sus textos y una o varias filas, cada una con su microrruta, lote, área base, el área dibujada a
// descontar y el área que queda.
//
// Descuento: { id, tipo, fecha, sector, campos: { causa, lugar… }, textos: { titulo, intro, conclusion, localizacion, sitio },
//   filas: [{ mr, lote, cuad, areaBase, areaDescontar, manual (true si el área se escribió a mano), todo (true: se descuenta todo el lote, p. ej. cerrado), dibujo: [[lat, lon], …],
//     otras: [[[lat, lon], …], …] (partes ya terminadas: el área es la suma de todas), nuevo (true: lote nuevo de una adición, sin lote en la base), dir }],
//   estado: 'borrador' | 'emitido', creado, actualizado }
// Adición (tipo «adicion_…»): la misma estructura, pero el área se SUMA (areaDescontar guarda el área adicionada).
import { tipo, rellenar, faltantes, esAdicion } from './tipos.js';

var M_LAT = 110574;

// Área (m²) de un polígono [[lat, lon], …] (proyección plana local: sirve para lotes, no para un municipio entero)
export function areaM2(puntos) {
    if (!puntos || puntos.length < 3) return 0;
    var lat0 = puntos.reduce(function (s, p) { return s + p[0]; }, 0) / puntos.length, mLon = 111320 * Math.cos(lat0 * Math.PI / 180);
    var a = 0;
    for (var i = 0, j = puntos.length - 1; i < puntos.length; j = i++) {
        var xi = puntos[i][1] * mLon, yi = puntos[i][0] * M_LAT, xj = puntos[j][1] * mLon, yj = puntos[j][0] * M_LAT;
        a += (xj - xi) * (yj + yi);
    }
    return Math.abs(a / 2);
}
// Área de varios anillos (partes de un lote): suma de cada parte
export function areaAnillos(anillos) { return (anillos || []).reduce(function (s, r) { return s + areaM2(r); }, 0); }

// Número con puntos de miles, como en el documento (3.072)
export function m2(n) { return Math.round(Number(n) || 0).toLocaleString('es-CO'); }

// Partes dibujadas de una fila: las terminadas (otras) y la que se está dibujando, las que ya tienen 3 puntos o más
export function anillosDibujo(f) {
    return (f.otras || []).concat([f.dibujo || []]).filter(function (r) { return r && r.length >= 3; });
}
// Área a descontar (o a adicionar) de una fila: la escrita a mano, todo el lote (el área base) o la suma de las partes dibujadas
export function areaFila(f) { return f.manual ? Math.max(0, Number(f.areaDescontar) || 0) : f.todo ? Math.max(0, Math.round(Number(f.areaBase) || 0)) : Math.round(areaAnillos(anillosDibujo(f))); }
// Cómo queda el lote: área base menos lo descontado, o más lo adicionado
export function areaActualizada(f, adicion) {
    var base = Number(f.areaBase) || 0;
    return adicion ? Math.round(base + areaFila(f)) : Math.max(0, Math.round(base - areaFila(f)));
}
// Nombre de la fila: «Z6CC0153 - 1027», «Z6CC0153 - lote nuevo» o «lote nuevo (Calle 80 …)»
export function nombreFila(f) {
    if (f.nuevo) return f.mr ? f.mr + ' - lote nuevo' : 'lote nuevo' + (f.dir ? ' (' + f.dir + ')' : '');
    return (f.mr || '') + (f.lote && !/^N\/?A$/i.test(f.lote) ? ' - ' + f.lote : '');
}

// «Z6CC0153 - 1027», «A y B», «A, B y C»
export function textoLotes(filas) {
    var l = (filas || []).filter(function (f) { return f.mr || f.nuevo; }).map(nombreFila);
    return l.length <= 1 ? l.join('') : l.slice(0, -1).join(', ') + ' y ' + l[l.length - 1];
}

// Lo escrito («Z6CC0153 1027», «1027», «z6cc153», «Z6CC0153-1027») → { mr, lote } con lo que haya en los datos de lotes.
// lotes: { 'Z6CC0153': { lote: '1027', area, cuad, d } } (direcciones_lotes.js). → { mr, lote, cuad, areaBase, dir } o null
export function buscarLote(texto, lotes) {
    var t = String(texto || '').toUpperCase().trim(), m = t.match(/Z\s*(\d+)\s*CC\s*(\d+)/), num = t.replace(/Z\s*\d+\s*CC\s*\d+/, '').match(/\d+/);
    var mr = m ? 'Z' + Number(m[1]) + 'CC' + ('000' + Number(m[2])).slice(-4) : '';
    var dato = function (k) { var x = lotes[k]; return x ? { mr: k, lote: String(x.lote || ''), cuad: String(x.cuad || ''), areaBase: Number(x.area) || 0, dir: x.d || '' } : null; };
    if (mr) return dato(mr) || null;
    if (!num) return null;
    var n = String(Number(num[0]));
    var k = Object.keys(lotes).filter(function (key) { return String(lotes[key].lote) === n; })[0];
    return k ? dato(k) : null;
}

// Sector del lote según las comunas y corregimientos del mapa (capa_comunas.js): «el corregimiento …» o «la comuna …»
var CORREGIMIENTOS = ['palmitas', 'san cristobal', 'altavista', 'santa elena', 'san antonio de prado'];
function sinTildes(s) { return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim(); }
export function textoSector(nombre) {
    if (!nombre) return '';
    return (CORREGIMIENTOS.indexOf(sinTildes(nombre)) !== -1 ? 'el corregimiento ' : 'la comuna ') + nombre;
}
function dentro(lat, lon, anillo) {
    var adentro = false;
    for (var i = 0, j = anillo.length - 1; i < anillo.length; j = i++) {
        var yi = anillo[i][0], xi = anillo[i][1], yj = anillo[j][0], xj = anillo[j][1];
        if ((yi > lat) !== (yj > lat) && lon < (xj - xi) * (lat - yi) / (yj - yi) + xi) adentro = !adentro;
    }
    return adentro;
}
// comunas: [{ n, anillos: [[[lat, lon], …]] }] → nombre de la comuna o corregimiento donde cae el punto ('' si ninguna)
export function comunaDe(lat, lon, comunas) {
    var c = (comunas || []).filter(function (x) { return x.n && x.anillos.some(function (r) { return dentro(lat, lon, r); }); })[0];
    return c ? c.n : '';
}
// Punto medio de unos anillos (para saber en qué comuna cae un lote)
export function centroAnillos(anillos) {
    var n = 0, la = 0, lo = 0;
    (anillos || []).forEach(function (r) { r.forEach(function (p) { la += p[0]; lo += p[1]; n++; }); });
    return n ? [la / n, lo / n] : null;
}

// Datos para los huecos de los textos
export function datosTexto(d) {
    var f = String(d.fecha || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    return Object.assign({}, d.campos || {}, { lotes: textoLotes(d.filas), sector: d.sector || '', fecha: f ? f[3] + '/' + f[2] + '/' + f[1] : '' });
}
// Textos del tipo con los huecos llenos (lo que se muestra al elegir el tipo o al tocar «Volver a armar los textos»)
export function textosDeTipo(clave, d) {
    var t = tipo(clave), datos = datosTexto(d), out = {};
    ['titulo', 'intro', 'conclusion', 'localizacion', 'sitio'].forEach(function (k) { out[k] = rellenar(t[k], datos); });
    return out;
}

// Qué falta para generar el documento → [textos] (vacío si está listo)
export function revisar(d) {
    var falta = [], adicion = esAdicion(d.tipo), que = adicion ? 'a adicionar' : 'a descontar';
    if (!d.filas || !d.filas.length) falta.push('agregar al menos un lote');
    (d.filas || []).forEach(function (f) {
        var nombre = nombreFila(f);
        var a = areaFila(f);
        if (!a) falta.push('el área ' + que + ' de ' + nombre + ' (dibújela en el mapa o escríbala)');
        else if (!adicion && f.areaBase && a > f.areaBase) falta.push('el área a descontar de ' + nombre + ' (' + m2(a) + ' m²) es mayor que su área base (' + m2(f.areaBase) + ' m²)');
        if (f.nuevo) { if (!String(f.dir || '').trim()) falta.push('la dirección del lote nuevo'); }
        else if (!f.areaBase) falta.push('el área base de ' + nombre);
        if (f.nuevo && !adicion) falta.push('un lote nuevo solo va en una adición: quítelo o elija un tipo de adición');
    });
    var t = d.textos || {}, huecos = [];
    if (!String(t.titulo || '').trim() || !String(t.intro || '').trim()) falta.push('el título y el texto del documento (toque «Volver a armar los textos»)');
    ['titulo', 'intro', 'conclusion', 'localizacion', 'sitio'].forEach(function (k) { faltantes(t[k]).forEach(function (h) { if (huecos.indexOf(h) === -1) huecos.push(h); }); });
    if (huecos.length) falta.push('llenar en los textos: ' + huecos.join(', '));
    return falta;
}

// Totales del documento (m²). descontar: la suma del área de las filas (la adicionada, si adicion)
export function totales(filas, adicion) {
    return (filas || []).reduce(function (t, f) { t.base += Number(f.areaBase) || 0; t.descontar += areaFila(f); t.actualizada += areaActualizada(f, adicion); return t; }, { base: 0, descontar: 0, actualizada: 0 });
}
// Nombre del PDF: «Descuento cerramiento Z6CC0153-1027 2026-11-13.pdf» o «Adición zona verde nueva lote nuevo 2026-12-12.pdf»
export function nombreArchivo(d) {
    var l = (d.filas || []).map(function (f) { return f.nuevo ? (f.mr ? f.mr + '-' : '') + 'lote nuevo' : f.mr + (f.lote ? '-' + f.lote : ''); });
    return ((esAdicion(d.tipo) ? 'Adición ' : 'Descuento ') + tipo(d.tipo).nombre.toLowerCase() + ' ' + (l.length > 3 ? l.slice(0, 3).join(' ') + ' y ' + (l.length - 3) + ' más' : l.join(' ')) + ' ' + (d.fecha || ''))
        .replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, ' ').trim() + '.pdf';
}
// Pie de las fotos: «Registro fotográfico de la microrruta Z6CC0153 - 1027» (con la fila a la que pertenece la foto)
export function pieFotos(f) { return f.nuevo && !f.mr ? 'Registro fotográfico del ' + nombreFila(f) : 'Registro fotográfico de la microrruta ' + nombreFila(f); }

// Excel del historial: una fila por lote descontado o adicionado, ordenadas por fecha
// → [[fecha dd/mm/aaaa, tipo, microrruta, lote, cuadrilla, base, a descontar o adicionar, actualizada, sector, estado, cómo se midió, clase]]
export function filasHistorial(lista) {
    var out = [];
    (lista || []).slice().sort(function (a, b) { return String(a.fecha || '').localeCompare(String(b.fecha || '')); }).forEach(function (x) {
        var f8 = String(x.fecha || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
        var ad = esAdicion(x.tipo);
        (x.filas || []).forEach(function (f) {
            out.push([f8 ? f8[3] + '/' + f8[2] + '/' + f8[1] : '', tipo(x.tipo).nombre, f.mr || '', f.nuevo ? 'Nuevo' : /^\d+$/.test(f.lote || '') ? Number(f.lote) : f.lote || '', f.cuad || '',
                Math.round(Number(f.areaBase) || 0), areaFila(f), areaActualizada(f, ad), x.sector || '', x.estado === 'emitido' ? 'Emitido' : 'Borrador', f.manual ? 'A mano' : f.todo ? 'Todo el lote' : 'Dibujo en el mapa',
                ad ? 'Adición' : 'Descuento']);
        });
    });
    return out;
}

// Fila de la base de datos (public.descuentos, 0027) ↔ descuento
export function aFila(d) {
    var t = totales(d.filas);
    return { id: d.id, tipo: d.tipo, fecha: d.fecha || null, sector: d.sector || '', campos: d.campos || {}, textos: d.textos || {},
        filas: (d.filas || []).map(function (f) { return { mr: f.mr, lote: f.lote, cuad: f.cuad || '', areaBase: Number(f.areaBase) || 0, areaDescontar: areaFila(f), manual: !!f.manual, todo: !!f.todo, dibujo: f.dibujo || [],
            otras: anillosDibujo({ otras: f.otras }), nuevo: !!f.nuevo, dir: f.dir || '', ubic: f.ubic || null,
            fotos: (f.fotos || []).filter(function (x) { return x && x.ruta; }).map(function (x) { return { ruta: x.ruta, pie: String(x.pie || '') }; }), imgActual: f.imgActual || '', imgDescontar: f.imgDescontar || '' }; }),
        area_descontar: t.descontar, estado: d.estado || 'borrador', actualizado: new Date().toISOString() };
}
export function deFila(r) {
    return { id: r.id, tipo: r.tipo, fecha: r.fecha || '', sector: r.sector || '', campos: r.campos || {}, textos: r.textos || {}, filas: r.filas || [],
        estado: r.estado || 'borrador', creado: r.creado || '', actualizado: r.actualizado || '', usuario: r.usuario || null };
}
// Coordenadas escritas o pegadas («6.2751, -75.5737», «6.2751 75.5737») → [lat, lon] si caen en Medellín y alrededores; si no, null
export function coordsDeTexto(t) {
    var m = String(t || '').match(/(-?\d{1,2}\.\d{3,})\s*[,;\s]\s*(-?\d{2,3}\.\d{3,})/);
    if (!m) return null;
    var la = +m[1], lo = +m[2];
    if (lo > 0) lo = -lo;
    return la > 5.9 && la < 6.6 && lo > -75.9 && lo < -75.3 ? [la, lo] : null;
}
export function nuevoId() {
    if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) { var r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16); });
}

// ---------- Datos que se llenan solos en una adición ----------
var NUMEROS = ['', 'una', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez'];
// «Qué zona verde es» / «Qué área falta en el lote», según lo dibujado (partes y m² de todas las filas). '' si no hay dibujo
export function descripcionAuto(d) {
    if (!esAdicion(d.tipo)) return '';
    var n = 0, area = 0;
    (d.filas || []).forEach(function (f) { var k = anillosDibujo(f).length; n += k || (f.manual && areaFila(f) ? 1 : 0); area += areaFila(f); });
    if (!n || !area) return '';
    var cuantas = NUMEROS[n] || String(n);
    if (d.tipo === 'adicion_ampliacion') {
        return n === 1 ? 'una franja de zona verde de ' + m2(area) + ' m² contigua al lote'
            : cuantas + ' franjas de zona verde contiguas al lote, que suman ' + m2(area) + ' m²';
    }
    return n === 1 ? 'una zona verde pública de ' + m2(area) + ' m²' : cuantas + ' zonas verdes públicas que suman ' + m2(area) + ' m²';
}
// Nombre bonito de una vía del índice de cruces: «calle 80» → «la Calle 80», «carrera 50D SUR» → «la Carrera 50D Sur»
function nombreVia(k) {
    return 'la ' + String(k).replace(/^\w/, function (c) { return c.toUpperCase(); }).replace(/ (SUR|ESTE)$/, function (s) { return s.charAt(0) + s.charAt(1) + s.slice(2).toLowerCase(); });
}
// «Dónde queda»: el cruce de calles más cercano al punto (índice de data/rapido/cruces.js: v = vías, c = {'i,j': [[lat,lon]…]}).
// Si el punto queda entre dos cruces de la misma vía → «la Calle 80 entre la Carrera 51 y la Carrera 50D»; si no,
// «la Calle 80 con la Carrera 51». '' si no hay un cruce a menos de 300 m
function clase(v) { return /^(calle|diagonal)/.test(v) ? 'calle' : /^(carrera|transversal)/.test(v) ? 'carrera' : v; }
export function lugarCercano(ix, lat, lon) {
    if (!ix || !ix.v || !ix.c) return '';
    var kx = 111320 * Math.cos(lat * Math.PI / 180), ky = 110540, todos = [];
    Object.keys(ix.c).forEach(function (k) {
        var ij = k.split(',');
        ix.c[k].forEach(function (p) {
            var x = (p[1] - lon) * kx, y = (p[0] - lat) * ky;
            if (Math.abs(x) < 400 && Math.abs(y) < 400) todos.push({ a: ix.v[+ij[0]], b: ix.v[+ij[1]], x: x, y: y, d: Math.hypot(x, y) });
        });
    });
    todos.sort(function (p, q) { return p.d - q.d; });
    var m = todos[0];
    if (!m || m.d > 300) return '';
    // Otro cruce sobre una de las dos vías, del lado opuesto del punto (el punto queda entre los dos)
    for (var i = 1; i < todos.length; i++) {
        var o = todos[i], comun = [m.a, m.b].filter(function (v) { return v === o.a || v === o.b; });
        if (comun.length !== 1 || o.d > 300) continue;
        if (m.x * o.x + m.y * o.y >= 0) continue;
        var via = comun[0], c1 = via === m.a ? m.b : m.a, c2 = via === o.a ? o.b : o.a;
        if (c1 === c2 || clase(c1) === clase(via) || clase(c2) === clase(via)) continue;
        return nombreVia(via) + ' entre ' + nombreVia(c1) + ' y ' + nombreVia(c2);
    }
    return nombreVia(/^calle|^diagonal/.test(m.b) ? m.b : m.a) + ' con ' + nombreVia(/^calle|^diagonal/.test(m.b) ? m.a : m.b);
}

// Lo que se pierde al quitar un lote del documento (su dibujo y sus fotos o imágenes puestas a mano). '' = nada
export function loQueSePierde(f, medio) {
    var dibujo = (f.dibujo || []).length + (f.otras || []).length > 0, md = medio || {};
    var fotos = Math.max((md.fotos || []).length, (f.fotos || []).length);
    var propias = [md.actual, md.descontar].filter(function (x) { return x && x.propia; }).length;
    var l = [];
    if (dibujo) l.push('el área dibujada');
    if (fotos) l.push(fotos === 1 ? '1 foto' : fotos + ' fotos');
    if (propias) l.push(propias === 1 ? '1 imagen puesta a mano' : propias + ' imágenes puestas a mano');
    return l.join(', ');
}

// ¿Los textos siguen como los armó la app (armados)? Solo entonces se pueden rearmar sin perder lo escrito a mano
export function sinTocar(textos, armados) {
    var plano = function (t) { return String(t || '').replace(/\s+/g, ' ').trim(); };
    return !!armados && ['titulo', 'intro', 'conclusion', 'localizacion', 'sitio'].every(function (k) { return plano((textos || {})[k]) === plano(armados[k]); });
}
