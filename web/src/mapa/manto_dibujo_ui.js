// ✏️ Dibujar parte en 🌱 Manto Verde (solo manto_verde.html): en la ficha del lote se agrega una parte o se quita un pedazo
// tocando las esquinas. Queda en la tabla manto_dibujos (0044) para todo el equipo; es una propuesta y no cambia el lote.
// Las cuentas están en manto_dibujo.js; el mapa llega por window.MantoVerde.api (public/js/manto_verde.js).
import { supabase, configurado } from '../supabase.js';
import { porPartes } from '../delta.js';
import { areaNeta, areaForma, falta, insertar, redondear, deFilas, puedeCambiar, MAX_PUNTOS } from './manto_dibujo.js';

var COPIA = 'manto_dibujos', COLOR = { agregar: '#0ea5e9', quitar: '#dc2626' };
var api = null;
// estado: cargando · sesion (falta iniciarla) · senal · falta (base sin 0044) · listo
var dibujos = [], usuario = '', admin = false, estado = 'cargando', capa = null, actual = null, ocupado = false, barra, lienzo;

function num(n) { return Math.round(n).toLocaleString('es-CO'); }
function de(mr) { return dibujos.filter(function (d) { return d.mr === mr; }); }
function mrDe(lote) { return lote && lote.m ? String(lote.m).toUpperCase() : ''; }
function fecha(t) { var d = new Date(t); return isNaN(d) ? '' : d.toLocaleDateString('es-CO', { day: 'numeric', month: 'short', year: 'numeric' }); }
function repintarFicha() { window.dispatchEvent(new Event('ficha-datos')); }
function copiar() { try { localStorage.setItem(COPIA, JSON.stringify({ usuario: usuario, filas: dibujos })); } catch (e) { /* sin espacio: solo falta la copia sin señal */ } }

// Los polígonos del lote en el mapa, como [lon, lat]. Sin los de punto aproximado ni los 🔴 «Por definir»: esos son una
// zona de referencia, no el lote
function delLote(mr) {
    var o = [];
    api.capas(mr).filter(function (c) { return !c.lote.u && !(c.lote.v && c.lote.v.e === 'sin_dibujo'); }).forEach(function (c) {
        c.getLatLngs().forEach(function (pol) { o.push((Array.isArray(pol[0]) ? pol : [pol]).map(function (r) { return r.map(function (q) { return [q.lng, q.lat]; }); })); });
    });
    return o;
}
function areaCon(mr, lista) {
    var f = function (t) { return lista.filter(function (d) { return d.tipo === t; }).map(function (d) { return [d.forma]; }); };
    return areaNeta(delLote(mr), f('agregar'), f('quitar'));
}

// ---------- Ficha (la llama MantoVerde.ficha) ----------
function ficha(lote, esc) {
    var mr = mrDe(lote);
    if (!mr || !api || estado === 'falta') return '';
    var lista = de(mr), h = '';
    if (lista.length) {
        var a = areaCon(mr, lista), d = lote.v && lote.v.d, dif = d ? Math.round((a - d) / d * 100) : null;
        h += '<div class="mvd-total">Con lo dibujado por el equipo: <b>' + num(a) + ' m²</b>' +
            (dif == null ? '' : ' <span>(' + (dif === 0 ? 'igual a' : Math.abs(dif) + ' % ' + (dif > 0 ? 'más que' : 'menos que')) + ' la descripción)</span>') + '</div>' +
            '<ul class="mvd-lista">' + lista.map(function (x) {
                return '<li><span class="mvd-que"><i class="mvd-' + x.tipo + '"></i><span><b>' + (x.tipo === 'agregar' ? 'Parte agregada' : 'Pedazo quitado') + ' · ' + num(areaForma(x.forma)) + ' m²</b><small>' +
                    esc([x.quien, fecha(x.creado)].filter(Boolean).join(' · ')) + '</small></span></span>' +
                    (estado === 'listo' && puedeCambiar(x, usuario, admin) ? '<span class="mvd-bot"><button type="button" class="boton secundario" data-mvd-corregir="' + esc(x.id) + '">Corregir</button>' +
                        '<button type="button" class="boton secundario" data-mvd-borrar="' + esc(x.id) + '">Borrar</button></span>' : '') + '</li>';
            }).join('') + '</ul>';
    }
    if (estado === 'listo') h += '<div class="mvd-bot mvd-nuevo"><button type="button" class="boton secundario" data-mvd="agregar" data-mr="' + esc(mr) + '">✏️ Dibujar parte</button>' +
        '<button type="button" class="boton secundario" data-mvd="quitar" data-mr="' + esc(mr) + '">✂️ Quitar pedazo</button></div>';
    else if (estado === 'sesion') h += '<small class="mv-pie">Para dibujar partes de este lote, inicie sesión en la app y vuelva a abrir Manto Verde.</small>';
    else if (estado === 'senal') h += '<small class="mv-pie">No se pudo consultar lo dibujado (¿sin señal?). Para dibujar, vuelva a abrir Manto Verde con señal.</small>';
    return '<div class="mvd">' + h + '</div>';
}

