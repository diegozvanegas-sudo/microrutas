// Ventana «📋 Detalle de los reportes» del 📊 Cruce (#dlg-detalle en cruce.html). Solo lee lo que ya está cargado en la
// página (los reportes guardados); no cambia nada. Al cerrarla se borran el filtro y la búsqueda.
import { $, toast } from '../subsanaciones/ui.js';
import { esc } from '../subsanaciones/util.js';
import { enlaceMapa } from '../enlace_mapa.js';
import { diaCorto } from './cruce.js';
import { filtrarReportes, porDia, resumenReportes, textoDetalle, rotuloItem } from './detalle.js';

var MAX_MAPA = 60;   // la dirección del mapa no aguanta listas muy largas

function urlMapa(items) { return enlaceMapa('mapa_rapido.html?lote=' + items.slice(0, MAX_MAPA).map(function (it) { return encodeURIComponent(rotuloItem(it)); }).join(',')); }

// obtener(): los reportes que tiene la página en ese momento
export function iniciarDetalle(obtener) {
    var dlg = $('dlg-detalle'), lista = [];
    function filtro() { return { cuad: $('dt-cuad').value, origen: $('dt-origen').value, buscar: $('dt-buscar').value }; }
    function pintar() {
        var todos = obtener() || [];
        lista = filtrarReportes(todos, filtro());
        var r = resumenReportes(lista);
        $('dt-cuenta').innerHTML = [[r.reportes, r.reportes === 1 ? 'reporte' : 'reportes'], [r.items, 'microrrutas'], [r.dias, r.dias === 1 ? 'día' : 'días'], [r.cuadrillas, r.cuadrillas === 1 ? 'cuadrilla' : 'cuadrillas']]
            .map(function (x) { return '<div class="cz-dato"><b>' + x[0] + '</b><span>' + x[1] + '</span></div>'; }).join('');
        $('dt-copiar').disabled = !lista.length;
        $('dt-lista').innerHTML = !todos.length ? '<p class="sub cz-vacio">Todavía no hay reportes guardados.</p>'
            : !lista.length ? '<p class="sub cz-vacio">Ningún reporte con ese filtro.</p>'
            : porDia(lista).map(function (d) {
                return '<section class="cz-dt-dia"><h3>' + esc(diaCorto(d.fecha)) + '</h3>' + d.reportes.map(function (rep) {
                    var parcial = rep.items.length !== rep.total ? ' <span class="sub">(' + rep.items.length + ' de ' + rep.total + ' con la búsqueda)</span>' : '';
                    return '<article class="cz-dt-rep">' +
                        '<div class="cz-dt-cab"><b>Cuadrilla ' + esc(rep.cuad) + '</b><span class="sub">' + rep.total + (rep.total === 1 ? ' microrruta' : ' microrrutas') + '</span>' + parcial +
                            '<span class="cz-dt-origen ' + rep.origen + '">' + (rep.origen === 'preruta' ? '📍 Pre-ruta' : '💬 WhatsApp') + '</span>' +
                            (rep.pendiente ? '<span class="sub">solo en este equipo</span>' : '') + '</div>' +
                        '<div class="cz-chips">' + rep.items.map(function (it) {
                            var lote = rotuloItem(it);
                            return '<a class="cz-chip" href="mapa_rapido.html?' + (lote === it.mr ? 'mr=' : 'lote=') + encodeURIComponent(lote) + '" title="' + esc(it.mr) + '">' + esc(lote) + (lote !== it.mr ? ' <small>' + esc(it.mr) + '</small>' : '') + '</a>';
                        }).join('') + '</div>' +
                        '<div class="cz-acc"><a class="boton secundario pequeno" href="' + esc(urlMapa(rep.items)) + '">🗺️ Verlos en el mapa' + (rep.items.length > MAX_MAPA ? ' (' + MAX_MAPA + ')' : '') + '</a>' +
                            (rep.origen === 'whatsapp' && rep.texto ? '<details class="cz-dt-texto"><summary>Ver el mensaje pegado</summary><pre>' + esc(rep.texto) + '</pre></details>' : '') + '</div>' +
                        '</article>';
                }).join('') + '</section>';
            }).join('');
    }
    function limpiar() { $('dt-cuad').value = ''; $('dt-origen').value = ''; $('dt-buscar').value = ''; $('dt-lista').innerHTML = ''; $('dt-cuenta').innerHTML = ''; lista = []; }
    $('cz-detalle').onclick = function () {
        var cuads = {};
        (obtener() || []).forEach(function (r) { cuads[r.cuad] = 1; });
        $('dt-cuad').innerHTML = '<option value="">Todas</option>' + Object.keys(cuads).sort(function (a, b) { return (Number(a) || 999) - (Number(b) || 999); })
            .map(function (c) { return '<option value="' + esc(c) + '">Cuadrilla ' + esc(c) + '</option>'; }).join('');
        pintar();
        dlg.showModal();
    };
    $('dt-cuad').onchange = pintar;
    $('dt-origen').onchange = pintar;
    $('dt-buscar').oninput = pintar;
    $('dt-cerrar').onclick = function () { dlg.close(); };
    $('dt-copiar').onclick = function () {
        var t = textoDetalle(lista);
        if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(t).then(function () { toast('Detalle copiado (' + lista.length + (lista.length === 1 ? ' reporte' : ' reportes') + ')'); }, function () { toast('No se pudo copiar.'); });
        else toast('Este navegador no deja copiar: use el computador o Chrome.');
    };
    dlg.addEventListener('close', limpiar);
}
