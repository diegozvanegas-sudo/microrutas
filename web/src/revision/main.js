// revision.html: lista de revisiones de LV, RyT y plan de choque (como Subsanaciones) con su checklist por ruta y por
// operario en una ventana, y el reporte para el grupo.
// Se guarda en Supabase (public.revisiones, 0016_revisiones.sql). Sin señal queda en el celular y se envía al volver.
import { confirmar } from '../subsanaciones/ui.js';
import { bloqueoCierre } from '../subsanaciones/bloqueo.js';
import '../diario/estilos.css';
import './estilos.css';
import { iniciarEncabezado } from '../encabezado.js';
import { supabase, configurado } from '../supabase.js';
import { asegurarSesion, cerrarSesion, aplicarPermisos, permitida } from '../sesion.js';
import { borrarFila, reponerFila } from '../borrar.js';
import { ofrecerDeshacer } from '../deshacer.js';
import { esc, hoy, nombreDia, reponerEn } from '../diario/comun.js';
import { subirSN } from '../mapa/cola_sn.js';
import { esFestivo } from '../horas/distribucion.js';
import { respaldoGuardar, respaldoBorrar, respaldoTodo, fallaLocalStorage } from '../almacen.js';
import { examinar, fotosAPdf } from '../subsanaciones/fotospdf.js';
import { descargar } from '../subsanaciones/zippdf.js';
import { idCliente, fijarIdCliente, correoDrive, fijarCorreoDrive, conectado, conectar, desconectar, subirPdf, nombreCarpeta, ID_CLIENTE, carpetaPrincipal, fijarCarpetaPrincipal, ultimaCarpeta, PRINCIPAL } from '../drive.js';
import { FORMATOS, OBSERVACION, mensaje, pide, sugerido } from './mensajes.js';
import { CLASES_MENSAJE, leerBase, copiaBase, viasPorZona, mensajesDe, viaMarcada, marcarVia, marcarVias, alternarRenglon, tieneRenglon, ordenZonas as ordenZonasBase } from '../base_info.js';
import { GUIA, turnoGuia, diaGuia, nombreFestivo, enlaceMapa, avanceGuia, lineasGuia, revisionRepetida, mensajeAlcoholemia } from './guia.js';
import { textoCiclovia } from './ciclovia.js';
import { TIPOS, TURNOS, CHECKLIST, zonaDeCodigo, enlaceSeguro, operarioVacio, turnoPorHora, novedadesDe, sinMarcar, nombreRevision, etiquetaRuta, textoReporte, textoActividades, textoDomingo, textoDetalle, textoZonasDespacho, tieneNovedad, filtrarRevisiones, ordenarRevisiones, detalleOperario, detalleRuta, checklistDe, itemsNuevos, esFormatoViejo, CONTRATISTAS, VERIFICACIONES, eliminarRevision, tieneDatos } from './comun.js';
import { plan as planDelta, aplicar as aplicarDelta, porPartes } from '../delta.js';
import { textoError } from '../errores.js';
import { ponerDictado } from '../dictado.js';

var COLA = 'revisiones_cola', CACHE = 'revisiones_cache', MARCA_REV = 'revisiones_marca', BORRADOR = 'revision_borrador';
var $ = function (id) { return document.getElementById(id); };
var revisiones = [], cola = {}, fecha = hoy(), form = null, reporteFinal = false, turnoReporte = '';
var CAPAS_NOMBRES = { lv: ['rutas_lv', 'barrido_dom', 'barrido_manana', 'barrido_tarde', 'barrido_noche'], ryt: ['rutas_ryt'], plan: [] };
var nombres = {}, pedidas = {}, usuarios = {}, abiertos = {}, filtroEstado = '';
var usuarioId = null;
// Fotos del registro de la revisión abierta: no se guardan en el equipo (pesan); al guardar se arma el PDF y se sube a Drive
var fotosForm = [];
var bloqueo = null;   // mientras guarda la ventana no se cierra
var retirarDeshacer = function () {};   // el aviso «Deshacer» de un operario es de la revisión abierta
// Quitar un operario con algo escrito o marcado se puede deshacer, mientras siga abierta esa misma revisión y del mismo tipo
function quitarOperario(k) {
    var quitado = form.operarios.splice(k, 1)[0], id = form.id, tipo = form.tipo;
    if (!quitado || !tieneDatos(quitado, operarioVacio())) return;
    retirarDeshacer = ofrecerDeshacer((quitado.nombre || (tipo === 'ryt' ? 'Tripulante' : 'Operario') + ' ' + (k + 1)) + ': quitado.', async function () {
        if (form.id !== id || form.tipo !== tipo) return;
        form.operarios = reponerEn(form.operarios, k, quitado);
        pintarForm(); guardarBorrador();
    }, $('dlg'));
}
var TAMANOS = [5, 10, 15, 20, 25, 30], porPagina = 10, pagina = 1, firmaFiltros = '';
var FILTROS = ['f-texto', 'f-tipo', 'f-zona', 'f-turno', 'f-dia', 'f-usuario'];

// Lo de esta página se guarda en localStorage y en el respaldo (IndexedDB): si uno falla en el celular, queda el otro.
// memoria: lo último de cada clave, y lo que se recuperó del respaldo al abrir
var memoria = {}, PREFIJO = 'revision:', avisoGuardar = false;
function leer(clave, porDefecto) {
    if (clave in memoria) return memoria[clave] || porDefecto;
    try { return JSON.parse(localStorage.getItem(clave)) || porDefecto; } catch (e) { return porDefecto; }
}
function escribir(clave, valor) {
    memoria[clave] = valor;
    var local = true;
    try { localStorage.setItem(clave, JSON.stringify(valor)); } catch (e) { local = false; }
    respaldoGuardar(PREFIJO + clave, JSON.parse(JSON.stringify(valor))).catch(function () {
        if (!local && !avisoGuardar) { avisoGuardar = true; toast('⚠ Este equipo no deja guardar datos: copie el reporte antes de cerrar la página.'); }
    });
    return true;
}
// El respaldo se lee al abrir; lo que ya esté en localStorage y sea distinto no se pisa si el respaldo no lo tiene
async function recuperarRespaldo() {
    try { Object.assign(memoria, await respaldoTodo(PREFIJO)); } catch (e) { console.warn('Sin respaldo', e); }
}
function pintarEstadoAlmacen() {
    var f = fallaLocalStorage();
    $('estado-almacen').hidden = !f;
    if (f) $('estado-almacen').textContent = 'ℹ El almacenamiento normal de este equipo falla (' + f + '). Se está usando el de respaldo.';
}
function toast(msg) {
    var t = $('toast');
    t.textContent = msg; t.classList.add('ver');
    clearTimeout(toast.t); toast.t = setTimeout(function () { t.classList.remove('ver'); }, Math.max(3000, msg.length * 60));
}
function idNuevo() { return crypto.randomUUID(); }
function formVacio(tipo, ruta, zona) {
    return { id: idNuevo(), fecha: fecha, turno: leer('revision_turno_' + hoy(), '') || turnoPorHora(new Date().getHours()), tipo: tipo || 'lv', ruta: ruta || '', zona: zona || zonaDeCodigo(ruta), control: '',
             items: itemsNuevos(tipo || 'lv'), operarios: (tipo || 'lv') === 'plan' ? [operarioVacio()] : [], novedad: '', enlace: '' };
}

// ---------- Códigos de ruta para autocompletar: de las capas del mapa, solo los nombres ----------
window.cargarCapa = function (k, datos) {
    nombres[k] = datos.items.map(function (i) { return i.n; });
    pintarSugerencias();
};
function pedirNombres(tipo) {
    CAPAS_NOMBRES[tipo].forEach(function (k) {
        if (pedidas[k]) return;
        pedidas[k] = true;
        var s = document.createElement('script');
        s.src = 'data/rapido/capa_' + k + '.js';
        s.onerror = function () { pedidas[k] = false; };
        document.head.appendChild(s);
    });
}
function pintarSugerencias() {
    if (!form) return;
    var todos = {};
    CAPAS_NOMBRES[form.tipo].forEach(function (k) { (nombres[k] || []).forEach(function (n) { todos[n] = 1; }); });
    $('rutas-lista').innerHTML = Object.keys(todos).sort().map(function (n) { return '<option value="' + esc(n) + '">'; }).join('');
}

