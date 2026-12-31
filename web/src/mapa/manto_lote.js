// 🌱 Manto Verde: las cuentas de un lote por secciones, sin pantalla ni base. Las usan el editor (manto_editor_ui.js), el Excel
// (manto_excel.js) y tools/generar_manto_verde.mjs. Se prueba en tests/manto_lote.test.mjs.
// Un lote editado («doc») es { mr, cuadrilla, descripcion, direccion, estado, nota, secciones, dibujos }. Una sección es
// { id, nombre, texto, g }: g es una lista de partes y cada parte [borde, hueco, …], comprimida como en data/rapido
// (enteros ×1e6: el primer punto y luego diferencias). «dibujos» son los de manto_dibujos (0044) que ya quedaron dentro.
import pc from 'polygon-clipping';

var KY = 111194.9e-6, KX = KY * Math.cos(6.28 * Math.PI / 180);   // metros por unidad (1e-6 grados)
var OX = -75600000, OY = 6250000;                                 // origen: con números chicos los cortes salen más exactos
export var MIN_PARTE = 1;                                         // m²: lo más chico que se conserva
export var MAX = { descripcion: 6000, direccion: 3000, nombre: 80, texto: 4000, nota: 1000, secciones: 250 };
export var ESTADOS = [['revisar', '⚪ Sin revisar'], ['clara', '🟢 Clara'], ['confirmar', '🟡 Por confirmar en campo'], ['sin_dibujo', '🔴 Por definir']];
export function textoEstado(e) { var x = ESTADOS.filter(function (o) { return o[0] === e; })[0]; return x ? x[1] : ESTADOS[0][1]; }

// ---------- Geometría ----------
export function abrirAnillo(plano) { var x = 0, y = 0, o = []; for (var i = 0; i + 1 < plano.length; i += 2) { x += plano[i]; y += plano[i + 1]; o.push([x - OX, y - OY]); } return o; }
export function cerrarAnillo(r) { var px = 0, py = 0, o = []; r.forEach(function (p) { var x = Math.round(p[0]) + OX, y = Math.round(p[1]) + OY; o.push(x - px, y - py); px = x; py = y; }); return o; }
export function abrir(g) { return (g || []).map(function (pol) { return pol.map(abrirAnillo); }); }
export function cerrar(m) { return m.map(function (pol) { return pol.map(cerrarAnillo); }); }
export function aGrados(p) { return [(p[0] + OX) / 1e6, (p[1] + OY) / 1e6]; }                 // [lon, lat]
export function deGrados(p) { return [Math.round(p[0] * 1e6) - OX, Math.round(p[1] * 1e6) - OY]; }
function anilloM2(r) { var s = 0; for (var i = 0, j = r.length - 1; i < r.length; j = i++) s += r[j][0] * r[i][1] - r[i][0] * r[j][1]; return Math.abs(s) / 2 * KX * KY; }
export function m2(pol) { return Math.max(0, pol.slice(1).reduce(function (a, h) { return a - anilloM2(h); }, anilloM2(pol[0]))); }
export function area(m) { return m.reduce(function (a, p) { return a + m2(p); }, 0); }
export function areaG(g) { return area(abrir(g)); }
export function caja(m) {
    var c = [Infinity, Infinity, -Infinity, -Infinity];
    m.forEach(function (pol) { pol[0].forEach(function (p) { c[0] = Math.min(c[0], p[0]); c[1] = Math.min(c[1], p[1]); c[2] = Math.max(c[2], p[0]); c[3] = Math.max(c[3], p[1]); }); });
    return c;
}
function seTocan(a, b) { return a[0] <= b[2] && b[0] <= a[2] && a[1] <= b[3] && b[1] <= a[3]; }
// Redondea, cierra los anillos y quita lo que no alcanza a ser una parte (astillas que dejan los cortes)
export function limpiar(m) {
    return m.map(function (pol) {
        var rs = pol.map(function (r) {
            var o = [];
            r.forEach(function (p) { var q = [Math.round(p[0]), Math.round(p[1])], u = o[o.length - 1]; if (!u || u[0] !== q[0] || u[1] !== q[1]) o.push(q); });
            if (o.length && (o[0][0] !== o[o.length - 1][0] || o[0][1] !== o[o.length - 1][1])) o.push(o[0].slice());
            return o;
        });
        if (rs[0].length < 4 || anilloM2(rs[0]) < MIN_PARTE) return null;
        return [rs[0]].concat(rs.slice(1).filter(function (r) { return r.length >= 4 && anilloM2(r) >= MIN_PARTE; }));
    }).filter(function (p) { return p && m2(p) >= MIN_PARTE; });
}
function operar(fn, m) { return m.length ? limpiar(fn(m)) : []; }
export function unir(m) { return operar(function (x) { return pc.union.apply(null, x.map(function (p) { return [p]; })); }, m); }
export function restar(m, quitar) {
    if (!m.length || !quitar.length) return m;
    var c = caja(m), cerca = quitar.filter(function (q) { return seTocan(c, caja([q])); });
    return cerca.length ? operar(function (x) { return pc.difference.apply(null, [x].concat(cerca.map(function (p) { return [p]; }))); }, m) : m;
}
function lado(a, b, c) { return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); }
// El anillo viene cerrado (el último punto repite el primero)
export function anilloSeCruza(r) {
    var n = r.length - 1;
    for (var i = 0; i < n; i++) for (var j = i + 2; j < n; j++) {
        if (i === 0 && j === n - 1) continue;
        if (lado(r[i], r[i + 1], r[j]) * lado(r[i], r[i + 1], r[j + 1]) < 0 && lado(r[j], r[j + 1], r[i]) * lado(r[j], r[j + 1], r[i + 1]) < 0) return true;
    }
    return false;
}
// Un punto dentro de la parte más grande, para poner el número de la sección
export function puntoDentro(m) {
    var pol = m.slice().sort(function (a, b) { return m2(b) - m2(a); })[0], c = caja([pol]), mejor = null;
    for (var k = 1; k < 10; k++) {
        var y = c[1] + (c[3] - c[1]) * k / 10 + .37, xs = [];
        pol.forEach(function (r) { for (var i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[j][1] > y) !== (r[i][1] > y)) xs.push(r[j][0] + (y - r[j][1]) * (r[i][0] - r[j][0]) / (r[i][1] - r[j][1])); });
        xs.sort(function (a, b) { return a - b; });
        for (var q = 0; q + 1 < xs.length; q += 2) if (!mejor || xs[q + 1] - xs[q] > mejor[0]) mejor = [xs[q + 1] - xs[q], [(xs[q] + xs[q + 1]) / 2, y]];
    }
    return mejor ? mejor[1] : pol[0][0];
}

