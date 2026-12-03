// 📐 Análisis de lotes: ¿la delimitación (el polígono dibujado) cumple con lo que dice su descripción? Sin pantalla.
// Los datos los calcula tools/generar_analisis_lotes.mjs (public/data/analisis/lotes.json); aquí solo se clasifica con los
// límites que el usuario elige en la página, por eso se puede volver a clasificar sin recalcular nada.
//
// Cada polígono (x) trae: f fid, l lote, m microrruta, c cuadrilla, z zona, k comuna, t texto, fu de dónde salieron las
// calles ('texto' o 'direccion'), ti tipo y fo forma esperada (calles.js), a área dibujada, ac área de campo, an ancho
// medio del dibujo (2·área/perímetro, en m), p [lat, lon], ca [[calle, metros o null, lat, lon], …] (null: no está cerca en
// OpenStreetMap), pl y pc lote y cuadrilla de la programación, lt el lote que nombra el texto, ag y ng la suma de lo
// dibujado y cuántos son los polígonos del mismo lote que repiten esa área de campo (cuando es la del lote entero).
//
//   clasificar(x, u)  -> { e, calles, area, tipo, asig, motivos }  cada revisión: { e: 'ok'|'duda'|'mal'|'nd', msg }
//   y las ayudas de la página: filtrar, contar, porGrupo, histograma, percentiles, porMicrorruta, filasExcel

export var UMBRALES = { calle: 50, calleDuda: 150, ref: 600, area: 1.5, areaMal: 3, minDif: 20, ancho: 8, anchoMin: 2 };
export var ESTADOS = ['ok', 'duda', 'mal', 'nd'];
export var NOMBRE_ESTADO = { ok: 'Cumple', duda: 'Dudoso', mal: 'No cumple', nd: 'Sin comprobar' };
export var ICONO = { ok: '✓', duda: '?', mal: '✗', nd: '—' };
export var REVISIONES = [
    ['calles', '🛣️ Calles del texto'], ['area', '📏 Área campo / dibujo'], ['tipo', '🧩 Tipo de zona'], ['asig', '🏷️ Lote y microrruta']
];
export var MOTIVOS = {
    'calle-lejos': 'Calle principal lejos', 'calle-duda': 'Calle principal algo lejos', 'ref-lejos': 'Calle de referencia lejos',
    'calle-nd': 'Calles no encontradas cerca', 'sin-calle': 'El texto no nombra calles',
    'area-mal': 'Área muy distinta a la de campo', 'area-duda': 'Área algo distinta a la de campo', 'area-nd': 'Sin área de campo',
    ancho: 'Muy ancho para su tipo', angosto: 'Muy angosto para su tipo',
    'sin-mr': 'Sin microrruta', 'lote-prog': 'Lote distinto a la programación', 'cuad-prog': 'Cuadrilla distinta a la programación',
    'lote-texto': 'El texto nombra otro lote', suelto: 'Dibujo suelto (fuera de la ciudad o sin área)'
};
// Medellín con sus corregimientos: un polígono con el centro fuera de aquí es un dibujo suelto
export var CAJA = [6.13, -75.75, 6.37, -75.46];
export function fueraDeLaCiudad(x) { return !x.p || x.p[0] < CAJA[0] || x.p[0] > CAJA[2] || x.p[1] < CAJA[1] || x.p[1] > CAJA[3]; }
// Color con que se pinta cada motivo en el gráfico de motivos (el estado que suele dar)
export var MOTIVO_ESTADO = { 'calle-lejos': 'mal', 'calle-duda': 'duda', 'ref-lejos': 'duda', 'calle-nd': 'nd', 'sin-calle': 'nd', 'area-mal': 'mal', 'area-duda': 'duda',
    'area-nd': 'nd', ancho: 'duda', angosto: 'duda', 'sin-mr': 'duda', 'lote-prog': 'mal', 'cuad-prog': 'mal', 'lote-texto': 'duda', suelto: 'mal' };
var PESO = { nd: 0, ok: 1, duda: 2, mal: 3 };

