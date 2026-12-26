// informe.html: "Reporte diario de actividades" de cada día, listo para copiar al grupo de WhatsApp.
// Se guarda solo al escribir en Supabase (public.informes, 0010_informe_pendientes.sql), una fila por usuario y fecha.
// Sugiere lo que ya quedó registrado ese día: visitas de subsanaciones (posoperación y durante la operación), novedades pasadas
// a subsanado, PQR visitados y respondidos, y pendientes marcados hechos.
import { confirmar } from '../subsanaciones/ui.js';
import './estilos.css';
import { iniciarEncabezado } from '../encabezado.js';
import { supabase, configurado } from '../supabase.js';
import { asegurarSesion, cerrarSesion, aplicarPermisos } from '../sesion.js';
import { esc, hoy, sumarDias, nombreDia, textoInforme, limpiarActividad, porCompletar, FECHA_BASE, BASE_INFORME, leerBase, faltanDeBase, frasesVisitas, cuentasVisitas, fraseSubsanadas, frasePqrRespondidas, fraseTramos, frasesRevisiones, fraseCriticos, frasesDescuentos, FRASES, FRASES_FACTURA, FRASES_RECORRIDO, FRASES_DOMINGO, FRASES_INFORMATIVOS, reponerEn } from './comun.js';
import { CLASES_MENSAJE, leerBase as leerBaseInfo, copiaBase as copiaBaseInfo, viasPorZona, mensajesDe, ordenZonas } from '../base_info.js';
import { resolverDia, sumarDeBase } from './dia_pendiente.js';
import { abrirProgramar } from '../whatsapp/programar.js';
import { textoError } from '../errores.js';
import { ofrecerDeshacer } from '../deshacer.js';
import { tieneNovedad } from '../revision/comun.js';

var CACHE = 'informes_cache', PREF_FECHA = 'informe_con_fecha', BASE_COPIA = 'informe_base', SIN_SUBIR = 'informes_sin_subir', VISTOS = 'informes_vistos';
var $ = function (id) { return document.getElementById(id); };
var usuario = null, fecha = hoy(), actividades = [], sugerencias = [], historial = [], descartadas = {};
var copia = {};   // { 'aaaa-mm-dd': [actividades] } la última copia en el equipo, para abrir sin señal
var base = BASE_INFORME.slice();   // «lo de siempre» (en la base: informes con fecha FECHA_BASE; copia en el equipo)

function toast(msg) {
    var t = $('toast');
    t.textContent = msg; t.classList.add('ver');
    clearTimeout(toast.t); toast.t = setTimeout(function () { t.classList.remove('ver'); }, Math.max(3000, msg.length * 60));
}
function copiar(texto) {
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(texto).then(function () { toast('Copiado: péguelo en el grupo.'); });
    var a = document.createElement('textarea');
    a.value = texto; document.body.appendChild(a); a.select();
    try { document.execCommand('copy'); toast('Copiado: péguelo en el grupo.'); } catch (e) { toast('No se pudo copiar: selecciónelo a mano.'); }
    a.remove();
    return Promise.resolve();
}
// «a las cuadrillas … .» sin llenar: se avisa (se copia igual, por si lo completa en WhatsApp)
function avisarIncompletas() {
    var f = porCompletar(actividades);
    if (f.length) setTimeout(function () { toast('Ojo: ' + (f.length === 1 ? 'una actividad quedó' : f.length + ' actividades quedaron') + ' sin completar: «' + f[0].slice(0, 70) + '…»'); }, 1200);
}
function guardarCopia() { try { localStorage.setItem(CACHE, JSON.stringify(copia)); } catch (e) {} }
// Días escritos en este equipo que la base todavía no tiene: { 'aaaa-mm-dd': hora del último cambio }
var sinSubir = {};
function marcarSinSubir(f, t) {
    if (t) sinSubir[f] = t; else delete sinSubir[f];
    try { localStorage.setItem(SIN_SUBIR, JSON.stringify(sinSubir)); } catch (e) { /* sin espacio */ }
}
// «actualizado» de la última versión de la base que se mostró de cada día (dia_pendiente.js)
var vistos = {}, diaLeido = '';   // diaLeido: el día abierto que sí se alcanzó a leer de la base
function marcarVisto(f, t) { vistos[f] = t || ''; try { localStorage.setItem(VISTOS, JSON.stringify(vistos)); } catch (e) { /* sin espacio */ } }
function alto(t) { t.style.height = 'auto'; t.style.height = t.scrollHeight + 'px'; }

