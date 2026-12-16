// 📥 Llenar el Excel de programación con lo ejecutado (📊 Cruce). Sin pantalla, para probarlo con npm test.
// Llena EJECUCIÓN (X), FECHA y OBSERVACIÓN de las hojas Q1, Q2, SIF_CC y SIF_ESP del mismo Excel del contratista, con:
//   - los reportes del Cruce (los de WhatsApp y los lotes que la pre-ruta de Subsanaciones les suma solos),
//   - las revisiones (visitas de ejecución, con su FECHA DE EJECUCIÓN),
//   - la pre-ruta pendiente (tabla rutas, con su fecha de ejecución): ahí están los espartillos, que no llegan al Cruce.
// Reglas:
//   - Solo se llenan casillas vacías: lo que ya está escrito en el Excel no se cambia. Sin fecha conocida, la casilla queda vacía.
//   - Fechas del mismo código a ≤ DIAS_MISMO_CORTE días son el mismo corte (un lote hecho en dos días): queda la primera.
//   - Cada corte va a la fila de su quincena; si esa ya está ocupada, a la de la otra quincena. Un corte con fecha de la Q1
//     que cae en la fila de la Q2 lleva «ADELANTADO Q1» en la observación (si está vacía).
//   - SIF mensual o trimestral: como ya se llena a mano, la primera ejecución del mes va en EJECUCIÓN Q1 aunque sea de fechas
//     de la Q2, y la siguiente en Q2. Las SIF quincenales van por la quincena de la fecha.
//   - En SIF la observación lleva la cuadrilla («C4»), como ya se escribe ahí.
//
//   leerDestinos(hojas, archivo)              -> { mes, q2desde, desde, hasta, slots, loteAMr, hojas }
//   ejecuciones({ reportes, visitas, rutas }, loteAMr) -> [{ codigo, fecha, cuad, fuente }]
//   planLlenado(destinos, ejecuciones)        -> { cambios, filas, resumen, choques, sobran, variosDias, otraCuad, repetidos, noEsta, fuera }
//   aplicar(wb, cambios)                      -> escribe los cambios en el libro de ExcelJS
import { norm } from '../subsanaciones/util.js';
import { fechaDe, fechaPlan, rangoQuincena, leerProgramacion } from '../subsanaciones/programacion.js';
import { normMr, sumarDias, diasEntre } from './cruce.js';

export var DIAS_MISMO_CORTE = 4;
export var OBS_ADELANTO = 'ADELANTADO Q1';
var RE_SIF = /^\d{2}_[A-Z0-9]+_(CC|ES)_\d{3,5}$/;

// «z2cc327» → Z2CC0327; «10_Inst16_CC_0009» → 10_INST16_CC_0009; lo demás → ''
export function codigoDe(v) {
    var s = String(v == null ? '' : v).trim().toUpperCase();
    return normMr(s) || (RE_SIF.test(s) ? s : '');
}
function cuadDe(v) { return String(v == null ? '' : v).trim().replace(/^C\s*/i, ''); }
function loteDe(v) { var s = String(v == null ? '' : v).trim(); return /^\d+(\.0+)?$/.test(s) ? String(Math.round(Number(s))) : s.toUpperCase(); }
function vacio(v) { return String(v == null ? '' : v).trim() === ''; }

// Columna (índice desde 0) del primer encabezado que empieza por alguno de los nombres
function col(cab, nombres) { return cab.findIndex(function (h) { return nombres.some(function (n) { return h.indexOf(n) === 0; }); }); }