// ---------- En el mapa: solo los de los lotes que se están viendo ----------
var firma = '', reloj = 0;
function pintar() {
    var ver = dibujos.filter(function (d) {
        return (!actual || actual.id !== d.id) && api.capas(d.mr).some(function (c) { return api.map.hasLayer(c); });
    }), f = JSON.stringify(ver);
    if (f === firma) return;
    firma = f;
    if (capa) api.map.removeLayer(capa);
    capa = api.L.layerGroup(ver.map(function (d) {
        var p = api.L.polygon(d.forma.map(function (q) { return [q[1], q[0]]; }), { pane: 'dibujos', renderer: lienzo, bubblingMouseEvents: false, color: COLOR[d.tipo], weight: 3, dashArray: d.tipo === 'quitar' ? '7 5' : null,
            fillColor: d.tipo === 'quitar' ? '#7f1d1d' : '#facc15', fillOpacity: .5 });
        p.on('click', function (e) { abrirFicha(d.mr, e.latlng); });
        return p;
    })).addTo(api.map);
}
function pintarLuego() { clearTimeout(reloj); reloj = setTimeout(pintar, 150); }
function abrirFicha(mr, donde) {
    var c = api.capas(mr)[0];
    if (c) c.fire('click', { latlng: donde || c.getBounds().getCenter() });
}

