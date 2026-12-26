// Informe diario y Pendientes: fechas, lectura de pendientes escritos a la carrera y el texto para WhatsApp.
// Sin nada de la página, para probarlo con npm test.

var DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
var MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
export var MOMENTOS = { manana: '☀️ Mañana', tarde: '🌇 Tarde' };

export function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
}
export function plano(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); }

// 'aaaa-mm-dd' en la hora del equipo (no UTC: a las 8 p. m. en Colombia ya sería mañana)
export function aIso(d) { return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
export function deIso(s) { var p = String(s).split('-'); return new Date(+p[0], p[1] - 1, +p[2]); }
export function hoy(ahora) { return aIso(ahora || new Date()); }
export function sumarDias(iso, n) { var d = deIso(iso); d.setDate(d.getDate() + n); return aIso(d); }

// "Hoy", "Mañana", "Ayer" o "lunes 26 de octubre"
export function nombreDia(iso, ahora) {
    var h = hoy(ahora);
    if (iso === h) return 'Hoy';
    if (iso === sumarDias(h, 1)) return 'Mañana';
    if (iso === sumarDias(h, -1)) return 'Ayer';
    var d = deIso(iso);
    return DIAS[d.getDay()] + ' ' + d.getDate() + ' de ' + MESES[d.getMonth()] + (d.getFullYear() !== deIso(h).getFullYear() ? ' de ' + d.getFullYear() : '');
}
export function fechaLarga(iso) {
    var d = deIso(iso);
    return DIAS[d.getDay()] + ' ' + d.getDate() + ' de ' + MESES[d.getMonth()] + ' de ' + d.getFullYear();
}

// Después de las 5 p. m. lo que se anota suele ser para el día siguiente
export function diaPorDefecto(ahora) {
    ahora = ahora || new Date();
    return ahora.getHours() >= 17 ? sumarDias(hoy(ahora), 1) : hoy(ahora);
}

// "revisar pqr doce de octubre - robledo en la mañana\nen la tarde pqr manrique"
//   -> [{ texto: 'Revisar pqr doce de octubre - robledo', momento: 'manana', fecha }, { texto: 'Pqr manrique', momento: 'tarde', fecha }]
// Cada renglón es un pendiente. "en la mañana / en la tarde" da el momento; "hoy", "mañana", "pasado mañana" y
// "el lunes" cambian el día (si no, queda el del selector). Se quitan del texto porque se ven como etiqueta.
export function leerPendientes(texto, diaBase, ahora) {
    var h = hoy(ahora);
    return String(texto || '').split(/\r?\n|;/).map(function (linea) {
        var t = ' ' + linea.trim() + ' ', p = plano(t), momento = '', fecha = diaBase || h, m;
        var quitar = function (re) { var k = p.search(re); if (k >= 0) { var largo = p.match(re)[0].length; t = t.slice(0, k) + ' ' + t.slice(k + largo); p = p.slice(0, k) + ' ' + p.slice(k + largo); } };

        var reM = /[\s,]+(?:en|por|de|para) la (manana|tarde)\b/;
        if ((m = p.match(reM))) { momento = m[1]; quitar(reM); }
        else if ((m = p.match(/^\s+(manana|tarde)\s*[:,-]\s+/))) { momento = m[1]; quitar(/^\s+(manana|tarde)\s*[:,-]/); }

        var reD = /[\s,]+(?:para |el |este )?(pasado manana|manana|hoy|lunes|martes|miercoles|jueves|viernes|sabado|domingo)(?=[\s,.:-])/;
        if ((m = p.match(reD))) {
            var w = m[1];
            if (w === 'hoy') fecha = h;
            else if (w === 'manana') fecha = sumarDias(h, 1);
            else if (w === 'pasado manana') fecha = sumarDias(h, 2);
            else {
                var objetivo = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'].indexOf(w);
                var dif = (objetivo - deIso(h).getDay() + 7) % 7;
                fecha = sumarDias(h, dif || 7);
            }
            quitar(reD);
        }
        t = t.replace(/\s+/g, ' ').replace(/^[\s,.:;-]+|[\s,.:;-]+$/g, '');
        return { texto: t.charAt(0).toUpperCase() + t.slice(1), momento: momento, fecha: fecha };
    }).filter(function (x) { return x.texto; });
}

// Una actividad sin el ✅ del comienzo (si se pegó con él, el informe no queda con «✅ ✅») y sin espacios de más
export function limpiarActividad(a) { return String(a == null ? '' : a).replace(/^(?:\s*(?:\u2705|\u2714|\u2611)\uFE0F?\s*)+/, '').replace(/[ \t]+/g, ' ').trim(); }
// Mismo formato del grupo: título en negrita y un ✅ por actividad, separadas por un renglón
export function textoInforme(actividades, opciones) {
    opciones = opciones || {};
    var titulo = '*Reporte diario de actividades*' + (opciones.fecha ? '\n_' + fechaLarga(opciones.fecha) + '_' : '');
    var cuerpo = actividades.map(limpiarActividad).filter(Boolean).map(function (a) { return '✅ ' + a; });
    return [titulo].concat(cuerpo).join('\n\n');
}
// Actividades que todavía tienen «…» por completar (p. ej. «a las cuadrillas … .») o quedaron con un hueco antes del punto
export function porCompletar(actividades) {
    return actividades.map(limpiarActividad).filter(function (a) { return a && (a.indexOf('…') >= 0 || /\b(?:la|las) cuadrillas?\s+[.,;]/i.test(a)); });
}

// «Lo de siempre»: el informe que casi todos los días va igual. Se pone solo en un día nuevo y se edita en la página
// (queda en la base con el usuario: public.informes, fecha FECHA_BASE)
export var FECHA_BASE = '2000-01-01';
export var BASE_INFORME = [
    'Se realizaron visitas posoperación a los lotes correspondientes a la cuadrilla 2, verificando en campo las condiciones de las zonas verdes intervenidas; se reportaron las respectivas novedades encontradas al grupo correspondiente.',
    'Se realizó seguimiento a la programación del servicio correspondiente a las cuadrillas 2 y 4.',
    'En los recorridos realizados se reportaron material vegetal, RCD, voluminosos y llantas en los grupos correspondientes.'
];
// Texto de la ventana (una actividad por renglón; los renglones vacíos separan) → lista limpia
export function leerBase(texto) { return String(texto || '').split(/\r?\n/).map(limpiarActividad).filter(Boolean); }
// Las de «lo de siempre» que todavía no están en el informe del día (se comparan sin ✅ ni espacios de más)
export function faltanDeBase(actividades, base) {
    var ya = actividades.map(limpiarActividad);
    return base.map(limpiarActividad).filter(function (b) { return b && ya.indexOf(b) < 0; });
}

function unir(lista) { return lista.length < 2 ? lista.join('') : lista.slice(0, -1).join(', ') + ' y ' + lista[lista.length - 1]; }

// Visitas del día (tabla visitas) -> una frase por tipo, como la que se escribe a mano en el informe
export function frasesVisitas(visitas) {
    var grupos = {};
    visitas.forEach(function (v) {
        var g = grupos[v.tipo] || (grupos[v.tipo] = { n: 0, cuadrillas: [], novedades: 0 });
        g.n++;
        var c = String(v.cuadrilla || '').replace(/^\D+/, '').trim();
        if (c && g.cuadrillas.indexOf(c) < 0) g.cuadrillas.push(c);
        if (v.estado === 'PENDIENTE') g.novedades++;
    });
    return ['EJECUCION', 'OPERACION'].filter(function (k) { return grupos[k]; }).map(function (k) {
        var g = grupos[k], cs = g.cuadrillas.sort(function (a, b) { return a - b; });
        var aCuadrillas = (cs.length === 1 ? 'la cuadrilla ' : cs.length ? 'las cuadrillas ' : 'las cuadrillas') + unir(cs);
        var visitas = g.n === 1 ? 'Se realizó una visita' : 'Se realizaron ' + g.n + ' visitas';
        var novedades = g.novedades ? '; se reportaron las respectivas novedades encontradas al grupo correspondiente.' : '.';
        if (k === 'OPERACION') return visitas + ' durante la operación de ' + aCuadrillas +
            ', verificando en campo la ejecución del corte de césped, el uso de mallas de protección, EPP y señalización, y la limpieza previa de las áreas' + novedades;
        return visitas + ' de posoperación a los lotes correspondientes a ' + aCuadrillas + ', verificando en campo las condiciones de las zonas verdes intervenidas' + novedades;
    });
}
// Cuántas visitas de cada tipo (para el origen de cada frase sugerida), en el mismo orden que frasesVisitas
export function cuentasVisitas(visitas) {
    return ['EJECUCION', 'OPERACION'].map(function (k) { return visitas.filter(function (v) { return v.tipo === k; }).length; }).filter(Boolean);
}

// Novedades que se pasaron a SUBSANADO ese día -> "Se verificó la subsanación de 3 novedades de las cuadrillas 2 y 4."
export function fraseSubsanadas(visitas) {
    if (!visitas.length) return '';
    var cs = [];
    visitas.forEach(function (v) { var c = String(v.cuadrilla || '').replace(/^\D+/, '').trim(); if (c && cs.indexOf(c) < 0) cs.push(c); });
    cs.sort(function (a, b) { return a - b; });
    return 'Se verificó en campo la subsanación de ' + (visitas.length === 1 ? 'una novedad' : visitas.length + ' novedades') + ' reportada' + (visitas.length === 1 ? '' : 's') +
        (cs.length ? ' a ' + (cs.length === 1 ? 'la cuadrilla ' : 'las cuadrillas ') + unir(cs) : '') + '.';
}

// PQR respondidos ese día -> "Se dio respuesta y cierre a las PQRS con ID 440515 y 440600."
export function frasePqrRespondidas(radicados) {
    var ids = radicados.map(function (r) { return String(r || '').trim(); }).filter(Boolean);
    if (!radicados.length) return '';
    if (!ids.length) return radicados.length === 1 ? 'Se dio respuesta y cierre a una PQRS.' : 'Se dio respuesta y cierre a ' + radicados.length + ' PQRS.';
    return 'Se dio respuesta y cierre a ' + (ids.length === 1 ? 'la PQRS con ID ' : 'las PQRS con ID ') + unir(ids) + '.';
}

// Lista corta para una frase: hasta `tope` nombres y cuántos más hay
function unirCorto(lista, tope) { return lista.length <= tope ? unir(lista) : lista.slice(0, tope).join(', ') + ' y ' + (lista.length - tope) + ' más'; }
function sinRepetir(lista) { return lista.map(function (x) { return String(x || '').trim(); }).filter(function (x, i, a) { return x && a.indexOf(x) === i; }); }
function numeros(lista) { return sinRepetir(lista.map(function (z) { var m = /\d+/.exec(String(z || '')); return m ? String(+m[0]) : ''; })).sort(function (a, b) { return a - b; }); }
function enZonas(zonas) { return !zonas.length ? '' : zonas.length === 1 ? ' de la zona ' + zonas[0] : ' de las zonas ' + unir(zonas); }

// 🚶 Tramos revisados ese día (tabla tramos_revisar: zona, hallazgos)
export function fraseTramos(tramos) {
    if (!tramos.length) return '';
    var con = tramos.some(function (t) { return (t.hallazgos || []).length; });
    return 'Se realizó recorrido de verificación por ' + (tramos.length === 1 ? 'un tramo' : tramos.length + ' tramos') + enZonas(numeros(tramos.map(function (t) { return t.zona; }))) +
        (con ? '; las novedades identificadas se reportaron en los grupos correspondientes para su gestión.' : ', sin novedades.');
}
// ✅ Revisiones de LV, RyT y plan de choque: una frase por tipo. conNovedad(r) -> true si alguna novedad (la da revision/comun.js)
var QUE_REVISION = { lv: ['ruta de limpieza vial', 'rutas de limpieza vial'], ryt: ['ruta de recolección y transporte', 'rutas de recolección y transporte'], plan: ['plan de choque', 'planes de choque'] };
export function frasesRevisiones(revisiones, conNovedad) {
    return Object.keys(QUE_REVISION).map(function (k) {
        var l = revisiones.filter(function (r) { return r.tipo === k; });
        if (!l.length) return null;
        var rutas = sinRepetir(l.map(function (r) { return r.ruta; }));
        return { n: l.length, texto: 'Se realizó en campo la revisión de ' + (l.length === 1 ? (k === 'plan' ? 'un ' : 'una ') : l.length + ' ') + QUE_REVISION[k][l.length === 1 ? 0 : 1] +
            (rutas.length ? ' (' + unirCorto(rutas, 6) + ')' : '') +
            (l.some(conNovedad) ? '; se reportaron las novedades encontradas al grupo correspondiente.' : ', sin novedades.') };
    }).filter(Boolean);
}
// 🗑 Puntos críticos agregados ese día
export function fraseCriticos(puntos) {
    if (!puntos.length) return '';
    var sitios = sinRepetir(puntos.map(function (p) { return p.nombre || p.direccion; }));
    return 'Se ' + (puntos.length === 1 ? 'identificó un punto crítico' : 'identificaron ' + puntos.length + ' puntos críticos') + ' por arrojo de residuos' +
        (sitios.length ? ' en ' + unirCorto(sitios, 4) : '') + '; se ' + (puntos.length === 1 ? 'reportó' : 'reportaron') + ' a los grupos correspondientes para su recolección y seguimiento.';
}
// 📐 Descuentos y adiciones de área con fecha de ese día: una frase por clase
export function frasesDescuentos(descuentos) {
    return [false, true].map(function (adicion) {
        var l = descuentos.filter(function (d) { return /^adicion_/.test(String(d.tipo || '')) === adicion; });
        if (!l.length) return null;
        var lotes = sinRepetir([].concat.apply([], l.map(function (d) { return (d.filas || []).map(function (f) { return f.lote || f.mr; }); })));
        var donde = lotes.length ? ' en ' + (lotes.length === 1 ? 'el lote ' : 'los lotes ') + unirCorto(lotes, 6) : '';
        return { n: l.length, texto: adicion ? 'Se realizó verificación de áreas verdes' + donde + ' para evaluar su inclusión en la base de datos de corte de césped.'
            : 'Se verificaron en campo áreas que no se pueden intervenir' + donde + ' y se elaboró el documento de descuento de área correspondiente.' };
    }).filter(Boolean);
}

// Frases que se repiten casi todos los días: se tocan y quedan en el cuadro para completarlas
export var FRASES = [
    { t: 'Posoperación', texto: 'Se realizaron visitas de posoperación a los lotes correspondientes a las cuadrillas … , verificando en campo las condiciones de las zonas verdes intervenidas; se reportaron las respectivas novedades encontradas al grupo correspondiente.' },
    { t: 'Durante la operación', texto: 'Se realizaron visitas durante la operación de las cuadrillas … , verificando en campo la ejecución del corte de césped, el uso de mallas de protección, EPP y señalización, y la limpieza previa de las áreas.' },
    { t: 'Acompañamiento', texto: 'Se realizó acompañamiento a la cuadrilla … en operación, verificando la ejecución de las actividades en los lotes programados.' },
    { t: 'Subsanaciones', texto: 'Se verificó en campo la subsanación de las novedades reportadas a las cuadrillas … .' },
    { t: 'Visita PQRS', texto: 'Durante la jornada se realizó visita de inspección para verificar una PQRS en Zona … ' },
    { t: 'Respuesta PQRS', texto: 'Se dio respuesta y cierre a las PQRS con ID … .' },
    { t: 'Residuos', texto: 'Se reportó la información correspondiente a residuos vegetales, RCD y residuos voluminosos en sus respectivos grupos.' },
    { t: 'Recolección', texto: 'Se verificó la recolección de los residuos vegetales dentro de las 8 horas hábiles siguientes al corte en los lotes intervenidos por las cuadrillas … .' },
    { t: 'Altura', texto: 'Se verificó la altura del césped en los lotes visitados (más de 10 cm antes del corte y entre 2 y 9 cm después).' },
    { t: 'Externalidades', texto: 'Se reportaron las externalidades encontradas en los lotes programados (… ) para su validación.' },
    { t: 'Programación', texto: 'Se revisó la programación de corte de césped enviada por el contratista para el día siguiente.' },
    { t: 'Fotos', texto: 'Se revisó el registro fotográfico (antes, durante, complementarias y después) de los lotes reportados por el contratista.' },
    { t: 'Seguimiento', texto: 'Se consolidó la información de las visitas del día y se actualizó el seguimiento de novedades y subsanaciones.' },
    { t: 'Áreas nuevas', texto: 'Se realizó verificación de áreas verdes en … para evaluar su inclusión en la base de datos de corte de césped.' },
    { t: 'Reunión', texto: 'Se asistió a reunión con … para tratar temas relacionados con la prestación del servicio de corte de césped.' },
    { t: 'Bordeo y plateo', texto: 'Se verificó el bordeo, el plateo de árboles y la perfilación de bordes en los lotes intervenidos por las cuadrillas … .' },
    { t: 'Residuos sin recoger', texto: 'Se evidenciaron residuos vegetales sin recoger en el lote … ; se envió la novedad al supervisor de la cuadrilla para su recolección.' },
    { t: 'Lote no intervenido', texto: 'Se evidenció que el lote … , programado para el día, no fue intervenido; se reportó al contratista para su reprogramación.' },
    { t: 'Mallas y señalización', texto: 'Se realizó retroalimentación al supervisor de la cuadrilla … sobre el uso de mallas de protección y la señalización del área de trabajo.' },
    { t: 'Daños', texto: 'Se verificó en campo el daño reportado en … , ocasionado durante la actividad de corte de césped; se informó al contratista para su reparación.' },
    { t: 'Equipos', texto: 'Se verificó el estado de los equipos (guadañadoras, sopladoras) y el abastecimiento de combustible de la cuadrilla … , sin afectar las zonas verdes.' },
    { t: 'Lluvia', texto: 'Debido a las condiciones climáticas (lluvia), se suspendió la actividad de corte de césped en los lotes programados para las cuadrillas … .' },
    { t: 'Descuentos', texto: 'Se consolidaron las novedades no subsanadas dentro del plazo para aplicar el descuento correspondiente en la factura.' },
];

// Revisión de la factura de cada quincena (corte de césped), en el tono del reporte diario de los inspectores
export var FRASES_FACTURA = [
    { t: 'Recepción de la factura', texto: 'Durante la jornada se llevó a cabo la recepción de la información correspondiente a la facturación de la … quincena del mes de … y se adelanta la revisión.' },
    { t: 'Revisión de la factura', texto: 'Se adelantó la revisión de la facturación de la … quincena del mes de … , verificando las microrrutas y áreas reportadas como ejecutadas por el contratista.' },
    { t: 'Cruce con la programación', texto: 'Se realizó el cruce de las microrrutas facturadas de la … quincena de … con la programación del servicio, los reportes de ejecución de las cuadrillas y las visitas de interventoría.' },
    { t: 'Registro fotográfico de la factura', texto: 'Se verificó el registro fotográfico de las microrrutas facturadas de la … quincena de … (antes, durante y después), como soporte de la ejecución.' },
    { t: 'Áreas facturadas', texto: 'Se verificaron las áreas facturadas de la … quincena de … contra la base de datos del servicio y los descuentos de área aplicados.' },
    { t: 'Descuentos en la factura', texto: 'Se consolidaron los descuentos de la … quincena de … por novedades no subsanadas dentro del plazo y por áreas que no se pueden intervenir, para aplicarlos en la factura.' },
    { t: 'Observaciones a la factura', texto: 'Se remitieron al contratista las observaciones resultantes de la revisión de la facturación de la … quincena de … para su ajuste.' },
    { t: 'Factura revisada', texto: 'Se culminó la revisión de la facturación de la … quincena del mes de … y se remitió para el visto bueno correspondiente.' },
    { t: 'Seguimiento a la programación', texto: 'Se realizó seguimiento a la programación del servicio correspondiente a las cuadrillas … .' },
    { t: 'Acumulación de residuos', texto: 'Se reportó la acumulación de residuos vegetales en los grupos correspondientes.' },
];

// Otro servicio: recorridos de verificación de sectores (RCD, aliados de recolección), en el mismo tono
export var FRASES_RECORRIDO = [
    { t: 'Recorrido', texto: 'Se realizó recorrido de verificación por los sectores de … .' },
    { t: 'Novedades RCD', texto: 'Durante el recorrido se identificaron novedades relacionadas con residuos de construcción y demolición (RCD), principalmente sobre … ; estas situaciones fueron referenciadas y reportadas en los grupos correspondientes para su respectiva gestión.' },
    { t: 'Aliado recolectando', texto: 'Se evidenció la presencia del aliado … realizando actividades de recolección en … .' },
    { t: 'Sector controlado', texto: 'El sector se encuentra controlado; sin embargo, las novedades identificadas fueron reportadas durante el recorrido para su gestión.' },
    { t: 'Sin novedades', texto: 'El sector se encuentra controlado y no se identificaron novedades durante el recorrido.' },
    { t: 'Recorrido zonas verdes', texto: 'La Interventoría del Área de Servicio de Aseo realiza recorrido en las zonas verdes de … , donde se identificaron varias novedades por RCD, voluminosos y ordinarios.' },
    { t: 'Plan choque', texto: 'Los puntos de … se encuentran descargados; hay plan choque interviniendo.' },
    { t: 'Acompañamiento plan choque', texto: 'Se realizó acompañamiento al plan choque en … , verificando la recolección de RCD, voluminosos y ordinarios.' },
    { t: 'Habitantes de calle', texto: 'Se observan habitantes en condición de calle generando novedades, las cuales fueron reportadas a los grupos correspondientes para su gestión.' },
    { t: 'Voluminosos', texto: 'Se identificaron residuos voluminosos (colchones, muebles, entre otros) en … ; se reportaron al grupo correspondiente para su recolección.' },
    { t: 'Punto crítico', texto: 'Se identificó punto crítico por arrojo de residuos en … ; se reportó a los grupos correspondientes para su recolección y seguimiento.' },
    { t: 'Recolección verificada', texto: 'Se verificó la recolección de las novedades reportadas en … ; el sector se encuentra limpio.' },
    { t: 'Barrido', texto: 'Se verificó la actividad de barrido y limpieza de vías y áreas públicas en … .' },
    { t: 'Cestas', texto: 'Se verificó el estado de las cestas públicas en … ; se reportaron las que se encontraron llenas o en mal estado.' },
    { t: 'Contenedores', texto: 'Se verificó el estado y la limpieza de los contenedores ubicados en … ; se reportaron las novedades encontradas para su gestión.' },
    { t: 'Microrruta', texto: 'Se verificó el cumplimiento de la microrruta de recolección de residuos ordinarios en … .' },
    { t: 'Segunda visita', texto: 'Se realizó verificación de las microrrutas … con novedades de recolección, en segunda visita para requerimiento.' },
    { t: 'Segunda visita parcial', texto: 'Se realizó verificación de la microrruta … con novedades de recolección, en segunda visita para requerimiento: solo se recolectó … punto(s) de … .' },
    { t: 'Fuera de horario', texto: 'Se evidenció presentación de residuos fuera del horario de recolección en … ; se reportó para su gestión y sensibilización a la comunidad.' },
    { t: 'Sensibilización', texto: 'Se realizó sensibilización a la comunidad de … sobre la adecuada presentación de los residuos y los horarios de recolección.' },
    { t: 'Punto persiste', texto: 'El punto crítico de … persiste pese a la intervención; se reportó nuevamente a los grupos correspondientes para su gestión y seguimiento.' },
    { t: 'Animal muerto', texto: 'Se reportó animal muerto en vía pública en … para su recolección.' },
    { t: 'Lavado', texto: 'Se verificó la actividad de lavado de áreas públicas (puentes peatonales, plazoletas) en … .' },
    { t: 'Georreferenciadas', texto: 'Las novedades identificadas fueron georreferenciadas y registradas fotográficamente para su seguimiento.' },
    { t: 'Reportados en grupos', texto: 'En los recorridos realizados se reportaron material vegetal, RCD, voluminosos y llantas en los grupos correspondientes.' },
    { t: 'Voluminosos, RCD y llantas', texto: 'Durante los recorridos se evidenciaron residuos voluminosos, RCD, residuos ordinarios y llantas, los cuales fueron reportados en los grupos correspondientes para su respectiva gestión.' },
    { t: 'Recorrido por la zona', texto: 'Durante el recorrido por la zona se reportaron los voluminosos, RCD y llantas a sus respectivos grupos.' },
    { t: 'Vías principales', texto: 'Se hizo recorrido en vías principales y se visitaron puntos críticos.' },
    { t: 'Recorrido en conjunto', texto: 'La Interventoría del Área de Servicio de Aseo de Emvarias realiza recorrido de verificación en conjunto con … por … , desde … hasta … .' },
    { t: 'Visita del alcalde', texto: 'Teniendo en cuenta la visita programada del alcalde para … .' },
    { t: 'Novedades evidenciadas', texto: 'Durante el recorrido se evidencian novedades de residuos ordinarios acumulados, llantas, residuos esparcidos, RCD y voluminosos.' },
    { t: 'Volqueta del aliado', texto: 'Asimismo, se observa que … volqueta(s) del aliado … se encuentra(n) realizando recolección en … .' },
    { t: 'Enviadas para pronta atención', texto: 'Las novedades encontradas fueron enviadas a los diferentes grupos correspondientes para su pronta atención.' },
];

// Reporte parcial de domingos y festivos (turno tarde, centro): por zona, rutas de limpieza vial (terminan en DOM),
// rutas de recolección y transporte (números) y recorrido de vías y parques; cada lista va renglón por renglón con «* ».
export var FRASES_DOMINGO = [
    { t: 'Zona', texto: 'ZONA …' },
    { t: 'Rutas limpieza vial', texto: 'Se realiza verificación de las siguientes rutas de limpieza vial en operación:\n\n* …' },
    { t: 'Rutas recolección y transporte', texto: 'Se realiza verificación de las siguientes rutas de recolección y transporte en operación:\n\n* …' },
    { t: 'Recorrido vías y parques', texto: 'Se realiza recorrido en vías principales, vías secundarias y parques:\n\n* …' },
    { t: 'Jornada sin novedad', texto: 'Hasta el momento transcurre la jornada sin novedad.' },
];

// Mensajes informativos: avisos del momento que se mandan sueltos al grupo (no van dentro del reporte con ✅)
export var FRASES_INFORMATIVOS = [
    { t: 'Sistema vial del río', texto: 'Al momento se realiza intervención del sistema vial del río con medidas de seguridad tanto para el personal como para terceros, por el aliado Precoodes.' },
    { t: 'Intervención en curso', texto: 'Al momento se realiza intervención de … con medidas de seguridad tanto para el personal como para terceros, por el aliado … .' },
    { t: 'Corte en curso', texto: 'Al momento se realiza corte de césped en … por la cuadrilla … , con mallas de protección, señalización y EPP.' },
    { t: 'Recolección en curso', texto: 'Al momento se realiza recolección de residuos vegetales en … por el aliado … .' },
    { t: 'Plan choque en curso', texto: 'Al momento se realiza plan choque en … , con recolección de RCD, voluminosos y ordinarios.' },
    { t: 'Punto crítico en atención', texto: 'Al momento se realiza atención del punto crítico de … por el aliado … .' },
    { t: 'Cierre de vía', texto: 'Se informa cierre parcial de … por la intervención; se cuenta con señalización y personal de apoyo para el paso de peatones y vehículos.' },
    { t: 'Suspensión por lluvia', texto: 'Se informa que por condiciones climáticas (lluvia) se suspende momentáneamente la actividad en … ; se reanudará cuando mejoren las condiciones.' },
    { t: 'Se reanuda', texto: 'Se informa que se reanuda la actividad en … .' },
    { t: 'Intervención terminada', texto: 'Se finaliza la intervención en … ; el área queda limpia y despejada.' },
    { t: 'Novedad reportada', texto: 'Se informa novedad en … : … ; se reportó al grupo correspondiente para su atención.' },
    { t: 'Sin novedad', texto: 'Hasta el momento transcurre la jornada sin novedad.' },
];
// Mientras la llamada anterior no termine, las nuevas no hacen nada (doble toque, tecla repetida)
export function unaALaVez(fn) {
    var ocupado = false;
    return async function () {
        if (ocupado) return;
        ocupado = true;
        try { return await fn.apply(this, arguments); } finally { ocupado = false; }
    };
}
// Devuelve algo quitado a su puesto (o al final, si la lista se acortó)
export function reponerEn(lista, i, algo) {
    var out = lista.slice();
    out.splice(Math.min(i, out.length), 0, algo);
    return out;
}
