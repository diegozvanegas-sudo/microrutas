// Secciones y herramientas que el administrador enciende o apaga por usuario (👥 Usuarios → Editar → Secciones).
// En la base se guarda solo lo apagado (perfiles.ocultas, 0024_secciones_por_usuario.sql) con estas claves: no cambiarlas,
// porque lo ya guardado dejaría de coincidir. Una sección nueva se agrega aquí y queda encendida para todos.
// Aquí va solo la lógica (sin pantalla); sesion.js la aplica al menú y a la página.
//
//   puede(permisos, clave)     -> true si ese usuario la ve ({ admin, contrato, ocultas, instalacion } de mis_permisos)
//   enInstalacion(apagadas, k) -> true si la sección existe en esta instalación (0031: lo apagado vale para todos,
//                                 administradores incluidos; las que viven dentro de otra se apagan con ella)
//   claveDeEnlace(href)        -> la clave de un enlace del menú ('pqr.html' → 'pqr', '…?herramienta=fotos' → 'fotos')
//   clavePagina(href)          -> la clave de la página abierta (sin contar #auditar ni ?herramienta)
//   primeraPermitida(permisos) -> la primera página que sí puede abrir (para mandarlo allá)

// contrato: además pide «Puede ver el contrato». dentro: se abre dentro de otra sección y sin ella no se ve.
// enPagina: vive en esa página pero es de todos (🧰 Crear archivos): se abre aunque esa sección esté apagada
// noInicio: no es la página a la que se manda a quien abre una sección apagada (igual que el mapa)
// servicio: un servicio externo que usan varias páginas (sin página propia): apagado, sus botones no salen (data-seccion)
export var SECCIONES = [
    { clave: 'subsanaciones', nombre: '📋 Subsanaciones', grupo: 'Zonas verdes', pagina: 'subsanaciones.html' },
    { clave: 'mapa', nombre: '🗺️ Mapa', grupo: 'Zonas verdes', pagina: 'mapa_rapido.html', otras: ['index.html'] },
    { clave: 'manto', nombre: '🌱 Manto Verde', grupo: 'Zonas verdes', pagina: 'manto_verde.html', dentro: 'mapa', noInicio: true },
    { clave: 'pqr', nombre: '📝 PQR', grupo: 'Zonas verdes', pagina: 'pqr.html' },
    { clave: 'radicar', nombre: '🏛️ Radicar PQR', grupo: 'Zonas verdes', pagina: 'radicar.html' },
    { clave: 'auditar', nombre: '🔍 Auditar ZIP', grupo: 'Zonas verdes', pagina: 'subsanaciones.html', hash: '#auditar', dentro: 'subsanaciones' },
    { clave: 'cruce', nombre: '📊 Cruce programado / realizado', grupo: 'Zonas verdes', pagina: 'cruce.html' },
    { clave: 'optimizar', nombre: '🛣️ Programación por cercanía', grupo: 'Zonas verdes', pagina: 'optimizar.html' },
    { clave: 'descuentos', nombre: '📐 Descuentos y adiciones', grupo: 'Zonas verdes', pagina: 'descuentos.html' },
    { clave: 'guia', nombre: '🧭 Guía de campo', grupo: 'Zonas verdes', pagina: 'contrato.html', doc: 'GUIA-CAMPO', contrato: true },
    { clave: 'requerimientos', nombre: '📨 Requerimientos', grupo: 'Zonas verdes', pagina: 'requerimiento.html', contrato: true },
    { clave: 'espartillos', nombre: '🌾 Espartillos', grupo: 'Zonas verdes', pagina: 'espartillos.html' },
    { clave: 'analisis', nombre: '📐 Análisis de lotes', grupo: 'Zonas verdes', pagina: 'analisis.html' },
    { clave: 'midia', nombre: '☀️ Mi día', grupo: 'General', pagina: 'mi_dia.html', noInicio: true },
    { clave: 'pendientes', nombre: '📌 Pendientes', grupo: 'General', pagina: 'pendientes.html' },
    { clave: 'informe', nombre: '🗒️ Informe', grupo: 'General', pagina: 'informe.html' },
    { clave: 'contrato', nombre: '📜 Contrato', grupo: 'General', pagina: 'contrato.html', contrato: true },
    { clave: 'cronogramas', nombre: '🗓️ Cronogramas', grupo: 'General', pagina: 'cronogramas.html' },
    { clave: 'programados', nombre: '⏰ Envíos programados', grupo: 'General', pagina: 'programados.html', dentro: 'whatsapp' },
    { clave: 'preguntar', nombre: '🤖 Pregúntale a Claude', grupo: 'General', pagina: 'preguntar.html' },
    { clave: 'instrumento', nombre: '🧾 Instrumentos', grupo: 'General', pagina: 'instrumento.html' },
    { clave: 'horas', nombre: '⏱️ Horas extras', grupo: 'LV y RyT', pagina: 'horas.html' },
    { clave: 'horarios', nombre: '🕒 Horarios de rutas', grupo: 'LV y RyT', pagina: 'horarios.html' },
    { clave: 'revision', nombre: '✅ Revisión', grupo: 'LV y RyT', pagina: 'revision.html' },
    { clave: 'despacho', nombre: '🚦 Despacho', grupo: 'LV y RyT', pagina: 'despacho.html' },
    { clave: 'tramos', nombre: '🚶 Tramos a revisar', grupo: 'Aseo', pagina: 'tramos.html' },
    { clave: 'criticos', nombre: '🗑 Puntos críticos', grupo: 'Aseo', pagina: 'criticos.html' },
    { clave: 'buscar', nombre: '🔎 Buscar en todo', grupo: 'Menú Más', pagina: 'buscar.html' },
    { clave: 'base', nombre: '📚 Base de información', grupo: 'Menú Más', pagina: 'base.html' },
    { clave: 'pdf', nombre: '📎 Unir y comprimir PDF', grupo: 'Crear archivos', pagina: 'pdf.html' },
    { clave: 'hallazgos', nombre: '📋 Posibles hallazgos', grupo: 'Menú Más', herramienta: true, dentro: 'subsanaciones' },
    { clave: 'buenas', nombre: '✅ Buena operación', grupo: 'Menú Más', herramienta: true, dentro: 'subsanaciones' },
    { clave: 'prog', nombre: '📅 Programación del día', grupo: 'Menú Más', herramienta: true, dentro: 'subsanaciones' },
    { clave: 'ubicar', nombre: '📍 Ubicar direcciones', grupo: 'Menú Más', herramienta: true, dentro: 'subsanaciones' },
    { clave: 'tabla', nombre: '📥 Informes desde una tabla', grupo: 'Menú Más', herramienta: true, dentro: 'subsanaciones' },
    { clave: 'fotos', nombre: '🖼️ Fotos a PDF', grupo: 'Crear archivos', herramienta: true, enPagina: 'subsanaciones' },
    { clave: 'zip', nombre: '🗜️ ZIP a PDF', grupo: 'Crear archivos', herramienta: true, enPagina: 'subsanaciones' },
    { clave: 'fotolote', nombre: '📍 Fotos con su lote', grupo: 'Menú Más', herramienta: true, dentro: 'subsanaciones' },
    { clave: 'nota', nombre: '🖊️ Texto a imagen', grupo: 'Crear archivos', herramienta: true, enPagina: 'subsanaciones' },
    { clave: 'ocr', nombre: '🔤 Imágenes a texto', grupo: 'Crear archivos', herramienta: true, enPagina: 'subsanaciones' },
    { clave: 'whatsapp', nombre: '💬 WhatsApp (programar envíos y bot)', grupo: 'Servicios', servicio: true },
    { clave: 'drive', nombre: '☁️ Google Drive (subir PDF y enlaces)', grupo: 'Servicios', servicio: true }
];
export var GRUPOS = ['Zonas verdes', 'General', 'LV y RyT', 'Aseo', 'Crear archivos', 'Menú Más', 'Servicios'];

