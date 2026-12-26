// pqr.html: la queja (foto leída con OCR o texto pegado), lo que se encontró en la visita y la respuesta de cierre.
// Se guarda en Supabase (public.pqrs, 0009_pqr.sql), cada quien los suyos; la última lista queda en el equipo.
/* global L -- Leaflet: lo carga pqr.html con <script src="js/leaflet.js"> antes de este módulo */
import './estilos.css';
import { iniciarEncabezado } from '../encabezado.js';
import { supabase, configurado } from '../supabase.js';
import { asegurarSesion, cerrarSesion, aplicarPermisos } from '../sesion.js';
import { leerPqr, hablaDeCobro, hablaDeBarrido, armarRespuestas, RESULTADOS, temasDeQueja, fechaLarga, fechaCorta, DESENLACES, desenlaceDe } from './plantillas.js';
import { textoLlamado, PUNTOS } from './llamados.js';
import { hojaPqr, descargarPqr, respondidoEl, enFechas, filasPqrParaCopiar } from './excel.js';
import { camposDeTexto, revisarLote, sePuedeGuardar, filasDeLote } from './lote.js';
import { revisarRespuesta, huecosDe } from './validar.js';
import { borrarFila, reponerFila } from '../borrar.js';
import { ofrecerDeshacer } from '../deshacer.js';
import { camposDe } from './campos.js';
import { crearBorradores, queBorrador } from './borrador.js';
import { subirCola } from './cola.js';
import { plazoPqr, porVencer } from './plazo.js';
import { pqrCercanos } from './cercanos.js';
import { ponerDictado } from '../dictado.js';
import { confirmar } from '../subsanaciones/ui.js';
import { esErrorDeRed } from '../subsanaciones/cola_visitas.js';
import { imagenDePegado, leerPortapapeles } from './pegar.js';
import { htmlHoja } from '../subsanaciones/excel.js';
import { plan as planDelta, aplicar as aplicarDelta, porPartes } from '../delta.js';
import { textoError } from '../errores.js';

var CACHE = 'pqr_cache', MARCA_PQR = 'pqr_cache_marca';
var $ = function (id) { return document.getElementById(id); };
var falloLectura = '';   // por qué no se pudo leer la base la última vez
var pqrs = [], actual = null, filtro = '', posLista = 0;
// abierto · respondido · trasladado (daño durante el corte: lo gestiona el grupo de Precoodes) ·
// trasladopoda (poda de árboles o sus residuos: se remite al contratista de poda y se le da cierre con la respuesta)
var ESTADOS = { abierto: 'Abierto', respondido: '✓ Respondido', trasladado: '↪ Trasladado a Precoodes', trasladopoda: '↪ Trasladado a poda' };
// Ya tiene su respuesta de cierre (respondido, o remitido a poda con la respuesta)
function cerrado(p) { return p.estado === 'respondido' || p.estado === 'trasladopoda'; }
// Cláusulas del contrato (contrato_secciones, mismo permiso y copia que contrato.html) y las elegidas para citar: { k: { k, t, ref } }
var CACHE_CONTRATO = 'contrato_cache', contrato = null, elegidas = {};

