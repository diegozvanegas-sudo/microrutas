// ✉️ Correo de un descuento o una adición (src/descuentos/correo.js). Uso: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { textosCorreo, sectorConNumero, prefs, correos, problema, enlaceCorreo, guardarPrefs, traerPrefs, COPIA } from '../src/descuentos/correo.js';
import { textosDeTipo } from '../src/descuentos/descuentos.js';
import { TIPOS } from '../src/descuentos/tipos.js';

const C = prefs({ para: 'ana@ejemplo.co', contrato: 'CW000001', firma: 'Persona de Prueba' });
const cuadro = [[6.2742, -75.562], [6.2742, -75.5619], [6.2743, -75.5619], [6.2743, -75.562]];
function doc(tipo, campos, filas, sector = 'la comuna Aranjuez') {
    const d = { tipo, fecha: '2026-12-12', sector, campos, filas };
    d.textos = textosDeTipo(tipo, d);
    return d;
}
const fila = (mas) => ({ mr: 'Z1CC0122', lote: '184', areaBase: 387, manual: true, areaDescontar: 29, dibujo: cuadro, dir: 'Calle 80 # 50C-74', ...mas });
const ampliacion = () => doc('adicion_ampliacion', { descripcion: 'una franja de zona verde pública', lugar: 'la Calle 78 entre la Carrera 51 y la Carrera 51B' }, [fila()]);

