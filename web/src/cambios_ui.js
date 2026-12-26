// Ventanas de 🕘 Historial (una visita o un descuento) y 🗑 Papelera (administrador). La lógica está en cambios.js.
import { detalleCambio, resumenBorrado, nombreTabla, diasQueQuedan, hayHistorial, leerCambios, leerPapelera, restaurar } from './cambios.js';
import { textoError } from './errores.js';

function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function momento(t) { return new Date(t).toLocaleString('es-CO', { dateStyle: 'short', timeStyle: 'short' }); }
// Se crea al abrir y se quita al cerrar: nunca queda nada de la anterior
function ventana(titulo, sub) {
    var d = document.createElement('dialog');
    d.className = 'cb-dlg con-x';
    d.setAttribute('aria-label', titulo);
    d.innerHTML = '<div class="cuerpo"><h2>' + esc(titulo) + '</h2><p class="sub">' + esc(sub) + '</p><div class="cb-lista" aria-live="polite"><p class="sub">Leyendo…</p></div>' +
        '<div class="pie"><button type="button" class="secundario" data-cb-cerrar>Cerrar</button></div></div>' +
        '<button type="button" class="cerrar-x" data-cb-cerrar aria-label="Cerrar">×</button>';
    d.addEventListener('close', function () { d.remove(); });
    d.addEventListener('click', function (ev) { if (ev.target === d || ev.target.closest('[data-cb-cerrar]')) d.close(); });
    document.body.appendChild(d);
    d.showModal();
    return d;
}
// Los botones con data-historial solo aparecen si la base guarda el historial
export function activarHistorial(supabase) {
    return hayHistorial(supabase).then(function (si) { document.documentElement.classList.toggle('con-historial', si); return si; });
}
export async function abrirHistorial(supabase, tabla, id, titulo) {
    var d = ventana('🕘 Historial · ' + titulo, 'Quién cambió qué y cuándo, del último año. Lo más reciente, arriba.'), caja = d.querySelector('.cb-lista');
    try {
        var filas = await leerCambios(supabase, tabla, id);
        caja.innerHTML = filas.map(function (c) {
            var l = detalleCambio(c);
            return '<article class="cb-item"><header><b>' + esc(c.quien || 'Sin nombre') + '</b><time>' + esc(momento(c.cuando)) + '</time></header>' + (l.length ? '<ul>' + l.map(function (x) {
                return '<li><b>' + esc(x.campo) + ':</b> ' + (x.antes ? '<s>' + esc(x.antes) + '</s> → ' : '') + esc(x.despues) + '</li>';
            }).join('') + '</ul>' : '<p class="sub">Ajuste sin cambios visibles.</p>') + '</article>';
        }).join('') || '<p class="sub">Sin cambios desde que se registró (o son de antes de activar el historial).</p>';
    } catch (e) { caja.innerHTML = '<p>No se pudo leer el historial: ' + esc(textoError(e)) + '.</p>'; }
}
export async function abrirPapelera(supabase, avisar) {
    var d = ventana('🗑 Papelera', 'Lo borrado en los últimos 30 días. Al recuperarlo vuelve a quedar a nombre de quien lo hizo. Las fotos de un descuento no vuelven.'), caja = d.querySelector('.cb-lista');
    async function pintar() {
        try {
            var filas = await leerPapelera(supabase), ahora = Date.now();
            caja.innerHTML = filas.map(function (c) {
                var q = diasQueQuedan(c.cuando, ahora);
                return '<article class="cb-item cb-fila"><div><header><b>' + esc(nombreTabla(c.tabla)) + '</b><time>' + esc(momento(c.cuando)) + '</time></header><p>' + esc(resumenBorrado(c)) + '</p><p class="sub">Lo borró ' +
                    esc(c.quien || 'alguien sin nombre') + ' · queda' + (q === 1 ? ' 1 día' : 'n ' + q + ' días') + '</p></div><button type="button" class="secundario" data-cb-volver="' + esc(c.id) + '">↶ Recuperar</button></article>';
            }).join('') || '<p class="sub">La papelera está vacía.</p>';
        } catch (e) { caja.innerHTML = '<p>No se pudo leer la papelera: ' + esc(textoError(e)) + '.</p>'; }
    }
    caja.addEventListener('click', async function (ev) {
        var b = ev.target.closest('[data-cb-volver]');
        if (!b) return;
        b.disabled = true; b.textContent = 'Recuperando…';
        try { await restaurar(supabase, Number(b.dataset.cbVolver)); avisar('✓ Recuperado. Se ve al actualizar su sección.'); await pintar(); }
        catch (e) { b.disabled = false; b.textContent = '↶ Recuperar'; avisar('No se recuperó: ' + textoError(e) + '.'); }
    });
    await pintar();
}