// ---------- Organizar: de polígonos sueltos a secciones ----------
// partes: [{ clave, g (abierta) }]. Junta las de la misma clave, une lo que se toca y quita lo montado (se queda con el sitio la
// sección más pequeña, que es la más específica). Devuelve [{ clave, m }] en orden de recorrido; m vacía = quedó cubierta por otra
export function organizar(partes) {
    var por = {}, orden = [];
    partes.forEach(function (p) { if (!por[p.clave]) { por[p.clave] = []; orden.push(p.clave); } por[p.clave] = por[p.clave].concat(p.g); });
    var s = orden.map(function (k) { return { clave: k, m: unir(por[k]) }; });
    s.slice().sort(function (a, b) { return area(a.m) - area(b.m); }).forEach(function (x, i, l) {
        x.m = restar(x.m, l.slice(0, i).reduce(function (a, y) { return a.concat(y.m); }, []));
    });
    return enRecorrido(s);
}
function centro(m) { var c = caja(m); return [(c[0] + c[2]) / 2, (c[1] + c[3]) / 2]; }
// Empieza por la más al norte y sigue siempre por la más cercana; lo que no tiene dibujo va al final
export function enRecorrido(s) {
    var faltan = s.filter(function (x) { return x.m.length; }).map(function (x) { return { x: x, c: centro(x.m) }; }), o = [], u = null;
    while (faltan.length) {
        faltan.sort(function (a, b) { return u ? Math.hypot(a.c[0] - u[0], a.c[1] - u[1]) - Math.hypot(b.c[0] - u[0], b.c[1] - u[1]) : b.c[1] - a.c[1]; });
        var p = faltan.shift(); u = p.c; o.push(p.x);
    }
    return o.concat(s.filter(function (x) { return !x.m.length; }));
}