// ---------- Actividades ----------
function pintarActividades() {
    $('estado').hidden = true;
    $('actividades').innerHTML = actividades.length ? actividades.map(function (a, i) {
        return '<div class="actividad" data-i="' + i + '"><span class="check" aria-hidden="true">✅</span>' +
            '<textarea rows="1" aria-label="Actividad ' + (i + 1) + '">' + esc(a) + '</textarea>' +
            '<span class="mover">' +
            (i > 0 ? '<button type="button" class="icono" data-subir title="Subir" aria-label="Subir">↑</button>' : '') +
            '<button type="button" class="icono quitar" data-quitar title="Quitar" aria-label="Quitar">×</button></span></div>';
    }).join('') : '<div class="vacio">Aún no hay actividades para este día. Agréguelas abajo o tome las sugeridas.</div>';
    $('actividades').querySelectorAll('textarea').forEach(alto);
    var faltan = faltanDeBase(actividades, base).length;
    $('btn-base-poner').hidden = !faltan;
    $('btn-base-poner').textContent = '📌 Poner lo de siempre' + (actividades.length && faltan ? ' (' + faltan + ' que faltan)' : '');
    pintarSugerencias();
    pintarVista();
}
function pintarVista() {
    var texto = textoInforme(actividades, { fecha: $('con-fecha').checked ? fecha : '' });
    $('vista-previa').textContent = actividades.some(function (a) { return a.trim(); }) ? texto : 'Agregue actividades y aquí queda el mensaje para el grupo.';
    $('btn-whatsapp').href = 'https://wa.me/?text=' + encodeURIComponent(texto);
}

function pintarSugerencias() {
    var ya = actividades.map(function (a) { return a.trim(); });
    var vis = sugerencias.filter(function (s) { return ya.indexOf(s.texto) < 0 && !descartadas[fecha + '|' + s.texto]; });
    $('sugerencias').innerHTML = vis.length ? '<p class="sub titulo-sugeridas">Sugeridas con lo que quedó registrado este día:</p>' + vis.map(function (s, i) {
        return '<div class="sugerencia"><span>' + esc(s.texto) + '<span class="origen">' + esc(s.origen) + '</span></span>' +
            '<button type="button" class="secundario pequeno" data-tomar="' + i + '">＋ Agregar</button>' +
            '<button type="button" class="icono quitar" data-descartar="' + i + '" title="No sugerir" aria-label="No sugerir">×</button></div>';
    }).join('') : '';
    pintarSugerencias.vis = vis;
}

