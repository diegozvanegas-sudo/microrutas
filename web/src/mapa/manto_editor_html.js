// 🌱 Manto Verde: el HTML de las ventanas del editor (manto_editor_ui.js). Solo texto: ni mapa ni base
import { ESTADOS, MAX, areaG, areaDoc, textoEstado, esGeneral } from './manto_lote.js';

export function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
export function num(n) { return Math.round(n || 0).toLocaleString('es-CO'); }
export var COLORES = ['#0ea5e9', '#f97316', '#a855f7', '#eab308', '#ec4899', '#14b8a6', '#6366f1', '#84cc16', '#ef4444', '#8b5cf6'];
export function color(i) { return COLORES[i % COLORES.length]; }
export function dif(a, d) { if (!d) return ''; var p = Math.round((a - d) / d * 100); return p === 0 ? 'igual al contrato' : Math.abs(p) + ' % ' + (p > 0 ? 'más' : 'menos') + ' que el contrato'; }
function campo(et, html, ayuda) { return '<label class="mr-campo"><span class="mr-et">' + et + '</span>' + html + (ayuda ? '<span class="mr-ayuda">' + ayuda + '</span>' : '') + '</label>'; }

export function seccionHtml(doc, s, i) {
    var n = doc.secciones.length;
    return '<li class="mve-sec" data-id="' + esc(s.id) + '"><div class="mve-sec-cab"><i style="background:' + color(i) + '"></i><b>Sección ' + (i + 1) + '</b><span>' + (s.g.length ? num(areaG(s.g)) + ' m²' + (s.g.length > 1 ? ' · ' + s.g.length + ' partes' : '') : 'sin dibujo') + '</span>' +
        '<span class="mve-sec-bot"><button type="button" data-ac="subir" title="Subir" aria-label="Subir la sección ' + (i + 1) + '"' + (i ? '' : ' disabled') + '>↑</button>' +
        '<button type="button" data-ac="bajar" title="Bajar" aria-label="Bajar la sección ' + (i + 1) + '"' + (i < n - 1 ? '' : ' disabled') + '>↓</button>' +
        (s.g.length ? '<button type="button" data-ac="mapa" title="Editar su dibujo" aria-label="Editar el dibujo de la sección ' + (i + 1) + '">🗺</button>' : '') +
        '<button type="button" data-ac="quitar" title="Quitar la sección" aria-label="Quitar la sección ' + (i + 1) + '">🗑</button></span></div>' +
        '<input type="text" data-k="nombre" maxlength="' + MAX.nombre + '" value="' + esc(s.nombre) + '" placeholder="Nombre (opcional), p. ej. Separador central" aria-label="Nombre de la sección ' + (i + 1) + '">' +
        '<textarea data-k="texto" rows="3" maxlength="' + MAX.texto + '" placeholder="Qué es, entre qué calles, qué incluye y qué no" aria-label="Texto de la sección ' + (i + 1) + '">' + esc(s.texto) + '</textarea>' +
        (s.texto && esGeneral(doc, s.texto) ? '<span class="mr-ayuda">Repite la descripción general: en el documento sale como «Zona principal».</span>' : '') + '</li>';
}
export function editor(doc, x) {
    var a = areaDoc(doc);
    return (x.recuperado ? '<div class="mve-aviso">Se recuperó lo que había quedado sin guardar en este equipo.</div>' : '') +
        '<div class="mr-cuenta">Dibujado: <b>' + num(a) + ' m²</b>' + (x.contrato ? ' · contrato: <b>' + num(x.contrato) + ' m²</b> (' + dif(a, x.contrato) + ')' : '') +
        (x.editado ? '<br>Último cambio: ' + esc(x.editado.quien || 'sin nombre') + ', ' + esc(x.fecha) : '<br>Todavía no se ha editado.') + '</div>' +
        campo('Descripción general', '<textarea data-doc="descripcion" rows="6" maxlength="' + MAX.descripcion + '">' + esc(doc.descripcion) + '</textarea>') +
        (x.propuesta ? '<button type="button" class="boton secundario mve-prop" data-ac="propuesta">📝 Usar la descripción propuesta en la revisión</button>' : '') +
        campo('Dirección', '<textarea data-doc="direccion" rows="3" maxlength="' + MAX.direccion + '">' + esc(doc.direccion) + '</textarea>') +
        '<div class="mr-linea">' + campo('Estado', '<select data-doc="estado">' + ESTADOS.map(function (e) { return '<option value="' + e[0] + '"' + (e[0] === doc.estado ? ' selected' : '') + '>' + e[1] + '</option>'; }).join('') + '</select>') + '</div>' +
        campo('Nota (qué falta o qué confirmar)', '<textarea data-doc="nota" rows="2" maxlength="' + MAX.nota + '">' + esc(doc.nota) + '</textarea>') +
        '<div class="mve-tit"><b>Secciones (' + doc.secciones.length + ')</b><button type="button" class="boton secundario" data-ac="nueva">➕ Sección</button></div>' +
        '<ol class="mve-secs">' + doc.secciones.map(function (s, i) { return seccionHtml(doc, s, i); }).join('') + '</ol>';
}
export function lista(filas, tope) {
    if (!filas.length) return '<p class="mr-vacio">No hay lotes con ese filtro.</p>';
    return filas.slice(0, tope).map(function (f) {
        return '<div class="mve-fila"><span><b>' + (f.l ? 'Lote ' + esc(f.l) + ' · ' : '') + esc(f.m) + '</b><small>C' + esc(f.c) + ' · ' + esc(textoEstado(f.e)) + (f.p ? '' : ' · sin polígono') + (f.quien !== undefined ? ' · ✏️ ' + esc(f.quien || 'editado') : '') + '</small></span>' +
            '<span class="mve-fila-bot">' + (f.p ? '<button type="button" class="boton secundario" data-ir="' + esc(f.m) + '">Ver</button>' : '') + '<button type="button" class="boton secundario" data-ed="' + esc(f.m) + '">Editar</button></span></div>';
    }).join('') + (filas.length > tope ? '<button type="button" class="boton secundario" data-mas>Ver más (' + (filas.length - tope) + ')</button>' : '');
}
// Cómo va el documento: cuántos van revisados y qué falta (tocar una fila abre esos lotes)
export function avance(l) {
    var n = function (e) { return l.filter(function (x) { return e === 'sinpol' ? !x.p : e === 'editados' ? x.quien !== undefined : x.e === e; }).length; }, hechos = l.length - n('revisar');
    return '<div class="mr-cuenta mve-avance-num"><b>' + num(hechos) + '</b> de ' + num(l.length) + ' lotes revisados</div><progress class="mve-avance" max="' + (l.length || 1) + '" value="' + hechos + '" aria-label="Lotes revisados"></progress>' +
        [['revisar', '⚪ Sin revisar'], ['confirmar', '🟡 Por confirmar en campo'], ['sin_dibujo', '🔴 Por definir'], ['sinpol', 'Sin polígono en el mapa'], ['clara', '🟢 Claras'], ['editados', '✏️ Editados por el equipo']].map(function (f) {
            return '<div class="mve-fila"><span>' + f[1] + '</span><span class="mve-fila-bot"><b>' + num(n(f[0])) + '</b><button type="button" class="boton secundario" data-e="' + f[0] + '" aria-label="Ver: ' + f[1] + '"' + (n(f[0]) ? '' : ' disabled') + '>Ver</button></span></div>';
        }).join('');
}
export function historial(filas, fecha) {
    if (!filas.length) return '<p class="mr-vacio">Este lote no tiene versiones anteriores.</p>';
    return filas.map(function (h) {
        return '<div class="mve-fila"><span><b>' + esc(fecha(h.fila.actualizado)) + ' · ' + esc(h.fila.quien || 'sin nombre') + '</b><small>' + (h.fila.secciones || []).length + ' secciones · ' + num(h.fila.area) + ' m² · ' + esc(String(h.fila.descripcion || '').slice(0, 140)) + '…</small></span>' +
            '<span class="mve-fila-bot"><button type="button" class="boton secundario" data-ver="' + h.id + '">Abrir</button></span></div>';
    }).join('');
}