// ---------- El lote editado ----------
export function nuevoId() { return 's' + Math.random().toString(36).slice(2, 9); }
export function copiar(o) { return JSON.parse(JSON.stringify(o)); }
export function areaDoc(doc) { return doc.secciones.reduce(function (a, s) { return a + areaG(s.g); }, 0); }
// Suma lo dibujado con ✏️ Dibujar parte / ✂️ Quitar pedazo (filas de manto_dibujos, en orden) que el lote todavía no tiene
export function conDibujos(doc, dibujos) {
    var hechos = doc.dibujos || [], faltan = (dibujos || []).filter(function (d) { return hechos.indexOf(d.id) === -1; });
    if (!faltan.length) return doc;
    doc = copiar(doc);
    faltan.forEach(function (d) {
        var r = d.forma.map(deGrados), pol = [r.concat([r[0].slice()])];
        if (d.tipo === 'quitar') doc.secciones.forEach(function (s) { s.g = cerrar(restar(abrir(s.g), [pol])); });
        else agregarParte(doc, pol, '');
    });
    doc.dibujos = hechos.concat(faltan.map(function (d) { return d.id; }));
    return doc;
}
// Agrega una parte a una sección ('' = sección nueva). Lo que ya es de otra sección no se cuenta dos veces. Devuelve el id de la
// sección, o '' si no quedó nada por agregar
export function agregarParte(doc, pol, id) {
    var otras = doc.secciones.filter(function (s) { return s.id !== id; }).reduce(function (a, s) { return a.concat(abrir(s.g)); }, []);
    var m = restar([pol], otras), s = doc.secciones.filter(function (x) { return x.id === id; })[0];
    if (!m.length) return '';
    if (!s) { s = { id: nuevoId(), nombre: 'Parte nueva', texto: '', g: [] }; doc.secciones.push(s); }
    s.g = cerrar(unir(abrir(s.g).concat(m)));
    return s.id;
}
// Pasa la parte i de una sección a otra
export function pasarParte(doc, de, i, a) {
    var x = doc.secciones.filter(function (s) { return s.id === de; })[0], y = doc.secciones.filter(function (s) { return s.id === a; })[0];
    if (!x || !y || x === y || !x.g[i]) return false;
    var p = x.g.splice(i, 1)[0];
    y.g = cerrar(unir(abrir(y.g.concat([p]))));
    return true;
}
function limpio(v) { return String(v == null ? '' : v).replace(/\r\n?/g, '\n').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim(); }
export function limpiarDoc(doc) {
    var d = copiar(doc);
    ['descripcion', 'direccion', 'nota'].forEach(function (k) { d[k] = limpio(d[k]); });
    d.secciones = d.secciones.map(function (s) { return { id: s.id, nombre: limpio(s.nombre).replace(/\n/g, ' '), texto: limpio(s.texto), g: s.g }; })
        .filter(function (s) { return s.g.length || s.texto || s.nombre; });
    return d;
}
// Por qué no se puede guardar ('' = se puede)
export function faltaDoc(doc) {
    if (!doc.descripcion) return { campo: 'descripcion', texto: 'Escriba la descripción general del lote.' };
    if (doc.descripcion.length > MAX.descripcion) return { campo: 'descripcion', texto: 'La descripción general pasa de ' + MAX.descripcion + ' letras.' };
    if (doc.direccion.length > MAX.direccion) return { campo: 'direccion', texto: 'La dirección pasa de ' + MAX.direccion + ' letras.' };
    if (doc.nota.length > MAX.nota) return { campo: 'nota', texto: 'La nota pasa de ' + MAX.nota + ' letras.' };
    if (doc.secciones.length > MAX.secciones) return { campo: 'secciones', texto: 'Son demasiadas secciones (máximo ' + MAX.secciones + ').' };
    for (var i = 0; i < doc.secciones.length; i++) {
        var s = doc.secciones[i];
        if (s.nombre.length > MAX.nombre) return { campo: 'secciones', id: s.id, texto: 'El nombre de la sección ' + (i + 1) + ' pasa de ' + MAX.nombre + ' letras.' };
        if (s.texto.length > MAX.texto) return { campo: 'secciones', id: s.id, texto: 'El texto de la sección ' + (i + 1) + ' pasa de ' + MAX.texto + ' letras.' };
    }
    return null;
}

// ---------- El texto completo: la descripción general y luego cada sección, separadas ----------
function plano(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, ''); }
var PRINCIPAL = 'Zona principal, la de la descripción general.';
// El texto de la capa es la misma descripción general, muchas veces cortada en 254 letras: no se repite
export function esGeneral(doc, texto) { var a = plano(doc.descripcion), b = plano(texto); return !!b && (a === b || (b.length > 120 && a.indexOf(b) === 0)); }
function num(n) { return Math.round(n).toLocaleString('es-CO'); }
export function textoSeccion(doc, s, i) {
    var a = areaG(s.g), t = s.texto ? (esGeneral(doc, s.texto) ? PRINCIPAL : s.texto) : s.nombre ? 'Por describir.' : PRINCIPAL;
    return 'SECCIÓN ' + (i + 1) + (s.nombre ? ' · ' + s.nombre : '') + ' (' + (s.g.length ? num(a) + ' m²' : 'sin dibujo') + '): ' + t;
}
export function descripcionCompleta(doc) {
    var s = doc.secciones;
    // Una sola sección que no dice nada nuevo no se repite
    if (!s.length || (s.length === 1 && !s[0].nombre && (!s[0].texto || plano(doc.descripcion).indexOf(plano(s[0].texto)) !== -1))) return doc.descripcion;
    return doc.descripcion + '\n\n' + s.map(function (x, i) { return textoSeccion(doc, x, i); }).join('\n\n');
}