export function limites(u) {
    var r = {};
    Object.keys(UMBRALES).forEach(function (k) { var v = Number(u && u[k]); r[k] = isFinite(v) && v > 0 ? v : UMBRALES[k]; });
    if (r.calleDuda < r.calle) r.calleDuda = r.calle;
    if (r.areaMal < r.area) r.areaMal = r.area;
    if (r.area < 1) r.area = 1;
    return r;
}

function m(n) { return Math.round(n).toLocaleString('es-CO') + ' m'; }
function m2(n) { return Math.round(n).toLocaleString('es-CO') + ' m²'; }
function veces(r) { return r.toLocaleString('es-CO', { maximumFractionDigits: 1 }) + ' veces'; }
function valido(v) { v = String(v == null ? '' : v).trim(); return v !== '' && !/^n\/?a$/i.test(v) ? v : ''; }

function revCalles(x, u, motivos) {
    var ca = x.ca || [];
    if (!ca.length) { motivos.push('sin-calle'); return { e: 'nd', msg: 'El texto no nombra calles ni carreras con número.' }; }
    var halladas = ca.filter(function (c) { return c[1] != null; });
    if (!halladas.length) {
        motivos.push('calle-nd');
        return { e: 'nd', msg: 'No se encontró cerca en OpenStreetMap: ' + ca.map(function (c) { return c[0]; }).join(', ') + '.' };
    }
    // Manda la calle más cercana de las que nombra («en la calle 48F con carrera 102»: basta con estar junto a una). Las demás
    // son referencias (los extremos de un «entre … y …»), con un límite más amplio
    var pri = principal(x), refs = halladas.filter(function (c) { return c !== pri; }), e, msg;
    // Si alguna calle del texto no aparece cerca en OpenStreetMap, faltan nombres en esa zona: lejos queda dudoso, no «no cumple»
    var deDir = x.fu === 'direccion', incompleto = halladas.length < ca.length;
    if (pri[1] <= u.calle) { e = 'ok'; msg = 'La ' + pri[0] + ' queda a ' + m(pri[1]) + '.'; }
    else if (pri[1] <= u.calleDuda || deDir || incompleto) {
        e = 'duda'; motivos.push(pri[1] <= u.calleDuda ? 'calle-duda' : 'calle-lejos');
        msg = 'La calle más cercana de las que nombra, la ' + pri[0] + ', queda a ' + m(pri[1]) + ' (cumple hasta ' + m(u.calle) + ').';
    } else { e = 'mal'; motivos.push('calle-lejos'); msg = 'La calle más cercana de las que nombra, la ' + pri[0] + ', queda a ' + m(pri[1]) + ': el dibujo no está sobre las calles que dice el texto.'; }
    var lejos = refs.filter(function (c) { return c[1] > u.ref; });
    if (lejos.length) {
        if (e === 'ok') e = 'duda';
        motivos.push('ref-lejos');
        msg += ' Lejos: ' + lejos.map(function (c) { return c[0] + ' a ' + m(c[1]); }).join(', ') + '.';
    }
    var faltan = ca.filter(function (c) { return c[1] == null; });
    if (faltan.length) msg += ' Sin encontrar cerca: ' + faltan.map(function (c) { return c[0]; }).join(', ') + '.';
    if (incompleto && pri[1] > u.calleDuda && !deDir) msg += ' Como OpenStreetMap no tiene todas sus calles cerca, queda dudoso: mírelo en el mapa.';
    if (deDir) msg += ' (Calles tomadas de la dirección de la microrruta porque el texto no las nombra: como mucho queda dudoso.)';
    return { e: e, msg: msg };
}

// El área dibujada que se compara con la de campo: la del polígono o, si el área de campo se repite en varios polígonos del
// lote (es la del lote entero), la suma de ellos cuando queda más cerca. → { a, grupo }
export function areaComparada(x) {
    var a = Number(x.a) || 0, c = Number(x.ac) || 0, g = Number(x.ag) || 0;
    if (!c || !a || !g || !(x.ng > 1)) return { a: a, grupo: false };
    return Math.max(g, c) / Math.min(g, c) < Math.max(a, c) / Math.min(a, c) ? { a: g, grupo: true } : { a: a, grupo: false };
}

