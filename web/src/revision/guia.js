// Guía dominical y festivos 2026 (v2) y su imagen de actividades por turno: lo que le toca a cada inspector y cuánto lleva.
// Sin nada de la página, para probarlo. Lo que se puede contar sale de las revisiones del día; lo demás se marca a mano.
// item.siLunes: solo cuando el lunes siguiente es festivo.
import { esFestivo, festivos } from '../horas/distribucion.js';
function lv(zona, meta, extra) { return { id: 'lv' + zona, texto: 'Rutas LV Zona ' + zona + (extra || ''), tipo: 'lv', zona: String(zona), meta: meta }; }
function ryt(zona, meta, extra) { return { id: 'ryt' + zona, texto: 'Rutas R&T Zona ' + zona + (extra || ''), tipo: 'ryt', zona: String(zona), meta: meta }; }
function mano(id, texto, ayuda, siLunes) { return { id: id, texto: texto, ayuda: ayuda || '', siLunes: !!siLunes }; }
var GPS = ' (con GPS)';
var VIAS = mano('vias', 'Vías principales durante la inspección de rutas LV');
var INSTRUMENTOS = mano('instrumentos', 'Instrumentos diligenciados al finalizar cada actividad');
var RECUERDA = mano('recuerda', 'Evidencias registradas y novedades notificadas en los grupos');

export var GUIA = {
    am1: { nombre: 'AM-1 · Occidente', region: 'Occidente', horario: '5:00 – 13:00', turno: 'Mañana', items: [
        mano('alcoholemia', 'Pruebas de alcoholemia en despacho (5:00, en la planta): FUNTRAEV y FUDEA', 'Tomar registro fotográfico. Si hay un positivo: hacer el informe, y deben reemplazar a la persona para cumplir la ruta.'),
        mano('alco_neg', 'Resultado de alcoholemia: todas negativas', 'Márquelo solo si no hubo ningún positivo.'),
        { id: 'despachados', texto: 'Tripulaciones R&T en despacho', tipo: 'despacho', zona: '', meta: 3 },
        mano('despacho', 'Despacho total del turno 1 validado'),
        lv(2, 5), lv(4, 5), lv(6, 5),
        mano('pn_tn', 'Punto Naranja Terminal del Norte (6:00 a 14:00): 2 operarios', 'Se entra por la paralela al parqueadero de la Terminal; la auto compactadora está junto al punto naranja.'),
        mano('p2p', 'Reporte en el grupo puerta a puerta'),
        ryt(2, 1, GPS), ryt(4, 1, GPS), ryt(6, 1, GPS),
        mano('notificar', 'R&T en vías principales notificadas al grupo'),
        VIAS, mano('eventos', 'Eventos especiales del día'), INSTRUMENTOS, RECUERDA
    ] },
    am2: { nombre: 'AM-2 · Oriente', region: 'Oriente', horario: '5:00 – 13:00', turno: 'Mañana', items: [
        lv(1, 5), lv(3, 5), lv(5, 5), ryt(1, 1, GPS), ryt(3, 1, GPS), ryt(5, 1, GPS),
        mano('notificar', 'R&T en vías principales notificadas al grupo'),
        mano('pn_flores', 'Punto Naranja Placita de Flórez (6:00 a 14:00)'),
        VIAS, mano('eventos', 'Eventos especiales del día'), INSTRUMENTOS, RECUERDA
    ] },
    intermedio: { nombre: 'Intermedio', horario: '8:00 – 16:00', turno: 'Intermedio', items: [
        lv(7, 10, ' AM'), ryt(7, 2), lv(4, 3, ' PM'), ryt(9, 1),
        mano('pn_tn', 'Punto Naranja Terminal del Norte (13:00 a 21:00): 1 operario'),
        VIAS, mano('eventos', 'Eventos especiales del día, occidente PM'), INSTRUMENTOS, RECUERDA
    ] },
    pm: { nombre: 'PM-1 · Centro tarde y Poblado', horario: '13:00 – 21:00', turno: 'Tarde', items: [
        lv(7, 10), lv(5, 3, ' PM (Provenza, Lleras y Ciudad del Río)'), ryt(7, 2),
        mano('ciclovia', 'Aseo de la ciclovía Avenida El Poblado, después del cierre (desde las 14:00)'),
        mano('pn_provenza', 'Punto Naranja Provenza (14:00 a 22:00)'),
        VIAS, mano('eventos', 'Eventos especiales del día, oriente PM'), INSTRUMENTOS, RECUERDA
    ] },
    noche: { nombre: 'Noche · Despacho, Zonas 4, 5 y 7', horario: '20:00 – 4:00', turno: 'Noche', items: [
        mano('alcoholemia', 'Pruebas de alcoholemia en despacho: FUNTRAEV y FUDEA', 'Si hay un positivo: hacer el informe, y deben reemplazar a la persona para cumplir la ruta.'),
        mano('alco_neg', 'Resultado de alcoholemia: todas negativas', 'Márquelo solo si no hubo ningún positivo.'),
        { id: 'despachados', texto: 'Carros en despacho, base de Bello (3 o 4)', tipo: 'despacho', zona: '', meta: 3 },
        mano('despacho', 'Despacho total del turno 3 validado'),
        lv(5, 3, ' (Parque El Poblado, Calle 10 y Parque Lleras)'),
        mano('vias5', 'Prestación del servicio y vías principales de la Zona 5'),
        lv(4, 2, ' (en la 70, si están)'), ryt(4, 1, ' (el recolector que vea)'),
        mano('vias4', 'Recorrido por las vías principales de la Zona 4'),
        lv(7, 10, ' (10 a 12)'), ryt(7, 2, ' (vehículos recolectores en el centro)'),
        mano('pp_provenza', '5 operarios de aprovechamiento en Provenza (el lunes siguiente es festivo)', '', true),
        mano('eventos', 'Eventos especiales de la noche'), INSTRUMENTOS, RECUERDA
    ], pendiente: [
        'Siniestro fatal: confirmar si hay un vehículo de Emvarias relacionado.',
        'Cualquier incidente con un operario.',
        'Aguacero muy fuerte: solo si se presenta, atender la contingencia.'
    ] }
};