// ---------- Formulario ----------
// En el formato del instrumento solo Sí y No (el formulario no acepta N/A)
function botones(ambito, id, valor, siNo) {
    return '<div class="marca-item' + (siNo ? ' si-no' : '') + '" role="group">' + (siNo ? [['si', 'Sí'], ['no', 'No']] : [['si', 'Cumple'], ['no', 'No cumple'], ['na', 'N/A']]).map(function (o) {
        return '<button type="button" class="m-' + o[0] + '" data-ambito="' + ambito + '" data-item="' + id + '" data-valor="' + o[0] + '" aria-pressed="' + (valor === o[0]) + '">' + o[1] + '</button>';
    }).join('') + '</div>';
}
function filaItem(ambito, item, valores, siNo) {
    return '<div class="fila-item"><span>' + esc(item[1]) + '</span>' + botones(ambito, item[0], valores[item[0]], siNo) + '</div>';
}
// Contratista que se usó la última vez en cada zona (para no elegirlo en cada revisión)
function contratistaZona(z) { return (leer('revision_contratistas', {}) || {})[String(z || '').trim()] || ''; }
function listaItem(k, et, ops, valor) {
    return '<label>' + et + '<select data-item-campo="' + k + '"><option value="">Elija…</option>' + ops.map(function (o) { return '<option' + (o === valor ? ' selected' : '') + '>' + o + '</option>'; }).join('') + '</select></label>';
}
function pintarForm() {
    var c = checklistDe(form), esPlan = form.tipo === 'plan', quien = form.tipo === 'ryt' ? 'Tripulante' : 'Operario', ins = !!c.grupos;
    if (ins && !form.items.contratista && contratistaZona(form.zona)) form.items.contratista = contratistaZona(form.zona);
    $('tipos').querySelectorAll('[data-tipo]').forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.tipo === form.tipo); });
    $('form').innerHTML =
        '<div class="campos">' +
            '<label class="ancho">' + (esPlan ? 'Sector' : form.tipo === 'ryt' ? 'Ruta (opcional)' : 'Ruta') + '<input data-campo="ruta" list="rutas-lista" autocomplete="off" value="' + esc(form.ruta) + '" placeholder="' + (esPlan ? 'Ej.: CR 45 Palos Verdes' : 'Ej.: Z2R208LAS') + '"></label>' +
            '<div class="aviso-cola ancho" id="aviso-repetida" role="alert" hidden></div>' +
            '<label>Zona<input data-campo="zona" inputmode="numeric" value="' + esc(form.zona) + '"></label>' +
            '<label>Fecha<input type="date" data-campo="fecha" value="' + esc(form.fecha) + '"></label>' +
            '<label>Turno<select data-campo="turno">' + TURNOS.map(function (t) { return '<option' + (t === form.turno ? ' selected' : '') + '>' + t + '</option>'; }).join('') + '</select></label>' +
            (form.tipo === 'ryt' ? '<label>Control o vehículo<input data-campo="control" value="' + esc(form.control) + '" placeholder="Ej.: 595"></label>' : '') +
            (ins ? listaItem('contratista', 'Contratista', CONTRATISTAS, form.items.contratista) + listaItem('verificacion', 'Tipo de verificación', VERIFICACIONES, form.items.verificacion) : '') +
        '</div>' +
        (form.tipo === 'ryt' && !ins ? '<label class="check-despacho"><input type="checkbox" data-en-despacho' + (form.items.en_despacho === 'si' ? ' checked' : '') + '> Verificada en despacho (base de operación)</label>' : '') +
        (ins ? c.grupos.map(function (g, n) {
            return '<h3>' + g[0] + (n ? '' : ' <button type="button" class="secundario pequeno" data-todo="ruta">✓ Todo Sí</button>') + '</h3>' + g[1].map(function (i) { return filaItem('ruta', i, form.items, true); }).join('');
        }).join('') :
        '<h3>De la ruta <button type="button" class="secundario pequeno" data-todo="ruta">✓ Todo cumple</button></h3>' +
        c.ruta.map(function (i) { return filaItem('ruta', i, form.items); }).join('')) +
        '<label class="bloque">Novedad de la ruta<textarea data-campo="novedad" rows="2">' + esc(form.novedad) + '</textarea></label>' +
        (ins ? '<div class="rev-fotos"><label class="boton secundario">📷 Fotos del registro<input type="file" data-fotos accept="image/*" multiple hidden></label>' +
            '<span class="sub" id="rev-fotos-txt">' + textoFotos() + '</span></div>' : '') +
        '<label class="bloque">' + (ins ? 'Enlace del registro fotográfico' : 'Enlace de la evidencia (opcional)') + '<input data-campo="enlace" type="url" inputmode="url" value="' + esc(form.enlace) + '" placeholder="https://…"></label>' +
        form.operarios.map(function (o, k) {
            return '<div class="operario" data-op="' + k + '">' +
                '<div class="op-cab"><label>' + quien + ' ' + (k + 1) + '<input data-op-campo="nombre" value="' + esc(o.nombre) + '" placeholder="Nombre"></label>' +
                    (form.operarios.length > 1 ? '<button type="button" class="quitar" data-quitar-op="' + k + '" aria-label="Quitar">×</button>' : '') + '</div>' +
                '<button type="button" class="secundario pequeno" data-todo="' + k + '">✓ Todo cumple</button>' +
                c.operario.map(function (g) {
                    return '<div class="grupo-item">' + esc(g[0]) + '</div>' + g[1].map(function (i) { return filaItem(k, i, o.items); }).join('');
                }).join('') +
                '<label class="bloque">Novedad<textarea data-op-campo="novedad" rows="2">' + esc(o.novedad) + '</textarea></label>' +
                '<label class="bloque">Enlace de la evidencia (opcional)<input data-op-campo="enlace" type="url" inputmode="url" value="' + esc(o.enlace) + '" placeholder="https://…"></label>' +
            '</div>';
        }).join('') +
        (ins ? '' : '<button type="button" class="secundario" data-mas-op>+ Otro ' + quien.toLowerCase() + '</button>');
    pintarSugerencias();
    pedirNombres(form.tipo);
    pintarRepetida();
    $('dlg-titulo').textContent = esGuardada(form.id) ? 'Editar revisión' : 'Nueva revisión';
}
// Se avisa apenas se escribe la ruta, para no llenar el checklist en vano
function textoRepetida(x) {
    return nombreRevision(x) + ' ya tiene revisión (' + nombreDia(x.fecha) + (x.turno ? ', ' + x.turno : '') + '). No se puede revisar dos veces el mismo día: use Editar o Eliminar en la lista.';
}
function pintarRepetida() {
    var x = revisionRepetida(todas(), form), el = $('aviso-repetida');
    el.hidden = !x;
    el.textContent = x ? textoRepetida(x) : '';
    $('btn-guardar').disabled = !!x;
}
function textoFotos() {
    if (!permitida('drive')) return fotosForm.length ? fotosForm.length + (fotosForm.length === 1 ? ' foto' : ' fotos') + ' · al guardar se arma el PDF y se descarga.' : 'Al guardar, las fotos se vuelven un PDF que se descarga.';
    if (!fotosForm.length) return 'Al guardar, las fotos se vuelven un PDF y se suben a su Drive (' + (conectado() ? 'conectado' : idCliente() ? 'se conecta al guardar' : 'falta conectar: ⋯ Más › ☁️ Google Drive') + '); el enlace queda solo.';
    return fotosForm.length + (fotosForm.length === 1 ? ' foto' : ' fotos') + ' · al guardar se arma el PDF y se sube a Drive.';
}
// PDF de las fotos → Drive → enlace en la revisión. Sin Drive o sin señal: se descarga el PDF para subirlo a mano
// f y fotos: los de la revisión que se está guardando, no lo que haya en pantalla al terminar
async function subirFotos(form, fotos) {
    var p = String(form.fecha || '').split('-'), nombre = etiquetaRuta(form).toUpperCase().replace(/\s+/g, '_') + '_' + (p.length === 3 ? p[2] + '-' + p[1] + '-' + p[0] : form.fecha) + '.pdf';
    $('btn-guardar').textContent = 'Armando el PDF…';
    var lista = await examinar(fotos);
    lista.sort(function (a, b) { return String(a.fecha || a.nombre).localeCompare(String(b.fecha || b.nombre)); });
    var pdf = await fotosAPdf(lista, { diseno: 'carta4', reducir: true, nombre: nombre, devolver: true }, function () {});
    if (!pdf.bytes) throw new Error('Ninguna foto se pudo poner en el PDF.');
    // Drive apagado (en la instalación o para este usuario): solo se descarga
    if (!permitida('drive')) { descargar(pdf.bytes, pdf.nombre, 'application/pdf'); toast('Se descargó el PDF de las fotos.'); return; }
    try {
        $('btn-guardar').textContent = 'Subiendo a Drive…';
        var r = await subirPdf(pdf.bytes, pdf.nombre, form.fecha);
        form.enlace = r.enlace;
        toast('PDF subido a Drive (' + nombreCarpeta(form.fecha) + ', ' + r.compartido + ').');
    } catch (e) {
        descargar(pdf.bytes, pdf.nombre, 'application/pdf');
        toast('No se pudo subir a Drive (' + e.message + '). Se descargó el PDF: súbalo y pegue el enlace con Editar.');
    }
}
function esGuardada(id) { return !!cola[id] || revisiones.some(function (r) { return r.id === id; }); }
function guardarBorrador() { escribir(BORRADOR, form); }
function abrirForm(datos) {
    retirarDeshacer();
    if (!form || form.id !== datos.id) fotosForm = [];   // las fotos elegidas eran de otra revisión
    form = datos;
    pintarForm();
    $('dlg').showModal();
    $('dlg').scrollTop = 0;
}
function marcarTodo(ambito) {
    var c = checklistDe(form);
    if (ambito === 'ruta') c.ruta.forEach(function (i) { if (!form.items[i[0]]) form.items[i[0]] = 'si'; });
    else c.operario.forEach(function (g) { g[1].forEach(function (i) { var it = form.operarios[+ambito].items; if (!it[i[0]]) it[i[0]] = 'si'; }); });
}