var porClave = {};
SECCIONES.forEach(function (s) { porClave[s.clave] = s; });
export function seccion(clave) { return porClave[clave] || null; }

// ¿La cuenta entra a Microrrutas? (0025: Microrrutas y Rutina comparten las cuentas). Sin el dato (permisos de antes de
// 0025, o sin conexión la primera vez) se toma que sí: la base igual no le entrega nada a quien no tiene acceso
export function entra(permisos) { return !permisos || permisos.microrutas !== false; }

export function enInstalacion(apagadas, clave) {
    var s = porClave[clave];
    if (!s) return true;
    if ((apagadas || []).indexOf(clave) !== -1) return false;
    return s.dentro ? enInstalacion(apagadas, s.dentro) : true;
}
// Estilo que esconde en toda la página los enlaces a lo apagado en la instalación, también los que se arman después (fichas
// del mapa, botones de una lista): «pqr.html», «subsanaciones.html?herramienta=hallazgos», «contrato.html?doc=GUIA-CAMPO»…
export function cssApagadas(apagadas) {
    var sel = [], fuera = SECCIONES.filter(function (s) { return !enInstalacion(apagadas, s.clave); });
    var q = function (t) { return '"' + String(t).replace(/["\\]/g, '\\$&') + '"'; };
    fuera.forEach(function (s) {
        // Botones y cajas que llevan a esa sección sin ser enlaces: se marcan con data-seccion="mapa"
        sel.push('[data-seccion=' + q(s.clave) + ']');
        if (s.servicio) return;
        if (s.herramienta) return sel.push('a[href*=' + q('herramienta=' + s.clave) + ']');
        if (s.hash) return sel.push('a[href*=' + q(s.pagina + s.hash) + ']');
        if (s.doc) return sel.push('a[href^=' + q(s.pagina + '?doc=' + s.doc) + ']');
        // La misma página con ?doc= de otra sección (Contrato y Guía de campo): no se esconde la otra
        var conDoc = SECCIONES.filter(function (o) { return o.pagina === s.pagina && o.doc && enInstalacion(apagadas, o.clave); });
        [s.pagina].concat(s.otras || []).forEach(function (pg) {
            if (!conDoc.length || pg !== s.pagina) return sel.push('a[href^=' + q(pg) + ']');
            sel.push('a[href=' + q(pg) + ']', 'a[href^=' + q(pg + '#') + ']',
                'a[href^=' + q(pg + '?') + ']' + conDoc.map(function (o) { return ':not([href*=' + q('doc=' + o.doc) + '])'; }).join(''));
        });
    });
    return sel.length ? sel.join(',\n') + ' { display: none !important; }' : '';
}
// ¿Está apagada para esta persona solo por la instalación? (para decir «No disponible en esta instalación»)
export function apagadaEnInstalacion(permisos, clave) { return !enInstalacion((permisos || {}).instalacion, clave); }

export function puede(permisos, clave) {
    var s = porClave[clave], p = permisos || {};
    if (!entra(p)) return false;
    if (!s) return true;                      // lo que no está en la lista no se controla aquí
    if (!enInstalacion(p.instalacion, clave)) return false;
    if (p.admin) return true;
    if (s.contrato && !p.contrato) return false;
    if ((p.ocultas || []).indexOf(clave) !== -1) return false;
    return s.dentro ? puede(p, s.dentro) : true;
}

function partes(href) {
    var u;
    try { u = new URL(href, 'https://x/'); } catch (e) { return null; }
    var archivo = decodeURIComponent(u.pathname.split('/').pop() || '') || 'index.html';
    return { archivo: archivo.toLowerCase(), doc: u.searchParams.get('doc') || '', herramienta: u.searchParams.get('herramienta') || '', hash: u.hash };
}
function buscar(x, conHash) {
    if (!x) return '';
    for (var i = 0; i < SECCIONES.length; i++) {
        var s = SECCIONES[i];
        if (s.herramienta || s.pagina !== x.archivo && (s.otras || []).indexOf(x.archivo) === -1) continue;
        if (s.doc && s.doc !== x.doc) continue;   // la Guía va antes que el Contrato: contrato.html?doc=otro es Contrato
        // Primero se buscan las de #algo (Auditar ZIP), después la página sola
        if (conHash ? s.hash !== x.hash || !s.hash : !!s.hash) continue;
        return s.clave;
    }
    return '';
}
export function claveDeEnlace(href) {
    var x = partes(href);
    if (!x) return '';
    if (x.herramienta && porClave[x.herramienta] && porClave[x.herramienta].herramienta) return x.herramienta;
    return buscar(x, true) || buscar(x, false);
}
export function clavePagina(href) { return buscar(partes(href), false); }

export function primeraPermitida(permisos) {
    for (var i = 0; i < SECCIONES.length; i++) {
        var s = SECCIONES[i];
        if (s.pagina && !s.hash && !s.otras && !s.noInicio && puede(permisos, s.clave)) return s;
    }
    return null;
}