function revArea(x, u, motivos) {
    var a = Number(x.a) || 0, c = Number(x.ac) || 0;
    if (!c) { motivos.push('area-nd'); return { e: 'nd', msg: 'No tiene área de campo para comparar (dibujo: ' + m2(a) + ').' }; }
    if (!a) return { e: 'nd', msg: 'El dibujo no tiene área.' };
    var cmp = areaComparada(x), r = Math.max(cmp.a, c) / Math.min(cmp.a, c), base = 'Campo ' + m2(c) + ' · dibujo ' + m2(a);
    if (cmp.grupo) { a = cmp.a; base = 'Campo ' + m2(c) + ' (del lote entero: se repite en sus ' + x.ng + ' polígonos) · los ' + x.ng + ' dibujados suman ' + m2(a); }
    if (Math.abs(a - c) < u.minDif || r <= u.area) return { e: 'ok', msg: base + '.' };
    var cual = function (r) { return a > c ? 'el dibujo es ' + veces(r) + ' más grande' : 'el dibujo es ' + veces(r) + ' más pequeño'; };
    if (r <= u.areaMal) { motivos.push('area-duda'); return { e: 'duda', msg: base + ': ' + cual(r) + '.' }; }
    motivos.push('area-mal');
    return { e: 'mal', msg: base + ': ' + cual(r) + '.' };
}

function revTipo(x, u, motivos) {
    if (!x.ti) return { e: 'nd', msg: 'El texto no dice si es sardinel, separador, parque…' };
    var an = Number(x.an) || 0, txt = 'Dice «' + x.ti + '» y el dibujo mide unos ' + an.toLocaleString('es-CO', { maximumFractionDigits: 1 }) + ' m de ancho';
    if (x.fo === 'angosto' && an > u.ancho) { motivos.push('ancho'); return { e: 'duda', msg: txt + ': muy ancho para un ' + x.ti + ' (hasta ' + m(u.ancho) + ').' }; }
    if (x.fo === 'amplio' && an < u.anchoMin) { motivos.push('angosto'); return { e: 'duda', msg: txt + ': muy angosto para un ' + x.ti + ' (desde ' + m(u.anchoMin) + ').' }; }
    return { e: 'ok', msg: txt + '.' };
}

function revAsig(x, motivos) {
    var suelto = [];
    if (fueraDeLaCiudad(x)) suelto.push('su centro queda fuera de Medellín');
    if (!((Number(x.a) || 0) >= 1)) suelto.push('mide menos de 1 m²');
    if (suelto.length) { motivos.push('suelto'); return { e: 'mal', msg: 'Parece un dibujo suelto: ' + suelto.join(' y ') + (valido(x.m) ? '.' : ', sin lote ni microrruta.') + ' Revíselo en el mapa y bórrelo de la capa si sobra.' }; }
    if (!valido(x.m)) { motivos.push('sin-mr'); return { e: 'duda', msg: 'El polígono no tiene microrruta: no se sabe si se programa.' }; }
    var l = valido(x.l), pl = valido(x.pl), c = valido(x.c), pc = valido(x.pc), malo = [], duda = [];
    if (pl && l && pl !== l) { motivos.push('lote-prog'); malo.push('lote ' + l + ' en el dibujo y ' + pl + ' en la programación'); }
    if (pc && c && pc !== c) { motivos.push('cuad-prog'); malo.push('cuadrilla ' + c + ' en el dibujo y ' + pc + ' en la programación'); }
    if (x.lt && l && x.lt !== l) { motivos.push('lote-texto'); duda.push('el texto nombra el lote ' + x.lt + ' y el dibujo es del ' + l); }
    if (malo.length) return { e: 'mal', msg: 'No coincide: ' + malo.concat(duda).join('; ') + '.' };
    if (duda.length) return { e: 'duda', msg: 'Revisar: ' + duda.join('; ') + '.' };
    return { e: 'ok', msg: 'Lote ' + (l || '—') + ' · ' + x.m + (pl ? ', igual que la programación.' : '.') };
}