// ---------- Dónde se escribe ----------
// hojas: { nombre: filas (filasHoja) }. Un «slot» es un lugar donde va una ejecución: una fila de Q1/Q2, o la quincena 1 o 2
// de una fila de SIF. { hoja, q, fila (1 = primera fila del Excel), codigo, lote, cuad, col: { ej, fecha, obs } (1 = columna A),
// ej, fecha, obs, sif, obsCompartida }
export function leerDestinos(hojas, archivo) {
    var prog = leerProgramacion(hojas, archivo), real = {};
    Object.keys(hojas).forEach(function (n) { real[norm(n).replace(/\s+/g, '_')] = n; });
    var slots = [], loteAMr = {}, cuenta = {};
    // Q1 y Q2: una fila por lote programado
    [['Q1', 1, prog.q1], ['Q2', 2, prog.q2]].forEach(function (par) {
        var nombre = real[par[0]];
        if (!nombre) return;
        var filas = hojas[nombre], iCab = filas.findIndex(function (f) { return f.some(function (h) { return norm(h) === 'MICRORRUTA'; }); });
        if (iCab === -1) return;
        var cab = filas[iCab].map(norm), c = { ej: col(cab, ['EJECUCION']), fecha: col(cab, ['FECHA']), obs: col(cab, ['OBSERVACION']) };
        if (c.ej === -1 || c.fecha === -1) return;
        cuenta[nombre] = 0;
        par[2].forEach(function (x) {
            if (x.lote && x.mr) loteAMr[loteDe(x.lote)] = x.mr;
            var f = filas[x.fila - 1] || [];
            slots.push({ hoja: nombre, q: par[1], fila: x.fila, codigo: x.mr, lote: x.lote, cuad: x.cuad, sif: false,
                col: { ej: c.ej + 1, fecha: c.fecha + 1, obs: c.obs === -1 ? 0 : c.obs + 1 },
                ej: !vacio(f[c.ej]), fecha: fechaDe(f[c.fecha]), conFecha: !vacio(f[c.fecha]), obs: c.obs === -1 ? '' : String(f[c.obs] || '').trim() });
            cuenta[nombre]++;
        });
    });
    // SIF_CC y SIF_ESP: una fila por ruta, con EJECUCIÓN / FECHA / OBSERVACIONES de cada quincena (la observación puede ser una sola)
    ['SIF_CC', 'SIF_ESP'].forEach(function (clave) {
        var nombre = real[clave];
        if (!nombre) return;
        var filas = hojas[nombre], iCab = filas.findIndex(function (f) { return f.some(function (h) { return /^CODIFICACION/.test(norm(h)); }); });
        if (iCab === -1) return;
        var cab = filas[iCab].map(norm), iCod = cab.findIndex(function (h) { return /^CODIFICACION/.test(h); }), iFrec = col(cab, ['FRECUENCIA']);
        var ejs = cab.reduce(function (a, h, i) { if (/^EJECUCION/.test(h)) a.push(i); return a; }, []);
        var q1 = col(cab, ['EJECUCION Q1']), q2 = col(cab, ['EJECUCION Q2']);
        if (q1 === -1) q1 = ejs[0] == null ? -1 : ejs[0];
        if (q2 === -1) q2 = ejs[1] == null ? -1 : ejs[1];
        // La FECHA y la OBSERVACIÓN que siguen a cada EJECUCIÓN (hasta la siguiente EJECUCIÓN)
        var tras = function (i, re) { if (i === -1) return -1; for (var j = i + 1; j < cab.length && !/^EJECUCION/.test(cab[j]); j++) if (re.test(cab[j])) return j; return -1; };
        var cols = [[1, q1], [2, q2]].filter(function (p) { return p[1] !== -1; }).map(function (p) {
            return { q: p[0], ej: p[1], fecha: tras(p[1], /^FECHA/), obs: tras(p[1], /^OBSERVACION/) };
        });
        // Una sola columna de observaciones para las dos quincenas (SIF_CC): la que tenga, compartida
        var unaObs = cols.filter(function (c) { return c.obs !== -1; });
        cols.forEach(function (c) { if (c.obs === -1 && unaObs.length) { c.obs = unaObs[0].obs; c.compartida = true; } if (unaObs.length === 1 && cols.length > 1) c.compartida = true; });
        cuenta[nombre] = 0;
        filas.forEach(function (f, i) {
            if (i <= iCab) return;
            var cod = codigoDe(f[iCod]);
            if (!cod || normMr(cod)) return;
            cuenta[nombre]++;
            var quincenal = iFrec !== -1 && /QUINCENAL/.test(norm(f[iFrec]));
            cols.forEach(function (c) {
                if (c.fecha === -1) return;
                slots.push({ hoja: nombre, q: c.q, fila: i + 1, codigo: cod, lote: '', cuad: '', sif: true, porOrden: !quincenal, obsCompartida: !!c.compartida,
                    col: { ej: c.ej + 1, fecha: c.fecha + 1, obs: c.obs === -1 ? 0 : c.obs + 1 },
                    ej: !vacio(f[c.ej]), fecha: fechaDe(f[c.fecha]), conFecha: !vacio(f[c.fecha]), obs: c.obs === -1 ? '' : String(f[c.obs] || '').trim() });
            });
        });
    });
    var mes = prog.mes;
    if (!mes) return { mes: '', slots: slots, loteAMr: loteAMr, hojas: cuenta };
    // Fechas que cuentan: de la semana 1 del mes a una semana después del cierre de la Q2 (como en el Cruce)
    var q2 = rangoQuincena(prog, 2);
    return { mes: mes, q2desde: q2.desde, desde: fechaPlan(mes, 1, 1), hasta: sumarDias(q2.hasta, 7), slots: slots, loteAMr: loteAMr, hojas: cuenta };
}