test('adición por ampliación: el mismo correo que se envía a mano', () => {
    const t = textosCorreo(ampliacion(), C, 3);
    assert.equal(t.asunto, 'Adición de área por ampliación – Microrruta Z1CC0122, lote 184 (Comuna 4 – Aranjuez) – Contrato CW000001');
    assert.equal(t.cuerpo, `Cordial saludo.

Adjunto el informe de adición de área por ampliación de la microrruta Z1CC0122, lote 184, ubicada en la comuna 4 – Aranjuez, elaborado por la interventoría del servicio de Corte de Césped en el marco del contrato CW000001.

En la verificación del lote, ubicado en la Calle 78 entre la Carrera 51 y la Carrera 51B, se evidenció que el lote tiene más zona verde que la registrada en la base de datos: una franja de zona verde pública.

• Ubicación: Calle 80 # 50C-74.
• Coordenadas: 6.27425 N, 75.56195 W.
• Área a adicionar: 29 m².

En consecuencia, se propone actualizar el área de intervención del lote así:

• Microrruta: Z1CC0122
• Lote: 184
• Área en base de datos: 387 m²
• Área a adicionar: 29 m²
• Área actualizada: 416 m²

El informe adjunto contiene la localización de la microrruta, la señalización del área a adicionar y el registro fotográfico.

Quedamos atentos a su revisión, sus observaciones y la aceptación de la propuesta para actualizar el área del lote en la base de datos.

Atentamente,

Persona de Prueba
Interventoría – Servicio de Corte de Césped`);
});
test('descuento: resta, y sin fotos no promete el registro fotográfico', () => {
    const t = textosCorreo(doc('cerramiento', { causa: 'un conjunto', lugar: 'la Urbanización X' }, [fila()], 'el corregimiento San Cristóbal'), prefs({}), 0);
    assert.equal(t.asunto, 'Descuento por cerramiento – Microrruta Z1CC0122, lote 184 (Corregimiento San Cristóbal)');
    assert.match(t.cuerpo, /ubicada en el corregimiento San Cristóbal, elaborado por la interventoría del servicio de Corte de Césped\.\n/);
    assert.match(t.cuerpo, /Área a descontar: 29 m²\n• Área actualizada: 358 m²/);
    assert.doesNotMatch(t.cuerpo, /fotográfico|contrato/);
});
test('novedad no subsanada: es de esa factura, no propone cambiar el área del lote', () => {
    const t = textosCorreo(doc('no_subsanado', { novedad: 'corte incompleto', motivo: 'no fue corregida', lugar: 'la Calle 1' }, [fila()]), C, 1);
    assert.match(t.cuerpo, /Área a reconocer: 358 m²/);
    assert.doesNotMatch(t.cuerpo, /actualizar el área/);
});
test('varios lotes y lote nuevo', () => {
    const v = textosCorreo(doc('zona_dura', { superficie: 'concreto', lugar: 'el parque' }, [fila(), fila({ mr: 'Z1CC0123', lote: '185' })]), C, 0);
    assert.match(v.asunto, /– Microrrutas Z1CC0122 - 184 y Z1CC0123 - 185 \(/);
    assert.match(v.cuerpo, /de las microrrutas .* ubicadas en/);
    assert.match(v.cuerpo, /En total: 58 m² a descontar\./);
    const n = textosCorreo(doc('adicion_zona_nueva', { descripcion: 'una franja', lugar: 'la Calle 80' }, [fila({ mr: '', lote: '', nuevo: true, areaBase: 0, dir: 'Calle 80' })]), C, 0);
    assert.match(n.cuerpo, /informe de adición de área por zona verde nueva del lote nuevo \(Calle 80\), ubicado en la comuna 4/);
    assert.match(n.cuerpo, /• Lote: nuevo\n• Área a adicionar: 29 m²\n• Área actualizada: 29 m²/);
    assert.doesNotMatch(n.cuerpo, /base de datos: 0/);
});
test('ningún tipo deja undefined ni espacios dobles, y el texto cambiado a mano se respeta', () => {
    for (const t of TIPOS) {
        const campos = Object.fromEntries(t.campos.map((x) => [x.clave, x.ejemplo])), r = textosCorreo(doc(t.clave, campos, [fila()]), C, 2);
        assert.doesNotMatch(r.asunto + r.cuerpo, /undefined|null|NaN|\{|falta:| {2}|MICRORRUTA/, t.clave);
        assert.equal(problema({ para: 'a@b.co', ...r }), '', t.clave);
    }
    const d = ampliacion(); d.textos.intro = 'Texto escrito a mano.';
    assert.match(textosCorreo(d, C, 0).cuerpo, /\n\nTexto escrito a mano\.\n\n/);
});
test('el sector toma el número de la comuna, con o sin tilde', () => {
    assert.equal(sectorConNumero('la comuna Belen'), sectorConNumero('la comuna Belén'));
    assert.match(sectorConNumero('la comuna Robledo'), /^Comuna 7 – Robledo$/);
    assert.equal(sectorConNumero('el barrio X'), 'el barrio X');
    assert.equal(sectorConNumero(''), '');
});
test('no abre el correo sin destinatario, con uno mal escrito o con datos sin llenar', () => {
    const m = { para: 'a@b.co', asunto: 'x', cuerpo: 'y' };
    assert.equal(problema(m), '');
    assert.match(problema({ ...m, para: ' ' }), /para quién/);
    assert.match(problema({ ...m, para: 'a@b.co, malo@' }), /malo@/);
    assert.match(problema({ ...m, cc: 'otro' }), /otro/);
    assert.match(problema({ ...m, cuerpo: 'por [falta: causa]' }), /\[falta: causa\]/);
    assert.deepEqual(correos('a@b.co; c@d.co,e@f.co').lista, ['a@b.co', 'c@d.co', 'e@f.co']);
});
test('enlace: Gmail en el computador, la app de correo en el celular; un texto muy largo no va en él', () => {
    const m = { para: 'a@b.co, c@d.co', cc: 'e@f.co', cuenta: 'yo@b.co', asunto: 'Área & más', cuerpo: 'uno\n\ndos ñ' };
    const u = new URL(enlaceCorreo(m, false).url);
    assert.deepEqual(['authuser', 'to', 'cc', 'su', 'body'].map((k) => u.searchParams.get(k)), ['yo@b.co', 'a@b.co,c@d.co', 'e@f.co', 'Área & más', 'uno\n\ndos ñ']);
    const c = enlaceCorreo(m, true).url;
    assert.match(c, /^mailto:a%40b\.co,c%40d\.co\?subject=/);
    assert.match(c, /body=uno%0D%0A%0D%0Ados/);
    const largo = enlaceCorreo({ ...m, cuerpo: 'ñ'.repeat(3000) }, false);
    assert.deepEqual([largo.sinTexto, new URL(largo.url).searchParams.get('body')], [true, '']);
    assert.equal(enlaceCorreo({ ...m, cuerpo: textosCorreo(ampliacion(), C, 1).cuerpo }, false).sinTexto, false);
});
test('los datos fijos quedan en la cuenta, y la copia del equipo es solo de esa cuenta', async () => {
    const m = new Map(), a = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) };
    let fila = null, falla = false;
    const q = { select: () => q, eq: () => q, maybeSingle: async () => (falla ? { error: { message: 'x' } } : { data: fila }), upsert: async (f) => { if (falla) return { error: { message: 'x' } }; fila = f; return {}; } };
    const s = { from: () => q };
    assert.equal((await guardarPrefs(s, a, 'ana', { para: ' z@z.co ' })).cuenta, true);
    assert.deepEqual([fila.usuario, fila.clave, fila.datos.para], ['ana', 'descuentos_correo', 'z@z.co']);
    falla = true;
    assert.equal((await traerPrefs(s, a, 'ana')).para, 'z@z.co');
    assert.equal((await traerPrefs(s, a, 'beto')).para, '');
    const r = await guardarPrefs(s, a, 'ana', { para: 'n@n.co' });
    assert.deepEqual([r.cuenta, r.equipo, JSON.parse(m.get(COPIA)).datos.para], [false, true, 'n@n.co']);
});
test('el repositorio es público: ni correos ni contrato en el código', () => {
    for (const f of ['../src/descuentos/correo.js', '../src/descuentos/correo_ui.js', '../descuentos.html']) {
        const t = readFileSync(new URL(f, import.meta.url), 'utf8');
        assert.doesNotMatch(t, /@colmayor|CW[1-9]\d{4}/);
    }
});