// ---------- Dibujar ----------
function pintarBarra(error) {
    var n = actual.pts.length, no = falta(actual.pts), quitar = actual.tipo === 'quitar', prev = dibujos.filter(function (d) { return d.mr === actual.mr && d.id !== actual.id; });
    var ayuda = n >= 3 && no ? '⚠ ' + no : actual.id ? 'Arrastre un punto para moverlo, tóquelo para borrarlo o toque el mapa para agregar otro.'
        : n < 3 ? 'Toque las esquinas en orden, siguiendo el borde.' : 'Siga marcando o arrastre un punto para corregirlo.';
    var total = no ? '' : ' · el lote queda en <b>' + num(areaCon(actual.mr, prev.concat([{ tipo: actual.tipo, forma: actual.pts }]))) + ' m²</b>';
    barra.innerHTML = '<span><b>' + (quitar ? '✂️ Quitar pedazo' : '✏️ Dibujar parte') + '</b> · ' + (n < 3 ? n + (n === 1 ? ' punto' : ' puntos') : '<b>' + num(areaForma(actual.pts)) + ' m²</b>' + total) + '</span>' +
        '<small' + (n >= 3 && no ? ' class="mvd-mal"' : '') + '>' + ayuda + '</small>' + (error ? '<small class="mvd-mal" data-mvd-error></small>' : '') +
        '<div class="tr-barra-bot"><button type="button" class="boton secundario" data-mvd-fin="cancelar"' + (ocupado ? ' disabled' : '') + '>✕ Cancelar</button>' +
        '<button type="button" class="boton secundario" data-mvd-fin="deshacer"' + (actual.antes.length && !ocupado ? '' : ' disabled') + '>↶ Deshacer</button>' +
        '<button type="button" class="boton primario" data-mvd-fin="guardar"' + (no || ocupado ? ' disabled' : '') + '>' + (ocupado ? 'Guardando…' : '✓ Guardar') + '</button></div>';
    if (error) barra.querySelector('[data-mvd-error]').textContent = error;
    barra.hidden = false;
}
function pintarLinea() {
    var ll = actual.pts.map(function (q) { return [q[1], q[0]]; }), est = { color: COLOR[actual.tipo], weight: 4, fillOpacity: .3, interactive: false };
    if (actual.linea) actual.capa.removeLayer(actual.linea);
    actual.linea = (ll.length > 2 ? api.L.polygon(ll, est) : api.L.polyline(ll, est)).addTo(actual.capa);
}
function pintarDibujo() {
    actual.capa.clearLayers(); actual.linea = null;
    pintarLinea();
    actual.pts.forEach(function (q, i) {
        var m = api.L.marker([q[1], q[0]], { draggable: true, keyboard: false, icon: api.L.divIcon({ className: 'mvd-punto mvd-punto-' + actual.tipo, iconSize: [30, 30], iconAnchor: [15, 15], html: '<i></i>' }) }).addTo(actual.capa);
        m.on('dragstart', recordar);
        m.on('drag', function () { var p = m.getLatLng(); actual.pts[i] = redondear([p.lng, p.lat]); pintarLinea(); });
        m.on('dragend', function () { pintarBarra(); });
        // Al corregir, tocar una esquina la borra (nunca por debajo de 3)
        m.on('click', function () { if (!actual.id || ocupado || actual.pts.length <= 3) return; recordar(); actual.pts.splice(i, 1); pintarDibujo(); });
    });
    pintarBarra();
}
function recordar() { actual.antes.push(actual.pts.slice()); }
function empezar(mr, tipo, dibujo) {
    if (actual) return api.toast('Ya hay un dibujo abierto: guárdelo o cancélelo primero.');
    // nuevo: el id sale de aquí, para que reintentar un guardado no lo deje repetido
    actual = { mr: mr, tipo: tipo, id: dibujo ? dibujo.id : '', nuevo: !dibujo && window.crypto && crypto.randomUUID ? crypto.randomUUID() : undefined, pts: dibujo ? dibujo.forma.slice() : [], antes: [], capa: api.L.layerGroup().addTo(api.map), linea: null };
    api.map.closePopup();
    document.getElementById('ficha-cerrar').click();
    document.body.classList.add('mvd-dibujando');
    api.map.doubleClickZoom.disable();
    pintar(); pintarDibujo();
    var caja = api.L.latLngBounds(dibujo ? dibujo.forma.map(function (q) { return [q[1], q[0]]; }) : []);
    if (caja.isValid()) api.map.fitBounds(caja, { padding: [60, 120], maxZoom: 20 });
}
function terminar() {
    if (!actual) return;
    api.map.removeLayer(actual.capa);
    actual = null; barra.hidden = true;
    document.body.classList.remove('mvd-dibujando');
    api.map.doubleClickZoom.enable();
    pintar();
}
function motivo(e) {
    var t = (e && e.message) || '';
    return !navigator.onLine || /fetch|network|abort/i.test(t) ? 'No hay buena señal: no se guardó. El dibujo sigue aquí, toque Guardar cuando vuelva.'
        : 'No se guardó: ' + (/row-level security|JWT/i.test(t) ? 'la sesión venció o esta cuenta no tiene permiso.' : t || 'la base no lo aceptó.') + ' El dibujo sigue aquí.';
}
// Con señal muy débil no se queda en «Guardando…»: a los 20 segundos se puede reintentar
function conTiempo(pedido) {
    var c = new AbortController(), t = setTimeout(function () { c.abort(); }, 20000);
    return pedido.abortSignal(c.signal).then(function (r) { clearTimeout(t); return r; }, function (e) { clearTimeout(t); throw e; });
}
async function guardar() {
    if (ocupado || falta(actual.pts)) return;
    var a = actual;
    ocupado = true; pintarBarra();
    try {
        var cambiar = function (id) { return conTiempo(supabase.from('manto_dibujos').update({ forma: a.pts }).eq('id', id).select()); };
        var r = await (a.id ? cambiar(a.id) : conTiempo(supabase.from('manto_dibujos').insert({ id: a.nuevo, mr: a.mr, tipo: a.tipo, forma: a.pts }).select()));
        // Un intento anterior sí llegó y se perdió la respuesta: se actualiza ese
        if (r.error && r.error.code === '23505' && a.nuevo) r = await cambiar(a.nuevo);
        if (r.error) throw r.error;
        var f = deFilas(r.data)[0];
        if (!f) throw new Error('el dibujo ya no existe o es de otra persona.');
        dibujos = dibujos.filter(function (d) { return d.id !== f.id; }).concat([f]);
        copiar();
        ocupado = false;
        terminar();
        api.toast(a.tipo === 'quitar' ? 'Guardado: ese pedazo queda por fuera del lote.' : 'Guardado: la parte quedó en el lote.');
        abrirFicha(a.mr);
    } catch (e) { ocupado = false; pintarBarra(motivo(e)); }
}
async function borrar(id, b) {
    if (b.dataset.seguro !== '1') { b.dataset.seguro = '1'; b.textContent = '¿Borrar?'; b.classList.add('mvd-seguro'); return; }
    b.disabled = true;
    try {
        var r = await supabase.from('manto_dibujos').delete().eq('id', id).select('id');
        if (r.error) throw r.error;
        if (!r.data.length) throw new Error('es de otra persona o ya no existe.');
        dibujos = dibujos.filter(function (d) { return d.id !== id; });
        copiar(); pintar();
        api.toast('Dibujo borrado.');
    } catch (e) { api.toast('No se borró: ' + (navigator.onLine ? e.message : 'no hay señal.')); }
    repintarFicha();
}

