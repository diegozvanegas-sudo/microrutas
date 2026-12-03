// HTML de la ventana de acciones rápidas del mapa (src/mapa/rapido.js). Sin nada de la página: se prueba y se captura aparte.
// Clases con prefijo mr- (estilos en src/mapa/rapido.css).

export function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
function dma(f) { var m = String(f || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? m[3] + '/' + m[2] + '/' + m[1] : ''; }
function campo(et, html, ayuda) {
    return '<label class="mr-campo"><span class="mr-et">' + et + '</span>' + html + (ayuda ? '<span class="mr-ayuda">' + ayuda + '</span>' : '') + '</label>';
}
function inpInterventor(v) {
    return campo('Interventor', '<input type="text" data-mr="interventor" value="' + esc(v) + '" autocomplete="off" maxlength="40" placeholder="Iniciales">');
}
function inpFecha(clave, v, hoy, attrs) {
    return '<input type="date" data-mr="' + clave + '" value="' + esc(v) + '" max="' + esc(hoy) + '"' + (attrs || '') + '>';
}

// ✅ Sin novedad cuando falta un dato. d: { nombre, interventor, ejec, ejecVieja (fecha del reporte que no se pudo poner), hoy, falta }
export function htmlFaltaDato(d) {
    var pideI = d.falta.indexOf('el interventor') !== -1, pideF = d.falta.indexOf('la fecha de ejecución') !== -1;
    return '<p class="mr-txt">La visita de <b>' + esc(d.nombre) + '</b> queda con todos los ítems en SI y sin observaciones. Solo ' + (d.falta.length > 1 ? 'faltan ' : 'falta ') + esc(d.falta.join(' y ')) + '.</p>' +
        (pideI ? inpInterventor(d.interventor) : '') +
        (pideF ? campo('Fecha de ejecución del lote', inpFecha('ejec', d.ejec || '', d.hoy),
            d.ejecVieja ? 'El último reporte de ejecución es del ' + esc(dma(d.ejecVieja)) + ' (más de 45 días o de otra quincena): confírmela.' : 'No hay reporte de ejecución reciente de este lote: escriba cuándo se ejecutó.') : '');
}

// ☑ Varios lotes sin novedad. filas: de clasificarVarios; c: cuentaVarios; o: { interventor, hoy, solo (ver solo los que hay que revisar) }
var NOTA = { listo: 'listo', sinfecha: 'falta la fecha', hoy: 'ya tiene visita hoy', pendiente: 'tiene novedades por subsanar', guardado: 'guardado', error: 'no se guardó' };
export function htmlVarios(filas, c, o) {
    return inpInterventor(o.interventor) +
        '<div class="mr-cuenta" data-mr="cuenta">' + htmlCuenta(c) + '</div>' +
        (c.sinFecha ? '<div class="mr-linea">' + campo('Fecha de ejecución para los que no tienen', inpFecha('fecha-todos', '', o.hoy)) +
            '<button type="button" class="secundario" data-mr="poner-fecha">Poner a los ' + c.sinFecha + '</button></div>' : '') +
        (c.total > 6 ? '<label class="mr-casilla"><input type="checkbox" data-mr="solo"' + (o.solo ? ' checked' : '') + '> Ver solo los que hay que revisar</label>' : '') +
        '<div class="mr-lista" data-mr="lista">' + htmlFilasVarios(filas, o) + '</div>';
}
export function htmlCuenta(c) {
    return '<b>' + c.total + (c.total === 1 ? ' lote' : ' lotes') + '</b> · ' + c.marcados + (c.marcados === 1 ? ' elegido' : ' elegidos') +
        (c.listos ? ' · <span class="mr-ok">' + c.listos + (c.listos === 1 ? ' listo' : ' listos') + '</span>' : '') +
        (c.sinFecha ? ' · <span class="mr-falta">' + c.sinFecha + ' sin fecha</span>' : '') +
        (c.hoy ? ' · ' + c.hoy + (c.hoy === 1 ? ' ya revisado hoy' : ' ya revisados hoy') : '') + (c.pendientes ? ' · ' + c.pendientes + ' con pendientes' : '');
}
export function htmlFilasVarios(filas, o) {
    var vis = filas.map(function (f, i) { return [f, i]; }).filter(function (x) { return !o.solo || x[0].estado !== 'listo'; });
    if (!vis.length) return '<p class="mr-vacio">Todos están listos.</p>';
    return vis.map(function (x) {
        var f = x[0], i = x[1], bloq = f.estado === 'pendiente' || f.estado === 'guardado';
        return '<div class="mr-fila e-' + f.estado + '">' +
            '<label class="mr-fila-nom"><input type="checkbox" data-mr-i="' + i + '"' + (f.marcado ? ' checked' : '') + (bloq ? ' disabled' : '') + '> <b>' + esc(f.nombre) + '</b></label>' +
            (bloq ? '<span></span>' : inpFecha('fecha', f.fecha, o.hoy, ' data-mr-f="' + i + '" aria-label="Fecha de ejecución de ' + esc(f.nombre) + '"')) +
            '<span class="mr-etq">' + esc(f.estado === 'guardado' ? '✓ ' + f.guardadoId : f.estado === 'error' ? '⚠ ' + (f.error || NOTA.error) : f.estado === 'hoy' ? NOTA.hoy + ' (' + f.hoyId + ')' : NOTA[f.estado]) + '</span>' +
            '</div>';
    }).join('');
}

// ➕ Pre-ruta. lotes: [{ nombre, cuad, fecha }]; o: { hoy, enlace (Subsanaciones con los mismos lotes) }
export function htmlPreruta(lotes, o) {
    return '<div class="mr-lista">' + lotes.map(function (l, i) {
        return '<div class="mr-fila mr-fila-pr"><b class="mr-fila-nom">' + esc(l.nombre) + '</b>' +
            '<label class="mr-mini">C <input type="text" inputmode="numeric" maxlength="2" data-mr-c="' + i + '" value="' + esc(l.cuad) + '" aria-label="Cuadrilla de ' + esc(l.nombre) + '"></label>' +
            inpFecha('fecha', l.fecha, o.hoy, ' data-mr-f="' + i + '" aria-label="Fecha de ejecución de ' + esc(l.nombre) + '"') + '</div>';
    }).join('') + '</div>' +
        '<p class="mr-ayuda">Se suma a la pre-ruta de cada cuadrilla; si el lote ya estaba, queda la fecha de ejecución más reciente. ' +
        'Para pegar el mensaje de WhatsApp de la cuadrilla: <a href="' + esc(o.enlace) + '">abrir en Subsanaciones</a>.</p>';
}

// ✓ Subsanar. d: { nombre, pasan, quedan, hoy, obs, evidencia, driveTxt, driveBoton, driveOff }
export function htmlSubsanar(d) {
    return '<p class="mr-txt">Pasan a SI: <b>' + esc(d.pasan.join(', ') || 'ningún ítem') + '</b>.</p>' +
        (d.quedan.length ? '<p class="mr-arbol">🌳 <b>' + esc(d.quedan.join(', ')) + '</b> sigue en NO: no se puede subsanar y va para descuento.</p>' : '') +
        campo('Fecha de subsanación', inpFecha('fecha', d.hoy, d.hoy)) +
        campo('Observación de la subsanación', '<textarea data-mr="obs" rows="2" maxlength="500" placeholder="Qué se corrigió (opcional)">' + esc(d.obs || '') + '</textarea>') +
        '<div class="mr-evid"><span class="mr-et">📌 Evidencia <span class="mr-ayuda">(la interventoría la pide al subsanar)</span></span>' +
            '<div class="mr-linea"><button type="button" class="secundario" data-mr="fotos"' + (d.driveOff ? ' disabled' : '') + '>' + esc(d.driveBoton) + '</button>' +
            '<input type="file" accept="image/*" multiple hidden data-mr="archivos"></div>' +
            '<span class="mr-ayuda" data-mr="drive-txt">' + esc(d.driveTxt || '') + '</span>' +
            campo('Enlace de la evidencia', '<input type="url" data-mr="evidencia" value="' + esc(d.evidencia || '') + '" placeholder="Se llena solo al subir las fotos, o péguelo">') +
        '</div>';
}

// Mensaje para el grupo (LV/RyT y tramos) después de guardar. d: { aviso, texto }
export function htmlMensaje(d) {
    return (d.aviso ? '<p class="mr-txt">' + d.aviso + '</p>' : '') +
        campo('Mensaje para el grupo', '<textarea data-mr="mensaje" rows="9">' + esc(d.texto) + '</textarea>', 'Puede cambiarlo antes de copiarlo.');
}

// Aviso de que falta la sesión (lo que se guarda desde el mapa va a la base)
export function htmlSinSesion(enlace) {
    return '<p class="mr-txt">Para guardar desde el mapa hay que tener la sesión iniciada en este equipo. ' +
        '<a href="' + esc(enlace) + '">Inicie sesión</a> y vuelva al mapa.</p>';
}