// Guardado solo, un momento después de dejar de escribir
var espera = null;
function programarGuardado() {
    $('guardado').textContent = 'Sin guardar…';
    // Queda en el equipo de una vez: si se cierra la página o no hay señal, se sube al volver
    copia[fecha] = actividades.filter(function (a) { return a.trim(); });
    guardarCopia();
    marcarSinSubir(fecha, new Date().toISOString());
    clearTimeout(espera);
    espera = setTimeout(guardar, 900);
}
// -> true si la base lo guardó. Si se siguió escribiendo mientras subía, el día sigue pendiente
async function subirDia(f, lista) {
    var t = sinSubir[f], ahora = new Date().toISOString();
    var res = await supabase.from('informes').upsert({ usuario: usuario.id, fecha: f, actividades: lista, actualizado: ahora }, { onConflict: 'usuario,fecha' }).select('actualizado').single();
    if (res.error) return false;
    marcarVisto(f, res.data.actualizado);   // la hora que puso la base (0045)
    if (sinSubir[f] === t) marcarSinSubir(f, null);
    return true;
}
// Al abrir y al volver la señal: los días que quedaron en este equipo
async function subirPendientes() {
    if (!usuario) return;
    var dias = Object.keys(sinSubir).filter(function (f) { return f !== fecha; });
    for (var i = 0; i < dias.length; i++) {
        var f = dias[i], res = await supabase.from('informes').select('actividades, actualizado').eq('usuario', usuario.id).eq('fecha', f).maybeSingle();
        if (res.error) return;
        var d = resolverDia(copia[f], !!sinSubir[f], res.data, vistos[f]);
        copia[f] = d.actividades;
        guardarCopia();
        if (d.subir && !(await subirDia(f, d.actividades))) return;
    }
}
// Suma a la pantalla lo que venía de la base sin quitar el cursor de donde se está escribiendo
function traerDeBase(enviada, mezclada) {
    var junta = sumarDeBase(actividades, enviada, mezclada), n = junta.length - actividades.length;
    if (!n) return;
    var foco = document.activeElement, fila = foco && foco.tagName === 'TEXTAREA' && foco.closest('#actividades [data-i]');
    var i = fila ? +fila.dataset.i : -1, ini = fila ? foco.selectionStart : 0, fin = fila ? foco.selectionEnd : 0;
    actividades = junta;
    pintarActividades();
    var t = i < 0 ? null : $('actividades').querySelector('[data-i="' + (i + n) + '"] textarea');
    if (t) { t.focus(); t.setSelectionRange(ini, fin); }
}
async function guardar() {
    clearTimeout(espera); espera = null;
    var f = fecha, lista = actividades.map(limpiarActividad).filter(Boolean);
    copia[f] = lista;
    guardarCopia();
    if (!usuario) return;
    // Se escribió sin haber podido leer la base: primero se mira qué hay allá, para no borrarlo
    if (diaLeido !== f) {
        var hay = await supabase.from('informes').select('actividades, actualizado').eq('usuario', usuario.id).eq('fecha', f).maybeSingle();
        if (!hay.error) {
            var enviada = lista;
            lista = copia[f] = resolverDia(enviada, true, hay.data, vistos[f]).actividades;
            if (f === fecha) {
                diaLeido = f;
                traerDeBase(enviada, lista);
                copia[f] = actividades.filter(function (a) { return a.trim(); });   // con lo escrito mientras se leía
            }
            guardarCopia();
        }
    }
    if (!(await subirDia(f, lista))) {
        if (f === fecha) $('guardado').textContent = '📴 Guardado en este equipo: se sube al volver la señal';
        return;
    }
    if (f === fecha && !espera) $('guardado').textContent = '✓ Guardado';
    var h = historial.find(function (x) { return x.fecha === f; });
    if (h) h.n = lista.length; else historial.push({ fecha: f, n: lista.length });
    pintarHistorial();
}
function agregar(texto) {
    texto = limpiarActividad(texto);
    if (!texto) return false;
    actividades.push(texto);
    pintarActividades();
    programarGuardado();
    return true;
}

var retirarDeshacer = function () {};   // el aviso «Deshacer» es del día en pantalla
function quitarActividad(i) {
    var a = actividades.splice(i, 1)[0], dia = fecha;
    pintarActividades();
    programarGuardado();
    if (!a || !a.trim()) return;
    retirarDeshacer = ofrecerDeshacer('Actividad quitada.', async function () {
        if (fecha !== dia || actividades.indexOf(a) !== -1) return;
        actividades = reponerEn(actividades, i, a);
        pintarActividades();
        programarGuardado();
    });
}

// ---------- Día ----------
async function abrirDia(f) {
    if (espera) await guardar();
    if (f !== fecha) retirarDeshacer();
    fecha = f;
    diaLeido = '';
    $('dia-fecha').value = f;
    $('dia-nombre').textContent = nombreDia(f);
    $('dia-despues').disabled = f >= sumarDias(hoy(), 1);
    $('guardado').textContent = '';
    actividades = (copia[f] || []).slice();
    sugerencias = [];
    pintarActividades();
    pintarHistorial();
    if (!usuario) return;
    var res = await supabase.from('informes').select('actividades, actualizado').eq('usuario', usuario.id).eq('fecha', f).maybeSingle();
    if (f !== fecha) return;
    if (res.error) {
        if (/informes/.test(res.error.message) && /exist|schema/i.test(res.error.message)) toast('Falta crear la tabla del informe en Supabase (migración 0010_informe_pendientes.sql).');
        else toast('Se muestra la última copia: ' + textoError(res.error) + '.');
    } else if (!espera) {
        var dia = resolverDia(copia[f], !!sinSubir[f], res.data, vistos[f]);
        actividades = dia.actividades;
        diaLeido = f;
        marcarVisto(f, res.data && res.data.actualizado);
        if (dia.subir) {
            pintarActividades();
            await guardar();
        // Día nuevo (de hoy en adelante) sin nada todavía: va «lo de siempre» y se guarda; lo demás se agrega
        } else if (!res.data && f >= hoy() && base.length) {
            actividades = base.slice();
            pintarActividades();
            programarGuardado();
            toast('Se puso lo de siempre (' + base.length + '). Edítelo aquí mismo o agregue lo demás.');
        } else {
            copia[f] = actividades.slice();
            guardarCopia();
            pintarActividades();
        }
    }
    cargarSugerencias(f);
}

