// ✏️ Dibujar parte: se agrega una parte del lote o se quita un pedazo tocando las esquinas. En 🌱 Manto Verde sale en la ficha;
// en las dos páginas, en la ventana 📝 Revisar la descripción (revdesc_ui.js, por MantoDibujo.enlazar).
// Queda en la tabla manto_dibujos (0044) para todo el equipo; es una propuesta y no cambia el lote.
// Las cuentas están en manto_dibujo.js; el mapa llega por window.MantoVerde.api (manto_verde.js) o window.MapaDibujo (mapa_rapido.html).
import { supabase, configurado } from '../supabase.js';
import { porPartes } from '../delta.js';
import { areaNeta, areaForma, falta, insertar, redondear, deFilas, puedeCambiar, esDeManto, MAX_PUNTOS } from './manto_dibujo.js';
import './manto_dibujo.css';

var COPIA = 'manto_dibujos', COLOR = { agregar: '#0ea5e9', quitar: '#dc2626' };
var api = null;
// estado: cargando · sesion (falta iniciarla) · senal · falta (base sin 0044) · permiso (sin acceso a Manto Verde) · listo
var dibujos = [], usuario = '', admin = false, estado = 'cargando', capa = null, actual = null, ocupado = false, barra, lienzo;
// vent: el bloque dentro de la ventana de revisión { nodo, mr, cuad, area, esc, salir, volver, nota } · fijos: lotes sin polígono que se están revisando
var vent = null, fijos = {};

function num(n) { return Math.round(n).toLocaleString('es-CO'); }
var dentro = {};   // los que ya quedaron dentro del lote editado (manto_editor_ui.js): ni se pintan ni se suman otra vez
function de(mr) { return dibujos.filter(function (d) { return d.mr === mr && !dentro[d.id]; }); }
function mrDe(lote) { return lote && lote.m ? String(lote.m).toUpperCase() : ''; }
function fecha(t) { var d = new Date(t); return isNaN(d) ? '' : d.toLocaleDateString('es-CO', { day: 'numeric', month: 'short', year: 'numeric' }); }
function repintarFicha() { window.dispatchEvent(new Event('ficha-datos')); pintarVentana(); }
function ventanaAbierta() { return !!(vent && vent.nodo.isConnected); }
// Con la ventana abierta el aviso del mapa queda tapado: se dice dentro de ella
function decir(t) { if (ventanaAbierta()) { vent.nota = t; pintarVentana(); } else api.toast(t); }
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

// Lo dibujado en un lote, con su área frente a d (m²; contra: con qué se compara)
function htmlDibujos(mr, d, contra, esc) {
    var lista = de(mr), h = '';
    if (lista.length) {
        var a = areaCon(mr, lista), dif = d ? Math.round((a - d) / d * 100) : null;
        h += '<div class="mvd-total">Con lo dibujado por el equipo: <b>' + num(a) + ' m²</b>' +
            (dif == null ? '' : ' <span>(' + (dif === 0 ? 'igual a' : Math.abs(dif) + ' % ' + (dif > 0 ? 'más que' : 'menos que')) + ' ' + contra + ')</span>') + '</div>' +
            '<ul class="mvd-lista">' + lista.map(function (x) {
                return '<li><span class="mvd-que"><i class="mvd-' + x.tipo + '"></i><span><b>' + (x.tipo === 'agregar' ? 'Parte agregada' : 'Pedazo quitado') + ' · ' + num(areaForma(x.forma)) + ' m²</b><small>' +
                    esc([x.quien, fecha(x.creado)].filter(Boolean).join(' · ')) + '</small></span></span>' +
                    (estado === 'listo' && puedeCambiar(x, usuario, admin) ? '<span class="mvd-bot"><button type="button" class="boton secundario" data-mvd-corregir="' + esc(x.id) + '">Corregir</button>' +
                        '<button type="button" class="boton secundario" data-mvd-borrar="' + esc(x.id) + '">Borrar</button></span>' : '') + '</li>';
            }).join('') + '</ul>';
    }
    return h;
}