// ---------- Lo ejecutado ----------
// reportes: los del Cruce [{ fecha, cuad, items: [{ mr, lote }] }]. visitas: filas de la tabla visitas (tipo EJECUCION)
// { microrruta, lote, cuadrilla, fecha_ejecucion }. rutas: filas de la tabla rutas { lote, cuadrilla, fecha_ejecucion }.
// loteAMr: número de lote → microrruta.
export function ejecuciones(fuentes, loteAMr) {
    loteAMr = loteAMr || {};
    var out = [];
    var poner = function (codigo, fecha, cuad, fuente) { fecha = fechaDe(fecha); if (codigo && fecha) out.push({ codigo: codigo, fecha: fecha, cuad: cuadDe(cuad), fuente: fuente }); };
    var porLote = function (l) { var k = loteDe(l); return k ? loteAMr[k] || codigoDe(k) : ''; };
    (fuentes.reportes || []).forEach(function (r) {
        (r.items || []).forEach(function (it) { poner(codigoDe(it.mr) || porLote(it.lote), r.fecha, r.cuad, 'reporte'); });
    });
    (fuentes.visitas || []).forEach(function (v) { poner(codigoDe(v.microrruta) || porLote(v.lote), v.fecha_ejecucion, v.cuadrilla, 'revisión'); });
    (fuentes.rutas || []).forEach(function (r) { poner(porLote(r.lote), r.fecha_ejecucion, r.cuadrilla, 'pre-ruta'); });
    return out;
}

// Por código, las fechas agrupadas en cortes: [{ fecha (la primera), dias: [fechas], cuad, fuentes }]
export function cortes(ejec, desde, hasta) {
    var por = {}, fuera = 0;
    ejec.slice().sort(function (a, b) { return a.fecha.localeCompare(b.fecha); }).forEach(function (e) {
        if ((desde && e.fecha < desde) || (hasta && e.fecha > hasta)) { fuera++; return; }
        var L = por[e.codigo] = por[e.codigo] || [], u = L[L.length - 1];
        if (u && diasEntre(u.fecha, e.fecha) <= DIAS_MISMO_CORTE) {
            if (u.dias.indexOf(e.fecha) === -1) u.dias.push(e.fecha);
            if (!u.cuad && e.cuad) u.cuad = e.cuad;
            if (u.fuentes.indexOf(e.fuente) === -1) u.fuentes.push(e.fuente);
            return;
        }
        L.push({ codigo: e.codigo, fecha: e.fecha, dias: [e.fecha], cuad: e.cuad, fuentes: [e.fuente] });
    });
    return { por: por, fuera: fuera };
}

