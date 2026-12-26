// ⭐ Configuración por defecto del Mapa rápido: lo que el mapa abre prendido (cuadrillas, capas, herramientas y el filtro de
// la ruta de Subsanaciones). Es de cada usuario y va en su cuenta (public.preferencias_usuario, 0038, clave 'mapa_defecto'),
// con una copia en el equipo (localStorage.rapido_defecto) que la página aplica al arrancar, antes de leer sus preferencias:
// así abre al instante y sin señal, y siempre vuelve a lo por defecto (lo tocado en el momento no queda para la próxima).
//
//   capturar(leer)            -> { clave: valor } de lo que se guarda (lo que el mapa tiene ahora en el equipo)
//   resumen(datos, nombres)   -> [[título, texto], …] para mostrar qué quedó guardado
//   iguales(a, b)             -> true si dos configuraciones son la misma
//   crearDefecto(supabase, configurado, opciones) -> { abrir(nombres), sincronizar() }

// Las preferencias del mapa que entran (claves de localStorage que lee mapa_rapido.html al arrancar)
export var CLAVES = {
    cuadrillas: 'rapido_cuadrillas', capas: 'rapido_capas', filtroRutas: 'rapido_filtro_rutas', guia: 'rapido_guia',
    especiales: 'rapido_especiales', tramos: 'rapido_tramos', tramosFiltro: 'rapido_tramos_filtro', predios: 'rapido_predios',
    vencidos: 'rapido_vencidos', precision: 'rapido_precision', encuadrar: 'rapido_encuadrar', filtroRuta: 'rapido_filtro_ruta',
    modo: 'rapido_modo', modoGuardado: 'rapido_modo_guardado'   // 🔀 modo del mapa y lo apagado del otro modo (public/js/mapa_modos.js)
};
export var COPIA = 'rapido_defecto', CLAVE_BASE = 'mapa_defecto';
var LISTA = Object.keys(CLAVES).map(function (k) { return CLAVES[k]; });
var TEXTO_EST = { pendiente: 'por revisar', vencido: 'pasaron el plazo', curso: 'en ejecución', hecho: 'revisados', subsanar: 'por subsanar', cerrado: 'cerrados' };

export function capturar(leer) {
    var out = {};
    LISTA.forEach(function (k) { var v = leer(k, undefined); if (v !== undefined && v !== null) out[k] = v; });
    return out;
}
function ordenar(v) {
    if (Array.isArray(v)) return v.map(ordenar);
    if (v && typeof v === 'object') return Object.keys(v).sort().reduce(function (o, k) { o[k] = ordenar(v[k]); return o; }, {});
    return v;
}
export function iguales(a, b) { return JSON.stringify(ordenar(a || {})) === JSON.stringify(ordenar(b || {})); }

function nombreCuad(c) { return c === 'sin' ? 'Sin cuadrilla' : 'C' + c; }
// nombres: { capa(k), predio(k) } con el nombre que la página le da a cada capa y a cada opción de predios
export function resumen(datos, nombres) {
    datos = datos || {};
    var nCapa = (nombres && nombres.capa) || function (k) { return k; }, nPredio = (nombres && nombres.predio) || nCapa;
    var cuads = datos[CLAVES.cuadrillas] || [];
    var capas = (datos[CLAVES.capas] || []).map(nCapa);
    if (datos[CLAVES.especiales]) capas.push('Especiales');
    if (datos[CLAVES.tramos]) capas.push('Tramos');
    var g = datos[CLAVES.guia] || {};
    if ((g.on || []).length || g.hoy) capas.push('Guía del cronograma');
    Object.keys(datos[CLAVES.predios] || {}).forEach(function (k) { if (datos[CLAVES.predios][k]) capas.push(nPredio(k)); });
    var fr = datos[CLAVES.filtroRutas] || {};
    var filtroRutas = (fr.z || []).map(function (z) { return 'Z' + z; }).concat((fr.j || []).map(String));
    var herr = [datos[CLAVES.vencidos] && 'Vencidos', datos[CLAVES.precision] !== false && 'Precisión GPS', datos[CLAVES.encuadrar] && 'Ver todo al abrir'].filter(Boolean);
    var ruta = datos[CLAVES.filtroRuta] || null;
    var modo = { cesped: 'Césped', aseo: 'Aseo' }[datos[CLAVES.modo]] || 'Todo';
    return [
        ['Modo', modo],
        ['Cuadrillas', cuads.length ? cuads.map(nombreCuad).join(', ') : 'ninguna'],
        ['Capas', capas.length ? capas.join(', ') : 'ninguna'],
        filtroRutas.length ? ['Rutas (zonas y jornadas)', filtroRutas.join(', ')] : null,
        ['Herramientas', herr.length ? herr.join(', ') : 'ninguna'],
        ['Ruta de Subsanaciones', ruta ? (ruta.est || []).map(function (e) { return TEXTO_EST[e] || e; }).join(', ') + ' · ' + ((ruta.cuad || []).length ? ruta.cuad.map(nombreCuad).join(', ') : 'todas las cuadrillas') : 'por revisar · C2, C4 (lo de fábrica)']
    ].filter(Boolean);
}