// ---------- Guardar: primero a la base; sin señal, al celular ----------
function valoresCola() { return Object.keys(cola).map(function (k) { return cola[k]; }); }
function fila(r) {
    return { id: r.id, fecha: r.fecha, turno: r.turno, tipo: r.tipo, ruta: r.ruta.trim(), zona: String(r.zona || '').trim(), control: String(r.control || '').trim(),
             items: r.items, operarios: r.operarios, novedad: r.novedad, enlace: r.enlace, actualizado: new Date().toISOString() };
}
async function enviar(r) {
    if (!configurado || !navigator.onLine) return false;
    var res = await supabase.from('revisiones').upsert(fila(r)).select().single();
    if (res.error) { console.error(res.error); return false; }
    return res.data;
}
async function guardar() {
    if (bloqueo.puesto()) return;
    var f = form;   // la que se está guardando
    form.ruta = form.ruta.trim();
    // En RyT la ruta es opcional: basta el control o vehículo
    var bastaControl = form.tipo === 'ryt' && String(form.control || '').trim();
    if (!form.ruta && !bastaControl) { toast('Escriba la ' + (form.tipo === 'plan' ? 'zona o el sector.' : form.tipo === 'ryt' ? 'ruta o el control / vehículo.' : 'ruta.')); return $('form').querySelector('[data-campo="' + (form.tipo === 'ryt' ? 'control' : 'ruta') + '"]').focus(); }
    if (!form.fecha) form.fecha = hoy();
    var repetida = revisionRepetida(todas(), form);
    if (repetida) return toast(textoRepetida(repetida));
    bloqueo.poner();
    $('btn-guardar').disabled = true;
    var r, faltan, aLocal, hecho;
    try {
        if (fotosForm.length && checklistDe(f).grupos) {
            // El permiso de Drive se pide aquí mismo, en el toque de Guardar (si se pide después de armar el PDF, el navegador bloquea la ventana)
            if (!conectado() && idCliente()) conectar(true).catch(function () { /* el error sale al subir */ });
            try { await subirFotos(f, fotosForm); } catch (e) { toast('No se pudo armar el PDF: ' + e.message); }
            $('btn-guardar').textContent = 'Guardar revisión';
            if (form === f) fotosForm = [];
        }
        if (checklistDe(f).grupos) f.operarios = [];
        r = JSON.parse(JSON.stringify(f)); faltan = sinMarcar(r);
        // Queda en el celular antes de intentar: si la señal se cae a mitad, no se pierde
        cola[r.id] = r;
        aLocal = escribir(COLA, cola); hecho = await enviar(r);
    } finally {
        $('btn-guardar').textContent = 'Guardar revisión';
        $('btn-guardar').disabled = false;
        bloqueo.quitar();
    }
    if (hecho) { delete cola[r.id]; escribir(COLA, cola); revisiones = revisiones.filter(function (x) { return x.id !== hecho.id; }).concat(hecho); escribir(CACHE, revisiones); }
    else if (!aLocal) toast('⚠ No se pudo guardar ni enviar. Copie el reporte antes de salir.');
    // Si la base tardó tanto que se cerró y se abrió otra, esa no se toca
    if (form === f) {
        form = formVacio(f.tipo); form.turno = f.turno;
        guardarBorrador();
        $('dlg').close();
    }
    fecha = r.fecha;
    pintarLista();
    if (hecho || aLocal) verMensaje(r);
    if (hecho || aLocal) toast((hecho ? 'Revisión guardada.' : '📴 Guardada en este celular; se enviará al volver la señal.') + (faltan ? ' Quedaron ' + faltan + ' puntos sin marcar.' : ''));
}
// El mensaje de una revisión, listo para el grupo: sale al guardar y con el botón Mensaje de la lista
// 📲 Mensaje: el formato se recuerda por servicio; documentos, extintor, placa y observación (lo que la revisión no
// pregunta) se recuerdan por revisión en este equipo
var msgR = null, msgFormato = 'corto', msgExtra = {};
function pintarMensaje() {
    var p = pide(msgFormato, msgR), sn = function (k, et) {
        return '<div class="msg-sn"><span>' + et + '</span>' + [['si', 'OK'], ['no', 'NO']].map(function (o) {
            return '<button type="button" class="msg-chip" data-msg-sn="' + k + '" data-valor="' + o[0] + '" aria-pressed="' + ((msgExtra[k] || 'si') === o[0]) + '">' + o[1] + '</button>';
        }).join('') + '</div>';
    };
    $('msg-extra').innerHTML = (p.documentos ? sn('documentos', 'Documentos') : '') + (p.extintor ? sn('extintor', 'Extintor') : '') +
        (p.placa ? '<label class="msg-campo">Placa<input data-msg-campo="placa" value="' + esc(msgExtra.placa || '') + '" placeholder="Ej.: KTN357" autocapitalize="characters"></label>' : '') +
        (p.observacion ? '<label class="msg-campo ancho">Observación<input data-msg-campo="observacion" value="' + esc(msgExtra.observacion || '') + '" placeholder="' + esc(OBSERVACION) + '"></label>' : '');
    $('msg-extra').hidden = !$('msg-extra').innerHTML;
    pintarTextoMensaje();
}
function pintarTextoMensaje() {
    var t = mensaje(msgR, msgFormato, msgExtra, new Date().getHours());
    $('msg-texto').textContent = t;
    $('msg-whatsapp').href = 'https://wa.me/?text=' + encodeURIComponent(t);
}
function verMensaje(r) {
    msgR = r;
    msgFormato = leer('revision_msg_formato_' + r.tipo, '') || sugerido(r);
    if (!FORMATOS.some(function (f) { return f[0] === msgFormato; })) msgFormato = 'corto';
    msgExtra = leer('revision_msg_extra_' + r.id, {}) || {};
    $('msg-formato').innerHTML = FORMATOS.map(function (f) { return '<option value="' + f[0] + '"' + (f[0] === msgFormato ? ' selected' : '') + '>' + f[1] + '</option>'; }).join('');
    pintarMensaje();
    $('dlg-msg').showModal();
}
// ✅ Sin novedad de LV/RyT tocado en el mapa sin señal (mapa/cola_sn.js)
async function subirDelMapa() {
    var r = await subirSN(localStorage, supabase, usuarioId), n = r.subidas.filter(function (s) { return s.que === 'rev'; }).map(function (s) { return s.fila; });
    if (!n.length) return;
    revisiones = revisiones.filter(function (x) { return !n.some(function (y) { return y.id === x.id; }); }).concat(n);
    escribir(CACHE, revisiones); pintarLista();
    toast('Se ' + (n.length === 1 ? 'envió 1 revisión marcada' : 'enviaron ' + n.length + ' revisiones marcadas') + ' en el mapa sin señal.');
}
async function sincronizar() {
    subirDelMapa();
    var pendientes = valoresCola();
    if (!pendientes.length) return;
    var enviadas = 0;
    for (var i = 0; i < pendientes.length; i++) {
        var hecho = await enviar(pendientes[i]);
        if (!hecho) continue;
        delete cola[hecho.id]; enviadas++;
        revisiones = revisiones.filter(function (x) { return x.id !== hecho.id; }).concat(hecho);
    }
    escribir(COLA, cola); escribir(CACHE, revisiones);
    if (enviadas) { toast(enviadas === 1 ? 'Se envió 1 revisión guardada en el celular.' : 'Se enviaron ' + enviadas + ' revisiones guardadas en el celular.'); pintarLista(); }
}
function guardarMarcaRev(m) {
    if (m) { escribir(MARCA_REV, m); return; }
    delete memoria[MARCA_REV];
    try { localStorage.removeItem(MARCA_REV); } catch (e) { /* queda el respaldo, que se borra abajo */ }
    respaldoBorrar(PREFIJO + MARCA_REV).catch(function () {});
}
async function cargar() {
    if (!configurado) { $('estado').textContent = 'Falta la conexión con Supabase (.env). Lo que guarde queda en este equipo.'; return pintarLista(); }
    $('estado').textContent = revisiones.length ? '' : 'Cargando…';
    // La lista ya pintada es la copia. Si es de hoy y de esta cuenta, solo llega lo que cambió; una vez al día, todo.
    var marca = leer(MARCA_REV, null);
    var copia = revisiones.slice();
    var dia = hoy();
    var p = planDelta(marca, usuarioId || '', dia, copia);
    var filas;
    try {
        filas = await porPartes(async function (a, b) {
            var q = supabase.from('revisiones').select('*').order('creado').order('id').range(a, b);
            if (!p.completo) q = q.gte('actualizado', p.desde);
            var res = await q;
            if (res.error) throw res.error;
            return res.data;
        });
    } catch (e) {
        $('estado').textContent = 'Sin conexión: se muestra lo guardado en este celular.';
        return pintarLista();
    }
    var ap = aplicarDelta(copia, filas, p.completo, marca, usuarioId || '', dia, 'id');
    revisiones = ap.filas;
    escribir(CACHE, revisiones);
    guardarMarcaRev(ap.marca);
    $('estado').textContent = '';
    pintarLista();
    leerBase(supabase).then(function (b) { baseInfo = b; pintarReporte(); });
    sincronizar();
}
// El administrador ve las de todos, pero la base solo deja cambiar o borrar a quien la registró
function esAjena(r) { return !!(r.usuario && usuarioId && r.usuario !== usuarioId); }
async function eliminar(id) {
    if (!await confirmar('¿Eliminar esta revisión?', '', 'Eliminar')) return;
    var sinSubir = cola[id], fila = null;
    var enBase = function () { return revisiones.some(function (r) { return r.id === id; }); };
    try {
        if (await eliminarRevision({ enBase: enBase,
            borrarEnBase: function () { return borrarFila(supabase, 'revisiones', id, function (f) { fila = f; }); },
            borrarEnCola: function () { if (cola[id]) { delete cola[id]; escribir(COLA, cola); } } }, id) === 'ajeno') return toast('La registró otra persona: solo ella la puede borrar.');
    } catch (e) { return toast('No se eliminó: ' + textoError(e) + '.'); }
    if (enBase()) { revisiones = revisiones.filter(function (r) { return r.id !== id; }); escribir(CACHE, revisiones); }
    pintarLista();
    if (fila || sinSubir) ofrecerDeshacer('Revisión eliminada.', async function () {
        if (fila) { fila = await reponerFila(supabase, 'revisiones', fila); revisiones = revisiones.filter(function (r) { return r.id !== id; }).concat([fila]); escribir(CACHE, revisiones); }
        if (sinSubir) { cola[id] = sinSubir; escribir(COLA, cola); sincronizar(); }
        pintarLista();
    });
}

