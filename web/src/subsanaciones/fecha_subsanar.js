// ✓ Subsanar desde la lista: antes de guardar se pregunta qué día se ejecutó la subsanación (queda en FECHA SUBSANACIÓN;
// la fecha de ejecución del lote no se toca). La ventana es #dlg-fecha-sub de subsanaciones.html y abre siempre vacía.
import { $ } from './ui.js';
import { hoy, aTexto } from './util.js';
import { fechaISO, sumarDias } from './fechas.js';

// escrita y hoyIso: aaaa-mm-dd; visita: como venga ('' si no aplica) -> { fecha: 'dd/mm/aaaa' } o { error }
export function revisarFecha(escrita, hoyIso, visita) {
    var f = fechaISO(escrita), v = fechaISO(visita);
    if (!f) return { error: 'Elija la fecha en que se ejecutó.' };
    if (f > hoyIso) return { error: 'La fecha no puede ser futura.' };
    if (v && f < v) return { error: 'No puede ser antes de la visita (' + aTexto(v) + ').' };
    return { fecha: aTexto(f) };
}

// d: { titulo, texto, boton, visita } -> promesa con la fecha 'dd/mm/aaaa', o '' si canceló (botón, Esc o atrás)
export function pedirFecha(d) {
    var dlg = $('dlg-fecha-sub'), campo = $('fs-fecha'), error = $('fs-error');
    $('fs-titulo').textContent = d.titulo;
    $('fs-texto').textContent = d.texto || '';
    $('fs-ok').textContent = d.boton;
    campo.value = ''; error.textContent = '';
    campo.max = hoy(); campo.min = fechaISO(d.visita);
    return new Promise(function (listo) {
        var fin = function (fecha) { dlg.onclose = null; if (dlg.open) dlg.close(); campo.value = ''; error.textContent = ''; listo(fecha); };
        var poner = function (n) { return function () { campo.value = sumarDias(hoy(), n); error.textContent = revisarFecha(campo.value, hoy(), d.visita).error || ''; }; };
        $('fs-hoy').onclick = poner(0);
        $('fs-ayer').onclick = poner(-1);
        campo.oninput = function () { error.textContent = ''; };
        $('fs-no').onclick = function () { fin(''); };
        $('fs-form').onsubmit = function (ev) {
            ev.preventDefault();
            var r = revisarFecha(campo.value, hoy(), d.visita);
            if (r.error) { error.textContent = r.error; return campo.focus(); }
            fin(r.fecha);
        };
        // El aviso de cierre llega un momento después: si ya se abrió otra vez, no es de esta
        dlg.onclose = function () { if (!dlg.open) fin(''); };
        dlg.showModal();
        campo.focus();
    });
}