function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
function leerLocal(k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } }
function guardarLocal(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* sin espacio */ } }

// opciones: { toast(msg, accion) } de la página
export function crearDefecto(supabase, configurado, opciones) {
    var toast = (opciones && opciones.toast) || function () {};
    var dlg = null, nombres = null, ocupado = false;

    async function usuario() {
        if (!configurado || !supabase) return null;
        try { var s = await supabase.auth.getSession(); return s.data && s.data.session ? s.data.session.user : null; } catch (e) { return null; }
    }
    function explicar(error) {
        var m = String(error && error.message || error || '');
        if (/preferencias_usuario/.test(m) && /exist|schema cache/i.test(m)) return 'falta crear la tabla en Supabase (migración 0038)';
        return navigator.onLine ? m : 'sin señal';
    }
    // Trae la de la cuenta. Si cambió desde otro equipo, se avisa para aplicarla ya (la próxima vez abre con ella)
    async function sincronizar() {
        var u = await usuario();
        if (!u) return;
        var res = await supabase.from('preferencias_usuario').select('datos, actualizado').eq('clave', CLAVE_BASE).maybeSingle();
        if (res.error) return;
        var antes = leerLocal(COPIA, null), ahora = res.data ? { datos: res.data.datos || {}, actualizado: res.data.actualizado } : null;
        guardarLocal(COPIA, ahora);
        if (!iguales(antes && antes.datos, ahora && ahora.datos)) {
            toast(ahora ? '⭐ Su configuración por defecto del mapa cambió en otro equipo.' : '⭐ Quitó su configuración por defecto en otro equipo.', { texto: '↻ Aplicar', fn: function () { location.reload(); } });
        }
    }

    function html() {
        var copia = leerLocal(COPIA, null), ahora = capturar(leerLocal), igual = copia && iguales(copia.datos, ahora);
        var filas = function (r) { return '<dl class="df-lista">' + r.map(function (x) { return '<dt>' + esc(x[0]) + '</dt><dd>' + esc(x[1]) + '</dd>'; }).join('') + '</dl>'; };
        return '<div class="cuerpo">' +
            '<h2>⭐ Configuración por defecto</h2>' +
            '<p class="sub">Lo que el mapa abre prendido. Deje el mapa como lo quiere (cuadrillas, capas, herramientas y los colores y cuadrillas de la ruta de Subsanaciones) y guárdelo: queda en su cuenta, igual en el computador y en el celular. Lo que toque después sirve mientras está en el mapa; al volver a abrirlo, arranca con esto.</p>' +
            (copia ? '<div class="df-caja' + (igual ? ' igual' : '') + '"><b>' + (igual ? '✓ Su configuración guardada (es lo que tiene ahora)' : 'Su configuración guardada') + '</b>' + filas(resumen(copia.datos, nombres)) + '</div>'
                : '<div class="df-caja vacia"><b>Todavía no tiene configuración por defecto.</b> El mapa abre con lo último que se tocó en este equipo.</div>') +
            (igual ? '' : '<div class="df-caja ahora"><b>Lo que tiene prendido ahora</b>' + filas(resumen(ahora, nombres)) + '</div>') +
            '<p class="df-estado" data-df="estado" role="status"></p>' +
            '</div>' +
            '<div class="pie">' +
            '<button type="button" class="secundario mr-izq" data-df="cerrar">Cerrar</button>' +
            (copia ? '<button type="button" class="secundario" data-df="quitar">Quitar mi configuración</button>' : '') +
            '<button type="button" class="primario" data-df="guardar"' + (igual ? ' disabled' : '') + '>⭐ Guardar lo de ahora como por defecto</button>' +
            '</div>';
    }
    function pintar() {
        if (!dlg) return;
        var t = dlg.querySelector('#toast');   // el aviso puede estar aquí dentro (toast_encima.js): no se borra con lo demás
        dlg.innerHTML = html();
        if (t) dlg.appendChild(t);
    }
    function estado(t) { var e = dlg && dlg.querySelector('[data-df="estado"]'); if (e) e.textContent = t; }
    function ocupar(si) { ocupado = si; dlg.querySelectorAll('.pie button').forEach(function (b) { if (b.dataset.df !== 'cerrar') b.disabled = si; }); }

    async function guardar() {
        if (ocupado) return;
        var datos = capturar(leerLocal), u = await usuario();
        ocupar(true); estado('Guardando…');
        if (u) {
            var res = await supabase.from('preferencias_usuario').upsert({ usuario: u.id, clave: CLAVE_BASE, datos: datos }, { onConflict: 'usuario,clave' });
            if (res.error) { ocupar(false); estado('No se guardó en su cuenta: ' + explicar(res.error) + '. Vuelva a intentarlo.'); return; }
        }
        guardarLocal(COPIA, { datos: datos, actualizado: new Date().toISOString() });
        ocupado = false; pintar();
        estado(u ? '✓ Guardada en su cuenta. Así abrirá el mapa en este y en sus otros equipos.' : '✓ Guardada solo en este equipo (no hay sesión abierta). Entre a la app para que quede en su cuenta.');
    }
    async function quitar() {
        if (ocupado) return;
        var u = await usuario();
        ocupar(true); estado('Quitando…');
        if (u) {
            var res = await supabase.from('preferencias_usuario').delete().eq('clave', CLAVE_BASE);
            if (res.error) { ocupar(false); estado('No se pudo quitar: ' + explicar(res.error) + '.'); return; }
        }
        guardarLocal(COPIA, null);
        ocupado = false; pintar();
        estado('Quitada. El mapa vuelve a abrir con lo último que se tocó en cada equipo.');
    }

    function abrir(n) {
        nombres = n || nombres;
        if (!dlg) {
            dlg = document.createElement('dialog');
            dlg.className = 'mr-dlg df-dlg';
            dlg.setAttribute('aria-label', 'Configuración por defecto del mapa');
            document.body.appendChild(dlg);
            dlg.addEventListener('click', function (ev) {
                if (ev.target === dlg) return dlg.close(); // tocar afuera
                var b = ev.target.closest('[data-df]');
                if (!b || b.disabled) return;
                if (b.dataset.df === 'cerrar') dlg.close();
                if (b.dataset.df === 'guardar') guardar();
                if (b.dataset.df === 'quitar') quitar();
            });
            // Al cerrar no queda nada de esta vez (mensajes); si estaba guardando, termina solo y la próxima vez se ve el resultado
            dlg.addEventListener('close', function () { dlg.innerHTML = ''; window.dispatchEvent(new Event('defecto-cambio')); });
        }
        pintar();
        dlg.showModal();
    }
    return { abrir: abrir, sincronizar: sincronizar, ponerToast: function (fn) { toast = fn; } };
}