export function clasificar(x, u) {
    u = limites(u);
    var motivos = [], r = { calles: revCalles(x, u, motivos), area: revArea(x, u, motivos), tipo: revTipo(x, u, motivos), asig: revAsig(x, motivos) };
    var peor = 'nd';
    REVISIONES.forEach(function (v) { if (PESO[r[v[0]].e] > PESO[peor]) peor = r[v[0]].e; });
    r.e = peor;
    r.motivos = motivos;
    return r;
}

// Estado de un polígono según la revisión elegida ('general' o una de REVISIONES)
export function estadoDe(r, revision) { return revision && revision !== 'general' ? r[revision].e : r.e; }

// f: { zona, cuad, revision, estado, texto, revisar, motivo, tipo, dist: [desde, hasta o null] (metros a la calle más cercana) }
// ---------- Marcas de revisión (tabla lotes_revisados, 0035) ----------
// it.m = { v: 'bien' | 'corregir', nota, quien, fecha, area } o null. «cambio»: se marcó, pero después el dibujo cambió
// (el área dibujada se movió más de 2 %): hay que volver a mirarlo.
export var MARCAS = { bien: '✓ Revisado: está bien', corregir: '✗ Revisado: hay que corregir', cambio: '⚠ Revisado, pero el dibujo cambió' };
export function marcaDe(it) {
    var m = it && it.m;
    if (!m || !m.v) return '';
    var a = it.x && it.x.a;
    if (m.area != null && a && Math.abs(m.area - a) / Math.max(m.area, a) > 0.02) return 'cambio';
    return m.v;
}
function pasaMarca(it, cual) {
    if (!cual) return true;
    var k = marcaDe(it);
    if (cual === 'sin') return k === '' || k === 'cambio';
    if (cual === 'revisados') return k !== '';
    return k === cual;
}
export function contarMarcas(lista) {
    var c = { bien: 0, corregir: 0, cambio: 0, sin: 0 };
    lista.forEach(function (it) { c[marcaDe(it) || 'sin']++; });
    return c;
}

export function filtrar(lista, f) {
    f = f || {};
    var q = String(f.texto || '').trim().toLowerCase();
    return lista.filter(function (it) {
        var x = it.x, e = estadoDe(it.r, f.revision);
        if (f.zona && String(x.z || '') !== String(f.zona)) return false;
        if (f.cuad && String(x.c || '') !== String(f.cuad)) return false;
        if (f.estado && e !== f.estado) return false;
        if (f.revisar && e !== 'duda' && e !== 'mal') return false;
        if (f.motivo && it.r.motivos.indexOf(f.motivo) === -1) return false;
        if (f.tipo && x.ti !== f.tipo) return false;
        if (!pasaMarca(it, f.marca)) return false;
        if (f.dist) {
            var d = distanciaPrincipal(x);
            if (d == null || d < f.dist[0] || (f.dist[1] != null && d >= f.dist[1])) return false;
        }
        if (q && [x.l, x.m, x.t, x.k, 'fid ' + x.f].join(' ').toLowerCase().indexOf(q) === -1) return false;
        return true;
    });
}

export function contar(lista, revision) {
    var c = { total: lista.length, ok: 0, duda: 0, mal: 0, nd: 0 };
    lista.forEach(function (it) { c[estadoDe(it.r, revision)]++; });
    return c;
}

// [{ clave, nombre, ok, duda, mal, nd, total }] por zona, cuadrilla… (clave(x) da el grupo)
export function porGrupo(lista, clave, revision, nombre) {
    var g = {};
    lista.forEach(function (it) {
        var k = clave(it.x);
        if (k === '' || k == null) k = 'sin';
        var c = g[k] || (g[k] = { clave: k, nombre: nombre ? nombre(k) : String(k), total: 0, ok: 0, duda: 0, mal: 0, nd: 0 });
        c.total++; c[estadoDe(it.r, revision)]++;
    });
    return Object.keys(g).map(function (k) { return g[k]; }).sort(function (a, b) {
        if (a.clave === 'sin') return 1;
        if (b.clave === 'sin') return -1;
        var na = Number(a.clave), nb = Number(b.clave);
        return isFinite(na) && isFinite(nb) ? na - nb : String(a.clave).localeCompare(String(b.clave), 'es');
    });
}

