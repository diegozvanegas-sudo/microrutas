// Arma manto_verde.html a partir de mapa_rapido.html (que no se toca): el mismo motor con unos cambios puntuales.
// version: la del resumen; va en su dirección para que el equipo no entregue el que tenía guardado de antes.
// Cada cambio debe encontrar su texto las veces justas; si el Mapa rápido cambió ahí, lanza un error que dice cuál.
export function mantoHtml(html, version) {
  let h = html.replace(/\r\n/g, '\n');
  const pon = (viejo, nuevo, veces = 1) => {
    const n = h.split(viejo).length - 1;
    if (n !== veces) throw new Error(`manto_verde.html: se esperaba ${veces} vez y hay ${n}: ${viejo.slice(0, 90)}`);
    h = h.split(viejo).join(nuevo);
  };
  // Reemplaza desde un texto hasta justo antes de otro
  const trozo = (desde, hasta, nuevo) => {
    const a = h.indexOf(desde), b = h.indexOf(hasta, a + 1);
    if (a < 0 || b < 0 || h.indexOf(desde, a + 1) >= 0) throw new Error(`manto_verde.html: no se encontró el trozo que empieza en: ${desde.slice(0, 90)}`);
    h = h.slice(0, a) + nuevo + h.slice(b);
  };
  pon('<!doctype html>\n', '<!doctype html>\n<!-- Generado desde mapa_rapido.html con tools/generar_manto_verde.mjs: no editar a mano -->\n');
  pon('<title>Mapa</title>', '<title>Manto Verde</title>');
  pon('<h1 class="solo-lector">Mapa rápido</h1>', '<h1 class="solo-lector">Manto Verde</h1>');
  pon('<link rel="stylesheet" href="/src/mapa/pagina.css">', '<link rel="stylesheet" href="/src/mapa/pagina.css">\n    <link rel="stylesheet" href="/src/mapa/manto.css">');
  // El diseño de la página (manto_diseno.css) cuelga de body.manto; 🌙 el modo nocturno se pone antes de pintar, para que no destelle
  pon('<link rel="stylesheet" href="/src/mapa/barra_mapa.css">', '<link rel="stylesheet" href="/src/mapa/barra_mapa.css">\n    <link rel="stylesheet" href="/src/mapa/manto_diseno.css">');
  pon('<body>\n', '<body class="manto">\n<script>try { if (localStorage.getItem(\'manto_noche\') === \'true\') document.body.classList.add(\'noche\'); } catch (e) { /* sin almacenamiento */ }</script>\n');
  pon("if (m && m[1] === '22' && m[2] === '122' && m[3] === '85') {", "if (m && (m[1] === '22' && m[2] === '122' && m[3] === '85' || m[1] === '255' && m[2] === '180' && m[3] === '84')) {");
  pon("            fila('girar', 'Girar el mapa',", "            fila('noche', 'Modo nocturno', MantoVerde.esNoche() ? 'prendido' : 'apagado', MantoVerde.esNoche()) +\n            fila('girar', 'Girar el mapa',");
  pon("        else if (b.dataset.vista === 'girar') girarMapa();", "        else if (b.dataset.vista === 'noche') { guardar('rapido_noche', MantoVerde.noche()); pintarVista(); }\n        else if (b.dataset.vista === 'girar') girarMapa();");
  // Lo que se encuadra y las fichas quedan al lado del panel principal, no detrás
  pon('        var r = h && h.getBoundingClientRect(), m = map.getContainer().getBoundingClientRect();\n        return r && r.width', '        h = h || MantoVerde.panel();\n        var r = h && h.getBoundingClientRect(), m = map.getContainer().getBoundingClientRect();\n        return r && r.width');
  pon('    <div id="estado" role="status"></div>', '    <div id="manto-barra" role="group" aria-label="Manto Verde: lotes revisados"></div>\n    <div id="estado" role="status"></div>');
  // Aquí solo se verifican polígonos y descripciones y se saca el Excel: sin Subsanar, Hallazgo, Ruta, PQR, fotos ni enlaces a otras
  // secciones. «Más» y «Ruta» quedan escondidos (no se borran) porque el motor del mapa los nombra
  trozo('    <button type="button" class="nav-b" id="btn-ruta"', '</nav>', `    <button type="button" class="nav-b" data-mv-lista title="Buscar y filtrar los lotes para revisarlos"><span data-icono="lista" aria-hidden="true"></span><span>Lotes</span></button>
    <button type="button" class="nav-b nav-principal" data-mv-excel title="Descargar el documento CAMBIOS, con el formato PRECOODES"><span data-icono="portapapeles" aria-hidden="true"></span><span>Excel</span></button>
    <a class="nav-b" id="mv-salir" href="mapa_rapido.html" title="Volver a la app"><span data-icono="cerrar" aria-hidden="true"></span><span>Salir</span></a>
    <button type="button" id="btn-ruta" data-hoja="ruta" aria-expanded="false" hidden><span id="ruta-txt"></span></button>
    <button type="button" id="btn-mas" data-hoja="mas" aria-expanded="false" hidden></button>
`);
  trozo('        <div class="hm-rejilla">\n        <a class="hm-boton" href="subsanaciones.html?herramienta=buenas"', '        <input type="file" id="foto"',
    '        <button type="button" id="btn-foto" hidden></button><button type="button" id="btn-pin" hidden></button><span id="btn-completo" hidden></span>\n');
  pon('placeholder="Lote, ruta, dirección o coordenadas"', 'placeholder="Lote, microrruta o dirección"');
  pon("buscar.placeholder = 'Lote, ruta o dirección'", "buscar.placeholder = 'Lote, microrruta o dirección'");
  pon("on('contextmenu', function (e) { ponerPin(e.latlng); });", "on('contextmenu', function () { /* sin pin en Manto Verde */ });", 3);
  // Los lotes no cambian de color por las visitas, ni llevan recordatorios encima, ni se avisa de visitas sin subir
  pon('function visitadoQuincena(c) { return !!visitaQuincena(c); }', 'function visitadoQuincena() { return false; }');
  pon('        if (!R || !R.recordatorios) return;\n', '        return;   // sin recordatorios en Manto Verde\n');
  pon('window.mapaAvisoCola = function (aviso) { falloCola = aviso || null; pintarAvisoFijo(); };', 'window.mapaAvisoCola = function () {};');
  // La ficha: solo el lote, su dibujo y sus textos
  trozo('    function popupLote(capa) {', '    // Lo de la base llega después de abrir la ficha', `    function popupLote(capa) {
        var p = capa.lote, lote = p.l && p.l !== 'NA' ? p.l : '', zona = (String(p.m || '').match(/^Z(\\d+)/i) || [])[1], area = Number(String(p.a || '').replace(',', '.'));
        var texto = function (t) { return t ? '<div class="texto-f">' + esc(t) + '</div>' : ''; }, dato = function (t, v) { return v ? '<div class="dato"><span class="et">' + t + '</span><b>' + esc(v) + '</b></div>' : ''; };
        var m2 = p.a ? (area ? area.toLocaleString('es-CO') : p.a) + ' m²' : '';
        capaFicha = capa;
        return '<div class="ficha-lote" data-ficha-lote="' + esc(idCapa(capa)) + '">' +
            '<div class="cab"><span class="titulo">' + (lote ? 'Lote ' + esc(lote) : esc(p.m || 'Lote')) + '</span>' +
                (p.c ? '<span class="cuad" style="background:' + colorCuadrilla(p.c) + ';color:' + colorTextoCuadrilla(p.c) + '">Cuadrilla ' + esc(p.c) + '</span>' : '') + '</div>' +
            '<div class="mr">' + [lote ? p.m : '', zona ? 'Zona ' + zona : '', p.k].filter(Boolean).map(esc).join(' · ') + '</div>' +
            (p.u ? '<div class="aviso-aprox">⚠ <b>Sin polígono oficial.</b> ' + esc(p.u.replace(/\\s*No es el polígono oficial\\.?$/, '')) + ' La forma y el sitio exacto hay que confirmarlos en campo.</div>' : '') +
            seccionF('manto', '🌱 Dibujo y textos', MantoVerde.resumen(p.v), MantoVerde.ficha(p, esc)) +
            seccionSector(p.x) +
            seccionF('completa', p.x ? 'Descripción general' : 'Descripción', p.s, texto(p.s)) +
            seccionF('dir', 'Dirección', p.d, texto(p.d)) +
            seccionF('datos', 'Área y frecuencia', [m2, p.f].filter(Boolean).join(' · '), m2 || p.f ? '<div class="datos">' + dato(p.o ? 'Área de esta sección' : 'Área', m2) + dato('Frecuencia', p.f) + '</div>' : '') +
            bloqueRevDesc(p) + bloquesPredio(capa) + '</div>';
    }
`);
  pon('<script src="js/mapa_modos.js"></script>', '<script src="js/mapa_modos.js"></script>\n<script src="data/rapido/manto_resumen.js?v=' + version + '"></script>\n<script type="module" src="/src/mapa/manto_verde.js"></script>');
  pon('<script type="module" src="/src/mapa/main.js"></script>', '<script type="module" src="/src/mapa/main.js"></script>\n<script type="module" src="/src/mapa/manto_dibujo_ui.js"></script>\n<script type="module" src="/src/mapa/manto_editor_ui.js"></script>');
  // Preferencias propias (manto_…): las del Mapa rápido no se leen ni se escriben
  pon('function guardar(k, v) { try { localStorage.setItem(k,', 'function guardar(k, v) { k = MantoVerde.clave(k); try { localStorage.setItem(k,');
  pon('function leer(k, def) { try {', 'function leer(k, def) { k = MantoVerde.clave(k); if (MantoVerde.apagada(k)) return def; try {');
  pon("leer('rapido_capas', []).filter(function (k) { return IDX.capas && IDX.capas[k]; })", "leer('rapido_capas', []).filter(function (k) { return IDX.capas && IDX.capas[k] && window.MapaModos.veCapa('cesped', k); })");
  pon("leer('rapido_cuadrillas', [])", "leer('rapido_cuadrillas', ['4'])");
  // ⭐ Por defecto guarda la configuración del Mapa rápido en la cuenta: aquí no aplica
  pon("if (window.MapaDefecto) conDefecto(); else window.addEventListener('defecto-lista', conDefecto, { once: true });", 'void conDefecto;');
  pon("'<button type=\"button\" class=\"chip modo\" data-defecto ", "'<button type=\"button\" hidden class=\"chip modo\" data-defecto ");
  // Lotes redibujados, su estilo y su ficha
  pon("s.src = 'data/rapido/' + nombre + '.js';", "s.src = 'data/rapido/' + MantoVerde.archivo(nombre) + '.js';");
  // Lo editado por el equipo va encima de lo que trae el archivo
  pon('var g = L.featureGroup(), t = datos.t;', 'datos = MantoVerde.recibir(c, datos);\n        var g = L.featureGroup(), t = datos.t;');
  pon('L.extend({ bubblingMouseEvents: false }, estiloLote(p.c, p.u))', 'L.extend({ bubblingMouseEvents: false }, MantoVerde.estilo(p, estiloLote(p.c, p.u)))');
  pon('return visitadoQuincena(c) ? estiloVisitado(c.lote.c, c.lote.u) : L.extend({ dashArray: null }, estiloLote(c.lote.c, c.lote.u));',
    'return MantoVerde.estilo(c.lote, visitadoQuincena(c) ? estiloVisitado(c.lote.c, c.lote.u) : L.extend({ dashArray: null }, estiloLote(c.lote.c, c.lote.u)));');
  const fin = '\n})();\n</script>\n</body>';
  pon(fin, `
    // Cambia los polígonos de una microrruta sin volver a cargar la cuadrilla (editor de Manto Verde)
    function reponer(mr, lotes) {
        var c = MantoVerde.cuadrillaDe(mr), g = grupos[c], fuera = function (a) { return (a || []).filter(function (x) { return viejas.indexOf(x) === -1; }); };
        if (!g) return;
        var viejas = porMr[mr] || [];
        if (capaFicha && viejas.indexOf(capaFicha) !== -1 && !lotes.length) capaFicha = null;
        viejas.forEach(function (x) { g.removeLayer(x); var l = x.lote.l; if (l && porLote[l]) porLote[l] = fuera(porLote[l]); });
        resaltados = fuera(resaltados); enRuta = fuera(enRuta);
        porMr[mr] = [];
        window.cargarLotes(c, { t: [], lotes: lotes, listo: true });
        grupos[c].eachLayer(function (x) { g.addLayer(x); });
        grupos[c] = g;
        pedirEtiquetas();
    }
    MantoVerde.iniciar({ map: map, L: L, toast: toast, decodificar: decodificar, asegurar: asegurarCuadrilla, reponer: reponer,
        capas: function (mr) { return porMr[mr] || []; },
        activas: function () { return activas.slice(); },
        solo: function (cs) { activas = cs.slice(); mostrarCuadrillas(true); },
        prender: function (c) { if (activas.indexOf(c) === -1) { activas.push(c); mostrarCuadrillas(false); } } });` + fin);
  return h;
}
