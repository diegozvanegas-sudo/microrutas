# Fase 0 · Inventario técnico (24/12/2026)

Solo lectura del repositorio en `6f9a67e`. No se leyeron los `.env` ni la base de producción: lo que se dice de la base sale de las migraciones.

## Qué es
App de la interventoría del corte de césped de Medellín (computador y celular, con y sin señal). Etapa: en producción, un solo desarrollador, equipo pequeño.

## Piezas
| Pieza | Tecnología | Dónde |
|---|---|---|
| Páginas (31, más `estilos.html`, el catálogo local) | HTML + JavaScript sin framework, Vite 6, PWA (Workbox) | `web/` |
| Mapas | Leaflet; `index.html` es la exportación de qgis2web | `web/mapa_rapido.html`, `web/index.html` |
| Datos y permisos | Supabase: PostgreSQL + PostGIS, RLS, Storage, Auth | `supabase/migrations/` (42) |
| Funciones del servidor | 2 Edge Functions (Deno): envíos de WhatsApp y bot | `supabase/functions/` |
| WhatsApp | Evolution API en un VPS (Docker + Caddy) | `evolution-api/` |
| Auditoría de ZIP | Motor Python en el PC, con Claude Code | `zonas_verdes/` |
| Asistente de preguntas | Trabajador Node en el PC, solo lectura | `scripts/asistente/` |
| Publicación | GitHub Pages al subir a `main`; el repositorio también trae configuración de Netlify | `.github/workflows/`, `netlify.toml` |

Servicios externos: Google Drive, OpenStreetMap (Overpass), ortofoto y catastro de la Alcaldía, Esri y Google (fondos).

## Cómo se comunica
- La página habla directo con Supabase con la llave pública; el permiso lo decide la RLS. No hay backend propio intermedio.
- `src/api.js` y `src/delta.js` traen visitas por páginas y solo lo que cambió; la copia queda en el equipo.
- Sin señal, la visita espera en `src/subsanaciones/cola_visitas.js`.
- Rutina (otra app) usa el mismo proyecto de Supabase y las mismas cuentas; `public.accesos` dice a qué app entra cada una.

## Módulos críticos
Visitas y subsanaciones, pre-rutas, PQR, descuentos, Mapa rápido, sesión y permisos (`src/sesion.js`, migraciones 0004, 0024 y 0025).

## Medidas
| Medida | Valor |
|---|---|
| Módulos en `web/src` | 165; 113 los importa alguna prueba directamente |
| Pruebas | 726, todas pasan; no hay pruebas de navegación automáticas |
| Archivos más grandes | `subsanaciones/app.js` 4.568 líneas (una sola función de 4.522), `mapa_rapido.html` 4.418, `index.html` 2.097 |
| Copias de la función `esc()` | más de 20 |
| `npm audit` en `web/` | 11 paquetes: 2 críticos, 2 altos, 6 moderados, 1 bajo. En la raíz, 0 |
| Publicaciones en GitHub | 36 de las últimas 36 sin fallas |

### Carga (servidor local, procesador frenado 4×, sin sesión; una sola medición)
| Página | LCP | CLS | Archivos propios |
|---|---|---|---|
| Mapa completo (`index.html`) | 6,9 s | 0 | 18,0 MB |
| Revisión | 0,2 s | 0,571 | 2,0 MB |
| Mapa rápido | 0,7 s | 0,012 | 0,9 MB |
| PQR | 0,6 s | 0,041 | 0,6 MB |
| Subsanaciones | 0,2 s | 0,039 | 1,5 MB |
| Descuentos | 0,1 s | 0,018 | 1,2 MB |
| Informe | 0,2 s | 0 | 0,3 MB |

La red era local: en un celular con poca señal serán más lentas. INP no se midió.

## Sin verificar
Políticas, índices y número de filas reales en producción, consultas lentas, estado del VPS, fecha de la última copia restaurada, pantallas con sesión iniciada.