export var CORTES = [0, 10, 20, 30, 50, 75, 100, 150, 200, 300, 500, 1000];
// Distancia a la calle principal: [{ desde, hasta, n }] (el último tramo es «más de 1.000 m»)
export function histograma(valores, cortes) {
    cortes = cortes || CORTES;
    var out = cortes.map(function (d, i) { return { desde: d, hasta: i + 1 < cortes.length ? cortes[i + 1] : null, n: 0 }; });
    valores.forEach(function (v) {
        if (v == null || !isFinite(v)) return;
        for (var i = out.length - 1; i >= 0; i--) if (v >= out[i].desde) { out[i].n++; return; }
    });
    return out;
}
// La calle más cercana de las que nombra el texto (null si ninguna está cerca en OpenStreetMap)
export function principal(x) {
    var mejor = null;
    (x.ca || []).forEach(function (c) { if (c[1] != null && (!mejor || c[1] < mejor[1])) mejor = c; });
    return mejor;
}
export function distanciaPrincipal(x) { var p = principal(x); return p ? p[1] : null; }

export function percentiles(valores, ps) {
    var v = valores.filter(function (n) { return n != null && isFinite(n); }).sort(function (a, b) { return a - b; });
    if (!v.length) return null;
    return ps.map(function (p) {
        var i = (v.length - 1) * p, a = Math.floor(i), b = Math.ceil(i);
        return v[a] + (v[b] - v[a]) * (i - a);
    });
}

// Área dibujada de cada microrruta (suma de sus polígonos) contra la de la programación
export function porMicrorruta(lista, mrs, revision) {
    var g = {};
    lista.forEach(function (it) {
        var x = it.x;
        if (!valido(x.m)) return;
        var c = g[x.m] || (g[x.m] = { m: x.m, z: x.z, c: x.c, n: 0, ad: 0, ap: (mrs && mrs[x.m] && Number(mrs[x.m].ap)) || 0, duda: 0, mal: 0 });
        c.n++; c.ad += Number(x.a) || 0;
        var e = estadoDe(it.r, revision);
        if (e === 'duda' || e === 'mal') c[e]++;
    });
    return Object.keys(g).map(function (k) {
        var c = g[k];
        c.ad = Math.round(c.ad);
        c.r = c.ap && c.ad ? Math.max(c.ap, c.ad) / Math.min(c.ap, c.ad) : null;
        return c;
    });
}

export function filasExcel(lista) {
    return lista.map(function (it) {
        var x = it.x, r = it.r;
        return {
            Estado: NOMBRE_ESTADO[r.e], Lote: x.l || '', Microrruta: x.m || '', Zona: x.z || '', Cuadrilla: x.c || '', Comuna: x.k || '', fid: x.f,
            'Calles': NOMBRE_ESTADO[r.calles.e], 'Área': NOMBRE_ESTADO[r.area.e], 'Tipo de zona': NOMBRE_ESTADO[r.tipo.e], 'Lote y microrruta': NOMBRE_ESTADO[r.asig.e],
            'Calle principal (m)': distanciaPrincipal(x) == null ? '' : Math.round(distanciaPrincipal(x)),
            'Área campo (m²)': x.ac == null ? '' : Math.round(x.ac), 'Área dibujo (m²)': Math.round(x.a || 0), 'Lote entero dibujado (m²)': areaComparada(x).grupo ? Math.round(x.ag) : '', 'Ancho (m)': x.an == null ? '' : x.an,
            Motivos: r.motivos.map(function (k) { return MOTIVOS[k]; }).join('; '),
            Detalle: [r.calles.msg, r.area.msg, r.tipo.msg, r.asig.msg].join(' | '),
            Revisado: marcaDe(it) ? MARCAS[marcaDe(it)].slice(2) : '', 'Nota de la revisión': it.m ? [it.m.nota, it.m.quien, it.m.fecha].filter(Boolean).join(' · ') : '',
            'Descripción': x.t || '', Latitud: x.p ? x.p[0] : '', Longitud: x.p ? x.p[1] : ''
        };
    });
}