// ---------- Lo revisado en el día y el reporte ----------
function delDia(dia) {
    var ids = {}, out = [];
    valoresCola().concat(revisiones).forEach(function (r) { if (r.fecha === (dia || fecha) && !ids[r.id]) { ids[r.id] = 1; out.push(r); } });
    return out;
}
function todas() {
    var ids = {}, out = [];
    valoresCola().concat(revisiones).forEach(function (r) { if (!ids[r.id]) { ids[r.id] = 1; out.push(r); } });
    return out;
}
function filtrosPuestos() {
    return { texto: $('f-texto').value, tipo: $('f-tipo').value, zona: $('f-zona').value, turno: $('f-turno').value, dia: $('f-dia').value, usuario: $('f-usuario').value, estado: filtroEstado };
}
function llenarSelect(id, titulo, valores) {
    var el = $(id), actual = el.value;
    el.innerHTML = '<option value="">' + titulo + ': todos</option>' + valores.map(function (v) { return '<option value="' + esc(v[0]) + '">' + esc(v[1]) + '</option>'; }).join('');
    el.value = valores.some(function (v) { return v[0] === actual; }) ? actual : '';
}
function llenarFiltros(lista) {
    var unicos = function (fn) { return lista.map(fn).filter(function (v, i, a) { return v && a.indexOf(v) === i; }); };
    llenarSelect('f-zona', 'Zona', unicos(function (r) { return String(r.zona || ''); }).sort(function (a, b) { return Number(a) - Number(b) || a.localeCompare(b); }).map(function (z) { return [z, 'Zona ' + z]; }));
    llenarSelect('f-turno', 'Turno', TURNOS.filter(function (t) { return lista.some(function (r) { return r.turno === t; }); }).map(function (t) { return [t, t]; }));
    llenarSelect('f-dia', 'Día', unicos(function (r) { return r.fecha; }).sort().reverse().map(function (d) { return [d, nombreDia(d)]; }));
    var ids = Object.keys(usuarios);
    $('f-usuario').hidden = !ids.length;
    if (ids.length) llenarSelect('f-usuario', 'Usuario', ids.map(function (i) { return [i, usuarios[i]]; }));
}
function pintarResumen(base) {
    var con = base.filter(tieneNovedad).length;
    var caja = $('resumen'), foco = caja.contains(document.activeElement) ? document.activeElement.dataset.estado : null;
    caja.innerHTML = [['', base.length, 'Revisiones'], ['novedad', con, 'Con novedad'], ['ok', base.length - con, 'Sin novedad']].map(function (t) {
        var puesta = filtroEstado === t[0];
        return '<button type="button" class="tarjeta' + (puesta ? ' activa' : '') + '" data-estado="' + t[0] + '" aria-pressed="' + puesta + '"><span class="num">' + t[1] + '</span><span class="tit">' + t[2] + '</span></button>';
    }).join('');
    // Al repintar, el cursor del teclado se queda en la misma tarjeta
    if (foco !== null) caja.querySelector('[data-estado="' + foco + '"]').focus({ preventScroll: true });
}
function paginador(total) {
    var paginas = Math.ceil(total / porPagina);
    if (paginas < 2) return '';
    return '<div class="paginador"><button type="button" class="secundario pequeno" data-pagina="' + (pagina - 1) + '"' + (pagina === 1 ? ' disabled' : '') + '>‹ Anterior</button>' +
        '<span class="sub">' + ((pagina - 1) * porPagina + 1) + '–' + Math.min(pagina * porPagina, total) + ' de ' + total + ' · Página ' + pagina + ' de ' + paginas + '</span>' +
        '<button type="button" class="secundario pequeno" data-pagina="' + (pagina + 1) + '"' + (pagina === paginas ? ' disabled' : '') + '>Siguiente ›</button></div>';
}
var RESPUESTA = { si: 'Cumple', no: 'No cumple', na: 'N/A', '': 'Sin marcar' };
function puntos(lista, siNo) {
    return lista.map(function (p) { return '<div class="punto"><span>' + esc(p[0]) + '</span><span class="' + (p[1] || 'sin-marcar') + '">' + (siNo && p[1] ? (p[1] === 'si' ? 'Sí' : 'No') : RESPUESTA[p[1]]) + '</span></div>'; }).join('');
}
function enlaceHtml(u) { u = enlaceSeguro(u); return u ? '<div class="bloque"><a href="' + esc(u) + '" target="_blank" rel="noopener">🔗 Ver evidencia</a></div>' : ''; }
function detalle(r) {
    var it = r.items || {}, ins = !!checklistDe(r).grupos, extra = [it.contratista && 'Contratista: ' + it.contratista, it.verificacion && 'Verificación: ' + it.verificacion].filter(Boolean).join(' · ');
    return '<div class="detalle-grid"><div class="detalle-bloque"><h4>' + (ins ? 'Personal y servicio' : 'De la ruta') + '</h4>' + (extra ? '<div class="sub">' + esc(extra) + '</div>' : '') + puntos(detalleRuta(r), ins) +
            (r.novedad ? '<div class="bloque">' + esc(r.novedad) + '</div>' : '') + enlaceHtml(r.enlace) + '</div>' +
        (ins ? [] : r.operarios || []).map(function (o, k) {
            return '<div class="detalle-bloque"><h4>' + esc(o.nombre || (r.tipo === 'ryt' ? 'Tripulante ' : 'Operario ') + (k + 1)) + '</h4>' +
                detalleOperario(r.tipo, o, r).map(function (g) { return '<div class="grupo-item">' + esc(g[0]) + '</div>' + puntos(g[1]); }).join('') +
                (o.novedad ? '<div class="bloque">' + esc(o.novedad) + '</div>' : '') + enlaceHtml(o.enlace) + '</div>';
        }).join('') + '</div>';
}
// ---------- Guía dominical: lo que toca según el turno y cuánto lleva ----------
function claveGuia(dia) { return turnoGuia(leer, dia || fecha); }
// El día de la guía: el que se está viendo; hoy de madrugada, en el turno de la noche, el día en que empezó
function fechaGuia() { return fecha === hoy() ? diaGuia(leer, fecha, new Date().getHours()) : fecha; }
// ¿El día siguiente es un lunes festivo? (cuenta para la noche del domingo)
function lunesFestivoSiguiente(dia) {
    var manana = new Date((dia || fecha) + 'T12:00:00Z'); manana.setUTCDate(manana.getUTCDate() + 1);
    return manana.getUTCDay() === 1 && esFestivo(manana.toISOString().slice(0, 10));
}
function marcasGuia(c, dia) { return leer('revision_guia_' + (dia || fecha) + '_' + c, {}); }
function pintarGuia() {
    var dia = fechaGuia(), ver = esFestivo(dia);
    $('guia').hidden = !ver;
    if (!ver) return;
    var c = claveGuia(dia), nombre = (dia !== fecha ? 'sigue la noche de ayer · ' : '') + nombreFestivo(dia);
    $('guia-turno').innerHTML = '<option value="">Elija su turno…</option>' + Object.keys(GUIA).map(function (k) {
        return '<option value="' + k + '"' + (k === c ? ' selected' : '') + '>' + esc(GUIA[k].nombre + ' (' + GUIA[k].horario + ')') + '</option>';
    }).join('');
    $('guia-mapa').hidden = !c || !permitida('mapa');
    if (!c) { $('guia-cuenta').textContent = '· ' + nombre; $('guia-barra').style.width = 0; $('guia-items').innerHTML = '<div class="sub">Elija su turno para ver lo que toca hoy.</div>'; return; }
    // Solo las revisiones propias de ese día: la guía es de cada inspector, y el administrador ve las de todos
    // De madrugada cuentan las de la noche registradas antes y después de las 12
    var delTurno = dia === fecha ? delDia() : delDia(dia).concat(delDia()).filter(function (r) { return r.turno === 'Noche'; });
    var mias = delTurno.filter(function (r) { return !usuarioId || !r.usuario || r.usuario === usuarioId; });
    var marcas = marcasGuia(c, dia), a = avanceGuia(c, mias, marcas, lunesFestivoSiguiente(dia));
    $('guia-mapa').href = enlaceMapa(c);
    $('guia-cuenta').textContent = '· ' + nombre + ' · ' + a.hechos + ' de ' + a.total + (a.hechos === a.total ? ' ✓ Completo' : '');
    $('guia-barra').style.width = Math.round(100 * a.hechos / a.total) + '%';
    $('guia-items').innerHTML = a.items.map(function (i) {
        var url = permitida('mapa') ? enlaceMapa(c, i.id) : '';
        var mapa = url ? '<a class="boton secundario pequeno" href="' + url + '" title="Ver en el mapa: ' + esc(i.texto) + '">🗺️ Mapa</a>' : '';
        var cab = i.tipo
            ? '<span class="guia-marca">' + (i.hecho ? '✅' : '⬜') + '</span><span class="guia-txt">' + esc(i.texto) + ' <b>' + i.lleva + ' de ' + i.meta + '</b></span>' +
                (i.hecho ? '' : '<button type="button" class="secundario pequeno" data-guia-nueva="' + i.tipo + '" data-zona="' + i.zona + '">+ Registrar</button>')
            : '<label class="guia-check"><input type="checkbox" data-guia-marca="' + i.id + '"' + (i.hecho ? ' checked' : '') + '><span class="guia-txt">' + esc(i.texto) +
'</span></label>';
        // Al marcar las pruebas de alcoholemia: el mensaje de inicio para el grupo, listo para copiar o mandar
        var alco = i.id === 'alcoholemia' && i.hecho ? mensajeAlcoholemia(GUIA[c].turno, !!marcas.alco_neg) : '';
        var msg = alco ? '<div class="guia-alco"><span class="sub">📲 Mensaje para el grupo' + (marcas.alco_neg ? '' : ' (marque «todas negativas» si no hubo positivos)') + '</span>' +
            '<button type="button" class="secundario pequeno" data-alco-copiar>📋 Copiar</button>' +
            '<a class="boton primario pequeno" target="_blank" rel="noopener" href="https://wa.me/?text=' + encodeURIComponent(alco) + '">WhatsApp</a></div>' : '';
        var ayuda = i.id === 'ciclovia' ? textoCiclovia(dia) : i.ayuda;
        return '<div class="guia-fila' + (i.hecho ? ' hecha' : '') + (mapa ? ' con-mapa' : '') + '">' + cab + mapa + (ayuda ? '<div class="sub guia-ayuda">' + esc(ayuda) + '</div>' : '') + msg + '</div>';
    }).join('') + (GUIA[c].pendiente ? '<div class="guia-pendiente"><b>👀 Estar pendiente toda la noche</b>' + GUIA[c].pendiente.map(function (t) { return '<div>' + esc(t) + '</div>'; }).join('') + '</div>' : '');
}
// En la línea del celular: Hoy, Ayer, Mañana, o el día y el mes
function diaCorto(iso) {
    var nombre = nombreDia(iso);
    return nombre.length <= 6 ? nombre : iso.slice(8, 10) + '/' + iso.slice(5, 7);
}
function pintarLista() {
    var total = todas();
    pintarGuia();
    llenarFiltros(total);
    $('dia-nombre').textContent = nombreDia(fecha);
    $('dia-fecha').value = fecha;
    $('sin-enviar').hidden = !valoresCola().length;
    $('sin-enviar').textContent = '📴 ' + valoresCola().length + ' sin enviar: se envían solas al volver la señal.';
    var f = filtrosPuestos();
    pintarResumen(filtrarRevisiones(total, f, true));
    $('btn-limpiar').hidden = !FILTROS.some(function (id) { return $(id).value; }) && !filtroEstado;
    var lista = ordenarRevisiones(filtrarRevisiones(total, f));
    pintarReporte();
    if (!lista.length) {
        $('tabla').innerHTML = '<div class="vacio-lista">' + (total.length ? 'Ninguna revisión coincide con los filtros.' : 'Aún no hay revisiones. Use "+ Nueva revisión".') + '</div>';
        return;
    }
    var firma = FILTROS.map(function (id) { return $(id).value; }).join('|') + filtroEstado;
    if (firma !== firmaFiltros) { firmaFiltros = firma; pagina = 1; }
    pagina = Math.min(pagina, Math.ceil(lista.length / porPagina));
    var trozo = lista.slice((pagina - 1) * porPagina, pagina * porPagina), con = lista.filter(tieneNovedad).length;
    $('tabla').innerHTML =
        '<div class="conteo-lista"><span><b>' + lista.length + (lista.length === 1 ? ' revisión' : ' revisiones') + '</b>' + (lista.length !== total.length ? ' de ' + total.length : '') +
            ' · ' + con + ' con novedad · ' + (lista.length - con) + ' sin novedad</span>' +
            '<label class="por-pagina">Mostrar <select data-por-pagina aria-label="Revisiones por página">' + TAMANOS.map(function (n) { return '<option' + (n === porPagina ? ' selected' : '') + '>' + n + '</option>'; }).join('') + '</select></label></div>' +
        paginador(lista.length) +
        '<table><thead><tr><th>Ruta</th><th>Servicio</th><th>Fecha y turno</th><th>Personas</th><th>Estado</th><th>Novedades</th><th></th></tr></thead><tbody>' +
        trozo.map(function (r) {
            var nov = novedadesDe(r).filter(function (n) { return !/^evidencia: |, evidencia: /i.test(n); }), falta = sinMarcar(r), n = checklistDe(r).grupos ? 0 : (r.operarios || []).length;
            var quien = usuarios[r.usuario] ? '👤 ' + esc(usuarios[r.usuario]) : '';
            return '<tr class="fila-rev' + (abiertos[r.id] ? ' abierta' : '') + '" data-fila="' + esc(r.id) + '">' +
                '<td class="c-ruta"><span class="tit-ruta">' + esc(nombreRevision(r)) + '</span><div class="sub">' + (r.zona ? 'Zona ' + esc(r.zona) : 'Sin zona') + '</div></td>' +
                '<td class="c-extra">' + esc(TIPOS[r.tipo]) + '</td>' +
                '<td class="c-fecha"><span class="solo-pc">' + esc(nombreDia(r.fecha)) + '</span><span class="solo-cel">' + esc(diaCorto(r.fecha)) + '</span><div class="sub">' + esc(r.turno) + (quien ? '<span class="solo-pc"> · ' + quien + '</span>' : '') + '</div></td>' +
                '<td class="c-extra">' + (n ? n + (n === 1 ? ' persona' : ' personas') : esc((r.items || {}).contratista || '—')) + (quien ? '<span class="solo-cel"> · ' + quien + '</span>' : '') + (falta ? '<div class="sub">' + falta + ' sin marcar</div>' : '') + '</td>' +
                '<td class="c-estado"><span class="badge ' + (nov.length ? 'novedad"><span class="solo-pc">CON </span>NOVEDAD' : 'ok"><span class="solo-pc">SIN NOVEDAD</span><span class="solo-cel">OK</span>') + '</span>' + (cola[r.id] ? '<div class="c-cola"><span class="badge local">📴<span class="solo-pc"> Sin enviar</span></span></div>' : '') + '</td>' +
                '<td class="c-extra">' + (nov.length ? nov.map(function (x) { return '<span class="chip-no">' + esc(x) + '</span>'; }).join('') : '<span class="sub">Ninguna</span>') + '</td>' +
                '<td class="acciones"><button type="button" class="secundario pequeno" data-ver="' + esc(r.id) + '" aria-expanded="' + !!abiertos[r.id] + '">' + (abiertos[r.id] ? 'Ocultar ▴' : 'Ver detalles ▾') + '</button>' +
                    '<button type="button" class="secundario pequeno" data-mensaje="' + esc(r.id) + '">📋 Mensaje</button>' +
                    (esAjena(r) ? '' : '<button type="button" class="secundario pequeno" data-editar="' + esc(r.id) + '">Editar</button>' +
                    '<button type="button" class="peligro pequeno" data-eliminar="' + esc(r.id) + '">Eliminar</button>') + '</td></tr>' +
                '<tr class="fila-detalle"' + (abiertos[r.id] ? '' : ' hidden') + '><td colspan="7">' + detalle(r) + '</td></tr>';
        }).join('') + '</tbody></table>' + paginador(lista.length);
}
// El turno que dice el reporte: el elegido, el único del día o, si aún no hay revisiones, el de la guía
function tituloReporte(turnos) {
    if (turnoReporte) return turnoReporte;
    if (turnos.length) return turnos.length === 1 ? turnos[0] : '';
    return esFestivo(fecha) && claveGuia() ? GUIA[claveGuia()].turno : '';
}
function pintarReporte() {
    var lista = delDia(), turnos = lista.map(function (r) { return r.turno; }).filter(function (t, i, a) { return t && a.indexOf(t) === i; });
    if (turnoReporte && turnos.indexOf(turnoReporte) === -1) turnoReporte = '';
    $('r-turno').innerHTML = '<option value="">Todos los turnos</option>' + TURNOS.filter(function (t) { return turnos.indexOf(t) !== -1; }).map(function (t) { return '<option' + (t === turnoReporte ? ' selected' : '') + '>' + t + '</option>'; }).join('');
    $('r-final').checked = reporteFinal;
    var elegidas = turnoReporte ? lista.filter(function (r) { return r.turno === turnoReporte; }) : lista;
    var titulo = tituloReporte(turnos);
    // Lo escrito a mano queda en este equipo, por día y turno
    // Domingos y festivos: el parcial por zona y el final por actividades, salvo que ese día se haya elegido otro
    // El turno de la mañana (Occidente u Oriente) sale por zonas con despacho, parcial y final
    var cG = esFestivo(fecha) ? claveGuia() : '', conRegion = cG && GUIA[cG].region && (!titulo || GUIA[cG].turno === titulo);
    $('r-formato').value = leer('revision_formato_' + fecha, '') || (esFestivo(fecha) ? (conRegion ? 'zonas' : reporteFinal ? (titulo === 'Noche' ? 'detalle' : 'actividades') : 'domingo') : leer('revision_formato', '') || 'actividades');
    var formato = $('r-formato').value, porZona = formato === 'zona', extra = leer('revision_extra_' + fecha + '_' + titulo, {});
    $('r-extras').hidden = porZona;
    $('r-campo-despacho').hidden = formato !== 'detalle' && formato !== 'zonas';
    $('r-despacho').placeholder = formato === 'zonas' ? 'Otras tripulaciones, una por renglón: Ruta 919220 - C584' : 'Control 669 Z1 R0119220\nAcompañamiento en pruebas de alcoholemia: negativas';
    $('r-vias').placeholder = formato === 'zonas' ? 'Un renglón por zona:\nZona 2: Carrera 65, Autopista Norte, Av Regional\nZona 4: Av San Juan, Carrera 70' : 'Se efectuó recorrido de inspección por Avenida Oriental, San Juan…';
    ['despacho', 'vias', 'rcd', 'otras'].forEach(function (k) { if (document.activeElement !== $('r-' + k)) $('r-' + k).value = extra[k] || ''; });
    // Lo marcado en la guía entra al reporte, antes de lo escrito a mano (si el reporte es de otro turno, no)
    var cGuia = esFestivo(fecha) ? claveGuia() : '', delTurno = cGuia && (!titulo || GUIA[cGuia].turno === titulo);
    var guia = delTurno ? lineasGuia(cGuia, marcasGuia(cGuia), lunesFestivoSiguiente()) : { despacho: [], otras: [] };
    var unir = function (lista, texto) { return lista.concat(texto ? [texto] : []).join('\n'); };
    var otras = guia.otras;
    if (extra.vias) otras = otras.filter(function (l) { return l !== 'Se verifican las vías principales durante las rutas de limpieza vial'; }); // ya están escritas una por una
    var op = { turno: titulo, final: reporteFinal, vias: extra.vias, rcd: extra.rcd, conAdicional: !!String(extra.otras || '').trim(),
        despacho: formato === 'detalle' ? unir(guia.despacho, extra.despacho) : extra.despacho,
        otras: unir((formato === 'detalle' ? [] : guia.despacho.map(function (l) { return 'Despacho: ' + l; })).concat(otras), extra.otras) };
    op.fecha = fecha;
    if (formato === 'zonas') {
        // Como el reporte de la interventoría: de la guía solo la alcoholemia; lo demás de la guía es la lista de chequeo
        var mg = delTurno ? marcasGuia(cGuia) : {};
        op = { final: reporteFinal, fecha: fecha, region: delTurno ? GUIA[cGuia].region || '' : '', despacho: extra.despacho, vias: extra.vias,
            otras: unir(extra.rcd ? ['RCD y voluminosos: ' + extra.rcd] : [], extra.otras), alcoholemiaRes: mg.alcoholemia ? (mg.alco_neg ? 'neg' : 'si') : '' };
    }
    var texto = formato === 'zonas' ? textoZonasDespacho(elegidas, op) : porZona ? textoReporte(elegidas, op) : formato === 'domingo' ? textoDomingo(elegidas, op) : formato === 'detalle' ? textoDetalle(elegidas, op) : textoActividades(elegidas, op);
    $('vista-previa').textContent = texto || 'Guarde una revisión y aquí queda el reporte para el grupo.';
    $('btn-whatsapp').href = 'https://wa.me/?text=' + encodeURIComponent(texto);
    $('btn-copiar').disabled = !texto;
    $('btn-whatsapp').hidden = !texto;
    pintarBase(elegidas);
}
// ---------- 📚 Base de información: vías por zona para marcar y frases para tocar (base.html, ../base_info.js) ----------
// rbAbierta: lo que el usuario abrió o cerró a mano; si no lo ha tocado, abierta la zona revisada hoy o con algo marcado
var baseInfo = copiaBase().filter(function (f) { return f.activo !== false; }), rbAbierta = {};
function pintarBase(elegidas) {
    var zonasDia = elegidas.map(function (r) { return String(r.zona || '').trim(); }).filter(function (z, i, a) { return z && a.indexOf(z) === i; });
    var porZona = viasPorZona(baseInfo), vias = $('r-vias').value;
    var zonas = Object.keys(porZona).filter(Boolean).sort(function (a, b) { return (zonasDia.indexOf(a) === -1) - (zonasDia.indexOf(b) === -1) || ordenZonasBase(a, b); });
    $('rb-vias').innerHTML = zonas.length ? zonas.map(function (z) {
        var lista = porZona[z], puesta = function (v) { return viaMarcada(vias, z, v); }, n = lista.filter(puesta).length;
        return '<details class="rb-zona" data-rb-zona="' + z + '"' + ((z in rbAbierta ? rbAbierta[z] : zonasDia.indexOf(z) !== -1 || n) ? ' open' : '') + '><summary>Zona ' + esc(z) +
            ' <span class="rb-cuenta">' + n + ' de ' + lista.length + '</span>' + (zonasDia.indexOf(z) !== -1 ? '<span class="rb-hoy">revisada hoy</span>' : '') + '</summary>' +
            '<div class="rb-chks">' + lista.map(function (v) {
                return '<label class="rb-chk"><input type="checkbox" data-rb-via="' + esc(v) + '" data-zona="' + z + '"' + (puesta(v) ? ' checked' : '') + '>' + esc(v) + '</label>';
            }).join('') + '<button type="button" class="secundario pequeno rb-todas" data-rb-todas="' + z + '" data-si="1"' + (n === lista.length ? ' disabled' : '') + '>☑ Marcar todas</button>' +
            '<button type="button" class="secundario pequeno rb-todas" data-rb-todas="' + z + '"' + (n ? '' : ' disabled') + '>☐ Quitar todas</button></div></details>';
    }).join('') : '<span class="rb-vacio">📚 Las vías de cada zona se cargan en ⋯ Más › Base de información y aquí salen para marcar.</span>';
    var frases = function (clases, campo) {
        var texto = $('r-' + campo).value;
        return clases.map(function (c) {
            var lista = mensajesDe(baseInfo, c[0], zonasDia);
            return lista.length ? '<div class="rb-grupo"><b>' + esc(c[1]) + '</b>' + lista.map(function (t) {
                return '<button type="button" class="rb-frase" data-rb-frase="' + esc(t) + '" data-campo="' + campo + '" aria-pressed="' + tieneRenglon(texto, t) + '">' + esc(t) + '</button>';
            }).join('') + '</div>' : '';
        }).join('');
    };
    $('rb-rcd').innerHTML = frases(CLASES_MENSAJE.filter(function (c) { return c[0] !== 'otras'; }), 'rcd');
    $('rb-otras').innerHTML = frases(CLASES_MENSAJE.filter(function (c) { return c[0] === 'otras'; }), 'otras');
}
// Lo marcado se escribe en el campo y se guarda como si se hubiera escrito a mano (el mismo evento input)
function ponerEnCampo(campo, texto) {
    var t = $('r-' + campo);
    t.value = texto;
    t.dispatchEvent(new Event('input', { bubbles: true }));
}
function copiar() {
    var t = $('vista-previa').textContent;
    navigator.clipboard.writeText(t).then(function () { toast('Reporte copiado.'); }, function () { toast('No se pudo copiar: seleccione el texto y cópielo.'); });
}

