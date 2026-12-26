// ✉️ Correo de un descuento o una adición: asunto y texto armados con los datos del documento, y a quién se envía.
// El destinatario, el contrato y la firma son privados y el repositorio es público: no van aquí. Los pone cada quien en la
// ventana y quedan en su cuenta (preferencias_usuario, 0038, clave «descuentos_correo»), con copia en este equipo.
import { tipo, esAdicion } from './tipos.js';
import { areaFila, areaActualizada, m2, textoLotes, nombreFila, totales, anillosDibujo, centroAnillos } from './descuentos.js';
import { BARRIOS } from '../mapa/barrios.js';

export var CLAVE = 'descuentos_correo', COPIA = 'desc_correo';
export var CAMPOS = ['para', 'cc', 'cuenta', 'contrato', 'saludo', 'firma', 'cargo', 'adjunto'];
export function prefs(x) {
    var o = { saludo: 'Cordial saludo.', cargo: 'Interventoría – Servicio de Corte de Césped', adjunto: 'word' };
    CAMPOS.forEach(function (k) { if (x && typeof x[k] === 'string') o[k] = x[k].trim(); else if (!o[k]) o[k] = ''; });
    return o;
}

function plano(s) { return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim(); }
// «la comuna Aranjuez» → «Comuna 4 – Aranjuez». Lo que no se reconoce queda como está escrito
export function sectorConNumero(sector) {
    var m = /^(?:la )?comuna (.+)$/i.exec(String(sector || '').trim());
    if (!m) return String(sector || '').trim();
    var t = BARRIOS.map(function (b) { return b.t; }).filter(function (x) { var p = /^Comuna \d+ – (.+)$/.exec(x); return p && plano(p[1]) === plano(m[1]); })[0];
    return t || String(sector).trim();
}
function minuscula(s) { return s.charAt(0).toLowerCase() + s.slice(1); }
function mayuscula(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
// «DESCUENTO POR CERRAMIENTO MICRORRUTA {lotes}» → «Descuento por cerramiento»
function asuntoTipo(t) { return mayuscula(t.titulo.replace(/\s*MICRORRUTA \{lotes\}/, '').toLowerCase()); }
function conLote(f) { return !f.nuevo && f.lote && !/^N\/?A$/i.test(f.lote); }
// Un lote: «microrruta Z1CC0122, lote 184». Varios: «microrrutas Z… - 1 y Z… - 2»
function cuales(filas) {
    if (filas.length !== 1) return 'microrrutas ' + textoLotes(filas);
    var f = filas[0];
    if (f.nuevo) return nombreFila(f);
    return 'microrruta ' + f.mr + (conLote(f) ? ', lote ' + f.lote : '');
}
function coordenadas(f) {
    var c = centroAnillos(anillosDibujo(f));
    return c ? Math.abs(c[0]).toFixed(5) + (c[0] < 0 ? ' S, ' : ' N, ') + Math.abs(c[1]).toFixed(5) + (c[1] < 0 ? ' W' : ' E') : '';
}
// Lo que se encontró, tal como quedó en el texto del documento, sin repetir la presentación
function hallazgo(d) {
    var intro = String((d.textos || {}).intro || '').trim(), i = intro.indexOf('se evidenció'), lugar = String((d.campos || {}).lugar || '').trim();
    if (i === -1) return intro;
    var uno = d.filas.length === 1 && !d.filas[0].nuevo;
    return 'En la verificación' + (uno && lugar ? ' del lote, ubicado en ' + lugar : '') + ', ' + intro.slice(i);
}

// d: el documento · c: prefs · nFotos → { asunto, cuerpo }
export function textosCorreo(d, c, nFotos) {
    var filas = d.filas || [], ad = esAdicion(d.tipo), t = tipo(d.tipo), nombre = asuntoTipo(t), sector = sectorConNumero(d.sector), que = ad ? 'a adicionar' : 'a descontar';
    // La novedad no subsanada se descuenta de esa factura: no cambia el área del lote
    var factura = d.tipo === 'no_subsanado', quien = cuales(filas), varios = filas.length > 1, soloNuevos = filas.length > 0 && filas.every(function (f) { return f.nuevo; });
    var lineas = function (l) { return l.filter(Boolean).map(function (x) { return '• ' + x; }).join('\n'); };
    var sitios = filas.map(function (f) {
        var l = lineas([varios && nombreFila(f), f.dir && 'Ubicación: ' + String(f.dir).trim().replace(/\.$/, '') + '.', coordenadas(f) && 'Coordenadas: ' + coordenadas(f) + '.', 'Área ' + que + ': ' + m2(areaFila(f)) + ' m².']);
        return l;
    });
    var areas = filas.map(function (f) {
        return lineas([f.mr && 'Microrruta: ' + f.mr, f.nuevo ? 'Lote: nuevo' : conLote(f) && 'Lote: ' + f.lote, !f.nuevo && 'Área en base de datos: ' + m2(f.areaBase) + ' m²', 'Área ' + que + ': ' + m2(areaFila(f)) + ' m²',
            (factura ? 'Área a reconocer: ' : 'Área actualizada: ') + m2(areaActualizada(f, ad)) + ' m²']);
    });
    var tot = totales(filas, ad);
    var partes = [
        c.saludo,
        'Adjunto el informe de ' + minuscula(nombre) + ' ' + (varios ? 'de las ' : filas.length && filas[0].nuevo && !filas[0].mr ? 'del ' : 'de la ') + (filas.length && filas[0].nuevo && filas[0].mr && !varios ? 'microrruta ' : '') + quien + (sector ? ', ' + (varios ? 'ubicadas' : filas.length && filas[0].nuevo && !filas[0].mr ? 'ubicado' : 'ubicada') + ' en ' + (/^Comuna/.test(sector) ? 'la ' + minuscula(sector) : sector) : '') +
            ', elaborado por la interventoría del servicio de Corte de Césped' + (c.contrato ? ' en el marco del contrato ' + c.contrato : '') + '.',
        hallazgo(d),
        sitios.join('\n\n'),
        factura ? 'En consecuencia, el área que se reconoce en la facturación del periodo queda así:'
            : soloNuevos ? 'En consecuencia, se propone incluir esta área en la base de datos del servicio así:' : 'En consecuencia, se propone actualizar el área de intervención ' + (varios ? 'de los lotes' : 'del lote') + ' así:',
        areas.join('\n\n'),
        varios ? 'En total: ' + m2(tot.descontar) + ' m² ' + que + '.' : '',
        'El informe adjunto contiene la localización ' + (soloNuevos ? 'de la zona verde' : varios ? 'de las microrrutas' : 'de la microrruta') + (nFotos ? ', la señalización del área ' + que + ' y el registro fotográfico.' : ' y la señalización del área ' + que + '.'),
        'Quedamos atentos a su revisión, sus observaciones y la aceptación ' + (factura ? 'del descuento.' : 'de la propuesta para actualizar el área ' + (soloNuevos ? '' : varios ? 'de los lotes ' : 'del lote ') + 'en la base de datos.'),
        'Atentamente,',
        [c.firma, c.cargo].filter(Boolean).join('\n')
    ];
    return {
        asunto: nombre + ' – ' + mayuscula(quien) + (sector ? ' (' + mayuscula(sector.replace(/^(el|la) /i, '')) + ')' : '') + (c.contrato ? ' – Contrato ' + c.contrato : ''),
        cuerpo: partes.filter(Boolean).join('\n\n')
    };
}

// «a@x.co, b@y.co; c@z.co» → { lista, malos }
export function correos(texto) {
    var l = String(texto || '').split(/[\s,;]+/).filter(Boolean);
    return { lista: l, malos: l.filter(function (x) { return !/^[^\s@<>"]+@[^\s@<>"]+\.[a-z]{2,}$/i.test(x); }) };
}
// Lo que impide abrir el correo ('' = se puede)
export function problema(m) {
    var p = correos(m.para), c = correos(m.cc), malos = p.malos.concat(c.malos);
    if (!p.lista.length) return 'Escriba para quién es el correo.';
    if (malos.length) return 'Revise ' + (malos.length === 1 ? 'este correo: ' : 'estos correos: ') + malos.join(', ') + '.';
    if (!String(m.asunto || '').trim() || !String(m.cuerpo || '').trim()) return 'El correo no tiene asunto o texto.';
    var h = (m.asunto + ' ' + m.cuerpo).match(/\[falta: [^\]]+\]/);
    return h ? 'El texto tiene un dato sin llenar: ' + h[0] + '. Llénelo en el documento o corríjalo aquí.' : '';
}
// Tope de Gmail para un enlace: un texto más largo no va en él (se copia y se pega)
var TOPE = 7500;
// movil: abre la app de correo del celular; en el computador, la redacción de Gmail. → { url, sinTexto }
export function enlaceCorreo(m, movil) {
    var e = encodeURIComponent, para = correos(m.para).lista.join(','), cc = correos(m.cc).lista.join(',');
    var armar = function (cuerpo) {
        if (movil) return 'mailto:' + para.split(',').map(e).join(',') + '?subject=' + e(m.asunto) + (cc ? '&cc=' + e(cc) : '') + '&body=' + e(cuerpo.replace(/\n/g, '\r\n'));
        return 'https://mail.google.com/mail/?' + (m.cuenta ? 'authuser=' + e(m.cuenta) + '&' : '') + 'view=cm&fs=1&to=' + e(para) + (cc ? '&cc=' + e(cc) : '') + '&su=' + e(m.asunto) + '&body=' + e(cuerpo);
    };
    var url = armar(m.cuerpo);
    return url.length <= TOPE ? { url: url, sinTexto: false } : { url: armar(''), sinTexto: true };
}

