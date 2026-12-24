// HTML de 📝 Revisión de descripciones (src/mapa/revdesc_ui.js): bloque de la ficha del lote, formulario y lista. Sin nada de
// la página: se prueba y se captura aparte. Clases con prefijo rd- (estilos en src/mapa/rapido.css).
import { OPC, MAX_OBS, MAX_PROP, alertaDe, resumenDe, esPropuesta, difArea } from './revdesc.js';
import { esc } from './rapido_html.js';

var TOPE_LISTA = 200;
function dma(f) { var m = String(f || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? m[3] + '/' + m[2] + '/' + m[1] : ''; }
function num(v) { return v == null || v === '' ? '' : Number(v).toLocaleString('es-CO'); }
function firma(rev) { return rev && rev.quien ? 'Revisó ' + rev.quien + (rev.actualizado ? ' el ' + dma(rev.actualizado) : '') : ''; }

// Ficha del lote: estado de la revisión y el botón. of: fila ligera { mr, alerta, motivo, npol }; rev: su revisión o null
export function htmlFicha(of, rev) {
    var r = resumenDe(of, rev);
    return '<div class="rd-ficha"><div class="rd-linea ' + r.clase + '"><b>' + esc(r.texto) + '</b></div>' +
        (rev && rev.estado ? (rev.propuesta ? '<div class="rd-txt"><span class="rd-et">Propuesta:</span> ' + esc(rev.propuesta) + '</div>' : '') +
            (firma(rev) ? '<div class="rd-firma">' + esc(firma(rev)) + '</div>' : '')
            : '<div class="rd-txt">' + esc(of.motivo || '') + '</div>') +
        '<div class="rd-acc"><button type="button" class="boton secundario" data-rd-revisar="' + esc(of.mr) + '">📝 ' + (rev && rev.estado ? 'Ver o cambiar la revisión' : 'Revisar la descripción') + '</button></div></div>';
}
export function resumenFicha(of, rev) { return resumenDe(of, rev).texto; }

// data-mr con «rd-»: «estado» a secas es la línea de mensajes de la ventana (rapido.js) y escribir ahí borraba estas opciones
function grupo(campo, titulo, v, ayuda) {
    return '<fieldset class="rd-preg" data-mr="rd-' + campo + '"><legend>' + titulo + '</legend><div class="rd-opc">' +
        OPC[campo].map(function (o) {
            return '<label><input type="radio" name="rd-' + campo + '" value="' + esc(o[0]) + '"' + (v === o[0] ? ' checked data-puesta="1"' : '') + '><span>' + esc(o[1]) + '</span></label>';
        }).join('') + '</div>' + (ayuda ? '<span class="mr-ayuda">' + ayuda + '</span>' : '') + '</fieldset>';
}

function textos(of, rev) {
    return '<div class="mr-campo"><label class="mr-et" for="rd-propuesta">Descripción propuesta (escriba aquí)</label>' +
        '<textarea id="rd-propuesta" data-mr="propuesta" rows="4" maxlength="' + MAX_PROP + '" placeholder="Qué es + entre qué calles y carreras + qué incluye y qué no">' + esc(rev.propuesta || '') + '</textarea>' +
        '<div class="rd-acc">' + (of.descripcion ? '<button type="button" class="boton secundario" data-rd-txt="copiar">📋 Copiar la oficial y corregirla</button>' : '') +
        '<button type="button" class="boton secundario" data-rd-txt="borrar">🧽 Borrar el texto</button>' + DESHACER + '</div>' +
        '<span class="mr-ayuda">Obligatoria si no coincide. Es una propuesta: no cambia la descripción oficial hasta que EMVARIAS la avale.</span></div>';
}
var DESHACER = '<button type="button" class="boton secundario" data-rd-deshacer hidden>↶ Deshacer</button>';
// Dibujar: en el Mapa rápido, los lotes de la cuadrilla redibujada se dibujan en Manto Verde (enManto)
function dibujo(of, enManto) {
    return '<div class="mr-campo"' + (enManto ? ' data-seccion="manto"' : '') + '><span class="mr-et">Dibujo del lote</span>' + (enManto
        ? '<div class="rd-acc"><a class="boton secundario" data-rd-manto href="manto_verde.html?mr=' + encodeURIComponent(of.mr) + '&revisar=' + encodeURIComponent(of.mr) + '">✏️ Dibujar o borrar en 🌱 Manto Verde</a></div>' +
            '<span class="mr-ayuda">La cuadrilla ' + esc(of.cuadrilla) + ' ya está redibujada allá. Se abre esta misma revisión, con lo que lleva escrito.</span>'
        : '<div data-mr="dibujo"></div>') + '</div>';
}

// Formulario. of: fila completa de lotes_desc_oficial; rev: lo que se va a mostrar (inicial() de revdesc.js); o.rev: lo guardado; o.enManto: se dibuja en Manto Verde
export function htmlForm(of, rev, o) {
    var a = alertaDe(of.alerta), dif = difArea(of);
    return '<div class="rd-comp">' +
            '<div class="rd-alerta rd-al' + a.n + '"><b>' + a.ico + ' Alerta sugerida: ' + esc(a.texto) + '</b><span>' + esc(of.motivo || '') + '</span></div>' +
            '<div class="rd-bloque"><span class="rd-et">Descripción oficial (BD de programaciones)</span><p class="rd-oficial">' + esc(of.descripcion || '(sin descripción en la BD)') + '</p></div>' +
            '<dl class="rd-datos">' +
                (of.direccion ? '<dt>Dirección</dt><dd>' + esc(of.direccion) + '</dd>' : '') +
                '<dt>Área</dt><dd>' + (of.area != null ? num(of.area) + ' m² en el contrato' : 'sin área en la BD') +
                    (of.npol ? ' · ' + num(of.area_dib) + ' m² dibujados' + (dif ? ' (' + dif + ')' : '') : '') + '</dd>' +
                '<dt>Mapa</dt><dd>' + (of.npol ? of.npol + (of.npol === 1 ? ' polígono oficial' : ' polígonos oficiales') : 'sin dibujo oficial') + '</dd>' +
                (of.prog || of.frecuencia ? '<dt>Programación</dt><dd>' + esc([of.frecuencia ? 'frecuencia ' + of.frecuencia : '', of.prog].filter(Boolean).join(' · ')) + '</dd>' : '') +
                (of.obs ? '<dt>Observación BD</dt><dd>' + esc(of.obs) + '</dd>' : '') +
            '</dl>' +
            (of.texto_mapa ? '<details class="rd-mapa"><summary>Texto del mapa (por polígono)</summary><p>' + esc(of.texto_mapa) + '</p></details>' : '') +
        '</div>' +
        textos(of, rev) + dibujo(of, o.enManto) +
        (esPropuesta(o.rev) ? '<p class="rd-aviso">💡 Hay una <b>propuesta por confirmar</b> en Observaciones' + (o.rev.propuesta ? ' y en la descripción propuesta' : '') +
            '. Revísela y elija el ESTADO: al guardar queda confirmada.</p>' : '') +
        '<span class="mr-ayuda">Toque otra vez una respuesta para desmarcarla.</span>' +
        grupo('dir_ok', '¿Dirección y calles coinciden?', rev.dir_ok) +
        grupo('area_ok', '¿Área coincide?', rev.area_ok, 'Más de ±20 % merece mirarse; puede estar bien si solo se dibujó el césped.') +
        grupo('mapa', '¿Mapa completo?', rev.mapa, 'El dibujo: ¿cubre todo lo que dice la descripción, ni más ni menos?') +
        grupo('claridad', '¿El texto es claro?', rev.claridad, 'Vaga = no dice qué se corta ni sus límites («Zona verde, lote», «alrededores»).') +
        grupo('estado', 'ESTADO de la descripción *', rev.estado, 'Califica solo el texto; el dibujo va en «¿Mapa completo?».') +
        '<label class="mr-campo"><span class="mr-et">Observaciones</span><textarea data-mr="obs" rows="3" maxlength="' + MAX_OBS + '" placeholder="Qué no cuadra, qué hay que dibujar, qué mirar en campo, cambios de uso…">' + esc(rev.obs || '') + '</textarea></label>' +
        '<div class="rd-acc"><button type="button" class="boton secundario" data-rd-limpiar>🧹 Limpiar respuestas y textos</button>' + DESHACER + '</div>' +
        (firma(o.rev) && !esPropuesta(o.rev) ? '<p class="rd-firma">' + esc(firma(o.rev)) + '</p>' : '');
}

// Lista. items: filtrar(); c: cuentas(); o: { cuads, cuad, ver, texto, revs }
var VER = [['pendientes', 'Sin revisar'], ['rojo', 'Sin revisar 🔴'], ['todas', 'Todas'], ['no_coincide', '🔴 No coinciden'], ['campo', '🟡 Ir a campo'], ['sinmapa', 'Sin mapa oficial']];
export function htmlListaFiltros(o) {
    return '<div class="rd-filtros">' +
        '<label class="mr-campo"><span class="mr-et">Cuadrilla</span><select data-mr="cuad"><option value="">Todas</option>' +
            o.cuads.map(function (c) { return '<option value="' + esc(c) + '"' + (String(o.cuad) === c ? ' selected' : '') + '>Cuadrilla ' + esc(c) + '</option>'; }).join('') + '</select></label>' +
        '<label class="mr-campo"><span class="mr-et">Ver</span><select data-mr="ver">' +
            VER.map(function (v) { return '<option value="' + v[0] + '"' + (o.ver === v[0] ? ' selected' : '') + '>' + esc(v[1]) + '</option>'; }).join('') + '</select></label>' +
        '<label class="mr-campo rd-buscar"><span class="mr-et">Buscar</span><input type="text" data-mr="texto" value="' + esc(o.texto || '') + '" placeholder="Microrruta o lote" autocomplete="off" maxlength="40"></label>' +
    '</div><div data-mr="lista-cont"></div>';
}
export function htmlLista(items, c, o) {
    var pct = c.total ? Math.round(c.revisadas / c.total * 100) : 0;
    return '<div class="mr-cuenta rd-cuenta"><b>' + c.revisadas + ' de ' + c.total + ' revisadas (' + pct + ' %)</b>' +
            '<span>🟢 ' + c.coincide + ' coinciden · 🔴 ' + c.no_coincide + ' no · 🟡 ' + c.campo + ' a campo</span>' +
            '<span class="rd-sub">Sin revisar: ' + c.sin + (c.propuestas ? ' (' + c.propuestas + ' con propuesta por confirmar)' : '') + ' · alertas 🔴 ' + c.al[2] + ' · 🟡 ' + c.al[1] + ' · 🟢 ' + c.al[0] +
            (c.sinMapa ? ' · ' + c.sinMapa + ' sin mapa oficial' : '') + '</span></div>' +
        '<div class="mr-lista rd-lista">' + (items.length ? items.slice(0, TOPE_LISTA).map(function (of) {
            var rev = o.revs[of.mr] || null, r = resumenDe(of, rev);
            return '<div class="rd-fila ' + r.clase + '"><div class="rd-linea"><b>' + esc(of.lote && of.lote !== 'NA' ? 'Lote ' + of.lote : of.mr) + '</b>' +
                    '<span class="rd-mr">' + esc((of.lote && of.lote !== 'NA' ? of.mr + ' · ' : '') + 'C' + of.cuadrilla) + '</span></div>' +
                '<div class="rd-res">' + esc(r.texto) + '</div>' +
                (rev && rev.estado ? '' : '<div class="rd-txt">' + esc(of.motivo || '') + '</div>') +
                '<div class="rd-acc">' + (of.npol ? '<button type="button" class="boton secundario" data-rd-ir="' + esc(of.mr) + '">🗺️ Ver en el mapa</button>' : '<span class="rd-sinmapa">Sin mapa oficial</span>') +
                    '<button type="button" class="boton primario" data-rd-revisar="' + esc(of.mr) + '">📝 Revisar</button></div></div>';
        }).join('') + (items.length > TOPE_LISTA ? '<p class="mr-vacio">Se muestran ' + TOPE_LISTA + ' de ' + items.length + ': elija una cuadrilla o busque la microrruta.</p>' : '')
        : '<p class="mr-vacio">' + (o.ver === 'pendientes' || o.ver === 'rojo' ? 'No queda nada por revisar con este filtro. 🎉' : 'Nada con este filtro.') + '</p>') + '</div>';
}