// Una ruta de RyT revisada en despacho: va aparte y no cuenta como recolector en la vía
export function enDespacho(r) { return r.tipo === 'ryt' && (r.items || {}).en_despacho === 'si'; }
// Cómo sale en el reporte lo que se marca a mano: [sección, texto]. Sección: 'despacho', el número de una zona o '' (adicional).
// Instrumentos, evidencias y el resultado de alcoholemia no llevan renglón propio.
var INFORME = {
    despacho: ['despacho', 'Se valida el despacho total del turno'],
    pn_tn: ['', 'Se verifica el Punto Naranja Terminal del Norte'],
    pn_flores: ['', 'Se verifica el Punto Naranja Placita de Flórez'],
    pn_provenza: ['', 'Se verifica el Punto Naranja Provenza'],
    p2p: ['', 'Se realiza el reporte en el grupo puerta a puerta'],
    notificar: ['', 'Se notifican al grupo las rutas R&T en vías principales'],
    ciclovia: ['', 'Se verifica el aseo de la ciclovía de la Avenida El Poblado después del cierre'],
    pp_provenza: ['', 'Se verifican los 5 operarios de aprovechamiento en Provenza'],
    vias: ['', 'Se verifican las vías principales durante las rutas de limpieza vial'],
    vias5: ['5', 'Se verifica la prestación del servicio y las vías principales de la zona'],
    vias4: ['4', 'Se realiza recorrido por las vías principales de la zona'],
    eventos: ['', 'Se atienden los eventos especiales']
};
// Lo marcado, listo para el reporte: { despacho: [...], otras: [...] }. En otras, lo de una zona va como "Zona 5: ..."
export function lineasGuia(clave, marcas, lunesFestivo) {
    var out = { despacho: [], otras: [] };
    marcas = marcas || {};
    if (!GUIA[clave]) return out;
    GUIA[clave].items.forEach(function (i) {
        if (i.tipo || !marcas[i.id] || (i.siLunes && !lunesFestivo)) return;
        if (i.id === 'alcoholemia') return out.despacho.push('Se realiza acompañamiento en pruebas de alcoholemia en FUNTRAEV y FUDEA' + (marcas.alco_neg ? ' - negativas' : ''));
        var inf = INFORME[i.id];
        if (!inf) return;
        if (inf[0] === 'despacho') out.despacho.push(inf[1]);
        else out.otras.push((inf[0] ? 'Zona ' + inf[0] + ': ' : '') + inf[1]);
    });
    return out;
}

