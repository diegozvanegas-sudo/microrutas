// Placas oficiales de Medellín (data/rapido/placas/, tools/generar_placas.mjs): con este archivo cargado, ubicarDireccion
// (js/direcciones.js) pone la dirección justo en su placa y no confunde Medellín con Bello o Itagüí. Lo cargan el Mapa rápido,
// Manto Verde, PQR, Descuentos y «Ubicar direcciones» de Subsanaciones; sin él se ubica solo por cruces. Lo prueba tests/placas.test.mjs.
(function () {
    var TIPOS = { calle: ['CL', 'DG'], diagonal: ['DG', 'CL'], carrera: ['CR', 'TV'], transversal: ['TV', 'CR'], circular: ['CQ'] };
    var pedidos = {};

    // 'CL 80B' -> 'cl4': un archivo por cada 20 números, para bajar solo el pedazo que se busca
    function grupoDe(via) {
        var m = /^(\w+) (\d+)/.exec(via), t = m[1] === 'CL' || m[1] === 'CR' ? m[1].toLowerCase() : 'otras';
        return t === 'otras' ? t : t + Math.floor(m[2] / 20);
    }
    // Datos del grupo, o null si no se pudo bajar (sin señal): ahí se ubica por cruces como siempre
    function cargar(g) {
        var hay = function () { return (window.placasDatos || {})[g] || null; };
        if (hay()) return Promise.resolve(hay());
        return pedidos[g] || (pedidos[g] = new Promise(function (listo) {
            var s = document.createElement('script');
            s.src = 'data/rapido/placas/' + g + '.js';
            s.onload = function () { listo(hay()); };
            s.onerror = function () { delete pedidos[g]; s.remove(); listo(null); };
            document.head.appendChild(s);
        }));
    }
    function leerCuadra(t) {
        var v = t.split(' '), n = 0, a = 0, b = 0, out = [];
        for (var i = 0; i < v.length; i += 3) { n += +v[i]; a += +v[i + 1]; b += +v[i + 2]; out.push({ n: n, lat: 6 + a / 1e5, lng: -75 - b / 1e5 }); }
        return out;
    }
    // "91A", "91A SUR"… Sin "sur" escrito se prueba primero sin él
    function escritas(p) { var b = p.n + p.l; return p.sur ? [b + ' ' + p.sur] : [b, b + ' SUR', b + ' ESTE']; }

    // La placa entre sus vecinas de la misma acera (par con par, impar con impar)
    function entreVecinas(cuadra, placa) {
        var acera = cuadra.filter(function (p) { return (p.n - placa) % 2 === 0; });
        var a = acera.filter(function (p) { return p.n < placa; }).pop(), b = acera.filter(function (p) { return p.n > placa; })[0];
        if (a && b) {
            var f = (placa - a.n) / (b.n - a.n);
            return { lat: a.lat + (b.lat - a.lat) * f, lng: a.lng + (b.lng - a.lng) * f, aprox: 'entre las placas ' + a.n + ' y ' + b.n };
        }
        var c = a || b || cuadra.reduce(function (x, y) { return Math.abs(y.n - placa) < Math.abs(x.n - placa) ? y : x; });
        return { lat: c.lat, lng: c.lng, aprox: 'junto a la placa ' + c.n + ', la más cercana' };
    }

    // d: lo que devuelve leerDireccion. Resuelve en:
    //   { punto: { lat, lng, aprox, exacta } }  la placa está en la nomenclatura, o se sabe entre cuáles va
    //   { cerca: { lat, lng } }                 no hay placa que buscar, pero sí por dónde queda esa esquina
    //   { existe }                              ni la cuadra ni una parecida; existe: si la vía sí tiene placas en Medellín
    //   null                                    no se pudieron leer los datos
    function buscar(d) {
        var vias = [];
        TIPOS[d.tipo].forEach(function (t) { escritas(d.via).forEach(function (e) { vias.push(t + ' ' + e); }); });
        return Promise.all(vias.map(function (v) { return cargar(grupoDe(v)); })).then(function (datos) {
            if (datos.some(function (x) { return !x; })) return null;
            // Solo la primera que tenga esa cuadra, empezando por lo que se escribió: si a la CL 48 le falta la placa, no se
            // toma la de la CL 48 ESTE, que queda a kilómetros
            var cuadra = null;
            vias.forEach(function (v, i) {
                escritas(d.cruce).forEach(function (c) { var t = (datos[i][v] || {})[c]; if (t && !cuadra) cuadra = leerCuadra(t); });
            });
            if (cuadra && d.placa == null) return { cerca: cuadra[0] };
            if (cuadra) {
                var p = cuadra.filter(function (x) { return x.n === d.placa; })[0];
                return { punto: p ? { lat: p.lat, lng: p.lng, aprox: 'en la placa oficial', exacta: true } : entreVecinas(cuadra, d.placa) };
            }
            // Esa cuadra no tiene placas: la de numeración más parecida de la misma vía (hasta dos números)
            var mejor = null;
            vias.forEach(function (v, i) {
                Object.keys(datos[i][v] || {}).forEach(function (c) {
                    var m = /^(\d+)([A-Z]*)(?: (\w+))?$/.exec(c), letra = function (l) { return l ? (l.charCodeAt(0) - 64) / 10 : 0; };
                    if ((m[3] || '') !== d.cruce.sur) return;
                    var dif = Math.abs(+m[1] + letra(m[2]) - d.cruce.n - letra(d.cruce.l));
                    if (dif <= 2 && (!mejor || dif < mejor.dif)) mejor = { dif: dif, t: datos[i][v][c] };
                });
            });
            return mejor ? { cerca: leerCuadra(mejor.t)[0] } : { existe: vias.some(function (v, i) { return !!datos[i][v]; }) };
        });
    }
    window.placasOficiales = { buscar: buscar, grupoDe: grupoDe };
})();
