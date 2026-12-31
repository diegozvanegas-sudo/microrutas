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
  pon('<!doctype html>\n', '<!doctype html>\n<!-- Generado desde mapa_rapido.html con tools/generar_manto_verde.mjs: no editar a mano -->\n');
  pon('<title>Mapa</title>', '<title>Manto Verde</title>');
  pon('<h1 class="solo-lector">Mapa rápido</h1>', '<h1 class="solo-lector">Manto Verde</h1>');
  pon('<link rel="stylesheet" href="/src/mapa/pagina.css">', '<link rel="stylesheet" href="/src/mapa/pagina.css">\n    <link rel="stylesheet" href="/src/mapa/manto.css">');
  pon('    <div id="estado" role="status"></div>', '    <div id="manto-barra" role="group" aria-label="Manto Verde: lotes revisados"></div>\n    <div id="estado" role="status"></div>');
  // El botón 🌱 Manto Verde del Mapa rápido sobra aquí: ya se está en esa página
  pon('        <a class="hm-boton" id="btn-manto" href="manto_verde.html" data-seccion="manto" title="Abrir Manto Verde: solo las zonas verdes, por secciones, para editar la descripción y el dibujo de cada lote"><span data-icono="manto" aria-hidden="true"></span>Manto Verde</a>\n', '');
  pon('href="index.html" title="Abrir el mapa completo con todas las capas"', 'href="mapa_rapido.html" title="Abrir el Mapa rápido, con los dibujos de siempre"');
  pon('</span>Mapa completo</a>', '</span>Mapa rápido</a>');
  pon("$('btn-completo').href = MM.enlace('index.html', MM.busqueda(location))", "$('btn-completo').href = MM.enlace('mapa_rapido.html', MM.busqueda(location))", 2);
  pon('<script src="js/mapa_modos.js"></script>', '<script src="js/mapa_modos.js"></script>\n<script src="data/rapido/manto_resumen.js?v=' + version + '"></script>\n<script type="module" src="/src/mapa/manto_verde.js"></script>');
  pon('<script type="module" src="/src/mapa/main.js"></script>', '<script type="module" src="/src/mapa/main.js"></script>\n<script type="module" src="/src/mapa/manto_dibujo_ui.js"></script>\n<script type="module" src="/src/mapa/manto_editor_ui.js"></script>');
  // Preferencias propias (manto_…): las del Mapa rápido no se leen ni se escriben
  pon('function guardar(k, v) { try { localStorage.setItem(k,', 'function guardar(k, v) { k = MantoVerde.clave(k); try { localStorage.setItem(k,');
  pon('function leer(k, def) { try {', 'function leer(k, def) { k = MantoVerde.clave(k); try {');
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
  pon("            seccionF('estado', 'Estado', resumenEstado(estadoHtml), estadoHtml) +",
    "            seccionF('manto', '🌱 Manto Verde', MantoVerde.resumen(p.v), MantoVerde.ficha(p, esc)) +\n            seccionF('estado', 'Estado', resumenEstado(estadoHtml), estadoHtml) +");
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
