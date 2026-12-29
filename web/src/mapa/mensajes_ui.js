// «Posibles hallazgos» y «Buena operación» encima del mapa, sin ir a Subsanaciones: los mismos mensajes (hallazgos.js y
// buenaoperacion.js) y el mismo «📍 Dónde estoy». La página lo pide al tocar el botón (import() en tocarHerramienta).
// Las ventanas abren vacías: al cerrarlas se borra lo escrito, lo marcado y la dirección.
import './mensajes.css';
import { supabase } from '../supabase.js';
import { HALLAZGOS, mensajeHallazgo } from '../subsanaciones/hallazgos.js';
import { mensaje as mensajeBuena, mensajeVarios } from '../subsanaciones/buenaoperacion.js';
import { direccionOSM, opcionesDonde } from '../subsanaciones/dondeestoy.js';
import { crearUbicador } from '../subsanaciones/lotegps.js';
import { esc } from './rapido_html.js';
import { apagada, lotesAqui, vistaHallazgos, vistaBuenas } from './mensajes_datos.js';

function avisar(t) { if (window.mapaToast) window.mapaToast(t); }
var PEGAR = 'Mensaje copiado. Péguelo en el grupo de WhatsApp.';

// ---------- 📍 Dónde estoy ----------
var ubicar = crearUbicador(), datos = null;
function script(src) {
    return new Promise(function (ok, mal) { var s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = mal; document.head.appendChild(s); });
}
// Direcciones y centros de los lotes: solo se bajan al ubicar. Si alguno falla, se reintenta la próxima vez
function datosLotes() {
    return datos || (datos = Promise.all(['direcciones', 'centros', 'puntos'].map(function (n) { return script('data/' + n + '_lotes.js'); }))
        .catch(function () { datos = null; })
        .then(function () { return { lotes: window.direccionesLotes, centros: window.centrosLotes, puntos: window.puntosLotes }; }));
}
function gpsAhora() {
    return new Promise(function (ok, mal) {
        if (!navigator.geolocation) return mal({ code: 0 });
        navigator.geolocation.getCurrentPosition(function (p) { ok({ lat: p.coords.latitude, lon: p.coords.longitude, prec: p.coords.accuracy || null }); },
            mal, { enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 });
    });
}
// Solo se mandan las coordenadas; sin señal o lenta (8 s): null
function osmDe(lat, lon) {
    var corte = new AbortController(), t = setTimeout(function () { corte.abort(); }, 8000);
    return fetch('https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=18&addressdetails=1&accept-language=es&lat=' + lat + '&lon=' + lon, { signal: corte.signal })
        .then(function (r) { return r.ok ? r.json() : null; }).then(direccionOSM).catch(function () { return null; })
        .then(function (x) { clearTimeout(t); return x; });
}

