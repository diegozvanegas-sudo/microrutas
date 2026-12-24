# 💬 WhatsApp automático · cómo continuar

Escrito el 24/12/2026. Para retomar, decirle a Claude: «sigamos con WhatsApp» (lee este archivo).

## Cómo está hoy (comprobado el 24/12/2026)
- La función `whatsapp` **no está instalada** en Supabase (responde 404): hoy nadie envía por ahí. El código ya exige sesión y acceso a Microrrutas.
- `whatsapp-bot` sí está instalada, pero sin configurar (falta el secreto `BOT_SECRETO`).
- La tarea que manda los envíos programados no está activa.
- Hay **un mensaje programado para el 12/11/2026 que nunca salió**. Cancelarlo en 🗓️ Envíos programados antes de activar la tarea, o saldría atrasado.
- La herramienta de Supabase de este PC entra con una cuenta sin permiso sobre el proyecto de Microrrutas.
- No se sabe de ningún servidor de Evolution API montado.

## Falta decidir (Diego)
1. Para qué: envíos programados, el bot, o mandar a los grupos sin tocar el celular. Si basta con abrir WhatsApp y tocar enviar, **no montarlo**.
2. Dónde: servidor alquilado (encendido siempre) o este PC (solo para ensayar).
3. Si ya hay servidor, dominio y una línea aparte.

Riesgo: Evolution API no es el servicio oficial de WhatsApp y pueden bloquear el número. Nunca la línea personal ni la de la entidad.

## Pasos, en orden
| # | Qué | Quién |
|---|---|---|
| 1 | Cancelar el mensaje viejo en 🗓️ Envíos programados | Diego |
| 2 | Alquilar el servidor: Ubuntu 24.04, 2 GB de memoria (la guía calcula 5 a 10 dólares al mes; confirmar) | Diego |
| 3 | Dominio, p. ej. `whatsapp.midominio.com`, apuntando al servidor; puertos 80 y 443 abiertos | Diego |
| 4 | Instalar Docker y la carpeta `evolution-api/` en el servidor (pasos en `evolution-api/README.md`) | Diego, con los comandos que da Claude |
| 5 | `npx supabase login` en este PC con la cuenta dueña del proyecto | Diego |
| 6 | Guardar en los secretos de Supabase `EVOLUTION_URL`, `EVOLUTION_API_KEY` y `EVOLUTION_INSTANCIA=microrutas` | Diego (la clave no se pega en el chat ni en el repositorio) |
| 7 | Instalar la función: `npx supabase functions deploy whatsapp --project-ref <proyecto>` | Claude, con autorización |
| 8 | Más → 💬 WhatsApp → Conectar (QR) y mandar un mensaje de prueba | Diego |
| 9 | Comprobar que una cuenta solo de Rutina recibe «no tiene acceso» | Claude |
| 10 | Solo si se quieren envíos programados: `node scripts/activar_programados.mjs --ver` y luego activar | Claude, con autorización |
| 11 | Solo si se quiere el bot: `BOT_SECRETO` y números autorizados | Los dos |

Al terminar, borrar este archivo.