function escuchar() {
    var cont = api.map.getContainer();
    // Por encima de los lotes: al tocar un lote pasa al frente y taparía lo dibujado
    api.map.createPane('dibujos', api.map.getPane('rotatePane') || undefined).style.zIndex = 450;
    lienzo = api.L.svg({ pane: 'dibujos' });
    barra = document.createElement('div');
    barra.className = 'tr-barra mvd-barra'; barra.hidden = true;
    barra.setAttribute('role', 'status');
    document.body.appendChild(barra);
    barra.addEventListener('click', function (ev) {
        var b = ev.target.closest('[data-mvd-fin]');
        if (!b || !actual || ocupado) return;
        if (b.dataset.mvdFin === 'cancelar') { var mr = actual.mr; terminar(); return abrirFicha(mr); }
        if (b.dataset.mvdFin === 'deshacer') { if (actual.antes.length) { actual.pts = actual.antes.pop(); pintarDibujo(); } return; }
        guardar();
    });
    // En captura: mientras se dibuja, el toque es una esquina y no abre lotes, ni borra el resaltado, ni pone el pin
    cont.addEventListener('click', function (ev) {
        if (!actual || ev.target.closest('.leaflet-control, .leaflet-popup, .mvd-punto')) return;
        ev.stopPropagation();
        if (ocupado || ev.detail > 1 || (api.map.dragging && api.map.dragging.moved())) return;
        if (actual.pts.length >= MAX_PUNTOS) return api.toast('Ya van ' + MAX_PUNTOS + ' esquinas, el máximo.');
        var ll = api.map.mouseEventToLatLng(ev), p = redondear([ll.lng, ll.lat]);
        recordar();
        actual.pts = actual.id ? insertar(actual.pts, p) : actual.pts.concat([p]);
        pintarDibujo();
    }, true);
    cont.addEventListener('contextmenu', function (ev) { if (actual) { ev.preventDefault(); ev.stopPropagation(); } }, true);
    document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape' && actual && !ocupado) terminar(); });
    // Los botones de la ficha: en captura, porque Leaflet frena los clics de su ventana
    document.addEventListener('click', function (ev) {
        var b = ev.target.closest && ev.target.closest('[data-mvd], [data-mvd-corregir], [data-mvd-borrar]');
        if (!b) return;
        ev.preventDefault();
        ev.stopPropagation();   // la ventana de la ficha está dentro del mapa: este toque no es una esquina
        if (b.dataset.mvdBorrar) return borrar(b.dataset.mvdBorrar, b);
        if (b.dataset.mvd) return empezar(b.dataset.mr, b.dataset.mvd);
        var d = dibujos.filter(function (x) { return x.id === b.dataset.mvdCorregir; })[0];
        if (d) empezar(d.mr, d.tipo, d);
    }, true);
    api.map.on('layeradd layerremove', pintarLuego);
}

async function cargar() {
    if (!configurado || !supabase) { estado = 'falta'; return; }
    var s = await supabase.auth.getSession(), ses = s.data && s.data.session;
    if (!ses) { localStorage.removeItem(COPIA); estado = 'sesion'; return; }   // sin sesión no queda copia en el equipo
    usuario = ses.user.id;
    try { var g = JSON.parse(localStorage.getItem(COPIA)); if (g && g.usuario === usuario) dibujos = deFilas(g.filas); } catch (e) { dibujos = []; }
    try {
        // Una cuenta que solo es de Rutina no ve los botones (la base igual la rechaza)
        var entra = await supabase.rpc('entra_microrutas');
        if (entra.error) throw entra.error;
        if (entra.data !== true) { dibujos = []; localStorage.removeItem(COPIA); estado = 'falta'; return; }
        dibujos = deFilas(await porPartes(async function (a, b) {
            var r = await supabase.from('manto_dibujos').select('id, mr, tipo, forma, quien, usuario, creado').order('creado').order('id').range(a, b);
            if (r.error) throw r.error;
            return r.data;
        }));
        copiar();
        var ad = await supabase.rpc('es_admin');
        admin = ad.data === true;
        estado = 'listo';
    } catch (e) { estado = /^(42P01|PGRST205)$/.test(e.code || '') ? 'falta' : 'senal'; }
}

// La página entrega el mapa cuando termina de armarlo, casi siempre después de este archivo
function iniciar() {
    api = window.MantoVerde.api;
    window.MantoDibujo = { ficha: ficha };
    escuchar();
    cargar().catch(function () { estado = 'senal'; }).then(function () { pintar(); repintarFicha(); });
}
if (window.MantoVerde && window.MantoVerde.api) iniciar(); else window.addEventListener('manto-listo', iniciar, { once: true });