// ---------- Ventanas ----------
// Lo común de las dos: cerrar, copiar y la dirección. o: { clase, titulo, html, pintar(), limpiar() }
function crearVentana(o) {
    var dlg = document.createElement('dialog'), turno = 0, ops = [], prec = null;
    dlg.className = 'mc-dlg';
    dlg.setAttribute('aria-label', o.titulo);
    dlg.innerHTML = '<div class="cuerpo"><h2><span>' + o.titulo + '</span><button type="button" class="mc-x" data-mc-cerrar aria-label="Cerrar" title="Cerrar">×</button></h2>' + o.html + '</div>';
    document.body.appendChild(dlg);
    var el = function (k) { return dlg.querySelector('[data-mc="' + k + '"]'); };
    function pintarOpciones(estado) {
        var caja = el('opc'), actual = el('dir').value.trim();
        caja.hidden = !estado && !ops.length;
        caja.innerHTML = estado ? '<span class="mc-ayuda">' + esc(estado) + '</span>'
            : (prec > 50 ? '<span class="mc-ayuda">GPS con ±' + Math.round(prec) + ' m: revise que sea el sitio.</span>' : '') +
              '<div class="mc-ops">' + ops.map(function (x, i) {
                  return '<button type="button" data-mc-op="' + i + '" aria-pressed="' + (x.texto === actual) + '" title="' + esc(x.texto) + '">' + esc(x.etiqueta) + '</button>';
              }).join('') + '</div>';
    }
    // pos: la que ya tiene el mapa (al abrir). Lo que la persona alcance a escribir mientras se busca no se pisa
    function dondeEstoy(pos) {
        var mio = ++turno, btn = el('donde'), antes = el('dir').value;
        var vigente = function () { return mio === turno && dlg.open; };
        ops = []; prec = null;
        btn.disabled = true; btn.textContent = 'Ubicando…';
        pintarOpciones('Buscando dónde está…');
        (pos ? Promise.resolve(pos) : gpsAhora()).then(function (g) {
            return Promise.all([osmDe(g.lat, g.lon), datosLotes(), ubicar(g.lat, g.lon).catch(function () { return null; })]).then(function (r) {
                if (!vigente()) return;
                var l = lotesAqui(r[1], g.lat, g.lon, r[2]);
                ops = opcionesDonde({ lat: g.lat, lon: g.lon, osm: r[0], lote: l.lote, cercanos: l.cercanos });
                prec = g.prec;
                if (el('dir').value === antes) { el('dir').value = ops[0].texto; o.pintar(); }
                pintarOpciones();
                if (!pos) avisar(r[0] ? 'Dirección puesta. Debajo hay otras opciones.' : 'Sin dirección de OpenStreetMap (¿sin señal?): se puso ' + (l.lote ? 'el lote' : 'la coordenada') + '.');
            });
        }).catch(function (e) {
            if (vigente()) pintarOpciones(e && e.code === 1 ? 'Sin permiso de ubicación: actívelo en el navegador o escriba la dirección.'
                : 'No se pudo obtener su ubicación (sin GPS o tardó mucho). Inténtelo otra vez o escriba la dirección.');
        }).then(function () { if (mio === turno) botonListo(); });
    }
    function botonListo() { el('donde').disabled = false; el('donde').textContent = '📍 Dónde estoy'; }
    function copiar(texto, listo) {
        var aMano = function () {
            // Dentro de la ventana: con una ventana abierta, lo de afuera no se puede seleccionar
            var t = document.createElement('textarea'), ok = false;
            t.value = texto; t.style.position = 'fixed'; t.style.opacity = '0';
            dlg.appendChild(t); t.select();
            try { ok = document.execCommand('copy'); } catch (e) { /* se avisa abajo */ }
            t.remove();
            avisar(ok ? listo : 'No se pudo copiar: seleccione el texto y cópielo.');
        };
        if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(texto).then(function () { avisar(listo); }, aMano); else aMano();
    }
    el('donde').onclick = function () { dondeEstoy(); };
    el('dir').addEventListener('input', function () { o.pintar(); if (ops.length) pintarOpciones(); });
    dlg.addEventListener('click', function (ev) {
        if (ev.target === dlg || ev.target.closest('[data-mc-cerrar]')) return dlg.close();
        var b = ev.target.closest('[data-mc-op]');
        if (b) { el('dir').value = ops[+b.dataset.mcOp].texto; o.pintar(); pintarOpciones(); }
    });
    dlg.addEventListener('close', function () {
        if (dlg.open) return;   // el aviso de cierre llega tarde: si ya se abrió de nuevo, no se vacía
        turno++; ops = []; prec = null;
        botonListo(); pintarOpciones();
        el('dir').value = el('buscar').value = '';
        o.limpiar();
        el('lista').innerHTML = '';
    });
    return { dlg: dlg, el: el, copiar: copiar, abrir: function (pos) {
        if (dlg.open) return;
        o.pintar();
        dlg.showModal();
        el('lista').scrollTop = 0;
        // Con el dedo no se enfoca: el teclado taparía la lista
        if (window.matchMedia('(pointer: fine)').matches) el('buscar').focus();
        if (pos) dondeEstoy(pos);
    } };
}
var BOTON_DONDE = '<button type="button" class="secundario" data-mc="donde" title="Poner la dirección de donde está (GPS) y ver otras opciones">📍 Dónde estoy</button>';
var OPCIONES = '<div class="mc-opc" data-mc="opc" hidden></div>';

function crearHallazgos() {
    var arboles = false, v = crearVentana({
        titulo: '📋 Posibles hallazgos',
        html: '<input type="search" data-mc="buscar" aria-label="Buscar hallazgo" placeholder="Sopladora, piedras…" autocomplete="off">' +
            '<div class="mc-dir" data-mc="campo-dir" hidden><label class="mc-et" for="mc-dir-hall">Dirección del árbol</label>' +
            '<div class="mc-fila"><input id="mc-dir-hall" data-mc="dir" placeholder="Cra 50 # 30-20" autocomplete="off">' + BOTON_DONDE + '</div>' + OPCIONES + '</div>' +
            '<div class="mc-barra"><span class="mc-ayuda" data-mc="cuenta" role="status"></span><button type="button" class="secundario" data-mc="arboles" aria-pressed="false">🌳 Solo árboles</button></div>' +
            '<div class="mc-lista" data-mc="lista"></div>',
        pintar: pintar, limpiar: function () { arboles = false; }
    }), el = v.el;
    function pintar() {
        var x = vistaHallazgos(el('buscar').value, arboles, el('dir').value), y = el('lista').scrollTop;
        el('campo-dir').hidden = !x.conDir;
        el('cuenta').textContent = x.cuenta;
        el('arboles').setAttribute('aria-pressed', arboles);
        el('arboles').textContent = arboles ? '✕ Ver todos' : '🌳 Solo árboles';
        el('lista').innerHTML = x.lista;
        el('lista').scrollTop = y;
    }
    el('buscar').addEventListener('input', function () { pintar(); el('lista').scrollTop = 0; });
    el('arboles').onclick = function () { arboles = !arboles; pintar(); el('lista').scrollTop = 0; };
    el('lista').addEventListener('click', function (ev) {
        var c = ev.target.closest('[data-mc-copiar]'), dir = el('dir').value;
        if (c) v.copiar(mensajeHallazgo(+c.dataset.mcCopiar, dir), HALLAZGOS[c.dataset.mcCopiar].arbol && !dir.trim() ? 'Copiado sin dirección: complétela en WhatsApp.' : PEGAR);
    });
    return v;
}