// Lo que ya está registrado ese día en la app: cada fuente por aparte, si una falla las otras igual salen
async function cargarSugerencias(f) {
    // Los PQR respondidos se reconocen por la hora del último cambio, en la hora de Colombia
    var desde = f + 'T00:00:00-05:00', hasta = sumarDias(f, 1) + 'T00:00:00-05:00';
    var [vis, sub, pqr, resp, pend, tra, rev, cri, des] = await Promise.all([
        supabase.from('visitas').select('tipo, cuadrilla, estado').eq('creado_por', usuario.id).eq('fecha_visita', f),
        supabase.from('visitas').select('cuadrilla').eq('subsanado_por_id', usuario.id).eq('fecha_subsanacion', f).neq('fecha_visita', f),
        supabase.from('pqrs').select('radicado, barrio, direccion').eq('usuario', usuario.id).eq('visita->>fechaVisita', f),
        supabase.from('pqrs').select('radicado').eq('usuario', usuario.id).eq('estado', 'respondido')
            .gte('actualizado', f + 'T00:00:00-05:00').lt('actualizado', sumarDias(f, 1) + 'T00:00:00-05:00'),
        supabase.from('pendientes').select('texto').eq('usuario', usuario.id).eq('hecho_en', f),
        supabase.from('tramos_revisar').select('zona, hallazgos').eq('usuario', usuario.id).eq('estado', 'revisado').eq('quitado', false).gte('actualizado', desde).lt('actualizado', hasta),
        supabase.from('revisiones').select('*').eq('usuario', usuario.id).eq('fecha', f),
        supabase.from('puntos_criticos').select('nombre, direccion').eq('usuario', usuario.id).eq('origen', 'campo').eq('quitado', false).gte('creado', desde).lt('creado', hasta),
        supabase.from('descuentos').select('tipo, filas').eq('usuario', usuario.id).eq('fecha', f),
    ]);
    if (f !== fecha) return;
    var lista = [];
    if (!vis.error) {
        var cuentas = cuentasVisitas(vis.data);
        frasesVisitas(vis.data).forEach(function (t, i) { lista.push({ texto: t, origen: '📋 ' + cuentas[i] + ' visita(s) en Subsanaciones' }); });
    }
    if (!sub.error && sub.data.length) lista.push({ texto: fraseSubsanadas(sub.data), origen: '✔ ' + sub.data.length + ' pasada(s) a subsanado' });
    if (!resp.error && resp.data.length) lista.push({ texto: frasePqrRespondidas(resp.data.map(function (p) { return p.radicado; })), origen: '📝 PQR respondidos' });
    if (!pqr.error) pqr.data.forEach(function (p) {
        lista.push({ texto: 'Se realizó visita de inspección para verificar la PQRS' + (p.radicado ? ' ' + p.radicado : '') +
            (p.barrio ? ' en el barrio ' + p.barrio : p.direccion ? ' en ' + p.direccion : '') + '.', origen: '📝 PQR' });
    });
    if (!rev.error) frasesRevisiones(rev.data, tieneNovedad).forEach(function (x) { lista.push({ texto: x.texto, origen: '✅ ' + x.n + ' revisión(es) de LV y RyT' }); });
    if (!tra.error && tra.data.length) lista.push({ texto: fraseTramos(tra.data), origen: '🚶 ' + tra.data.length + ' tramo(s) revisado(s)' });
    if (!cri.error && cri.data.length) lista.push({ texto: fraseCriticos(cri.data), origen: '🗑 ' + cri.data.length + ' punto(s) crítico(s) agregado(s)' });
    if (!des.error) frasesDescuentos(des.data).forEach(function (x) { lista.push({ texto: x.texto, origen: '📐 Descuentos y adiciones' }); });
    if (!pend.error) pend.data.forEach(function (p) {
        var t = p.texto.trim();
        lista.push({ texto: t.charAt(0).toUpperCase() + t.slice(1) + (/[.!?]$/.test(t) ? '' : '.'), origen: '📌 Pendiente hecho' });
    });
    sugerencias = lista;
    pintarSugerencias();
}