// ---------- Datos fijos: en la cuenta, con copia en este equipo (de esa cuenta) ----------
export function leerCopiaCorreo(almacen, usuario) {
    try { var v = JSON.parse(almacen.getItem(COPIA)); return v && v.usuario === usuario ? v.datos : null; } catch (e) { return null; }
}
function copiar(almacen, usuario, datos) { try { almacen.setItem(COPIA, JSON.stringify({ usuario: usuario, datos: datos })); return true; } catch (e) { return false; } }
export async function traerPrefs(supabase, almacen, usuario) {
    var copia = leerCopiaCorreo(almacen, usuario);
    if (!supabase || !usuario) return prefs(copia);
    try {
        var r = await supabase.from('preferencias_usuario').select('datos').eq('clave', CLAVE).maybeSingle();
        if (r.error) return prefs(copia);
        if (r.data) copiar(almacen, usuario, r.data.datos);
        return prefs(r.data ? r.data.datos : copia);
    } catch (e) { return prefs(copia); }
}
// → { cuenta: true si quedó en la cuenta, equipo: true si quedó aquí, error }
export async function guardarPrefs(supabase, almacen, usuario, datos) {
    var p = prefs(datos), equipo = copiar(almacen, usuario, p);
    if (!supabase || !usuario) return { cuenta: false, equipo: equipo };
    try {
        var r = await supabase.from('preferencias_usuario').upsert({ usuario: usuario, clave: CLAVE, datos: p }, { onConflict: 'usuario,clave' });
        return { cuenta: !r.error, equipo: equipo, error: r.error || null };
    } catch (e) { return { cuenta: false, equipo: equipo, error: e }; }
}