function arrancarEventos() {
    ['r-despacho', 'r-vias', 'r-rcd', 'r-otras'].forEach(function (id) { ponerDictado($(id), toast); });
    bloqueo = bloqueoCierre($('dlg'), [$('dlg-cerrar'), $('btn-cancelar')], { tarde: function () { toast('La base tarda en responder. Puede cerrar: lo que se envió sigue su curso.'); } });
    $('tipos').onclick = function (ev) {
        var b = ev.target.closest('[data-tipo]');
        if (!b || bloqueo.puesto() || b.dataset.tipo === form.tipo) return;
        retirarDeshacer();
        form.tipo = b.dataset.tipo;
        // Cada tipo tiene su lista de puntos; la marca de uno no cuenta en otro
        form.items = itemsNuevos(form.tipo); form.operarios = form.tipo === 'plan' ? [operarioVacio()] : [];
        pintarForm(); guardarBorrador();
    };
    $('form').addEventListener('input', function (ev) {
        var t = ev.target;
        if (t.dataset.campo) {
            form[t.dataset.campo] = t.value;
            if (t.dataset.campo === 'turno') escribir('revision_turno_' + hoy(), t.value);
            if (t.dataset.campo === 'ruta' && zonaDeCodigo(t.value)) { form.zona = zonaDeCodigo(t.value); $('form').querySelector('[data-campo="zona"]').value = form.zona; }
            pintarRepetida();
        } else if (t.dataset.opCampo) form.operarios[+t.closest('[data-op]').dataset.op][t.dataset.opCampo] = t.value;
        guardarBorrador();
    });
    $('form').addEventListener('change', function (ev) {
        // Listas del formato instrumento. Despacho también marca en_despacho (reporte de la noche y revisiones repetidas)
        var ic = ev.target.dataset && ev.target.dataset.itemCampo;
        if (ic) {
            if (ev.target.value) form.items[ic] = ev.target.value; else delete form.items[ic];
            if (ic === 'verificacion') { if (ev.target.value === 'Despacho') form.items.en_despacho = 'si'; else delete form.items.en_despacho; pintarRepetida(); }
            if (ic === 'contratista' && form.zona) { var cz = leer('revision_contratistas', {}) || {}; cz[String(form.zona).trim()] = ev.target.value; escribir('revision_contratistas', cz); }
            return guardarBorrador();
        }
        if (ev.target.hasAttribute('data-fotos')) {
            // Volver a elegir reemplaza las anteriores
            fotosForm = Array.from(ev.target.files || []); ev.target.value = '';
            $('rev-fotos-txt').textContent = textoFotos();
            return;
        }
        if (!ev.target.hasAttribute('data-en-despacho')) return;
        if (ev.target.checked) form.items.en_despacho = 'si'; else delete form.items.en_despacho;
        pintarRepetida();
        guardarBorrador();
    });
    $('form').addEventListener('click', function (ev) {
        var m = ev.target.closest('[data-item]');
        if (m) {
            var donde = m.dataset.ambito === 'ruta' ? form.items : form.operarios[+m.dataset.ambito].items;
            // Tocar otra vez la misma opción la desmarca
            if (donde[m.dataset.item] === m.dataset.valor) delete donde[m.dataset.item]; else donde[m.dataset.item] = m.dataset.valor;
            m.parentNode.querySelectorAll('button').forEach(function (b) { b.setAttribute('aria-pressed', donde[m.dataset.item] === b.dataset.valor); });
            return guardarBorrador();
        }
        var y = window.scrollY;
        var t = ev.target.closest('[data-todo]');
        if (t) marcarTodo(t.dataset.todo);
        else if (ev.target.closest('[data-mas-op]')) form.operarios.push(operarioVacio());
        else if (ev.target.closest('[data-quitar-op]')) quitarOperario(+ev.target.closest('[data-quitar-op]').dataset.quitarOp);
        else return;
        pintarForm(); guardarBorrador();
        window.scrollTo(0, y);
    });
    $('btn-guardar').onclick = guardar;
    $('guia-turno').onchange = function () {
        escribir('revision_guia_turno_' + fechaGuia(), this.value);
        escribir('revision_guia_turno', this.value);
        // Las revisiones nuevas de hoy salen con ese turno
        if (this.value) escribir('revision_turno_' + hoy(), GUIA[this.value].turno);
        pintarGuia();
        pintarReporte();
    };
    $('guia-items').addEventListener('change', function (ev) {
        if (!ev.target.dataset.guiaMarca) return;
        var dia = fechaGuia(), c = claveGuia(dia), m = marcasGuia(c, dia);
        if (ev.target.checked) m[ev.target.dataset.guiaMarca] = 1; else delete m[ev.target.dataset.guiaMarca];
        escribir('revision_guia_' + dia + '_' + c, m);
        pintarGuia();
        pintarReporte();
    });
    $('guia-items').addEventListener('click', function (ev) {
        if (ev.target.closest('[data-alco-copiar]')) {
            var dia = fechaGuia(), c = claveGuia(dia), t = mensajeAlcoholemia(GUIA[c].turno, !!marcasGuia(c, dia).alco_neg);
            navigator.clipboard.writeText(t).then(function () { toast('Mensaje de alcoholemia copiado.'); }, function () { toast('No se pudo copiar: use el botón WhatsApp.'); });
            return;
        }
        var b = ev.target.closest('[data-guia-nueva]');
        if (!b) return;
        var deBase = b.dataset.guiaNueva === 'despacho', f = formVacio(deBase ? 'ryt' : b.dataset.guiaNueva, '', b.dataset.zona);
        if (deBase) { f.items.en_despacho = 'si'; f.items.verificacion = 'Despacho'; }
        f.fecha = fecha;
        f.turno = GUIA[claveGuia(fechaGuia())].turno;
        abrirForm(f);
    });
    $('msg-cerrar').onclick = function () { $('dlg-msg').close(); };
    $('msg-formato').onchange = function () { msgFormato = this.value; escribir('revision_msg_formato_' + msgR.tipo, msgFormato); pintarMensaje(); };
    $('msg-extra').addEventListener('click', function (ev) {
        var b = ev.target.closest('[data-msg-sn]');
        if (!b) return;
        msgExtra[b.dataset.msgSn] = b.dataset.valor; escribir('revision_msg_extra_' + msgR.id, msgExtra);
        b.parentNode.querySelectorAll('button').forEach(function (x) { x.setAttribute('aria-pressed', x === b); });
        pintarTextoMensaje();
    });
    $('msg-extra').addEventListener('input', function (ev) {
        var k = ev.target.dataset.msgCampo;
        if (!k) return;
        msgExtra[k] = ev.target.value; escribir('revision_msg_extra_' + msgR.id, msgExtra);
        pintarTextoMensaje();
    });
    $('msg-copiar').onclick = function () {
        navigator.clipboard.writeText($('msg-texto').textContent).then(function () { toast('Mensaje copiado.'); }, function () { toast('No se pudo copiar: seleccione el texto y cópielo.'); });
    };
    // Cancelar descarta lo escrito; cerrar con la × lo deja para seguir después
    $('btn-cancelar').onclick = function () { fotosForm = []; form = formVacio(form.tipo); guardarBorrador(); $('dlg').close(); };
    $('dlg-cerrar').onclick = function () { $('dlg').close(); };
    $('dlg').addEventListener('close', function () { if (!$('dlg').open) retirarDeshacer(); });
    // ☁️ Google Drive: conectar la cuenta (y, si la app no lo trae, el ID de cliente)
    var pintarDrive = function () {
        $('drive-id-caja').hidden = !!ID_CLIENTE;
        $('drive-id').value = idCliente(); $('drive-correo').value = correoDrive();
        $('drive-carpeta').value = carpetaPrincipal() === PRINCIPAL ? '' : carpetaPrincipal();
        $('drive-ruta').textContent = 'Los PDF quedan en: Mi unidad › ' + carpetaPrincipal() + ' › una carpeta por día (p. ej. ' + nombreCarpeta(hoy()).split(' › ').pop() + ').';
        $('drive-abrir').hidden = !ultimaCarpeta(); if (ultimaCarpeta()) $('drive-abrir').href = ultimaCarpeta();
        $('drive-estado').textContent = conectado() ? '✓ Conectado: los PDF van a «' + carpetaPrincipal() + '» › carpeta del día, en su Drive.' : idCliente() ? 'Sin conectar. Toque Conectar (o se conecta solo al guardar una revisión con fotos).' : 'Falta el ID de cliente de Google.';
        $('drive-desconectar').hidden = !conectado();
    };
    $('btn-drive').onclick = function () { pintarDrive(); $('dlg-drive').showModal(); };
    $('drive-cerrar').onclick = $('drive-x').onclick = function () { $('dlg-drive').close(); };
    $('drive-id').oninput = function () { fijarIdCliente(this.value); };
    $('drive-correo').oninput = function () { fijarCorreoDrive(this.value); };
    $('drive-carpeta').oninput = function () { fijarCarpetaPrincipal(this.value); $('drive-ruta').textContent = 'Los PDF quedan en: Mi unidad › ' + carpetaPrincipal() + ' › una carpeta por día.'; };
    $('drive-conectar').onclick = async function () {
        this.disabled = true; this.textContent = 'Conectando…';
        var ok = false;
        try { await conectar(false); ok = true; } catch (e) { toast(e.message); }
        this.disabled = false; this.textContent = 'Conectar'; pintarDrive();
        // Conectado: la ventana se cierra sola y el aviso dice a dónde van los PDF
        if (ok) { $('dlg-drive').close(); toast('Drive conectado: los PDF van a Mi unidad › ' + carpetaPrincipal() + ' › carpeta del día.'); }
    };
    $('drive-desconectar').onclick = function () { desconectar(); pintarDrive(); toast('Drive desconectado.'); };
    $('btn-nueva').onclick = function () {
        var b = leer(BORRADOR, null);
        // Un borrador con el checklist de antes (por operario) no se retoma: la revisión nueva va con las preguntas del instrumento
        abrirForm(b && CHECKLIST[b.tipo] && !esGuardada(b.id) && !esFormatoViejo(b) ? b : formVacio(b && CHECKLIST[b.tipo] ? b.tipo : form.tipo));
    };
    FILTROS.forEach(function (id) { $(id).addEventListener(id === 'f-texto' ? 'input' : 'change', pintarLista); });
    $('btn-limpiar').onclick = function () { FILTROS.forEach(function (id) { $(id).value = ''; }); filtroEstado = ''; pintarLista(); };
    $('resumen').onclick = function (ev) {
        var t = ev.target.closest('[data-estado]');
        if (t) { filtroEstado = t.dataset.estado; pintarLista(); }
    };
    $('tabla').addEventListener('change', function (ev) {
        if (!ev.target.matches('[data-por-pagina]')) return;
        var primera = (pagina - 1) * porPagina;
        porPagina = +ev.target.value;
        pagina = Math.floor(primera / porPagina) + 1;
        escribir('revisiones_por_pagina', porPagina);
        pintarLista();
    });
    $('tabla').onclick = function (ev) {
        var pg = ev.target.closest('[data-pagina]');
        if (pg) { pagina = +pg.dataset.pagina; pintarLista(); return $('tabla').scrollIntoView({ block: 'start' }); }
        var buscar = function (id) { return cola[id] || revisiones.find(function (x) { return x.id === id; }); };
        var me = ev.target.closest('[data-mensaje]');
        if (me) return verMensaje(buscar(me.dataset.mensaje));
        var e = ev.target.closest('[data-editar]');
        if (e) {
            var copia = JSON.parse(JSON.stringify(buscar(e.dataset.editar)));
            if (!copia.operarios.length && checklistDe(copia).operario.length) copia.operarios = [operarioVacio()];
            return abrirForm(copia);
        }
        var d = ev.target.closest('[data-eliminar]');
        if (d) return eliminar(d.dataset.eliminar);
        // Tocar la fila abre o cierra el detalle (salvo enlaces y controles)
        var fila = ev.target.closest('tr.fila-rev');
        if (!fila || ev.target.closest('a, input, select') || String(window.getSelection()).trim()) return;
        var id = fila.dataset.fila, abierto = abiertos[id] = !abiertos[id], ver = fila.querySelector('[data-ver]');
        fila.classList.toggle('abierta', abierto);
        fila.nextElementSibling.hidden = !abierto;
        ver.textContent = abierto ? 'Ocultar ▴' : 'Ver detalles ▾';
        ver.setAttribute('aria-expanded', abierto);
    };
    $('dia-fecha').onchange = function () { if (this.value) { fecha = this.value; pintarLista(); } };
    $('r-turno').onchange = function () { turnoReporte = this.value; pintarReporte(); };
    $('r-final').onchange = function () { reporteFinal = this.checked; pintarReporte(); };
    $('r-formato').onchange = function () {
        escribir('revision_formato_' + fecha, this.value);
        if (this.value !== 'domingo' && this.value !== 'detalle' && this.value !== 'zonas') escribir('revision_formato', this.value);
        pintarReporte();
    };
    $('r-extras').addEventListener('input', function (ev) {
        if (!ev.target.matches('textarea')) return; // las casillas de la base escriben en el campo y llaman aquí
        var clave = 'revision_extra_' + fecha + '_' + tituloReporte(delDia().map(function (r) { return r.turno; }).filter(function (t, i, a) { return t && a.indexOf(t) === i; }));
        var extra = leer(clave, {});
        extra[ev.target.id.slice(2)] = ev.target.value;
        escribir(clave, extra);
        pintarReporte();
    });
    $('r-extras').addEventListener('change', function (ev) {
        var c = ev.target.closest('[data-rb-via]');
        if (c) ponerEnCampo('vias', marcarVia($('r-vias').value, c.dataset.zona, c.dataset.rbVia, c.checked));
    });
    $('r-extras').addEventListener('click', function (ev) {
        var f = ev.target.closest('[data-rb-frase]'), todas = ev.target.closest('[data-rb-todas]');
        if (f) ponerEnCampo(f.dataset.campo, alternarRenglon($('r-' + f.dataset.campo).value, f.dataset.rbFrase));
        if (todas) {
            var z = todas.dataset.rbTodas;
            ponerEnCampo('vias', marcarVias($('r-vias').value, z, viasPorZona(baseInfo)[z] || [], !!todas.dataset.si));
        }
    });
    $('r-extras').addEventListener('toggle', function (ev) {
        var d = ev.target.closest && ev.target.closest('[data-rb-zona]');
        if (d) rbAbierta[d.dataset.rbZona] = d.open;
    }, true);
    $('btn-copiar').onclick = copiar;
    $('btn-recargar').onclick = cargar;
    window.addEventListener('online', sincronizar);
}