function pintarHistorial() {
    var dias = historial.filter(function (x) { return x.n; }).sort(function (a, b) { return b.fecha.localeCompare(a.fecha); }).slice(0, 21);
    $('historial').innerHTML = dias.length ? dias.map(function (x) {
        return '<button type="button" data-fecha="' + esc(x.fecha) + '"' + (x.fecha === fecha ? ' aria-current="true"' : '') + '>' +
            esc(nombreDia(x.fecha)) + ' <small>' + x.n + '</small></button>';
    }).join('') : '<span class="sub">Aún no hay informes guardados.</span>';
}
async function cargarHistorial() {
    var res = await supabase.from('informes').select('fecha, actividades').eq('usuario', usuario.id).neq('fecha', FECHA_BASE).order('fecha', { ascending: false }).limit(60);
    historial = res.error
        ? Object.keys(copia).filter(function (f) { return f !== FECHA_BASE; }).map(function (f) { return { fecha: f, n: copia[f].length }; })
        : res.data.map(function (x) { return { fecha: x.fecha, n: (x.actividades || []).length }; });
    pintarHistorial();
}

// ---------- «Lo de siempre» ----------
async function cargarBase() {
    try { var c = JSON.parse(localStorage.getItem(BASE_COPIA)); if (Array.isArray(c) && c.length) base = c; } catch (e) {}
    if (!usuario) return;
    var r = await supabase.from('informes').select('actividades').eq('usuario', usuario.id).eq('fecha', FECHA_BASE).maybeSingle();
    if (!r.error && r.data && Array.isArray(r.data.actividades) && r.data.actividades.length) {
        base = r.data.actividades;
        try { localStorage.setItem(BASE_COPIA, JSON.stringify(base)); } catch (e) {}
    }
}
async function guardarBase(lista) {
    base = lista;
    try { localStorage.setItem(BASE_COPIA, JSON.stringify(base)); } catch (e) {}
    if (!usuario) return toast('Guardado solo en este equipo (sin sesión).');
    var r = await supabase.from('informes').upsert({ usuario: usuario.id, fecha: FECHA_BASE, actividades: base, actualizado: new Date().toISOString() }, { onConflict: 'usuario,fecha' });
    toast(r.error ? 'Quedó en este equipo, pero no en la base: ' + textoError(r.error) : 'Listo: así va a salir en cada día nuevo.');
}
function contarBase() {
    var n = leerBase($('base-texto').value).length;
    $('base-cuenta').textContent = n ? n + (n === 1 ? ' actividad.' : ' actividades.') : 'Sin actividades: los días nuevos van a abrir vacíos.';
}

// 📚 Base de información: vías por zona (una frase por zona) y las frases de RCD, voluminosos, material vegetal y otras
function corto(t) { return t.length > 42 ? t.slice(0, 40).trim() + '…' : t; }
function gruposBaseInfo(base) {
    var out = [], porZona = viasPorZona(base);
    var zonas = Object.keys(porZona).filter(Boolean).sort(ordenZonas);
    if (zonas.length) out.push(['📚 Vías principales', zonas.map(function (z) {
        return { t: 'Zona ' + z, texto: 'Se realiza recorrido por las vías principales de la zona ' + z + ': ' + porZona[z].join(', ') + '.' };
    })]);
    CLASES_MENSAJE.forEach(function (c) {
        var lista = mensajesDe(base, c[0], []);
        if (lista.length) out.push(['📚 ' + c[1].replace(/^\S+\s/, ''), lista.map(function (t) { return { t: corto(t), texto: t }; })]);
    });
    return out;
}