// Mensaje de inicio para el grupo cuando se hacen las pruebas de alcoholemia en despacho
export function mensajeAlcoholemia(turno, negativas) {
    return (turno === 'Noche' ? 'Buenas noches' : turno === 'Tarde' ? 'Buenas tardes' : 'Buenos días') +
        ', la Interventoría del Área de Servicios de Aseo realizó verificación de pruebas de alcoholemia en despacho, ambas fundaciones las realizaron y ' +
        (negativas ? 'no se encontraron novedades.' : 'se encontraron novedades, que se reportan en el grupo para su gestión.');
}

// ---------- Qué día y turno valen ahora, y qué se ve en el mapa (Revisión y Mapa rápido usan lo mismo) ----------
function masDias(f, n) { return new Date(Date.parse(f + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10); }
// leer(clave, porDefecto): localStorage. El turno elegido ese día o, si no, el último que se usó
export function turnoGuia(leer, fecha) {
    var c = leer('revision_guia_turno_' + fecha, '') || leer('revision_guia_turno', '');
    return GUIA[c] ? c : '';
}
// El turno de la noche termina a las 4:00: después de medianoche sigue valiendo la guía del día en que empezó
export function diaGuia(leer, hoy, hora) {
    var ayer = masDias(hoy, -1);
    return hora < 5 && esFestivo(ayer) && leer('revision_guia_turno_' + ayer, '') === 'noche' ? ayer : hoy;
}
var FIJOS = { '01-01': 'Año Nuevo', '05-01': 'Día del Trabajo', '07-20': 'Independencia', '08-07': 'Batalla de Boyacá', '12-08': 'Inmaculada Concepción', '12-25': 'Navidad' };
var LUNES = [['01', 'Reyes Magos'], ['03', 'San José'], ['07', 'Virgen de Chiquinquirá'], ['08', 'Asunción de la Virgen'], ['10', 'Día de la Raza']];
// 'Navidad', 'Domingo'… o '' si es un día corriente. Las fechas las pone esFestivo(); aquí solo va el nombre
export function nombreFestivo(f) {
    if (!esFestivo(f)) return '';
    var md = f.slice(5), mes = f.slice(5, 7), dia = +f.slice(8), sem = new Date(f + 'T00:00:00Z').getUTCDay();
    if (FIJOS[md]) return FIJOS[md];
    if (sem === 0) return 'Domingo';
    if (sem === 4) return 'Jueves Santo';
    if (sem === 5) return 'Viernes Santo';
    if (mes === '11') return dia <= 7 ? 'Todos los Santos' : 'Independencia de Cartagena';
    if (md >= '06-29' && md <= '07-05') return 'San Pedro y San Pablo';
    if (mes === '05' || mes === '06') {   // las que dependen de la Pascua, siempre en este orden
        var pascua = Object.keys(festivos(+f.slice(0, 4))).sort().filter(function (x) { return x.slice(5) > '05-01' && x.slice(5) < '06-29'; });
        return ['Ascensión del Señor', 'Corpus Christi', 'Sagrado Corazón'][pascua.indexOf(f)] || 'Festivo';
    }
    return (LUNES.find(function (x) { return x[0] === mes; }) || [])[1] || 'Festivo';
}

// Zonas y jornadas con plano de barrido de domingos y festivos (public/data/rapido/capa_barrido_dom.js; lo compara una prueba)
var CON_PLANO = ['1|Mañana', '2|Mañana', '3|Mañana', '4|Mañana', '5|Mañana', '6|Mañana', '7|Mañana', '1|Tarde', '4|Tarde', '5|Tarde', '7|Tarde', '5|Noche', '7|Noche'];
// En el plano, la tarde de la Zona 7 va numerada como Z8R150_DOM…
export function zonaPlano(d) { var m = /^Z(\d+)/i.exec((d && d.n) || ''), z = m ? String(+m[1]) : ''; return z === '8' ? '7' : z; }
function paresDe(clave) {
    return GUIA[clave].items.filter(function (i) { return i.tipo === 'lv'; }).map(function (i) {
        var j = / AM\b/.test(i.texto) ? 'Mañana' : / PM\b/.test(i.texto) ? 'Tarde' : GUIA[clave].turno;
        return { id: i.id, zona: i.zona, jornada: j, plano: CON_PLANO.indexOf(i.zona + '|' + j) !== -1 };
    });
}
// Lo que el mapa muestra de la guía. ver: una actividad (lv7, vias5…) o vacío = todo el turno
// → { clave, ver, rutas: [{ id, zona, jornada, plano }], zonas: ['7', …] (tramos de vías principales), ciclovia: true si se dibuja } o null
export function vistaGuia(clave, ver) {
    if (!Object.prototype.hasOwnProperty.call(GUIA, clave)) return null;
    var todas = paresDe(clave), una = todas.filter(function (x) { return x.id === ver; }), via = /^vias(\d+)$/.exec(ver || '');
    var ciclo = GUIA[clave].items.some(function (i) { return i.id === 'ciclovia'; });
    if (ver === 'ciclovia') return ciclo ? { clave: clave, ver: ver, rutas: [], zonas: [], ciclovia: true } : null;
    if (ver === 'vias' || via) {
        if (!GUIA[clave].items.some(function (i) { return i.id === ver; })) return null;
        return { clave: clave, ver: ver, rutas: [], zonas: via ? [via[1]] : todas.map(function (x) { return x.zona; }) };
    }
    if (ver && !una.length) return null;
    var r = ver ? una : todas;
    return { clave: clave, ver: ver || '', rutas: r, zonas: r.map(function (x) { return x.zona; }), ciclovia: ciclo && !ver };
}
// ¿Esta ruta del plano dominical es de lo que se está viendo?
export function enVista(v, d) { return v.rutas.some(function (x) { return x.zona === zonaPlano(d) && x.jornada === d.j; }); }
// Enlace al Mapa rápido con lo de la guía prendido; '' si esa actividad no tiene nada que mostrar en el mapa
export function enlaceMapa(clave, ver) {
    var v = vistaGuia(clave, ver);
    if (!v || !v.ciclovia && !/^vias/.test(ver || '') && !v.rutas.some(function (x) { return x.plano; })) return '';
    return 'mapa_rapido.html?modo=aseo&guiadom=' + clave + (ver ? '&ver=' + ver : '');
}

function claveRuta(r) { return String(r.ruta || '').trim().toUpperCase() + '|' + String(r.control || '').trim().toUpperCase(); }
// Rutas distintas revisadas de ese servicio y zona (o en despacho): la misma ruta dos veces cuenta una
export function contar(revisiones, tipo, zona) {
    var vistas = {};
    revisiones.forEach(function (r) {
        if (tipo === 'despacho' ? enDespacho(r) : r.tipo === tipo && !enDespacho(r) && String(r.zona || '').trim() === zona) vistas[claveRuta(r)] = 1;
    });
    return Object.keys(vistas).length;
}
// La otra revisión de esa ruta en ese día, si ya hay una. Otro vehículo, o en despacho y luego en la vía, cuenta aparte
// (igual que en la guía). El plan de choque no entra: es un sector, y se puede volver a ver cómo avanza
export function revisionRepetida(lista, r) {
    if (r.tipo === 'plan' || !String(r.ruta || '').trim() && !String(r.control || '').trim()) return null;
    return lista.find(function (x) {
        return x.id !== r.id && x.fecha === r.fecha && x.tipo === r.tipo && enDespacho(x) === enDespacho(r) && claveRuta(x) === claveRuta(r);
    }) || null;
}
export function avanceGuia(clave, revisiones, marcas, lunesFestivo) {
    var items = GUIA[clave].items.filter(function (i) { return !i.siLunes || lunesFestivo; }).map(function (i) {
        if (!i.tipo) return Object.assign({}, i, { hecho: !!(marcas || {})[i.id] });
        var lleva = contar(revisiones, i.tipo, i.zona);
        return Object.assign({}, i, { lleva: lleva, hecho: lleva >= i.meta });
    });
    return { items: items, hechos: items.filter(function (i) { return i.hecho; }).length, total: items.length };
}
