// Datos y textos de las ventanas «Posibles hallazgos» y «Buena operación» del mapa (mensajes_ui.js), sin tocar la pantalla.
import { esc } from './rapido_html.js';
import { HALLAZGOS, buscarHallazgos, mensajeHallazgo, hallazgosArbol } from '../subsanaciones/hallazgos.js';
import { BUENAS, buscarBuenas, mensaje as mensajeBuena } from '../subsanaciones/buenaoperacion.js';
import { lotesCercanos } from '../subsanaciones/dondeestoy.js';
import { puede } from '../secciones.js';

function metros(a, b) {
    var k = Math.PI / 180, x = (b[1] - a[1]) * k * Math.cos((a[0] + b[0]) / 2 * k), y = (b[0] - a[0]) * k;
    return Math.sqrt(x * x + y * y) * 6371000;
}
function plural(n, uno, varios) { return n + ' ' + (n === 1 ? uno : varios); }

// ¿El administrador le apagó esta herramienta a la cuenta? permisos: la última copia que dejó sesion.js en el equipo
export function apagada(permisos, que) { return !!permisos && !puede(permisos, que); }

// d: { lotes: direccionesLotes, centros, puntos } · u: lo que dijo el ubicador ({ lote, mr, dist } | null)
// → { lote, cercanos } como los pide opcionesDonde(): los 3 lotes a menos de 300 m
export function lotesAqui(d, lat, lon, u) {
    var L = d.lotes || {}, C = d.centros || {}, P = d.puntos || {}, mrDe = {};
    Object.keys(L).forEach(function (mr) { var l = String(L[mr].lote || '').trim(); if (l && l !== 'NA' && !mrDe[l]) mrDe[l] = mr; });
    var dato = function (lote, mr) {
        var p = L[mr] || {}, l = String(lote || p.lote || '').trim();
        return { lote: l && l !== 'NA' ? l : '', mr: mr || '', d: p.d || '' };
    };
    var ids = Object.keys(C).concat(Object.keys(P).filter(function (k) { return !C[k]; }));
    var cercanos = lotesCercanos(ids, function (id) {
        return Math.min.apply(null, (P[id] || [C[id]]).map(function (p) { return metros([lat, lon], p); }));
    }, 3, 300).map(function (x) {
        var mr = L[x.id] ? x.id : mrDe[x.id] || '';
        return Object.assign(dato(mr === x.id ? '' : x.id, mr), { dist: x.dist });
    });
    return { lote: u ? Object.assign(dato(u.lote, u.mr), { dist: u.dist || 0 }) : null, cercanos: cercanos };
}

function wa(t) { return 'https://wa.me/?text=' + encodeURIComponent(t); }

// → { cuenta, lista, conDir }: conDir = hay un reporte de árbol a la vista y hace falta la dirección
export function vistaHallazgos(q, soloArboles, dir) {
    q = String(q || '').trim();
    var arb = hallazgosArbol(), idx = buscarHallazgos(q);
    if (soloArboles) idx = q ? idx.filter(function (i) { return arb.indexOf(i) !== -1; }) : arb;
    return {
        conDir: idx.some(function (i) { return HALLAZGOS[i].arbol; }),
        cuenta: soloArboles ? plural(idx.length, 'reporte de árbol', 'reportes de árboles') + (q ? ' con «' + q + '»' : '') + '. Escriba la dirección y copie.'
            : !q ? HALLAZGOS.length + ' mensajes. Escriba qué vio para encontrar el que sirve.'
            : idx.length ? plural(idx.length, 'mensaje', 'mensajes') + ' con «' + q + '»'
            : 'Nada con «' + q + '». Pruebe con otra palabra: piedras, peatones, EPP, lluvia, combustible…',
        lista: idx.map(function (i) {
            var h = HALLAZGOS[i], m = mensajeHallazgo(i, dir);
            return '<div class="mc-item"><b>' + esc(h.t) + '</b><p' + (h.formato ? ' class="mc-formato"' : '') + '>' + esc(m) + '</p><div class="mc-acc">' +
                '<button type="button" class="wa" data-mc-copiar="' + i + '">📋 Copiar</button>' +
                '<a class="boton secundario" target="_blank" rel="noopener" href="' + esc(wa(m)) + '">💬 WhatsApp</a></div></div>';
        }).join('')
    };
}

// marcados: índices elegidos para un solo mensaje
export function vistaBuenas(q, lugar, marcados, soloMarcados) {
    q = String(q || '').trim();
    var idx = buscarBuenas(q), grupo = '';
    if (soloMarcados) idx = idx.filter(function (i) { return marcados.indexOf(i) !== -1; });
    return {
        cuenta: (q ? plural(idx.length, 'mensaje', 'mensajes') + ' con «' + q + '»' : BUENAS.length + ' mensajes') +
            (marcados.length ? ' · ' + plural(marcados.length, 'marcado', 'marcados') : '') +
            (idx.length ? '' : soloMarcados ? '. No hay marcados aquí.' : '. Pruebe con otra palabra: mallas, señales, EPP, barrido, fotos…'),
        lista: idx.map(function (i) {
            var b = BUENAS[i], si = marcados.indexOf(i) !== -1;
            var cab = !q && !soloMarcados && b.g !== grupo ? '<h3 class="mc-grupo">' + esc(grupo = b.g) + '</h3>' : '';
            return cab + '<div class="mc-item' + (si ? ' mc-si' : '') + '"><label class="mc-marca"><input type="checkbox" data-mc-marcar="' + i + '"' + (si ? ' checked' : '') + '>' +
                '<span><b>' + esc(b.t) + '</b><span class="mc-texto">' + esc(mensajeBuena(i, lugar)) + '</span></span></label>' +
                '<div class="mc-acc"><button type="button" class="wa" data-mc-copiar="' + i + '">📋 Copiar</button></div></div>';
        }).join('')
    };
}
