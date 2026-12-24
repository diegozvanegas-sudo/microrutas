// Arma manto_verde.html a partir de mapa_rapido.html (que no se toca): el mismo motor con unos cambios puntuales.
// Cada cambio debe encontrar su texto las veces justas; si el Mapa rápido cambió ahí, lanza un error que dice cuál.
export function mantoHtml(html) {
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
  pon('        <a class="boton secundario" id="btn-manto" href="manto_verde.html" data-seccion="manto" title="Abrir Manto Verde: solo las zonas verdes, dibujadas según la descripción de cada lote (por ahora, cuadrilla 4)" aria-label="Manto Verde, mapa de zonas verdes"><span data-icono="manto" aria-hidden="true"></span></a>\n', '');
  pon('href="index.html" title="Abrir el mapa completo con todas las capas" aria-label="Mapa completo"',
    'href="mapa_rapido.html" title="Abrir el Mapa rápido, con los dibujos de siempre" aria-label="Mapa rápido"');
  pon("$('btn-completo').href = 'index.html' + location.search", "$('btn-completo').href = 'mapa_rapido.html' + location.search", 2);
  pon('<script src="js/mapa_modos.js"></script>', '<script src="js/mapa_modos.js"></script>\n<script src="data/rapido/manto_resumen.js"></script>\n<script src="js/manto_verde.js"></script>');
  pon('<script type="module" src="/src/mapa/main.js"></script>', '<script type="module" src="/src/mapa/main.js"></script>\n<script type="module" src="/src/mapa/manto_dibujo_ui.js"></script>');
  // Preferencias propias (manto_…): las del Mapa rápido no se leen ni se escriben
  pon('function guardar(k, v) { try { localStorage.setItem(k,', 'function guardar(k, v) { k = MantoVerde.clave(k); try { localStorage.setItem(k,');
  pon('function leer(k, def) { try {', 'function leer(k, def) { k = MantoVerde.clave(k); try {');
  pon("leer('rapido_cuadrillas', [])", "leer('rapido_cuadrillas', ['4'])");
  // ⭐ Por defecto guarda la configuración del Mapa rápido en la cuenta: aquí no aplica
  pon("if (window.MapaDefecto) conDefecto(); else window.addEventListener('defecto-lista', conDefecto, { once: true });", 'void conDefecto;');
  pon("'<button type=\"button\" class=\"chip modo\" data-defecto ", "'<button type=\"button\" hidden class=\"chip modo\" data-defecto ");
  // Lotes redibujados, su estilo y su ficha
  pon("s.src = 'data/rapido/' + nombre + '.js';", "s.src = 'data/rapido/' + MantoVerde.archivo(nombre) + '.js';");
  pon('L.extend({ bubblingMouseEvents: false }, estiloLote(p.c, p.u))', 'L.extend({ bubblingMouseEvents: false }, MantoVerde.estilo(p, estiloLote(p.c, p.u)))');
  pon('return visitadoQuincena(c) ? estiloVisitado(c.lote.c, c.lote.u) : L.extend({ dashArray: null }, estiloLote(c.lote.c, c.lote.u));',
    'return MantoVerde.estilo(c.lote, visitadoQuincena(c) ? estiloVisitado(c.lote.c, c.lote.u) : L.extend({ dashArray: null }, estiloLote(c.lote.c, c.lote.u)));');
  pon("            seccionF('estado', 'Estado', resumenEstado(estadoHtml), estadoHtml) +",
    "            seccionF('manto', '🌱 Manto Verde', MantoVerde.resumen(p.v), MantoVerde.ficha(p, esc)) +\n            seccionF('estado', 'Estado', resumenEstado(estadoHtml), estadoHtml) +");
  const fin = '\n})();\n</script>\n</body>';
  pon(fin, "\n    MantoVerde.iniciar({ map: map, L: L, toast: toast, decodificar: decodificar, asegurar: asegurarCuadrilla,\n" +
    "        capas: function (mr) { return porMr[mr] || []; },\n" +
    "        prender: function (c) { if (activas.indexOf(c) === -1) { activas.push(c); mostrarCuadrillas(false); } } });" + fin);
  return h;
}