// ---------- Ficha (la llama MantoVerde.ficha) ----------
function ficha(lote, esc) {
    var mr = mrDe(lote);
    if (!mr || !api || estado === 'falta' || estado === 'permiso') return '';
    var h = htmlDibujos(mr, lote.v && lote.v.d, 'la descripción', esc);
    // Los botones de editar los pone Manto Verde (✏️ Editar textos · 🗺 Editar dibujo)
    if (estado === 'sesion') h += '<small class="mv-pie">Para editar este lote, inicie sesión en la app y vuelva a abrir Manto Verde.</small>';
    else if (estado === 'senal') h += '<small class="mv-pie">No se pudo consultar lo dibujado (¿sin señal?). Para editar, vuelva a abrir Manto Verde con señal.</small>';
    return h && '<div class="mvd">' + h + '</div>';
}

// ---------- En la ventana 📝 Revisar la descripción ----------
function pintarVentana() {
    if (!ventanaAbierta()) { vent = null; return; }
    // Sin acceso a Manto Verde no se ofrece dibujar: se esconde la parte completa
    if (estado === 'permiso') { vent.nodo.textContent = ''; vent.nodo.parentNode.hidden = true; return; }
    var v = vent, h = v.nota ? '<p class="mvd-nota" role="status">' + v.esc(v.nota) + '</p>' : '';
    if (estado === 'cargando' || !v.cargado) h += '<span class="mvd-pie">Cargando el dibujo del lote…</span>';
    else if (estado === 'falta') h += '<span class="mvd-pie">Todavía no se puede dibujar: falta la tabla en la base (migración 0044).</span>';
    else {
        var hay = delLote(v.mr).length > 0;
        h += htmlDibujos(v.mr, v.area, 'el contrato', v.esc);
        if (estado !== 'listo') h += '<span class="mvd-pie">No se pudo consultar lo dibujado (¿sin señal o sin sesión?). Para dibujar, vuelva a abrir el mapa con señal.</span>';
        else h += '<div class="mvd-bot mvd-nuevo"><button type="button" class="boton secundario" data-mvd="agregar" data-mr="' + v.esc(v.mr) + '">✏️ Dibujar parte</button>' +
            (hay || de(v.mr).some(function (d) { return d.tipo === 'agregar'; }) ? '<button type="button" class="boton secundario" data-mvd="quitar" data-mr="' + v.esc(v.mr) + '">✂️ Borrar pedazo</button>' : '') + '</div>' +
            '<span class="mvd-pie">' + (hay ? '' : 'Este lote no tiene polígono: dibújelo completo. ') + 'La ventana se cierra para dibujar y vuelve con lo que lleva escrito. Es una propuesta: no cambia el lote oficial.</span>';
    }
    v.nodo.innerHTML = '<div class="mvd mvd-ventana">' + h + '</div>';
}
// v: { nodo, mr, cuad, area, esc, nota, salir(): cierra la ventana guardando lo escrito, volver(nota): la abre otra vez }
function enlazar(v) {
    vent = v; fijos[v.mr] = true;
    v.cargado = !v.cuad || api.capas(v.mr).length > 0;
    if (!v.cargado) api.asegurar(v.cuad, function () { v.cargado = true; if (vent === v) pintarVentana(); });
    pintarVentana(); pintarLuego();
}