// ---------- El plan: qué se escribe en cada casilla ----------
// filas: una por slot con su estado: 'excel' (ya estaba), 'nueva' (se pone X y fecha), 'completa' (se pone lo que le faltaba),
// 'xsinfecha' (tiene X sin fecha y no se sabe cuál), 'vacia' (no hay ejecución conocida)
export function planLlenado(dest, ejec) {
    var r = cortes(ejec, dest.desde, dest.hasta), qDe = function (f) { return dest.q2desde && f >= dest.q2desde ? 2 : 1; };
    var porCod = {};
    dest.slots.forEach(function (s) { (porCod[s.codigo] = porCod[s.codigo] || []).push(s); });
    var cambios = [], filas = [], choques = [], sobran = [], variosDias = [], otraCuad = [], repetidos = [], obsPuesta = {};
    var cambiar = function (s, c, valor, tipo) { cambios.push({ hoja: s.hoja, fila: s.fila, col: c, valor: valor, tipo: tipo }); };
    var obsDe = function (s, corte) {
        var adelanto = s.q === 2 && qDe(corte.fecha) === 1;
        if (!s.sif) return adelanto ? OBS_ADELANTO : '';
        return ((corte.cuad ? 'C' + corte.cuad : '') + (adelanto ? ' ' + OBS_ADELANTO : '')).trim();
    };
    Object.keys(porCod).forEach(function (cod) {
        var S = porCod[cod].slice().sort(function (a, b) { return a.q - b.q || a.fila - b.fila; }), C = (r.por[cod] || []).slice();
        // El mismo código en dos filas de la misma hoja y quincena: se llena la primera y se avisa
        var vistos = {};
        S.forEach(function (s) { var k = s.hoja + '|' + s.q; (vistos[k] = vistos[k] || []).push(s.fila); });
        Object.keys(vistos).forEach(function (k) { if (vistos[k].length > 1 && !repetidos.some(function (x) { return x.codigo === cod && x.hoja === k.split('|')[0]; })) repetidos.push({ codigo: cod, hoja: k.split('|')[0], filas: vistos[k] }); });
        // 1. Lo que el Excel ya tiene con fecha se queda; el corte que le corresponde se da por puesto
        S.forEach(function (s) {
            if (!s.fecha) return;
            var mejor = -1;
            C.forEach(function (c, i) { if (Math.abs(diasEntre(s.fecha, c.fecha)) <= DIAS_MISMO_CORTE && (mejor === -1 || Math.abs(diasEntre(s.fecha, c.fecha)) < Math.abs(diasEntre(s.fecha, C[mejor].fecha)))) mejor = i; });
            if (mejor === -1) return;
            var c = C.splice(mejor, 1)[0];
            s.corte = c;
            if (c.dias.indexOf(s.fecha) === -1) choques.push({ slot: s, excel: s.fecha, app: c.fecha, corte: c });
        });
        // 2. Los demás cortes, en orden, a la fila de su quincena; si está ocupada, a la otra
        C.forEach(function (c) {
            var q = qDe(c.fecha), libre = function (s) { return !s.corte && !s.fecha && !s.conFecha; };
            if (S.length && S.every(function (x) { return x.porOrden; })) q = (S.filter(function (x) { return libre(x); })[0] || S[0]).q;
            var s = S.filter(function (x) { return x.q === q && libre(x) && x.ej; })[0] ||   // X sin fecha de esa quincena: es este corte
                S.filter(function (x) { return x.q === q && libre(x) && !x.ej; })[0] ||
                S.filter(function (x) { return x.q !== q && libre(x) && !x.ej; })[0];
            if (!s) { sobran.push(c); return; }
            s.corte = c; s.nuevo = true;
            if (!s.ej) cambiar(s, s.col.ej, 'X', 'x');
            cambiar(s, s.col.fecha, c.fecha, 'fecha');
            var o = obsDe(s, c), k = s.hoja + '|' + s.fila + '|' + s.col.obs;
            if (o && s.col.obs && !s.obs && !obsPuesta[k]) { obsPuesta[k] = 1; cambiar(s, s.col.obs, o, 'obs'); s.obsNueva = o; }
            if (c.dias.length > 1) variosDias.push(c);
            if (!s.sif && c.cuad && s.cuad && c.cuad !== s.cuad) otraCuad.push({ slot: s, corte: c });
        });
    });
    var resumen = {};
    dest.slots.forEach(function (s) {
        var estado = s.nuevo ? (s.ej ? 'completa' : 'nueva') : s.fecha || s.conFecha ? 'excel' : s.ej ? 'xsinfecha' : 'vacia';
        var k = s.hoja + (s.sif ? ' · Q' + s.q : '');
        var x = resumen[k] = resumen[k] || { hoja: s.hoja, q: s.sif ? s.q : 0, total: 0, excel: 0, nueva: 0, completa: 0, xsinfecha: 0, vacia: 0 };
        x.total++; x[estado]++;
        filas.push({ hoja: s.hoja, q: s.q, fila: s.fila, codigo: s.codigo, lote: s.lote, cuad: s.cuad, estado: estado,
            fecha: s.nuevo ? s.corte.fecha : s.fecha, obs: s.obsNueva || '', cuadCorte: s.corte ? s.corte.cuad : '' });
    });
    return { cambios: cambios, filas: filas, resumen: Object.keys(resumen).map(function (k) { return resumen[k]; }),
        choques: choques, sobran: sobran, variosDias: variosDias, otraCuad: otraCuad, repetidos: repetidos, fuera: r.fuera,
        // Ejecutado que no está en ninguna hoja del Excel (no programado este mes, o de otra hoja)
        noEsta: Object.keys(r.por).filter(function (c) { return !porCod[c]; }).sort().map(function (c) { return r.por[c][0]; }) };
}

// ---------- Escribir en el libro (ExcelJS) ----------
// La fecha va como fecha de Excel con el formato que ya usa esa columna (d/m/yyyy si no tiene). No toca nada más del libro.
export function aplicar(wb, cambios) {
    var formatos = {};
    var formatoDe = function (ws, c) {
        var k = ws.name + '|' + c;
        if (formatos[k]) return formatos[k];
        var f = '';
        ws.getColumn(c).eachCell(function (cel) { if (!f && cel.value instanceof Date && cel.numFmt) f = cel.numFmt; });
        return (formatos[k] = f || 'd/m/yyyy');
    };
    var n = 0;
    cambios.forEach(function (x) {
        var ws = wb.getWorksheet(x.hoja);
        if (!ws) return;
        var cel = ws.getRow(x.fila).getCell(x.col);
        if (x.tipo === 'fecha') {
            var p = x.valor.split('-');
            var fmt = formatoDe(ws, x.col);
            cel.value = new Date(Date.UTC(+p[0], +p[1] - 1, +p[2]));
            cel.numFmt = fmt;
        } else cel.value = x.valor;
        n++;
    });
    return n;
}

// Nombre del archivo que se descarga: el mismo con «_lleno» (sin repetirlo si ya lo tenía)
export function nombreLleno(archivo) {
    var base = String(archivo || 'Programacion.xlsx').replace(/\.xlsx$/i, '').replace(/_lleno$/i, '');
    return base + '_lleno.xlsx';
}