async function arrancar() {
    iniciarEncabezado();
    await recuperarRespaldo();
    pintarEstadoAlmacen();
    cola = leer(COLA, {});
    revisiones = leer(CACHE, []);
    // Desde la ficha de la ruta en el mapa: revision.html?tipo=lv&ruta=Z2R208LAS. Si no, sigue lo que se estaba escribiendo
    var q = new URLSearchParams(location.search), ruta = q.get('ruta'), tipo = CHECKLIST[q.get('tipo')] ? q.get('tipo') : 'lv';
    form = formVacio(tipo, ruta || '', q.get('zona') || '');
    var tam = leer('revisiones_por_pagina', 0);
    if (TAMANOS.indexOf(tam) !== -1) porPagina = tam;
    if (q.get('buscar')) $('f-texto').value = q.get('buscar');
    arrancarEventos();
    pintarForm();
    pintarLista();
    if (ruta) $('dlg').showModal();
    if (!configurado) return cargar();
    var usuario = await asegurarSesion(supabase);
    usuarioId = usuario.id;
    var salir = $('btn-salir');
    salir.hidden = false;
    salir.title = 'Cerrar sesión de ' + usuario.email;
    // La copia del equipo también se borra del respaldo; lo que aún no se ha enviado se queda
    salir.onclick = async function () {
        try {
            localStorage.removeItem(CACHE); localStorage.removeItem(MARCA_REV);
            await respaldoBorrar(PREFIJO + CACHE); await respaldoBorrar(PREFIJO + MARCA_REV);
        } catch (e) {}
        cerrarSesion(supabase);
    };
    // El administrador ve las de todos: quién registró cada una, y puede filtrar por usuario
    aplicarPermisos(supabase, usuario).then(async function (p) {
        if (!p.admin) return;
        var res = await supabase.from('perfiles').select('id, nombre').order('nombre');
        if (res.error) return;
        res.data.forEach(function (u) { usuarios[u.id] = u.nombre || u.id; });
        pintarLista();
    });
    cargar();
}

arrancar();