// ---------- En el mapa: solo los de los lotes que se están viendo ----------
var firma = '', reloj = 0;
function pintar() {
    var ver = dibujos.filter(function (d) {
        var cs = api.capas(d.mr);
        if ((actual && actual.id === d.id) || dentro[d.id]) return false;
        if (!cs.length) return !!fijos[d.mr];   // sin polígono: solo el que se está revisando
        // Los de la cuadrilla redibujada parten de la forma de Manto Verde: en el Mapa rápido confundirían
        return (window.MantoVerde || !esDeManto(cs[0].lote.c)) && cs.some(function (c) { return api.map.hasLayer(c); });
    }), f = JSON.stringify(ver);
    if (f === firma) return;
    firma = f;
    if (capa) api.map.removeLayer(capa);
    capa = api.L.layerGroup(ver.map(function (d) {
        var p = api.L.polygon(d.forma.map(function (q) { return [q[1], q[0]]; }), { pane: 'dibujos', renderer: lienzo, bubblingMouseEvents: false, color: COLOR[d.tipo], weight: 3, dashArray: d.tipo === 'quitar' ? '7 5' : null,
            fillColor: d.tipo === 'quitar' ? '#7f1d1d' : '#facc15', fillOpacity: .5 });
        p.on('click', function (e) { abrirFicha(d.mr, e.latlng); });
        // Mantener presionado (o clic derecho) pone el pin, igual que sobre un lote
        p.on('contextmenu', function (e) { api.map.fire('contextmenu', e); });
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
        : n < 3 && actual.sinLote ? 'Ubique el sitio en el mapa (puede usar el buscador) y toque las esquinas en orden.'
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
    if (actual) return decir('Ya hay un dibujo abierto: guárdelo o cancélelo primero.');
    var v = ventanaAbierta() ? vent : null, partes = api.capas(mr);
    if (v) {
        vent = null; v.salir();
        if (partes.length && !partes.some(function (c) { return api.map.hasLayer(c); })) api.prender(String(partes[0].lote.c));
    }
    // nuevo: el id sale de aquí, para que reintentar un guardado no lo deje repetido
    actual = { mr: mr, tipo: tipo, id: dibujo ? dibujo.id : '', nuevo: !dibujo && window.crypto && crypto.randomUUID ? crypto.randomUUID() : undefined, pts: dibujo ? dibujo.forma.slice() : [], antes: [], capa: api.L.layerGroup().addTo(api.map), linea: null,
        volver: v && v.volver, sinLote: !partes.length };
    api.map.closePopup();
    document.getElementById('ficha-cerrar').click();
    document.body.classList.add('mvd-dibujando');
    api.map.doubleClickZoom.disable();
    pintar(); pintarDibujo();
    var caja = api.L.latLngBounds(dibujo ? dibujo.forma.map(function (q) { return [q[1], q[0]]; }) : []);
    // Desde la ventana el mapa puede estar en otro lado: se lleva al lote
    if (v && !dibujo) partes.forEach(function (c) { caja.extend(c.getBounds()); });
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
// Al terminar se vuelve a donde se empezó: la ventana de revisión o la ficha del lote
function regresar(a, nota) {
    if (a.volver) a.volver(nota); else { if (nota) api.toast(nota); abrirFicha(a.mr); }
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
        regresar(a, a.tipo === 'quitar' ? 'Guardado: ese pedazo queda por fuera del lote.' : 'Guardado: la parte quedó en el lote.');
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
        decir('Dibujo borrado.');
    } catch (e) { decir('No se borró: ' + (navigator.onLine ? e.message : 'no hay señal.')); }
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
        if (b.dataset.mvdFin === 'cancelar') { var a = actual; terminar(); return regresar(a); }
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
    document.addEventListener('keydown', function (ev) { 
        if (ev.key !== 'Escape' || !actual || ocupado || ev.defaultPrevented) return;
        // Esc en el buscador o en otra ventana es para eso, no para botar el dibujo
        if (document.querySelector('dialog[open]') || (ev.target.closest && ev.target.closest('input, textarea, select'))) return;
        var a = actual;
        ev.preventDefault();   // que la misma tecla no cierre la ventana que se vuelve a abrir
        terminar();
        if (a.volver) setTimeout(a.volver, 0);
    });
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
        // Quien no entra a Manto Verde no ve los dibujos ni los botones (la base igual lo rechaza: 0057)
        var entra = await supabase.rpc('entra_manto');
        if (entra.error) throw entra.error;
        if (entra.data !== true) { dibujos = []; localStorage.removeItem(COPIA); estado = 'permiso'; return; }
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

// Manto Verde entrega el mapa cuando termina de armarlo, casi siempre después de este archivo. En el Mapa rápido este archivo
// se pide después (main.js o la ventana de revisión), con el mapa ya listo
function iniciar() {
    api = window.MantoVerde ? window.MantoVerde.api : window.MapaDibujo;
    window.MantoDibujo = { ficha: ficha, enlazar: enlazar, ocupado: function () { return !!actual; }, de: de, recargar: function () { return cargar().then(function () { return estado; }, function () { return 'senal'; }); },
        absorbidos: function (ids) { dentro = {}; ids.forEach(function (i) { dentro[i] = 1; }); pintarLuego(); } };
    escuchar();
    cargar().catch(function () { estado = 'senal'; }).then(function () { pintar(); repintarFicha(); });
}
if (window.MantoVerde ? window.MantoVerde.api : window.MapaDibujo) iniciar(); else window.addEventListener('manto-listo', iniciar, { once: true });