// ---------- Inicio ----------
async function arrancar() {
    iniciarEncabezado();
    try { copia = JSON.parse(localStorage.getItem(CACHE)) || {}; } catch (e) { copia = {}; }
    try { sinSubir = JSON.parse(localStorage.getItem(SIN_SUBIR)) || {}; } catch (e) { sinSubir = {}; }
    try { vistos = JSON.parse(localStorage.getItem(VISTOS)) || {}; } catch (e) { vistos = {}; }
    try { $('con-fecha').checked = localStorage.getItem(PREF_FECHA) === '1'; } catch (e) {}

    // Un renglón de frases por servicio; al final, las de la 📚 Base de información (base.html), que se leen aparte
    var fijos = [['Corte de césped', FRASES], ['Revisión de factura', FRASES_FACTURA], ['Recorridos (otro servicio)', FRASES_RECORRIDO], ['Domingos y festivos', FRASES_DOMINGO], ['Mensajes informativos (se mandan sueltos)', FRASES_INFORMATIVOS]];
    var grupos = fijos;
    var pintarFrases = function (base) {
        grupos = fijos.concat(gruposBaseInfo(base));
        $('frases').innerHTML = grupos.map(function (g, j) {
            return '<div class="chips"><span class="sub grupo-frases">' + esc(g[0]) + '</span>' + g[1].map(function (f, i) {
                return '<button type="button" class="chip" data-grupo="' + j + '" data-frase="' + i + '"' + (f.t !== f.texto ? ' title="' + esc(f.texto) + '"' : '') + '>' + esc(f.t) + '</button>';
            }).join('') + '</div>';
        }).join('');
    };
    pintarFrases(copiaBaseInfo().filter(function (f) { return f.activo !== false; }));
    $('frases').onclick = function (ev) {
        var b = ev.target.closest('[data-frase]');
        if (!b) return;
        var t = grupos[+b.dataset.grupo][1][+b.dataset.frase].texto, k = t.indexOf('…'), caja = $('nueva');
        caja.value = t;
        caja.focus();
        // Queda seleccionado el "…" para escribir encima lo que falta (cuadrillas, zona)
        if (k >= 0) caja.setSelectionRange(k, k + 1);
    };
    $('btn-agregar').onclick = function () {
        if (agregar($('nueva').value)) $('nueva').value = '';
        else { $('nueva').focus(); toast('Escriba la actividad.'); }
    };
    // Mensaje informativo: se copia tal cual (sin el título del reporte ni el ✅) para mandarlo suelto al grupo
    $('btn-copiar-solo').onclick = function () {
        var t = $('nueva').value.trim();
        if (!t) { $('nueva').focus(); return toast('Escriba el mensaje o toque una frase de arriba.'); }
        if (t.indexOf('…') >= 0) toast('Ojo: el mensaje aún tiene «…» por completar.');
        copiar(t);
    };
    $('nueva').addEventListener('keydown', function (ev) { if (ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey)) $('btn-agregar').click(); });

    $('actividades').addEventListener('input', function (ev) {
        var fila = ev.target.closest('[data-i]');
        if (!fila || ev.target.tagName !== 'TEXTAREA') return;
        actividades[+fila.dataset.i] = ev.target.value;
        alto(ev.target);
        pintarVista();
        programarGuardado();
    });
    $('actividades').addEventListener('click', function (ev) {
        var fila = ev.target.closest('[data-i]'), i = fila ? +fila.dataset.i : -1;
        if (i < 0) return;
        if (ev.target.closest('[data-quitar]')) return quitarActividad(i);
        if (ev.target.closest('[data-subir]')) { actividades.splice(i - 1, 0, actividades.splice(i, 1)[0]); pintarActividades(); programarGuardado(); }
    });
    $('sugerencias').addEventListener('click', function (ev) {
        var vis = pintarSugerencias.vis || [], t = ev.target.closest('[data-tomar]'), d = ev.target.closest('[data-descartar]');
        if (t) agregar(vis[+t.dataset.tomar].texto);
        if (d) { descartadas[fecha + '|' + vis[+d.dataset.descartar].texto] = 1; pintarSugerencias(); }
    });

    $('dia-antes').onclick = function () { abrirDia(sumarDias(fecha, -1)); };
    $('dia-despues').onclick = function () { abrirDia(sumarDias(fecha, 1)); };
    $('dia-fecha').onchange = function () { if (this.value) abrirDia(this.value); };
    $('historial').onclick = function (ev) { var b = ev.target.closest('[data-fecha]'); if (b) { abrirDia(b.dataset.fecha); window.scrollTo(0, 0); } };
    $('con-fecha').onchange = function () { try { localStorage.setItem(PREF_FECHA, this.checked ? '1' : ''); } catch (e) {} pintarVista(); };
    $('btn-copiar').onclick = function () {
        if (!actividades.some(function (a) { return a.trim(); })) return toast('El informe está vacío.');
        copiar(textoInforme(actividades, { fecha: $('con-fecha').checked ? fecha : '' })).then(avisarIncompletas);
    };
    $('btn-whatsapp').onclick = function (ev) { if (!actividades.some(function (a) { return a.trim(); })) { ev.preventDefault(); toast('El informe está vacío.'); } else avisarIncompletas(); };
    // Programarlo: lo envía el servidor a la hora elegida (web/src/whatsapp/programar.js)
    $('btn-programar').onclick = function () {
        if (!actividades.some(function (a) { return a.trim(); })) return toast('El informe está vacío.');
        abrirProgramar({ texto: textoInforme(actividades, { fecha: $('con-fecha').checked ? fecha : '' }), origen: 'Informe diario', avisar: toast });
    };
    // Si se cierra la página con algo sin guardar, al menos queda la copia en el equipo
    window.addEventListener('pagehide', function () { if (espera) { copia[fecha] = actividades.filter(function (a) { return a.trim(); }); guardarCopia(); } });
    window.addEventListener('online', function () { if (usuario && sinSubir[fecha]) abrirDia(fecha); subirPendientes(); });

    $('btn-base-poner').onclick = function () {
        var faltan = faltanDeBase(actividades, base);
        if (!faltan.length) return;
        // Van primero, en el orden de siempre; lo que ya estaba queda debajo
        actividades = faltan.concat(actividades);
        pintarActividades();
        programarGuardado();
    };
    // La ventana abre con lo guardado; cerrar sin guardar no cambia nada (al volver a abrir sale lo guardado)
    $('btn-base-editar').onclick = function () {
        $('base-texto').value = base.join('\n\n');
        contarBase();
        $('dlg-base').showModal();
        $('base-texto').focus();
    };
    $('base-texto').addEventListener('input', contarBase);
    $('base-fabrica').onclick = function () { $('base-texto').value = BASE_INFORME.join('\n\n'); contarBase(); };
    $('base-cerrar').onclick = function () { $('dlg-base').close(); };
    $('dlg-base').addEventListener('close', function () { $('base-texto').value = ''; $('base-cuenta').textContent = ''; });
    $('dlg-base').addEventListener('click', function (ev) { if (ev.target === this) this.close(); });
    $('base-guardar').onclick = async function () {
        var b = this;
        b.disabled = true; b.textContent = 'Guardando…';
        await guardarBase(leerBase($('base-texto').value));
        b.disabled = false; b.textContent = 'Guardar';
        $('dlg-base').close();
        pintarActividades();
    };

    $('btn-recargar').onclick = function () { abrirDia(fecha); if (usuario) cargarHistorial(); };
    abrirDia(fecha);
    if (!configurado) { $('estado').hidden = false; $('estado').textContent = 'Falta la conexión con Supabase (.env).'; return; }
    usuario = await asegurarSesion(supabase);
    var salir = $('btn-salir');
    salir.hidden = false;
    salir.title = 'Cerrar sesión de ' + usuario.email;
    salir.onclick = async function () {
        if (sinSubir[fecha]) await guardar();
        await subirPendientes();
        if (Object.keys(sinSubir).length && !await confirmar('¿Salir y perder el informe?', 'Hay un informe escrito en este equipo que no se ha subido (no hay señal). Si sale ahora, se pierde.', 'Salir de todos modos')) return;
        try { localStorage.removeItem(CACHE); localStorage.removeItem(SIN_SUBIR); localStorage.removeItem(VISTOS); } catch (e) {}
        cerrarSesion(supabase);
    };
    aplicarPermisos(supabase, usuario);
    leerBaseInfo(supabase).then(pintarFrases);
    await cargarBase();
    await abrirDia(fecha);
    subirPendientes().then(cargarHistorial);
}

arrancar();