function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
}
function plano(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); }
function hoy() { var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
function toast(msg) {
    var t = $('toast');
    t.textContent = msg; t.classList.add('ver');
    clearTimeout(toast.t); toast.t = setTimeout(function () { t.classList.remove('ver'); }, Math.max(3000, msg.length * 60));
}
function copiar(texto) {
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(texto).then(function () { toast('Copiado'); });
    var a = document.createElement('textarea');
    a.value = texto; document.body.appendChild(a); a.select();
    try { document.execCommand('copy'); toast('Copiado'); } catch (e) { toast('No se pudo copiar: selecciónelo a mano.'); }
    a.remove();
    return Promise.resolve();
}

// ---------- Lista ----------
// De hoy: la fecha del PQR es hoy, o se registró hoy
function fechaLocal(t) { var d = new Date(t); return isNaN(d) ? '' : d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
function esHoy(p) { return p.fecha_pqr === hoy() || (!!p.creado && fechaLocal(p.creado) === hoy()); }
// «Respondidos hoy»: los que se respondieron hoy (por su fecha de atención), aunque el PQR sea de otro día
function enFiltro(p, f) { return !f || (f === 'hoy' ? esHoy(p) : f === 'resp-hoy' ? respondidoEl(p, hoy()) : p.estado === f); }
function buscados() {
    var q = plano($('buscar').value.trim());
    // Rango de fechas (📅): se suma a la búsqueda, así los conteos de los filtros cuentan solo ese rango
    var campo = $('fe-campo').value, desde = $('fe-desde').value, hasta = $('fe-hasta').value;
    if (desde && hasta && desde > hasta) { var t = desde; desde = hasta; hasta = t; }
    $('fe-quitar').hidden = !desde && !hasta;
    return pqrs.filter(function (p) {
        return (!q || plano([p.radicado, p.direccion, p.barrio, p.nombre, p.queja].join(' ')).indexOf(q) >= 0) && enFechas(p, campo, desde, hasta);
    });
}
// En «Abiertos», los que vencen primero van arriba; en los demás filtros, los más recientes
function visibles() {
    var v = buscados().filter(function (p) { return enFiltro(p, filtro); });
    return filtro === 'abierto' ? v.sort(porVencer) : v;
}
// Páginas: tamaño guardado en el equipo; la página vuelve a la 1 al cambiar el filtro o la búsqueda
var PAG = 'pqr_por_pagina', pagina = 1, porPagina = 10;
try { porPagina = +localStorage.getItem(PAG) || 10; } catch (e) {}
function pintarLista() {
    var vis = visibles(), todos = buscados();
    // Conteo en cada filtro (con la búsqueda que haya escrita)
    document.querySelectorAll('.filtro').forEach(function (b) {
        var n = b.querySelector('.n') || b.appendChild(document.createElement('span'));
        n.className = 'n';
        n.textContent = todos.filter(function (p) { return enFiltro(p, b.dataset.estado); }).length;
    });
    $('filtro-cel').innerHTML = Array.prototype.map.call(document.querySelectorAll('.filtro'), function (b) {
        return '<option value="' + b.dataset.estado + '"' + (b.dataset.estado === filtro ? ' selected' : '') + '>' + esc(b.firstChild.textContent.trim() + ' (' + b.querySelector('.n').textContent + ')') + '</option>';
    }).join('');
    // Con fechas puestas el botón lo dice, aunque estén plegadas
    var conFechas = !$('fe-quitar').hidden;
    $('fe-abrir').textContent = conFechas ? '📅 Fechas puestas' : '📅 Fechas';
    $('fe-abrir').classList.toggle('activo', conFechas);
    $('estado').hidden = !!vis.length;
    // Si la lectura falló, no se dice «no hay»: se dice que no se pudo leer y se ofrece reintentar
    if (!vis.length && !pqrs.length && falloLectura) $('estado').innerHTML = '⚠ No se pudieron leer los PQR: ' + esc(falloLectura) + '.<br><button type="button" class="secundario" data-reintentar>↻ Reintentar</button>';
    else if (!vis.length) $('estado').textContent = pqrs.length ? 'No hay PQR con ese filtro.' : 'Aún no hay PQR. Toque «+ Nuevo PQR» y tome la foto de la queja.';
    var total = Math.max(1, Math.ceil(vis.length / porPagina));
    pagina = Math.min(Math.max(1, pagina), total);
    var desde = (pagina - 1) * porPagina, hasta = Math.min(vis.length, desde + porPagina);
    $('paginas').hidden = !vis.length;
    $('pag-tam').value = porPagina;
    $('pag-rango').textContent = vis.length ? (desde + 1) + '–' + hasta + ' de ' + vis.length + ' PQR' : '';
    var nums = [];
    for (var i = 1; i <= total; i++) if (i === 1 || i === total || Math.abs(i - pagina) <= 1) nums.push(i); else if (nums[nums.length - 1] !== '…') nums.push('…');
    $('pag-botones').innerHTML = total < 2 ? '' :
        '<button type="button" class="secundario pequeno" data-pag="' + (pagina - 1) + '"' + (pagina === 1 ? ' disabled' : '') + ' aria-label="Página anterior">‹</button>' +
        nums.map(function (n) {
            return n === '…' ? '<span class="sub">…</span>' : '<button type="button" class="pequeno ' + (n === pagina ? 'primario' : 'secundario') + '" data-pag="' + n + '"' +
                (n === pagina ? ' aria-current="page"' : '') + '>' + n + '</button>';
        }).join('') +
        '<button type="button" class="secundario pequeno" data-pag="' + (pagina + 1) + '"' + (pagina === total ? ' disabled' : '') + ' aria-label="Página siguiente">›</button>';
    $('lista').innerHTML = vis.slice(desde, hasta).map(function (p) {
        var res = p.visita && RESULTADOS[p.visita.resultado], pl = plazoPqr(p, hoy());
        // Tarjeta con ✏️ Editar y 🗑 Borrar (borrar pide un segundo toque: «¿Borrar? Sí»)
        return '<div class="item-pqr' + (esHoy(p) ? ' de-hoy' : '') + '" data-id="' + esc(p.id) + '" role="button" tabindex="0">' +
            '<span class="cab"><b>' + esc(p.radicado ? 'ID ' + p.radicado : 'Sin ID') + '</b>' +
            (esHoy(p) ? '<span class="badge hoy">🆕 Hoy</span>' : '') +
            '<span class="badge ' + esc(p.estado) + '">' + (ESTADOS[p.estado] || 'Abierto') + '</span>' +
            (p.fecha_pqr ? '<span class="sub">' + esc(fechaCorta(p.fecha_pqr) || p.fecha_pqr) + '</span>' : '') +
            (pl ? '<span class="pqr-plazo ' + pl.nivel + '">⏳ ' + esc(pl.texto) + '</span>' : '') + '</span>' +
            '<span class="dir">' + esc([p.direccion, p.barrio].filter(Boolean).join(' · ') || 'Sin dirección') + '</span>' +
            '<span class="sub">' + esc((p.queja || '').slice(0, 140)) + (p.queja && p.queja.length > 140 ? '…' : '') + '</span>' +
            (res ? '<span class="sub">Visita: ' + esc(res) + '</span>' : '') +
            '<span class="acciones-item"><button type="button" class="primario pequeno" data-responder>' + (cerrado(p) ? '📄 Ver respuesta' : esAjeno(p) ? '👁 Ver' : '✍️ Responder') + '</button>' +
            (esAjeno(p) ? '' : '<button type="button" class="secundario pequeno" data-editar>✏️ Editar</button>') +
            (p.direccion ? '<a class="boton secundario pequeno" target="_blank" rel="noopener" href="mapa_rapido.html?q=' + encodeURIComponent(p.direccion) +
                '" title="Abre el mapa con el pin en la dirección">🗺️ Ver en el mapa</a>' : '') +
            (esAjeno(p) ? '' : '<button type="button" class="peligro pequeno" data-borrar>🗑 Borrar</button>') + '</span></div>';
    }).join('');
    if (!$('recorrido').hidden) pintarRecorrido();
}

// ---------- Recorrido: los PQR de la lista en el mapa y en orden de visita ----------
// Cada dirección se ubica como en el paso 1 (queda guardada en el equipo). El orden sale del vecino más cercano desde
// donde está el celular (o desde el primero de hoy) y se mejora quitando cruces (2-opt).
var mapa = null, capaRec = null, recVez = 0, aqui = null;
function distancia(a, b) {
    var x = (b.lng - a.lng) * Math.cos((a.lat + b.lat) * Math.PI / 360), y = b.lat - a.lat;
    return Math.sqrt(x * x + y * y);
}
function ordenar(puntos, inicio) {
    var resto = puntos.slice(), ruta = [], act = inicio;
    if (!act) act = resto[Math.max(0, resto.findIndex(function (x) { return x.hoy; }))];
    while (resto.length) {
        var mejor = 0;
        resto.forEach(function (x, i) { if (distancia(act, x) < distancia(act, resto[mejor])) mejor = i; });
        act = resto.splice(mejor, 1)[0]; ruta.push(act);
    }
    // 2-opt con el punto de partida fijo: se invierte un tramo si así el recorrido queda más corto
    var base = inicio ? [inicio].concat(ruta) : ruta, cambio = true;
    for (var vuelta = 0; cambio && vuelta < 50; vuelta++) {
        cambio = false;
        for (var a = 0; a < base.length - 2; a++) for (var b = a + 2; b < base.length; b++) {
            var c = base[b + 1];
            var antes = distancia(base[a], base[a + 1]) + (c ? distancia(base[b], c) : 0);
            var despues = distancia(base[a], base[b]) + (c ? distancia(base[a + 1], c) : 0);
            if (despues < antes - 1e-9) { base = base.slice(0, a + 1).concat(base.slice(a + 1, b + 1).reverse(), base.slice(b + 1)); cambio = true; }
        }
    }
    return inicio ? base.slice(1) : base;
}
function dondeEstoy() {
    if (aqui !== null || !navigator.geolocation) return Promise.resolve(aqui || null);
    return new Promise(function (listo) {
        navigator.geolocation.getCurrentPosition(function (g) { aqui = { lat: g.coords.latitude, lng: g.coords.longitude }; listo(aqui); },
            function () { aqui = false; listo(null); }, { timeout: 6000, maximumAge: 300000 });
    });
}
async function pintarRecorrido() {
    var vez = ++recVez, vis = visibles(), puntos = [], sinUbicar = [];
    if (!mapa) {
        mapa = L.map('rec-mapa').setView([6.25, -75.58], 12);
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(mapa);
        capaRec = L.layerGroup().addTo(mapa);
    }
    setTimeout(function () { mapa.invalidateSize(); }, 0);
    for (var i = 0; i < vis.length; i++) {
        var p = vis[i], d = p.direccion && window.leerDireccion && window.leerDireccion(p.direccion), c = puntoEscrito(p.direccion);
        $('rec-estado').textContent = 'Ubicando ' + (i + 1) + ' de ' + vis.length + '…';
        if (!c && d && !d.incompleta) try { c = await window.ubicarDireccion(d, MEDELLIN); } catch (e) {}
        if (vez !== recVez) return;   // cambiaron el filtro o la búsqueda mientras tanto
        if (c) puntos.push({ p: p, lat: c.lat, lng: c.lng, hoy: esHoy(p) }); else sinUbicar.push(p);
    }
    var inicio = await dondeEstoy();
    if (vez !== recVez) return;
    var ruta = puntos.length ? ordenar(puntos, inicio) : [];
    capaRec.clearLayers();
    if (inicio) L.circleMarker([inicio.lat, inicio.lng], { radius: 7, color: '#fff', weight: 2, fillColor: '#2563eb', fillOpacity: 1 }).bindTooltip('Usted está aquí').addTo(capaRec);
    var linea = (inicio ? [[inicio.lat, inicio.lng]] : []).concat(ruta.map(function (x) { return [x.lat, x.lng]; }));
    if (linea.length > 1) L.polyline(linea, { color: '#167a55', weight: 3, opacity: .7, dashArray: '6 6' }).addTo(capaRec);
    ruta.forEach(function (x, i) {
        var tipo = x.hoy ? 'hoy' : ESTADOS[x.p.estado] ? x.p.estado : 'abierto';
        L.marker([x.lat, x.lng], { zIndexOffset: x.hoy ? 1000 : 0,
            icon: L.divIcon({ className: '', html: '<span class="pin-rec ' + tipo + '">' + (i + 1) + '</span>', iconSize: [28, 28], iconAnchor: [14, 14] }) })
            .bindPopup('<b>' + (i + 1) + '. ' + esc(x.p.radicado ? 'ID ' + x.p.radicado : 'Sin ID') + '</b>' + (x.hoy ? ' 🆕 Hoy' : '') + '<br>' +
                esc([x.p.direccion, x.p.barrio].filter(Boolean).join(' · ')) + '<div class="acciones-pin">' +
                '<button type="button" class="primario pequeno" data-abrir-pqr="' + esc(x.p.id) + '">Abrir</button>' +
                '<a class="boton secundario pequeno" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=' + x.lat.toFixed(6) + ',' + x.lng.toFixed(6) + '">Cómo llegar</a></div>')
            .addTo(capaRec);
    });
    if (linea.length) mapa.fitBounds(linea, { padding: [30, 30], maxZoom: 16 });
    // Google Maps recibe hasta 9 paradas intermedias: el enlace lleva las primeras 10 del recorrido
    var tramo = ruta.slice(0, 10).map(function (x) { return x.lat.toFixed(6) + ',' + x.lng.toFixed(6); });
    $('rec-google').hidden = !tramo.length;
    if (tramo.length) $('rec-google').href = 'https://www.google.com/maps/dir/?api=1&travelmode=driving&destination=' + tramo[tramo.length - 1] +
        (tramo.length > 1 ? '&waypoints=' + encodeURIComponent(tramo.slice(0, -1).join('|')) : '');
    $('rec-google').textContent = '🧭 Abrir el recorrido en Google Maps' + (ruta.length > 10 ? ' (primeras 10 paradas)' : '');
    $('rec-estado').textContent = !vis.length ? 'No hay PQR con ese filtro.' :
        ruta.length + ' en el mapa' + (inicio ? ', desde donde está usted' : '') + (sinUbicar.length ? ' · ' + sinUbicar.length + ' sin ubicar (al final de la lista)' : '') + '.';
    $('rec-lista').innerHTML = ruta.map(function (x) { return x.p; }).concat(sinUbicar).map(function (p, i) {
        return '<li class="' + (esHoy(p) ? 'de-hoy' : '') + (i >= ruta.length ? ' sin-ubicar' : '') + '"><button type="button" class="enlace" data-abrir-pqr="' + esc(p.id) + '">' +
            '<b>' + esc(p.radicado ? 'ID ' + p.radicado : 'Sin ID') + '</b>' + (esHoy(p) ? ' <span class="badge hoy">🆕 Hoy</span>' : '') +
            ' ' + esc([p.direccion, p.barrio].filter(Boolean).join(' · ') || 'Sin dirección') + (i >= ruta.length ? ' <span class="sub">(sin ubicar)</span>' : '') + '</button></li>';
    }).join('');
}

function leerCopiaPqr() {
    try { var c = JSON.parse(localStorage.getItem(CACHE)); return Array.isArray(c) ? c : []; } catch (e) { return []; }
}
function leerMarcaPqr() {
    try { return JSON.parse(localStorage.getItem(MARCA_PQR)); } catch (e) { return null; }
}
function porCreado(a, b) { return String(b.creado || '').localeCompare(String(a.creado || '')) || String(b.id || '').localeCompare(String(a.id || '')); }
async function cargar() {
    var usuario = usuarioSesion && usuarioSesion.id || '';
    var copia = pqrs.length ? pqrs.slice() : leerCopiaPqr();
    if (!pqrs.length && copia.length) { pqrs = copia.slice(); pintarLista(); }
    else if (!pqrs.length) { $('estado').hidden = false; $('estado').textContent = 'Cargando…'; }
    var marca = leerMarcaPqr();
    var dia = hoy();
    var p = planDelta(marca, usuario, dia, copia);
    var llegaron;
    try {
        llegaron = await porPartes(async function (a, b) {
            var q = supabase.from('pqrs').select('*').order('creado', { ascending: false }).order('id').range(a, b);
            if (!p.completo) q = q.gte('actualizado', p.desde);
            var res = await q;
            if (res.error) throw res.error;
            return res.data;
        });
    } catch (e) {
        if (!pqrs.length) pqrs = leerCopiaPqr();
        falloLectura = textoError(e);
        pintarLista();
        var msg = e && e.message || String(e);
        if (/pqrs/.test(msg) && /exist|schema/i.test(msg)) toast('Falta crear la tabla de PQR en Supabase (migración 0009_pqr.sql).');
        else if (pqrs.length) toast('Se muestra la última copia: ' + textoError(e) + '.');
        return;
    }
    falloLectura = '';
    var ap = aplicarDelta(copia, llegaron, p.completo, marca, usuario, dia, 'id');
    pqrs = ap.filas.sort(porCreado);
    var guardo = true;
    try { localStorage.setItem(CACHE, JSON.stringify(pqrs)); } catch (e) { guardo = false; }
    try {
        if (guardo && ap.marca) localStorage.setItem(MARCA_PQR, JSON.stringify(ap.marca));
        else if (!guardo) localStorage.removeItem(MARCA_PQR);
    } catch (e) { /* sin espacio: la próxima vez se baja todo */ }
    pintarLista();
    subirPendientes();
}

// ---------- Un PQR ----------
var CAMPOS = { 'f-id': 'radicado', 'f-fecha': 'fecha_pqr', 'f-nombre': 'nombre', 'f-telefono': 'telefono', 'f-direccion': 'direccion', 'f-barrio': 'barrio' };

// Lo escrito y sin guardar queda en este equipo (borrador.js): al volver a la lista, recargar o quedarse sin batería no se pierde
var borradores = crearBorradores(localStorage), alAbrir = null, esperaBorrador = null;
// Del borrador abierto: el id que tendrá un PQR nuevo guardado sin señal y el estado con que se guardó
var idNuevo = '', estadoCola = '';
// El que se abrió estando pendiente de subir (queBorrador) y la fecha de atención que traía el borrador
var enCola = null, cierreBorrador = '';
function claveBorrador() { return actual ? actual.id : idNuevo; }
function guardarBorrador() {
    clearTimeout(esperaBorrador); esperaBorrador = null;
    if (!alAbrir || $('vista-pqr').hidden || esAjeno(actual)) return true;
    var id = claveBorrador();
    var q = queBorrador({ ya: borradores.de(id), enCola: enCola, alAbrir: alAbrir, ahora: fila(), desde: actual && actual.actualizado, nuevo: !actual, estado: estadoCola });
    if (q === 'quitar') borradores.quitar(id);
    else if (q !== 'nada') return borradores.poner(id, q.fila, q.desde, q.mas);
    return true;
}
function programarBorrador() { if (alAbrir) { clearTimeout(esperaBorrador); esperaBorrador = setTimeout(guardarBorrador, 400); } }
function pintarBorradores() {
    var lista = borradores.lista();
    $('borradores').hidden = !lista.length;
    $('borradores').innerHTML = lista.map(function (b) {
        var f = b.fila, que = f.radicado ? 'ID ' + f.radicado : (f.direccion || f.queja || f.nombre || 'sin datos').slice(0, 60);
        return '<div class="borrador-pqr"><span>' + (b.subir ? '📴 <b>Guardado en este equipo' : '📝 <b>' + (b.id && !b.nuevo ? 'Cambios sin guardar' : 'PQR sin terminar')) + '</b> · ' + esc(que) +
            (b.subir ? '<br>Se sube solo al volver la señal.' : b.aviso ? '<br>⚠ ' + esc(b.aviso) : '') + '</span>' +
            '<span class="borrador-bot"><button type="button" class="primario" data-seguir="' + esc(b.id) + '">' + (b.subir ? 'Abrir' : 'Seguir') + '</button>' +
            '<button type="button" class="secundario" data-descartar="' + esc(b.id) + '">Descartar</button></span></div>';
    }).join('');
}
// Lo guardado sin señal: sube solo al volver el internet (cola.js decide). Después de leer la lista, para comparar con la base
var subiendo = false;
async function subirPendientes() {
    if (subiendo || falloLectura || !borradores.lista().some(function (b) { return b.subir; })) return;
    subiendo = true;
    try {
        // El que está abierto en pantalla no se sube: la persona lo está mirando o cambiando
        var abierto = $('vista-pqr').hidden ? null : claveBorrador();
        var r = await subirCola(Object.assign({}, borradores, { lista: function () { return borradores.lista().filter(function (b) { return b.id !== abierto; }); } }), {
            base: pqrs.slice(), esRed: esErrorDeRed, texto: textoError,
            crear: async function (f) {
                var res = await supabase.from('pqrs').insert(f).select().single();
                if (res.error) throw res.error;
                return res.data;
            },
            actualizar: async function (id, f) {
                var res = await supabase.from('pqrs').update(f).eq('id', id).select().single();
                if (res.error) throw res.error;
            }
        });
        pintarBorradores();
        if (r.avisos) toast('⚠ ' + (r.avisos === 1 ? 'Un PQR no se subió' : r.avisos + ' PQR no se subieron') + ': mire el aviso arriba de la lista.');
        else if (r.subidos) toast('✓ ' + (r.subidos === 1 ? 'Se subió el PQR' : 'Se subieron ' + r.subidos + ' PQR') + ' que estaba' + (r.subidos === 1 ? '' : 'n') + ' en este equipo.');
        if (r.subidos) cargar();
    } finally { subiendo = false; }
}
// Turno del formulario: sube al abrir o cerrar un PQR. Lo que se estaba leyendo (foto o portapapeles) para el anterior se descarta
var turno = 0;
function nuevoTurno() {
    turno++;
    $('btn-foto').disabled = false;
    $('ocr').hidden = true;
    $('foto').value = '';
}
function abrir(p, borrador) {
    nuevoTurno();
    clearTimeout(esperaBorrador); alAbrir = null;
    actual = p || null;
    idNuevo = !p && borrador ? borrador.id : ''; estadoCola = ''; enCola = null; cierreBorrador = '';
    p = p || { visita: {} };
    ponerFormulario(p);
    alAbrir = fila();
    var b = esAjeno(actual) ? null : borradores.de(claveBorrador());
    if (!b) return;
    estadoCola = b.subir ? b.fila.estado : b.estado || '';
    cierreBorrador = (b.fila.visita || {}).fechaCierre || '';
    ponerFormulario(Object.assign({}, p, b.fila));
    if (b.subir) enCola = Object.assign({}, b, { forma: fila() });
    toast(actual && b.desde !== actual.actualizado ? '⚠ Se recuperó lo que escribió sin guardar, pero este PQR cambió después en la base: revíselo antes de guardar.'
        : b.subir ? 'Está guardado en este equipo: se sube solo al volver la señal.' : 'Se recuperó lo que había escrito sin guardar.');
}
function ponerFormulario(p) {
    var v = p.visita || {};
    $('texto').value = p.queja || '';
    Object.keys(CAMPOS).forEach(function (id) { $(id).value = p[CAMPOS[id]] || ''; });
    marcarResultado(v.resultado || 'ejecutado');
    $('v-corte').value = v.fechaCorte || '';
    $('v-visita').value = v.fechaVisita || hoy();
    $('v-proxima').value = v.fechaProxima || '';
    $('v-contacto').value = v.contacto || 'si';
    $('v-area').value = v.area || '';
    $('v-zona').value = v.zona || '';
    delete $('v-zona').dataset.auto;
    ubicada = null;   // se vuelve a ubicar la dirección: llena la zona si está vacía
    $('v-cuadrilla').value = v.cuadrilla || '';
    $('v-corregido').value = v.fechaCorregido || '';
    $('v-barrido').checked = v.barrido != null ? !!v.barrido : hablaDeBarrido(p.queja);
    $('v-mallas').checked = !!v.mallas;
    $('v-cobro').checked = v.cobro != null ? !!v.cobro : hablaDeCobro(p.queja);
    $('v-obs').value = v.observacion || '';
    $('v-precoodes').value = v.respuestaPrecoodes || '';
    $('v-desenlace').value = v.desenlace || '';
    delete $('v-desenlace').dataset.mano;
    $('respuesta').value = p.respuesta || '';
    ['tr-precoodes', 'tr-grupo', 'tr-poda'].forEach(function (id) { delete $(id).dataset.mano; });
    // Remitido a poda: el mensaje que quedó guardado se muestra tal cual (no se rehace)
    $('tr-poda').value = v.mensajePoda || '';
    if (v.mensajePoda) $('tr-poda').dataset.mano = '1';
    elegidas = {};
    (v.clausulas || []).forEach(function (c) { if (c && c.k) elegidas[c.k] = c; });
    $('contrato-buscar').value = '';
    pintarBusqueda();
    $('btn-eliminar').hidden = !actual || esAjeno(actual);
    if (esAjeno(actual)) toast(SOLO_SUYO + ' Aquí lo puede ver y copiar.');
    $('ocr').hidden = true;
    yaLeido = '';
    automaticos = {};
    if (!$('vista-lista').hidden) posLista = window.scrollY;
    $('vista-lista').hidden = true;
    $('vista-pqr').hidden = false;
    window.scrollTo(0, 0);
    actualizar();
}
function cerrarPqr() {
    nuevoTurno();
    $('vista-pqr').hidden = true;
    $('vista-lista').hidden = false;
    pintarLista();
    pintarBorradores();
    window.scrollTo(0, posLista);   // donde estaba en la lista
}

function marcarResultado(r) {
    $('resultados').querySelectorAll('[data-r]').forEach(function (b) { b.setAttribute('aria-checked', b.dataset.r === r); });
    document.querySelectorAll('[data-si]').forEach(function (el) { el.hidden = el.dataset.si.split(' ').indexOf(r) === -1; });
}
var ES_PODA = /^(arbol|residuospoda)$/;
function resultado() { var b = $('resultados').querySelector('[aria-checked="true"]'); return b ? b.dataset.r : 'ejecutado'; }

function datos() {
    return {
        id: $('f-id').value.trim(), direccion: $('f-direccion').value.trim(), barrio: $('f-barrio').value.trim(),
        resultado: resultado(), fechaCorte: $('v-corte').value, fechaVisita: $('v-visita').value, fechaProxima: $('v-proxima').value,
        cuadrilla: $('v-cuadrilla').value.trim(), fechaCorregido: $('v-corregido').value, barrido: $('v-barrido').checked, mallas: $('v-mallas').checked,
        telefono: $('f-telefono').value.trim(),
        contacto: $('v-contacto').value, cobro: $('v-cobro').checked, area: $('v-area').value.trim(), observacion: $('v-obs').value.trim(),
        // Daño trasladado: lo que contestó Precoodes y cómo terminó
        respuestaPrecoodes: $('v-precoodes').value.trim(), desenlace: $('v-desenlace').value,
        // Poda de árboles o sus residuos: el aviso al grupo, como constancia de que se remitió al equipo de poda
        mensajePoda: ES_PODA.test(resultado()) ? $('tr-poda').value.trim() : '',
        clausulas: Object.keys(elegidas).map(function (k) { return elegidas[k]; }),
        // Para el Excel de seguimiento: la zona EMV y el día en que se respondió o se trasladó (lo pone guardar)
        zona: $('v-zona').value.trim(), fechaCierre: (actual && actual.visita && actual.visita.fechaCierre) || cierreBorrador,
    };
}
// ¿Ya hay otro PQR guardado con ese ID? En uno nuevo no se sigue: se avisa y se ofrece abrir el guardado.
// Abriendo uno ya guardado se puede gestionar y responder igual; solo se avisa del otro (para borrarlo si sobra)
function repetido() {
    var id = $('f-id').value.replace(/\D/g, '');
    return id ? pqrs.find(function (p) { return String(p.radicado || '').replace(/\D/g, '') === id && (!actual || p.id !== actual.id); }) || null : null;
}
function revisarRepetido() {
    var p = repetido(), bloquea = !!p && !actual;
    if (!p && yaLeido) { $('ya-existe').hidden = false; $('ya-existe').innerHTML = yaLeido; $('vista-pqr').classList.remove('duplicado'); return null; }
    $('ya-existe').hidden = !p;
    $('vista-pqr').classList.toggle('duplicado', bloquea);
    if (p) $('ya-existe').innerHTML = '⚠ <b>El ID ' + esc(p.radicado) + (bloquea ? ' ya se encuentra guardado</b>' : ' está guardado dos veces</b>') +
        (cerrado(p) ? ' (el otro ya está respondido)' : '') + (p.nombre && bloquea ? ' (' + esc(p.nombre) + ')' : '') +
        (bloquea ? '. No se puede registrar otra vez.' : '. Puede seguir con este y borrar el que sobra.') +
        '<button type="button" class="secundario pequeno" data-abrir-repetido="' + esc(p.id) + '">' + (bloquea ? 'Abrir el guardado' : 'Abrir el otro') + '</button>';
    return bloquea ? p : null;
}

var propuestas = [];
// El cuadro de la queja muestra todo el texto: crece al pegar, al leer la foto o al abrir uno guardado
function altoQueja() {
    var t = $('texto');
    if (!t || $('vista-pqr').hidden) return;
    t.style.height = 'auto';
    t.style.height = Math.max(t.scrollHeight + t.offsetHeight - t.clientHeight, 220) + 'px';   // con el borde
}
function actualizar() {
    altoQueja();
    revisarRepetido();
    var dir = $('f-direccion').value.trim(), tel = $('f-telefono').value.replace(/\D/g, '');
    $('btn-mapa').hidden = !dir;
    if (dir !== ubicada) { $('btn-mapa').href = 'mapa_rapido.html?q=' + encodeURIComponent(dir); ubicar(dir); }
    $('btn-llamar').hidden = !tel;
    $('btn-llamar').href = 'tel:' + tel;
    $('cobro-auto').textContent = hablaDeCobro($('texto').value) ? '(la queja habla de cobro o factura)' : '';
    pintarTemas();
    // La queja habla de un daño (piedra, vidrio, carro…): se resalta el botón para pasarla a Precoodes
    $('btn-ir-traslado').classList.toggle('pqr-dano', temasDeQueja($('texto').value).some(function (t) { return t.id === 'danos'; }));
    armarTraslado();
    leerDesenlace();
    propuestas = armarRespuestas(datos());
    // La plantilla aprobada por EMVARIAS se ve primero (es la que se envía tal cual)
    $('propuestas').innerHTML = propuestas.map(function (r, i) {
        return '<div class="propuesta' + (r.oficial ? ' oficial' : '') + '"><div class="cab"><b>' + (r.oficial ? '✅ ' : '') + esc(r.titulo) + '</b>' +
            '<button type="button" class="secundario pequeno" data-copiar="' + i + '">📋 Copiar</button>' +
            '<button type="button" class="primario pequeno" data-usar="' + i + '">Usar esta</button></div>' +
            '<p>' + esc(r.texto).replace(/\[[^\]\n]{1,60}\]/g, '<mark class="pqr-hueco">$&</mark>').replace(/\n/g, '<br>') + '</p></div>';
    }).join('');
    pintarRevision();
}

// ---------- Antes de responder: datos que faltan y fechas que no pueden ser (validar.js) ----------
// Arriba de las propuestas: en rojo lo que impide responder, en naranja lo que conviene revisar; cada línea lleva al cuadro
// La fecha del PQR va solo a la revisión (no a datos(), que es lo que se guarda de la visita)
function revision() { return revisarRespuesta(Object.assign({}, datos(), { fechaPqr: $('f-fecha').value }), propuestas, $('respuesta').value, hoy()); }
function pintarRevision() {
    var r = revision(), caja = $('pqr-revision');
    document.querySelectorAll('.pqr-falta').forEach(function (el) { el.classList.remove('pqr-falta'); });
    r.errores.forEach(function (e) { if ($(e.campo)) $(e.campo).classList.add('pqr-falta'); });
    caja.hidden = !r.errores.length && !r.avisos.length;
    caja.innerHTML = (r.errores.length ? '<b>Para responder falta:</b>' : '') +
        r.errores.map(function (e) { return '<button type="button" class="pqr-rev-error" data-ir="' + esc(e.campo) + '">⛔ ' + esc(e.texto) + '</button>'; }).join('') +
        r.avisos.map(function (e) { return '<button type="button" class="pqr-rev-aviso" data-ir="' + esc(e.campo) + '">⚠ ' + esc(e.texto) + '</button>'; }).join('');
    return r;
}
// Lleva el cursor al cuadro que hay que llenar
function irA(campo) {
    var el = $(campo);
    if (!el) return;
    el.scrollIntoView({ block: 'center' });
    el.focus();
}
// No se usa ni se copia un texto con espacios sin llenar: dice qué falta y lleva al cuadro
function bloqueaHuecos(texto) {
    var h = huecosDe(texto);
    if (!h.length) return false;
    var r = pintarRevision(), e = r.errores.find(function (x) { return x.campo !== 'respuesta'; }) || r.errores[0];
    toast('La respuesta tiene ' + h.join(', ') + ' sin llenar. ' + (e ? e.texto : 'Llene el dato antes de usarla.'));
    if (e) irA(e.campo);
    return true;
}

// Lo que contestó Precoodes -> cómo terminó (si no se eligió a mano)
function leerDesenlace() {
    var sel = $('v-desenlace'), d = desenlaceDe($('v-precoodes').value);
    if (!sel.dataset.mano && d) sel.value = d;
    $('desenlace-auto').textContent = d && sel.value === d && !sel.dataset.mano ? '(reconocido en lo que respondieron)' :
        $('v-precoodes').value.trim() && !d ? '(no se reconoció: elíjalo)' : '';
}

// ---------- Daño durante el corte: pasar el caso a Precoodes ----------
// Dos mensajes para WhatsApp: el caso completo al grupo «PQR corte césped Precoodes» y el aviso al grupo propio.
// Se rehacen con los datos hasta que se cambien a mano
function armarTraslado() {
    var id = $('f-id').value.trim(), barrio = $('f-barrio').value.trim(), obs = $('v-obs').value.trim();
    // Sin visita no se dice que se verificó la afectación
    var visita = $('v-contacto').value === 'sinvisita' ? '' : $('v-visita').value;
    var queja = $('texto').value.trim().replace(/\s+/g, ' ');
    var dir = [$('f-direccion').value.trim(), barrio].filter(Boolean).join(', ');
    var textos = {
        'tr-precoodes': ['🚨 *Traslado de PQR: daño durante el corte de césped*',
            '*ID:* ' + (id || 's/n') + ($('f-fecha').value ? ' · ' + fechaLarga($('f-fecha').value) : ''),
            '*Usuario:* ' + [$('f-nombre').value.trim(), $('f-telefono').value.trim()].filter(Boolean).join(' · '),
            '*Dirección:* ' + [$('f-direccion').value.trim(), barrio].filter(Boolean).join(' · '),
            '*Queja:* ' + (queja.length > 600 ? queja.slice(0, 600) + '…' : queja),
            visita || obs ? (visita ? '*Visita del ' + fechaLarga(visita) + ':* ' : '*Observación:* ') + (obs || 'se verificó la afectación reportada.') : '',
            '', 'Quedan a cargo de la gestión con el usuario (verificación, arreglo o pago de los daños). Por favor informen cuando quede resuelto, con el soporte.']
            .filter(function (l, i, a) { return l || a[i - 1]; }).join('\n'),
        'tr-grupo': '📌 *PQR ' + (id || 's/n') + '*' + (barrio ? ' (' + barrio + ')' : '') + ': daño durante el corte. Se trasladó el ' + fechaLarga(hoy()) +
            ' al grupo *PQR corte césped Precoodes*, quienes siguen con la gestión.',
        // Poda: se remite al equipo de poda porque la queja llegó por error al corte de césped
        'tr-poda': '📌 *PQR ' + (id || 's/n') + '*' + (dir ? ' (' + dir + ')' : '') + '\n\n' +
            'Se remite la queja al equipo de poda de árboles. Por la descripción de la queja y lo verificado en campo' + (visita ? ' el ' + fechaCorta(visita) : '') +
            ', se evidencia que fue asignada por error al servicio de corte de césped: ' +
            (resultado() === 'residuospoda' ? 'los residuos acumulados corresponden a una poda de árboles y no a la operación de corte de césped.'
                : 'lo solicitado corresponde a la poda o tala de árboles, que no hace parte del corte de césped.'),
    };
    Object.keys(textos).forEach(function (k) {
        if (!$(k).dataset.mano) $(k).value = textos[k];
        document.querySelector('[data-tr-whatsapp="' + k + '"]').href = 'https://wa.me/?text=' + encodeURIComponent($(k).value);
    });
}

// ---------- Dónde queda: coordenadas de la dirección y zona EMV ----------
// La dirección se ubica como en el mapa rápido (cruces guardados, public/js/direcciones.js) y la zona sale de la capa
// "Zonas EMV" del mapa (data/rapido/capa_zonas.js). "Ver en el mapa" abre el mapa con el pin en esas coordenadas.
var MEDELLIN = [6.15, -75.75, 6.38, -75.47];   // sur, oeste, norte, este (con los corregimientos)
var zonas = null, ubicada = null;
function cargarZonas() {
    if (zonas) return zonas;
    zonas = new Promise(function (listo) {
        window.cargarCapa = function (k, d) { listo(d.items); };
        var s = document.createElement('script');
        s.src = 'data/rapido/capa_zonas.js';
        s.onerror = function () { zonas = null; listo([]); };
        document.head.appendChild(s);
    });
    return zonas;
}
// Puntos guardados como diferencias en millonésimas: [lng, lat, dlng, dlat, …] -> [[lat, lng], …]
function decodificar(p) {
    var out = [], x = 0, y = 0;
    for (var i = 0; i < p.length; i += 2) { x += p[i]; y += p[i + 1]; out.push([y / 1e6, x / 1e6]); }
    return out;
}
function dentro(pol, ll) {
    var adentro = false;
    pol.forEach(function (plano) {
        var a = decodificar(plano);
        for (var i = 0, j = a.length - 1; i < a.length; j = i++) {
            if ((a[i][0] > ll.lat) !== (a[j][0] > ll.lat) && ll.lng < (a[j][1] - a[i][1]) * (ll.lat - a[i][0]) / (a[j][0] - a[i][0]) + a[i][1]) adentro = !adentro;
        }
    });
    return adentro;
}
// Nombre de la zona EMV ("Zona 6") donde cae el punto, '' si queda fuera. g: los polígonos de la zona, cada uno con sus anillos
function zonaEn(capa, c) {
    return capa.filter(function (x) { return (x.g || []).some(function (pol) { return dentro(pol, c); }); }).map(function (x) { return x.n; })[0] || '';
}
// Zona de los PQR de la lista que no la tienen guardada (los registrados antes de llevarla): se ubica la dirección como en el
// formulario (queda guardada en el equipo, la segunda vez es inmediato). -> { id del PQR: zona }
async function zonasDe(lista, avisar) {
    var out = {}, faltan = lista.filter(function (p) { return !(p.visita || {}).zona && p.direccion; });
    if (!faltan.length) return out;
    var capa = await cargarZonas();
    for (var i = 0; i < faltan.length; i++) {
        var p = faltan[i], d = window.leerDireccion && window.leerDireccion(p.direccion), c = null;
        avisar('Ubicando ' + (i + 1) + ' de ' + faltan.length + ' para la zona…');
        var escrito = puntoEscrito(p.direccion);
        if (escrito) { out[p.id] = zonaEn(capa, escrito); continue; }
        if (!d || d.incompleta) continue;
        try { c = await window.ubicarDireccion(d, MEDELLIN); } catch (e) {}
        if (c) out[p.id] = zonaEn(capa, c);
    }
    return out;
}
// 6.280011, -75.592423 · 6.2751N 75.5737W · enlace de Google Maps. null si es una dirección de vías.
function puntoEscrito(dir) {
    var c = dir && window.leerCoordenadas && window.leerCoordenadas(dir);
    if (!c || !isFinite(c.lat) || Math.abs(c.lat) > 90 || Math.abs(c.lng) > 180) return null;
    return c;
}
function pintarPunto(dir, c, capa, texto, aprox) {
    if (ubicada !== dir) return;
    var z = zonaEn(capa, c);
    var ll = c.lat.toFixed(6) + ',' + c.lng.toFixed(6);
    $('ubicacion').innerHTML = '📍 <b>' + esc(z || 'Fuera de las zonas EMV') + '</b> · ' + esc(texto) + ' · <span class="sub">ubicación ' + esc(aprox) + ' (' + ll + ')</span>';
    $('btn-mapa').href = 'mapa_rapido.html?ll=' + ll;
    // La zona del formulario se llena sola (solo el número); lo que se escribió a mano se respeta
    var zona = $('v-zona');
    if (z && (!zona.value || zona.dataset.auto)) { zona.value = z.replace(/^zona\s*/i, ''); zona.dataset.auto = '1'; }
    avisarCercanos(dir, c);
}
// PQR a menos de 100 m. Las demás direcciones se ubican solo con las placas guardadas en la app: no se consulta nada afuera
function avisarCercanos(dir, c) {
    pqrCercanos(c, dir, actual ? actual.id : '', pqrs, {
        leer: function (t) { return window.leerDireccion ? window.leerDireccion(t) : null; }, coords: puntoEscrito, hoy: hoy(),
        ubicar: function (d) { return window.placasOficiales ? window.placasOficiales.buscar(d).then(function (o) { return o && o.punto; }) : null; },
    }).then(function (l) {
        if (ubicada !== dir || !l.length) return;
        var viejo = $('ubicacion').querySelector('.cercanos');
        if (viejo) viejo.remove();
        $('ubicacion').insertAdjacentHTML('beforeend', '<div class="cercanos"><b>⚠ Hay ' + l.length + ' PQR a menos de 100 m</b> <span class="sub">(últimos 4 meses). Puede ser el mismo caso.</span><div class="cercanos-lista">' +
            l.slice(0, 5).map(function (x) { return '<button type="button" class="secundario pequeno" data-cercano="' + esc(x.p.id) + '">ID ' + esc(x.p.radicado || 'sin número') + ' · a ' + x.m + ' m</button>'; }).join('') +
            (l.length > 5 ? '<span class="sub">y ' + (l.length - 5) + ' más</span>' : '') + '</div></div>');
    }, function () { /* es solo un aviso */ });
}
function ubicar(dir) {
    ubicada = dir;
    var caja = $('ubicacion'), escrito = puntoEscrito(dir);
    if (escrito) {
        var ll = escrito.lat.toFixed(6) + ',' + escrito.lng.toFixed(6);
        $('btn-mapa').href = 'mapa_rapido.html?ll=' + ll;
        caja.hidden = false;
        caja.textContent = '📍 Buscando la zona de ' + ll + '…';
        cargarZonas().then(function (capa) {
            pintarPunto(dir, escrito, capa, ll, escrito.corregida ? 'por coordenadas, ' + escrito.corregida : 'por coordenadas');
        }, function () {
            if (ubicada === dir) caja.textContent = '📍 Coordenadas ' + ll + '. No se pudo saber la zona (sin conexión). «Ver en el mapa» abre el pin.';
        });
        return;
    }
    var d = dir && window.leerDireccion && window.leerDireccion(dir);
    if (!d || d.incompleta) { caja.hidden = !dir; caja.textContent = dir ? '📍 No se reconoce la dirección: escriba la vía, el cruce y la placa (CR 38 # 91 83) o las coordenadas (6.2800, -75.5924).' : ''; return; }
    caja.hidden = false;
    caja.textContent = '📍 Buscando ' + d.texto + '…';
    Promise.all([window.ubicarDireccion(d, MEDELLIN, null, function (t) { caja.textContent = '📍 ' + t; }), cargarZonas()]).then(function (r) {
        if (ubicada !== dir) return;   // ya cambiaron la dirección
        var c = r[0];
        if (!c) { caja.textContent = '📍 No se encontró ' + d.texto + ' en el mapa. Revise la vía y el cruce.'; return; }
        pintarPunto(dir, c, r[1], d.texto, c.aprox);
    }, function () {
        if (ubicada === dir) caja.textContent = '📍 No se pudo buscar la dirección (sin conexión). «Ver en el mapa» la busca allá.';
    });
}

// ---------- Contrato: cláusulas según los temas de la queja ----------
function aplanar(secciones) {
    var out = [];
    secciones.filter(function (s) { return s.tipo !== 'meta' && s.id !== 'app'; }).forEach(function (s) {
        (s.items || []).forEach(function (it, i) { out.push({ k: s.id + ':' + i, sec: s.titulo, clave: it.clave || '', t: it.t || '', ref: it.ref || '' }); });
    });
    return out;
}
async function cargarContrato(permisos) {
    if (!permisos || !permisos.contrato) { contrato = null; return pintarTemas(); }
    var res = await supabase.from('contrato_secciones').select('id, orden, icono, titulo, tipo, items').order('orden');
    var secciones = res.error ? null : res.data;
    if (secciones) try { localStorage.setItem(CACHE_CONTRATO, JSON.stringify(secciones)); } catch (e) {}
    else try { secciones = JSON.parse(localStorage.getItem(CACHE_CONTRATO)); } catch (e) {}
    contrato = secciones && secciones.length ? aplanar(secciones) : null;
    pintarTemas();
}
function clausula(c) {
    return '<label class="clausula"><input type="checkbox" data-clausula="' + esc(c.k) + '"' + (elegidas[c.k] ? ' checked' : '') + '>' +
        '<span>' + (c.clave ? '<b>' + esc(c.clave) + ':</b> ' : '') + esc(c.t) + '<span class="ref">' + esc(c.sec) + (c.ref ? ' · ' + esc(c.ref) : '') + '</span></span></label>';
}
function pintarTemas() {
    var caja = $('contrato-temas');
    $('contrato-buscar').hidden = !contrato;
    if (!contrato) {
        caja.innerHTML = '<p class="sub">🔒 Para ver las cláusulas necesita el permiso del contrato (pídaselo al administrador).</p>';
        return;
    }
    var temas = temasDeQueja($('texto').value), vistas = {}, res = resultado();
    var html = temas.map(function (t) {
        var items = contrato.filter(function (c) { return t.clausula.test(c.clave + ' ' + c.t); });
        if (!items.length) return '';
        items.forEach(function (c) { vistas[c.k] = 1; });
        return '<div class="tema"><h3>' + esc(t.titulo) +
            (t.sugerencia && res !== t.sugerencia ? '<button type="button" class="secundario sugerir" data-sugerir="' + t.sugerencia + '">Marcar «' + esc(RESULTADOS[t.sugerencia]) + '»</button>' : '') +
            '</h3>' + items.map(clausula).join('') + '</div>';
    }).join('');
    // Elegidas en la búsqueda (o en un tema que ya no aparece): siguen a la vista para poder quitarlas
    var otras = Object.keys(elegidas).filter(function (k) { return !vistas[k]; }).map(function (k) {
        return contrato.find(function (c) { return c.k === k; }) || { k: k, sec: 'Contrato', clave: '', t: elegidas[k].t, ref: elegidas[k].ref };
    });
    if (otras.length) html += '<div class="tema"><h3>Elegidas</h3>' + otras.map(clausula).join('') + '</div>';
    caja.innerHTML = html || '<p class="sub">La queja no menciona un tema que el contrato trate de forma directa. Busque abajo la cláusula que necesite.</p>';
}
function pintarBusqueda() {
    var q = plano($('contrato-buscar').value.trim());
    if (!contrato || q.length < 3) { $('contrato-busqueda').innerHTML = ''; return; }
    var hallados = contrato.filter(function (c) { return plano(c.sec + ' ' + c.clave + ' ' + c.t + ' ' + c.ref).indexOf(q) >= 0; });
    $('contrato-busqueda').innerHTML = hallados.length
        ? hallados.slice(0, 10).map(clausula).join('') + (hallados.length > 10 ? '<p class="sub">… y ' + (hallados.length - 10) + ' más: escriba algo más preciso.</p>' : '')
        : '<p class="sub">Nada con «' + esc($('contrato-buscar').value.trim()) + '» en el contrato.</p>';
}
function elegirClausula(k, si) {
    var c = contrato && contrato.find(function (x) { return x.k === k; });
    if (si && c) elegidas[k] = { k: k, t: c.t, ref: c.ref };
    else delete elegidas[k];
    // La misma cláusula puede estar en un tema y en la búsqueda: las dos casillas iguales
    document.querySelectorAll('[data-clausula="' + k + '"]').forEach(function (x) { x.checked = !!elegidas[k]; });
}

// Texto de la queja -> campos (cada vez que cambia el texto; después se pueden corregir a mano)
// En un PQR nuevo, si la queja leída (foto o texto pegado) es de un ID ya guardado no se copia nada: queda solo el
// aviso y el formulario limpio para leer la siguiente. -> false si era repetida
// escribiendo: se corrige la queja a mano; en un PQR ya guardado eso no toca los demás campos (campos.js)
var automaticos = {};   // lo que se llenó solo con el texto: sigue al texto mientras no se corrija a mano
var yaLeido = '';   // ID de la última queja repetida, para que el aviso no se borre al limpiar
function leerTexto(escribiendo) {
    var r = leerPqr($('texto').value);
    yaLeido = '';
    var ya = !actual && r.id && pqrs.find(function (p) { return String(p.radicado || '').replace(/\D/g, '') === r.id; });
    if (ya) {
        yaLeido = '⚠ <b>El ID ' + esc(ya.radicado) + ' ya existe</b>' + (cerrado(ya) ? ' y ya está respondido' : '') +
            '. No se copió: lea o pegue la siguiente queja.' +
            '<button type="button" class="secundario pequeno" data-abrir-repetido="' + esc(ya.id) + '">Abrir el guardado</button>';
        $('texto').value = '';
        Object.keys(CAMPOS).forEach(function (id) { $(id).value = ''; });
        automaticos = {};
        actualizar();
        programarBorrador();
        return false;
    }
    var ids = { id: 'f-id', fecha: 'f-fecha', nombre: 'f-nombre', telefono: 'f-telefono', direccion: 'f-direccion', barrio: 'f-barrio' }, hay = {};
    Object.keys(ids).forEach(function (k) { hay[k] = $(ids[k]).value; });
    var q = camposDe(r, hay, automaticos, { guardado: !!actual, escribiendo: !!escribiendo });
    automaticos = q.automaticos;
    Object.keys(ids).forEach(function (k) { if (q.valores[k] !== hay[k]) $(ids[k]).value = q.valores[k]; });
    if (!actual || !escribiendo) {
        $('v-cobro').checked = hablaDeCobro(r.queja);
        $('v-barrido').checked = hablaDeBarrido(r.queja);
    }
    actualizar();
    programarBorrador();
    return true;
}

// ---------- Foto: OCR en español (Tesseract, se descarga la primera vez) ----------
function cargarScript(src) {
    return new Promise(function (ok, mal) { var s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = mal; document.head.appendChild(s); });
}
// Pantallazos pequeños (letra de 12 px): el lector confunde "85" con "65". Al doble de tamaño los lee bien (probado
// con pantallazos del sistema de PQR; más grande o en blanco y negro sale peor). Las fotos grandes quedan como vienen
function agrandar(file) {
    return new Promise(function (ok) {
        var img = new Image(), url = URL.createObjectURL(file);
        img.onload = function () {
            URL.revokeObjectURL(url);
            if (img.naturalWidth >= 1400) return ok(file);
            var f = 2;
            var cv = document.createElement('canvas'), ctx = cv.getContext('2d');
            cv.width = Math.round(img.naturalWidth * f); cv.height = Math.round(img.naturalHeight * f);
            ctx.imageSmoothingQuality = 'high';
            ctx.drawImage(img, 0, 0, cv.width, cv.height);
            ok(cv);
        };
        img.onerror = function () { URL.revokeObjectURL(url); ok(file); };
        img.src = url;
    });
}
async function leerFoto(file) {
    var aviso = $('ocr'), vez = turno;
    aviso.hidden = false;
    aviso.textContent = 'Leyendo la foto… (la primera vez descarga el lector, puede tardar)';
    $('btn-foto').disabled = true;
    var worker = null;
    try {
        if (!window.Tesseract) await cargarScript('https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js');
        worker = await window.Tesseract.createWorker('spa');
        var r = await worker.recognize(await agrandar(file));
        if (vez !== turno) return;   // ya se abrió otro PQR o se volvió a la lista
        var texto = r.data.text.split('\n').map(function (l) { return l.trim(); }).filter(Boolean).join('\n');
        if (!texto) throw new Error('No se encontró texto en la foto.');
        $('texto').value = texto;
        if (leerTexto()) aviso.textContent = '✓ Foto leída. Revise los datos: el lector a veces cambia letras o números.';
        else aviso.hidden = true;   // repetida: lo dice el aviso rojo
    } catch (e) {
        if (vez === turno) aviso.textContent = 'No se pudo leer la foto (' + textoError(e) + '). Copie el texto y péguelo.';
    } finally {
        if (worker) worker.terminate();
        if (vez === turno) { $('btn-foto').disabled = false; $('foto').value = ''; }
    }
}

// ---------- Varias fotos: un PQR por foto (src/pqr/lote.js) ----------
// Se leen una por una con el mismo lector; cada una sale como fila para revisar y se guardan juntas las nuevas.
// Al cerrar la ventana se borra todo lo leído; si se cierra leyendo, se deja de leer (vez cambia)
var lote = [], loteVez = 0, loteLeyendo = false;
var LOTE_CAMPOS = [['id', 'ID', 'numeric'], ['fecha', 'FECHA', 'date'], ['nombre', 'NOMBRE'], ['telefono', 'TELÉFONO', 'tel'], ['direccion', 'DIRECCIÓN'], ['barrio', 'BARRIO']];
var LOTE_MARCA = { nuevo: ['✓ Nuevo', 'ok'], sinid: ['Sin ID', 'revisar'], existe: ['Ya guardado', 'mal'], repetida: ['Repetida', 'mal'], error: ['No se leyó', 'mal'], leyendo: ['Leyendo…', ''] };
function abrirVarias(files) {
    var d = $('dlg-varias');
    if (!d.open) d.showModal();
    if (files && files.length) leerVarias(files);
}
function limpiarVarias() {
    loteVez++;
    loteLeyendo = false;
    $('va-elegir').disabled = false;
    lote.forEach(function (it) { if (it.url) URL.revokeObjectURL(it.url); });
    lote = [];
    $('va-lista').innerHTML = '';
    $('va-estado').hidden = true; $('va-estado').textContent = '';
    $('va-cuentas').hidden = true;
    $('va-solo-caja').hidden = true;
    $('va-fotos').value = '';
    $('va-guardar').disabled = true;
    $('va-guardar').textContent = 'Guardar los nuevos';
}
function filaVarias(it, i) {
    var campos = LOTE_CAMPOS.map(function (c) {
        return '<label class="campo">' + c[1] + ' <input data-campo="' + c[0] + '"' + (c[2] === 'date' ? ' type="date"' : c[2] ? ' inputmode="' + c[2] + '"' : '') +
            ' value="' + esc(it.campos[c[0]] || '') + '"></label>';
    }).join('');
    return '<div class="va-item" data-i="' + i + '">' +
        '<img class="va-mini" src="' + esc(it.url) + '" alt="Foto ' + (i + 1) + '">' +
        '<div class="va-datos">' +
        '<div class="va-cab"><label class="va-marcar"><input type="checkbox" data-guardar> <b>Foto ' + (i + 1) + '</b> <span class="sub">' + esc(it.nombre) + '</span></label>' +
        '<span class="va-marca"></span></div>' +
        '<div class="va-nota"></div>' +
        (it.error ? '' : '<div class="va-rejilla">' + campos + '</div>' +
            '<details class="va-texto"><summary>Texto leído</summary><textarea rows="5" data-texto>' + esc(it.texto) + '</textarea></details>') +
        '</div></div>';
}
// Vuelve a mirar todo el lote (después de leer una foto o de corregir un ID) y pinta estados, notas y cuentas
function refrescarVarias() {
    var leidos = lote.filter(function (it) { return it.listo; });
    var rev = revisarLote(leidos, pqrs), cuenta = { nuevo: 0, sinid: 0, existe: 0, repetida: 0, error: 0 }, aGuardar = 0, solo = $('va-solo').checked;
    leidos.forEach(function (it, k) {
        var r = rev[k], antes = it.estado;
        it.estado = r.estado; cuenta[r.estado]++;
        if (!sePuedeGuardar(r.estado)) it.guardar = false;
        else if (antes !== r.estado && !it.tocado) it.guardar = r.estado === 'nuevo';
        if (it.guardar) aGuardar++;
        var el = $('va-lista').querySelector('[data-i="' + lote.indexOf(it) + '"]');
        if (!el) return;
        var m = LOTE_MARCA[r.estado], ch = el.querySelector('[data-guardar]');
        el.className = 'va-item ' + m[1];
        el.querySelector('.va-marca').textContent = m[0];
        el.querySelector('.va-marca').className = 'va-marca ' + m[1];
        ch.checked = !!it.guardar; ch.disabled = !sePuedeGuardar(r.estado);
        var nota = r.estado === 'error' ? 'No se pudo leer texto en esta foto' + (it.error ? ' (' + esc(it.error) + ')' : '') + '. Regístrela con + Nuevo PQR y Pegar texto.'
            : r.estado === 'existe' ? 'El ID ' + esc(r.ya.radicado) + ' ya está guardado' + (cerrado(r.ya) ? ' y respondido' : '') + '. No se guarda otra vez. ' +
                '<button type="button" class="secundario pequeno" data-va-abrir="' + esc(r.ya.id) + '">Abrir el guardado</button>'
            : r.estado === 'repetida' ? 'Es el mismo ID de la foto ' + r.de + '. No se guarda dos veces.'
            : r.estado === 'sinid' ? 'No se leyó el ID: escríbalo arriba. Si de verdad no tiene, marque la casilla para guardarla así.' : '';
        if (sePuedeGuardar(r.estado) && r.faltan.length) nota += (nota ? ' ' : '') + 'Revise: no se leyó ' + r.faltan.join(', ') + '.';
        el.querySelector('.va-nota').innerHTML = nota;
        el.querySelector('.va-nota').hidden = !nota;
        el.hidden = solo && r.estado === 'nuevo' && !r.faltan.length;
    });
    var n = function (k, uno, varios) { return cuenta[k] + ' ' + (cuenta[k] === 1 ? uno : varios); };
    var partes = [lote.length + (lote.length === 1 ? ' foto' : ' fotos'), '<b class="ok">' + n('nuevo', 'nueva', 'nuevas') + '</b>'];
    if (cuenta.existe) partes.push('<b class="mal">' + n('existe', 'ya guardada', 'ya guardadas') + '</b>');
    if (cuenta.repetida) partes.push('<b class="mal">' + n('repetida', 'repetida', 'repetidas') + '</b>');
    if (cuenta.sinid) partes.push('<b class="revisar">' + cuenta.sinid + ' sin ID</b>');
    if (cuenta.error) partes.push('<b class="mal">' + cuenta.error + ' sin leer</b>');
    $('va-cuentas').innerHTML = partes.join(' · ');
    $('va-cuentas').hidden = !lote.length;
    $('va-solo-caja').hidden = lote.length < 2;
    $('va-guardar').disabled = loteLeyendo || !aGuardar;
    $('va-guardar').textContent = aGuardar ? 'Guardar ' + aGuardar + ' PQR' : 'Guardar los nuevos';
}
async function leerVarias(files) {
    limpiarVarias();
    var vez = loteVez, estado = $('va-estado'), worker = null;
    lote = Array.prototype.map.call(files, function (f) { return { file: f, nombre: f.name, url: URL.createObjectURL(f), texto: '', campos: {}, listo: false }; });
    loteLeyendo = true;
    $('va-elegir').disabled = true;
    estado.hidden = false;
    estado.textContent = 'Preparando el lector… (la primera vez lo descarga, puede tardar)';
    refrescarVarias();
    try {
        if (!window.Tesseract) await cargarScript('https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js');
        if (vez !== loteVez) return;
        worker = await window.Tesseract.createWorker('spa');
        for (var i = 0; i < lote.length; i++) {
            if (vez !== loteVez) return;   // se cerró la ventana o se eligieron otras
            var it = lote[i];
            estado.textContent = 'Leyendo foto ' + (i + 1) + ' de ' + lote.length + '…';
            try {
                var r = await worker.recognize(await agrandar(it.file));
                var texto = r.data.text.split('\n').map(function (l) { return l.trim(); }).filter(Boolean).join('\n');
                if (!texto) it.error = 'no tiene texto';
                else { var c = camposDeTexto(texto); it.texto = c.texto; it.campos = c.campos; }
            } catch (e) { it.error = textoError(e); }
            if (vez !== loteVez) return;
            it.listo = true;
            $('va-lista').insertAdjacentHTML('beforeend', filaVarias(it, i));
            refrescarVarias();
        }
        estado.textContent = '✓ Listo: ' + lote.length + (lote.length === 1 ? ' foto leída' : ' fotos leídas') + '. Revise los datos: el lector a veces cambia letras o números.';
    } catch (e) {
        if (vez === loteVez) estado.textContent = 'No se pudo preparar el lector (' + textoError(e) + '). Intente de nuevo.';
    } finally {
        if (worker) worker.terminate();
        if (vez === loteVez) { loteLeyendo = false; $('va-elegir').disabled = false; refrescarVarias(); }
    }
}
async function guardarVarias() {
    refrescarVarias();   // con la lista más reciente: si alguien guardó uno de estos mientras tanto, ya no se guarda
    var elegidos = lote.filter(function (it) { return it.listo && it.guardar && sePuedeGuardar(it.estado); });
    if (!elegidos.length) return toast('No hay PQR nuevos marcados para guardar.');
    var b = $('va-guardar'), ahora = new Date().toISOString();
    b.disabled = true; b.textContent = 'Guardando…';
    // ignoreDuplicates: el que ya llegó en un intento anterior se salta y no vuelve en la respuesta
    var res = await supabase.from('pqrs').upsert(filasDeLote(elegidos, ahora, function () { return crypto.randomUUID(); }), { onConflict: 'id', ignoreDuplicates: true }).select();
    if (res.error) { refrescarVarias(); return toast('No se guardaron: ' + textoError(res.error) + '.'); }
    pqrs = res.data.concat(pqrs);
    try { localStorage.setItem(CACHE, JSON.stringify(pqrs)); } catch (e) {}
    $('dlg-varias').close();
    // Si se abrió desde un PQR nuevo todavía vacío, se vuelve a la lista para ver los guardados
    if (!$('vista-pqr').hidden && !actual && !$('texto').value.trim()) cerrarPqr(); else pintarLista();
    if (res.data.length < elegidos.length) cargar();
    toast('✓ ' + elegidos.length + (elegidos.length === 1 ? ' PQR guardado' : ' PQR guardados') + ' como abiertos.');
}
function iniciarVarias() {
    var d = $('dlg-varias');
    $('btn-varias').onclick = function () { abrirVarias(); };
    $('va-elegir').onclick = function () { $('va-fotos').click(); };
    $('va-fotos').onchange = function () { if (this.files.length) leerVarias(this.files); };
    $('va-cerrar').onclick = $('va-x').onclick = function () { d.close(); };
    d.addEventListener('click', function (ev) { if (ev.target === d) d.close(); });   // tocar afuera
    d.addEventListener('close', limpiarVarias);
    $('va-guardar').onclick = guardarVarias;
    $('va-solo').onchange = refrescarVarias;
    $('va-lista').addEventListener('input', function (ev) {
        var el = ev.target.closest('[data-i]'), it = el && lote[+el.dataset.i];
        if (!it) return;
        if (ev.target.dataset.campo) { it.campos[ev.target.dataset.campo] = ev.target.value; if (ev.target.dataset.campo === 'id') refrescarVarias(); }
        if (ev.target.hasAttribute('data-texto')) it.texto = ev.target.value;
    });
    $('va-lista').addEventListener('change', function (ev) {
        var el = ev.target.closest('[data-i]'), it = el && lote[+el.dataset.i];
        if (it && ev.target.hasAttribute('data-guardar')) { it.guardar = ev.target.checked; it.tocado = true; refrescarVarias(); }
    });
    $('va-lista').addEventListener('click', function (ev) {
        var b = ev.target.closest('[data-va-abrir]');
        if (!b) return;
        var p = pqrs.find(function (x) { return x.id === b.dataset.vaAbrir; });
        d.close();
        if (p) abrir(p);
    });
}

// ---------- Guardar ----------
function fila(estado) {
    return {
        radicado: $('f-id').value.trim(), fecha_pqr: $('f-fecha').value || null, nombre: $('f-nombre').value.trim(),
        telefono: $('f-telefono').value.trim(), direccion: $('f-direccion').value.trim(), barrio: $('f-barrio').value.trim(),
        queja: $('texto').value.trim(), visita: datos(), respuesta: $('respuesta').value.trim(),
        estado: estado || estadoCola || (actual && actual.estado) || 'abierto', actualizado: new Date().toISOString(),
    };
}
async function guardar(estado) {
    if (esAjeno(actual)) return toast(SOLO_SUYO);
    var f = fila(estado);
    if (!f.radicado && !f.direccion && !f.queja) return toast('Escriba o lea la queja antes de guardar.');
    if (revisarRepetido()) return toast('El ID ' + f.radicado + ' ya se encuentra guardado: abra ese PQR.');
    if ((estado === 'respondido' || estado === 'trasladopoda') && !f.respuesta) return toast('Falta la respuesta final: toque «Usar esta» en una propuesta.');
    // Respondido o remitido a poda: sin espacios sin llenar ni fechas imposibles (Guardar a secas deja guardar el borrador)
    if (estado === 'respondido' || estado === 'trasladopoda') {
        var rev = pintarRevision();
        if (rev.errores.length) {
            $('pqr-revision').scrollIntoView({ block: 'center' });
            return toast('No se puede responder todavía: ' + rev.errores[0].texto + (rev.errores.length > 1 ? ' (y ' + (rev.errores.length - 1) + ' más, en rojo arriba de las propuestas)' : ''));
        }
    }
    // El día en que se atendió (FECHA ATENCIÓN del Excel): la primera vez que se responde o se traslada
    if ((estado === 'respondido' || estado === 'trasladado' || estado === 'trasladopoda') && !f.visita.fechaCierre) f.visita.fechaCierre = hoy();
    ['btn-guardar', 'btn-respondido', 'btn-trasladado', 'btn-poda'].forEach(function (id) { $(id).disabled = true; });
    // El id lo pone el equipo: si se corta la señal a la mitad y se repite, la base no lo crea dos veces
    var clave = claveBorrador(), idFila = clave || crypto.randomUUID(), res;
    try {
        res = actual ? await supabase.from('pqrs').update(f).eq('id', actual.id).select().single()
                     : await supabase.from('pqrs').insert(Object.assign({ id: idFila }, f)).select().single();
    } catch (e) { res = { error: e }; }
    ['btn-guardar', 'btn-respondido', 'btn-trasladado', 'btn-poda'].forEach(function (id) { $(id).disabled = false; });
    if (res.error && (esErrorDeRed(res.error) || navigator.onLine === false)) {
        if (!borradores.poner(idFila, f, actual && actual.actualizado, { nuevo: !actual, subir: true })) return toast('No se guardó: no hay señal y este equipo no tiene espacio.');
        if (clave !== idFila) borradores.quitar(clave);
        alAbrir = null;
        toast('📴 Sin señal: quedó en este equipo y se sube solo al volver el internet.');
        return cerrarPqr();
    }
    if (res.error) return toast('No se guardó: ' + textoError(res.error) + '.');
    borradores.quitar(clave);
    alAbrir = null;
    actual = res.data;
    pqrs = [actual].concat(pqrs.filter(function (p) { return p.id !== actual.id; }));
    try { localStorage.setItem(CACHE, JSON.stringify(pqrs)); } catch (e) {}
    $('btn-eliminar').hidden = false;
    toast(estado === 'respondido' ? '✓ PQR respondido y guardado.' : estado === 'trasladado' ? '↪ PQR guardado como trasladado a Precoodes.' :
        estado === 'trasladopoda' ? '↪ PQR guardado como trasladado a poda.' : 'PQR guardado.');
    cerrarPqr();   // vuelve a la lista con el mismo filtro (Todos, Abiertos…)
}
async function eliminar() {
    var p = actual;
    if (!p || !await confirmar('¿Eliminar el PQR ' + (p.radicado || 'sin ID') + '?', p.direccion || '', 'Eliminar PQR') || actual !== p) return;
    if (await borrar(p)) { alAbrir = null; cerrarPqr(); }
}
// El administrador ve los de todos, pero la base solo deja cambiar o borrar a quien lo registró
function esAjeno(p) { return !!(p && p.usuario && usuarioSesion && p.usuario !== usuarioSesion.id); }
var SOLO_SUYO = 'Lo registró otra persona: solo ella lo puede cambiar o borrar.';
// Borra el PQR de la base y de la copia del equipo -> true si se borró
async function borrar(p) {
    var fila = null;
    try { if (await borrarFila(supabase, 'pqrs', p.id, function (f) { fila = f; }) === 'ajeno') { toast(SOLO_SUYO); return false; } }
    catch (e) { toast('No se eliminó: ' + textoError(e) + '.'); return false; }
    pqrs = pqrs.filter(function (x) { return x.id !== p.id; });
    borradores.quitar(p.id);
    pintarBorradores();
    try { localStorage.setItem(CACHE, JSON.stringify(pqrs)); } catch (e) {}
    var txt = 'PQR ' + (p.radicado ? p.radicado + ' ' : '') + 'eliminado.';
    if (!fila) toast(txt);
    else ofrecerDeshacer(txt, async function () {
        var r = await reponerFila(supabase, 'pqrs', fila);
        pqrs = [r].concat(pqrs.filter(function (x) { return x.id !== r.id; }));
        try { localStorage.setItem(CACHE, JSON.stringify(pqrs)); } catch (e) { /* queda en la base */ }
        pintarLista();
        toast('✓ PQR recuperado.');
    });
    return true;
}

// ---------- Llamado de atención a la cuadrilla (llamados.js) ----------
// Salen marcadas las quejas abiertas; la cuadrilla, la que se anotó en la visita si todas dicen la misma
function abrirLlamado() {
    var abiertos = pqrs.filter(function (p) { return !cerrado(p); });
    $('ll-quejas').innerHTML = pqrs.length ? pqrs.map(function (p) {
        return '<label><input type="checkbox" data-ll-pqr="' + esc(p.id) + '"' + (!cerrado(p) ? ' checked' : '') + '> ' +
            esc((p.radicado || 's/n') + ' · ' + ([p.direccion, p.barrio].filter(Boolean).join(', ') || 'sin dirección')) + '</label>';
    }).join('') : '<span class="sub">No hay PQR guardados: el mensaje sale sin barrios.</span>';
    $('ll-puntos').innerHTML = Object.keys(PUNTOS).map(function (k) {
        return '<label><input type="checkbox" data-ll-punto="' + k + '" checked> ' + esc(PUNTOS[k].titulo) + '</label>';
    }).join('');
    var cuads = abiertos.map(function (p) { return String((p.visita || {}).cuadrilla || '').replace(/\D/g, ''); }).filter(Boolean);
    if (cuads.length && cuads.every(function (c) { return c === cuads[0]; })) $('ll-cuadrilla').value = cuads[0];
    armarLlamado();
    $('dlg-llamado').showModal();
}
function armarLlamado() {
    var casos = Array.prototype.map.call($('ll-quejas').querySelectorAll('[data-ll-pqr]:checked'), function (c) {
        var p = pqrs.find(function (x) { return x.id === c.dataset.llPqr; }) || {}, v = p.visita || {};
        return { radicado: p.radicado, direccion: p.direccion, barrio: p.barrio, hallazgo: v.observacion || RESULTADOS[v.resultado] || '' };
    });
    var puntos = Array.prototype.map.call($('ll-puntos').querySelectorAll('[data-ll-punto]:checked'), function (c) { return c.dataset.llPunto; });
    $('ll-texto').value = textoLlamado({ cuadrilla: $('ll-cuadrilla').value.trim(), tipo: $('ll-tipo').value, puntos: puntos, casos: casos });
    enlaceWhatsapp();
}
function enlaceWhatsapp() { $('ll-whatsapp').href = 'https://wa.me/?text=' + encodeURIComponent($('ll-texto').value); }

// ---------- Excel de seguimiento de PQR (src/pqr/excel.js) ----------
// La misma ventana de Subsanaciones: primero la vista previa (iguales columnas, colores y anchos que el archivo); desde ahí
// se copian las filas o se descarga. Lleva los PQR de la lista (con el filtro y la búsqueda).
// INSPECTOR: el nombre de quien registró el PQR (public.perfiles, los lee quien tenga sesión); sin señal, el último que se recibió
var NOMBRES = 'pqr_nombres', nombres = null, usuarioSesion = null;
async function cargarNombres() {
    if (nombres) return nombres;
    var n = {}, res = await supabase.from('perfiles').select('id, nombre');
    if (!res.error) {
        res.data.forEach(function (u) { n[u.id] = u.nombre || ''; });
        nombres = n;
        try { localStorage.setItem(NOMBRES, JSON.stringify(n)); } catch (e) {}
    } else {
        try { n = JSON.parse(localStorage.getItem(NOMBRES)) || {}; } catch (e) {}
        if (usuarioSesion && !n[usuarioSesion.id]) n[usuarioSesion.id] = (usuarioSesion.email || '').split('@')[0];
    }
    return n;
}
var hojasVista = [];
function verHoja(i) {
    $('excel-hojas').querySelectorAll('[data-hoja]').forEach(function (b) { b.setAttribute('aria-selected', +b.dataset.hoja === i); });
    $('excel-vista').innerHTML = htmlHoja(hojasVista[i]);
    $('excel-vista').scrollTo(0, 0);
    aplicarZoom();
}
// Zoom de la vista previa (como el de Excel): − / + de 25 % a 200 %, tocar el % vuelve a 100, "Ajustar" muestra todas
// las columnas a lo ancho; también Ctrl + rueda. Queda guardado en este equipo (el mismo de Subsanaciones).
var zoomXl = 1;
try { zoomXl = Math.min(2, Math.max(0.25, +localStorage.getItem('excel_zoom') || 1)); } catch (e) {}
function aplicarZoom(z) {
    if (z) zoomXl = Math.round(Math.min(2, Math.max(0.25, z)) * 100) / 100;
    var t = $('excel-vista').querySelector('.xl');
    if (t) t.style.zoom = zoomXl;
    $('excel-nivel').textContent = Math.round(zoomXl * 100) + ' %';
    try { localStorage.setItem('excel_zoom', zoomXl); } catch (e) {}
}
// ⤢ / ⤡: ventana a pantalla completa o normal; queda como se dejó
function ampliarExcel(si) {
    $('dlg-excel').classList.toggle('completo', si);
    $('excel-ampliar').textContent = si ? '⤡' : '⤢';
    $('excel-ampliar').title = $('excel-ampliar').ariaLabel = si ? 'Tamaño normal' : 'Pantalla completa';
    try { localStorage.setItem('excel_completo', si ? '1' : ''); } catch (e) {}
}
// Sin ClipboardItem: se selecciona la tabla en la página y se copia (también lleva el formato)
function copiarHtmlViejo(html) {
    var d = document.createElement('div');
    d.innerHTML = html; d.style.position = 'fixed'; d.style.left = '-9999px';
    document.body.appendChild(d);
    var r = document.createRange(); r.selectNodeContents(d);
    var sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(r);
    var ok = false;
    try { ok = document.execCommand('copy'); } catch (e) {}
    sel.removeAllRanges(); d.remove();
    return ok;
}
async function abrirExcel() {
    var lista = visibles(), b = $('btn-excel');
    if (!lista.length) return toast('No hay PQR para exportar.');
    b.disabled = true;
    try {
        var n = await cargarNombres();
        var zonas = await zonasDe(lista, toast);
        hojasVista = [hojaPqr(lista, n, zonas)];
    } catch (e) {
        return toast('No se pudo armar el Excel: ' + (e && e.message || e));
    } finally {
        b.disabled = false;
    }
    $('excel-info').textContent = '· ' + lista.length + ' PQR';
    $('excel-hojas').innerHTML = hojasVista.map(function (h, i) {
        return '<button type="button" role="tab" data-hoja="' + i + '">' + esc(h.nombre) + ' <small>' + h.filas.length + '</small></button>';
    }).join('');
    verHoja(0);
    $('dlg-excel').showModal();
}
function iniciarExcel() {
    $('btn-excel').onclick = abrirExcel;
    $('excel-menos').onclick = function () { aplicarZoom(zoomXl - (zoomXl > 1 ? 0.25 : 0.1)); };
    $('excel-mas').onclick = function () { aplicarZoom(zoomXl + (zoomXl >= 1 ? 0.25 : 0.1)); };
    $('excel-nivel').onclick = function () { aplicarZoom(1); };
    // Ancho de la hoja al 100 %: columna de números (34 px) + cada columna (ancho × 7 + 5 px, como htmlHoja) + bordes
    $('excel-ajustar').onclick = function () {
        var h = hojasVista[0];
        if (!h) return;
        var ancho = h.anchos.reduce(function (s, w) { return s + w * 7 + 6; }, 36);
        aplicarZoom(($('excel-vista').clientWidth - 4) / ancho);
    };
    $('excel-vista').addEventListener('wheel', function (ev) {
        if (!ev.ctrlKey) return;
        ev.preventDefault();
        aplicarZoom(zoomXl * (ev.deltaY < 0 ? 1.1 : 1 / 1.1));
    }, { passive: false });
    $('excel-hojas').onclick = function (ev) { var b = ev.target.closest('[data-hoja]'); if (b) verHoja(+b.dataset.hoja); };
    $('excel-cerrar').onclick = function () { $('dlg-excel').close(); };
    try { ampliarExcel(localStorage.getItem('excel_completo') === '1'); } catch (e) {}
    $('excel-ampliar').onclick = function () { ampliarExcel(!$('dlg-excel').classList.contains('completo')); };
    // 📋 Copiar filas: las de la hoja con la letra de la hoja de Google Sheets que se lleva (Arial 10), cada dato en su columna
    $('excel-copiar').onclick = function () {
        var h = hojasVista[0];
        if (!h || !h.filas.length) return toast('No hay filas para copiar.');
        var c = filasPqrParaCopiar(h), n = h.filas.length + (h.filas.length === 1 ? ' fila copiada' : ' filas copiadas');
        var listo = function () { toast('✓ ' + n + ': péguelas en la hoja con Ctrl+V, en la columna A.'); };
        if (navigator.clipboard && window.ClipboardItem) {
            navigator.clipboard.write([new ClipboardItem({
                'text/html': new Blob([c.html], { type: 'text/html' }), 'text/plain': new Blob([c.texto], { type: 'text/plain' }),
            })]).then(listo, function () { copiarHtmlViejo(c.html) ? listo() : toast('No se pudo copiar.'); });
        } else if (copiarHtmlViejo(c.html)) listo();
        else toast('No se pudo copiar.');
    };
    $('excel-descargar').onclick = function () {
        var b = this;
        if (!hojasVista[0]) return;
        b.disabled = true;
        descargarPqr(hojasVista[0], hoy())
            .catch(function (err) { toast('No se pudo generar el Excel: ' + err.message); })
            .then(function () { b.disabled = false; });
    };
}

// ---------- Inicio ----------
async function arrancar() {
    iniciarEncabezado();
    $('resultados').innerHTML = Object.keys(RESULTADOS).map(function (k) {
        return '<button type="button" role="radio" class="resultado" data-r="' + k + '" aria-checked="false">' + esc(RESULTADOS[k]) + '</button>';
    }).join('');
    $('v-desenlace').innerHTML = '<option value="">Aún no responden (sigue trasladado)</option>' +
        Object.keys(DESENLACES).map(function (k) { return '<option value="' + k + '">' + esc(DESENLACES[k]) + '</option>'; }).join('');
    $('v-desenlace').addEventListener('change', function () { this.dataset.mano = '1'; });
    $('resultados').onclick = function (ev) { var b = ev.target.closest('[data-r]'); if (b) { marcarResultado(b.dataset.r); actualizar(); } };
    var SIN_ACTUALIZAR = { respuesta: 1, foto: 1, 'contrato-buscar': 1, 'tr-precoodes': 1, 'tr-grupo': 1, 'tr-poda': 1 };
    $('vista-pqr').addEventListener('input', function (ev) {
        if (ev.target.id === 'v-zona') delete ev.target.dataset.auto;   // escrita a mano: ya no se cambia con la dirección
        if (ev.target.id === 'texto') leerTexto(true); else if (!SIN_ACTUALIZAR[ev.target.id]) actualizar();
    });
    $('vista-pqr').addEventListener('change', function (ev) { if (!SIN_ACTUALIZAR[ev.target.id]) actualizar(); });
    // Va antes que el de vista-pqr (está más adentro): la cláusula queda elegida antes de rehacer las respuestas
    $('tarjeta-contrato').addEventListener('change', function (ev) {
        var c = ev.target.closest('[data-clausula]');
        if (c) elegirClausula(c.dataset.clausula, c.checked);
    });
    $('tarjeta-contrato').addEventListener('click', function (ev) {
        var b = ev.target.closest('[data-sugerir]');
        if (b) { marcarResultado(b.dataset.sugerir); actualizar(); toast('Marcado: ' + RESULTADOS[b.dataset.sugerir] + '. Revise el texto del área.'); }
    });
    $('contrato-buscar').addEventListener('input', pintarBusqueda);
    window.addEventListener('resize', altoQueja);   // al girar el celular el texto ocupa otros renglones
    $('propuestas').onclick = function (ev) {
        var c = ev.target.closest('[data-copiar]'), u = ev.target.closest('[data-usar]');
        if (c && !bloqueaHuecos(propuestas[+c.dataset.copiar].texto)) copiar(propuestas[+c.dataset.copiar].texto);
        if (u && !bloqueaHuecos(propuestas[+u.dataset.usar].texto)) { $('respuesta').value = propuestas[+u.dataset.usar].texto; pintarRevision(); $('respuesta').focus(); }
    };
    $('btn-copiar').onclick = function () {
        if (!$('respuesta').value.trim()) return toast('La respuesta está vacía.');
        if (!bloqueaHuecos($('respuesta').value)) copiar($('respuesta').value);
    };
    $('respuesta').addEventListener('input', pintarRevision);
    $('pqr-revision').onclick = function (ev) { var b = ev.target.closest('[data-ir]'); if (b) irA(b.dataset.ir); };
    $('btn-foto').onclick = function () { $('foto').click(); };
    // Una foto: llena este PQR. Varias en un PQR nuevo: un PQR por foto (ventana 📷 Varias fotos)
    $('foto').onchange = function () {
        var fs = Array.prototype.slice.call(this.files);
        if (fs.length > 1 && actual) { this.value = ''; return toast('Este PQR ya está guardado: elija una sola foto. Para varios PQR use 📷 Varias fotos en la lista.'); }
        if (fs.length > 1) { abrirVarias(fs); this.value = ''; return; }
        if (fs[0]) leerFoto(fs[0]);
    };
    iniciarVarias();
    var pegarTexto = function () {
        if (!navigator.clipboard || !navigator.clipboard.readText) { $('texto').focus(); return toast('Mantenga presionado el cuadro y elija Pegar.'); }
        var vez = turno;
        navigator.clipboard.readText().then(function (t) { if (vez !== turno) return; $('texto').value = t; leerTexto(); },
            function () { $('texto').focus(); toast('Mantenga presionado el cuadro y elija Pegar.'); });
    };
    // 📋 Pegar: si en el portapapeles hay un pantallazo se lee como foto; si no, el texto de siempre
    $('btn-pegar').onclick = function () {
        if (!navigator.clipboard || !navigator.clipboard.read) return pegarTexto();
        var vez = turno;
        navigator.clipboard.read().then(leerPortapapeles).then(function (r) {
            if (vez !== turno) return;
            if (r && r.imagen) leerFoto(r.imagen);
            else if (r && r.texto) { $('texto').value = r.texto; leerTexto(); }
            else toast('No hay texto ni imagen copiados. Copie la queja o haga un pantallazo y vuelva a tocar Pegar.');
        }, pegarTexto);
    };
    // Ctrl+V con un pantallazo en cualquier parte de la queja (también dentro del cuadro de texto)
    document.addEventListener('paste', function (ev) {
        if ($('vista-pqr').hidden || $('btn-foto').disabled) return;
        if (ev.target.closest && ev.target.closest('dialog')) return;
        var img = imagenDePegado(ev.clipboardData);
        if (!img) return;
        ev.preventDefault();
        leerFoto(img);
    });
    $('btn-nuevo').onclick = function () { abrir(null); };
    $('btn-llamado').onclick = abrirLlamado;
    iniciarExcel();
    // Cambiar cuadrilla, tipo, quejas o puntos rehace el mensaje; lo escrito a mano en el mensaje se respeta hasta entonces
    $('dlg-llamado').addEventListener('change', function (ev) { if (ev.target.id !== 'll-texto') armarLlamado(); });
    $('ll-cuadrilla').addEventListener('input', armarLlamado);
    $('ll-texto').addEventListener('input', enlaceWhatsapp);
    $('ll-copiar').onclick = function () { copiar($('ll-texto').value); };
    $('ll-cerrar').onclick = function () { $('dlg-llamado').close(); };
    $('ll-ampliar').onclick = function () {
        var c = $('dlg-llamado').classList.toggle('completo');
        this.setAttribute('aria-pressed', c); this.textContent = c ? '⤡' : '⤢'; this.title = c ? 'Volver al tamaño normal' : 'Pantalla completa';
    };
    $('ya-existe').onclick = function (ev) {
        var b = ev.target.closest('[data-abrir-repetido]');
        if (b) abrir(pqrs.find(function (p) { return p.id === b.dataset.abrirRepetido; }));
    };
    ['texto', 'v-obs', 'respuesta'].forEach(function (id) { ponerDictado($(id), toast); });
    $('ubicacion').onclick = async function (ev) {
        var b = ev.target.closest('[data-cercano]'), p = b && pqrs.find(function (x) { return x.id === b.dataset.cercano; });
        if (!p) return;
        if (!guardarBorrador() && !await confirmar('¿Abrir el otro PQR sin guardar este?', 'Este equipo no tiene espacio para guardar el borrador: se pierde lo que no ha guardado.', 'Abrir sin guardar')) return;
        abrir(p);
    };
    $('btn-volver').onclick = async function () {
        if (!guardarBorrador() && !await confirmar('¿Volver a la lista sin guardar?', 'Este equipo no tiene espacio para guardar el borrador: se pierde lo que no ha guardado.', 'Volver sin guardar')) return;
        var quedo = borradores.de(claveBorrador());
        alAbrir = null;
        cerrarPqr();
        if (quedo && !quedo.subir) toast('Quedó como borrador en este equipo: toque «Seguir» para terminarlo.');
    };
    ['input', 'change', 'click'].forEach(function (ev) { $('vista-pqr').addEventListener(ev, programarBorrador); });
    window.addEventListener('pagehide', guardarBorrador);
    $('borradores').onclick = async function (ev) {
        var s = ev.target.closest('[data-seguir]'), d = ev.target.closest('[data-descartar]');
        if (s) {
            var id = s.dataset.seguir, p = id && pqrs.find(function (x) { return x.id === id; }), b = borradores.de(id);
            if (id && !p && !(b && b.nuevo)) return toast('Ese PQR no está en la lista: toque ↻ Actualizar e intente de nuevo.');
            abrir(p || null, b);
        }
        if (d && await confirmar('¿Descartar lo escrito sin guardar?', 'No se puede deshacer.', 'Descartar')) { borradores.quitar(d.dataset.descartar); pintarBorradores(); }
    };
    $('btn-guardar').onclick = function () { guardar(); };
    $('btn-respondido').onclick = function () { guardar('respondido'); };
    // Desde la queja: marca «Daño durante el corte» y lleva a los mensajes (no guarda ni envía nada)
    $('btn-ir-traslado').onclick = function () {
        marcarResultado('danos'); actualizar();
        document.querySelector('.traslado[data-si="danos"]').scrollIntoView({ block: 'start' });
        $('tr-precoodes').focus({ preventScroll: true });
        toast('Envíe el mensaje al grupo y toque «Guardar como trasladado». Si no hubo visita, elíjalo en «Contacto con el usuario».');
    };
    $('btn-trasladado').onclick = function () { guardar('trasladado'); };
    $('btn-poda').onclick = function () { guardar('trasladopoda'); };
    // Mensajes del traslado: lo escrito a mano se respeta; Copiar y WhatsApp llevan lo que esté en el cuadro
    ['tr-precoodes', 'tr-grupo', 'tr-poda'].forEach(function (id) {
        $(id).addEventListener('input', function () { this.dataset.mano = '1'; armarTraslado(); });
    });
    $('vista-pqr').addEventListener('click', function (ev) {
        var c = ev.target.closest('[data-tr-copiar]');
        if (c) copiar($(c.dataset.trCopiar).value);
    });
    $('btn-eliminar').onclick = eliminar;
    $('buscar').addEventListener('input', function () { pagina = 1; pintarLista(); });
    ['fe-campo', 'fe-desde', 'fe-hasta'].forEach(function (id) { $(id).addEventListener('change', function () { pagina = 1; pintarLista(); }); });
    $('fe-quitar').onclick = function () { $('fe-desde').value = ''; $('fe-hasta').value = ''; pagina = 1; pintarLista(); };
    // Desde Buscar en todo: pqr.html?buscar=441181
    $('buscar').value = new URLSearchParams(location.search).get('buscar') || '';
    $('pag-tam').onchange = function () {
        porPagina = +this.value; pagina = 1;
        try { localStorage.setItem(PAG, porPagina); } catch (e) {}
        pintarLista();
    };
    $('pag-botones').onclick = function (ev) {
        var b = ev.target.closest('[data-pag]');
        if (!b || b.disabled) return;
        pagina = +b.dataset.pag; pintarLista();
        $('vista-lista').scrollIntoView({ block: 'start' });
    };
    function elegirFiltro(estado) {
        filtro = estado; pagina = 1;
        document.querySelectorAll('.filtro').forEach(function (x) { x.classList.toggle('activo', x.dataset.estado === estado); });
        pintarLista();
    }
    document.querySelector('.filtros').onclick = function (ev) {
        var b = ev.target.closest('[data-estado]');
        if (b) elegirFiltro(b.dataset.estado);
    };
    $('filtro-cel').onchange = function () { elegirFiltro(this.value); };
    $('fe-abrir').onclick = function () { this.setAttribute('aria-expanded', $('fe-rango').classList.toggle('abierto')); };
    $('lista').onclick = function (ev) {
        var b = ev.target.closest('[data-id]');
        if (!b || ev.target.closest('a')) return;   // 🗺️ Ver en el mapa abre su propia pestaña
        var p = pqrs.find(function (x) { return x.id === b.dataset.id; }), del = ev.target.closest('[data-borrar]');
        if (!p) return;
        if (del) {
            // Primer toque: pide confirmar en el mismo botón; segundo: borra. Se arrepiente si no lo toca en 4 s
            if (!del.dataset.seguro) {
                del.dataset.seguro = '1'; del.textContent = '¿Borrar? Sí';
                setTimeout(function () { if (del.isConnected) { delete del.dataset.seguro; del.textContent = '🗑 Borrar'; } }, 4000);
                return;
            }
            del.disabled = true;
            borrar(p).then(function () { pintarLista(); });
            return;
        }
        abrir(p);
        // ✍️ Responder: directo al paso de la respuesta (las propuestas ya salen armadas con lo guardado)
        if (ev.target.closest('[data-responder]')) $('respuesta').closest('.tarjeta-pqr').scrollIntoView({ block: 'start' });
    };
    $('lista').onkeydown = function (ev) { if (ev.key === 'Enter' && ev.target.matches('.item-pqr')) ev.target.click(); };
    $('btn-recargar').onclick = cargar;
    $('estado').addEventListener('click', function (ev) { if (ev.target.closest('[data-reintentar]')) cargar(); });
    $('btn-recorrido').onclick = function () {
        var ver = $('recorrido').hidden;
        $('recorrido').hidden = !ver;
        this.setAttribute('aria-pressed', ver);
        if (ver) pintarRecorrido();
    };
    $('recorrido').addEventListener('click', function (ev) {
        var b = ev.target.closest('[data-abrir-pqr]');
        if (b) abrir(pqrs.find(function (p) { return p.id === b.dataset.abrirPqr; }));
    });
    if (!configurado) { $('estado').textContent = 'Falta la conexión con Supabase (.env).'; return; }
    var usuario = await asegurarSesion(supabase);
    usuarioSesion = usuario;
    var salir = $('btn-salir');
    salir.hidden = false;
    salir.title = 'Cerrar sesión de ' + usuario.email;
    // Al salir se borra la copia del equipo: trae datos personales
    salir.onclick = async function () { if (borradores.lista().length && !await confirmar('¿Salir y borrar lo escrito?', 'Hay PQR escritos sin guardar en este equipo. Si sale, se borran.', 'Salir y borrar')) return; borradores.borrarTodo(); try { localStorage.removeItem(CACHE); localStorage.removeItem(MARCA_PQR); localStorage.removeItem(CACHE_CONTRATO); } catch (e) {} cerrarSesion(supabase); };
    aplicarPermisos(supabase, usuario).then(cargarContrato);
    pintarBorradores();
    cargar();
    window.addEventListener('online', cargar);
}

arrancar();
