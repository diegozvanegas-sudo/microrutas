// Zonas verdes, General y LV y RyT. Una sola lista: antes estaba copiada en cada página.
// Análisis de lotes no va aquí: sigue en el menú Más. Sin estilos, para poder probarlo.

var SERVICIOS = [
    ['🌿', 'Zonas verdes', [
        ['subsanaciones.html', '📋 Subsanaciones', 'Visitas a los lotes, novedades y pre-rutas'],
        ['mapa_rapido.html', '🗺️ Mapa', 'Mapa principal de lotes, rutas y visitas'],
        ['manto_verde.html', '🌱 Manto Verde', 'Solo zonas verdes, pintadas según la descripción de cada lote (por ahora, cuadrilla 4)'],
        ['pqr.html', '📝 PQR', 'Leer una queja y armar la respuesta'],
        ['radicar.html', '🏛️ Radicar PQR', 'Dejar lista una PQR para radicarla en el formulario de EMVARIAS'],
        ['subsanaciones.html#auditar', '🔍 Auditar ZIP', 'Subir el ZIP de fotos de una cuadrilla y que el motor del PC haga la auditoría'],
        ['cruce.html', '📊 Cruce programado / realizado', 'Lo programado por quincena y día contra lo que las cuadrillas reportaron hecho: dónde va cada una'],
        ['optimizar.html', '🛣️ Programación por cercanía', 'La programación del mes contra una armada por sectores: lotes cercanos el mismo día y quincenales a 14 días'],
        ['descuentos.html', '📐 Descuentos y adiciones', 'Documento de descuento o adición de área (cerramiento, predio privado, zona verde nueva…) con el área dibujada en el mapa'],
        ['contrato.html?doc=GUIA-CAMPO', '🧭 Guía de campo', 'Qué revisar en campo del corte de césped, con ejemplos y lo que dice el contrato', 'nav-guia'],
        ['requerimiento.html', '📨 Requerimientos', 'Requerimientos de interventoría al contratista, en PDF para enviar por correo', 'nav-req'],
        ['espartillos.html', '🌾 Espartillos', 'Los espartillos por zona y comuna, con lo programado y ejecutado en el mes']
    ]],
    ['📂', 'General', [
        ['mi_dia.html', '☀️ Mi día', 'Qué vence hoy y qué sigue: visitas, pre-ruta, pendientes, recordatorios y PQR en una sola página'],
        ['pendientes.html', '📌 Pendientes', 'Lo que queda por hacer'],
        ['informe.html', '🗒️ Informe', 'Reporte diario de actividades'],
        ['contrato.html', '📜 Contrato', 'Contratos, convenios y mapas mentales', 'nav-contrato'],
        ['cronogramas.html', '🗓️ Cronogramas', 'Recorridos y frecuencias por zona, con su guía en el mapa'],
        ['programados.html', '⏰ Envíos programados', 'Mensajes de WhatsApp que salen solos a la hora elegida'],
        ['preguntar.html', '🤖 Pregúntale a Claude', 'Preguntas sobre el mapa, las revisiones, las visitas y el contrato; las responde Claude desde el PC'],
        ['instrumento.html', '🧾 Instrumentos', 'Formularios de Google de los instrumentos (plan de choque y domingos), ya llenos para revisar y enviar']
    ]],
    ['🚛', 'LV y RyT', [
        ['horas.html', '⏱️ Horas extras', 'Validar las horas extras con la hora real y los horarios'],
        ['horarios.html', '🕒 Horarios de rutas', 'Horario de salida de cada ruta de recolección'],
        ['revision.html', '✅ Revisión', 'Checklist de LV, RyT y plan de choque, por ruta y por operario'],
        ['despacho.html', '🚦 Despacho', 'Reporte de asignación, retrasos, volquetas, motocarros y Stand By']
    ]]
];

function actual(href, aqui) {
    var u;
    try { u = new URL(href, 'https://x/'); } catch (e) { return false; }
    if (u.hash) return false;
    var arch = decodeURIComponent(u.pathname.split('/').pop() || '').toLowerCase();
    var d = u.searchParams.get('doc') || '', doc = (aqui && aqui.doc) || '';
    if (arch !== String((aqui && aqui.archivo) || '').toLowerCase()) return false;
    if (d || doc) return d === doc;
    return true;
}

// aqui: { archivo, doc }. Guía, Requerimientos y Contrato nacen ocultos; la sesión los muestra si hay permiso.
export function htmlServicios(aqui) {
    return SERVICIOS.map(function (g) {
        return '<details class="nav-menu"><summary>' + g[0] + ' <span>' + g[1] + '</span></summary><div class="nav-menu-lista">' +
            g[2].map(function (h) {
                return '<a href="' + h[0] + '"' + (h[3] ? ' id="' + h[3] + '" hidden' : '') +
                    (actual(h[0], aqui) ? ' aria-current="page"' : '') + ' title="' + h[2] + '">' + h[1] + '</a>';
            }).join('') + '</div></details>';
    }).join('');
}