function crearBuenas() {
    var marcados = [], v = crearVentana({
        titulo: '✅ Buena operación',
        html: '<div class="mc-campos"><label class="mc-et">Dónde <input data-mc="dir" placeholder="Las Palmas (842)" autocomplete="off"></label>' +
            '<label class="mc-et">Buscar <input type="search" data-mc="buscar" placeholder="mallas, EPP, barrido…" autocomplete="off"></label></div>' +
            '<div class="mc-dir">' + BOTON_DONDE + OPCIONES + '</div>' +
            '<div class="mc-barra"><span class="mc-ayuda" data-mc="cuenta" role="status"></span><label class="mc-solo"><input type="checkbox" data-mc="solo"> Ver solo los marcados</label></div>' +
            '<div class="mc-lista" data-mc="lista"></div><div class="mc-vista" data-mc="vista" hidden></div>' +
            '<div class="mc-pie"><button type="button" class="secundario" data-mc-cerrar>Cerrar</button>' +
            '<a class="boton secundario" data-mc="wa" target="_blank" rel="noopener" hidden>💬 WhatsApp</a><button type="button" class="wa" data-mc="copiar" disabled></button></div>',
        pintar: pintar, limpiar: function () { marcados = []; el('solo').checked = false; el('vista').textContent = ''; }
    }), el = v.el;
    function pintar() {
        var lugar = el('dir').value, x = vistaBuenas(el('buscar').value, lugar, marcados, el('solo').checked), y = el('lista').scrollTop;
        var todo = mensajeVarios(marcados, lugar), n = marcados.length;
        el('cuenta').textContent = x.cuenta;
        el('lista').innerHTML = x.lista;
        el('lista').scrollTop = y;
        el('vista').hidden = n < 2;
        el('vista').textContent = todo;
        el('copiar').disabled = !n;
        el('copiar').textContent = '📋 Copiar ' + (!n ? 'marcados' : n === 1 ? 'el marcado' : 'los ' + n + ' marcados');
        el('wa').hidden = !n;
        el('wa').href = 'https://wa.me/?text=' + encodeURIComponent(todo);
    }
    el('buscar').addEventListener('input', function () { pintar(); el('lista').scrollTop = 0; });
    el('solo').addEventListener('change', pintar);
    el('lista').addEventListener('change', function (ev) {
        var c = ev.target.closest('[data-mc-marcar]');
        if (!c) return;
        var i = +c.dataset.mcMarcar;
        marcados = marcados.filter(function (x) { return x !== i; }).concat(c.checked ? i : []);
        pintar();
        var otra = el('lista').querySelector('[data-mc-marcar="' + i + '"]');
        if (otra) otra.focus({ preventScroll: true });
    });
    el('lista').addEventListener('click', function (ev) {
        var c = ev.target.closest('[data-mc-copiar]');
        if (c) v.copiar(mensajeBuena(+c.dataset.mcCopiar, el('dir').value), PEGAR);
    });
    el('copiar').onclick = function () { if (marcados.length) v.copiar(mensajeVarios(marcados, el('dir').value), PEGAR); };
    return v;
}

async function permisosGuardados() {
    try {
        var s = (await supabase.auth.getSession()).data.session;
        return s && JSON.parse(localStorage.getItem('permisos_' + s.user.id));
    } catch (e) { return null; }
}
var hechas = {};
// que: 'hallazgos' | 'buenas' · pos: { lat, lon, prec } | null → false si la cuenta la tiene apagada (la página sigue el
// enlace a Subsanaciones, que muestra el aviso de siempre)
export async function abrirMensajes(que, pos) {
    if (apagada(await permisosGuardados(), que)) return false;
    (hechas[que] || (hechas[que] = que === 'buenas' ? crearBuenas() : crearHallazgos())).abrir(pos);
    return true;
}
