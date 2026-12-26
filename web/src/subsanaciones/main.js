// Entrada de subsanaciones.html: estilos, sesión y arranque de la página.
import { activarHistorial } from '../cambios_ui.js';
import './estilos.css';
import { iniciarEncabezado } from '../encabezado.js';
import { supabase, configurado } from '../supabase.js';
import { crearApi } from '../api.js';
import { asegurarSesion, cerrarSesion, aplicarPermisos } from '../sesion.js';
import { iniciar } from './app.js';
import { iniciarAuditoria } from './auditoria.js';
import { confirmar } from './ui.js';
import { CLAVE as VISITAS_COLA, firmarLista } from './cola_visitas.js';
import { CLAVE_EV } from '../evidencia_cola.js';
import { CLAVE as RUTAS_PENDIENTES, leerRutasPendientes } from './rutas_pendientes.js';

// Copia de las visitas en el equipo (app.js y el mapa rápido): es de un usuario, cada uno ve solo las suyas
var CACHE = 'subsanaciones_cache', DUENO = 'subsanaciones_cache_usuario';
function borrarCopia() {
    try {
        localStorage.removeItem(CACHE);
        localStorage.removeItem(DUENO);
        localStorage.removeItem('subsanaciones_visitas_marca');
        localStorage.removeItem('subsanaciones_rutas_marca');
        localStorage.removeItem(RUTAS_PENDIENTES);
    } catch (e) {}
}

async function arrancar() {
    iniciarEncabezado();
    if (!configurado) { iniciarAuditoria(null, null); return iniciar(null, {}); }
    var usuario = await asegurarSesion(supabase);
    // Lo que quedó sin subir es de quien lo hizo: se firma antes de cambiar la cuenta de la copia
    try { firmarLista(localStorage, VISITAS_COLA, usuario.id); firmarLista(localStorage, CLAVE_EV, usuario.id); } catch (e) { /* sin espacio: se firma al abrir otra vez */ }
    try {
        if (localStorage.getItem(DUENO) !== usuario.id) { borrarCopia(); localStorage.setItem(DUENO, usuario.id); }
    } catch (e) {}
    var salir = document.getElementById('btn-salir');
    salir.hidden = false;
    salir.title = 'Cerrar sesión de ' + usuario.email;
    salir.onclick = async function () {
        if (Object.keys(leerRutasPendientes(localStorage, usuario.id)).length &&
            !await confirmar('¿Salir y perder la pre-ruta?', 'Hay cambios de la pre-ruta en este equipo que no se han subido. Si sale ahora, se pierden.', 'Salir de todos modos')) return;
        borrarCopia(); cerrarSesion(supabase);
    };
    // Nombre con el que la base firma las visitas; mientras llega (o sin conexión) se muestra el correo
    var cfg = { url: true, id: usuario.id, usuario: usuario.email };
    // La sesión es la misma en todas las pestañas: si en otra entró otra persona, esta no guarda nada a su nombre
    cfg.otraCuenta = async function () {
        if (navigator.onLine === false) return false;   // sin señal no se manda nada, y preguntar demora
        var s = null;
        try { s = (await supabase.auth.getSession()).data.session; } catch (e) { return false; }
        return !!(s && s.user && s.user.id !== usuario.id);
    };
    supabase.rpc('nombre_usuario').then(function (res) { if (!res.error && res.data) cfg.usuario = res.data; });
    // Antes de arrancar la página, para que con los permisos guardados en el equipo un enlace directo
    // (?herramienta=…, #auditar) no abra lo que el administrador le apagó a este usuario
    var permisos = aplicarPermisos(supabase, usuario);
    activarHistorial(supabase);
    cfg.permisos = permisos;
    var pagina = iniciar(crearApi(supabase), cfg);
    // 🔍 Auditar ZIP: el motor del PC hace la auditoría; los resultados quedan en Supabase para el celular
    iniciarAuditoria(supabase, usuario);
    // "Contrato" y "Usuarios" según el permiso; el administrador además filtra por usuario (ve las visitas de todos)
    if ((await permisos).admin) {
        var res = await supabase.from('perfiles').select('id, nombre').order('nombre');
        if (!res.error) pagina.mostrarUsuarios(res.data.map(function (p) { return { id: p.id, nombre: p.nombre || 'Sin nombre' }; }));
    }
}

arrancar();
