import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { escribirHtml } from './tools/generar_manto_verde.mjs';

// Raíz con la letra de la unidad en mayúscula: en Windows, si la consola entra a la carpeta como «c:\…» (VS Code, Git Bash),
// vite guarda el <style> de index.html con una ruta y lo busca con otra («C:\…») y la compilación falla con
// «No matching HTML proxy module found». Con la raíz fija sale igual desde cualquier consola.
const raiz = dirname(fileURLToPath(import.meta.url)).replace(/^[a-z]:/, (u) => u.toUpperCase());

// 🌱 manto_verde.html sale de mapa_rapido.html: se rearma al compilar para que tenga sus últimas mejoras. Si no se puede,
// queda la versión anterior y lo demás compila igual (la prueba manto_verde.test.mjs sí lo marca como error)
try { escribirHtml(); } catch (e) { console.warn('⚠ ' + e.message); }

export default defineConfig({
  // Rutas relativas: funciona igual en la raíz de un dominio o en una subcarpeta (GitHub Pages)
  base: './',
  root: raiz,
  build: {
    // ExcelJS (~940 kB) solo se descarga al pulsar "Descargar Excel"
    chunkSizeWarningLimit: 1000,
    rollupOptions: {
      // Con ruta completa desde la raíz (ver «raiz» arriba)
      input: Object.fromEntries(Object.entries({ index: 'index.html', mapa_rapido: 'mapa_rapido.html', manto_verde: 'manto_verde.html', subsanaciones: 'subsanaciones.html', contrato: 'contrato.html', usuarios: 'usuarios.html', pqr: 'pqr.html', pendientes: 'pendientes.html', informe: 'informe.html', horas: 'horas.html', horarios: 'horarios.html', whatsapp: 'whatsapp.html', revision: 'revision.html', despacho: 'despacho.html', pdf: 'pdf.html', buscar: 'buscar.html', mi_dia: 'mi_dia.html', diagnostico: 'diagnostico.html', requerimiento: 'requerimiento.html', radicar: 'radicar.html', cronogramas: 'cronogramas.html', programados: 'programados.html', cruce: 'cruce.html', optimizar: 'optimizar.html', descuentos: 'descuentos.html', espartillos: 'espartillos.html', preguntar: 'preguntar.html', instrumento: 'instrumento.html', tramos: 'tramos.html', criticos: 'criticos.html', analisis: 'analisis.html', base: 'base.html' }).map(([k, f]) => [k, resolve(raiz, f)])),
    },
  },
  plugins: [
    {
      // iPhone + service worker: un <link rel="stylesheet" crossorigin> a veces no se aplica y la página queda pelada
      name: 'css-sin-crossorigin',
      enforce: 'post',
      transformIndexHtml(html) {
        return html.replace(/<link rel="stylesheet" crossorigin href=/g, '<link rel="stylesheet" href=');
      },
    },
    VitePWA({
      registerType: 'autoUpdate',
      manifest: {
        name: 'Microrrutas · Subsanaciones',
        short_name: 'Microrrutas',
        description: 'Revisión de lotes de zonas verdes: pre-rutas, visitas y subsanaciones.',
        lang: 'es',
        // La app instalada abre en el Mapa rápido. `id` es la dirección con la que ya se instaló: sin él, el celular la
        // tomaría como otra app. Va con el nombre del repositorio porque se cuenta desde la raíz del sitio
        // en GitHub Pages; en Amplify (AWS_APP_ID) la app está en la raíz
        ...(process.env.GITHUB_REPOSITORY ? { id: '/' + process.env.GITHUB_REPOSITORY.split('/')[1] + '/subsanaciones.html' }
          : process.env.AWS_APP_ID ? { id: '/subsanaciones.html' } : {}),
        start_url: './mapa_rapido.html',
        scope: './',
        display: 'standalone',
        theme_color: '#167a55',
        background_color: '#f3f6f5',
        icons: [
          { src: 'icons/icono-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icono-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icono-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        shortcuts: [
          { name: 'Mapa', url: './mapa_rapido.html' },
          { name: 'Pendientes', url: './pendientes.html' },
          { name: 'Informe diario', url: './informe.html' },
        ],
      },
      workbox: {
        // Código, estilos e íconos quedan guardados al instalar (funcionan sin conexión).
        // Las capas de data/ (hasta 16 MB) se guardan la primera vez que se abren.
        globPatterns: ['**/*.{js,css,png,svg,gif,woff,woff2}'],
        globIgnores: ['data/**', '**/*.map'],
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
        navigateFallback: null,
        importScripts: ['sw-paginas.js'],
        runtimeCaching: [
          {
            // El Mapa rápido (en campo, con poca señal): espera la versión publicada solo 2 s y si no, abre la guardada;
            // la nueva se sigue bajando y queda para la próxima vez. Va antes de la regla general de páginas.
            // No sirve la guardada si su CSS ya no está: el celular mostraba la barra partida y el mapa en blanco.
            urlPattern: ({ request, url }) => request.mode === 'navigate' && url.pathname.endsWith('/mapa_rapido.html'),
            handler: 'NetworkFirst',
            options: {
              cacheName: 'paginas', networkTimeoutSeconds: 2, matchOptions: { ignoreSearch: true },
              plugins: [{ cachedResponseWillBeUsed: function (arg) { return paginaGuardadaSirve(arg && arg.cachedResponse); } }],
            },
          },
          {
            // Las páginas: con señal siempre la versión publicada (guardadas, el celular mostraba la vieja hasta
            // abrirla dos veces); sin señal, la última que se abrió. ?lote=... no cuenta para encontrarla guardada
            urlPattern: ({ request }) => request.mode === 'navigate',
            handler: 'NetworkFirst',
            options: {
              cacheName: 'paginas', networkTimeoutSeconds: 6, matchOptions: { ignoreSearch: true },
              plugins: [{ cachedResponseWillBeUsed: function (arg) { return paginaGuardadaSirve(arg && arg.cachedResponse); } }],
            },
          },
          {
            urlPattern: ({ url }) => url.pathname.includes('/data/'),
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'capas', expiration: { maxEntries: 80 } },
          },
          {
            // Fondos pedidos con CORS (Mapa rápido con crossOrigin, imagen satelital de Descuentos): caja aparte y solo
            // respuestas 200. Si compartieran caja con las «opacas» de las demás páginas (sin crossOrigin), el navegador
            // rechazaría la copia opaca y el fondo saldría gris (pasó el 16/12/2026)
            urlPattern: ({ url, request }) => request.mode === 'cors' && /^https:\/\/(mt[0-3]\.google\.com|[abc]\.tile\.openstreetmap\.org)\//.test(url.href),
            handler: 'CacheFirst',
            options: {
              cacheName: 'teselas-cors',
              expiration: { maxEntries: 4000, maxAgeSeconds: 30 * 24 * 3600, purgeOnQuotaError: true },
              cacheableResponse: { statuses: [200] },
            },
          },
          {
            // Fondos del mapa: lo ya visto queda disponible sin señal en campo (Google reparte entre mt0 y mt3).
            // Las demás páginas los piden sin CORS (respuesta opaca); los pedidos con CORS van a la regla de arriba
            urlPattern: /^https:\/\/(mt[0-3]\.google\.com|[abc]\.tile\.openstreetmap\.org)\//,
            handler: 'CacheFirst',
            options: {
              cacheName: 'teselas',
              expiration: { maxEntries: 4000, maxAgeSeconds: 30 * 24 * 3600 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          {
            // Ortofotos de la Alcaldía y Esri: lo ya visto sale al instante y sin señal. La Alcaldía no permite CORS y se
            // guarda «opaca» (ocupa más de lo que pesa en el cupo del navegador): por eso un tope y, si falta espacio, se vacía
            urlPattern: /^https:\/\/(www\.medellin\.gov\.co\/servidormapas\/rest\/services\/ServiciosCiudad\/IMAGEN_WEBM[^/]*\/MapServer\/tile|server\.arcgisonline\.com\/ArcGIS\/rest\/services\/World_Imagery\/MapServer\/tile)\//,
            handler: 'CacheFirst',
            options: {
              cacheName: 'ortofotos',
              expiration: { maxEntries: 1500, maxAgeSeconds: 60 * 24 * 3600, purgeOnQuotaError: true },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
    }),
  ],
});
